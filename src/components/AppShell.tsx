import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarRange,
  Grid3X3,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  Timer,
  Wallet,
  X,
} from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import type { AppRoute } from '../types/planner';
import { formatShortDate, formatWeekRange, getTodayStr, getWeekBounds, MONTH_NAMES } from '../utils/dates';

interface NavItem {
  route: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'main' | 'planner' | 'modules';
}

const NAV_ITEMS: NavItem[] = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'main' },
  { route: 'year', label: 'Year Explorer', icon: Grid3X3, group: 'planner' },
  { route: 'monthly', label: 'Monthly Planner', icon: Calendar, group: 'planner' },
  { route: 'weekly', label: 'Weekly Planner', icon: CalendarRange, group: 'planner' },
  { route: 'daily', label: 'Daily Planner', icon: CalendarDays, group: 'planner' },
  { route: 'finance', label: 'Finance & Debt', icon: Wallet, group: 'modules' },
  { route: 'focus', label: 'Focus & Study', icon: Timer, group: 'modules' },
  { route: 'vocabulary', label: 'Vocabulary', icon: BookOpen, group: 'modules' },
  { route: 'analytics', label: 'Analytics', icon: BarChart3, group: 'modules' },
  { route: 'settings', label: 'Settings', icon: Settings, group: 'modules' },
];

const MOBILE_BOTTOM: Array<{ route: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { route: 'daily', label: 'Daily', icon: CalendarDays },
  { route: 'weekly', label: 'Weekly', icon: CalendarRange },
  { route: 'monthly', label: 'Monthly', icon: Calendar },
  { route: 'finance', label: 'Finance', icon: Wallet },
];

function formatTimerClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    profile,
    selectedDate,
    selectedWeekStart,
    selectedYear,
    selectedMonth,
    openDaily,
    toggleTheme,
    openQuickAdd,
    pomodoro,
  } = usePlanner();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const weekBounds = getWeekBounds(selectedWeekStart, profile.weekStartsOn);

  const breadcrumbText = (() => {
    switch (route) {
      case 'dashboard':
        return 'Dashboard';
      case 'year':
        return `Planner / ${selectedYear}`;
      case 'monthly':
        return `Planner / ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;
      case 'weekly':
        return `Planner / Week of ${formatWeekRange(weekBounds.weekStart, weekBounds.weekEnd)}`;
      case 'daily':
        return `Planner / ${formatShortDate(selectedDate)}, ${selectedDate.slice(0, 4)}`;
      case 'finance':
        return 'Finance & Debt Ledger';
      case 'focus':
        return 'Focus & Pomodoro';
      case 'vocabulary':
        return 'Vocabulary Journal';
      case 'analytics':
        return 'Progress & Analytics';
      case 'settings':
        return 'Settings & Backup';
    }
  })();

  const renderNavSection = (title: string, items: NavItem[], onNavigate?: () => void) => (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-[11px] font-medium text-[#7A7770] dark:text-[#8E8A82]">
        {title}
      </p>
      {items.map((item) => {
        const Icon = item.icon;
        const active = route === item.route;
        return (
          <button
            key={item.route}
            type="button"
            onClick={() => {
              setRoute(item.route);
              onNavigate?.();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-[#E9EFEA] dark:bg-[#1E2E26] text-[#1F4E3A] dark:text-[#8CE0B4] font-medium'
                : 'text-[#44423D] dark:text-[#C5C1B8] hover:bg-[#F3F1EC] dark:hover:bg-[#242320]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141413] text-[#1C1B18] dark:text-[#F2EFE9] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-[#E4E0D8] dark:border-[#2E2D29] bg-[#F6F4EF] dark:bg-[#191917] sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center justify-between border-b border-[#E4E0D8] dark:border-[#2E2D29]">
          <button
            type="button"
            onClick={() => setRoute('dashboard')}
            className="font-display text-lg font-semibold tracking-tight text-[#1C1B18] dark:text-[#F2EFE9] whitespace-nowrap cursor-pointer"
          >
            Folio
          </button>
          <button
            type="button"
            onClick={() => openDaily(getTodayStr())}
            className="text-xs font-mono text-[#2D6A4F] dark:text-[#52B788] hover:underline cursor-pointer whitespace-nowrap"
          >
            Today
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {renderNavSection('Overview', NAV_ITEMS.filter((i) => i.group === 'main'))}
          {renderNavSection('Horizons', NAV_ITEMS.filter((i) => i.group === 'planner'))}
          {renderNavSection('Life Systems', NAV_ITEMS.filter((i) => i.group === 'modules'))}
        </nav>

        {/* Live Pomodoro Shortcut (only when active/paused) */}
        {pomodoro.phase !== 'idle' && (
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={() => setRoute('focus')}
              className="w-full px-3 py-2.5 rounded-md bg-[#2D6A4F] text-white text-left flex items-center justify-between cursor-pointer hover:bg-[#23533D] transition-colors"
            >
              <div className="min-w-0">
                <p className="text-[11px] opacity-85 truncate">
                  {pomodoro.phase === 'paused'
                    ? 'Timer paused'
                    : pomodoro.phase === 'focus'
                    ? 'Focus session'
                    : 'Break time'}
                </p>
                <p className="text-xs font-medium truncate">
                  {pomodoro.linkedTaskTitle || 'Active Pomodoro'}
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums shrink-0 ml-2">
                {formatTimerClock(pomodoro.remainingSeconds)}
              </span>
            </button>
          </div>
        )}

        <div className="px-4 py-3 border-t border-[#E4E0D8] dark:border-[#2E2D29] flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#A8A49B]">
          <span className="truncate max-w-[140px]">{profile.displayName}</span>
          <span className="font-mono">{profile.currencyCode}</span>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Bar Contract: Breadcrumb Left — Clean Actions Right */}
        <header className="sticky top-0 z-30 h-14 bg-[#FAF9F6]/95 dark:bg-[#141413]/95 backdrop-blur-sm border-b border-[#E4E0D8] dark:border-[#2E2D29] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-[#44423D] dark:text-[#C5C1B8] hover:bg-[#EFECE5] dark:hover:bg-[#242320] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F2EFE9] truncate">
              {breadcrumbText}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleTheme()}
              aria-label="Toggle color theme"
              className="p-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-[#5C5A54] dark:text-[#A8A49B] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9] hover:bg-white dark:hover:bg-[#1C1C1A] transition-colors cursor-pointer"
            >
              {profile.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => openQuickAdd('task')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick Add</span>
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] bg-[#F6F4EF] dark:bg-[#191917] h-full flex flex-col border-r border-[#E4E0D8] dark:border-[#2E2D29]">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#E4E0D8] dark:border-[#2E2D29]">
              <span className="font-display text-lg font-semibold">Folio</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-md text-[#5C5A54] dark:text-[#A8A49B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {renderNavSection('Overview', NAV_ITEMS.filter((i) => i.group === 'main'), () => setMobileMenuOpen(false))}
              {renderNavSection('Horizons', NAV_ITEMS.filter((i) => i.group === 'planner'), () => setMobileMenuOpen(false))}
              {renderNavSection('Life Systems', NAV_ITEMS.filter((i) => i.group === 'modules'), () => setMobileMenuOpen(false))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav (compact, <= 10% viewport height) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#FAF9F6] dark:bg-[#191917] border-t border-[#E4E0D8] dark:border-[#2E2D29] grid grid-cols-5">
        {MOBILE_BOTTOM.map((item) => {
          const Icon = item.icon;
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => setRoute(item.route)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                active
                  ? 'text-[#2D6A4F] dark:text-[#52B788] font-medium'
                  : 'text-[#5C5A54] dark:text-[#A8A49B]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
