import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import { classifyTaskQuadrant, findDebtAccountByName, validateTransactionInput } from '../services/analyticsEngine';
import { createTask, createTransaction, createDebtAccount } from '../services/plannerDb';
import {
  QUADRANT_META,
  TASK_CATEGORIES,
  type EnergyLevel,
  type TaskPriority,
  type TaskQuadrant,
  type TransactionType,
} from '../types/planner';
import { getTodayStr } from '../utils/dates';

export const QuickAddModal: React.FC = () => {
  const {
    user,
    profile,
    quickAddMode,
    openQuickAdd,
    closeQuickAdd,
    selectedDate,
    transactions,
    debtAccounts,
  } = usePlanner();

  // Task state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(selectedDate || getTodayStr());
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('high');
  const [manualQuadrant, setManualQuadrant] = useState<TaskQuadrant | 'auto'>('auto');
  const [category, setCategory] = useState(profile.taskCategories?.[0] || 'Study');
  const [pillar, setPillar] = useState(profile.taskPillars?.[0] || 'SDE');

  // Transaction state
  const [txAmount, setTxAmount] = useState('');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txCategory, setTxCategory] = useState(profile.expenseCategories[0] || 'Food');
  const [txDate, setTxDate] = useState(selectedDate || getTodayStr());
  const [txComment, setTxComment] = useState('');
  const [txPerson, setTxPerson] = useState('');
  const [txDebtId, setTxDebtId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (quickAddMode) {
      setDueDate(selectedDate || getTodayStr());
      setTxDate(selectedDate || getTodayStr());
      setError(null);
    }
  }, [quickAddMode, selectedDate]);

  if (!quickAddMode || !user) return null;

  const computedQuadrant =
    manualQuadrant === 'auto' ? classifyTaskQuadrant(estimatedMinutes, energyLevel) : manualQuadrant;

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a task title.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createTask(user.uid, {
        title: title.trim(),
        description,
        dueDate,
        priority,
        status: 'pending',
        estimatedMinutes,
        energyLevel,
        quadrant: computedQuadrant,
        category,
        pillar,
      });
      setTitle('');
      setDescription('');
      setManualQuadrant('auto');
      closeQuickAdd();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(txAmount);
    const validationErr = validateTransactionInput(
      { amount: numericAmount, type: txType, debtAccountId: txDebtId, personName: txPerson },
      transactions,
      debtAccounts
    );
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let resolvedDebtId = txDebtId;
      let resolvedPerson = txPerson.trim();
      const isDebtType = txType === 'borrowing' || txType === 'lending' || txType === 'debt_repayment' || txType === 'lending_recovery';

      if (isDebtType) {
        if (resolvedDebtId.startsWith('virtual_')) {
          const vName = resolvedDebtId.replace('virtual_', '');
          const foundAcc = debtAccounts.find((a) => a.personName.trim().toLowerCase() === vName);
          if (foundAcc) {
            resolvedDebtId = foundAcc.id;
            resolvedPerson = foundAcc.personName;
          } else {
            resolvedPerson = vName;
            resolvedDebtId = '';
          }
        }

        if (resolvedDebtId) {
          const linked = debtAccounts.find((a) => a.id === resolvedDebtId);
          if (linked) {
            resolvedPerson = linked.personName;
          }
        } else if (resolvedPerson) {
          const existing = findDebtAccountByName(debtAccounts, resolvedPerson);
          if (existing) {
            resolvedDebtId = existing.id;
            resolvedPerson = existing.personName;
          } else {
            const accountType = (txType === 'borrowing' || txType === 'debt_repayment') ? 'payable' : 'receivable';
            const newId = await createDebtAccount(user.uid, {
              personName: resolvedPerson,
              accountType,
              openingBalance: 0,
              notes: '',
            });
            resolvedDebtId = newId;
          }
        }
      }

      await createTransaction(user.uid, {
        date: txDate,
        amount: numericAmount,
        type: txType,
        category: txType === 'expense' ? txCategory : txType.replace('_', ' '),
        comment: txComment,
        personName: resolvedPerson,
        debtAccountId: resolvedDebtId,
      });
      setTxAmount('');
      setTxComment('');
      setTxPerson('');
      setTxDebtId('');
      closeQuickAdd();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredDebtAccounts = useMemo(() => {
    const map = new Map<string, { id: string; personName: string }>();
    for (const d of debtAccounts) {
      map.set(d.personName.trim().toLowerCase(), { id: d.id, personName: d.personName });
    }
    for (const tx of transactions) {
      if (tx.personName) {
        const key = tx.personName.trim().toLowerCase();
        if (!map.has(key)) {
          const existing = findDebtAccountByName(debtAccounts, tx.personName);
          if (existing) {
            map.set(key, { id: existing.id, personName: existing.personName });
          } else {
            map.set(key, { id: `virtual_${key}`, personName: tx.personName });
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.personName.localeCompare(b.personName));
  }, [debtAccounts, transactions]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
      <div className="w-full max-w-lg bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#F3F1EC] dark:bg-[#242320]">
            <button
              type="button"
              onClick={() => {
                setError(null);
                openQuickAdd('task');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                quickAddMode === 'task'
                  ? 'bg-white dark:bg-[#1C1C1A] text-[#1C1B18] dark:text-[#F2EFE9]'
                  : 'text-[#5C5A54] dark:text-[#A8A49B]'
              }`}
            >
              Add Task
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                openQuickAdd('transaction');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                quickAddMode === 'transaction'
                  ? 'bg-white dark:bg-[#1C1C1A] text-[#1C1B18] dark:text-[#F2EFE9]'
                  : 'text-[#5C5A54] dark:text-[#A8A49B]'
              }`}
            >
              Record Transaction
            </button>
          </div>
          <button
            type="button"
            onClick={closeQuickAdd}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[#5C5A54] hover:text-[#1C1B18] dark:text-[#A8A49B] dark:hover:text-[#F2EFE9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {quickAddMode === 'task' ? (
          <form onSubmit={handleTaskSubmit} className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Task title
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Complete DSA array problems"
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Additional details or acceptance criteria"
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Due date
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Est. minutes
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 30)}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Energy required
                </label>
                <select
                  value={energyLevel}
                  onChange={(e) => setEnergyLevel(e.target.value as EnergyLevel)}
                  className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="high">High energy</option>
                  <option value="low">Low energy</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  {(profile.taskCategories || ['Study', 'Work', 'Personal']).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Pillar / Subject
                </label>
                <select
                  value={pillar}
                  onChange={(e) => setPillar(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  {(profile.taskPillars || ['SDE', 'ML', 'Course']).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Matrix quadrant
                </label>
                <select
                  value={manualQuadrant}
                  onChange={(e) => setManualQuadrant(e.target.value as TaskQuadrant | 'auto')}
                  className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="auto">Auto ({QUADRANT_META[classifyTaskQuadrant(estimatedMinutes, energyLevel)].code})</option>
                  <option value="LT_HE">LT · HE (Quick, Demanding)</option>
                  <option value="HT_HE">HT · HE (Deep Work)</option>
                  <option value="LT_LE">LT · LE (Small, Easy)</option>
                  <option value="HT_LE">HT · LE (Long, Lighter)</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-[#5C5A54] dark:text-[#A8A49B] bg-[#F3F1EC] dark:bg-[#242320] px-3 py-2 rounded-md">
              Assigned to <span className="font-medium text-[#1C1B18] dark:text-[#F2EFE9]">{QUADRANT_META[computedQuadrant].title}</span> ({QUADRANT_META[computedQuadrant].subtitle})
            </div>

            {error && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeQuickAdd}
                className="px-4 py-2 text-sm rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Task'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleTxSubmit} className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Amount ({profile.currencySymbol})
                </label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Transaction type
                </label>
                <select
                  value={txType}
                  onChange={(e) => {
                    setTxType(e.target.value as TransactionType);
                    setTxDebtId('');
                  }}
                  className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="expense">Expense (Spent)</option>
                  <option value="income">Income (Gain)</option>
                  <option value="lending">Lending (To take / Split)</option>
                  <option value="borrowing">Borrowing (New debt)</option>
                  <option value="debt_repayment">Debt Repayment (Paid now)</option>
                  <option value="lending_recovery">Lending Recovery (Received)</option>
                </select>
              </div>

              {txType === 'expense' ? (
                <div>
                  <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                    Category tag
                  </label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    {profile.expenseCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                    Person
                  </label>
                  <select
                    value={txDebtId}
                    onChange={(e) => setTxDebtId(e.target.value)}
                    disabled={txType === 'income'}
                    className="w-full px-2.5 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29] disabled:opacity-50"
                  >
                    <option value="">
                      {txType === 'income' ? 'Not applicable' : 'Select person, or type a new name below...'}
                    </option>
                    {filteredDebtAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.personName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {txType !== 'expense' && txType !== 'income' && !txDebtId && (
              <div>
                <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  New person name
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={txPerson}
                  onChange={(e) => setTxPerson(e.target.value)}
                  placeholder="Added to the ledger automatically"
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                Comment
              </label>
              <input
                type="text"
                maxLength={400}
                value={txComment}
                onChange={(e) => setTxComment(e.target.value)}
                placeholder="Note about this transaction"
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>

            {txType === 'debt_repayment' && (
              <p className="text-xs text-[#2D6A4F] dark:text-[#52B788] bg-[#E9EFEA] dark:bg-[#1E2E26] px-3 py-2 rounded-md">
                Debt repayments reduce your outstanding payable balance and cash flow, and are never
                counted as new expenses.
              </p>
            )}

            {error && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeQuickAdd}
                className="px-4 py-2 text-sm rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Transaction'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
