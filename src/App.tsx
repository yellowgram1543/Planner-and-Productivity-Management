/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { QuickAddModal } from './components/QuickAddModal';
import { PlannerProvider, usePlanner } from './context/PlannerContext';
import { AnalyticsView } from './views/AnalyticsView';
import { DailyPlannerView } from './views/DailyPlannerView';
import { DashboardView } from './views/DashboardView';
import { FinanceView } from './views/FinanceView';
import { FocusView } from './views/FocusView';
import { MonthlyPlannerView } from './views/MonthlyPlannerView';
import { SettingsView } from './views/SettingsView';
import { VocabularyView } from './views/VocabularyView';
import { WeeklyPlannerView } from './views/WeeklyPlannerView';
import { YearOverviewView } from './views/YearOverviewView';

const PlannerRouter: React.FC = () => {
  const { authReady, user, route } = usePlanner();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141413] text-[#1C1B18] dark:text-[#F2EFE9] flex items-center justify-center px-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 rounded-full border-2 border-[#E4E0D8] dark:border-[#2E2D29] border-t-[#2D6A4F] dark:border-t-[#52B788] animate-spin" />
          <p className="text-sm font-medium text-[#5C5A54] dark:text-[#A8A49B]">
            Opening your planner…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const renderView = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardView />;
      case 'year':
        return <YearOverviewView />;
      case 'monthly':
        return <MonthlyPlannerView />;
      case 'weekly':
        return <WeeklyPlannerView />;
      case 'daily':
        return <DailyPlannerView />;
      case 'finance':
        return <FinanceView />;
      case 'focus':
        return <FocusView />;
      case 'vocabulary':
        return <VocabularyView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <AppShell>
      {renderView()}
      <QuickAddModal />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PlannerProvider>
        <PlannerRouter />
      </PlannerProvider>
    </ErrorBoundary>
  );
}
