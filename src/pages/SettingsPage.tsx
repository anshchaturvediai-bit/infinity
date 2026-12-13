import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../contexts/AppContext';
import {
  isAnalyticsConfigured,
  isAnalyticsOptedOut,
  setAnalyticsOptOut,
} from '../lib/analytics';

const SHORTCUTS = [
  ['Select tool', 'V'],
  ['Hand / Pan tool', 'H or Space + Drag'],
  ['Pencil', 'P'],
  ['Brush', 'B'],
  ['Eraser', 'E'],
  ['Text box', 'T'],
  ['Sticky note', 'S'],
  ['Rectangle / Circle / Frame', 'R / O / F'],
  ['Line / Arrow / Connector', 'L / A / C'],
  ['Comment pin', 'M'],
  ['Undo / Redo', 'Ctrl+Z / Ctrl+Shift+Z'],
  ['Copy / Paste / Duplicate', 'Ctrl+C / Ctrl+V / Ctrl+D'],
  ['Group / Ungroup', 'Ctrl+G'],
  ['Center / Fit to Screen', '0 / 1'],
];

export function SettingsPage() {
  const { profile, boards, updateProfile } = useApp();
  const [savedMsg, setSavedMsg] = useState('');
  const [analyticsOptOut, setAnalyticsOptOutState] = useState(() => isAnalyticsOptedOut());
  const analyticsEnabledEnv = isAnalyticsConfigured();

  const handleSave = async (patch: Parameters<typeof updateProfile>[0]) => {
    await updateProfile(patch);
    setSavedMsg('Preferences saved');
    setTimeout(() => setSavedMsg(''), 2000);
  };

  return (
    <AppShell
      title="Settings"
      breadcrumb="INFINITY / Settings"
      actions={
        savedMsg ? <span className="text-xs font-medium text-emerald-500">{savedMsg}</span> : undefined
      }
    >
      <div className="mx-auto max-w-[900px] space-y-6">
        {/* Theme & Appearance */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          <h2 className="font-display text-base font-semibold">Appearance & Theme</h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Choose your preferred interface theme across dashboards and workspaces.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3 max-w-md">
            {(['light', 'dark', 'system'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleSave({ theme: t })}
                className={`rounded-xl border py-2.5 text-xs font-medium capitalize ${
                  profile?.theme === t
                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </section>

        {/* Default Canvas Settings */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          <h2 className="font-display text-base font-semibold">Default Canvas Settings</h2>
          <div className="mt-4 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Show dot grid on new boards</div>
                <div className="text-neutral-500">Helps align sketches, wireframes, and frames.</div>
              </div>
              <button
                type="button"
                onClick={() => handleSave({ gridDefault: !(profile?.gridDefault ?? true) })}
                className={`rounded-lg px-3.5 py-1.5 font-medium ${
                  profile?.gridDefault ?? true
                    ? 'bg-indigo-600 text-white'
                    : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                }`}
              >
                {profile?.gridDefault ?? true ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <div>
                <div className="font-medium">Default grid size</div>
                <div className="text-neutral-500">Spacing in world pixels.</div>
              </div>
              <select
                value={profile?.gridSizeDefault ?? 32}
                onChange={(e) => handleSave({ gridSizeDefault: Number(e.target.value) })}
                className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 dark:border-neutral-800 dark:bg-[#111216]"
              >
                <option value={16}>16px</option>
                <option value={24}>24px</option>
                <option value={32}>32px</option>
                <option value={48}>48px</option>
              </select>
            </div>

            <div className="flex items-center justify-between border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <div>
                <div className="font-medium">Default canvas surface</div>
                <div className="text-neutral-500">Applied when creating new Sketchboards.</div>
              </div>
              <div className="flex gap-2">
                {(['dark', 'light'] as const).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => handleSave({ canvasThemeDefault: ct })}
                    className={`rounded-lg border px-3 py-1.5 capitalize ${
                      (profile?.canvasThemeDefault ?? 'dark') === ct
                        ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    {ct}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Notifications & Storage */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
            <h2 className="font-display text-base font-semibold">Notifications & Privacy</h2>
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span>Collaboration comment alerts</span>
                <button
                  type="button"
                  onClick={() =>
                    handleSave({ notificationsEnabled: !(profile?.notificationsEnabled ?? true) })
                  }
                  className={`rounded-lg px-3 py-1.5 font-medium ${
                    profile?.notificationsEnabled ?? true
                      ? 'bg-indigo-600 text-white'
                      : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                  }`}
                >
                  {profile?.notificationsEnabled ?? true ? 'On' : 'Off'}
                </button>
              </div>
              {analyticsEnabledEnv && (
                <div className="flex items-center justify-between border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <span>Usage analytics telemetry</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextOptOut = !analyticsOptOut;
                      setAnalyticsOptOut(nextOptOut);
                      setAnalyticsOptOutState(nextOptOut);
                      setSavedMsg('Privacy preference updated');
                      setTimeout(() => setSavedMsg(''), 2000);
                    }}
                    className={`rounded-lg px-3 py-1.5 font-medium ${
                      !analyticsOptOut
                        ? 'bg-indigo-600 text-white'
                        : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {analyticsOptOut ? 'Opted Out' : 'Enabled'}
                  </button>
                </div>
              )}
            </div>
            <p className="mt-3 text-[11px] text-neutral-500">
              All newly created boards default to Private until you enable link sharing.
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
            <h2 className="font-display text-base font-semibold">Workspace Storage</h2>
            <div className="mt-4 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-neutral-500">Active boards</span>
                <span className="font-mono">{boards.filter((b) => !b.isDeleted).length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Trashed boards</span>
                <span className="font-mono">{boards.filter((b) => b.isDeleted).length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Storage tier</span>
                <span className="font-medium text-indigo-500">Starter Cloud (500 MB)</span>
              </div>
            </div>
          </div>
        </section>

        {/* Keyboard Shortcuts Reference */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          <h2 className="font-display text-base font-semibold">Keyboard Shortcuts</h2>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            {SHORTCUTS.map(([action, key]) => (
              <div
                key={action}
                className="flex items-center justify-between rounded-lg border border-neutral-100 px-3 py-2 dark:border-neutral-800"
              >
                <span className="text-neutral-600 dark:text-neutral-300">{action}</span>
                <kbd className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-[11px] text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200">
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
