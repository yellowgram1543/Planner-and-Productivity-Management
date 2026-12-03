import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import {
  computeFinancialSummary,
  computeHabitMetrics,
  computeLifeBalanceAverage,
  computeStudyMetrics,
  computeTaskMetrics,
  formatCurrency,
} from '../services/analyticsEngine';
import {
  createCommitment,
  deleteCommitment,
  saveMonthlyReview,
  updateCommitment,
} from '../services/plannerDb';
import {
  DEFAULT_LIFE_RATINGS,
  LIFE_SECTORS,
  MOOD_LEVELS,
  type Commitment,
  type CommitmentStatus,
  type LifeRatings,
  type LifeSectorKey,
} from '../types/planner';
import {
  formatShortDate,
  getMonthCalendarRows,
  getMonthDates,
  getTodayStr,
  getWeekdayHeaders,
  getYearMonthStr,
  matchesRecurrence,
  MONTH_NAMES,
  shiftMonth,
} from '../utils/dates';

const REFLECTION_PROMPTS: Array<{
  key:
    | 'whatKeptAvoiding'
    | 'whatLearned'
    | 'whatDeservesAttention'
    | 'habitStopped'
    | 'whatChanged'
    | 'keepThePoint'
    | 'pickTheCue';
  label: string;
  placeholder: string;
}> = [
  { key: 'whatKeptAvoiding', label: 'What I kept avoiding', placeholder: 'Tasks, conversations, or habits postponed...' },
  { key: 'whatLearned', label: 'What I learned', placeholder: 'Skills, insights, or patterns noticed this month...' },
  { key: 'whatDeservesAttention', label: 'What deserves attention next month', placeholder: 'Top priorities to carry forward...' },
  { key: 'habitStopped', label: 'The habit I stopped', placeholder: 'Unhelpful pattern reduced or stopped...' },
  { key: 'whatChanged', label: 'What changed?', placeholder: 'Shifts in routine, energy, or perspective...' },
  { key: 'keepThePoint', label: 'Keep the point', placeholder: 'Core practice worth preserving...' },
  { key: 'pickTheCue', label: 'Pick the cue', placeholder: 'Trigger or reminder to anchor next month...' },
];

/**
 * Interactive 8-Sector 10-Bar Wheel of Life (Handwritten Page 5: "10 bars click acc to satisfaction in the sector").
 */
const LifeBalanceWheel: React.FC<{
  ratings: LifeRatings;
  onChange: (sector: LifeSectorKey, value: number) => void;
}> = ({ ratings, onChange }) => {
  const cx = 180;
  const cy = 180;
  const innerR = 26;
  const maxR = 132;
  const ringStep = (maxR - innerR) / 10;
  const sectorAngle = (2 * Math.PI) / LIFE_SECTORS.length;
  const sectorColors = [
    '#2D6A4F',
    '#C86D51',
    '#40916C',
    '#6D597A',
    '#B5838D',
    '#D4A373',
    '#52796F',
    '#7F5539',
  ];

  const polar = (r: number, angleRad: number) => ({
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  });

  const arcSegmentPath = (r1: number, r2: number, a1: number, a2: number) => {
    const p1 = polar(r2, a1);
    const p2 = polar(r2, a2);
    const p3 = polar(r1, a2);
    const p4 = polar(r1, a1);
    return `M ${p1.x} ${p1.y} A ${r2} ${r2} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${r1} ${r1} 0 0 0 ${p4.x} ${p4.y} Z`;
  };

  const avg = computeLifeBalanceAverage(ratings);

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="shrink-0 flex justify-center w-full">
        <svg viewBox="0 0 360 360" className="w-[300px] h-[300px] sm:w-[340px] sm:h-[340px] select-none">
          {LIFE_SECTORS.map((sector, sIdx) => {
            const startAngle = -Math.PI / 2 + sIdx * sectorAngle + 0.03;
            const endAngle = -Math.PI / 2 + (sIdx + 1) * sectorAngle - 0.03;
            const midAngle = (startAngle + endAngle) / 2;
            const value = ratings[sector.key] || 0;
            const labelPos = polar(maxR + 22, midAngle);
            const color = sectorColors[sIdx % sectorColors.length];

            return (
              <g key={sector.key}>
                {Array.from({ length: 10 }, (_, barIdx) => {
                  const level = barIdx + 1;
                  const r1 = innerR + barIdx * ringStep + 1;
                  const r2 = innerR + (barIdx + 1) * ringStep - 1;
                  const filled = level <= value;
                  return (
                    <path
                      key={level}
                      d={arcSegmentPath(r1, r2, startAngle, endAngle)}
                      fill={filled ? color : 'transparent'}
                      fillOpacity={filled ? 0.35 + (level / 10) * 0.55 : 0}
                      stroke="currentColor"
                      strokeOpacity={filled ? 0.3 : 0.16}
                      strokeWidth={0.8}
                      className="cursor-pointer transition-opacity hover:fill-opacity-90"
                      onClick={() => onChange(sector.key, level)}
                    >
                      <title>{`${sector.label}: ${level}/10`}</title>
                    </path>
                  );
                })}
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-[#1C1B18] dark:fill-[#F2EFE9] text-[10px] font-medium"
                >
                  {sector.label}
                </text>
              </g>
            );
          })}
          <circle
            cx={cx}
            cy={cy}
            r={innerR - 2}
            className="fill-white dark:fill-[#1C1C1A] stroke-[#E4E0D8] dark:stroke-[#2E2D29]"
          />
          <text
            x={cx}
            y={cy - 2}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-[#1C1B18] dark:fill-[#F2EFE9] font-mono text-[13px] font-semibold"
          >
            {avg.toFixed(1)}
          </text>
          <text
            x={cx}
            y={cy + 11}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-[#7A7770] text-[8px] font-mono"
          >
            /10
          </text>
        </svg>
      </div>

      {/* Individual Category Ratings Grid placed comfortably below the wheel */}
      <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
        {LIFE_SECTORS.map((sector, sIdx) => {
          const val = ratings[sector.key] || 0;
          const color = sectorColors[sIdx % sectorColors.length];
          return (
            <div
              key={sector.key}
              className="px-3.5 py-2.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1B18] dark:text-[#F2EFE9]">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span>{sector.label}</span>
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#44423D] dark:text-[#C5C1B8]">
                  {val}/10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={val}
                onChange={(e) => onChange(sector.key, Number(e.target.value))}
                aria-label={`${sector.label} rating`}
                style={{ accentColor: color }}
                className="w-full h-1.5 cursor-pointer"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MonthlyPlannerView: React.FC = () => {
  const {
    user,
    profile,
    selectedYear,
    selectedMonth,
    openMonthly,
    openWeekly,
    openDaily,
    openYear,
    tasks,
    habits,
    habitLogs,
    dailyEntries,
    commitments,
    studySessions,
    transactions,
    debtAccounts,
    monthlyReviews,
  } = usePlanner();

  const today = getTodayStr();
  const ym = getYearMonthStr(selectedYear, selectedMonth);
  const prevYMObj = shiftMonth(selectedYear, selectedMonth, -1);
  const prevYM = getYearMonthStr(prevYMObj.year, prevYMObj.month);

  const calendarRows = useMemo(
    () => getMonthCalendarRows(selectedYear, selectedMonth, profile.weekStartsOn),
    [selectedYear, selectedMonth, profile.weekStartsOn]
  );
  const weekdayHeaders = useMemo(
    () => getWeekdayHeaders(profile.weekStartsOn),
    [profile.weekStartsOn]
  );
  const monthDates = useMemo(() => getMonthDates(selectedYear, selectedMonth), [selectedYear, selectedMonth]);

  // Month aggregates (automatic, single source of truth)
  const monthTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status === 'archived' || t.status === 'cancelled') return false;
      return monthDates.some((dStr) => matchesRecurrence(t.dueDate, t.recurrence, dStr));
    });
  }, [tasks, monthDates]);
  const taskMetrics = useMemo(() => computeTaskMetrics(monthTasks, today), [monthTasks, today]);
  const habitMetrics = useMemo(
    () => computeHabitMetrics(habits, habitLogs, monthDates),
    [habits, habitLogs, monthDates]
  );
  const studyMetrics = useMemo(
    () =>
      computeStudyMetrics(
        studySessions.filter((s) => s.date.startsWith(ym)),
        profile.dailyStudyTargetHours,
        monthDates.length
      ),
    [studySessions, ym, profile.dailyStudyTargetHours, monthDates.length]
  );
  const monthFinance = useMemo(
    () =>
      computeFinancialSummary(
        transactions.filter((tx) => tx.date.startsWith(ym)),
        transactions,
        debtAccounts
      ),
    [transactions, debtAccounts, ym]
  );
  const prevMonthFinance = useMemo(
    () =>
      computeFinancialSummary(
        transactions.filter((tx) => tx.date.startsWith(prevYM)),
        transactions,
        debtAccounts
      ),
    [transactions, debtAccounts, prevYM]
  );

  // Per-day task, mood & event indicators for calendar cells
  const dayIndicators = useMemo(() => {
    const map = new Map<string, { total: number; done: number; mood: number }>();
    for (const dStr of monthDates) {
      let total = 0;
      let done = 0;
      for (const t of tasks) {
        if (t.status === 'archived' || t.status === 'cancelled') continue;
        if (matchesRecurrence(t.dueDate, t.recurrence, dStr)) {
          total++;
          if (t.status === 'completed') done++;
        }
      }
      const entry = dailyEntries[dStr];
      const mood = entry?.moodLevel || 0;
      if (total > 0 || mood > 0) {
        map.set(dStr, { total, done, mood });
      }
    }
    return map;
  }, [tasks, dailyEntries, monthDates]);

  const sortEvents = (a: Commitment, b: Commitment) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const aAllDay = a.startTime === 'All day';
    const bAllDay = b.startTime === 'All day';
    if (aAllDay && !bAllDay) return -1;
    if (!aAllDay && bAllDay) return 1;
    return a.startTime.localeCompare(b.startTime);
  };

  const eventsByDate = useMemo(() => {
    const map = new Map<string, Commitment[]>();
    for (const dStr of monthDates) {
      const dayList: Commitment[] = [];
      for (const c of commitments) {
        if (c.status === 'cancelled') continue;
        if (matchesRecurrence(c.date, c.recurrence, dStr)) {
          dayList.push(c);
        }
      }
      dayList.sort(sortEvents);
      map.set(dStr, dayList);
    }
    return map;
  }, [commitments, monthDates]);

  const monthEvents = useMemo(() => {
    const list: Commitment[] = [];
    for (const dStr of monthDates) {
      const dayEvs = eventsByDate.get(dStr) || [];
      for (const ev of dayEvs) {
        if (!list.some((item) => item.id === ev.id)) {
          list.push(ev);
        }
      }
    }
    return list.sort(sortEvents);
  }, [eventsByDate, monthDates]);

  // Event Add / Edit Modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Commitment | null>(null);
  const [eventDate, setEventDate] = useState(today);
  const [eventTitle, setEventTitle] = useState('');
  const [eventAllDay, setEventAllDay] = useState(true);
  const [eventStartTime, setEventStartTime] = useState('09:00');
  const [eventEndTime, setEventEndTime] = useState('10:00');
  const [eventLocation, setEventLocation] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [eventRecurrence, setEventRecurrence] = useState<'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'>('none');
  const [eventStatus, setEventStatus] = useState<CommitmentStatus>('upcoming');
  const [eventSaving, setEventSaving] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);

  const openAddEvent = (dateStr?: string) => {
    const defaultDate = dateStr || (today.startsWith(ym) ? today : `${ym}-01`);
    setEditingEvent(null);
    setEventDate(defaultDate);
    setEventTitle('');
    setEventAllDay(true);
    setEventStartTime('09:00');
    setEventEndTime('10:00');
    setEventLocation('');
    setEventNotes('');
    setEventRecurrence('none');
    setEventStatus('upcoming');
    setEventError(null);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: Commitment) => {
    const isAllDay = ev.startTime === 'All day';
    setEditingEvent(ev);
    setEventDate(ev.date);
    setEventTitle(ev.title);
    setEventAllDay(isAllDay);
    setEventStartTime(isAllDay ? '09:00' : ev.startTime);
    setEventEndTime(isAllDay ? '10:00' : ev.endTime);
    setEventLocation(ev.location || '');
    setEventNotes(ev.notes || '');
    setEventRecurrence(ev.recurrence || 'none');
    setEventStatus(ev.status);
    setEventError(null);
    setEventModalOpen(true);
  };

  const closeEventModal = () => {
    setEventModalOpen(false);
    setEditingEvent(null);
    setEventError(null);
  };

  useEffect(() => {
    if (!eventModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEventModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [eventModalOpen]);

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedTitle = eventTitle.trim();
    if (!trimmedTitle) {
      setEventError('Please enter an event title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      setEventError('Please select a valid date.');
      return;
    }
    const startVal = eventAllDay ? 'All day' : eventStartTime.trim() || '09:00';
    const endVal = eventAllDay ? 'All day' : eventEndTime.trim() || '10:00';

    setEventSaving(true);
    setEventError(null);
    try {
      if (editingEvent) {
        await updateCommitment(user.uid, editingEvent.id, {
          title: trimmedTitle,
          date: eventDate,
          startTime: startVal,
          endTime: endVal,
          location: eventLocation.trim(),
          notes: eventNotes.trim(),
          status: eventStatus,
          recurrence: eventRecurrence,
        });
      } else {
        await createCommitment(user.uid, {
          title: trimmedTitle,
          date: eventDate,
          startTime: startVal,
          endTime: endVal,
          location: eventLocation.trim(),
          notes: eventNotes.trim(),
          status: 'upcoming',
          recurrence: eventRecurrence,
        });
      }
      closeEventModal();
    } catch {
      setEventError('Could not save event. Please try again.');
    } finally {
      setEventSaving(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!user) return;
    setEventSaving(true);
    try {
      await deleteCommitment(user.uid, id);
      if (editingEvent?.id === id) {
        closeEventModal();
      }
    } finally {
      setEventSaving(false);
    }
  };

  const modalDayEvents = useMemo(
    () => eventsByDate.get(eventDate) || [],
    [eventsByDate, eventDate]
  );

  // Monthly Review editable state
  const existingReview = monthlyReviews[ym];
  const [weeklyGoals, setWeeklyGoals] = useState<Record<string, string>>({});
  const [generalReflection, setGeneralReflection] = useState('');
  const [prompts, setPrompts] = useState({
    whatKeptAvoiding: '',
    whatLearned: '',
    whatDeservesAttention: '',
    habitStopped: '',
    whatChanged: '',
    keepThePoint: '',
    pickTheCue: '',
  });
  const [lifeRatings, setLifeRatings] = useState<LifeRatings>(DEFAULT_LIFE_RATINGS);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setWeeklyGoals(existingReview?.weeklyGoals || {});
    setGeneralReflection(existingReview?.generalReflection || '');
    setPrompts({
      whatKeptAvoiding: existingReview?.whatKeptAvoiding || '',
      whatLearned: existingReview?.whatLearned || '',
      whatDeservesAttention: existingReview?.whatDeservesAttention || '',
      habitStopped: existingReview?.habitStopped || '',
      whatChanged: existingReview?.whatChanged || '',
      keepThePoint: existingReview?.keepThePoint || '',
      pickTheCue: existingReview?.pickTheCue || '',
    });
    setLifeRatings({ ...DEFAULT_LIFE_RATINGS, ...(existingReview?.lifeRatings || {}) });
    setSavedFlag(false);
  }, [ym, existingReview]);

  const handleSaveReview = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await saveMonthlyReview(user.uid, ym, selectedYear, selectedMonth, {
        weeklyGoals,
        generalReflection,
        ...prompts,
        lifeRatings,
      });
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const expenseDelta = monthFinance.totalExpenses - prevMonthFinance.totalExpenses;

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <button
            type="button"
            onClick={() => openYear(selectedYear)}
            className="text-xs font-mono text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
          >
            ← {selectedYear} Year Explorer
          </button>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const p = shiftMonth(selectedYear, selectedMonth, -1);
              openMonthly(p.year, p.month);
            }}
            className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              openMonthly(now.getFullYear(), now.getMonth() + 1);
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            This Month
          </button>
          <button
            type="button"
            onClick={() => {
              const n = shiftMonth(selectedYear, selectedMonth, 1);
              openMonthly(n.year, n.month);
            }}
            className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Auto-Aggregated Monthly Performance Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Task Completion</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1">{taskMetrics.completionRate}%</p>
          <p className="text-xs font-mono text-[#7A7770] mt-1 tabular-nums">
            {taskMetrics.completed}/{taskMetrics.eligible} eligible
          </p>
        </div>
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Habit Consistency</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1">{habitMetrics.consistencyRate}%</p>
          <p className="text-xs font-mono text-[#7A7770] mt-1 tabular-nums">
            {habitMetrics.successful}/{habitMetrics.scheduled} logged
          </p>
        </div>
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Study Logged</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1">{studyMetrics.totalHours}h</p>
          <p className="text-xs font-mono text-[#7A7770] mt-1 tabular-nums">
            {studyMetrics.achievementRate}% of {studyMetrics.targetHours}h
          </p>
        </div>
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Monthly Actual Spent</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1 text-[#C86D51]">
            {formatCurrency(monthFinance.totalExpenses, profile.currencySymbol)}
          </p>
          <p className="text-xs font-mono text-[#7A7770] mt-1 tabular-nums">
            {expenseDelta === 0
              ? 'Same as last month'
              : `${expenseDelta > 0 ? '+' : ''}${formatCurrency(expenseDelta, profile.currencySymbol)} vs prev`}
          </p>
        </div>
      </section>

      {/* Auto-Generated Monthly Calendar (4–6 Rows, Leap-Year Accurate, Sage Weekdays / Peach Weekends) */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-medium">Monthly Calendar</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-0.5">
              Click + on any date to add an event · Click an event to edit · Click a date to open Daily Planner
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddEvent()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] active:scale-[0.99] text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-1.5 mb-1.5">
              <div className="text-[11px] font-mono text-[#7A7770] flex items-center justify-center">
                WK
              </div>
              {weekdayHeaders.map((h) => (
                <div
                  key={h.short}
                  className={`py-1.5 rounded text-center text-xs font-medium ${
                    h.isWeekend
                      ? 'bg-[#FCECE6] dark:bg-[#2E201C] text-[#9C4A33] dark:text-[#E7A38E]'
                      : 'bg-[#E9EFEA] dark:bg-[#1E2E26] text-[#1F4E3A] dark:text-[#8CE0B4]'
                  }`}
                >
                  {h.short}
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              {calendarRows.map((row) => (
                <div key={row.weekStart} className="grid grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-1.5">
                  <button
                    type="button"
                    onClick={() => openWeekly(row.weekStart)}
                    title={`Open Week ${row.weekIndex} (${row.weekStart})`}
                    className="rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] hover:border-[#2D6A4F] hover:text-[#2D6A4F] dark:hover:text-[#52B788] flex flex-col items-center justify-center font-mono text-xs cursor-pointer transition-colors"
                  >
                    <span>W{row.weekIndex}</span>
                    {(row.spansPrevMonth || row.spansNextMonth) && (
                      <span className="text-[9px] text-[#C86D51]">cont.</span>
                    )}
                  </button>

                  {row.days.map((day) => {
                    const ind = dayIndicators.get(day.dateStr);
                    const dayEvents = eventsByDate.get(day.dateStr) || [];
                    const moodInfo = ind?.mood ? MOOD_LEVELS.find((m) => m.level === ind.mood) : null;
                    return (
                      <div
                        key={day.dateStr}
                        onClick={() => openDaily(day.dateStr)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openDaily(day.dateStr);
                          }
                        }}
                        className={`group min-h-[104px] p-2 rounded-md border text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer ${
                          day.isToday
                            ? 'border-[#2D6A4F] dark:border-[#52B788] bg-[#E9EFEA]/55 dark:bg-[#1E2E26]/65'
                            : !day.inCurrentMonth
                            ? 'border-[#EFECE5] dark:border-[#22211E] bg-[#FAF9F6]/60 dark:bg-[#141413]/40 opacity-55 hover:opacity-90'
                            : day.isWeekend
                            ? 'border-[#F2DDD5] dark:border-[#332521] bg-[#FFFBF9] dark:bg-[#1B1817] hover:border-[#C86D51]'
                            : 'border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:border-[#2D6A4F]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 w-full">
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              day.isToday
                                ? 'font-semibold text-[#2D6A4F] dark:text-[#52B788]'
                                : 'text-[#44423D] dark:text-[#C5C1B8]'
                            }`}
                          >
                            {day.dayNum}
                          </span>

                          <div className="flex items-center gap-1">
                            {moodInfo && (
                              <span
                                className="font-mono text-[10px] font-medium"
                                style={{ color: moodInfo.color }}
                                title={`Mood: ${moodInfo.label}`}
                              >
                                M{moodInfo.short}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openAddEvent(day.dateStr);
                              }}
                              title={`Add event on ${day.dateStr}`}
                              aria-label={`Add event on ${day.dateStr}`}
                              className="w-5 h-5 rounded flex items-center justify-center text-[#7A7770] hover:text-[#2D6A4F] dark:hover:text-[#52B788] hover:bg-[#E9EFEA] dark:hover:bg-[#1E2E26] opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Event Entries */}
                        {dayEvents.length > 0 && (
                          <div className="space-y-1 w-full">
                            {dayEvents.slice(0, 2).map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditEvent(ev);
                                }}
                                title={`${ev.startTime === 'All day' ? 'All day' : `${ev.startTime}–${ev.endTime}`} · ${ev.title}`}
                                className={`w-full text-left px-1.5 py-0.5 rounded text-[11px] leading-tight truncate transition-colors cursor-pointer ${
                                  ev.status === 'completed'
                                    ? 'bg-[#EFECE5] dark:bg-[#272622] text-[#7A7770] line-through'
                                    : 'bg-[#F3EEF6] dark:bg-[#2A2230] text-[#513D5E] dark:text-[#D5C4E3] hover:bg-[#E7DDEF] dark:hover:bg-[#352A3D]'
                                }`}
                              >
                                {ev.startTime !== 'All day' && (
                                  <span className="font-mono text-[10px] opacity-75 mr-1 tabular-nums">
                                    {ev.startTime}
                                  </span>
                                )}
                                <span className="font-medium">{ev.title}</span>
                              </button>
                            ))}
                            {dayEvents.length > 2 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAddEvent(day.dateStr);
                                }}
                                className="w-full text-left px-1 text-[10px] font-mono text-[#6D597A] dark:text-[#C5B3D6] hover:underline cursor-pointer"
                              >
                                +{dayEvents.length - 2} more
                              </button>
                            )}
                          </div>
                        )}

                        {/* Compact Task Count Footer */}
                        {ind && ind.total > 0 && (
                          <p className="text-[10px] font-mono tabular-nums text-[#7A7770] truncate mt-auto">
                            {ind.done}/{ind.total} tasks
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Monthly Events Schedule Strip */}
        <div className="pt-4 border-t border-[#EFECE5] dark:border-[#2A2925] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F2EFE9]">
                Events in {MONTH_NAMES[selectedMonth - 1]}
              </h3>
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                Synced automatically with your Daily Planner Commitments
              </p>
            </div>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
              {monthEvents.length} {monthEvents.length === 1 ? 'event' : 'events'}
            </span>
          </div>

          {monthEvents.length === 0 ? (
            <div className="px-4 py-3.5 rounded-md border border-dashed border-[#DCD7CD] dark:border-[#34332E] bg-[#FAF9F6] dark:bg-[#141413] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                No events logged for {MONTH_NAMES[selectedMonth - 1]} yet. Add birthdays, exams, appointments, or deadlines directly onto the calendar.
              </p>
              <button
                type="button"
                onClick={() => openAddEvent()}
                className="text-xs font-medium text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
              >
                + Add first event
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-md bg-[#FAF9F6] dark:bg-[#141413]">
              {monthEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        user &&
                        void updateCommitment(user.uid, ev.id, {
                          status: ev.status === 'completed' ? 'upcoming' : 'completed',
                        })
                      }
                      aria-label={ev.status === 'completed' ? 'Mark event upcoming' : 'Mark event completed'}
                      className="mt-0.5 sm:mt-0 shrink-0 cursor-pointer"
                    >
                      {ev.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2D6A4F]" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#9B978E] hover:text-[#2D6A4F]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openDaily(ev.date)}
                      className="font-mono text-xs font-medium text-[#2D6A4F] dark:text-[#52B788] hover:underline shrink-0 tabular-nums w-20 text-left cursor-pointer"
                      title="Open in Daily Planner"
                    >
                      {formatShortDate(ev.date)}
                    </button>

                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          ev.status === 'completed'
                            ? 'line-through text-[#8E8A82]'
                            : 'font-medium text-[#1C1B18] dark:text-[#F2EFE9]'
                        }`}
                      >
                        {ev.title}
                      </p>
                      {(ev.location || ev.notes) && (
                        <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] truncate">
                          {ev.location}
                          {ev.location && ev.notes ? ' · ' : ''}
                          {ev.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                    <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
                      {ev.startTime === 'All day' ? 'All day' : `${ev.startTime}–${ev.endTime}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditEvent(ev)}
                      aria-label="Edit event"
                      className="p-1 text-[#7A7770] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEvent(ev.id)}
                      aria-label="Delete event"
                      className="p-1 text-[#7A7770] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Month Glance: Dynamic Weekly Goals (Week 1..Week N) */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-medium">Month Glance · Weekly Goals</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Dynamically matches all {calendarRows.length} calendar weeks of {MONTH_NAMES[selectedMonth - 1]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveReview()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            {savedFlag ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving...' : savedFlag ? 'Saved' : 'Save Monthly Plan'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {calendarRows.map((row) => {
            const key = `week${row.weekIndex}`;
            return (
              <div
                key={row.weekStart}
                className="border border-[#E4E0D8] dark:border-[#2E2D29] rounded-md p-3.5 bg-[#FAF9F6] dark:bg-[#141413] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-[#2D6A4F] dark:text-[#52B788]">
                    WEEK {row.weekIndex}
                  </span>
                  <button
                    type="button"
                    onClick={() => openWeekly(row.weekStart)}
                    className="inline-flex items-center gap-1 text-xs text-[#5C5A54] dark:text-[#A8A49B] hover:text-[#2D6A4F] cursor-pointer"
                  >
                    <span>Open week</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={weeklyGoals[key] || ''}
                  onChange={(e) => setWeeklyGoals((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={`Key milestones for Week ${row.weekIndex}...`}
                  className="w-full px-2.5 py-2 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] resize-none"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Monthly Finances Auto-Calculated Summary */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
          <div>
            <h2 className="font-display text-xl font-medium">Monthly Financial Overview</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Calculated automatically from your ledger · Debt repayments excluded from actual expenses
            </p>
          </div>
          <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
            Net Cash Flow: {formatCurrency(monthFinance.netCashFlow, profile.currencySymbol)}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
          <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Income</p>
            <p className="font-mono font-semibold tabular-nums mt-1 text-[#2D6A4F] dark:text-[#52B788]">
              {formatCurrency(monthFinance.totalIncome, profile.currencySymbol)}
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Actual Expenses</p>
            <p className="font-mono font-semibold tabular-nums mt-1 text-[#C86D51]">
              {formatCurrency(monthFinance.totalExpenses, profile.currencySymbol)}
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Debt Repaid</p>
            <p className="font-mono font-semibold tabular-nums mt-1">
              {formatCurrency(monthFinance.totalDebtRepaid, profile.currencySymbol)}
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Owed by You</p>
            <p className="font-mono font-semibold tabular-nums mt-1 text-[#B91C1C] dark:text-[#F87171]">
              {formatCurrency(monthFinance.outstandingPayable, profile.currencySymbol)}
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Owed to You</p>
            <p className="font-mono font-semibold tabular-nums mt-1 text-[#6D597A] dark:text-[#C5B3D6]">
              {formatCurrency(monthFinance.outstandingReceivable, profile.currencySymbol)}
            </p>
          </div>
        </div>

        {monthFinance.byCategory.length > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B]">
              Category Breakdown
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              {monthFinance.byCategory.map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{cat.category}</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(cat.amount, profile.currencySymbol)} ({cat.share}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EFECE5] dark:bg-[#2A2925] overflow-hidden">
                    <div
                      className="h-full bg-[#C86D51]"
                      style={{ width: `${cat.share}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Handwritten Page 5: Monthly Reflection + Interactive 8-Sector Life Satisfaction Wheel */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-medium">Monthly Reflection</h2>
            <span className="font-mono text-xs text-[#7A7770] tabular-nums">
              {generalReflection.length}/3000
            </span>
          </div>

          <textarea
            rows={6}
            maxLength={3000}
            value={generalReflection}
            onChange={(e) => setGeneralReflection(e.target.value)}
            placeholder="Freeform monthly review, highlights, turning points..."
            className="w-full px-3 py-2.5 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />

          <div className="space-y-3 pt-2">
            {REFLECTION_PROMPTS.map((item) => (
              <div key={item.key}>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  {item.label}
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={prompts[item.key]}
                  onChange={(e) => setPrompts((prev) => ({ ...prev, [item.key]: e.target.value }))}
                  placeholder={item.placeholder}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
              <div>
                <h2 className="font-display text-xl font-medium">Monthly Life Balance</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-0.5">
                  Click any of the 10 concentric bars per sector to rate satisfaction
                </p>
              </div>
              <span className="font-mono text-lg font-semibold text-[#2D6A4F] dark:text-[#52B788] tabular-nums">
                {computeLifeBalanceAverage(lifeRatings).toFixed(1)}/10
              </span>
            </div>

            <LifeBalanceWheel
              ratings={lifeRatings}
              onChange={(sector, value) => setLifeRatings((prev) => ({ ...prev, [sector]: value }))}
            />
          </div>

          <div className="pt-4 border-t border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-between gap-3">
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Saved monthly ratings feed directly into Analytics historical balance comparisons.
            </p>
            <button
              type="button"
              onClick={() => void handleSaveReview()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer shrink-0 disabled:opacity-50"
            >
              {savedFlag ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : savedFlag ? 'Saved' : 'Save Reflection & Ratings'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Add / Edit Monthly Event Modal */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={closeEventModal}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-medium">
                  {editingEvent ? 'Edit Event' : 'Add Calendar Event'}
                </h3>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Appears on this Monthly Calendar and in your Daily Commitments
                </p>
              </div>
              <button
                type="button"
                onClick={closeEventModal}
                aria-label="Close modal"
                className="p-1.5 rounded hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingEvent && modalDayEvents.length > 0 && (
              <div className="px-5 py-3 bg-[#FAF9F6] dark:bg-[#141413] border-b border-[#EFECE5] dark:border-[#2A2925] space-y-1.5">
                <p className="text-[11px] font-mono text-[#5C5A54] dark:text-[#A8A49B]">
                  Already scheduled on {formatShortDate(eventDate)}:
                </p>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {modalDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 text-xs px-2 py-1 rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    >
                      <button
                        type="button"
                        onClick={() => openEditEvent(ev)}
                        className="truncate text-left font-medium hover:text-[#2D6A4F] dark:hover:text-[#52B788] cursor-pointer"
                      >
                        {ev.title}
                      </button>
                      <span className="font-mono text-[11px] text-[#7A7770] shrink-0">
                        {ev.startTime === 'All day' ? 'All day' : `${ev.startTime}–${ev.endTime}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveEvent(e)} className="p-5 space-y-4">
              {eventError && (
                <p className="text-xs text-[#B91C1C] dark:text-[#F87171] bg-[#FEF2F2] dark:bg-[#2E1A1A] border border-[#FECACA] dark:border-[#5C2626] rounded px-3 py-2">
                  {eventError}
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  autoFocus
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g., Semester Exam, Dentist Appointment, Mom's Birthday"
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={eventAllDay}
                      onChange={(e) => setEventAllDay(e.target.checked)}
                      className="w-4 h-4 accent-[#2D6A4F] rounded cursor-pointer"
                    />
                    <span className="text-xs font-medium text-[#44423D] dark:text-[#C5C1B8]">
                      All-day event
                    </span>
                  </label>
                </div>
              </div>

              {!eventAllDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1 text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                      <Clock className="w-3 h-3" />
                      <span>Start Time</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={eventStartTime}
                      onChange={(e) => setEventStartTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                      <Clock className="w-3 h-3" />
                      <span>End Time</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={eventEndTime}
                      onChange={(e) => setEventEndTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="flex items-center gap-1 text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  <MapPin className="w-3 h-3" />
                  <span>Location (optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Room, address, or link"
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={eventNotes}
                  onChange={(e) => setEventNotes(e.target.value)}
                  placeholder="Preparation notes or details..."
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Recurrence Frequency
                </label>
                <select
                  value={eventRecurrence}
                  onChange={(e) => setEventRecurrence(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="none">One-off (Does not repeat)</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly (Birthdays, Anniversaries)</option>
                </select>
              </div>

              {editingEvent && (
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Status
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['upcoming', 'completed', 'cancelled'] as CommitmentStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEventStatus(st)}
                        className={`py-1.5 text-xs font-medium rounded-md border capitalize cursor-pointer transition-colors ${
                          eventStatus === st
                            ? 'border-[#2D6A4F] bg-[#E9EFEA] dark:bg-[#1E2E26] text-[#1F4E3A] dark:text-[#8CE0B4]'
                            : 'border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {editingEvent && (
                    <button
                      type="button"
                      disabled={eventSaving}
                      onClick={() => void handleDeleteEvent(editingEvent.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-[#FECACA] dark:border-[#5C2626] text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2E1A1A] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const d = eventDate;
                      closeEventModal();
                      openDaily(d);
                    }}
                    className="text-xs font-medium text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
                  >
                    Open Day
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeEventModal}
                    className="px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs font-medium hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={eventSaving}
                    className="px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    {eventSaving ? 'Saving...' : editingEvent ? 'Save Changes' : 'Add Event'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
