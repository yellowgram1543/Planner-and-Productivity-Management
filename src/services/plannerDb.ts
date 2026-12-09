import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_HABITS_SEED,
  DEFAULT_LIFE_RATINGS,
  DEFAULT_SELF_CARE_ITEMS,
  DEFAULT_TASK_CATEGORIES,
  DEFAULT_TASK_PILLARS,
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
import { classifyTaskQuadrant } from './analyticsEngine';

const clip = (val: string | undefined, max: number): string => (val ?? '').trim().slice(0, max);
const clipKeepSpaces = (val: string | undefined, max: number): string => (val ?? '').slice(0, max);

export async function ensureUserProfileAndDefaults(
  uid: string,
  displayName: string
): Promise<UserProfile> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const newProfile: UserProfile = {
      uid,
      displayName: clip(displayName || 'Planner', 120),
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

    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Seed the 7 original habits from the user's weekly planner sketch if none exist
    const habitsCol = collection(db, `users/${uid}/habits`);
    const existingHabits = await getDocs(query(habitsCol, where('userId', '==', uid)));
    if (existingHabits.empty) {
      await Promise.all(
        DEFAULT_HABITS_SEED.map((h) =>
          addDoc(habitsCol, {
            userId: uid,
            name: h.name,
            targetValue: h.targetValue,
            unit: h.unit,
            trackingType: h.trackingType,
            frequency: h.frequency,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );
    }

    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'currencySymbol'
      | 'currencyCode'
      | 'weekStartsOn'
      | 'dailyStudyTargetHours'
      | 'dailyVocabTarget'
      | 'theme'
      | 'expenseCategories'
      | 'taskCategories'
      | 'taskPillars'
      | 'selfCareItems'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) sanitized.displayName = clip(updates.displayName, 120);
    if (updates.currencySymbol !== undefined) sanitized.currencySymbol = clip(updates.currencySymbol, 6) || '₹';
    if (updates.currencyCode !== undefined) sanitized.currencyCode = clip(updates.currencyCode, 6) || 'INR';
    if (updates.weekStartsOn !== undefined) sanitized.weekStartsOn = updates.weekStartsOn;
    if (updates.dailyStudyTargetHours !== undefined) {
      sanitized.dailyStudyTargetHours = Math.min(24, Math.max(0.5, Number(updates.dailyStudyTargetHours) || 4));
    }
    if (updates.dailyVocabTarget !== undefined) {
      sanitized.dailyVocabTarget = Math.min(50, Math.max(0, Math.round(Number(updates.dailyVocabTarget) || 5)));
    }
    if (updates.theme !== undefined) sanitized.theme = updates.theme;
    if (updates.expenseCategories !== undefined) {
      sanitized.expenseCategories = updates.expenseCategories.slice(0, 25).map((c) => clip(c, 50)).filter(Boolean);
    }
    if (updates.taskCategories !== undefined) {
      sanitized.taskCategories = updates.taskCategories.slice(0, 25).map((c) => clip(c, 50)).filter(Boolean);
    }
    if (updates.taskPillars !== undefined) {
      sanitized.taskPillars = updates.taskPillars.slice(0, 25).map((p) => clip(p, 50)).filter(Boolean);
    }
    if (updates.selfCareItems !== undefined) {
      sanitized.selfCareItems = updates.selfCareItems.slice(0, 30);
    }
    await updateDoc(doc(db, 'users', uid), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- TASKS ---
export async function createTask(
  uid: string,
  input: Omit<Task, 'id' | 'userId' | 'originalDueDate' | 'parentTaskId' | 'carriedOverCount' | 'completedAt' | 'createdAt' | 'updatedAt'> & {
    originalDueDate?: string;
    parentTaskId?: string;
    carriedOverCount?: number;
  }
): Promise<string> {
  const path = `users/${uid}/tasks`;
  try {
    const estimatedMinutes = Math.min(1440, Math.max(1, Math.round(Number(input.estimatedMinutes) || 30)));
    const quadrant = input.quadrant || classifyTaskQuadrant(estimatedMinutes, input.energyLevel);
    const docRef = doc(collection(db, path));
    await setDoc(docRef, {
      userId: uid,
      title: clip(input.title, 200),
      description: clipKeepSpaces(input.description, 1000),
      dueDate: input.dueDate,
      originalDueDate: input.originalDueDate || input.dueDate,
      priority: input.priority,
      status: input.status || 'pending',
      estimatedMinutes,
      energyLevel: input.energyLevel,
      quadrant,
      category: clip(input.category || 'Personal', 60) || 'Personal',
      pillar: clip(input.pillar || 'SDE', 60) || 'SDE',
      parentTaskId: clip(input.parentTaskId, 128),
      carriedOverCount: input.carriedOverCount ?? 0,
      completedAt: '',
      recurrence: input.recurrence || 'none',
      completedDates: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTask(
  uid: string,
  taskId: string,
  updates: Partial<
    Pick<
      Task,
      | 'title'
      | 'description'
      | 'dueDate'
      | 'priority'
      | 'status'
      | 'estimatedMinutes'
      | 'energyLevel'
      | 'quadrant'
      | 'category'
      | 'pillar'
      | 'carriedOverCount'
      | 'completedAt'
      | 'recurrence'
      | 'completedDates'
    >
  >
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = clip(updates.title, 200);
    if (updates.description !== undefined) payload.description = clipKeepSpaces(updates.description, 1000);
    if (updates.dueDate !== undefined) payload.dueDate = updates.dueDate;
    if (updates.priority !== undefined) payload.priority = updates.priority;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.estimatedMinutes !== undefined) {
      payload.estimatedMinutes = Math.min(1440, Math.max(1, Math.round(Number(updates.estimatedMinutes) || 30)));
    }
    if (updates.energyLevel !== undefined) payload.energyLevel = updates.energyLevel;
    if (updates.quadrant !== undefined) payload.quadrant = updates.quadrant;
    if (updates.category !== undefined) payload.category = clip(updates.category, 60) || 'Personal';
    if (updates.pillar !== undefined) payload.pillar = clip(updates.pillar, 60) || 'SDE';
    if (updates.carriedOverCount !== undefined) payload.carriedOverCount = Math.min(100, Math.max(0, updates.carriedOverCount));
    if (updates.completedAt !== undefined) payload.completedAt = clip(updates.completedAt, 40);
    if (updates.recurrence !== undefined) payload.recurrence = updates.recurrence;
    if (updates.completedDates !== undefined) {
      payload.completedDates = updates.completedDates
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .slice(-400);
    }
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- HABITS & LOGS ---
export async function createHabit(
  uid: string,
  input: Omit<Habit, 'id' | 'userId' | 'active' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/habits`;
  try {
    const ref = await addDoc(collection(db, path), {
      userId: uid,
      name: clip(input.name, 100),
      targetValue: Math.min(1000, Math.max(0, Number(input.targetValue) || 1)),
      unit: clip(input.unit || 'done', 40) || 'done',
      trackingType: input.trackingType,
      frequency: input.frequency,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHabit(
  uid: string,
  habitId: string,
  updates: Partial<Pick<Habit, 'name' | 'targetValue' | 'unit' | 'trackingType' | 'frequency' | 'active'>>
): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = clip(updates.name, 100);
    if (updates.targetValue !== undefined) payload.targetValue = Math.min(1000, Math.max(0, Number(updates.targetValue) || 0));
    if (updates.unit !== undefined) payload.unit = clip(updates.unit, 40) || 'done';
    if (updates.trackingType !== undefined) payload.trackingType = updates.trackingType;
    if (updates.frequency !== undefined) payload.frequency = updates.frequency;
    if (updates.active !== undefined) payload.active = updates.active;
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHabit(uid: string, habitId: string): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertHabitLog(
  uid: string,
  habitId: string,
  date: string,
  data: { value: number; completed: boolean; skipped: boolean }
): Promise<void> {
  const logId = `${habitId}_${date}`;
  const path = `users/${uid}/habitLogs/${logId}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      habitId,
      date,
      value: Math.min(1000, Math.max(0, Number(data.value) || 0)),
      completed: Boolean(data.completed),
      skipped: Boolean(data.skipped),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- DAILY ENTRY (Thoughts, Skincare, Study Target, Mood) ---
export async function saveDailyEntry(
  uid: string,
  date: string,
  entry: Omit<DailyEntry, 'id' | 'userId' | 'date' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/dailyEntries/${date}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      date,
      thoughts: clipKeepSpaces(entry.thoughts, 4000),
      skincareStatus: entry.skincareStatus || {},
      studyTargetHours: Math.min(24, Math.max(0, Number(entry.studyTargetHours) || 4)),
      moodLevel: Math.min(5, Math.max(0, Math.round(Number(entry.moodLevel) || 0))),
      moodNote: clipKeepSpaces(entry.moodNote, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- COMMITMENTS ---
export async function createCommitment(
  uid: string,
  input: Omit<Commitment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/commitments`;
  try {
    const ref = await addDoc(collection(db, path), {
      userId: uid,
      title: clip(input.title, 160),
      date: input.date,
      startTime: clip(input.startTime, 10) || '09:00',
      endTime: clip(input.endTime, 10) || '10:00',
      location: clip(input.location, 160),
      notes: clipKeepSpaces(input.notes, 500),
      status: input.status || 'upcoming',
      recurrence: input.recurrence || 'none',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCommitment(
  uid: string,
  commitmentId: string,
  updates: Partial<Pick<Commitment, 'title' | 'date' | 'startTime' | 'endTime' | 'location' | 'notes' | 'status' | 'recurrence'>>
): Promise<void> {
  const path = `users/${uid}/commitments/${commitmentId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = clip(updates.title, 160);
    if (updates.date !== undefined) payload.date = updates.date;
    if (updates.startTime !== undefined) payload.startTime = clip(updates.startTime, 10);
    if (updates.endTime !== undefined) payload.endTime = clip(updates.endTime, 10);
    if (updates.location !== undefined) payload.location = clip(updates.location, 160);
    if (updates.notes !== undefined) payload.notes = clipKeepSpaces(updates.notes, 500);
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.recurrence !== undefined) payload.recurrence = updates.recurrence;
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCommitment(uid: string, commitmentId: string): Promise<void> {
  const path = `users/${uid}/commitments/${commitmentId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- STUDY SESSIONS ---
export async function createStudySession(
  uid: string,
  input: Omit<StudySession, 'id' | 'userId' | 'createdAt'>
): Promise<string> {
  const path = `users/${uid}/studySessions`;
  try {
    const ref = await addDoc(collection(db, path), {
      userId: uid,
      date: input.date,
      subject: clip(input.subject, 120),
      startTime: clip(input.startTime, 10),
      endTime: clip(input.endTime, 10),
      durationMinutes: Math.min(1440, Math.max(1, Math.round(Number(input.durationMinutes) || 30))),
      notes: clipKeepSpaces(input.notes, 500),
      taskId: clip(input.taskId, 128),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStudySession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/studySessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- DEBT ACCOUNTS & TRANSACTIONS ---
export async function createDebtAccount(
  uid: string,
  input: Omit<DebtAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/debtAccounts`;
  try {
    const ref = await addDoc(collection(db, path), {
      userId: uid,
      personName: clip(input.personName, 100),
      accountType: input.accountType,
      openingBalance: Math.min(1_000_000_000, Math.max(0, Math.round((Number(input.openingBalance) || 0) * 100) / 100)),
      notes: clipKeepSpaces(input.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDebtAccount(uid: string, accountId: string): Promise<void> {
  const path = `users/${uid}/debtAccounts/${accountId}`;
  try {
    const txSnap = await getDocs(
      query(
        collection(db, `users/${uid}/transactions`),
        where('userId', '==', uid),
        where('debtAccountId', '==', accountId)
      )
    );
    const docs = txSnap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 400)) {
        batch.update(d.ref, { debtAccountId: '', updatedAt: serverTimestamp() });
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransaction(
  uid: string,
  input: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/transactions`;
  try {
    const docRef = doc(collection(db, path));
    await setDoc(docRef, {
      userId: uid,
      date: input.date,
      amount: Math.round(Number(input.amount) * 100) / 100,
      type: input.type,
      category: clip(input.category || 'Miscellaneous', 60) || 'Miscellaneous',
      comment: clipKeepSpaces(input.comment, 400),
      personName: clip(input.personName, 100),
      debtAccountId: clip(input.debtAccountId, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  uid: string,
  txId: string,
  updates: Partial<Pick<Transaction, 'date' | 'amount' | 'type' | 'category' | 'comment' | 'personName' | 'debtAccountId'>>
): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.date !== undefined) payload.date = updates.date;
    if (updates.amount !== undefined) payload.amount = Math.round(Number(updates.amount) * 100) / 100;
    if (updates.type !== undefined) payload.type = updates.type;
    if (updates.category !== undefined) payload.category = clip(updates.category, 60) || 'Miscellaneous';
    if (updates.comment !== undefined) payload.comment = clipKeepSpaces(updates.comment, 400);
    if (updates.personName !== undefined) payload.personName = clip(updates.personName, 100);
    if (updates.debtAccountId !== undefined) payload.debtAccountId = clip(updates.debtAccountId, 128);
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- POMODORO ---
export async function createPomodoroSession(
  uid: string,
  input: Omit<PomodoroSession, 'id' | 'userId' | 'createdAt'>
): Promise<string> {
  const path = `users/${uid}/pomodoroSessions`;
  try {
    const ref = await addDoc(collection(db, path), {
      userId: uid,
      date: input.date,
      taskId: clip(input.taskId, 128),
      taskTitle: clip(input.taskTitle, 200),
      focusMinutes: Math.min(180, Math.max(1, Math.round(input.focusMinutes))),
      shortBreakMinutes: Math.min(60, Math.max(1, Math.round(input.shortBreakMinutes))),
      longBreakMinutes: Math.min(120, Math.max(1, Math.round(input.longBreakMinutes))),
      actualFocusedMinutes: Math.min(1440, Math.max(0, Math.round(input.actualFocusedMinutes))),
      cyclesCompleted: Math.min(50, Math.max(0, Math.round(input.cyclesCompleted))),
      status: input.status,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- VOCABULARY ---
export async function createVocabularyWord(
  uid: string,
  input: Omit<VocabularyWord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/vocabulary`;
  try {
    const ref = await addDoc(collection(db, path), {
      userId: uid,
      word: clip(input.word, 80),
      meaning: clipKeepSpaces(input.meaning, 400),
      synonyms: clip(input.synonyms, 200),
      antonyms: clip(input.antonyms, 200),
      example: clipKeepSpaces(input.example, 400),
      dateLearned: input.dateLearned,
      status: input.status || 'learning',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVocabularyWord(
  uid: string,
  wordId: string,
  updates: Partial<Pick<VocabularyWord, 'word' | 'meaning' | 'synonyms' | 'antonyms' | 'example' | 'dateLearned' | 'status'>>
): Promise<void> {
  const path = `users/${uid}/vocabulary/${wordId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.word !== undefined) payload.word = clip(updates.word, 80);
    if (updates.meaning !== undefined) payload.meaning = clipKeepSpaces(updates.meaning, 400);
    if (updates.synonyms !== undefined) payload.synonyms = clip(updates.synonyms, 200);
    if (updates.antonyms !== undefined) payload.antonyms = clip(updates.antonyms, 200);
    if (updates.example !== undefined) payload.example = clipKeepSpaces(updates.example, 400);
    if (updates.dateLearned !== undefined) payload.dateLearned = updates.dateLearned;
    if (updates.status !== undefined) payload.status = updates.status;
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVocabularyWord(uid: string, wordId: string): Promise<void> {
  const path = `users/${uid}/vocabulary/${wordId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- WEEKLY & MONTHLY REVIEWS ---
export async function saveWeeklyReview(
  uid: string,
  weekStart: string,
  data: Omit<WeeklyReview, 'id' | 'userId' | 'weekStart' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/weeklyReviews/${weekStart}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      weekStart,
      focusAttention: clipKeepSpaces(data.focusAttention, 1500),
      priorities: clipKeepSpaces(data.priorities, 600),
      thingsToAvoid: clipKeepSpaces(data.thingsToAvoid, 600),
      weeklyGoal: clipKeepSpaces(data.weeklyGoal, 600),
      endReflection: clipKeepSpaces(data.endReflection, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMonthlyReview(
  uid: string,
  yearMonth: string,
  year: number,
  month: number,
  data: Omit<MonthlyReview, 'id' | 'userId' | 'yearMonth' | 'year' | 'month' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/monthlyReviews/${yearMonth}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      yearMonth,
      year,
      month,
      weeklyGoals: data.weeklyGoals || {},
      generalReflection: clipKeepSpaces(data.generalReflection, 3000),
      whatKeptAvoiding: clipKeepSpaces(data.whatKeptAvoiding, 1000),
      whatLearned: clipKeepSpaces(data.whatLearned, 1000),
      whatDeservesAttention: clipKeepSpaces(data.whatDeservesAttention, 1000),
      habitStopped: clipKeepSpaces(data.habitStopped, 1000),
      whatChanged: clipKeepSpaces(data.whatChanged, 1000),
      keepThePoint: clipKeepSpaces(data.keepThePoint, 1000),
      pickTheCue: clipKeepSpaces(data.pickTheCue, 1000),
      lifeRatings: data.lifeRatings || DEFAULT_LIFE_RATINGS,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
