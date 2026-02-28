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
        <div className="error-boundary" data-testid="error-boundary">
          <div className="error-boundary-icon" aria-hidden="true">!</div>
          <h2>Something went wrong</h2>
          <p className="error-boundary-message">
            An unexpected error occurred. You can try again or reload the page.
          </p>
          <div className="error-boundary-actions">
            <button className="btn btn-primary" onClick={this.handleRetry} data-testid="error-retry">
              Try Again
            </button>
            <button className="btn btn-secondary" onClick={this.handleReload} data-testid="error-reload">
              Reload Page
            </button>
          </div>
          {this.state.error && (
            <div className="error-boundary-details" data-testid="error-details">
              <div className="error-boundary-details-header">
                <span>Error Details</span>
                <button
                  className="btn btn-sm btn-secondary"
                  onClick={this.handleCopy}
                  data-testid="error-copy"
                >
                  {this.state.copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="error-boundary-stack">{this.state.error.message}</pre>
            </div>
          )}
          <a
            className="error-boundary-report"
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
