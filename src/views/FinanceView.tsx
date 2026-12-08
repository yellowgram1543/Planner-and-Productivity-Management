import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { usePlanner } from '../context/PlannerContext';
import {
  computeFinancialSummary,
  findDebtAccountByName,
  formatCurrency,
  validateTransactionInput,
} from '../services/analyticsEngine';
import {
  createDebtAccount,
  createTransaction,
  deleteDebtAccount,
  deleteTransaction,
  updateTransaction,
} from '../services/plannerDb';
import type { DebtAccountType, Transaction, TransactionType } from '../types/planner';
import { getTodayStr, getWeekBounds, getYearMonthStr } from '../utils/dates';

type PeriodFilter = 'today' | 'week' | 'month' | 'custom_month' | 'all';

const TX_TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Expense (Spent)',
  income: 'Income (Gain)',
  lending: 'Lending (To take)',
  borrowing: 'Borrowing (Debt)',
  debt_repayment: 'Debt Repayment',
  lending_recovery: 'Lending Recovery',
};

export const FinanceView: React.FC = () => {
  const { user, profile, transactions, debtAccounts } = usePlanner();

  const today = getTodayStr();
  const weekBounds = useMemo(() => getWeekBounds(today, profile.weekStartsOn), [today, profile.weekStartsOn]);
  const thisMonth = getYearMonthStr(new Date().getFullYear(), new Date().getMonth() + 1);

  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');

  // Transaction form state
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState(profile.expenseCategories[0] || 'Food');
  const [date, setDate] = useState(today);
  const [comment, setComment] = useState('');
  const [personName, setPersonName] = useState('');
  const [debtAccountId, setDebtAccountId] = useState('');
  const [txError, setTxError] = useState<string | null>(null);
  const [txSubmitting, setTxSubmitting] = useState(false);

  // Debt Settlement Modal state
  const [settleAccount, setSettleAccount] = useState<import('../services/analyticsEngine').DebtAccountComputed | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleDate, setSettleDate] = useState(today);
  const [settleComment, setSettleComment] = useState('');
  const [settleSubmitting, setSettleSubmitting] = useState(false);
  const [settleError, setSettleError] = useState<string | null>(null);

  const openSettleModal = (d: import('../services/analyticsEngine').DebtAccountComputed) => {
    setSettleAccount(d);
    setSettleAmount(String(d.closingBalance));
    setSettleDate(today);
    setSettleComment(`Settlement for ${d.account.personName}`);
    setSettleError(null);
  };

  const handleSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !settleAccount) return;
    const numAmt = Number(settleAmount);
    const txType: TransactionType = settleAccount.netBalance < 0 ? 'debt_repayment' : 'lending_recovery';

    const err = validateTransactionInput(
      {
        amount: numAmt,
        type: txType,
        debtAccountId: settleAccount.account.id,
      },
      transactions,
      debtAccounts
    );
    if (err) {
      setSettleError(err);
      return;
    }

    setSettleSubmitting(true);
    setSettleError(null);
    try {
      await createTransaction(user.uid, {
        date: settleDate,
        amount: numAmt,
        type: txType,
        category: TX_TYPE_LABELS[txType],
        comment: settleComment.trim() || `Settlement for ${settleAccount.account.personName}`,
        personName: settleAccount.account.personName,
        debtAccountId: settleAccount.account.id,
      });
      setSettleAccount(null);
    } catch (e2) {
      setSettleError(e2 instanceof Error ? e2.message : 'Unable to record settlement.');
    } finally {
      setSettleSubmitting(false);
    }
  };

  // New Debt Account form (Opening / Before Debt tracking)
  const [showAddDebt, setShowAddDebt] = useState(false);
  const [debtPerson, setDebtPerson] = useState('');
  const [debtType, setDebtType] = useState<DebtAccountType>('payable');
  const [debtOpening, setDebtOpening] = useState('0');
  const [debtNotes, setDebtNotes] = useState('');
  const [debtFormError, setDebtFormError] = useState<string | null>(null);

  const [selectedMonthStr, setSelectedMonthStr] = useState(thisMonth);

  const periodTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (period === 'today') return tx.date === today;
      if (period === 'week') return tx.date >= weekBounds.weekStart && tx.date <= weekBounds.weekEnd;
      if (period === 'month') return tx.date.startsWith(thisMonth);
      if (period === 'custom_month') return tx.date.startsWith(selectedMonthStr);
      return true;
    });
  }, [transactions, period, today, weekBounds, thisMonth, selectedMonthStr]);

  const summary = useMemo(
    () => computeFinancialSummary(periodTransactions, transactions, debtAccounts),
    [periodTransactions, transactions, debtAccounts]
  );

  const visibleTransactions = useMemo(() => {
    return periodTransactions
      .filter((tx) => (typeFilter === 'all' ? true : tx.type === typeFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [periodTransactions, typeFilter]);

  const compatibleDebtAccounts = useMemo(() => {
    const map = new Map<string, { id: string; personName: string; closingBalance: number; direction: string }>();
    for (const d of summary.debtAccounts) {
      map.set(d.account.personName.trim().toLowerCase(), {
        id: d.account.id,
        personName: d.account.personName,
        closingBalance: d.closingBalance,
        direction: d.direction,
      });
    }
    for (const tx of transactions) {
      if (tx.personName) {
        const key = tx.personName.trim().toLowerCase();
        if (!map.has(key)) {
          const existing = findDebtAccountByName(debtAccounts, tx.personName);
          if (existing) {
            map.set(key, {
              id: existing.id,
              personName: existing.personName,
              closingBalance: 0,
              direction: 'settled',
            });
          } else {
            map.set(key, {
              id: `virtual_${key}`,
              personName: tx.personName,
              closingBalance: 0,
              direction: 'settled',
            });
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.personName.localeCompare(b.personName));
  }, [summary.debtAccounts, transactions, debtAccounts]);

  const resetTxForm = () => {
    setEditingTxId(null);
    setAmount('');
    setType('expense');
    setCategory(profile.expenseCategories[0] || 'Food');
    setDate(today);
    setComment('');
    setPersonName('');
    setDebtAccountId('');
    setTxError(null);
  };

  const startEditTx = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setAmount(String(tx.amount));
    setType(tx.type);
    setCategory(tx.category);
    setDate(tx.date);
    setComment(tx.comment);
    setPersonName(tx.personName);
    setDebtAccountId(tx.debtAccountId);
    setTxError(null);
  };

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || txSubmitting) return;

    const numAmt = Number(amount);
    const err = validateTransactionInput(
      {
        amount: numAmt,
        type,
        debtAccountId,
        personName,
        editingTransactionId: editingTxId || undefined,
      },
      transactions,
      debtAccounts
    );
    if (err) {
      setTxError(err);
      return;
    }

    setTxSubmitting(true);
    setTxError(null);
    try {
      let resolvedDebtAccountId = debtAccountId;
      let resolvedPersonName = personName.trim();
      const isDebtType = type === 'borrowing' || type === 'lending' || type === 'debt_repayment' || type === 'lending_recovery';

      if (isDebtType) {
        if (resolvedDebtAccountId.startsWith('virtual_')) {
          const vName = resolvedDebtAccountId.replace('virtual_', '');
          const foundAcc = debtAccounts.find((a) => a.personName.trim().toLowerCase() === vName);
          if (foundAcc) {
            resolvedDebtAccountId = foundAcc.id;
            resolvedPersonName = foundAcc.personName;
          } else {
            resolvedPersonName = vName;
            resolvedDebtAccountId = '';
          }
        }

        if (resolvedDebtAccountId) {
          const linked = debtAccounts.find((a) => a.id === resolvedDebtAccountId);
          if (linked) {
            resolvedPersonName = linked.personName;
          }
        } else if (resolvedPersonName) {
          const existing = findDebtAccountByName(debtAccounts, resolvedPersonName);
          if (existing) {
            resolvedDebtAccountId = existing.id;
            resolvedPersonName = existing.personName;
          } else {
            const accountType = (type === 'borrowing' || type === 'debt_repayment') ? 'payable' : 'receivable';
            const newId = await createDebtAccount(user.uid, {
              personName: resolvedPersonName,
              accountType,
              openingBalance: 0,
              notes: '',
            });
            resolvedDebtAccountId = newId;
          }
        }
      } else {
        resolvedDebtAccountId = '';
        resolvedPersonName = '';
      }

      const payload = {
        date,
        amount: numAmt,
        type,
        category: type === 'expense' ? category : TX_TYPE_LABELS[type],
        comment: comment.trim(),
        personName: resolvedPersonName,
        debtAccountId: resolvedDebtAccountId,
      };
      if (editingTxId) {
        await updateTransaction(user.uid, editingTxId, payload);
      } else {
        await createTransaction(user.uid, payload);
      }
      resetTxForm();
    } catch (e2) {
      setTxError(e2 instanceof Error ? e2.message : 'Unable to save transaction.');
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleAddDebtAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !debtPerson.trim()) return;
    const dup = findDebtAccountByName(debtAccounts, debtPerson);
    if (dup) {
      setDebtFormError(`${dup.personName} is already in the ledger. Record a transaction against them instead.`);
      return;
    }
    setDebtFormError(null);
    await createDebtAccount(user.uid, {
      personName: debtPerson.trim(),
      accountType: debtType,
      openingBalance: Math.max(0, Number(debtOpening) || 0),
      notes: debtNotes.trim(),
    });
    setDebtPerson('');
    setDebtOpening('0');
    setDebtNotes('');
    setShowAddDebt(false);
  };

  return (
    <div className="space-y-8">
      {/* Header + Period Filter */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
            Expenses, Income, Lending &amp; Before-Debt Ledger
          </p>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            Finance &amp; Debt Management
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#EFECE5] dark:bg-[#242320]">
            {(['today', 'week', 'month', 'custom_month', 'all'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer capitalize ${
                  period === p
                    ? 'bg-white dark:bg-[#1C1C1A] text-[#1C1B18] dark:text-[#F2EFE9]'
                    : 'text-[#5C5A54] dark:text-[#A8A49B]'
                }`}
              >
                {p === 'all'
                  ? 'All Time'
                  : p === 'week'
                  ? 'This Week'
                  : p === 'month'
                  ? 'This Month'
                  : p === 'custom_month'
                  ? 'Past Month'
                  : 'Today'}
              </button>
            ))}
          </div>

          {period === 'custom_month' && (
            <input
              type="month"
              value={selectedMonthStr}
              onChange={(e) => e.target.value && setSelectedMonthStr(e.target.value)}
              aria-label="Select past month"
              className="px-2.5 py-1.5 text-xs font-mono rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A]"
            />
          )}
        </div>
      </header>

      {/* Financial Formula KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Actual Expenses (Spent)</p>
          <p className="font-mono text-xl font-semibold tabular-nums mt-1 text-[#C86D51]">
            {formatCurrency(summary.totalExpenses, profile.currencySymbol)}
          </p>
          <p className="text-[11px] text-[#7A7770] mt-1">Excludes debt repayments &amp; lending</p>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Actual Income (Gain)</p>
          <p className="font-mono text-xl font-semibold tabular-nums mt-1 text-[#2D6A4F] dark:text-[#52B788]">
            {formatCurrency(summary.totalIncome, profile.currencySymbol)}
          </p>
          <p className="text-[11px] text-[#7A7770] mt-1">Excludes borrowing &amp; recoveries</p>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Net Cash Movement</p>
          <p className="font-mono text-xl font-semibold tabular-nums mt-1">
            {formatCurrency(summary.netCashFlow, profile.currencySymbol)}
          </p>
          <p className="text-[11px] font-mono text-[#7A7770] mt-1">I + B + R_L − E − L − R_B</p>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Outstanding Debt (To Give)</p>
          <p className="font-mono text-xl font-semibold tabular-nums mt-1 text-[#B91C1C] dark:text-[#F87171]">
            {formatCurrency(summary.outstandingPayable, profile.currencySymbol)}
          </p>
          <p className="text-[11px] text-[#7A7770] mt-1">Opening + Borrowed − Repaid</p>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-4">
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">Receivables (To Take)</p>
          <p className="font-mono text-xl font-semibold tabular-nums mt-1 text-[#6D597A] dark:text-[#C5B3D6]">
            {formatCurrency(summary.outstandingReceivable, profile.currencySymbol)}
          </p>
          <p className="text-[11px] text-[#7A7770] mt-1">Opening + Lent − Recovered</p>
        </div>
      </section>

      {/* Main Grid: Record Transaction Form + Debt Accounts Ledger */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Record / Edit Transaction Form */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
            <h2 className="font-display text-lg font-medium">
              {editingTxId ? 'Edit Transaction' : 'Record Transaction'}
            </h2>
            {editingTxId && (
              <button
                type="button"
                onClick={resetTxForm}
                className="inline-flex items-center gap-1 text-xs text-[#5C5A54] hover:text-[#1C1B18] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel edit</span>
              </button>
            )}
          </div>

          <form onSubmit={handleTxSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Amount ({profile.currencySymbol})
                </label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Type</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(TX_TYPE_LABELS) as TransactionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t);
                      setDebtAccountId('');
                      setTxError(null);
                    }}
                    className={`px-2.5 py-2 text-xs rounded-md border text-left transition-colors cursor-pointer ${
                      type === t
                        ? 'border-[#2D6A4F] bg-[#E9EFEA] dark:bg-[#1E2E26] text-[#1F4E3A] dark:text-[#8CE0B4] font-medium'
                        : 'border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B] hover:bg-[#FAF9F6] dark:hover:bg-[#242320]'
                    }`}
                  >
                    {TX_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {type === 'expense' && (
              <div>
                <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                  Category Tag
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  {profile.expenseCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(type === 'borrowing' || type === 'debt_repayment' || type === 'lending' || type === 'lending_recovery') && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                    Person
                  </label>
                  <select
                    value={debtAccountId}
                    onChange={(e) => setDebtAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    <option value="">
                      {compatibleDebtAccounts.length === 0
                        ? 'No people yet — type a name below'
                        : 'Select person, or type a new name below...'}
                    </option>
                    {compatibleDebtAccounts.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.personName} —{' '}
                        {item.direction === 'they_owe'
                          ? `owes you ${formatCurrency(item.closingBalance, profile.currencySymbol)}`
                          : item.direction === 'you_owe'
                            ? `you owe ${formatCurrency(item.closingBalance, profile.currencySymbol)}`
                            : 'settled'}
                      </option>
                    ))}
                  </select>
                </div>

                {!debtAccountId && (
                  <div>
                    <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                      New person name
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={personName}
                      onChange={(e) => setPersonName(e.target.value)}
                      placeholder="Added to the ledger automatically"
                      className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Comment</label>
              <input
                type="text"
                maxLength={400}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Context, split note, receipt detail..."
                className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
              />
            </div>

            {txError && (
              <p className="text-xs text-[#B91C1C] dark:text-[#F87171] bg-[#FEE2E2]/50 dark:bg-[#3A1E1E] px-3 py-2 rounded-md">
                {txError}
              </p>
            )}

            <button
              type="submit"
              disabled={txSubmitting}
              className="w-full py-2.5 text-sm font-medium rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white cursor-pointer disabled:opacity-50"
            >
              {txSubmitting ? 'Saving...' : editingTxId ? 'Update Transaction' : 'Save Transaction'}
            </button>
          </form>
        </div>

        {/* Debt & Loan Accounts (Before-Debt & Closing-Debt Tracking) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
              <div>
                <h2 className="font-display text-lg font-medium">Debt &amp; Loan Accounts</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  Track opening (&ldquo;before debt&rdquo;) balances, new loans, and partial repayments accurately
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDebt((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413] hover:bg-[#EFECE5] dark:hover:bg-[#242320] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Person</span>
              </button>
            </div>

            {showAddDebt && (
              <form
                onSubmit={handleAddDebtAccount}
                className="p-3.5 rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29] grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
              >
                <div>
                  <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Person</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={debtPerson}
                    onChange={(e) => setDebtPerson(e.target.value)}
                    placeholder="Name"
                    className="w-full px-2.5 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">Direction</label>
                  <select
                    value={debtType}
                    onChange={(e) => setDebtType(e.target.value as DebtAccountType)}
                    className="w-full px-2.5 py-1.5 text-sm rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  >
                    <option value="payable">I owe them</option>
                    <option value="receivable">They owe me</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5C5A54] dark:text-[#A8A49B] mb-1">
                    Opening ({profile.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={debtOpening}
                    onChange={(e) => setDebtOpening(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-mono rounded bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium rounded bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
                >
                  Save Account
                </button>
                {debtFormError && (
                  <p className="sm:col-span-4 text-xs text-[#B91C1C] dark:text-[#F87171]">{debtFormError}</p>
                )}
              </form>
            )}

            {summary.debtAccounts.length === 0 ? (
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-4">
                No debt or lending accounts created yet. Add a person to track opening balances and partial repayments.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#EFECE5] dark:border-[#2A2925] text-[#7A7770]">
                      <th className="py-2 text-left font-medium">Person</th>
                      <th className="py-2 text-right font-medium">Opening</th>
                      <th className="py-2 text-right font-medium">You gave</th>
                      <th className="py-2 text-right font-medium">They gave</th>
                      <th className="py-2 text-right font-medium">Balance</th>
                      <th className="py-2 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE5] dark:divide-[#2A2925] font-mono tabular-nums">
                    {summary.debtAccounts.map((d) => (
                      <tr key={d.account.id}>
                        <td className="py-2.5 font-sans font-medium">{d.account.personName}</td>
                        <td className="py-2.5 text-right">{formatCurrency(d.openingBalance, profile.currencySymbol)}</td>
                        <td className="py-2.5 text-right">{formatCurrency(d.youGave, profile.currencySymbol)}</td>
                        <td className="py-2.5 text-right">{formatCurrency(d.theyGave, profile.currencySymbol)}</td>
                        <td
                          className={`py-2.5 text-right font-semibold ${
                            d.direction === 'you_owe'
                              ? 'text-[#B91C1C] dark:text-[#F87171]'
                              : d.direction === 'they_owe'
                                ? 'text-[#6D597A] dark:text-[#C5B3D6]'
                                : 'text-[#2D6A4F]'
                          }`}
                        >
                          {formatCurrency(d.closingBalance, profile.currencySymbol)}
                          <span className="block font-sans font-normal text-[10px] text-[#7A7770]">
                            {d.direction === 'you_owe' ? 'you owe' : d.direction === 'they_owe' ? 'owes you' : 'settled'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => openSettleModal(d)}
                              disabled={d.direction === 'settled'}
                              className="px-2 py-1 text-[11px] font-medium rounded bg-[#2D6A4F]/10 text-[#2D6A4F] dark:text-[#52B788] hover:bg-[#2D6A4F]/20 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                            >
                              Settle
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (user && window.confirm(`Remove ${d.account.personName} from the ledger? Their transactions are kept but unlinked.`)) {
                                  void deleteDebtAccount(user.uid, d.account.id);
                                }
                              }}
                              aria-label={`Delete ${d.account.personName}`}
                              className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Category Expense Chart */}
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
            <h2 className="font-display text-lg font-medium">Actual Expenses by Category</h2>
            {summary.byCategory.length === 0 ? (
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-6">
                Log expenses in this period to see category distribution.
              </p>
            ) : (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.byCategory} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val) => [formatCurrency(Number(val), profile.currencySymbol), 'Spent']}
                    />
                    <Bar dataKey="amount" fill="#C86D51" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Transaction History Table */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
          <h2 className="font-display text-lg font-medium">Transaction History</h2>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TransactionType | 'all')}
            aria-label="Filter transaction type"
            className="px-2.5 py-1.5 text-xs rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          >
            <option value="all">All types</option>
            {(Object.keys(TX_TYPE_LABELS) as TransactionType[]).map((t) => (
              <option key={t} value={t}>
                {TX_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        {visibleTransactions.length === 0 ? (
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-6 text-center">
            No transactions recorded for this filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EFECE5] dark:border-[#2A2925] text-xs text-[#7A7770]">
                  <th className="py-2 text-left font-medium">Date</th>
                  <th className="py-2 text-left font-medium">Type</th>
                  <th className="py-2 text-left font-medium">Category / Person</th>
                  <th className="py-2 text-left font-medium">Comment</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
                {visibleTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#191917]">
                    <td className="py-2.5 font-mono text-xs tabular-nums text-[#5C5A54] dark:text-[#A8A49B]">
                      {tx.date}
                    </td>
                    <td className="py-2.5 text-xs font-medium">{TX_TYPE_LABELS[tx.type]}</td>
                    <td className="py-2.5 text-xs">
                      {tx.category}
                      {tx.personName ? ` · ${tx.personName}` : ''}
                    </td>
                    <td className="py-2.5 text-xs text-[#5C5A54] dark:text-[#A8A49B] max-w-xs truncate">
                      {tx.comment || '—'}
                    </td>
                    <td
                      className={`py-2.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        tx.type === 'income' || tx.type === 'lending_recovery'
                          ? 'text-[#2D6A4F] dark:text-[#52B788]'
                          : tx.type === 'expense'
                          ? 'text-[#C86D51]'
                          : 'text-[#1C1B18] dark:text-[#F2EFE9]'
                      }`}
                    >
                      {tx.type === 'income' || tx.type === 'borrowing' || tx.type === 'lending_recovery' ? '+' : '-'}
                      {formatCurrency(tx.amount, profile.currencySymbol)}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditTx(tx)}
                          aria-label="Edit transaction"
                          className="p-1 text-[#7A7770] hover:text-[#2D6A4F] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => user && void deleteTransaction(user.uid, tx.id)}
                          aria-label="Delete transaction"
                          className="p-1 text-[#7A7770] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Debt Settlement Modal */}
      {settleAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-3">
              <div>
                <h3 className="font-display text-lg font-medium">
                  Settle up: {settleAccount.account.personName}
                </h3>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                  {settleAccount.netBalance < 0 ? 'You owe them' : 'They owe you'} · Outstanding: {formatCurrency(settleAccount.closingBalance, profile.currencySymbol)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleAccount(null)}
                className="p-1 text-[#8E8A82] hover:text-[#2A2925] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {settleError && (
              <div className="p-3 rounded-md bg-[#FEE2E2]/60 dark:bg-[#7F1D1D]/30 border border-[#F87171]/40 text-xs text-[#B91C1C] dark:text-[#F87171]">
                {settleError}
              </div>
            )}

            <form onSubmit={handleSettleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Settlement Amount ({profile.currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={settleDate}
                  onChange={(e) => setSettleDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Comment / Note
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={settleComment}
                  onChange={(e) => setSettleComment(e.target.value)}
                  placeholder="e.g., Full settlement transferred via UPI..."
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div className="pt-2 border-t border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSettleAccount(null)}
                  className="px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs font-medium hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settleSubmitting}
                  className="px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {settleSubmitting ? 'Processing...' : 'Confirm Settlement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
