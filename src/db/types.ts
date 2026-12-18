/** Fecha de calendario local, 'YYYY-MM-DD'. */
export type ISODate = string;

/** 1 = lunes … 7 = domingo (ISO). */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Categoria = 'cuerpo' | 'mente' | 'espiritu' | 'trabajo' | 'relaciones';

export type Frequency = { kind: 'daily' } | { kind: 'days'; days: Weekday[] } | { kind: 'weekly'; times: number };

/** Qué se anota al marcar un hábito. */
export type Tracking = 'simple' | 'workout' | 'study' | 'checklist' | 'sleep' | 'reading';

/** Un libro de la sección Lectura. */
export interface Book {
  id: string;
  title: string;
  author?: string;
  pages: number;
  /** Página por la que ya iba al agregarlo */
  startPage?: number;
  /** Foto de la portada, reducida, como data URL */
  cover?: string;
  createdAt: number;
  finishedAt?: ISODate;
  updatedAt: number;
}

export interface StudyArea {
  name: string;
  topics: string[];
}

/** Cosa de una lista diaria (una pastilla, una aplicación…) */
export interface CheckItem {
  id: string;
  name: string;
  /** 'HH:MM' */
  time?: string;
  hint?: string;
  /** Días en que no había: se gastó. Sin `to`, sigue faltando. */
  gaps?: Gap[];
}

export interface Gap {
  from: ISODate;
  to?: ISODate;
}

/** Horas 'HH:MM' de la meta de sueño. */
export interface SleepPlan {
  bed: string;
  /** Lo más tarde que vale */
  latest: string;
  wake: string;
  minHours: number;
}

/**
 * Todo registro lleva `updatedAt` (ms). Sirve para fusionar respaldos entre
 * dispositivos: gana la versión más reciente de cada registro.
 */
interface Synced {
  updatedAt: number;
}

export interface Habit extends Synced {
  id: string;
  name: string;
  icon: string;
  color: string;
  identity: string;
  frequency: Frequency;
  target?: { value: number; unit: string };
  minimum: string;
  /** A qué hora se hace, 'HH:MM' */
  time?: string;
  after?: string;
  /** Sin valor: se deduce del ícono (hábitos viejos). */
  tracking?: Tracking;
  study?: StudyArea[];
  items?: CheckItem[];
  sleep?: SleepPlan;
  /** Ya se pasó una vez a «lectura»; si después se cambia el tipo, se respeta. */
  readingReady?: true;
  category: Categoria;
  order: number;
  archived: 0 | 1;
  createdAt: ISODate;
  archivedAt?: ISODate;
}

/** 'fail': se anotó, pero no alcanzó (una noche corta). Cuenta como no hecho. */
export type LogLevel = 'full' | 'minimum' | 'fail';

export interface ReadingSession {
  id: string;
  bookId: string;
  /** Copia del título, por si el libro se quita de la lista */
  title: string;
  /** Páginas, ambas incluidas */
  from: number;
  to: number;
  minutes?: number;
  /** Una idea para aplicar */
  note?: string;
}

export interface StudySession {
  id: string;
  area: string;
  topic: string;
  minutes: number;
  note?: string;
}

export interface Exercise {
  name: string;
  sets?: number;
  reps?: number;
  /** Peso en kg */
  weight?: number;
}

export interface Workout {
  /** id de ROUTINES */
  routine: string;
  /** ids de MUSCLES */
  muscles: string[];
  minutes?: number;
  exercises: Exercise[];
}

export interface HabitLog extends Synced {
  habitId: string;
  date: ISODate;
  level: LogLevel;
  /** Cantidad real en la unidad de la meta (páginas, minutos…) */
  value?: number;
  note?: string;
  workout?: Workout;
  study?: StudySession[];
  reading?: ReadingSession[];
  /** ids de CheckItem marcados */
  checked?: string[];
  /** Hora real 'HH:MM' en que marcaste cada cosa de la lista, por id */
  checkedAt?: Record<string, string>;
  /** Hora real en que lo hiciste 'HH:MM'. Entre las 12 y las 3 a. m. es de madrugada (cuenta para `date`). */
  doneAt?: string;
  /** Horas reales 'HH:MM' de la noche anterior a `date` */
  sleep?: { bed: string; wake: string };
}

export interface JournalEntry extends Synced {
  date: ISODate;
  mood?: 1 | 2 | 3 | 4 | 5;
  energy?: 1 | 2 | 3 | 4 | 5;
  gratitude: [string, string, string];
  intention: string;
  note: string;
  /** Emociones marcadas (ids de EMOTIONS) */
  emotions?: string[];
  /** Actividades agregadas a mano en "Hoy hice" */
  activities?: string[];
  /** "Algo bueno que pasó" */
  goodThing?: string;
}

export type GoalArea = Categoria | 'finanzas';

export type GoalMeasure =
  | { kind: 'check' }
  /** Avance manual: "Ahorrar ₡1 000 000", "Leer 24 libros" */
  | { kind: 'number'; target: number; unit: string; current: number }
  /** Se calcula solo con las veces que se cumplió un hábito en el año */
  | { kind: 'habit'; habitId: string; target: number };

export interface Goal extends Synced {
  id: string;
  year: number;
  title: string;
  why: string;
  area: GoalArea;
  measure: GoalMeasure;
  done: 0 | 1;
  order: number;
  createdAt: number;
}

export interface Vision extends Synced {
  year: number;
  /** Palabra del año */
  word: string;
  /** "Mi 2027 es…" */
  statement: string;
}

export interface Affirmation extends Synced {
  id: string;
  /** Las palabras entre *asteriscos* se resaltan en dorado */
  text: string;
  order: number;
  archived: 0 | 1;
}

export interface Project extends Synced {
  id: string;
  name: string;
  color: string;
  archived: 0 | 1;
}

export interface FocusSession extends Synced {
  id: string;
  date: ISODate;
  startedAt: number;
  minutes: number;
  planned: number;
  projectId?: string;
  /** Hábito al que se sumó */
  habitId?: string;
  /** Lectura: el tiempo está, faltan las páginas */
  pending?: true;
  completed: boolean;
}

export type TxType = 'gasto' | 'ingreso' | 'inversion';
export type Currency = 'CRC' | 'USD';

export interface Transaction extends Synced {
  id: string;
  type: TxType;
  /** Entero en céntimos / centavos. */
  amount: number;
  currency: Currency;
  /** Colones por US$1 en el momento de registrar. */
  fxRate: number;
  categoryId: string;
  date: ISODate;
  note?: string;
  createdAt: number;
}

export interface FinanceCategory extends Synced {
  id: string;
  name: string;
  type: TxType;
  icon: string;
  color: string;
  order: number;
  archived: 0 | 1;
}

export interface WeeklyReview extends Synced {
  weekStart: ISODate;
  worked: string;
  didnt: string;
  adjust: string;
  summary: {
    habitRate: number;
    perHabit: { habitId: string; name: string; rate: number }[];
    focusMinutes: number;
    moodAvg?: number;
    incomeCRC: number;
    expenseCRC: number;
  };
}

/** Una medición del cuerpo (báscula de bioimpedancia, como InBody). */
export interface BodyMeasure extends Synced {
  id: string;
  date: ISODate;
  /** kg */
  weight?: number;
  /** % de grasa */
  fat?: number;
  /** Masa muscular, kg */
  muscle?: number;
  /** Nivel de grasa visceral */
  visceral?: number;
  /** cm */
  waist?: number;
  /** Si la báscula da el IMC; si no, se calcula con la estatura */
  bmi?: number;
  note?: string;
}

export interface Setting extends Synced {
  key: string;
  value: unknown;
}

/** Marca de borrado, para que una fusión entre dispositivos no "reviva" lo borrado. */
export interface Tombstone {
  /** `${tabla}|${clave}` */
  id: string;
  table: string;
  key: string;
  deletedAt: number;
}
