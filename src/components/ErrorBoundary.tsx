import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[WallaceCreek] Caught UI/Engine error:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-[100dvh] bg-[#122238] text-white flex flex-col items-center justify-center p-6 text-center select-auto">
          <div className="max-w-md rounded-2xl border border-sky-400/30 bg-slate-900/90 p-6 shadow-2xl space-y-4">
            <h1 className="text-xl font-black tracking-wide text-amber-300">
              Wallace Creek Recovery Mode
            </h1>
            <p className="text-sm text-sky-100/85 leading-relaxed">
              The game caught a graphics or runtime error before it could freeze the tab.
            </p>
            <div className="text-xs font-mono text-rose-200 bg-rose-950/50 border border-rose-500/30 rounded-lg p-3 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm tracking-wide cursor-pointer transition"
            >
              Reload 3D Engine
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
