import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, TABLES } from '../src/db/schema';
import { ensureSeeded } from '../src/db/seed';
import { addPack, PACK } from '../src/db/pack';
import { deleteHabit, saveLog, toggleLog } from '../src/db/actions';
import { buildBackup } from '../src/db/backup';
import { deriveKey, fromB64, newSalt, open, seal, toB64 } from '../src/sync/crypto';
import { cleanRepo, connect, disconnect, forgetCloud, isSyncPassphrase, makeLinkCode, readLinkCode, syncOnce, type SyncConfig } from '../src/sync/engine';

/* GitHub de mentira: un repositorio privado con un archivo. */
const gh = { priv: true, sha: 0, content: null as string | null, puts: 0, bodies: [] as string[], big: false, beforePut: null as null | (() => void) };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
  if ((init.headers as Record<string, string>).Authorization !== 'Bearer bueno') return json(401, {});
  const path = url.replace('https://api.github.com/repos/yo/datos', '');
  if (path === '') return json(200, { private: gh.priv });
  if (path.startsWith('/git/blobs/')) return json(200, { content: gh.content });
  if (init.method === 'PUT') {
    const hook = gh.beforePut;
    gh.beforePut = null;
    hook?.();
    const b = JSON.parse(String(init.body));
    if ((gh.content === null ? undefined : String(gh.sha)) !== b.sha) return json(409, {});
    gh.content = b.content;
    gh.sha++;
    gh.puts++;
    gh.bodies.push(String(init.body));
    return json(200, { content: { sha: String(gh.sha) } });
  }
  if (gh.content === null) return json(404, {});
  return json(200, gh.big ? { sha: String(gh.sha), content: '', encoding: 'none' } : { sha: String(gh.sha), content: gh.content, encoding: 'base64' });
});
const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
vi.stubGlobal('window', globalThis);

const CLAVE = 'café luna cámara río';
const form = { repo: 'https://github.com/yo/datos', token: ' bueno ', passphrase: CLAVE, confirmed: true };

/** Guarda la base actual y carga la del otro dispositivo. */
type Snap = Record<string, unknown[]>;
const snap = async (): Promise<Snap> => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db.table(t).toArray()])));
async function load(s?: Snap) {
  forgetCloud();
  for (const t of TABLES) {
    await db.table(t).clear();
    if (s?.[t].length) await db.table(t).bulkPut(s[t]);
  }
  await ensureSeeded();
}
const cfg = async () => (await db.settings.get('sync'))!.value as SyncConfig;

beforeEach(async () => {
  Object.assign(gh, { priv: true, sha: 0, content: null, puts: 0, bodies: [], big: false, beforePut: null });
  await load();
});

describe('cifrado', () => {
  it('ida y vuelta, y con otra clave no abre', async () => {
    const salt = newSalt();
    const box = await seal({ diario: 'secreto' }, await deriveKey(CLAVE, salt), salt);
    expect(JSON.stringify(box)).not.toContain('secreto');
    expect(await open(box, await deriveKey('  café luna  cámara río ', salt))).toEqual({ diario: 'secreto' });
    await expect(open(box, await deriveKey('otra', salt))).rejects.toThrow();
  });
  it('base64 con archivos grandes', () => {
    const b = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(fromB64(toB64(b))).toEqual(b);
  });
});

describe('eliminar un hábito', () => {
  it('se borra con su historial en los dos, y no vuelve', async () => {
    const id = 'pablo-minoxidil';
    await addPack();
    await connect(form);
    await saveLog({ habitId: id, date: '2026-12-15', level: 'full' });
    await syncOnce(await cfg());
    const otro = await snap();
    await deleteHabit(id);
    await addPack();
    expect(await db.habits.get(id)).toBeUndefined();
    await syncOnce(await cfg());

    await load(otro);
    expect(await db.habits.get(id)).toBeTruthy();
    await syncOnce(await cfg());
    expect(await db.habits.get(id)).toBeUndefined();
    expect(await db.habitLogs.where('habitId').equals(id).count()).toBe(0);
    await addPack();
    expect(await db.habits.get(id)).toBeUndefined();
  });
});

describe('sincronización entre celular y compu', () => {
  it('lo de uno aparece en el otro, los borrados también, y no sube de más', async () => {
    expect(await connect({ ...form, confirmed: false })).toBe('new');
    expect(await connect(form)).toBe('connected');
    await saveLog({ habitId: 'ejemplo-leer', date: '2026-12-15', level: 'minimum', value: 2, note: 'nota privada' });
    await syncOnce(await cfg());
    expect(gh.puts).toBe(2);
    await syncOnce(await cfg());
    expect(gh.puts).toBe(2);
    const compu = await snap();

    await load();
    await toggleLog('ejemplo-meditar', '2026-12-15', 'full', 10);
    await connect(form);
    expect((await db.habitLogs.get(['ejemplo-leer', '2026-12-15']))?.value).toBe(2);
    await toggleLog('ejemplo-leer', '2026-12-15', 'minimum'); // lo quita en el celular
    await syncOnce(await cfg());
    const celu = await snap();

    await load(compu);
    await syncOnce(await cfg());
    expect(await db.habitLogs.get(['ejemplo-leer', '2026-12-15'])).toBeUndefined();
    expect(await db.habitLogs.get(['ejemplo-meditar', '2026-12-15'])).toBeTruthy();
    expect(await db.habits.count()).toBe(5 + PACK.length);

    const puts = gh.puts;
    await load(celu);
    await syncOnce(await cfg());
    expect(gh.puts).toBe(puts);
  });

  it('si el otro guarda al mismo tiempo, no se pierde nada', async () => {
    await connect(form);
    const c = await cfg();
    const a = await snap();
    await saveLog({ habitId: 'ejemplo-leer', date: '2026-12-14', level: 'full', value: 12 });
    const other = await seal(await buildBackup(), c.key, c.salt);
    await load(a);
    await saveLog({ habitId: 'ejemplo-meditar', date: '2026-12-14', level: 'full', value: 10 });
    gh.beforePut = () => {
      gh.content = toB64(new TextEncoder().encode(JSON.stringify(other)));
      gh.sha++;
    };
    await syncOnce(c);
    expect(await db.habitLogs.count()).toBe(2);
    await load(a);
    await syncOnce(c);
    expect(await db.habitLogs.count()).toBe(2);
  });

  it('nada legible sale del dispositivo, ni la copia lleva el permiso o la llave', async () => {
    await saveLog({ habitId: 'ejemplo-leer', date: '2026-12-15', level: 'full', note: 'nota privada' });
    await connect(form);
    const raw = new TextDecoder().decode(fromB64(gh.content!));
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['app', 'data', 'iv', 'salt', 'v']);
    for (const s of ['nota privada', 'bueno', 'café', 'Leer']) expect(gh.bodies.join() + raw).not.toContain(s);
    const keys = (await buildBackup()).tables.settings.map((s) => s.key);
    expect(keys).not.toContain('sync');
    expect(keys).not.toContain('pin');
  });

  it('lee copias de más de 1 MB', async () => {
    await connect(form);
    gh.big = true;
    await load();
    expect(await connect(form)).toBe('connected');
  });

  it('rechaza clave equivocada, repositorio público y permiso malo, sin guardar nada', async () => {
    await connect(form);
    await load();
    await expect(connect({ ...form, passphrase: 'otra clave distinta' })).rejects.toMatchObject({ kind: 'key' });
    await expect(connect({ ...form, token: 'malo' })).rejects.toMatchObject({ kind: 'auth' });
    gh.priv = false;
    await expect(connect(form)).rejects.toMatchObject({ kind: 'public' });
    expect(await db.settings.get('sync')).toBeUndefined();
  });

  it('código para el otro dispositivo', async () => {
    await connect(form);
    const code = await makeLinkCode();
    expect(code).not.toContain('bueno');
    expect(await readLinkCode(code.slice(0, 40) + '\n ' + code.slice(40), CLAVE)).toEqual({ repo: 'yo/datos', token: 'bueno' });
    await expect(readLinkCode(code, 'otra')).rejects.toMatchObject({ kind: 'key' });
    expect(await isSyncPassphrase(CLAVE)).toBe(true);
    expect(await isSyncPassphrase('otra')).toBe(false);
    await disconnect();
    expect(await db.settings.get('sync')).toBeUndefined();
  });

  it('limpia el nombre del repositorio', () => {
    expect(cleanRepo(' https://github.com/yo/datos.git ')).toBe('yo/datos');
  });
});
