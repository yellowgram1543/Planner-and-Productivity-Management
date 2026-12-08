import type { Task } from '../types/planner';
import { matchesRecurrence } from './dates';

/**
 * Recurring tasks are a single document, but each day they appear on is its own
 * "occurrence" with its own done/not-done state, stored in `completedDates`.
 * Non-recurring tasks keep using `status` exactly as before.
 */

const MAX_COMPLETED_DATES = 400;

export function isRecurringTask(task: Pick<Task, 'recurrence'>): boolean {
  return !!task.recurrence && task.recurrence !== 'none';
}

export function isTaskDoneOn(task: Task, date: string): boolean {
  if (isRecurringTask(task)) return (task.completedDates || []).includes(date);
  return task.status === 'completed';
}

/** The task as it appears on one date: dueDate = that date, status = that day's state. */
export function occurrenceOf(task: Task, date: string): Task {
  if (!isRecurringTask(task)) return task;
  if (task.status === 'archived' || task.status === 'cancelled') return { ...task, dueDate: date };
  const done = isTaskDoneOn(task, date);
  return { ...task, dueDate: date, status: done ? 'completed' : 'pending' };
}

/** Task occurrences on one date. Archived are always hidden; cancelled unless includeCancelled. */
export function tasksOnDate(tasks: Task[], date: string, includeCancelled = false): Task[] {
  const out: Task[] = [];
  for (const t of tasks) {
    if (t.status === 'archived') continue;
    if (!includeCancelled && t.status === 'cancelled') continue;
    if (matchesRecurrence(t.dueDate, t.recurrence, date)) out.push(occurrenceOf(t, date));
  }
  return out;
}

/** All task occurrences across a list of dates (for week / month / trend metrics). */
export function tasksInDates(tasks: Task[], dates: string[]): Task[] {
  return dates.flatMap((d) => tasksOnDate(tasks, d));
}

/** The update that toggles a task's completion for one date. */
export function toggleTaskUpdate(
  task: Task,
  date: string
): Partial<Pick<Task, 'status' | 'completedAt' | 'completedDates'>> {
  if (isRecurringTask(task)) {
    const current = task.completedDates || [];
    const next = current.includes(date)
      ? current.filter((d) => d !== date)
      : [...current, date].sort().slice(-MAX_COMPLETED_DATES);
    return { completedDates: next };
  }
  const done = task.status === 'completed';
  return {
    status: done ? 'pending' : 'completed',
    completedAt: done ? '' : new Date().toISOString(),
  };
}

/** Overdue carry-over candidates: only one-off tasks (a missed day of a recurring task isn't carried). */
export function overdueOneOffTasks(tasks: Task[], beforeDate: string): Task[] {
  return tasks.filter(
    (t) => !isRecurringTask(t) && (t.status === 'pending' || t.status === 'in_progress') && t.dueDate < beforeDate
  );
}
