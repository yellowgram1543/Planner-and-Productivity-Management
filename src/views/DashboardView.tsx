import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Circle,
  Clock,
  Grid3X3,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import {
  computeFinancialSummary,
  computeHabitMetrics,
  computeStudyMetrics,
  computeTaskMetrics,
  formatCurrency,
} from '../services/analyticsEngine';
import { saveDailyEntry, updateTask } from '../services/plannerDb';
import { MOOD_LEVELS } from '../types/planner';
import {
  formatHumanDate,
  formatWeekRange,
  getTodayStr,
  getWeekBounds,
  MONTH_NAMES,
  parseDateStr,
} from '../utils/dates';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const DashboardView: React.FC = () => {
  const {
    user,
    profile,
    tasks,
    habits,
    habitLogs,
    dailyEntries,
    commitments,
    studySessions,
    transactions,
    debtAccounts,
    vocabulary,
    openDaily,
    openWeekly,
    openMonthly,
    openYear,
    setRoute,
    openQuickAdd,
    pomodoro,
    startFocus,
    pausePomodoro,
    resumePomodoro,
  } = usePlanner();

  const today = getTodayStr();
  const todayDt = parseDateStr(today);
  const weekBounds = getWeekBounds(today, profile.weekStartsOn);

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === today && t.status !== 'archived' && t.status !== 'cancelled'),
    [tasks, today]
  );
  const todayTaskMetrics = useMemo(() => computeTaskMetrics(todayTasks, today), [todayTasks, today]);

  const overdueCarryovers = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (t.status === 'pending' || t.status === 'in_progress') &&
          t.dueDate < today
      ),
    [tasks, today]
  );

  const weekTasks = useMemo(
    () => tasks.filter((t) => t.dueDate >= weekBounds.weekStart && t.dueDate <= weekBounds.weekEnd),
    [tasks, weekBounds]
  );
  const weekTaskMetrics = useMemo(() => computeTaskMetrics(weekTasks, today), [weekTasks, today]);

  const todayStudy = useMemo(
    () =>
      computeStudyMetrics(
        studySessions.filter((s) => s.date === today),
        profile.dailyStudyTargetHours,
        1
      ),
    [studySessions, today, profile.dailyStudyTargetHours]
  );

  const weekHabitMetrics = useMemo(
    () => computeHabitMetrics(habits, habitLogs, weekBounds.days),
    [habits, habitLogs, weekBounds.days]
  );

  const todayFinance = useMemo(
    () =>
      computeFinancialSummary(
        transactions.filter((tx) => tx.date === today),
        transactions,
        debtAccounts
      ),
    [transactions, debtAccounts, today]
  );

  const todayCommitments = useMemo(
    () =>
      commitments
        .filter((c) => c.date === today && c.status !== 'cancelled')
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [commitments, today]
  );

  const todayEntry = dailyEntries[today];
  const todayVocabCount = useMemo(
    () => vocabulary.filter((w) => w.dateLearned === today).length,
    [vocabulary, today]
  );

  const greeting = (() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const handleMoodPick = async (level: number) => {
    if (!user) return;
    await saveDailyEntry(user.uid, today, {
      thoughts: todayEntry?.thoughts ?? '',
      skincareStatus: todayEntry?.skincareStatus ?? {},
      studyTargetHours: todayEntry?.studyTargetHours ?? profile.dailyStudyTargetHours,
      moodLevel: level,
      moodNote: todayEntry?.moodNote ?? '',
    });
  };

  const handleToggleTask = async (taskId: string, currentlyCompleted: boolean) => {
    if (!user) return;
    await updateTask(user.uid, taskId, {
      status: currentlyCompleted ? 'pending' : 'completed',
      completedAt: currentlyCompleted ? '' : new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-8">
      {/* Editorial Greeting Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-6">
        <div>
          <p className="text-xs font-mono text-[#5C5A54] dark:text-[#A8A49B]">
            {formatHumanDate(today)}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight mt-1 text-balance">
            {greeting}, {profile.displayName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openDaily(today)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Open Today&apos;s Planner</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openQuickAdd('task')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Task</span>
          </button>
          <button
            type="button"
            onClick={() => openQuickAdd('transaction')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Log Expense</span>
          </button>
        </div>
      </section>

      {/* 4-Column Summary Strip (Single Elevation, Tabular Figures) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Today&apos;s Tasks</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {todayTaskMetrics.completed}/{todayTaskMetrics.eligible}
            </span>
            <span className="font-mono text-xs text-[#2D6A4F] dark:text-[#52B788] tabular-nums">
              {todayTaskMetrics.completionRate}% done
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-[#EFECE5] dark:bg-[#2A2925] overflow-hidden">
            <div
              className="h-full bg-[#2D6A4F] dark:bg-[#52B788] transition-all"
              style={{ width: `${todayTaskMetrics.completionRate}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Study Hours Today</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {todayStudy.totalHours}h
            </span>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
              Target {todayStudy.targetHours}h
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-[#EFECE5] dark:bg-[#2A2925] overflow-hidden">
            <div
              className="h-full bg-[#6D597A] dark:bg-[#B497C9] transition-all"
              style={{ width: `${todayStudy.achievementRate}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Weekly Habit Consistency</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {weekHabitMetrics.consistencyRate}%
            </span>
            <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
              {weekHabitMetrics.successful}/{weekHabitMetrics.scheduled} checks
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-[#EFECE5] dark:bg-[#2A2925] overflow-hidden">
            <div
              className="h-full bg-[#40916C] dark:bg-[#52B788] transition-all"
              style={{ width: `${weekHabitMetrics.consistencyRate}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Today&apos;s Actual Expenses</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#C86D51]">
              {formatCurrency(todayFinance.totalExpenses, profile.currencySymbol)}
            </span>
            <button
              type="button"
              onClick={() => setRoute('finance')}
              className="text-xs text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
            >
              Ledger
            </button>
          </div>
          <p className="mt-2.5 text-xs font-mono text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
            Debt owed: {formatCurrency(todayFinance.outstandingPayable, profile.currencySymbol)}
          </p>
        </div>
      </section>

      {/* Main Split Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Columns: Today's Tasks, Carryovers, Commitments */}
        <div className="lg:col-span-7 space-y-6">
          {/* Carryover Notice if overdue incomplete tasks exist */}
          {overdueCarryovers.length > 0 && (
            <div className="bg-[#FCECE6]/70 dark:bg-[#2D1F1B] border border-[#EBC7BA] dark:border-[#4D322A] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <RotateCcw className="w-4 h-4 text-[#B45309] dark:text-[#F59E0B] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">
                    {overdueCarryovers.length} incomplete {overdueCarryovers.length === 1 ? 'task' : 'tasks'} from earlier dates
                  </p>
                  <p className="text-xs text-[#5C5A54] dark:text-[#C5C1B8] mt-0.5">
                    Review and choose whether to carry over to today, reschedule, keep pending, or archive.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openDaily(today)}
                className="px-3.5 py-2 text-xs font-medium rounded-md bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#3D3B35] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap self-start sm:self-center"
              >
                Review Carryovers
              </button>
            </div>
          )}

          {/* Today's Tasks */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E0D8] dark:border-[#2E2D29]">
              <div>
                <h2 className="font-display text-lg font-medium">Today&apos;s Priorities</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Scheduled for {today} · Matrix-classified
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDaily(today)}
                className="text-xs font-medium text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
              >
                Open Matrix
              </button>
            </div>

            {todayTasks.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-[#5C5A54] dark:text-[#A8A49B]">
                  No tasks scheduled for today yet.
                </p>
                <button
                  type="button"
                  onClick={() => openQuickAdd('task')}
                  className="px-4 py-2 text-xs font-medium rounded-md bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
                >
                  Create your first task
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] mt-2">
                {todayTasks.slice(0, 7).map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <li key={task.id} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleTask(task.id, done)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] dark:text-[#52B788] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#9B978E] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              done ? 'line-through text-[#8E8A82]' : 'text-[#1C1B18] dark:text-[#F2EFE9]'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-xs text-[#7A7770] dark:text-[#8E8A82] mt-0.5">
                            {task.quadrant.replace('_', ' · ')} · {task.estimatedMinutes}m · {task.category}
                          </p>
                        </div>
                      </button>
                      <span
                        className={`text-xs font-mono shrink-0 ${
                          task.priority === 'high'
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : task.priority === 'medium'
                            ? 'text-[#B45309] dark:text-[#FBBF24]'
                            : 'text-[#5C5A54] dark:text-[#A8A49B]'
                        }`}
                      >
                        {task.priority}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Upcoming Commitments */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E0D8] dark:border-[#2E2D29]">
              <h2 className="font-display text-lg font-medium">Today&apos;s Commitments</h2>
              <button
                type="button"
                onClick={() => openDaily(today)}
                className="text-xs font-medium text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {todayCommitments.length === 0 ? (
              <p className="py-5 text-sm text-[#5C5A54] dark:text-[#A8A49B]">
                No fixed appointments scheduled for today.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] mt-2">
                {todayCommitments.map((c) => (
                  <li key={c.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{c.title}</p>
                      {c.location && (
                        <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] truncate">{c.location}</p>
                      )}
                    </div>
                    <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] shrink-0 tabular-nums">
                      {c.startTime === 'All day' ? 'All day' : `${c.startTime} – ${c.endTime}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right 5 Columns: Pomodoro, Daily Mood, Horizons Navigation */}
        <div className="lg:col-span-5 space-y-6">
          {/* Active Pomodoro Card */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#2D6A4F] dark:text-[#52B788]" />
                <h2 className="font-display text-lg font-medium">Pomodoro Focus</h2>
              </div>
              <button
                type="button"
                onClick={() => setRoute('focus')}
                className="text-xs font-medium text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
              >
                Full Timer
              </button>
            </div>

            <div className="flex items-center justify-between bg-[#F6F4EF] dark:bg-[#242320] rounded-md px-4 py-4">
              <div>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  {pomodoro.phase === 'idle'
                    ? `${pomodoro.focusMinutes}m focus preset`
                    : pomodoro.phase === 'paused'
                    ? 'Paused'
                    : pomodoro.phase === 'focus'
                    ? 'Focusing now'
                    : pomodoro.phase === 'long_break'
                    ? 'Long break'
                    : 'Short break'}
                </p>
                <p className="font-mono text-3xl font-semibold tabular-nums mt-0.5">
                  {formatClock(pomodoro.remainingSeconds)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {pomodoro.phase === 'idle' && (
                  <button
                    type="button"
                    onClick={startFocus}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start</span>
                  </button>
                )}
                {(pomodoro.phase === 'focus' || pomodoro.phase === 'short_break' || pomodoro.phase === 'long_break') && (
                  <button
                    type="button"
                    onClick={pausePomodoro}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#C86D51] hover:bg-[#B25C41] text-white text-xs font-medium cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>
                )}
                {pomodoro.phase === 'paused' && (
                  <button
                    type="button"
                    onClick={resumePomodoro}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Cycles completed this session: <span className="font-mono font-medium">{pomodoro.cyclesCompleted}</span>
              {' · '}Vocabulary today: <span className="font-mono font-medium">{todayVocabCount}/{profile.dailyVocabTarget}</span>
            </p>
          </div>

          {/* Quick Daily Mood Check-in */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-medium">Today&apos;s Mood</h2>
              <span className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                {todayEntry?.moodLevel
                  ? MOOD_LEVELS.find((m) => m.level === todayEntry.moodLevel)?.label
                  : 'Not logged'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {MOOD_LEVELS.map((m) => {
                const selected = todayEntry?.moodLevel === m.level;
                return (
                  <button
                    key={m.level}
                    type="button"
                    onClick={() => void handleMoodPick(m.level)}
                    className={`py-2 px-1 rounded-md border text-center transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#2D6A4F] bg-[#E9EFEA] dark:bg-[#1E2E26] text-[#1F4E3A] dark:text-[#8CE0B4] font-medium'
                        : 'border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B] hover:bg-[#F3F1EC] dark:hover:bg-[#242320]'
                    }`}
                  >
                    <span className="block font-mono text-sm">{m.short}</span>
                    <span className="block text-[10px] truncate mt-0.5">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connected Horizon Navigation (Year -> Month -> Week -> Day) */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-medium">Planning Horizons</h2>
              <span className="text-xs font-mono text-[#5C5A54] dark:text-[#A8A49B]">
                Week: {weekTaskMetrics.completionRate}%
              </span>
            </div>

            <div className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
              <button
                type="button"
                onClick={() => openYear(todayDt.getFullYear())}
                className="w-full py-3 flex items-center justify-between text-left hover:text-[#2D6A4F] dark:hover:text-[#52B788] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <Grid3X3 className="w-4 h-4 text-[#5C5A54]" />
                  <span>{todayDt.getFullYear()} Year Explorer (3×4)</span>
                </span>
                <ArrowUpRight className="w-4 h-4 opacity-60" />
              </button>

              <button
                type="button"
                onClick={() => openMonthly(todayDt.getFullYear(), todayDt.getMonth() + 1)}
                className="w-full py-3 flex items-center justify-between text-left hover:text-[#2D6A4F] dark:hover:text-[#52B788] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <Calendar className="w-4 h-4 text-[#5C5A54]" />
                  <span>{MONTH_NAMES[todayDt.getMonth()]} Monthly Planner</span>
                </span>
                <ArrowUpRight className="w-4 h-4 opacity-60" />
              </button>

              <button
                type="button"
                onClick={() => openWeekly(weekBounds.weekStart)}
                className="w-full py-3 flex items-center justify-between text-left hover:text-[#2D6A4F] dark:hover:text-[#52B788] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <CalendarRange className="w-4 h-4 text-[#5C5A54]" />
                  <span>Weekly Chart ({formatWeekRange(weekBounds.weekStart, weekBounds.weekEnd)})</span>
                </span>
                <ArrowUpRight className="w-4 h-4 opacity-60" />
              </button>

              <button
                type="button"
                onClick={() => openDaily(today)}
                className="w-full pt-3 flex items-center justify-between text-left hover:text-[#2D6A4F] dark:hover:text-[#52B788] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <CalendarDays className="w-4 h-4 text-[#5C5A54]" />
                  <span>Daily Planner & Matrix</span>
                </span>
                <ArrowUpRight className="w-4 h-4 opacity-60" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
