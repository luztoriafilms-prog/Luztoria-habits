import Dexie, { type EntityTable } from 'dexie';
import type {
  BodyMeasure,
  Book,
  Affirmation,
  Goal,
  Vision,
  FinanceCategory,
  FocusSession,
  Habit,
  HabitLog,
  JournalEntry,
  Project,
  Setting,
  Tombstone,
  Transaction,
  WeeklyReview,
} from './types';

export class AppDB extends Dexie {
  habits!: EntityTable<Habit, 'id'>;
  habitLogs!: Dexie.Table<HabitLog, [string, string]>;
  journal!: EntityTable<JournalEntry, 'date'>;
  projects!: EntityTable<Project, 'id'>;
  focusSessions!: EntityTable<FocusSession, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  financeCategories!: EntityTable<FinanceCategory, 'id'>;
  weeklyReviews!: EntityTable<WeeklyReview, 'weekStart'>;
  settings!: EntityTable<Setting, 'key'>;
  tombstones!: EntityTable<Tombstone, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  visions!: EntityTable<Vision, 'year'>;
  affirmations!: EntityTable<Affirmation, 'id'>;

  books!: EntityTable<Book, 'id'>;
  measures!: EntityTable<BodyMeasure, 'id'>;

  constructor(name = 'habitos') {
    super(name);
    this.version(1).stores({
      habits: 'id, category, archived, order',
      habitLogs: '[habitId+date], habitId, date',
      journal: 'date',
      projects: 'id, archived',
      focusSessions: 'id, date, projectId',
      transactions: 'id, date, type, categoryId, [type+date]',
      financeCategories: 'id, type, archived, order',
      weeklyReviews: 'weekStart',
      settings: 'key',
      tombstones: 'id, table',
    });
    // v2: Visión del año, metas y afirmaciones. El journal suma campos sin índice nuevo.
    this.version(2).stores({
      goals: 'id, year, area, order',
      visions: 'year',
      affirmations: 'id, order, archived',
    });
    // v3: libros de la sección Lectura.
    this.version(3).stores({ books: 'id, finishedAt' });
    // v4: mediciones del cuerpo, en Entrenamiento.
    this.version(4).stores({ measures: 'id, date' });
  }
}

export const db = new AppDB();

/** Nombres de tabla exportables en el respaldo, en orden estable. */
export const TABLES = [
  'habits',
  'habitLogs',
  'journal',
  'projects',
  'focusSessions',
  'transactions',
  'financeCategories',
  'weeklyReviews',
  'settings',
  'tombstones',
  'goals',
  'visions',
  'affirmations',
  'books',
  'measures',
] as const;
