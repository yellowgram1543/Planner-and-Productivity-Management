import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePlanner } from '../context/PlannerContext';
import {
  computeFinancialSummary,
  computeHabitMetrics,
  computeStudyMetrics,
  computeTaskMetrics,
  evaluateHabitSuccess,
  formatCurrency,
} from '../services/analyticsEngine';
import {
  createHabit,
  deleteHabit,
  updateHabit,
  saveDailyEntry,
  saveWeeklyReview,
  upsertHabitLog,
} from '../services/plannerDb';
import {
  MOOD_LEVELS,
  type Habit,
  type HabitFrequency,
  type HabitTrackingType,
} from '../types/planner';
import {
  formatShortDate,
  formatWeekdayShort,
  formatWeekRange,
  getTodayStr,
  getWeekBounds,
  parseDateStr,
  shiftDate,
} from '../utils/dates';

export const WeeklyPlannerView: React.FC = () => {
  const {
    user,
    profile,
    selectedWeekStart,
    openWeekly,
    openDaily,
    openMonthly,
    tasks,
    habits,
    habitLogs,
    dailyEntries,
    studySessions,
    transactions,
    debtAccounts,
    weeklyReviews,
  } = usePlanner();

  const today = getTodayStr();
  const bounds = useMemo(
    () => getWeekBounds(selectedWeekStart, profile.weekStartsOn),
    [selectedWeekStart, profile.weekStartsOn]
  );
  const prevBounds = useMemo(
    () => getWeekBounds(shiftDate(bounds.weekStart, -7), profile.weekStartsOn),
    [bounds.weekStart, profile.weekStartsOn]
  );
  const weekStartDt = parseDateStr(bounds.weekStart);

  // Habit log lookup map
  const logMap = useMemo(() => {
    const m = new Map<string, (typeof habitLogs)[number]>();
    for (const l of habitLogs) {
      m.set(`${l.habitId}_${l.date}`, l);
    }
    return m;
  }, [habitLogs]);

  // Weekly automatic aggregations
  const weekTasks = useMemo(
    () => tasks.filter((t) => t.dueDate >= bounds.weekStart && t.dueDate <= bounds.weekEnd),
    [tasks, bounds]
  );
  const prevWeekTasks = useMemo(
    () => tasks.filter((t) => t.dueDate >= prevBounds.weekStart && t.dueDate <= prevBounds.weekEnd),
    [tasks, prevBounds]
  );

  const taskMetrics = useMemo(() => computeTaskMetrics(weekTasks, today), [weekTasks, today]);
  const prevTaskMetrics = useMemo(() => computeTaskMetrics(prevWeekTasks, today), [prevWeekTasks, today]);

  const activeHabits = useMemo(() => habits.filter((h) => h.active), [habits]);
  const habitMetrics = useMemo(
    () => computeHabitMetrics(activeHabits, habitLogs, bounds.days),
    [activeHabits, habitLogs, bounds.days]
  );

  const weekStudy = useMemo(
    () =>
      computeStudyMetrics(
        studySessions.filter((s) => s.date >= bounds.weekStart && s.date <= bounds.weekEnd),
        profile.dailyStudyTargetHours,
        7
      ),
    [studySessions, bounds, profile.dailyStudyTargetHours]
  );

  const weekFinance = useMemo(
    () =>
      computeFinancialSummary(
        transactions.filter((tx) => tx.date >= bounds.weekStart && tx.date <= bounds.weekEnd),
        transactions,
        debtAccounts
      ),
    [transactions, debtAccounts, bounds]
  );

  const prevWeekFinance = useMemo(
    () =>
      computeFinancialSummary(
        transactions.filter((tx) => tx.date >= prevBounds.weekStart && tx.date <= prevBounds.weekEnd),
        transactions,
        debtAccounts
      ),
    [transactions, debtAccounts, prevBounds]
  );

  // Weekly review form
  const existingReview = weeklyReviews[bounds.weekStart];
  const [focusAttention, setFocusAttention] = useState('');
  const [priorities, setPriorities] = useState('');
  const [thingsToAvoid, setThingsToAvoid] = useState('');
  const [weeklyGoal, setWeeklyGoal] = useState('');
  const [endReflection, setEndReflection] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [savedReview, setSavedReview] = useState(false);

  useEffect(() => {
    setFocusAttention(existingReview?.focusAttention || '');
    setPriorities(existingReview?.priorities || '');
    setThingsToAvoid(existingReview?.thingsToAvoid || '');
    setWeeklyGoal(existingReview?.weeklyGoal || '');
    setEndReflection(existingReview?.endReflection || '');
    setSavedReview(false);
  }, [bounds.weekStart]);

  // Add Habit form
  const [showAddHabit, setShowAddHabit] = useState(false);
  const [habitName, setHabitName] = useState('');
  const [habitTarget, setHabitTarget] = useState(1);
  const [habitUnit, setHabitUnit] = useState('done');
  const [habitType, setHabitType] = useState<HabitTrackingType>('boolean');
  const [habitFreq, setHabitFreq] = useState<HabitFrequency>('daily');

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !habitName.trim()) return;
    await createHabit(user.uid, {
      name: habitName.trim(),
      targetValue: habitTarget,
      unit: habitUnit.trim() || 'done',
      trackingType: habitType,
      frequency: habitFreq,
    });
    setHabitName('');
    setHabitTarget(1);
    setHabitUnit('done');
    setHabitType('boolean');
    setShowAddHabit(false);
  };

  // Edit Habit state
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editHabitName, setEditHabitName] = useState('');
  const [editHabitTarget, setEditHabitTarget] = useState(1);
  const [editHabitUnit, setEditHabitUnit] = useState('done');
  const [editHabitType, setEditHabitType] = useState<HabitTrackingType>('boolean');
  const [editHabitFreq, setEditHabitFreq] = useState<HabitFrequency>('daily');
  const [editHabitSaving, setEditHabitSaving] = useState(false);

  const openEditHabitModal = (habit: Habit) => {
    setEditingHabit(habit);
    setEditHabitName(habit.name);
    setEditHabitTarget(habit.targetValue);
    setEditHabitUnit(habit.unit);
    setEditHabitType(habit.trackingType);
    setEditHabitFreq(habit.frequency);
  };

  const handleSaveHabitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingHabit || !editHabitName.trim()) return;
    setEditHabitSaving(true);
    try {
      await updateHabit(user.uid, editingHabit.id, {
        name: editHabitName.trim(),
        targetValue: editHabitTarget,
        unit: editHabitUnit.trim() || 'done',
        trackingType: editHabitType,
        frequency: editHabitFreq,
      });
      setEditingHabit(null);
    } finally {
      setEditHabitSaving(false);
    }
  };

  const handleToggleHabitCell = async (habit: (typeof activeHabits)[number], dateStr: string) => {
    if (!user) return;
    const existing = logMap.get(`${habit.id}_${dateStr}`);
    const currentlySuccess = evaluateHabitSuccess(habit, existing);
    const nextCompleted = !currentlySuccess;
    await upsertHabitLog(user.uid, habit.id, dateStr, {
      value: nextCompleted ? habit.targetValue : 0,
      completed: nextCompleted,
      skipped: false,
    });
  };

  const handleMoodPick = async (dateStr: string, level: number) => {
    if (!user) return;
    const entry = dailyEntries[dateStr];
    await saveDailyEntry(user.uid, dateStr, {
      thoughts: entry?.thoughts ?? '',
      skincareStatus: entry?.skincareStatus ?? {},
      studyTargetHours: entry?.studyTargetHours ?? profile.dailyStudyTargetHours,
      moodLevel: level,
      moodNote: entry?.moodNote ?? '',
    });
  };

  const handleSaveReview = async () => {
    if (!user) return;
    setSavingReview(true);
    try {
      await saveWeeklyReview(user.uid, bounds.weekStart, {
        focusAttention,
        priorities,
        thingsToAvoid,
        weeklyGoal,
        endReflection,
      });
      setSavedReview(true);
      window.setTimeout(() => setSavedReview(false), 2000);
    } finally {
      setSavingReview(false);
    }
  };

  const moodChartData = useMemo(
    () =>
      bounds.days.map((d) => ({
        day: formatWeekdayShort(d),
        date: d,
        mood: dailyEntries[d]?.moodLevel || null,
      })),
    [bounds.days, dailyEntries]
  );

  const expenseDelta = weekFinance.totalExpenses - prevWeekFinance.totalExpenses;
  const prodDelta = taskMetrics.completionRate - prevTaskMetrics.completionRate;

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <button
            type="button"
            onClick={() => openMonthly(weekStartDt.getFullYear(), weekStartDt.getMonth() + 1)}
            className="text-xs font-mono text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
          >
            ← Monthly Calendar
          </button>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            Weekly Chart
          </h1>
          <p className="text-xs font-mono text-[#5C5A54] dark:text-[#A8A49B] mt-1">
            {formatWeekRange(bounds.weekStart, bounds.weekEnd)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openWeekly(shiftDate(bounds.weekStart, -7))}
            aria-label="Previous week"
            className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openWeekly(today)}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            This Week
          </button>
          <button
            type="button"
            onClick={() => openWeekly(shiftDate(bounds.weekStart, 7))}
            aria-label="Next week"
            className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Three Separate Productivity Metrics (Section 8.4) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Task Completion Rate</p>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {taskMetrics.completionRate}%
            </span>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
              {taskMetrics.completed}/{taskMetrics.eligible} tasks
            </span>
          </div>
          <p className="mt-2 text-xs font-mono text-[#7A7770] tabular-nums">
            {prodDelta === 0 ? 'Even with last week' : `${prodDelta > 0 ? '+' : ''}${prodDelta}% vs last week`}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Habit Consistency</p>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#2D6A4F] dark:text-[#52B788]">
              {habitMetrics.consistencyRate}%
            </span>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
              {habitMetrics.successful}/{habitMetrics.scheduled} met
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7A7770]">
            Minimum &amp; maximum rules evaluated separately
          </p>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Study Target Achievement</p>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#6D597A] dark:text-[#C5B3D6]">
              {weekStudy.achievementRate}%
            </span>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
              {weekStudy.totalHours}h / {weekStudy.targetHours}h
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7A7770]">
            Auto-summed from daily study sessions
          </p>
        </div>
      </section>

      {/* Handwritten Page 3: Habit Tracker 7-Day Grid */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-medium">Habit Tracker</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Click any day cell to log completion · Click a day header to jump into that Daily Planner
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddHabit((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] hover:bg-[#EFECE5] dark:hover:bg-[#242320] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Habit</span>
          </button>
        </div>

        {showAddHabit && (
          <form
            onSubmit={handleAddHabit}
            className="p-4 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29] grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Habit name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={habitName}
                onChange={(e) => setHabitName(e.target.value)}
                placeholder="e.g., Morning walk or No sugar"
                className="w-full px-2.5 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Rule type</label>
              <select
                value={habitType}
                onChange={(e) => setHabitType(e.target.value as HabitTrackingType)}
                className="w-full px-2 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
              >
                <option value="boolean">Daily check</option>
                <option value="min">Minimum target</option>
                <option value="max">Maximum limit</option>
                <option value="time">By time</option>
              </select>
            </div>
            <div className="flex gap-2">
              <div className="w-16">
                <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Target</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={habitTarget}
                  onChange={(e) => setHabitTarget(Number(e.target.value) || 1)}
                  className="w-full px-2 py-1.5 text-sm font-mono rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Unit</label>
                <input
                  type="text"
                  maxLength={30}
                  value={habitUnit}
                  onChange={(e) => setHabitUnit(e.target.value)}
                  className="w-full px-2 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <select
                value={habitFreq}
                onChange={(e) => setHabitFreq(e.target.value as HabitFrequency)}
                className="flex-1 px-2 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium rounded bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse">
            <thead>
              <tr className="border-b border-[#E4E0D8] dark:border-[#2E2D29] text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                <th className="py-2.5 pr-4 text-left font-medium w-60">Habit &amp; Rule</th>
                {bounds.days.map((d) => {
                  const isToday = d === today;
                  return (
                    <th key={d} className="py-2 px-1 text-center font-medium">
                      <button
                        type="button"
                        onClick={() => openDaily(d)}
                        className={`inline-flex flex-col items-center px-2 py-1 rounded hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer ${
                          isToday ? 'text-[#2D6A4F] dark:text-[#52B788] font-semibold' : ''
                        }`}
                      >
                        <span>{formatWeekdayShort(d)}</span>
                        <span className="font-mono text-[10px] opacity-75">{d.slice(8)}</span>
                      </button>
                    </th>
                  );
                })}
                <th className="py-2.5 pl-3 text-right font-medium w-20">Week</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
              {activeHabits.map((habit) => {
                const weekHits = bounds.days.filter((d) =>
                  evaluateHabitSuccess(habit, logMap.get(`${habit.id}_${d}`))
                ).length;

                return (
                  <tr key={habit.id} className="group">
                    <td className="py-3 pr-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{habit.name}</p>
                          <p className="text-[11px] text-[#7A7770] dark:text-[#8E8A82]">
                            {habit.trackingType === 'max'
                              ? `Max ${habit.targetValue} ${habit.unit}`
                              : habit.trackingType === 'min'
                              ? `Min ${habit.targetValue} ${habit.unit}`
                              : habit.frequency}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditHabitModal(habit)}
                            aria-label={`Edit ${habit.name}`}
                            className="opacity-0 group-hover:opacity-100 p-1 text-[#7A7770] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9] transition-opacity cursor-pointer"
                            title="Edit habit"
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => user && void deleteHabit(user.uid, habit.id)}
                            aria-label={`Remove ${habit.name}`}
                            className="opacity-0 group-hover:opacity-100 p-1 text-[#8E8A82] hover:text-[#B91C1C] transition-opacity cursor-pointer"
                            title="Delete habit"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {bounds.days.map((d) => {
                      const log = logMap.get(`${habit.id}_${d}`);
                      const met = evaluateHabitSuccess(habit, log);
                      return (
                        <td key={d} className="py-2 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => void handleToggleHabitCell(habit, d)}
                            aria-label={`${habit.name} on ${d}: ${met ? 'completed' : 'not completed'}`}
                            className={`w-8 h-8 mx-auto rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                              met
                                ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white'
                                : 'border-[#D5CFC4] dark:border-[#3A3832] bg-[#FAF9F6] dark:bg-[#141413] hover:border-[#2D6A4F]'
                            }`}
                          >
                            {met && <Check className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-3 pl-3 text-right font-mono text-xs tabular-nums text-[#5C5A54] dark:text-[#A8A49B]">
                      {weekHits}/{habit.frequency === 'weekly' ? 1 : 7}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Focus Attention for This Week + End Reflection (Handwritten Page 3, 1000 chars each) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3.5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-medium">Focus Attention for This Week</h2>
            <span className="font-mono text-xs text-[#7A7770] tabular-nums">
              {focusAttention.length}/1000
            </span>
          </div>
          <textarea
            rows={4}
            maxLength={1000}
            value={focusAttention}
            onChange={(e) => setFocusAttention(e.target.value)}
            onBlur={() => void handleSaveReview()}
            placeholder="Main focus points and intentions for the week..."
            className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Top 3 Priorities
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={priorities}
                onChange={(e) => setPriorities(e.target.value)}
                onBlur={() => void handleSaveReview()}
                placeholder="1. ... 2. ... 3. ..."
                className="w-full px-2.5 py-1.5 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Things to Avoid
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={thingsToAvoid}
                onChange={(e) => setThingsToAvoid(e.target.value)}
                onBlur={() => void handleSaveReview()}
                placeholder="Distractions or traps to sidestep..."
                className="w-full px-2.5 py-1.5 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-medium">End-of-Week Reflection</h2>
              <span className="font-mono text-xs text-[#7A7770] tabular-nums">
                {endReflection.length}/1000
              </span>
            </div>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              What went well? What did I struggle with? What did I learn? What should I improve next week?
            </p>
            <textarea
              rows={7}
              maxLength={1000}
              value={endReflection}
              onChange={(e) => setEndReflection(e.target.value)}
              onBlur={() => void handleSaveReview()}
              placeholder="Write your end-of-week reflection..."
              className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => void handleSaveReview()}
              disabled={savingReview}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {savedReview ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savingReview ? 'Saving...' : savedReview ? 'Saved' : 'Save Weekly Review'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Weekly Expenses Track (Auto-Calculated) & 7-Day Mood Tracker */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
            <h2 className="font-display text-lg font-medium">Weekly Expenses Track</h2>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Auto-aggregated
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Total Actual Spent</p>
              <p className="font-mono text-lg font-semibold tabular-nums mt-0.5 text-[#C86D51]">
                {formatCurrency(weekFinance.totalExpenses, profile.currencySymbol)}
              </p>
              <p className="text-[11px] font-mono text-[#7A7770] mt-0.5 tabular-nums">
                {expenseDelta === 0
                  ? 'Same as prev week'
                  : `${expenseDelta > 0 ? '+' : ''}${formatCurrency(expenseDelta, profile.currencySymbol)} vs prev`}
              </p>
            </div>
            <div className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#EFECE5] dark:border-[#2A2925]">
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Net Cash Movement</p>
              <p className="font-mono text-lg font-semibold tabular-nums mt-0.5">
                {formatCurrency(weekFinance.netCashFlow, profile.currencySymbol)}
              </p>
              <p className="text-[11px] font-mono text-[#7A7770] mt-0.5 tabular-nums">
                Income: {formatCurrency(weekFinance.totalIncome, profile.currencySymbol)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs py-2 border-y border-[#EFECE5] dark:border-[#2A2925] font-mono tabular-nums">
            <span>Outstanding Debt (To Give): {formatCurrency(weekFinance.outstandingPayable, profile.currencySymbol)}</span>
            <span>Receivable (To Take): {formatCurrency(weekFinance.outstandingReceivable, profile.currencySymbol)}</span>
          </div>

          {weekFinance.byCategory.length === 0 ? (
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-2">
              No expense transactions recorded in this week yet.
            </p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[#7A7770] border-b border-[#EFECE5] dark:border-[#2A2925]">
                  <th className="py-1.5 text-left font-medium">Tag</th>
                  <th className="py-1.5 text-right font-medium">Amount Spent</th>
                  <th className="py-1.5 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] font-mono tabular-nums">
                {weekFinance.byCategory.map((c) => (
                  <tr key={c.category}>
                    <td className="py-2 font-sans">{c.category}</td>
                    <td className="py-2 text-right">
                      {formatCurrency(c.amount, profile.currencySymbol)}
                    </td>
                    <td className="py-2 text-right text-[#7A7770]">{c.share}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* 7-Day Mood Tracker & Trend */}
        <div className="lg:col-span-6 bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
            <h2 className="font-display text-lg font-medium">7-Day Mood Tracker</h2>
            <span className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">1 (Very low) – 5 (Very good)</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {bounds.days.map((d) => {
              const curLevel = dailyEntries[d]?.moodLevel || 0;
              return (
                <div key={d} className="space-y-1 text-center">
                  <button
                    type="button"
                    onClick={() => openDaily(d)}
                    className="text-[11px] font-medium text-[#5C5A54] dark:text-[#A8A49B] hover:text-[#2D6A4F] cursor-pointer"
                  >
                    {formatWeekdayShort(d)}
                  </button>
                  <div className="flex flex-col gap-1">
                    {[5, 4, 3, 2, 1].map((lvl) => {
                      const active = curLevel === lvl;
                      const info = MOOD_LEVELS.find((m) => m.level === lvl)!;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => void handleMoodPick(d, lvl)}
                          title={`${formatShortDate(d)} — ${info.label}`}
                          className={`h-6 rounded text-[11px] font-mono transition-colors cursor-pointer border ${
                            active
                              ? 'text-white font-semibold'
                              : 'border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] text-[#7A7770] hover:border-[#2D6A4F]'
                          }`}
                          style={active ? { backgroundColor: info.color, borderColor: info.color } : undefined}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="h-36 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={moodChartData} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => [
                    MOOD_LEVELS.find((m) => m.level === Number(value))?.label || String(value),
                    'Mood',
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="mood"
                  stroke="#2D6A4F"
                  strokeWidth={2}
                  dot={{ r: 4, fill: '#2D6A4F' }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Edit Habit Modal */}
      {editingHabit && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setEditingHabit(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-between">
              <h3 className="font-display text-lg font-medium">Edit Habit</h3>
              <button
                type="button"
                onClick={() => setEditingHabit(null)}
                aria-label="Close modal"
                className="p-1 rounded hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveHabitEdit(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Habit Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={100}
                  value={editHabitName}
                  onChange={(e) => setEditHabitName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Rule Type
                  </label>
                  <select
                    value={editHabitType}
                    onChange={(e) => setEditHabitType(e.target.value as HabitTrackingType)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    <option value="boolean">Daily check</option>
                    <option value="min">Minimum target</option>
                    <option value="max">Maximum limit</option>
                    <option value="time">By time</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Frequency
                  </label>
                  <select
                    value={editHabitFreq}
                    onChange={(e) => setEditHabitFreq(e.target.value as HabitFrequency)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Target Value
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={editHabitTarget}
                    onChange={(e) => setEditHabitTarget(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Unit
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={editHabitUnit}
                    onChange={(e) => setEditHabitUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingHabit(null)}
                  className="px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs font-medium hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editHabitSaving}
                  className="px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {editHabitSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
