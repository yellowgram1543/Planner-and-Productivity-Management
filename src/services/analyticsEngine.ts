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
 * Skipped logs are excluded from scheduled denominator so intentional skips don't penalize.
 */
export function computeHabitMetrics(
  habits: Habit[],
  habitLogs: HabitLog[],
  dates: string[]
): HabitConsistencyMetrics {
  const activeHabits = habits.filter((h) => h.active);
  if (activeHabits.length === 0 || dates.length === 0) {
    return { scheduled: 0, successful: 0, consistencyRate: 0 };
  }

  const logMap = new Map<string, HabitLog>();
  for (const log of habitLogs) {
    logMap.set(`${log.habitId}_${log.date}`, log);
  }

  let scheduled = 0;
  let successful = 0;

  for (const habit of activeHabits) {
    if (habit.frequency === 'weekly') {
      // Weekly habit counts once per 7-day chunk (minimum 1)
      const weeksCount = Math.max(1, Math.ceil(dates.length / 7));
      scheduled += weeksCount;
      const successes = dates.filter((d) => evaluateHabitSuccess(habit, logMap.get(`${habit.id}_${d}`))).length;
      successful += Math.min(weeksCount, successes);
    } else {
      for (const date of dates) {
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
  openingBalance: number;
  newAdditions: number;
  repayments: number;
  closingBalance: number;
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

  // Compute exact closing balances for every debt account (Opening + New - Repayments)
  const computedAccounts: DebtAccountComputed[] = debtAccounts.map((account) => {
    let newAdditions = 0;
    let repayments = 0;

    for (const tx of allTransactions) {
      if (tx.debtAccountId !== account.id) continue;
      const amt = Number(tx.amount) || 0;
      if (account.accountType === 'payable') {
        if (tx.type === 'borrowing') newAdditions += amt;
        if (tx.type === 'debt_repayment') repayments += amt;
      } else {
        if (tx.type === 'lending') newAdditions += amt;
        if (tx.type === 'lending_recovery') repayments += amt;
      }
    }

    const closingBalance = round2(Math.max(0, account.openingBalance + newAdditions - repayments));
    return {
      account,
      openingBalance: round2(account.openingBalance),
      newAdditions: round2(newAdditions),
      repayments: round2(repayments),
      closingBalance,
    };
  });

  // Also include unlinked borrowing/lending transactions so totals never silently drop
  let unlinkedPayable = 0;
  let unlinkedReceivable = 0;
  for (const tx of allTransactions) {
    if (tx.debtAccountId) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'borrowing') unlinkedPayable += amt;
    if (tx.type === 'debt_repayment') unlinkedPayable -= amt;
    if (tx.type === 'lending') unlinkedReceivable += amt;
    if (tx.type === 'lending_recovery') unlinkedReceivable -= amt;
  }

  const outstandingPayable = round2(
    Math.max(0, unlinkedPayable) +
      computedAccounts
        .filter((d) => d.account.accountType === 'payable')
        .reduce((acc, d) => acc + d.closingBalance, 0)
  );

  const outstandingReceivable = round2(
    Math.max(0, unlinkedReceivable) +
      computedAccounts
        .filter((d) => d.account.accountType === 'receivable')
        .reduce((acc, d) => acc + d.closingBalance, 0)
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
 * - Requires linked debt account for repayments & recoveries
 * - Rejects repayments exceeding outstanding payable / receivable balance
 */
export function validateTransactionInput(
  input: {
    amount: number;
    type: TransactionType;
    debtAccountId: string;
    editingTransactionId?: string;
  },
  allTransactions: Transaction[],
  debtAccounts: DebtAccount[]
): string | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return 'Transaction amount must be greater than zero.';
  }
  if (input.amount > 1_000_000_000) {
    return 'Transaction amount exceeds supported limit.';
  }

  if (input.type === 'debt_repayment' || input.type === 'lending_recovery') {
    if (!input.debtAccountId) {
      return input.type === 'debt_repayment'
        ? 'Select the debt account you are repaying.'
        : 'Select the lending account you are recovering from.';
    }
    const account = debtAccounts.find((a) => a.id === input.debtAccountId);
    if (!account) {
      return 'Linked debt account was not found.';
    }
    if (input.type === 'debt_repayment' && account.accountType !== 'payable') {
      return 'Debt repayment must be linked to a Payable (money you owe) account.';
    }
    if (input.type === 'lending_recovery' && account.accountType !== 'receivable') {
      return 'Lending recovery must be linked to a Receivable (money owed to you) account.';
    }

    const otherTxs = allTransactions.filter((t) => t.id !== input.editingTransactionId);
    const summary = computeFinancialSummary(otherTxs, otherTxs, [account]);
    const currentOutstanding = summary.debtAccounts[0]?.closingBalance ?? 0;

    if (input.amount > currentOutstanding + 0.001) {
      return `Repayment (${input.amount.toFixed(2)}) exceeds the outstanding balance (${currentOutstanding.toFixed(2)}) for ${account.personName}.`;
    }
  }

  return null;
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
