import React from 'react';
import { ArrowRight, BookOpen, Calendar, CheckSquare, Clock, Wallet } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, authError } = usePlanner();

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141413] text-[#1C1B18] dark:text-[#F2EFE9] paper-grid flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <span className="font-display text-xl font-semibold tracking-tight whitespace-nowrap">
          Folio
        </span>
        <span className="text-xs font-mono text-[#5C5A54] dark:text-[#A8A49B]">
          Personal Life Management System
        </span>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-7">
          <div className="space-y-4">
            <p className="text-sm font-medium text-[#2D6A4F] dark:text-[#52B788]">
              Monthly · Weekly · Daily
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-medium leading-[1.12] tracking-tight text-balance">
              One connected journal for your time, energy, habits, and money.
            </h1>
            <p className="text-base text-[#5C5A54] dark:text-[#A8A49B] max-w-xl leading-relaxed">
              Enter each task, study session, habit, or transaction once. Folio calculates your
              weekly productivity, actual spending versus debt repayments, and monthly life balance
              automatically.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-3 px-6 py-3.5 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] active:scale-[0.99] text-white text-sm font-medium transition-all cursor-pointer"
            >
              <span>Continue with Google</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {authError && (
              <p className="text-sm text-[#B91C1C] dark:text-[#F87171] max-w-md">{authError}</p>
            )}

            <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
              Your tasks, reflections, and financial ledger are stored privately under your own
              account.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-6 sm:p-8 space-y-6">
            <div className="flex items-baseline justify-between border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-4">
              <div>
                <h2 className="font-display text-xl font-medium">Connected Planning Flow</h2>
                <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-1">
                  Year Explorer → Monthly Calendar → Weekly Chart → Daily Matrix
                </p>
              </div>
              <span className="font-mono text-xs text-[#2D6A4F] dark:text-[#52B788]">4 horizons</span>
            </div>

            <div className="divide-y divide-[#E4E0D8] dark:divide-[#2E2D29]">
              <div className="py-3.5 flex items-start gap-3.5">
                <CheckSquare className="w-4 h-4 text-[#2D6A4F] dark:text-[#52B788] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Daily Time & Energy Matrix</p>
                  <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-0.5">
                    Classify tasks across LT/HT and LE/HE quadrants, log study hours, self-care
                    routines, commitments, thoughts, and deliberate carryovers.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <Wallet className="w-4 h-4 text-[#C86D51] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Exact Expense, Lending & Debt Ledger</p>
                  <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-0.5">
                    Separates actual expenses from lending, borrowing, and before-debt repayments so
                    repaying a loan is never double-counted as spending.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <Clock className="w-4 h-4 text-[#6D597A] dark:text-[#C5B3D6] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Pomodoro Engine & 5-Word Vocabulary</p>
                  <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-0.5">
                    Wall-clock focus presets (25–50m), break cycles linked to tasks, plus daily
                    5-word vocabulary with meanings, synonyms, and antonyms.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <Calendar className="w-4 h-4 text-[#2D6A4F] dark:text-[#52B788] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Weekly Habits, Mood & Monthly Life Wheel</p>
                  <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] mt-0.5">
                    7-day habit grid with minimum and maximum rules, mood trends, weekly & monthly
                    reflections, and 8-sector life satisfaction ratings.
                  </p>
                </div>
              </div>

              <div className="pt-3.5 flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  Automatic daily → weekly → monthly aggregation
                </span>
                <span className="font-mono">INR / Custom</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
