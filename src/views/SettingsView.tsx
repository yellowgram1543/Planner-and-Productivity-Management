import React, { useEffect, useState } from 'react';
import { Check, Download, LogOut, Plus, Save, Trash2 } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import { updateUserProfile } from '../services/plannerDb';
import { CURRENCY_OPTIONS, type SelfCareItem } from '../types/planner';

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingsView: React.FC = () => {
  const {
    user,
    profile,
    logout,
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
  } = usePlanner();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [currencyCode, setCurrencyCode] = useState(profile.currencyCode);
  const [weekStartsOn, setWeekStartsOn] = useState<'monday' | 'sunday'>(profile.weekStartsOn);
  const [dailyStudyTargetHours, setDailyStudyTargetHours] = useState(profile.dailyStudyTargetHours);
  const [dailyVocabTarget, setDailyVocabTarget] = useState(profile.dailyVocabTarget);
  const [theme, setTheme] = useState<'light' | 'dark'>(profile.theme);
  const [categories, setCategories] = useState<string[]>(profile.expenseCategories);
  const [newCategory, setNewCategory] = useState('');
  const [taskCategories, setTaskCategories] = useState<string[]>(profile.taskCategories || ['Study', 'Work', 'Personal']);
  const [newTaskCategory, setNewTaskCategory] = useState('');
  const [taskPillars, setTaskPillars] = useState<string[]>(profile.taskPillars || ['SDE', 'ML', 'Course']);
  const [newTaskPillar, setNewTaskPillar] = useState('');
  const [selfCareItems, setSelfCareItems] = useState<SelfCareItem[]>(profile.selfCareItems);
  const [newSelfCareLabel, setNewSelfCareLabel] = useState('');
  const [newSelfCareGroup, setNewSelfCareGroup] = useState<SelfCareItem['routineGroup']>('evening');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setCurrencyCode(profile.currencyCode);
    setWeekStartsOn(profile.weekStartsOn);
    setDailyStudyTargetHours(profile.dailyStudyTargetHours);
    setDailyVocabTarget(profile.dailyVocabTarget);
    setTheme(profile.theme);
    setCategories(profile.expenseCategories);
    setTaskCategories(profile.taskCategories || ['Study', 'Work', 'Personal']);
    setTaskPillars(profile.taskPillars || ['SDE', 'ML', 'Course']);
    setSelfCareItems(profile.selfCareItems);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const currencyObj = CURRENCY_OPTIONS.find((c) => c.code === currencyCode) || CURRENCY_OPTIONS[0];
      await updateUserProfile(user.uid, {
        displayName,
        currencyCode: currencyObj.code,
        currencySymbol: currencyObj.symbol,
        weekStartsOn,
        dailyStudyTargetHours,
        dailyVocabTarget,
        theme,
        expenseCategories: categories,
        taskCategories,
        taskPillars,
        selfCareItems,
      });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = () => {
    const clean = newCategory.trim();
    if (!clean || categories.includes(clean) || categories.length >= 25) return;
    setCategories((prev) => [...prev, clean]);
    setNewCategory('');
  };

  const handleAddProfileTaskCategory = () => {
    const clean = newTaskCategory.trim();
    if (!clean || taskCategories.includes(clean) || taskCategories.length >= 25) return;
    setTaskCategories((prev) => [...prev, clean]);
    setNewTaskCategory('');
  };

  const handleAddProfileTaskPillar = () => {
    const clean = newTaskPillar.trim();
    if (!clean || taskPillars.includes(clean) || taskPillars.length >= 25) return;
    setTaskPillars((prev) => [...prev, clean]);
    setNewTaskPillar('');
  };

  const handleAddSelfCare = () => {
    const clean = newSelfCareLabel.trim();
    if (!clean || selfCareItems.length >= 30) return;
    const id = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now().toString().slice(-4);
    setSelfCareItems((prev) => [...prev, { id, label: clean, routineGroup: newSelfCareGroup }]);
    setNewSelfCareLabel('');
  };

  const handleExportJson = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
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
    };
    downloadFile(
      `folio-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(backup, null, 2),
      'application/json'
    );
  };

  const handleExportTransactionsCsv = () => {
    const header = ['Date', 'Type', 'Category', 'Person', 'Amount', 'Comment'];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = transactions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((tx) =>
        [
          tx.date,
          tx.type,
          tx.category,
          tx.personName || '',
          String(tx.amount),
          tx.comment || '',
        ]
          .map(escapeCsv)
          .join(',')
      );
    downloadFile(
      `folio-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
            Profile, Custom Routines, Expense Tags &amp; Portable Backups
          </p>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">Settings</h1>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2]/40 cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </header>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Core Preferences */}
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
            Planner Preferences
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Display Name
              </label>
              <input
                type="text"
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Currency
              </label>
              <select
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Week Starts On
              </label>
              <select
                value={weekStartsOn}
                onChange={(e) => setWeekStartsOn(e.target.value as 'monday' | 'sunday')}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              >
                <option value="monday">Monday</option>
                <option value="sunday">Sunday</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Appearance
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              >
                <option value="light">Warm Paper (Light)</option>
                <option value="dark">Charcoal Ink (Dark)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Daily Study Target (Hours)
              </label>
              <input
                type="number"
                min={0.5}
                max={24}
                step={0.5}
                value={dailyStudyTargetHours}
                onChange={(e) => setDailyStudyTargetHours(Number(e.target.value) || 4)}
                className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Daily Vocabulary Target (Words, 0 to disable)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={dailyVocabTarget}
                onChange={(e) => setDailyVocabTarget(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>
          </div>
        </section>

        {/* Custom Expense Categories */}
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
            Expense Category Tags
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={50}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Add custom tag (e.g., Books, Fitness)..."
              className="flex-1 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />
            <button
              type="button"
              onClick={handleAddCategory}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
            {categories.map((cat) => (
              <div key={cat} className="py-2 flex items-center justify-between text-sm">
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={() => setCategories((prev) => prev.filter((c) => c !== cat))}
                  className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                  aria-label={`Remove ${cat}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Task Category Tags */}
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
            Task Category Tags
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={50}
              value={newTaskCategory}
              onChange={(e) => setNewTaskCategory(e.target.value)}
              placeholder="Add task category (e.g., Study, Work, Personal)..."
              className="flex-1 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />
            <button
              type="button"
              onClick={handleAddProfileTaskCategory}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
            {taskCategories.map((cat) => (
              <div key={cat} className="py-2 flex items-center justify-between text-sm">
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={() => setTaskCategories((prev) => prev.filter((c) => c !== cat))}
                  className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                  aria-label={`Remove ${cat}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Task Pillars / Subjects */}
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
            Task Pillars / Subjects (e.g., SDE, ML, Course)
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={50}
              value={newTaskPillar}
              onChange={(e) => setNewTaskPillar(e.target.value)}
              placeholder="Add pillar / subject (e.g., SDE, ML, Course)..."
              className="flex-1 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />
            <button
              type="button"
              onClick={handleAddProfileTaskPillar}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
            {taskPillars.map((pillar) => (
              <div key={pillar} className="py-2 flex items-center justify-between text-sm">
                <span>{pillar}</span>
                <button
                  type="button"
                  onClick={() => setTaskPillars((prev) => prev.filter((p) => p !== pillar))}
                  className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                  aria-label={`Remove ${pillar}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Custom Self-Care / Skincare Routine Items */}
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-lg font-medium border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
            Self-Care &amp; Skincare Checklist Template
          </h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              maxLength={80}
              value={newSelfCareLabel}
              onChange={(e) => setNewSelfCareLabel(e.target.value)}
              placeholder="Add routine item (e.g., Sunscreen, Vitamins)..."
              className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />
            <select
              value={newSelfCareGroup}
              onChange={(e) => setNewSelfCareGroup(e.target.value as SelfCareItem['routineGroup'])}
              className="px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            >
              <option value="morning">Morning</option>
              <option value="evening">Evening</option>
              <option value="anytime">Anytime</option>
            </select>
            <button
              type="button"
              onClick={handleAddSelfCare}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
            {selfCareItems.map((item) => (
              <div key={item.id} className="py-2 flex items-center justify-between text-sm">
                <div>
                  <span>{item.label}</span>
                  <span className="ml-2 text-xs font-mono text-[#7A7770] capitalize">
                    ({item.routineGroup})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelfCareItems((prev) => prev.filter((i) => i.id !== item.id))}
                  className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                  aria-label={`Remove ${item.label}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : saved ? 'Settings Saved' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* Portable Data Export & Backup */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
          <h2 className="font-display text-lg font-medium">Data Export &amp; Backup</h2>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
            Download your entire personal planner in JSON or your financial transactions in CSV
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Full Backup (JSON)</span>
          </button>
          <button
            type="button"
            onClick={handleExportTransactionsCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Transactions (CSV)</span>
          </button>
        </div>
      </section>
    </div>
  );
};
