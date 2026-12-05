import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  createPomodoroSession,
  ensureUserProfileAndDefaults,
  updateUserProfile,
} from '../services/plannerDb';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SELF_CARE_ITEMS,
  DEFAULT_TASK_CATEGORIES,
  DEFAULT_TASK_PILLARS,
  type AppRoute,
  type Commitment,
  type DailyEntry,
  type DebtAccount,
  type Habit,
  type HabitLog,
  type MonthlyReview,
  type PomodoroSession,
  type StudySession,
  type Task,
  type Transaction,
  type UserProfile,
  type VocabularyWord,
  type WeeklyReview,
} from '../types/planner';
import { getTodayStr, getWeekBounds, parseDateStr } from '../utils/dates';

export type PomodoroPhase = 'idle' | 'focus' | 'paused' | 'short_break' | 'long_break';

export interface PomodoroState {
  phase: PomodoroPhase;
  previousActivePhase: 'focus' | 'short_break' | 'long_break';
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesPerLongBreak: number;
  cyclesCompleted: number;
  accumulatedFocusSeconds: number;
  linkedTaskId: string;
  linkedTaskTitle: string;
  targetEndMs: number | null;
  remainingSeconds: number;
  phaseTotalSeconds: number;
}

const POMO_STORAGE_KEY = 'folio_pomodoro_wallclock_v1';

const DEFAULT_POMO_STATE: PomodoroState = {
  phase: 'idle',
  previousActivePhase: 'focus',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesPerLongBreak: 4,
  cyclesCompleted: 0,
  accumulatedFocusSeconds: 0,
  linkedTaskId: '',
  linkedTaskTitle: '',
  targetEndMs: null,
  remainingSeconds: 25 * 60,
  phaseTotalSeconds: 25 * 60,
};

function loadInitialPomoState(): PomodoroState {
  try {
    const raw = localStorage.getItem(POMO_STORAGE_KEY);
    if (!raw) return DEFAULT_POMO_STATE;
    const parsed = JSON.parse(raw) as PomodoroState;
    if (parsed.targetEndMs && (parsed.phase === 'focus' || parsed.phase === 'short_break' || parsed.phase === 'long_break')) {
      const rem = Math.max(0, Math.ceil((parsed.targetEndMs - Date.now()) / 1000));
      return { ...DEFAULT_POMO_STATE, ...parsed, remainingSeconds: rem };
    }
    return { ...DEFAULT_POMO_STATE, ...parsed };
  } catch {
    return DEFAULT_POMO_STATE;
  }
}

interface PlannerContextValue {
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;

  // Core data
  profile: UserProfile;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  dailyEntries: Record<string, DailyEntry>;
  commitments: Commitment[];
  studySessions: StudySession[];
  debtAccounts: DebtAccount[];
  transactions: Transaction[];
  pomodoroSessions: PomodoroSession[];
  vocabulary: VocabularyWord[];
  weeklyReviews: Record<string, WeeklyReview>;
  monthlyReviews: Record<string, MonthlyReview>;

  // Navigation
  route: AppRoute;
  setRoute: (r: AppRoute) => void;
  selectedDate: string;
  selectedWeekStart: string;
  selectedYear: number;
  selectedMonth: number;
  openDaily: (dateStr: string) => void;
  openWeekly: (dateOrWeekStart: string) => void;
  openMonthly: (year: number, month: number) => void;
  openYear: (year: number) => void;

  // Quick modal
  quickAddMode: 'task' | 'transaction' | null;
  openQuickAdd: (mode: 'task' | 'transaction') => void;
  closeQuickAdd: () => void;

  // Theme
  toggleTheme: () => Promise<void>;

  // Pomodoro wall-clock engine
  pomodoro: PomodoroState;
  setPomodoroConfig: (cfg: Partial<Pick<PomodoroState, 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes' | 'linkedTaskId' | 'linkedTaskTitle'>>) => void;
  startFocus: () => void;
  pausePomodoro: () => void;
  resumePomodoro: () => void;
  stopPomodoro: () => Promise<void>;
  skipPomodoroPhase: () => void;
}

const DEFAULT_PROFILE: UserProfile = {
  uid: '',
  displayName: 'Planner',
  currencySymbol: '₹',
  currencyCode: 'INR',
  weekStartsOn: 'monday',
  dailyStudyTargetHours: 4,
  dailyVocabTarget: 5,
  theme: 'light',
  expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
  taskCategories: DEFAULT_TASK_CATEGORIES,
  taskPillars: DEFAULT_TASK_PILLARS,
  selfCareItems: DEFAULT_SELF_CARE_ITEMS,
};

const PlannerContext = createContext<PlannerContextValue | null>(null);

export const PlannerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const today = useMemo(() => getTodayStr(), []);
  const todayDt = useMemo(() => parseDateStr(today), [today]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [dailyEntries, setDailyEntries] = useState<Record<string, DailyEntry>>({});
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [debtAccounts, setDebtAccounts] = useState<DebtAccount[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pomodoroSessions, setPomodoroSessions] = useState<PomodoroSession[]>([]);
  const [vocabulary, setVocabulary] = useState<VocabularyWord[]>([]);
  const [weeklyReviews, setWeeklyReviews] = useState<Record<string, WeeklyReview>>({});
  const [monthlyReviews, setMonthlyReviews] = useState<Record<string, MonthlyReview>>({});

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() => getWeekBounds(today, 'monday').weekStart);
  const [selectedYear, setSelectedYear] = useState<number>(todayDt.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(todayDt.getMonth() + 1);
  const [quickAddMode, setQuickAddMode] = useState<'task' | 'transaction' | null>(null);

  const [pomodoro, setPomodoro] = useState<PomodoroState>(loadInitialPomoState);
  const pomoRef = useRef(pomodoro);
  pomoRef.current = pomodoro;

  // Persist Pomodoro wall-clock state
  useEffect(() => {
    try {
      localStorage.setItem(POMO_STORAGE_KEY, JSON.stringify(pomodoro));
    } catch {
      // ignore storage quota issues
    }
  }, [pomodoro]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (profile.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile.theme]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setDataLoading(true);
        try {
          await ensureUserProfileAndDefaults(
            firebaseUser.uid,
            firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Planner'
          );
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
        }
      } else {
        setProfile(DEFAULT_PROFILE);
        setTasks([]);
        setHabits([]);
        setHabitLogs([]);
        setDailyEntries({});
        setCommitments([]);
        setStudySessions([]);
        setDebtAccounts([]);
        setTransactions([]);
        setPomodoroSessions([]);
        setVocabulary([]);
        setWeeklyReviews({});
        setMonthlyReviews({});
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  // Firestore real-time subscriptions (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const unsubs: Array<() => void> = [];

    // 1. User profile
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as UserProfile;
            setProfile({
              ...DEFAULT_PROFILE,
              ...d,
              expenseCategories: d.expenseCategories?.length ? d.expenseCategories : DEFAULT_EXPENSE_CATEGORIES,
              taskCategories: d.taskCategories?.length ? d.taskCategories : DEFAULT_TASK_CATEGORIES,
              taskPillars: d.taskPillars?.length ? d.taskPillars : DEFAULT_TASK_PILLARS,
              selfCareItems: d.selfCareItems?.length ? d.selfCareItems : DEFAULT_SELF_CARE_ITEMS,
            });
          }
          setDataLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    const subCol = <T extends { id: string }>(
      name: string,
      setter: (items: T[]) => void
    ) => {
      const path = `users/${uid}/${name}`;
      const q = query(collection(db, path), where('userId', '==', uid));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
            setter(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, path)
        )
      );
    };

    const subMap = <T extends { id: string }>(
      name: string,
      setter: (map: Record<string, T>) => void
    ) => {
      const path = `users/${uid}/${name}`;
      const q = query(collection(db, path), where('userId', '==', uid));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const next: Record<string, T> = {};
            for (const d of snap.docs) {
              next[d.id] = { id: d.id, ...(d.data() as Omit<T, 'id'>) } as T;
            }
            setter(next);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, path)
        )
      );
    };

    subCol<Task>('tasks', setTasks);
    subCol<Habit>('habits', setHabits);
    subCol<HabitLog>('habitLogs', setHabitLogs);
    subMap<DailyEntry>('dailyEntries', setDailyEntries);
    subCol<Commitment>('commitments', setCommitments);
    subCol<StudySession>('studySessions', setStudySessions);
    subCol<DebtAccount>('debtAccounts', setDebtAccounts);
    subCol<Transaction>('transactions', setTransactions);
    subCol<PomodoroSession>('pomodoroSessions', setPomodoroSessions);
    subCol<VocabularyWord>('vocabulary', setVocabulary);
    subMap<WeeklyReview>('weeklyReviews', setWeeklyReviews);
    subMap<MonthlyReview>('monthlyReviews', setMonthlyReviews);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user]);

  const notifyUser = useCallback((title: string, body: string) => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch {
        // ignore notification errors in sandboxed iframes
      }
    }
  }, []);

  // Pomodoro wall-clock ticker & state machine transitions
  const advancePhaseOnComplete = useCallback(async () => {
    const cur = pomoRef.current;
    if (cur.phase === 'focus') {
      const nextCycles = cur.cyclesCompleted + 1;
      const focusedTotalSec = cur.accumulatedFocusSeconds + cur.focusMinutes * 60;
      const isLong = nextCycles % cur.cyclesPerLongBreak === 0;
      const nextPhase: PomodoroPhase = isLong ? 'long_break' : 'short_break';
      const breakSec = (isLong ? cur.longBreakMinutes : cur.shortBreakMinutes) * 60;

      // Persist completed focus cycle
      if (user) {
        try {
          await createPomodoroSession(user.uid, {
            date: getTodayStr(),
            taskId: cur.linkedTaskId,
            taskTitle: cur.linkedTaskTitle,
            focusMinutes: cur.focusMinutes,
            shortBreakMinutes: cur.shortBreakMinutes,
            longBreakMinutes: cur.longBreakMinutes,
            actualFocusedMinutes: cur.focusMinutes,
            cyclesCompleted: 1,
            status: 'completed',
          });
        } catch (err) {
          console.error('Failed to record completed Pomodoro cycle:', err);
        }
      }

      notifyUser(
        isLong ? 'Long break started' : 'Short break started',
        `Completed ${cur.focusMinutes}m focus cycle${cur.linkedTaskTitle ? ` on "${cur.linkedTaskTitle}"` : ''}.`
      );

      setPomodoro((prev) => ({
        ...prev,
        phase: nextPhase,
        previousActivePhase: nextPhase,
        cyclesCompleted: nextCycles,
        accumulatedFocusSeconds: focusedTotalSec,
        targetEndMs: Date.now() + breakSec * 1000,
        remainingSeconds: breakSec,
        phaseTotalSeconds: breakSec,
      }));
    } else if (cur.phase === 'short_break' || cur.phase === 'long_break') {
      const focusSec = cur.focusMinutes * 60;
      notifyUser('Break completed', `Ready for your next ${cur.focusMinutes}-minute focus block.`);
      setPomodoro((prev) => ({
        ...prev,
        phase: 'focus',
        previousActivePhase: 'focus',
        targetEndMs: Date.now() + focusSec * 1000,
        remainingSeconds: focusSec,
        phaseTotalSeconds: focusSec,
      }));
    }
  }, [notifyUser, user]);

  useEffect(() => {
    const isRunning =
      pomodoro.phase === 'focus' || pomodoro.phase === 'short_break' || pomodoro.phase === 'long_break';
    if (!isRunning || !pomodoro.targetEndMs) return;

    const tick = () => {
      const target = pomoRef.current.targetEndMs;
      if (!target) return;
      const rem = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      if (rem <= 0) {
        void advancePhaseOnComplete();
      } else if (rem !== pomoRef.current.remainingSeconds) {
        setPomodoro((prev) => ({ ...prev, remainingSeconds: rem }));
      }
    };

    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [pomodoro.phase, pomodoro.targetEndMs, advancePhaseOnComplete]);

  const setPomodoroConfig = useCallback(
    (
      cfg: Partial<
        Pick<
          PomodoroState,
          'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes' | 'linkedTaskId' | 'linkedTaskTitle'
        >
      >
    ) => {
      setPomodoro((prev) => {
        const next = { ...prev, ...cfg };
        if (prev.phase === 'idle') {
          next.remainingSeconds = next.focusMinutes * 60;
          next.phaseTotalSeconds = next.focusMinutes * 60;
        }
        return next;
      });
    },
    []
  );

  const startFocus = useCallback(() => {
    setPomodoro((prev) => {
      const focusSec = prev.focusMinutes * 60;
      return {
        ...prev,
        phase: 'focus',
        previousActivePhase: 'focus',
        targetEndMs: Date.now() + focusSec * 1000,
        remainingSeconds: focusSec,
        phaseTotalSeconds: focusSec,
      };
    });
  }, []);

  const pausePomodoro = useCallback(() => {
    setPomodoro((prev) => {
      if (prev.phase !== 'focus' && prev.phase !== 'short_break' && prev.phase !== 'long_break') return prev;
      const rem = prev.targetEndMs ? Math.max(0, Math.ceil((prev.targetEndMs - Date.now()) / 1000)) : prev.remainingSeconds;
      return {
        ...prev,
        phase: 'paused',
        previousActivePhase: prev.phase,
        targetEndMs: null,
        remainingSeconds: rem,
      };
    });
  }, []);

  const resumePomodoro = useCallback(() => {
    setPomodoro((prev) => {
      if (prev.phase !== 'paused') return prev;
      return {
        ...prev,
        phase: prev.previousActivePhase,
        targetEndMs: Date.now() + prev.remainingSeconds * 1000,
      };
    });
  }, []);

  const stopPomodoro = useCallback(async () => {
    const cur = pomoRef.current;
    if (user && (cur.phase === 'focus' || (cur.phase === 'paused' && cur.previousActivePhase === 'focus'))) {
      const elapsedSec = Math.max(0, cur.phaseTotalSeconds - cur.remainingSeconds);
      const elapsedMin = Math.floor(elapsedSec / 60);
      if (elapsedMin >= 1) {
        try {
          await createPomodoroSession(user.uid, {
            date: getTodayStr(),
            taskId: cur.linkedTaskId,
            taskTitle: cur.linkedTaskTitle,
            focusMinutes: cur.focusMinutes,
            shortBreakMinutes: cur.shortBreakMinutes,
            longBreakMinutes: cur.longBreakMinutes,
            actualFocusedMinutes: elapsedMin,
            cyclesCompleted: 0,
            status: 'stopped',
          });
        } catch (err) {
          console.error('Failed to log stopped Pomodoro session:', err);
        }
      }
    }
    setPomodoro((prev) => ({
      ...prev,
      phase: 'idle',
      previousActivePhase: 'focus',
      targetEndMs: null,
      remainingSeconds: prev.focusMinutes * 60,
      phaseTotalSeconds: prev.focusMinutes * 60,
    }));
  }, [user]);

  const skipPomodoroPhase = useCallback(() => {
    void advancePhaseOnComplete();
  }, [advancePhaseOnComplete]);

  // Navigation helpers keeping Year -> Month -> Week -> Day connected
  const openDaily = useCallback(
    (dateStr: string) => {
      const dt = parseDateStr(dateStr);
      setSelectedDate(dateStr);
      setSelectedWeekStart(getWeekBounds(dateStr, profile.weekStartsOn).weekStart);
      setSelectedYear(dt.getFullYear());
      setSelectedMonth(dt.getMonth() + 1);
      setRoute('daily');
    },
    [profile.weekStartsOn]
  );

  const openWeekly = useCallback(
    (dateOrWeekStart: string) => {
      const bounds = getWeekBounds(dateOrWeekStart, profile.weekStartsOn);
      const dt = parseDateStr(bounds.weekStart);
      setSelectedWeekStart(bounds.weekStart);
      setSelectedDate(dateOrWeekStart);
      setSelectedYear(dt.getFullYear());
      setSelectedMonth(dt.getMonth() + 1);
      setRoute('weekly');
    },
    [profile.weekStartsOn]
  );

  const openMonthly = useCallback((year: number, month: number) => {
    setSelectedYear(year);
    setSelectedMonth(month);
    setRoute('monthly');
  }, []);

  const openYear = useCallback((year: number) => {
    setSelectedYear(year);
    setRoute('year');
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const toggleTheme = useCallback(async () => {
    const nextTheme = profile.theme === 'dark' ? 'light' : 'dark';
    setProfile((prev) => ({ ...prev, theme: nextTheme }));
    if (user) {
      await updateUserProfile(user.uid, { theme: nextTheme });
    }
  }, [profile.theme, user]);

  const value = useMemo<PlannerContextValue>(
    () => ({
      user,
      authReady,
      dataLoading,
      authError,
      signInWithGoogle,
      logout,
      profile,
      tasks,
      habits,
      habitLogs,
      dailyEntries,
      commitments,
      studySessions,
      debtAccounts,
      transactions,
      pomodoroSessions,
      vocabulary,
      weeklyReviews,
      monthlyReviews,
      route,
      setRoute,
      selectedDate,
      selectedWeekStart,
      selectedYear,
      selectedMonth,
      openDaily,
      openWeekly,
      openMonthly,
      openYear,
      quickAddMode,
      openQuickAdd: (mode) => setQuickAddMode(mode),
      closeQuickAdd: () => setQuickAddMode(null),
      toggleTheme,
      pomodoro,
      setPomodoroConfig,
      startFocus,
      pausePomodoro,
      resumePomodoro,
      stopPomodoro,
      skipPomodoroPhase,
    }),
    [
      user,
      authReady,
      dataLoading,
      authError,
      signInWithGoogle,
      logout,
      profile,
      tasks,
      habits,
      habitLogs,
      dailyEntries,
      commitments,
      studySessions,
      debtAccounts,
      transactions,
      pomodoroSessions,
      vocabulary,
      weeklyReviews,
      monthlyReviews,
      route,
      selectedDate,
      selectedWeekStart,
      selectedYear,
      selectedMonth,
      openDaily,
      openWeekly,
      openMonthly,
      openYear,
      quickAddMode,
      toggleTheme,
      pomodoro,
      setPomodoroConfig,
      startFocus,
      pausePomodoro,
      resumePomodoro,
      stopPomodoro,
      skipPomodoroPhase,
    ]
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
};

export function usePlanner() {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error('usePlanner must be used within PlannerProvider');
  return ctx;
}
