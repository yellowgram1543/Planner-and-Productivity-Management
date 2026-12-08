export type AppRoute =
  | 'dashboard'
  | 'year'
  | 'monthly'
  | 'weekly'
  | 'daily'
  | 'finance'
  | 'focus'
  | 'vocabulary'
  | 'analytics'
  | 'settings';

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'archived';
export type EnergyLevel = 'low' | 'high';
export type TaskQuadrant = 'LT_HE' | 'HT_HE' | 'LT_LE' | 'HT_LE';

export interface SelfCareItem {
  id: string;
  label: string;
  routineGroup: 'morning' | 'evening' | 'anytime';
}

export interface UserProfile {
  uid: string;
  displayName: string;
  currencySymbol: string;
  currencyCode: string;
  weekStartsOn: 'monday' | 'sunday';
  dailyStudyTargetHours: number;
  dailyVocabTarget: number;
  theme: 'light' | 'dark';
  expenseCategories: string[];
  taskCategories: string[];
  taskPillars: string[];
  selfCareItems: SelfCareItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  originalDueDate: string; // YYYY-MM-DD
  priority: TaskPriority;
  status: TaskStatus;
  estimatedMinutes: number;
  energyLevel: EnergyLevel;
  quadrant: TaskQuadrant;
  category: string;
  pillar: string;
  parentTaskId: string;
  carriedOverCount: number;
  completedAt: string;
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** Recurring tasks only: the dates (YYYY-MM-DD) on which that day's occurrence was completed. */
  completedDates?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HabitTrackingType = 'min' | 'max' | 'boolean' | 'time';
export type HabitFrequency = 'daily' | 'weekly' | 'custom';

export interface Habit {
  id: string;
  userId: string;
  name: string;
  targetValue: number;
  unit: string;
  trackingType: HabitTrackingType;
  frequency: HabitFrequency;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HabitLog {
  id: string; // `${habitId}_${date}`
  userId: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  value: number;
  completed: boolean;
  skipped: boolean;
  updatedAt?: unknown;
}

export type SelfCareState = 'done' | 'skipped' | 'pending';

export interface DailyEntry {
  id: string; // YYYY-MM-DD
  userId: string;
  date: string; // YYYY-MM-DD
  thoughts: string;
  skincareStatus: Record<string, SelfCareState>;
  studyTargetHours: number;
  moodLevel: number; // 0 = unset, 1..5
  moodNote: string;
  updatedAt?: unknown;
}

export type CommitmentStatus = 'upcoming' | 'completed' | 'cancelled';

export interface Commitment {
  id: string;
  userId: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  notes: string;
  status: CommitmentStatus;
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudySession {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  subject: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  notes: string;
  taskId: string;
  createdAt?: unknown;
}

export type DebtAccountType = 'payable' | 'receivable';

export interface DebtAccount {
  id: string;
  userId: string;
  personName: string;
  accountType: DebtAccountType;
  openingBalance: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'lending'
  | 'borrowing'
  | 'debt_repayment'
  | 'lending_recovery';

export interface Transaction {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: TransactionType;
  category: string;
  comment: string;
  personName: string;
  debtAccountId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PomodoroSession {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  taskId: string;
  taskTitle: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  actualFocusedMinutes: number;
  cyclesCompleted: number;
  status: 'completed' | 'stopped';
  createdAt?: unknown;
}

export type VocabStatus = 'learning' | 'remembered' | 'needs_revision';

export interface VocabularyWord {
  id: string;
  userId: string;
  word: string;
  meaning: string;
  synonyms: string;
  antonyms: string;
  example: string;
  dateLearned: string; // YYYY-MM-DD
  status: VocabStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeeklyReview {
  id: string; // weekStart YYYY-MM-DD
  userId: string;
  weekStart: string;
  focusAttention: string;
  priorities: string;
  thingsToAvoid: string;
  weeklyGoal: string;
  endReflection: string;
  updatedAt?: unknown;
}

export type LifeSectorKey =
  | 'work'
  | 'money'
  | 'health'
  | 'relationships'
  | 'home'
  | 'fun'
  | 'growth'
  | 'rest';

export type LifeRatings = Record<LifeSectorKey, number>;

export interface MonthlyReview {
  id: string; // YYYY-MM
  userId: string;
  yearMonth: string;
  year: number;
  month: number;
  weeklyGoals: Record<string, string>; // week1..week6
  generalReflection: string;
  whatKeptAvoiding: string;
  whatLearned: string;
  whatDeservesAttention: string;
  habitStopped: string;
  whatChanged: string;
  keepThePoint: string;
  pickTheCue: string;
  lifeRatings: LifeRatings;
  updatedAt?: unknown;
}

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Food',
  'Clothes',
  'Body & Hair Care',
  'Medicines',
  'Subscriptions',
  'Transport',
  'Study',
  'Miscellaneous',
];

export const DEFAULT_SELF_CARE_ITEMS: SelfCareItem[] = [
  { id: 'toner', label: 'Toner', routineGroup: 'morning' },
  { id: 'moisturizer', label: 'Moisturizer', routineGroup: 'morning' },
  { id: 'lip_care', label: 'Lip care', routineGroup: 'morning' },
  { id: 'glycolic_acid', label: 'Glycolic acid', routineGroup: 'evening' },
  { id: 'eye_cream', label: 'Eye cream', routineGroup: 'evening' },
  { id: 'body_lotion', label: 'Body lotion', routineGroup: 'evening' },
  { id: 'hair_oil', label: 'Hair oil', routineGroup: 'evening' },
  { id: 'japakusum', label: 'Japakusum', routineGroup: 'evening' },
  { id: 'homeopathic_meds', label: 'Homeopathic meds', routineGroup: 'anytime' },
];

export const DEFAULT_HABITS_SEED: Array<{
  name: string;
  targetValue: number;
  unit: string;
  trackingType: HabitTrackingType;
  frequency: HabitFrequency;
}> = [
  { name: 'Doomscrolling limit', targetValue: 1, unit: 'hr max', trackingType: 'max', frequency: 'daily' },
  { name: 'Self-care routine', targetValue: 1, unit: 'done', trackingType: 'boolean', frequency: 'daily' },
  { name: 'Study focus', targetValue: 4, unit: 'hrs', trackingType: 'min', frequency: 'daily' },
  { name: 'Sleep by 12:00 AM', targetValue: 24, unit: 'midnight', trackingType: 'boolean', frequency: 'daily' },
  { name: 'Bath', targetValue: 1, unit: 'done', trackingType: 'boolean', frequency: 'daily' },
  { name: 'Hair wash', targetValue: 1, unit: 'done', trackingType: 'boolean', frequency: 'weekly' },
  { name: 'Assignment progress', targetValue: 1, unit: 'done', trackingType: 'boolean', frequency: 'daily' },
];

export const POMODORO_PRESETS = {
  focus: [25, 30, 40, 45, 50],
  shortBreak: [5, 10, 15, 20, 25],
  longBreak: [15, 20, 25, 30, 35],
} as const;

export const MOOD_LEVELS = [
  { level: 1, label: 'Very low', short: '1', color: '#B91C1C' },
  { level: 2, label: 'Low', short: '2', color: '#C86D51' },
  { level: 3, label: 'Neutral', short: '3', color: '#8A817C' },
  { level: 4, label: 'Good', short: '4', color: '#40916C' },
  { level: 5, label: 'Very good', short: '5', color: '#2D6A4F' },
] as const;

export const LIFE_SECTORS: Array<{ key: LifeSectorKey; label: string }> = [
  { key: 'work', label: 'Work' },
  { key: 'money', label: 'Money' },
  { key: 'health', label: 'Health' },
  { key: 'relationships', label: 'Relationships' },
  { key: 'home', label: 'Home' },
  { key: 'fun', label: 'Fun' },
  { key: 'growth', label: 'Growth' },
  { key: 'rest', label: 'Rest' },
];

export const DEFAULT_LIFE_RATINGS: LifeRatings = {
  work: 6,
  money: 6,
  health: 6,
  relationships: 6,
  home: 6,
  fun: 6,
  growth: 6,
  rest: 6,
};

export const QUADRANT_META: Record<
  TaskQuadrant,
  { code: string; title: string; subtitle: string; examples: string }
> = {
  LT_HE: {
    code: 'LT · HE',
    title: 'Quick & Demanding',
    subtitle: 'Low time, high energy',
    examples: 'Short problem-solving, quick revision, difficult emails',
  },
  HT_HE: {
    code: 'HT · HE',
    title: 'Deep Work',
    subtitle: 'High time, high energy',
    examples: 'DSA practice, project development, complex learning',
  },
  LT_LE: {
    code: 'LT · LE',
    title: 'Small & Easy',
    subtitle: 'Low time, low energy',
    examples: 'Organizing notes, simple chores, quick planning',
  },
  HT_LE: {
    code: 'HT · LE',
    title: 'Long & Lighter',
    subtitle: 'High time, low energy',
    examples: 'Reading, routine documentation, file organization',
  },
};

export const TASK_CATEGORIES = ['Study', 'Work', 'Personal', 'Health', 'Finance', 'Errands'];
export const DEFAULT_TASK_CATEGORIES = ['Study', 'Work', 'Personal', 'Health', 'Finance', 'Errands'];
export const DEFAULT_TASK_PILLARS = ['SDE', 'ML', 'Course'];

export const CURRENCY_OPTIONS = [
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
];
