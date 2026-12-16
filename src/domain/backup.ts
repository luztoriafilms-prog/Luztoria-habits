import type { Tombstone } from '../db/types';

/** Formato del archivo de respaldo. */
export interface BackupFile {
  app: 'luztoria';
  /** 2: estudio, sueño, listas y metas semanales. 3: lectura por libro. Las versiones viejas de la app la rechazan. */
  version: 1 | 2 | 3;
  exportedAt: number;
  tables: Record<string, Record<string, unknown>[]>;
}

/** Ajustes que pertenecen a cada dispositivo y nunca viajan en el respaldo. */
export const LOCAL_ONLY_SETTINGS = [
  'timer',
  'lastBackupAt',
  'backupSnoozedUntil',
  'firstUseAt',
  'workoutTimer',
  'dayAlerts',
  'sync',
  'pin',
];

type Row = Record<string, unknown>;

/** Clave de un registro, igual a la que usan las lápidas (`tabla|clave`). */
export function rowKey(table: string, row: Row): string {
  switch (table) {
    case 'habitLogs':
      return `${row.habitId}|${row.date}`;
    case 'journal':
      return String(row.date);
    case 'visions':
      return String(row.year);
    case 'weeklyReviews':
      return String(row.weekStart);
    case 'settings':
      return String(row.key);
    default:
      return String(row.id);
  }
}

export function isBackupFile(x: unknown): x is BackupFile {
  if (!x || typeof x !== 'object') return false;
  const b = x as Partial<BackupFile>;
  return b.app === 'luztoria' && [1, 2, 3].includes(b.version!) && !!b.tables && typeof b.tables === 'object';
}

export interface MergePlan {
  /** Registros a escribir por tabla */
  put: Record<string, Row[]>;
  /** Claves a borrar por tabla */
  remove: Record<string, string[]>;
  /** Lápidas a guardar */
  tombstones: Tombstone[];
  stats: { added: number; updated: number; removed: number };
}

const updated = (r: Row) => (typeof r.updatedAt === 'number' ? r.updatedAt : 0);

/**
 * Fusiona un respaldo con lo que hay en este dispositivo.
 * - Por cada registro gana la versión más reciente (`updatedAt`).
 * - Un borrado (lápida) gana si es más nuevo que la última edición, así lo
 *   borrado en un dispositivo no revive al importar desde el otro.
 */
export function planMerge(
  local: Record<string, Row[]>,
  incoming: Record<string, Row[]>,
  tables: readonly string[],
): MergePlan {
  const plan: MergePlan = { put: {}, remove: {}, tombstones: [], stats: { added: 0, updated: 0, removed: 0 } };

  const localTombs = new Map<string, Tombstone>();
  for (const t of (local.tombstones ?? []) as unknown as Tombstone[]) localTombs.set(t.id, t);
  const allTombs = new Map(localTombs);
  for (const t of (incoming.tombstones ?? []) as unknown as Tombstone[]) {
    const cur = allTombs.get(t.id);
    if (!cur || t.deletedAt > cur.deletedAt) {
      allTombs.set(t.id, t);
      plan.tombstones.push(t);
    }
  }

  for (const table of tables) {
    if (table === 'tombstones') continue;
    const mine = new Map<string, Row>();
    for (const r of local[table] ?? []) mine.set(rowKey(table, r), r);
    const theirs = new Map<string, Row>();
    for (const r of incoming[table] ?? []) {
      if (table === 'settings' && LOCAL_ONLY_SETTINGS.includes(String(r.key))) continue;
      theirs.set(rowKey(table, r), r);
    }

    const puts: Row[] = [];
    for (const [key, r] of theirs) {
      const tomb = allTombs.get(`${table}|${key}`);
      if (tomb && tomb.deletedAt >= updated(r)) continue;
      const cur = mine.get(key);
      if (!cur) {
        puts.push(r);
        plan.stats.added++;
      } else if (updated(r) > updated(cur)) {
        puts.push(r);
        plan.stats.updated++;
      }
    }
    if (puts.length) plan.put[table] = puts;

    const putKeys = new Set(puts.map((r) => rowKey(table, r)));
    const removes: string[] = [];
    for (const [key, r] of mine) {
      const tomb = allTombs.get(`${table}|${key}`);
      if (tomb && tomb.deletedAt >= updated(r) && !putKeys.has(key)) removes.push(key);
    }
    if (removes.length) {
      plan.remove[table] = removes;
      plan.stats.removed += removes.length;
    }
  }
  return plan;
}
