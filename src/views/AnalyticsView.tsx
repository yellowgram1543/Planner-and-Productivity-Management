import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePlanner } from '../context/PlannerContext';
import {
  computeFinancialSummary,
  computeHabitMetrics,
  computeLifeBalanceAverage,
  computeStudyMetrics,
  computeTaskMetrics,
  formatCurrency,
} from '../services/analyticsEngine';
import { DEFAULT_LIFE_RATINGS, LIFE_SECTORS } from '../types/planner';
import {
  formatShortDate,
  getTodayStr,
  getWeekBounds,
  getYearMonthStr,
  MONTH_SHORT,
  shiftDate,
  shiftMonth,
} from '../utils/dates';

export const AnalyticsView: React.FC = () => {
  const {
    profile,
    tasks,
    habits,
    habitLogs,
    studySessions,
    transactions,
    debtAccounts,
    dailyEntries,
    monthlyReviews,
    selectedYear,
    selectedMonth,
  } = usePlanner();

  const today = getTodayStr();

  // Last 8 weeks productivity comparison (Tasks %, Habits %, Study hours)
  const weeklyTrend = useMemo(() => {
    const curBounds = getWeekBounds(today, profile.weekStartsOn);
    const out = [];
    for (let i = 7; i >= 0; i--) {
      const start = shiftDate(curBounds.weekStart, -7 * i);
      const b = getWeekBounds(start, profile.weekStartsOn);
      const wTasks = tasks.filter((t) => t.dueDate >= b.weekStart && t.dueDate <= b.weekEnd);
      const tm = computeTaskMetrics(wTasks, today);
      const hm = computeHabitMetrics(habits, habitLogs, b.days);
      const sm = computeStudyMetrics(
        studySessions.filter((s) => s.date >= b.weekStart && s.date <= b.weekEnd),
        profile.dailyStudyTargetHours,
        7
      );
      out.push({
        label: formatShortDate(b.weekStart),
        tasksPct: tm.completionRate,
        habitsPct: hm.consistencyRate,
        studyHours: sm.totalHours,
      });
    }
    return out;
  }, [today, profile.weekStartsOn, profile.dailyStudyTargetHours, tasks, habits, habitLogs, studySessions]);

  // Last 6 months financial trend (Income vs Actual Expenses vs Net Cash Flow)
  const monthlyFinanceTrend = useMemo(() => {
    const now = new Date();
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const { year, month } = shiftMonth(now.getFullYear(), now.getMonth() + 1, -i);
      const ym = getYearMonthStr(year, month);
      const fin = computeFinancialSummary(
        transactions.filter((tx) => tx.date.startsWith(ym)),
        transactions,
        debtAccounts
      );
      out.push({
        label: `${MONTH_SHORT[month - 1]} ${String(year).slice(2)}`,
        income: fin.totalIncome,
        expenses: fin.totalExpenses,
        netCashFlow: fin.netCashFlow,
      });
    }
    return out;
  }, [transactions, debtAccounts]);

  // Last 14 days mood & study hours
  const moodStudy14 = useMemo(() => {
    const out = [];
    for (let i = 13; i >= 0; i--) {
      const d = shiftDate(today, -i);
      const entry = dailyEntries[d];
      const sm = computeStudyMetrics(
        studySessions.filter((s) => s.date === d),
        profile.dailyStudyTargetHours,
        1
      );
      out.push({
        label: formatShortDate(d),
        mood: entry?.moodLevel || null,
        studyHours: sm.totalHours,
      });
    }
    return out;
  }, [today, dailyEntries, studySessions, profile.dailyStudyTargetHours]);

  // Life Balance Radar comparing Selected Month vs Previous Month
  const curYM = getYearMonthStr(selectedYear, selectedMonth);
  const prevObj = shiftMonth(selectedYear, selectedMonth, -1);
  const prevYM = getYearMonthStr(prevObj.year, prevObj.month);

  const curRatings = monthlyReviews[curYM]?.lifeRatings || DEFAULT_LIFE_RATINGS;
  const prevRatings = monthlyReviews[prevYM]?.lifeRatings;

  const radarData = useMemo(
    () =>
      LIFE_SECTORS.map((s) => ({
        sector: s.label,
        current: curRatings[s.key] || 0,
        previous: prevRatings ? prevRatings[s.key] || 0 : undefined,
      })),
    [curRatings, prevRatings]
  );

  return (
    <div className="space-y-8">
      <header className="border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
          Historical Comparisons &amp; Multi-Horizon Aggregations
        </p>
        <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
          Progress &amp; Analytics
        </h1>
      </header>

      {/* Row 1: 8-Week Productivity + 6-Month Financial Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
          <div>
            <h2 className="font-display text-lg font-medium">8-Week Task &amp; Habit Consistency</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Task completion % and habit consistency % tracked separately
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyTrend} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="tasksPct" name="Tasks %" stroke="#2D6A4F" strokeWidth={2} />
                <Line type="monotone" dataKey="habitsPct" name="Habits %" stroke="#6D597A" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
          <div>
            <h2 className="font-display text-lg font-medium">6-Month Income vs Actual Expenses</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Strict separation of actual spending from debt repayments
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyFinanceTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(v) => formatCurrency(Number(v), profile.currencySymbol)}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="income" name="Income" fill="#2D6A4F" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expenses" name="Actual Expenses" fill="#C86D51" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 2: 14-Day Mood & Study + Monthly Life Balance Radar */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
          <div>
            <h2 className="font-display text-lg font-medium">14-Day Study Hours &amp; Mood</h2>
            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Daily logged study hours alongside 1–5 mood scores
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={moodStudy14} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="studyHours" name="Study hrs" stroke="#6D597A" strokeWidth={2} />
                <Line type="monotone" dataKey="mood" name="Mood (1-5)" stroke="#C86D51" strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-3">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-lg font-medium">Life Balance Comparison</h2>
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                {curYM} {prevRatings ? `vs ${prevYM}` : '(save multiple months to compare)'}
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-[#2D6A4F] dark:text-[#52B788] tabular-nums">
              Avg {computeLifeBalanceAverage(curRatings).toFixed(1)}/10
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid strokeOpacity={0.25} />
                <PolarAngleAxis dataKey="sector" tick={{ fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 10]} tick={{ fontSize: 10 }} />
                <Radar
                  name={curYM}
                  dataKey="current"
                  stroke="#2D6A4F"
                  fill="#2D6A4F"
                  fillOpacity={0.32}
                />
                {prevRatings && (
                  <Radar
                    name={prevYM}
                    dataKey="previous"
                    stroke="#C86D51"
                    fill="#C86D51"
                    fillOpacity={0.18}
                  />
                )}
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
};
