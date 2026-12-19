import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Đã xảy ra lỗi hiển thị.' };
  }

  override componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 text-center space-y-4">
            <h2 className="text-xl font-bold font-display">Có lỗi xảy ra trên giao diện</h2>
            <p className="text-sm text-[var(--muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white font-medium hover:opacity-95 transition-opacity"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
