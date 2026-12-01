import React, { useMemo, useState } from 'react';
import { Bell, Pause, Play, SkipForward, Square } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import { POMODORO_PRESETS } from '../types/planner';
import { getTodayStr } from '../utils/dates';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const FocusView: React.FC = () => {
  const {
    tasks,
    pomodoroSessions,
    pomodoro,
    setPomodoroConfig,
    startFocus,
    pausePomodoro,
    resumePomodoro,
    stopPomodoro,
    skipPomodoroPhase,
  } = usePlanner();

  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const today = getTodayStr();
  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress'),
    [tasks]
  );

  const todayFocusedMin = useMemo(
    () =>
      pomodoroSessions
        .filter((s) => s.date === today)
        .reduce((acc, s) => acc + (s.actualFocusedMinutes || 0), 0),
    [pomodoroSessions, today]
  );

  const todayCycles = useMemo(
    () =>
      pomodoroSessions
        .filter((s) => s.date === today)
        .reduce((acc, s) => acc + (s.cyclesCompleted || 0), 0),
    [pomodoroSessions, today]
  );

  const recentSessions = useMemo(
    () => [...pomodoroSessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15),
    [pomodoroSessions]
  );

  const progressRatio =
    pomodoro.phaseTotalSeconds > 0
      ? Math.max(0, Math.min(1, 1 - pomodoro.remainingSeconds / pomodoro.phaseTotalSeconds))
      : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const phaseTitle = (() => {
    switch (pomodoro.phase) {
      case 'idle':
        return 'Idle · Ready to focus';
      case 'focus':
        return 'Focus Session';
      case 'paused':
        return 'Paused';
      case 'short_break':
        return 'Short Break';
      case 'long_break':
        return 'Long Break';
    }
  })();

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
            Wall-Clock Focus Engine · State Machine (Idle / Focus / Paused / Short &amp; Long Breaks)
          </p>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            Pomodoro Tracker
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {notifPermission === 'default' && (
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Enable Alerts</span>
            </button>
          )}
          <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
            Today: {todayFocusedMin}m · {todayCycles} cycles
          </span>
        </div>
      </header>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Timer Dial & Controls */}
        <div className="lg:col-span-6 bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-6 sm:p-8 flex flex-col items-center space-y-6">
          <div className="text-center space-y-1">
            <p className="text-xs font-mono text-[#2D6A4F] dark:text-[#52B788]">{phaseTitle}</p>
            {pomodoro.linkedTaskTitle && (
              <p className="text-sm font-medium">{pomodoro.linkedTaskTitle}</p>
            )}
          </div>

          <div className="relative w-60 h-60 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="text-[#EFECE5] dark:text-[#2A2925]"
              />
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke={
                  pomodoro.phase === 'short_break' || pomodoro.phase === 'long_break'
                    ? '#6D597A'
                    : '#2D6A4F'
                }
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl font-semibold tabular-nums tracking-tight">
                {formatClock(pomodoro.remainingSeconds)}
              </span>
              <span className="font-mono text-xs text-[#7A7770] mt-2 tabular-nums">
                Cycle {(pomodoro.cyclesCompleted % pomodoro.cyclesPerLongBreak) + 1} of{' '}
                {pomodoro.cyclesPerLongBreak}
              </span>
            </div>
          </div>

          {/* State Machine Controls (Mermaid Diagram 6) */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {pomodoro.phase === 'idle' && (
              <button
                type="button"
                onClick={startFocus}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-sm font-medium cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Start Focus</span>
              </button>
            )}

            {(pomodoro.phase === 'focus' ||
              pomodoro.phase === 'short_break' ||
              pomodoro.phase === 'long_break') && (
              <>
                <button
                  type="button"
                  onClick={pausePomodoro}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#C86D51] hover:bg-[#B25C41] text-white text-sm font-medium cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={skipPomodoroPhase}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs font-medium hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Complete Phase</span>
                </button>
                <button
                  type="button"
                  onClick={() => void stopPomodoro()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2]/40 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              </>
            )}

            {pomodoro.phase === 'paused' && (
              <>
                <button
                  type="button"
                  onClick={resumePomodoro}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-sm font-medium cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => void stopPomodoro()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2]/40 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Session</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Presets (Handwritten Page 2 exact circles) + Linked Task */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-5">
            <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
              Duration Presets (Minutes)
            </h2>

            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-2">
                  Focus Time
                </p>
                <div className="flex flex-wrap gap-2">
                  {POMODORO_PRESETS.focus.map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={pomodoro.phase !== 'idle'}
                      onClick={() => setPomodoroConfig({ focusMinutes: m })}
                      className={`w-11 h-11 rounded-full border font-mono text-sm tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                        pomodoro.focusMinutes === m
                          ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white font-semibold'
                          : 'border-[#D5CFC4] dark:border-[#3A3832] hover:border-[#2D6A4F]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-2">
                  Short Break
                </p>
                <div className="flex flex-wrap gap-2">
                  {POMODORO_PRESETS.shortBreak.map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={pomodoro.phase !== 'idle'}
                      onClick={() => setPomodoroConfig({ shortBreakMinutes: m })}
                      className={`w-11 h-11 rounded-full border font-mono text-sm tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                        pomodoro.shortBreakMinutes === m
                          ? 'bg-[#6D597A] border-[#6D597A] text-white font-semibold'
                          : 'border-[#D5CFC4] dark:border-[#3A3832] hover:border-[#6D597A]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-2">
                  Long Break (every 4 cycles)
                </p>
                <div className="flex flex-wrap gap-2">
                  {POMODORO_PRESETS.longBreak.map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={pomodoro.phase !== 'idle'}
                      onClick={() => setPomodoroConfig({ longBreakMinutes: m })}
                      className={`w-11 h-11 rounded-full border font-mono text-sm tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                        pomodoro.longBreakMinutes === m
                          ? 'bg-[#C86D51] border-[#C86D51] text-white font-semibold'
                          : 'border-[#D5CFC4] dark:border-[#3A3832] hover:border-[#C86D51]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFECE5] dark:border-[#2A2925]">
              <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1.5">
                Link Focus Session to Task
              </label>
              <select
                value={pomodoro.linkedTaskId}
                onChange={(e) => {
                  const id = e.target.value;
                  const found = activeTasks.find((t) => t.id === id);
                  setPomodoroConfig({
                    linkedTaskId: id,
                    linkedTaskTitle: found?.title || '',
                  });
                }}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              >
                <option value="">General focus session (unlinked)</option>
                {activeTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.dueDate}] {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Session History */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
            <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
              Recent Focus History
            </h2>
            {recentSessions.length === 0 ? (
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-4">
                Completed focus cycles and logged sessions will appear here automatically.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] text-xs">
                {recentSessions.map((s) => (
                  <li key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {s.taskTitle || 'General Focus Session'}
                      </p>
                      <p className="font-mono text-[11px] text-[#7A7770]">
                        {s.date} · {s.focusMinutes}m preset · {s.status}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#2D6A4F] dark:text-[#52B788] shrink-0 tabular-nums">
                      {s.actualFocusedMinutes} min
                    </span>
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
