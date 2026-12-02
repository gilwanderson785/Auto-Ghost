import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[300px] h-full w-full bg-slate-950 p-6 text-center select-none border border-rose-500/20 rounded-xl">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mb-4 border border-rose-500/30">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-white mb-1">
            {this.props.fallbackTitle || 'Ocorreu um erro visual'}
          </h2>
          <p className="text-xs text-slate-400 max-w-md mb-4 font-mono break-words bg-surface p-2.5 rounded-lg border border-border">
            {this.state.error?.message || 'Erro inesperado durante a renderização.'}
          </p>
          <button
            onClick={this.handleReset}
            className="flex items-center gap-2 bg-primary hover:bg-primary-hover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-lg shadow-primary/20"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recarregar Interface</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
