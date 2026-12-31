import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Grobaax UI error boundary caught:', error);
  }

  private handleReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
    } catch {
      // Proceed straight to hard reload
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F8FF] px-4 py-12 text-[#172B4D]">
          <div className="max-w-md w-full rounded-2xl border border-[#DCE6F5] bg-white p-6 text-center space-y-4 shadow-sm">
            <h1 className="text-xl font-extrabold text-[#172B4D]">Something went wrong</h1>
            <p className="text-sm text-[#5A6B85]">
              The page ran into an unexpected error while loading. Tap below to refresh with the latest version.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] cursor-pointer"
            >
              Reload Grobaax
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
