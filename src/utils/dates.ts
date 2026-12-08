const pad2 = (n: number) => String(n).padStart(2, '0');

/** Local-timezone YYYY-MM-DD formatter (prevents UTC midnight drift). */
export function formatDateStr(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayStr(): string {
  return formatDateStr(new Date());
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateStr(dt);
}

export function getYearMonthStr(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

export function parseYearMonthStr(ym: string): { year: number; month: number } {
  const [y, m] = ym.split('-').map(Number);
  return { year: y || new Date().getFullYear(), month: m || 1 };
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const dt = new Date(year, month - 1 + delta, 1, 12, 0, 0);
  return { year: dt.getFullYear(), month: dt.getMonth() + 1 };
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getWeekBounds(
  dateStr: string,
  weekStartsOn: 'monday' | 'sunday' = 'monday'
): { weekStart: string; weekEnd: string; days: string[] } {
  const dt = parseDateStr(dateStr);
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const offset = weekStartsOn === 'monday' ? (dow === 0 ? -6 : 1 - dow) : -dow;
  const start = new Date(dt);
  start.setDate(dt.getDate() + offset);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(formatDateStr(d));
  }
  return { weekStart: days[0], weekEnd: days[6], days };
}

export interface CalendarWeekRow {
  weekIndex: number; // 1..6
  weekStart: string; // Monday (or Sunday) YYYY-MM-DD — shared across month boundary!
  spansPrevMonth: boolean;
  spansNextMonth: boolean;
  days: Array<{
    dateStr: string;
    dayNum: number;
    inCurrentMonth: boolean;
    isWeekend: boolean;
    isToday: boolean;
  }>;
}

/**
 * Generates exact calendar rows (4, 5, or 6 rows) with leap-year accuracy.
 * Weeks spanning a month boundary share the exact same `weekStart` identifier
 * so opening Week 5 of Month A or Week 1 of Month B opens the same weekly planner.
 */
export function getMonthCalendarRows(
  year: number,
  month: number,
  weekStartsOn: 'monday' | 'sunday' = 'monday'
): CalendarWeekRow[] {
  const today = getTodayStr();
  const firstDay = new Date(year, month - 1, 1, 12, 0, 0);
  const lastDay = new Date(year, month, 0, 12, 0, 0);
  const { weekStart: gridStartStr } = getWeekBounds(formatDateStr(firstDay), weekStartsOn);
  const { weekEnd: gridEndStr } = getWeekBounds(formatDateStr(lastDay), weekStartsOn);

  const rows: CalendarWeekRow[] = [];
  let cursor = gridStartStr;
  let weekIndex = 1;

  while (cursor <= gridEndStr && weekIndex <= 6) {
    const weekDays: CalendarWeekRow['days'] = [];
    let spansPrevMonth = false;
    let spansNextMonth = false;

    for (let i = 0; i < 7; i++) {
      const dStr = shiftDate(cursor, i);
      const dt = parseDateStr(dStr);
      const dtMonth = dt.getMonth() + 1;
      const dtYear = dt.getFullYear();
      const inCurrentMonth = dtYear === year && dtMonth === month;
      if (!inCurrentMonth) {
        if (dtYear < year || (dtYear === year && dtMonth < month)) {
          spansPrevMonth = true;
        } else {
          spansNextMonth = true;
        }
      }
      const dow = dt.getDay();
      weekDays.push({
        dateStr: dStr,
        dayNum: dt.getDate(),
        inCurrentMonth,
        isWeekend: dow === 0 || dow === 6,
        isToday: dStr === today,
      });
    }

    rows.push({
      weekIndex,
      weekStart: cursor,
      spansPrevMonth,
      spansNextMonth,
      days: weekDays,
    });

    cursor = shiftDate(cursor, 7);
    weekIndex++;
  }

  return rows;
}

export function getMonthDates(year: number, month: number): string[] {
  const count = getDaysInMonth(year, month);
  const out: string[] = [];
  for (let d = 1; d <= count; d++) {
    out.push(`${year}-${pad2(month)}-${pad2(d)}`);
  }
  return out;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function getWeekdayHeaders(weekStartsOn: 'monday' | 'sunday' = 'monday') {
  if (weekStartsOn === 'sunday') {
    return [
      { short: 'Sun', letter: 'S', isWeekend: true },
      { short: 'Mon', letter: 'M', isWeekend: false },
      { short: 'Tue', letter: 'T', isWeekend: false },
      { short: 'Wed', letter: 'W', isWeekend: false },
      { short: 'Thu', letter: 'T', isWeekend: false },
      { short: 'Fri', letter: 'F', isWeekend: false },
      { short: 'Sat', letter: 'S', isWeekend: true },
    ];
  }
  return [
    { short: 'Mon', letter: 'M', isWeekend: false },
    { short: 'Tue', letter: 'T', isWeekend: false },
    { short: 'Wed', letter: 'W', isWeekend: false },
    { short: 'Thu', letter: 'T', isWeekend: false },
    { short: 'Fri', letter: 'F', isWeekend: false },
    { short: 'Sat', letter: 'S', isWeekend: true },
    { short: 'Sun', letter: 'S', isWeekend: true },
  ];
}

export function formatHumanDate(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatWeekdayShort(dateStr: string): string {
  const dt = parseDateStr(dateStr);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatWeekRange(weekStart: string, weekEnd: string): string {
  const s = parseDateStr(weekStart);
  const e = parseDateStr(weekEnd);
  const sameYear = s.getFullYear() === e.getFullYear();
  const sStr = s.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  const eStr = e.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${sStr} – ${eStr}`;
}

export function matchesRecurrence(
  baseDateStr: string,
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | undefined,
  targetDateStr: string
): boolean {
  if (baseDateStr === targetDateStr) return true;
  if (!recurrence || recurrence === 'none') return false;
  if (targetDateStr < baseDateStr) return false;

  const baseDt = parseDateStr(baseDateStr);
  const targetDt = parseDateStr(targetDateStr);

  if (recurrence === 'daily') {
    return targetDateStr >= baseDateStr;
  }
  if (recurrence === 'weekly') {
    return baseDt.getDay() === targetDt.getDay() && targetDateStr >= baseDateStr;
  }
  if (recurrence === 'monthly') {
    // A task on the 31st falls on the last day of shorter months (30th, 28th/29th Feb).
    const lastDay = getDaysInMonth(targetDt.getFullYear(), targetDt.getMonth() + 1);
    return Math.min(baseDt.getDate(), lastDay) === targetDt.getDate() && targetDateStr >= baseDateStr;
  }
  if (recurrence === 'yearly') {
    if (baseDt.getMonth() !== targetDt.getMonth() || targetDateStr < baseDateStr) return false;
    // 29 Feb falls on 28 Feb in non-leap years.
    const lastDay = getDaysInMonth(targetDt.getFullYear(), targetDt.getMonth() + 1);
    return Math.min(baseDt.getDate(), lastDay) === targetDt.getDate();
  }
  return false;
}

