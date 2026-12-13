import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { InfinityLogo, ThemeToggleButton } from '../components/BrandMark';
import { useApp } from '../contexts/AppContext';

export function AuthPage() {
  const { signInWithGoogle, authError, navigate, resolvedTheme, toggleTheme } = useApp();

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F6F6F7] px-6 py-8 dark:bg-[#0D0E12]">
      <div className="mx-auto flex w-full max-w-[1100px] items-center justify-between">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('landing');
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </a>
        <ThemeToggleButton theme={resolvedTheme} onToggle={toggleTheme} />
      </div>

      <div className="mx-auto w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm dark:border-neutral-800 dark:bg-[#15171E]">
        <div className="flex items-center gap-3">
          <InfinityLogo size={32} />
          <div>
            <h1 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
              Sign in to INFINITY
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Think freely. Create endlessly.
            </p>
          </div>
        </div>

        <p className="mt-6 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
          Connect your Google account to create unlimited Sketchboards and Visual Moodboards, sync changes automatically, and collaborate in real time.
        </p>

        {authError && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="mt-6 border-t border-neutral-200 pt-5 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          Your boards, uploaded references, and version history are stored securely in your private cloud workspace.
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-neutral-500 dark:text-neutral-500">
        <span>INFINITY Studio Workspace</span>
        <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('privacy'); }} className="hover:text-neutral-900 dark:hover:text-white">
          Privacy
        </a>
        <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('terms'); }} className="hover:text-neutral-900 dark:hover:text-white">
          Terms
        </a>
        <a href="/contact" onClick={(e) => { e.preventDefault(); navigate('contact'); }} className="hover:text-neutral-900 dark:hover:text-white">
          Contact
        </a>
      </div>
    </div>
  );
}
