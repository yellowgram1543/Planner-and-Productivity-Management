import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import {
  getDaysInMonth,
  getMonthCalendarRows,
  getTodayStr,
  MONTH_NAMES,
  MONTH_SHORT,
} from '../utils/dates';

/**
 * Top Page UI (Handwritten Page 6):
 * Select Year -> 3x4 grid of all 12 Months.
 * Each month shows:
 *   - Month header -> opens Monthly Planner
 *   - Week circles (W1..W5/6) -> opens Weekly Planner (shared across month boundary continuation!)
 *   - Day squares (1..31) -> opens Daily Planner
 */
export const YearOverviewView: React.FC = () => {
  const {
    profile,
    selectedYear,
    openYear,
    openMonthly,
    openWeekly,
    openDaily,
    tasks,
    dailyEntries,
  } = usePlanner();

  const [yearInput, setYearInput] = useState(String(selectedYear));
  const today = getTodayStr();

  // Map YYYY-MM-DD -> activity count for subtle visual shading
  const dayActivity = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (t.dueDate.startsWith(`${selectedYear}-`) && t.status !== 'archived' && t.status !== 'cancelled') {
        map.set(t.dueDate, (map.get(t.dueDate) || 0) + 1);
      }
    }
    for (const key of Object.keys(dailyEntries)) {
      if (key.startsWith(`${selectedYear}-`)) {
        const entry = dailyEntries[key];
        if (entry.thoughts || entry.moodLevel > 0) {
          map.set(key, (map.get(key) || 0) + 1);
        }
      }
    }
    return map;
  }, [tasks, dailyEntries, selectedYear]);

  const handleYearApply = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(yearInput);
    if (Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100) {
      openYear(parsed);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
            Year Explorer · 3×4 Calendar Navigation
          </p>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            {selectedYear} Annual Index
          </h1>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-1">
            Click a month title for the monthly chart, any week circle for its weekly planner, or
            any day square to open that daily page. Weeks spanning two months open the exact same
            weekly record.
          </p>
        </div>

        <form onSubmit={handleYearApply} className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const prev = selectedYear - 1;
              setYearInput(String(prev));
              openYear(prev);
            }}
            aria-label="Previous year"
            className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <input
            type="number"
            min={2000}
            max={2100}
            value={yearInput}
            onChange={(e) => setYearInput(e.target.value)}
            aria-label="Enter year"
            className="w-24 px-3 py-1.5 text-center font-mono text-sm font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] tabular-nums"
          />

          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white cursor-pointer"
          >
            Go
          </button>

          <button
            type="button"
            onClick={() => {
              const next = selectedYear + 1;
              setYearInput(String(next));
              openYear(next);
            }}
            aria-label="Next year"
            className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </form>
      </header>

      {/* 3x4 Grid of 12 Months matching Handwritten Page 6 */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {Array.from({ length: 12 }, (_, idx) => {
          const month = idx + 1;
          const weeks = getMonthCalendarRows(selectedYear, month, profile.weekStartsOn);
          const daysCount = getDaysInMonth(selectedYear, month);
          const monthPrefix = `${selectedYear}-${String(month).padStart(2, '0')}`;
          const isCurrentMonth = today.startsWith(monthPrefix);

          return (
            <div
              key={month}
              className={`bg-white dark:bg-[#1C1C1A] border rounded-lg p-4 space-y-3.5 ${
                isCurrentMonth
                  ? 'border-[#2D6A4F] dark:border-[#52B788]'
                  : 'border-[#E4E0D8] dark:border-[#2E2D29]'
              }`}
            >
              {/* Month Header -> Monthly Planner */}
              <div className="flex items-baseline justify-between border-b border-[#EFECE5] dark:border-[#2A2925] pb-2.5">
                <button
                  type="button"
                  onClick={() => openMonthly(selectedYear, month)}
                  className="text-left group cursor-pointer"
                >
                  <span className="font-mono text-xs text-[#2D6A4F] dark:text-[#52B788] mr-2">
                    {MONTH_SHORT[idx]}
                  </span>
                  <span className="font-display text-lg font-medium group-hover:text-[#2D6A4F] dark:group-hover:text-[#52B788] transition-colors">
                    {MONTH_NAMES[idx]}
                  </span>
                </button>
                <span className="font-mono text-[11px] text-[#7A7770] dark:text-[#8E8A82] tabular-nums">
                  {daysCount} days
                </span>
              </div>

              {/* Weeks Circles -> Weekly Planner */}
              <div>
                <p className="text-[11px] text-[#7A7770] dark:text-[#8E8A82] mb-1.5">
                  Weeks (opens weekly chart)
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {weeks.map((wk) => {
                    const shared = wk.spansPrevMonth || wk.spansNextMonth;
                    return (
                      <button
                        key={wk.weekStart}
                        type="button"
                        onClick={() => openWeekly(wk.weekStart)}
                        title={`Week ${wk.weekIndex} (starts ${wk.weekStart})${
                          shared ? ' — continues across month boundary' : ''
                        }`}
                        className={`w-8 h-8 rounded-full border text-xs font-mono tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                          shared
                            ? 'border-dashed border-[#C86D51] text-[#C86D51] hover:bg-[#FCECE6] dark:hover:bg-[#2D1F1B]'
                            : 'border-[#D5CFC4] dark:border-[#3A3832] text-[#1C1B18] dark:text-[#F2EFE9] hover:border-[#2D6A4F] hover:bg-[#E9EFEA] dark:hover:bg-[#1E2E26]'
                        }`}
                      >
                        W{wk.weekIndex}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Days Squares -> Daily Planner */}
              <div>
                <p className="text-[11px] text-[#7A7770] dark:text-[#8E8A82] mb-1.5">
                  Days (opens daily planner)
                </p>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: daysCount }, (_, dIdx) => {
                    const dayNum = dIdx + 1;
                    const dateStr = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
                    const act = dayActivity.get(dateStr) || 0;
                    const isToday = dateStr === today;
                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => openDaily(dateStr)}
                        title={`Open ${dateStr}${act > 0 ? ` (${act} records)` : ''}`}
                        className={`h-7 rounded border text-[11px] font-mono tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                          isToday
                            ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white font-semibold'
                            : act > 0
                            ? 'bg-[#E9EFEA] dark:bg-[#1E2E26] border-[#B7D6C4] dark:border-[#2E4D3D] text-[#1F4E3A] dark:text-[#8CE0B4] hover:border-[#2D6A4F]'
                            : 'bg-[#FAF9F6] dark:bg-[#141413] border-[#E8E4DC] dark:border-[#2A2925] text-[#5C5A54] dark:text-[#A8A49B] hover:border-[#2D6A4F] hover:text-[#1C1B18] dark:hover:text-white'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
