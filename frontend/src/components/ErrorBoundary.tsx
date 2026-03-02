import React, { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, copied: false };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack);
    this.setState({ errorInfo: info });
    import('../sentry.js').then(({ Sentry }) => {
      Sentry.captureException(error, { contexts: { react: { componentStack: info.componentStack } } });
    }).catch(() => {});
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, copied: false });
  };

  handleReload = () => {
    window.location.reload();
  };

  handleCopy = () => {
    const { error, errorInfo } = this.state;
    const text = [
      `Error: ${error?.message ?? 'Unknown'}`,
      error?.stack ? `\nStack:\n${error.stack}` : '',
      errorInfo?.componentStack ? `\nComponent Stack:${errorInfo.componentStack}` : '',
    ].join('');

    navigator.clipboard.writeText(text).then(() => {
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2000);
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="glass-card border-monad-danger max-w-xl mx-auto mt-16 text-center p-8" data-testid="error-boundary">
          <div className="w-14 h-14 mx-auto mb-4 flex items-center justify-center rounded-full bg-monad-danger/10 text-monad-danger text-2xl font-bold" aria-hidden="true">!</div>
          <h2 className="text-lg font-semibold text-monad-danger mb-2">Something went wrong</h2>
          <p className="text-monad-muted text-sm mb-6">
            An unexpected error occurred. You can try again or reload the page.
          </p>
          <div className="flex justify-center gap-3 mb-4">
            <button
              className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
              onClick={this.handleRetry}
              data-testid="error-retry"
            >
              Try Again
            </button>
            <button
              className="px-5 py-2 rounded-lg font-medium text-sm bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors"
              onClick={this.handleReload}
              data-testid="error-reload"
            >
              Reload Page
            </button>
          </div>
          {this.state.error && (
            <div className="mt-4 bg-monad-bg rounded-lg text-left overflow-hidden" data-testid="error-details">
              <div className="flex justify-between items-center px-3 py-2 text-xs text-monad-muted border-b border-monad-border">
                <span>Error Details</span>
                <button
                  className="px-2 py-1 rounded text-xs bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors"
                  onClick={this.handleCopy}
                  data-testid="error-copy"
                >
                  {this.state.copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="px-3 py-2 font-mono text-xs text-monad-muted whitespace-pre-wrap break-words max-h-[120px] overflow-y-auto">{this.state.error.message}</pre>
            </div>
          )}
          <a
            className="inline-block mt-4 text-xs text-monad-muted underline hover:text-monad-purple transition-colors"
            href="https://github.com/anthropics/claude-code/issues"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="error-report"
          >
            Report this issue
          </a>
        </div>
      );
    }

    return this.props.children;
  }
}
