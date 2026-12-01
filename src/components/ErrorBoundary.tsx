import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let displayMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error && parsed?.path) {
          displayMsg = `Access or sync error on ${parsed.path}: ${parsed.error}`;
        }
      } catch {
        // plain text error
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141413] px-6">
          <div className="max-w-md w-full bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-6 space-y-4">
            <h1 className="font-display text-2xl font-medium text-[#1C1B18] dark:text-[#F2EFE9]">
              Something interrupted your planner
            </h1>
            <p className="text-sm text-[#5C5A54] dark:text-[#A8A49B] leading-relaxed break-words">
              {displayMsg}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-md bg-[#2D6A4F] text-white hover:bg-[#23533D] transition-colors"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
