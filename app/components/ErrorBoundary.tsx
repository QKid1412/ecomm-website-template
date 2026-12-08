'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (!this.state.hasError) return this.props.children;

    return (
      this.props.fallback ?? (
        <div className="flex min-h-screen items-center justify-center bg-background px-gutter">
          <div className="mx-auto max-w-prose text-center">
            <p className="eyebrow mb-5 text-destructive">Something went wrong</p>
            <h1 className="text-h2">This page could not be shown</h1>
            <p className="mt-4 text-body-lg text-muted-foreground">
              An unexpected error stopped this page from rendering. Reloading usually puts it right.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, error: undefined })}
                className="inline-flex h-14 items-center border border-foreground bg-foreground px-9 text-nav font-medium uppercase text-background transition-colors duration-base ease-soft hover:bg-transparent hover:text-foreground"
              >
                Try again
              </button>
              {/* A full navigation, not a client transition: the React tree
                  that crashed should be rebuilt from scratch. */}
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/';
                }}
                className="inline-flex h-14 items-center border border-foreground px-9 text-nav font-medium uppercase transition-colors duration-base ease-soft hover:bg-foreground hover:text-background"
              >
                Back home
              </button>
            </div>
          </div>
        </div>
      )
    );
  }
}
