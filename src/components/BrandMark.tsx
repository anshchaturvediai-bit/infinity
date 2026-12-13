import React from 'react';
import { Moon, Sun } from 'lucide-react';

export function InfinityLogo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="7" className="fill-neutral-900 dark:fill-white" />
      <path
        d="M9.6 17.4C7.72223 17.4 6.2 15.8778 6.2 14C6.2 12.1222 7.72223 10.6 9.6 10.6C11.9 10.6 13.4 12.8 14 14C14.6 15.2 16.1 17.4 18.4 17.4C20.2778 17.4 21.8 15.8778 21.8 14C21.8 12.1222 20.2778 10.6 18.4 10.6C16.1 10.6 14.6 12.8 14 14C13.4 15.2 11.9 17.4 9.6 17.4Z"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-white dark:stroke-neutral-950"
      />
    </svg>
  );
}

export function ThemeToggleButton({
  theme,
  onToggle,
}: {
  theme: 'light' | 'dark';
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 shrink-0"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F6F7] p-6 text-center dark:bg-[#0D0E12]">
          <div className="max-w-md rounded-2xl border border-neutral-200 bg-white p-8 dark:border-neutral-800 dark:bg-[#16181F]">
            <h2 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
              Something interrupted the workspace
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
