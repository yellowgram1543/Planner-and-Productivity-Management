import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Plus,
  RotateCcw,
  Save,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import {
  classifyTaskQuadrant,
  computeStudyMetrics,
  computeTaskMetrics,
} from '../services/analyticsEngine';
import {
  createCommitment,
  createStudySession,
  createTask,
  deleteCommitment,
  deleteStudySession,
  deleteTask,
  saveDailyEntry,
  updateCommitment,
  updateTask,
} from '../services/plannerDb';
import {
  MOOD_LEVELS,
  QUADRANT_META,
  TASK_CATEGORIES,
  type EnergyLevel,
  type SelfCareState,
  type Task,
  type TaskPriority,
  type TaskQuadrant,
} from '../types/planner';
import {
  formatHumanDate,
  formatWeekdayShort,
  getTodayStr,
  getWeekBounds,
  matchesRecurrence,
  shiftDate,
} from '../utils/dates';

const QUADRANTS_ORDER: TaskQuadrant[] = ['LT_HE', 'HT_HE', 'LT_LE', 'HT_LE'];

export const DailyPlannerView: React.FC = () => {
  const {
    user,
    profile,
    selectedDate,
    openDaily,
    openWeekly,
    tasks,
    dailyEntries,
    commitments,
    studySessions,
  } = usePlanner();

  const today = getTodayStr();
  const weekBounds = useMemo(
    () => getWeekBounds(selectedDate, profile.weekStartsOn),
    [selectedDate, profile.weekStartsOn]
  );

  const dayTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'archived' && matchesRecurrence(t.dueDate, t.recurrence, selectedDate)),
    [tasks, selectedDate]
  );
  const taskMetrics = useMemo(() => computeTaskMetrics(dayTasks, selectedDate), [dayTasks, selectedDate]);

  // Incomplete tasks from earlier dates eligible for Carryover Decision (Diagram 3)
  const [keptPendingIds, setKeptPendingIds] = useState<string[]>([]);
  const [rescheduleTarget, setRescheduleTarget] = useState<{ taskId: string; date: string } | null>(null);

  const carryoverCandidates = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            (t.status === 'pending' || t.status === 'in_progress') &&
            t.dueDate < selectedDate &&
            !keptPendingIds.includes(t.id)
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [tasks, selectedDate, keptPendingIds]
  );

  // Study sessions for this day
  const dayStudySessions = useMemo(
    () => studySessions.filter((s) => s.date === selectedDate),
    [studySessions, selectedDate]
  );
  const existingEntry = dailyEntries[selectedDate];
  const studyTarget = existingEntry?.studyTargetHours ?? profile.dailyStudyTargetHours;
  const studyMetrics = useMemo(
    () => computeStudyMetrics(dayStudySessions, studyTarget, 1),
    [dayStudySessions, studyTarget]
  );

  // Commitments for this day
  const dayCommitments = useMemo(
    () =>
      commitments
        .filter((c) => c.status !== 'cancelled' && matchesRecurrence(c.date, c.recurrence, selectedDate))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [commitments, selectedDate]
  );

  // Local state for Thoughts, Skincare, Mood
  const [thoughts, setThoughts] = useState('');
  const [skincareStatus, setSkincareStatus] = useState<Record<string, SelfCareState>>({});
  const [moodLevel, setMoodLevel] = useState(0);
  const [moodNote, setMoodNote] = useState('');
  const [savingJournal, setSavingJournal] = useState(false);
  const [savedJournal, setSavedJournal] = useState(false);

  useEffect(() => {
    setThoughts(existingEntry?.thoughts ?? '');
    setSkincareStatus(existingEntry?.skincareStatus ?? {});
    setMoodLevel(existingEntry?.moodLevel ?? 0);
    setMoodNote(existingEntry?.moodNote ?? '');
    setSavedJournal(false);
  }, [selectedDate, existingEntry]);

  const persistDailyEntry = async (overrides?: {
    thoughts?: string;
    skincareStatus?: Record<string, SelfCareState>;
    moodLevel?: number;
    moodNote?: string;
  }) => {
    if (!user) return;
    setSavingJournal(true);
    try {
      await saveDailyEntry(user.uid, selectedDate, {
        thoughts: overrides?.thoughts ?? thoughts,
        skincareStatus: overrides?.skincareStatus ?? skincareStatus,
        studyTargetHours: studyTarget,
        moodLevel: overrides?.moodLevel ?? moodLevel,
        moodNote: overrides?.moodNote ?? moodNote,
      });
      setSavedJournal(true);
      window.setTimeout(() => setSavedJournal(false), 1800);
    } finally {
      setSavingJournal(false);
    }
  };

  // Inline Add Task in Matrix
  const [addingQuadrant, setAddingQuadrant] = useState<TaskQuadrant | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskMinutes, setNewTaskMinutes] = useState(30);
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskCategory, setNewTaskCategory] = useState(profile.taskCategories?.[0] || 'Study');
  const [newTaskPillar, setNewTaskPillar] = useState(profile.taskPillars?.[0] || 'SDE');

  const openQuadrantAdd = (q: TaskQuadrant) => {
    setAddingQuadrant(q);
    setNewTaskTitle('');
    setNewTaskMinutes(q.startsWith('HT') ? 60 : 25);
    setNewTaskPriority('medium');
    setNewTaskCategory(profile.taskCategories?.[0] || 'Study');
    setNewTaskPillar(profile.taskPillars?.[0] || 'SDE');
  };

  const handleCreateMatrixTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !addingQuadrant || !newTaskTitle.trim()) return;
    const energyLevel: EnergyLevel = addingQuadrant.endsWith('HE') ? 'high' : 'low';
    await createTask(user.uid, {
      title: newTaskTitle.trim(),
      description: '',
      dueDate: selectedDate,
      priority: newTaskPriority,
      status: 'pending',
      estimatedMinutes: newTaskMinutes,
      energyLevel,
      quadrant: addingQuadrant,
      category: newTaskCategory,
      pillar: newTaskPillar,
    });
    setNewTaskTitle('');
    setAddingQuadrant(null);
  };

  // Add Study Session (either Minutes OR Time Log)
  const [studyMode, setStudyMode] = useState<'minutes' | 'time'>('minutes');
  const [studySubject, setStudySubject] = useState('');
  const [studyMinutes, setStudyMinutes] = useState(60);
  const [studyStart, setStudyStart] = useState('09:00');
  const [studyEnd, setStudyEnd] = useState('10:00');
  const [studyLinkedTask, setStudyLinkedTask] = useState('');
  const [studyError, setStudyError] = useState<string | null>(null);

  const computedTimeLogMinutes = useMemo(() => {
    const parseHm = (hm: string) => {
      const [hStr, mStr] = hm.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
      return h * 60 + m;
    };
    const startMins = parseHm(studyStart);
    const endMins = parseHm(studyEnd);
    if (startMins === null || endMins === null) return 0;
    return endMins - startMins;
  }, [studyStart, studyEnd]);

  const formatDurationLabel = (mins: number): string => {
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? `${h}h (${mins} min)` : `${h}h ${m}m (${mins} min)`;
  };

  const handleAddStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studySubject.trim()) return;
    setStudyError(null);

    if (studyMode === 'time') {
      if (computedTimeLogMinutes <= 0) {
        setStudyError('End time must be after start time.');
        return;
      }
      await createStudySession(user.uid, {
        date: selectedDate,
        subject: studySubject.trim(),
        startTime: studyStart,
        endTime: studyEnd,
        durationMinutes: Math.min(1440, computedTimeLogMinutes),
        notes: '',
        taskId: studyLinkedTask,
      });
    } else {
      const mins = Math.round(Number(studyMinutes));
      if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
        setStudyError('Enter a duration between 1 and 1440 minutes.');
        return;
      }
      await createStudySession(user.uid, {
        date: selectedDate,
        subject: studySubject.trim(),
        startTime: '',
        endTime: '',
        durationMinutes: mins,
        notes: '',
        taskId: studyLinkedTask,
      });
    }

    setStudySubject('');
    setStudyLinkedTask('');
  };

  // Add Commitment
  const [commTitle, setCommTitle] = useState('');
  const [commStart, setCommStart] = useState('10:00');
  const [commEnd, setCommEnd] = useState('11:00');
  const [commLocation, setCommLocation] = useState('');

  const handleAddCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !commTitle.trim()) return;
    await createCommitment(user.uid, {
      title: commTitle.trim(),
      date: selectedDate,
      startTime: commStart,
      endTime: commEnd,
      location: commLocation.trim(),
      notes: '',
      status: 'upcoming',
    });
    setCommTitle('');
    setCommLocation('');
  };

  // Self-care state cycle: pending -> done -> skipped -> pending
  const handleCycleSelfCare = async (itemId: string) => {
    const cur = skincareStatus[itemId] || 'pending';
    const next: SelfCareState = cur === 'pending' ? 'done' : cur === 'done' ? 'skipped' : 'pending';
    const updated = { ...skincareStatus, [itemId]: next };
    setSkincareStatus(updated);
    await persistDailyEntry({ skincareStatus: updated });
  };

  // Carryover decision handlers (Diagram 3)
  const handleCarryOverToSelected = async (task: Task) => {
    if (!user) return;
    await updateTask(user.uid, task.id, {
      dueDate: selectedDate,
      carriedOverCount: (task.carriedOverCount || 0) + 1,
      status: 'pending',
    });
  };

  const handleRescheduleConfirm = async (task: Task, newDate: string) => {
    if (!user || !newDate) return;
    await updateTask(user.uid, task.id, {
      dueDate: newDate,
      carriedOverCount: (task.carriedOverCount || 0) + 1,
      status: 'pending',
    });
    setRescheduleTarget(null);
  };

  const handleArchiveTask = async (task: Task) => {
    if (!user) return;
    await updateTask(user.uid, task.id, { status: 'archived' });
  };

  const handleToggleTask = async (task: Task) => {
    if (!user) return;
    const done = task.status === 'completed';
    await updateTask(user.uid, task.id, {
      status: done ? 'pending' : 'completed',
      completedAt: done ? '' : new Date().toISOString(),
    });
  };

  const handleMoveQuadrant = async (task: Task, nextQuad: TaskQuadrant) => {
    if (!user) return;
    await updateTask(user.uid, task.id, {
      quadrant: nextQuad,
      energyLevel: nextQuad.endsWith('HE') ? 'high' : 'low',
    });
  };

  // Edit Task Modal state
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskMinutes, setEditTaskMinutes] = useState(30);
  const [editTaskPriority, setEditTaskPriority] = useState<TaskPriority>('medium');
  const [editTaskCategory, setEditTaskCategory] = useState(profile.taskCategories?.[0] || 'Study');
  const [editTaskPillar, setEditTaskPillar] = useState(profile.taskPillars?.[0] || 'SDE');
  const [editTaskSaving, setEditTaskSaving] = useState(false);

  const openEditTaskModal = (task: Task) => {
    setEditingTask(task);
    setEditTaskTitle(task.title);
    setEditTaskMinutes(task.estimatedMinutes);
    setEditTaskPriority(task.priority);
    setEditTaskCategory(task.category || profile.taskCategories?.[0] || 'Study');
    setEditTaskPillar(task.pillar || profile.taskPillars?.[0] || 'SDE');
  };

  const handleSaveTaskEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingTask || !editTaskTitle.trim()) return;
    setEditTaskSaving(true);
    try {
      await updateTask(user.uid, editingTask.id, {
        title: editTaskTitle.trim(),
        estimatedMinutes: Math.min(1440, Math.max(1, Number(editTaskMinutes) || 30)),
        priority: editTaskPriority,
        category: editTaskCategory,
        pillar: editTaskPillar,
      });
      setEditingTask(null);
    } finally {
      setEditTaskSaving(false);
    }
  };

  const totalCircles = Math.max(8, Math.ceil(studyTarget));
  const filledStudyHours = Math.floor(studyMetrics.totalHours);

  return (
    <div className="space-y-8">
      {/* Header: Date Picker + M T W T F S S Day Selector (Handwritten Page 1) */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <button
            type="button"
            onClick={() => openWeekly(weekBounds.weekStart)}
            className="text-xs font-mono text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer"
          >
            ← Weekly Chart
          </button>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            {formatHumanDate(selectedDate)}
          </h1>
          <p className="text-xs font-mono text-[#5C5A54] dark:text-[#A8A49B] mt-1 tabular-nums">
            {taskMetrics.completed}/{taskMetrics.eligible} tasks ({taskMetrics.completionRate}%) · {studyMetrics.totalHours}h/{studyTarget}h study
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* M T W T F S S Circles */}
          <div className="flex items-center gap-1">
            {weekBounds.days.map((d) => {
              const active = d === selectedDate;
              const isToday = d === today;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => openDaily(d)}
                  title={d}
                  className={`w-8 h-8 rounded-full border text-xs font-mono flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white font-semibold'
                      : isToday
                      ? 'border-[#2D6A4F] text-[#2D6A4F] dark:text-[#52B788] bg-[#E9EFEA]/60 dark:bg-[#1E2E26]'
                      : 'border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] text-[#5C5A54] dark:text-[#A8A49B] hover:border-[#2D6A4F]'
                  }`}
                >
                  {formatWeekdayShort(d)[0]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openDaily(shiftDate(selectedDate, -1))}
              aria-label="Previous day"
              className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && openDaily(e.target.value)}
              aria-label="Select planner date"
              className="px-2.5 py-1.5 text-xs font-mono rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A]"
            />
            <button
              type="button"
              onClick={() => openDaily(shiftDate(selectedDate, 1))}
              aria-label="Next day"
              className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* 2x2 Time & Energy Task Matrix (Handwritten Page 1 Core) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-medium">Time &amp; Energy Matrix</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Horizontal axis: Estimated time (LT &lt; 45m, HT ≥ 45m) · Vertical axis: Energy required (High / Low)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {QUADRANTS_ORDER.map((quad) => {
            const meta = QUADRANT_META[quad];
            const quadTasks = dayTasks.filter(
              (t) => (t.quadrant || classifyTaskQuadrant(t.estimatedMinutes, t.energyLevel)) === quad
            );
            const isAddingHere = addingQuadrant === quad;

            return (
              <div
                key={quad}
                className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4 flex flex-col justify-between min-h-[220px]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-[#2D6A4F] dark:text-[#52B788]">
                        {meta.code}
                      </p>
                      <h3 className="font-display text-base font-medium leading-snug">{meta.title}</h3>
                      <p className="text-[11px] text-[#7A7770] dark:text-[#8E8A82]">{meta.examples}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openQuadrantAdd(quad)}
                      className="p-1.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:border-[#2D6A4F] text-[#5C5A54] dark:text-[#A8A49B] hover:text-[#2D6A4F] cursor-pointer shrink-0"
                      aria-label={`Add task to ${meta.title}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isAddingHere && (
                    <form
                      onSubmit={handleCreateMatrixTask}
                      className="p-3 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29] space-y-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        required
                        maxLength={200}
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder={`Add ${meta.title.toLowerCase()} task...`}
                        className="w-full px-2.5 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={720}
                          value={newTaskMinutes}
                          onChange={(e) => setNewTaskMinutes(Number(e.target.value) || 30)}
                          className="w-20 px-2 py-1 text-xs font-mono rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                          title="Estimated minutes"
                        />
                        <select
                          value={newTaskPriority}
                          onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                          className="px-2 py-1 text-xs rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                        >
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                        <select
                          value={newTaskCategory}
                          onChange={(e) => setNewTaskCategory(e.target.value)}
                          className="px-2 py-1 text-xs rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                        >
                          {(profile.taskCategories || ['Study', 'Work', 'Personal']).map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <select
                          value={newTaskPillar}
                          onChange={(e) => setNewTaskPillar(e.target.value)}
                          className="px-2 py-1 text-xs rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                        >
                          {(profile.taskPillars || ['SDE', 'ML', 'Course']).map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <div className="ml-auto flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAddingQuadrant(null)}
                            className="px-2.5 py-1 text-xs text-[#5C5A54] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-3 py-1 text-xs font-medium rounded bg-[#2D6A4F] text-white cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {quadTasks.length === 0 && !isAddingHere ? (
                    <p className="text-xs text-[#8E8A82] py-6 text-center">
                      No tasks in {meta.code} yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
                      {quadTasks.map((task) => {
                        const done = task.status === 'completed';
                        return (
                          <li key={task.id} className="py-2.5 flex items-start justify-between gap-2 group">
                            <button
                              type="button"
                              onClick={() => void handleToggleTask(task)}
                              className="flex items-start gap-2.5 text-left min-w-0 cursor-pointer"
                            >
                              {done ? (
                                <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] dark:text-[#52B788] mt-0.5 shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-[#9B978E] mt-0.5 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p
                                  className={`text-sm leading-snug ${
                                    done ? 'line-through text-[#8E8A82]' : ''
                                  }`}
                                >
                                  {task.title}
                                </p>
                                <p className="text-[11px] font-mono text-[#7A7770] mt-0.5">
                                  {task.estimatedMinutes}m · {task.priority} · {task.category}
                                  {task.carriedOverCount > 0 && ` · carried ×${task.carriedOverCount}`}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0 opacity-75 group-hover:opacity-100">
                              <select
                                value={quad}
                                onChange={(e) => void handleMoveQuadrant(task, e.target.value as TaskQuadrant)}
                                aria-label="Reclassify quadrant"
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] cursor-pointer"
                              >
                                <option value="LT_HE">LT·HE</option>
                                <option value="HT_HE">HT·HE</option>
                                <option value="LT_LE">LT·LE</option>
                                <option value="HT_LE">HT·LE</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => openEditTaskModal(task)}
                                aria-label={`Edit ${task.title}`}
                                className="p-1 text-[#7A7770] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9] cursor-pointer"
                                title="Edit task"
                              >
                                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => user && void deleteTask(user.uid, task.id)}
                                aria-label={`Delete ${task.title}`}
                                className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                                title="Delete task"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Edit Task Modal */}
      {editingTask && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setEditingTask(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-between">
              <h3 className="font-display text-lg font-medium">Edit Task</h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                aria-label="Close modal"
                className="p-1 rounded hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveTaskEdit(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={200}
                  value={editTaskTitle}
                  onChange={(e) => setEditTaskTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Estimated Minutes
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    required
                    value={editTaskMinutes}
                    onChange={(e) => setEditTaskMinutes(Number(e.target.value) || 30)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Priority
                  </label>
                  <select
                    value={editTaskPriority}
                    onChange={(e) => setEditTaskPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Category
                  </label>
                  <select
                    value={editTaskCategory}
                    onChange={(e) => setEditTaskCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    {(profile.taskCategories || ['Study', 'Work', 'Personal']).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Pillar / Subject
                  </label>
                  <select
                    value={editTaskPillar}
                    onChange={(e) => setEditTaskPillar(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    {(profile.taskPillars || ['SDE', 'ML', 'Course']).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTask(null)}
                  className="px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs font-medium hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editTaskSaving}
                  className="px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {editTaskSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Study Hours, Self-Care Checklist & Thoughts for the Day (Handwritten Page 1 Lower Half) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 5 cols: Study Hours + Self-Care / Skincare Checklist */}
        <div className="lg:col-span-5 space-y-6">
          {/* Study Hours Tracker */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-lg font-medium">Study Hours</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Logged sessions auto-sum into weekly &amp; monthly study totals
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#6D597A] dark:text-[#C5B3D6]">
                {studyMetrics.totalHours}h / {studyTarget}h
              </span>
            </div>

            {/* Visual Hour Circles from Handwritten Page 1 */}
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: totalCircles }, (_, idx) => {
                const filled = idx < filledStudyHours;
                const partial = idx === filledStudyHours && studyMetrics.totalHours - filledStudyHours >= 0.4;
                return (
                  <div
                    key={idx}
                    title={`Hour ${idx + 1}`}
                    className={`w-7 h-7 rounded-full border flex items-center justify-center font-mono text-[10px] tabular-nums ${
                      filled
                        ? 'bg-[#6D597A] border-[#6D597A] text-white'
                        : partial
                        ? 'bg-[#EFEBF5] dark:bg-[#2F2836] border-[#6D597A] text-[#6D597A] dark:text-[#C5B3D6]'
                        : 'border-[#D5CFC4] dark:border-[#3A3832] text-[#8E8A82]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddStudy} className="space-y-2.5 pt-2 border-t border-[#EFECE5] dark:border-[#2A2925]">
              {/* Mode Toggle: Minutes vs Time Log */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#5C5A54] dark:text-[#A8A49B]">
                  Log by
                </span>
                <div className="inline-flex rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStudyMode('minutes');
                      setStudyError(null);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      studyMode === 'minutes'
                        ? 'bg-[#6D597A] text-white'
                        : 'text-[#5C5A54] dark:text-[#A8A49B] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9]'
                    }`}
                  >
                    Minutes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudyMode('time');
                      setStudyError(null);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      studyMode === 'time'
                        ? 'bg-[#6D597A] text-white'
                        : 'text-[#5C5A54] dark:text-[#A8A49B] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9]'
                    }`}
                  >
                    Time Log
                  </button>
                </div>
              </div>

              {studyMode === 'minutes' ? (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={studySubject}
                    onChange={(e) => setStudySubject(e.target.value)}
                    placeholder="Subject (e.g., DSA)"
                    className="col-span-2 px-2.5 py-1.5 text-sm rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                  <div className="relative">
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      required
                      value={studyMinutes}
                      onChange={(e) => setStudyMinutes(Number(e.target.value) || 0)}
                      placeholder="60"
                      aria-label="Duration in minutes"
                      className="w-full pl-2.5 pr-9 py-1.5 text-sm font-mono tabular-nums rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#7A7770]">
                      min
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={studySubject}
                    onChange={(e) => setStudySubject(e.target.value)}
                    placeholder="Subject (e.g., DSA)"
                    className="w-full px-2.5 py-1.5 text-sm rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      required
                      value={studyStart}
                      onChange={(e) => {
                        setStudyStart(e.target.value);
                        setStudyError(null);
                      }}
                      aria-label="Study start time"
                      className="px-2 py-1 text-xs font-mono rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    />
                    <span className="text-xs text-[#7A7770]">to</span>
                    <input
                      type="time"
                      required
                      value={studyEnd}
                      onChange={(e) => {
                        setStudyEnd(e.target.value);
                        setStudyError(null);
                      }}
                      aria-label="Study end time"
                      className="px-2 py-1 text-xs font-mono rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    />
                    <span
                      className={`font-mono text-[11px] tabular-nums ml-auto ${
                        computedTimeLogMinutes > 0
                          ? 'text-[#6D597A] dark:text-[#C5B3D6] font-medium'
                          : 'text-[#B91C1C] dark:text-[#F87171]'
                      }`}
                    >
                      {computedTimeLogMinutes > 0
                        ? formatDurationLabel(computedTimeLogMinutes)
                        : 'Invalid range'}
                    </span>
                  </div>
                </div>
              )}

              {studyError && (
                <p className="text-[11px] text-[#B91C1C] dark:text-[#F87171]">{studyError}</p>
              )}

              <div className="flex items-center gap-2">
                <select
                  value={studyLinkedTask}
                  onChange={(e) => setStudyLinkedTask(e.target.value)}
                  className="flex-1 min-w-[120px] px-2 py-1.5 text-xs rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="">Link task (optional)</option>
                  {dayTasks
                    .filter((t) => t.category.toLowerCase() === 'study')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={studyMode === 'time' && computedTimeLogMinutes <= 0}
                  className="px-3.5 py-1.5 text-xs font-medium rounded bg-[#6D597A] hover:bg-[#594865] text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  Log
                </button>
              </div>
            </form>

            {dayStudySessions.length > 0 && (
              <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] text-xs">
                {dayStudySessions.map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{s.subject}</p>
                      <p className="font-mono text-[11px] text-[#7A7770]">
                        {s.startTime && s.endTime ? `${s.startTime}–${s.endTime} · ` : ''}
                        {formatDurationLabel(s.durationMinutes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => user && void deleteStudySession(user.uid, s.id)}
                      aria-label="Delete study session"
                      className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Skincare & Self-Care Routine Checklist */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-medium">Self-Care &amp; Skincare</h2>
              <span className="text-[11px] text-[#7A7770]">Click to cycle: Done / Skip</span>
            </div>

            {(['morning', 'evening', 'anytime'] as const).map((group) => {
              const items = profile.selfCareItems.filter((i) => i.routineGroup === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="space-y-1.5">
                  <p className="text-[11px] font-mono text-[#7A7770] capitalize">{group}</p>
                  <div className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
                    {items.map((item) => {
                      const st = skincareStatus[item.id] || 'pending';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleCycleSelfCare(item.id)}
                          className="w-full py-2 flex items-center justify-between text-left text-sm hover:text-[#2D6A4F] cursor-pointer"
                        >
                          <span
                            className={
                              st === 'done'
                                ? 'line-through text-[#7A7770]'
                                : st === 'skipped'
                                ? 'text-[#9B978E] italic'
                                : ''
                            }
                          >
                            {item.label}
                          </span>
                          <span className="flex items-center gap-1.5 text-xs font-mono">
                            {st === 'done' && (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#2D6A4F] dark:text-[#52B788]" />
                                <span className="text-[#2D6A4F] dark:text-[#52B788]">Done</span>
                              </>
                            )}
                            {st === 'skipped' && (
                              <>
                                <SkipForward className="w-3.5 h-3.5 text-[#8E8A82]" />
                                <span className="text-[#8E8A82]">Skipped</span>
                              </>
                            )}
                            {st === 'pending' && (
                              <span className="w-4 h-4 rounded border border-[#D5CFC4] dark:border-[#3A3832] inline-block" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 7 cols: Thoughts for the Day, Carryovers (4-Way Decision), Commitments */}
        <div className="lg:col-span-7 space-y-6">
          {/* Thoughts for the Day + Mood */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-medium">Thoughts for the Day</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Events, reflections, things to remember, and daily mood
                </p>
              </div>
              <button
                type="button"
                onClick={() => void persistDailyEntry()}
                disabled={savingJournal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {savedJournal ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savingJournal ? 'Saving...' : savedJournal ? 'Saved' : 'Save Entry'}</span>
              </button>
            </div>

            <textarea
              rows={6}
              maxLength={4000}
              value={thoughts}
              onChange={(e) => setThoughts(e.target.value)}
              onBlur={() => void persistDailyEntry()}
              placeholder="Write today's thoughts, key events, or reminders..."
              className="w-full px-3 py-2.5 text-sm leading-relaxed rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#EFECE5] dark:border-[#2A2925]">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mr-1">Mood:</span>
                {MOOD_LEVELS.map((m) => (
                  <button
                    key={m.level}
                    type="button"
                    onClick={() => {
                      setMoodLevel(m.level);
                      void persistDailyEntry({ moodLevel: m.level });
                    }}
                    title={m.label}
                    className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                      moodLevel === m.level
                        ? 'text-white font-medium'
                        : 'border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B]'
                    }`}
                    style={
                      moodLevel === m.level
                        ? { backgroundColor: m.color, borderColor: m.color }
                        : undefined
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Carryovers Decision Panel (Mermaid Diagram 3) */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
            <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
              <div>
                <h2 className="font-display text-lg font-medium">Carryovers</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Incomplete tasks from earlier dates — choose Carry Over, Reschedule, Keep Pending, or Archive
                </p>
              </div>
              <span className="font-mono text-xs text-[#B45309] dark:text-[#FBBF24] tabular-nums">
                {carryoverCandidates.length} pending
              </span>
            </div>

            {carryoverCandidates.length === 0 ? (
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-3">
                No unreviewed incomplete tasks from earlier dates.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
                {carryoverCandidates.map((task) => {
                  const isRescheduling = rescheduleTarget?.taskId === task.id;
                  return (
                    <li key={task.id} className="py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium">{task.title}</p>
                          <p className="text-[11px] font-mono text-[#7A7770]">
                            Originally due {task.originalDueDate} · currently {task.dueDate}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCarryOverToSelected(task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Carry over to {selectedDate}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRescheduleTarget({
                              taskId: task.id,
                              date: shiftDate(selectedDate, 1),
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                        >
                          <Calendar className="w-3 h-3" />
                          <span>Reschedule</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeptPendingIds((prev) => [...prev, task.id])}
                          className="px-2.5 py-1 text-xs rounded border border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                        >
                          Keep pending
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleArchiveTask(task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[#E4E0D8] dark:border-[#2E2D29] text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2]/40 cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          <span>Archive</span>
                        </button>
                      </div>

                      {isRescheduling && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="date"
                            value={rescheduleTarget.date}
                            onChange={(e) =>
                              setRescheduleTarget({ taskId: task.id, date: e.target.value })
                            }
                            className="px-2 py-1 text-xs font-mono rounded border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleRescheduleConfirm(task, rescheduleTarget.date)}
                            className="px-2.5 py-1 text-xs font-medium rounded bg-[#2D6A4F] text-white cursor-pointer"
                          >
                            Confirm Date
                          </button>
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(null)}
                            className="text-xs text-[#7A7770] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Commitments Panel (Fixed-time Appointments) */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
              <div>
                <h2 className="font-display text-lg font-medium">Commitments</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Fixed-time appointments &amp; obligations separate from flexible tasks
                </p>
              </div>
              <Clock className="w-4 h-4 text-[#7A7770]" />
            </div>

            <form onSubmit={handleAddCommitment} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                maxLength={160}
                value={commTitle}
                onChange={(e) => setCommTitle(e.target.value)}
                placeholder="Appointment or obligation..."
                className="sm:col-span-5 px-2.5 py-1.5 text-sm rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
              <input
                type="time"
                value={commStart}
                onChange={(e) => setCommStart(e.target.value)}
                className="sm:col-span-2 px-2 py-1.5 text-xs font-mono rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
              <input
                type="time"
                value={commEnd}
                onChange={(e) => setCommEnd(e.target.value)}
                className="sm:col-span-2 px-2 py-1.5 text-xs font-mono rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
              <input
                type="text"
                maxLength={160}
                value={commLocation}
                onChange={(e) => setCommLocation(e.target.value)}
                placeholder="Location"
                className="sm:col-span-2 px-2 py-1.5 text-xs rounded bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
              <button
                type="submit"
                className="sm:col-span-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
              >
                Add
              </button>
            </form>

            {dayCommitments.length === 0 ? (
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                No fixed commitments on {selectedDate}.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
                {dayCommitments.map((c) => (
                  <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        user &&
                        void updateCommitment(user.uid, c.id, {
                          status: c.status === 'completed' ? 'upcoming' : 'completed',
                        })
                      }
                      className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                    >
                      {c.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#9B978E] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className={`text-sm ${c.status === 'completed' ? 'line-through text-[#8E8A82]' : 'font-medium'}`}>
                          {c.title}
                        </p>
                        {c.location && (
                          <p className="text-xs text-[#7A7770] truncate">{c.location}</p>
                        )}
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
                        {c.startTime === 'All day' ? 'All day' : `${c.startTime}–${c.endTime}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => user && void deleteCommitment(user.uid, c.id)}
                        aria-label="Delete commitment"
                        className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
