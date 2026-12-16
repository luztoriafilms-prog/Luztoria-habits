import type { Table } from 'dexie';
import { db, TABLES } from './schema';
import { setSetting } from './actions';
import { isBackupFile, LOCAL_ONLY_SETTINGS, planMerge, type BackupFile } from '../domain/backup';
import { toISODate } from '../domain/dates';

type Row = Record<string, unknown>;
const table = (name: string) => db.table(name) as Table<Row, unknown>;

/** Convierte la clave de texto (`habitId|fecha`, año…) a la clave real de Dexie. */
function dexieKey(name: string, key: string): unknown {
  if (name === 'habitLogs') {
    const i = key.indexOf('|');
    return [key.slice(0, i), key.slice(i + 1)];
  }
  if (name === 'visions') return Number(key);
  return key;
}

async function readAll(): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  for (const name of TABLES) out[name] = await table(name).toArray();
  return out;
}

export async function buildBackup(): Promise<BackupFile> {
  const tables = await readAll();
  tables.settings = tables.settings.filter((s) => !LOCAL_ONLY_SETTINGS.includes(String(s.key)));
  return { app: 'luztoria', version: 2, exportedAt: Date.now(), tables };
}

export function backupFilename(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `luztoria-respaldo-${toISODate(d)}-${hh}${mm}.json`;
}

export async function markBackedUp() {
  await setSetting('lastBackupAt', Date.now());
}

export async function backupBlob(): Promise<Blob> {
  return new Blob([JSON.stringify(await buildBackup())], { type: 'application/json' });
}

export class BackupError extends Error {}

export async function parseBackup(file: File): Promise<BackupFile> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new BackupError('El archivo no es un respaldo válido (no se pudo leer).');
  }
  if (!isBackupFile(data)) throw new BackupError('Este archivo no es un respaldo de Luztoria.');
  return data;
}

export async function mergeBackup(file: BackupFile) {
  return db.transaction('rw', TABLES.map((n) => table(n)), async () => {
    const plan = planMerge(await readAll(), file.tables, TABLES);
    for (const [name, rows] of Object.entries(plan.put)) await table(name).bulkPut(rows);
    for (const [name, keys] of Object.entries(plan.remove)) await table(name).bulkDelete(keys.map((k) => dexieKey(name, k)));
    if (plan.tombstones.length) await db.tombstones.bulkPut(plan.tombstones);
    return plan.stats;
  });
}

/** Reemplaza todo lo de este dispositivo por el respaldo. */
export async function replaceWithBackup(file: BackupFile) {
  await db.transaction('rw', TABLES.map((n) => table(n)), async () => {
    const keep = await db.settings.where('key').anyOf(LOCAL_ONLY_SETTINGS).toArray();
    for (const name of TABLES) {
      await table(name).clear();
      const rows = (file.tables[name] ?? []).filter(
        (r) => name !== 'settings' || !LOCAL_ONLY_SETTINGS.includes(String(r.key)),
      );
      if (rows.length) await table(name).bulkPut(rows);
    }
    if (keep.length) await db.settings.bulkPut(keep);
  });
}

/** Borra absolutamente todo y vuelve a cargar los datos de ejemplo al recargar. */
export async function wipeAll() {
  await db.transaction('rw', TABLES.map((n) => table(n)), async () => {
    for (const name of TABLES) await table(name).clear();
  });
}

/**
 * Comparte el respaldo con el menú de Android (WhatsApp, Drive, correo,
 * Quick Share…). Si el navegador no lo permite, lo descarga.
 * Devuelve cómo se entregó, o null si la persona canceló.
 */
export async function shareBackup(): Promise<'shared' | 'downloaded' | null> {
  const blob = await backupBlob();
  const name = backupFilename();
  // Android solo comparte ciertos tipos; un .json a veces no, así que se prueba también como texto.
  const candidates = [new File([blob], name, { type: 'application/json' }), new File([blob], name.replace(/\.json$/, '.txt'), { type: 'text/plain' })];
  for (const file of candidates) {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Respaldo de Luztoria' });
        await markBackedUp();
        return 'shared';
      } catch (e) {
        if ((e as Error).name === 'AbortError') return null;
      }
    }
  }
  await downloadBackup(blob);
  return 'downloaded';
}

export async function downloadBackup(blob?: Blob) {
  const url = URL.createObjectURL(blob ?? (await backupBlob()));
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFilename();
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  await markBackedUp();
}

export const canShareFiles = () =>
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] });
