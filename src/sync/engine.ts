import Dexie from 'dexie';
import { useSyncExternalStore } from 'react';
import { db, TABLES } from '../db/schema';
import { getSetting, setSetting } from '../db/actions';
import { addPack } from '../db/pack';
import { buildBackup, mergeBackup } from '../db/backup';
import { isBackupFile, planMerge, type BackupFile } from '../domain/backup';
import { cleanPassphrase, deriveKey, isSealed, newSalt, open, seal, type Sealed } from './crypto';
import { checkRepo, readFile, SyncError, writeFile, type Remote } from './github';

/** Se guarda solo en este dispositivo (ver LOCAL_ONLY_SETTINGS). */
export interface SyncConfig extends Remote {
  salt: string;
  key: CryptoKey;
}

export interface SyncState {
  status: 'off' | 'idle' | 'syncing' | 'error';
  error?: SyncError;
  lastAt: number | null;
}

const LAST = 'luztoria-sync-ultima';
const PUSH_DELAY = 6_000;
const POLL = 45_000;

/* ---------- Estado para la interfaz ---------- */

let state: SyncState = { status: 'off', lastAt: null };
const listeners = new Set<() => void>();
function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/* ---------- Una vuelta de sincronización ---------- */

/** Lo último que se sabe que hay en la nube. */
let known: { sha: string; tables: BackupFile['tables'] } | null = null;

const getConfig = () => getSetting<SyncConfig | null>('sync', null);

/** ¿Tiene `local` algo que la nube no? Misma regla que la fusión. */
export function hasNews(cloud: BackupFile['tables'], local: BackupFile['tables']): boolean {
  const p = planMerge(cloud, local, TABLES);
  return p.tombstones.length > 0 || Object.keys(p.put).length > 0 || Object.keys(p.remove).length > 0;
}

async function unseal(json: unknown, key: CryptoKey): Promise<BackupFile> {
  if (!isSealed(json)) throw new SyncError('key', 'El archivo de GitHub no es una copia de Luztoria.');
  let data: unknown;
  try {
    data = await open(json, key);
  } catch {
    throw new SyncError('key', 'La clave no coincide con la de tu otro dispositivo.');
  }
  if (!isBackupFile(data)) throw new SyncError('key', 'La copia no tiene el formato esperado. Actualizá la app en este dispositivo.');
  return data;
}

/** Baja, fusiona y sube solo si hace falta. */
export async function syncOnce(cfg: SyncConfig): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const remote = await readFile(cfg, known?.sha);
    if (remote === null) known = null;
    else if (remote !== 'same') {
      const cloud = await unseal(remote.json, cfg.key);
      await mergeBackup(cloud);
      await addPack();
      known = { sha: remote.sha, tables: cloud.tables };
    }
    const local = await buildBackup();
    if (known && !hasNews(known.tables, local.tables)) return;
    try {
      const sha = await writeFile(cfg, await seal(local, cfg.key, cfg.salt), known?.sha);
      known = { sha, tables: local.tables };
      return;
    } catch (e) {
      // El otro dispositivo guardó en medio: bajar lo suyo, fusionar y reintentar.
      if (!(e instanceof SyncError && e.kind === 'conflict') || attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1) + Math.random() * 400));
    }
  }
}

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const cfg = await getConfig();
      if (!cfg) return setState({ status: 'off', error: undefined });
      setState({ status: 'syncing' });
      try {
        await syncOnce(cfg);
        // Si se desconectó mientras corría, no volver a mostrarla activa.
        if (!(await getConfig())) return setState({ status: 'off', error: undefined });
        const lastAt = Date.now();
        localStorage.setItem(LAST, String(lastAt));
        setState({ status: 'idle', error: undefined, lastAt });
      } catch (e) {
        const error = e instanceof SyncError ? e : new SyncError('server', 'Algo falló al sincronizar. Se reintenta solo.');
        if (!(e instanceof SyncError)) console.error(e);
        setState({ status: 'error', error });
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/* ---------- Cuándo sincronizar ---------- */

let pushTimer: number | undefined;
let started = false;

/** Al abrir, al volver a la app, al recuperar internet, tras cada cambio y cada 45 s. */
export async function startSync(): Promise<void> {
  if (started) return;
  started = true;
  const last = Number(localStorage.getItem(LAST));
  if (await getConfig()) {
    setState({ status: 'idle', lastAt: last || null });
    void syncNow();
  }
  Dexie.on('storagemutated', (parts) => {
    if (state.status === 'off') return;
    // Los ajustes no disparan (el cronómetro y otros son de este dispositivo): viajan en la próxima vuelta.
    if (!Object.keys(parts).some((k) => k.startsWith(`idb://${db.name}/`) && !k.startsWith(`idb://${db.name}/settings/`))) return;
    window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => void syncNow(), PUSH_DELAY);
  });
  const tick = () => {
    if (state.status !== 'off' && navigator.onLine) void syncNow();
  };
  // También al salir de la app, para no dejar cambios sin subir.
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('online', tick);
  window.setInterval(() => {
    if (document.visibilityState === 'visible') tick();
  }, POLL);
}

/* ---------- Conectar y desconectar ---------- */

export type ConnectResult = 'connected' | 'new';

/** Acepta "usuario/repo" o el enlace completo. */
export function cleanRepo(s: string): string {
  return s
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/, '')
    .replace(/^\/+|\/+$/g, '');
}

/**
 * Conecta este dispositivo. Si la nube está vacía y `confirmed` es false,
 * devuelve 'new' sin guardar nada, para pedir la clave dos veces.
 */
export async function connect(input: Remote & { passphrase: string; confirmed: boolean }): Promise<ConnectResult> {
  const remote: Remote = { repo: cleanRepo(input.repo), token: input.token.trim() };
  if (!/^[\w.-]+\/[\w.-]+$/.test(remote.repo)) throw new SyncError('repo', 'El repositorio va como «usuario/nombre».');
  await checkRepo(remote);
  const file = await readFile(remote);
  let salt: string;
  let key: CryptoKey;
  if (file && file !== 'same') {
    if (!isSealed(file.json)) throw new SyncError('key', 'El archivo de GitHub no es una copia de Luztoria.');
    salt = (file.json as Sealed).salt;
    key = await deriveKey(input.passphrase, salt);
    await unseal(file.json, key); // comprueba la clave antes de guardar nada
  } else {
    if (!input.confirmed) return 'new';
    salt = newSalt();
    key = await deriveKey(input.passphrase, salt);
  }
  known = null;
  const cfg: SyncConfig = { ...remote, salt, key };
  await setSetting('sync', cfg);
  setState({ status: 'idle', error: undefined, lastAt: null });
  await syncNow();
  return 'connected';
}

/** Deja de sincronizar. No borra nada aquí ni en la nube. */
export async function disconnect(): Promise<void> {
  await db.settings.delete('sync');
  known = null;
  localStorage.removeItem(LAST);
  window.clearTimeout(pushTimer);
  setState({ status: 'off', error: undefined, lastAt: null });
}

/* ---------- Código para el otro dispositivo ---------- */

const CODE = 'LUZ1.';

/** Repositorio y permiso, cifrados con la clave: sin ella el código no sirve. */
export async function makeLinkCode(): Promise<string> {
  const cfg = await getConfig();
  if (!cfg) throw new SyncError('repo', 'Primero conectá este dispositivo.');
  const box = await seal({ repo: cfg.repo, token: cfg.token }, cfg.key, cfg.salt);
  return CODE + [box.salt, box.iv, box.data].join('.');
}

export async function readLinkCode(code: string, passphrase: string): Promise<Remote> {
  const [salt, iv, data] = code.replace(/\s/g, '').slice(CODE.length).split('.');
  if (!code.trim().startsWith(CODE) || !salt || !iv || !data) throw new SyncError('key', 'El código está incompleto. Copialo de nuevo entero.');
  try {
    const key = await deriveKey(passphrase, salt);
    return (await open({ app: 'luztoria-cifrado', v: 1, salt, iv, data }, key)) as Remote;
  } catch {
    throw new SyncError('key', 'La clave no corresponde a ese código, o el código se copió mal.');
  }
}

/** ¿Es esta la clave de la sincronización? (para recuperar el PIN) */
export async function isSyncPassphrase(passphrase: string): Promise<boolean> {
  const cfg = await getConfig();
  if (!cfg || !cleanPassphrase(passphrase)) return false;
  try {
    await open(await seal('ok', cfg.key, cfg.salt), await deriveKey(passphrase, cfg.salt));
    return true;
  } catch {
    return false;
  }
}

/** Solo para pruebas: olvida lo que se sabía de la nube. */
export const forgetCloud = () => {
  known = null;
};
