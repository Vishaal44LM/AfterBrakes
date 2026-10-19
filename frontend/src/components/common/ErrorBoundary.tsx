import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/explore';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center justify-center p-6 text-center font-['Manrope']">
          <div className="w-16 h-16 rounded-full bg-red-950/60 border border-red-800 flex items-center justify-center mb-5 text-red-400">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          
          <h2 className="text-xl font-bold tracking-tight mb-2">Something went wrong</h2>
          <p className="text-xs text-gray-400 max-w-xs mb-6">
            We encountered an unexpected display issue. Your saved progress has not been lost.
          </p>

          <div className="flex gap-3">
            <button
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-full bg-[#2B5CE0] hover:bg-[#2248B0] text-xs font-semibold text-white transition-colors"
            >
              Try again
            </button>
            <button
              onClick={this.handleGoHome}
              className="px-5 py-2.5 rounded-full bg-[#2A2A2A] hover:bg-[#333333] border border-gray-700 text-xs font-semibold text-gray-200 transition-colors"
            >
              Back to Explore
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
