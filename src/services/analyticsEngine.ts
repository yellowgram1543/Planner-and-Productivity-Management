import type {
  DebtAccount,
  EnergyLevel,
  Habit,
  HabitLog,
  LifeRatings,
  StudySession,
  Task,
  TaskQuadrant,
  Transaction,
  TransactionType,
} from '../types/planner';
import { LIFE_SECTORS } from '../types/planner';

/** Auto-classifies a task into the 2x2 Time & Energy matrix. */
export function classifyTaskQuadrant(estimatedMinutes: number, energyLevel: EnergyLevel): TaskQuadrant {
  const highTime = estimatedMinutes >= 45;
  if (!highTime && energyLevel === 'high') return 'LT_HE';
  if (highTime && energyLevel === 'high') return 'HT_HE';
  if (!highTime && energyLevel === 'low') return 'LT_LE';
  return 'HT_LE';
}

/** Evaluates whether a habit log meets the habit rule (min, max, boolean, time). */
export function evaluateHabitSuccess(habit: Habit, log?: HabitLog): boolean {
  if (!log || log.skipped) return false;
  if (habit.trackingType === 'boolean') return log.completed;
  if (habit.trackingType === 'min') return log.completed || log.value >= habit.targetValue;
  if (habit.trackingType === 'max') return log.completed || (log.value >= 0 && log.value <= habit.targetValue);
  if (habit.trackingType === 'time') return log.completed || (log.value > 0 && log.value <= habit.targetValue);
  return log.completed;
}

export interface TaskProductivityMetrics {
  total: number;
  eligible: number;
  completed: number;
  pending: number;
  overdue: number;
  completionRate: number;
}

/**
 * Task completion rate: completed / eligible * 100.
 * Excludes cancelled and archived tasks; includes overdue tasks.
 */
export function computeTaskMetrics(tasks: Task[], referenceDate: string): TaskProductivityMetrics {
  const eligibleTasks = tasks.filter((t) => t.status !== 'cancelled' && t.status !== 'archived');
  const completed = eligibleTasks.filter((t) => t.status === 'completed').length;
  const pending = eligibleTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').length;
  const overdue = eligibleTasks.filter(
    (t) => (t.status === 'pending' || t.status === 'in_progress') && t.dueDate < referenceDate
  ).length;
  const eligible = eligibleTasks.length;
  const completionRate = eligible > 0 ? Math.round((completed / eligible) * 100) : 0;

  return { total: tasks.length, eligible, completed, pending, overdue, completionRate };
}

export interface HabitConsistencyMetrics {
  scheduled: number;
  successful: number;
  consistencyRate: number;
}

/**
 * Habit consistency: successful occurrences / scheduled occurrences * 100.
 * - Skipped logs are excluded from the denominator so intentional skips don't penalize.
 * - Days after `asOf` (usually today) haven't happened yet and are never counted as missed.
 * - Weekly habits are judged per 7-day block: one success inside the block meets it.
 *   A block still in progress only counts once it already has a success.
 */
export function computeHabitMetrics(
  habits: Habit[],
  habitLogs: HabitLog[],
  dates: string[],
  asOf?: string
): HabitConsistencyMetrics {
  const activeHabits = habits.filter((h) => h.active);
  if (activeHabits.length === 0 || dates.length === 0) {
    return { scheduled: 0, successful: 0, consistencyRate: 0 };
  }

  const logMap = new Map<string, HabitLog>();
  for (const log of habitLogs) {
    logMap.set(`${log.habitId}_${log.date}`, log);
  }

  const sortedDates = [...dates].sort();
  const elapsed = asOf ? sortedDates.filter((d) => d <= asOf) : sortedDates;

  let scheduled = 0;
  let successful = 0;

  for (const habit of activeHabits) {
    if (habit.frequency === 'weekly') {
      for (let i = 0; i < sortedDates.length; i += 7) {
        const block = sortedDates.slice(i, i + 7);
        const blockElapsed = block.filter((d) => !asOf || d <= asOf);
        if (blockElapsed.length === 0) continue;
        const met = blockElapsed.some((d) => evaluateHabitSuccess(habit, logMap.get(`${habit.id}_${d}`)));
        const blockFinished = blockElapsed.length === block.length;
        if (met) {
          scheduled++;
          successful++;
        } else if (blockFinished) {
          scheduled++;
        }
      }
    } else {
      for (const date of elapsed) {
        const log = logMap.get(`${habit.id}_${date}`);
        if (log?.skipped) continue;
        scheduled++;
        if (evaluateHabitSuccess(habit, log)) successful++;
      }
    }
  }

  const consistencyRate = scheduled > 0 ? Math.round((successful / scheduled) * 100) : 0;
  return { scheduled, successful, consistencyRate };
}

export interface StudyMetrics {
  totalMinutes: number;
  totalHours: number;
  targetHours: number;
  achievementRate: number;
  bySubject: Array<{ subject: string; minutes: number; hours: number }>;
}

export function computeStudyMetrics(
  sessions: StudySession[],
  dailyTargetHours: number,
  daysCount: number
): StudyMetrics {
  const totalMinutes = sessions.reduce((acc, s) => acc + (Number(s.durationMinutes) || 0), 0);
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const targetHours = Math.round(dailyTargetHours * Math.max(1, daysCount) * 10) / 10;
  const achievementRate = targetHours > 0 ? Math.min(100, Math.round((totalHours / targetHours) * 100)) : 0;

  const subjectTotals = new Map<string, number>();
  for (const s of sessions) {
    const key = s.subject.trim() || 'General';
    subjectTotals.set(key, (subjectTotals.get(key) || 0) + (Number(s.durationMinutes) || 0));
  }
  const bySubject = Array.from(subjectTotals.entries())
    .map(([subject, minutes]) => ({
      subject,
      minutes,
      hours: Math.round((minutes / 60) * 10) / 10,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  return { totalMinutes, totalHours, targetHours, achievementRate, bySubject };
}

export interface DebtAccountComputed {
  account: DebtAccount;
  /** Signed opening balance: + means they owe you, − means you owe them. */
  openingBalance: number;
  /** Money that went from you to them (lending + your repayments). */
  youGave: number;
  /** Money that came from them to you (borrowing + their recoveries / paying on your behalf). */
  theyGave: number;
  /** Signed net balance: + they owe you, − you owe them, 0 settled. */
  netBalance: number;
  direction: 'they_owe' | 'you_owe' | 'settled';
  /** Absolute outstanding amount (always ≥ 0). */
  closingBalance: number;
}

/** Signed opening balance for a person account (+ = they owe you). */
export function signedOpening(account: DebtAccount): number {
  const v = Number(account.openingBalance) || 0;
  return account.accountType === 'receivable' ? v : -v;
}

export interface FinancialSummary {
  totalIncome: number; // I
  totalExpenses: number; // E (strictly excludes debt_repayment & lending)
  totalLent: number; // L
  totalBorrowed: number; // B
  totalDebtRepaid: number; // R_B
  totalLendingRecovered: number; // R_L
  netCashFlow: number; // I + B + R_L - E - L - R_B
  outstandingPayable: number; // Money you owe others (closing)
  outstandingReceivable: number; // Money others owe you (closing)
  byCategory: Array<{ category: string; amount: number; share: number }>;
  debtAccounts: DebtAccountComputed[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Single source of truth for financial calculations across Daily, Weekly, Monthly, and Finance screens.
 * - `periodTransactions`: transactions within the requested period (day/week/month/all).
 * - `allTransactions`: full history used to compute accurate closing debt balances across opening + all activity.
 */
export function computeFinancialSummary(
  periodTransactions: Transaction[],
  allTransactions: Transaction[],
  debtAccounts: DebtAccount[]
): FinancialSummary {
  let totalIncome = 0;
  let totalExpenses = 0;
  let totalLent = 0;
  let totalBorrowed = 0;
  let totalDebtRepaid = 0;
  let totalLendingRecovered = 0;

  const catTotals = new Map<string, number>();

  for (const tx of periodTransactions) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;

    switch (tx.type) {
      case 'income':
        totalIncome += amt;
        break;
      case 'expense':
        totalExpenses += amt;
        catTotals.set(tx.category, (catTotals.get(tx.category) || 0) + amt);
        break;
      case 'lending':
        totalLent += amt;
        break;
      case 'borrowing':
        totalBorrowed += amt;
        break;
      case 'debt_repayment':
        totalDebtRepaid += amt;
        break;
      case 'lending_recovery':
        totalLendingRecovered += amt;
        break;
    }
  }

  const netCashFlow = round2(
    totalIncome + totalBorrowed + totalLendingRecovered - totalExpenses - totalLent - totalDebtRepaid
  );

  const byCategory = Array.from(catTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount: round2(amount),
      share: totalExpenses > 0 ? Math.round((amount / totalExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // One row per person: a single signed net balance.
  // Lending to someone and borrowing from the same person offset each other.
  const computedAccounts: DebtAccountComputed[] = debtAccounts.map((account) => {
    let youGave = 0;
    let theyGave = 0;

    for (const tx of allTransactions) {
      if (tx.debtAccountId !== account.id) continue;
      const amt = Number(tx.amount) || 0;
      if (amt <= 0) continue;
      if (tx.type === 'lending' || tx.type === 'debt_repayment') youGave += amt;
      if (tx.type === 'borrowing' || tx.type === 'lending_recovery') theyGave += amt;
    }

    const opening = signedOpening(account);
    const netBalance = round2(opening + youGave - theyGave);
    return {
      account,
      openingBalance: round2(opening),
      youGave: round2(youGave),
      theyGave: round2(theyGave),
      netBalance,
      direction: netBalance > 0.001 ? 'they_owe' : netBalance < -0.001 ? 'you_owe' : 'settled',
      closingBalance: round2(Math.abs(netBalance)),
    };
  });

  // Unlinked borrowing/lending (no person account) still count toward totals.
  // A transaction whose account was deleted is treated as unlinked too.
  const accountIds = new Set(debtAccounts.map((a) => a.id));
  let unlinkedPayable = 0;
  let unlinkedReceivable = 0;
  for (const tx of allTransactions) {
    if (tx.debtAccountId && accountIds.has(tx.debtAccountId)) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'borrowing') unlinkedPayable += amt;
    if (tx.type === 'debt_repayment') unlinkedPayable -= amt;
    if (tx.type === 'lending') unlinkedReceivable += amt;
    if (tx.type === 'lending_recovery') unlinkedReceivable -= amt;
  }

  const outstandingPayable = round2(
    Math.max(0, unlinkedPayable) +
      computedAccounts.filter((d) => d.netBalance < 0).reduce((acc, d) => acc + d.closingBalance, 0)
  );

  const outstandingReceivable = round2(
    Math.max(0, unlinkedReceivable) +
      computedAccounts.filter((d) => d.netBalance > 0).reduce((acc, d) => acc + d.closingBalance, 0)
  );

  return {
    totalIncome: round2(totalIncome),
    totalExpenses: round2(totalExpenses),
    totalLent: round2(totalLent),
    totalBorrowed: round2(totalBorrowed),
    totalDebtRepaid: round2(totalDebtRepaid),
    totalLendingRecovered: round2(totalLendingRecovered),
    netCashFlow,
    outstandingPayable,
    outstandingReceivable,
    byCategory,
    debtAccounts: computedAccounts,
  };
}

/**
 * Validates financial business rules before persisting a transaction:
 * - Rejects zero/negative amounts
 * - Repayments & recoveries need a person (selected account or typed name)
 * Overpaying is allowed: with one net balance per person it simply flips who owes whom.
 */
export function validateTransactionInput(
  input: {
    amount: number;
    type: TransactionType;
    debtAccountId: string;
    personName?: string;
    editingTransactionId?: string;
  },
  _allTransactions: Transaction[],
  debtAccounts: DebtAccount[]
): string | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return 'Transaction amount must be greater than zero.';
  }
  if (input.amount > 1_000_000_000) {
    return 'Transaction amount exceeds supported limit.';
  }

  if (input.type === 'debt_repayment' || input.type === 'lending_recovery') {
    if (!input.debtAccountId && !(input.personName || '').trim()) {
      return input.type === 'debt_repayment'
        ? 'Select or type the person you are repaying.'
        : 'Select or type the person who paid you back.';
    }
    if (input.debtAccountId && !debtAccounts.some((a) => a.id === input.debtAccountId)) {
      return 'Linked person account was not found.';
    }
  }

  return null;
}

/** Find a person account by name (case/space-insensitive), regardless of direction. */
export function findDebtAccountByName(debtAccounts: DebtAccount[], name: string): DebtAccount | undefined {
  const key = name.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!key) return undefined;
  return debtAccounts.find((a) => a.personName.trim().replace(/\s+/g, ' ').toLowerCase() === key);
}

export function computeLifeBalanceAverage(ratings: LifeRatings): number {
  const sum = LIFE_SECTORS.reduce((acc, s) => acc + (Number(ratings[s.key]) || 0), 0);
  return Math.round((sum / LIFE_SECTORS.length) * 10) / 10;
}

export function formatCurrency(amount: number, symbol: string): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}
