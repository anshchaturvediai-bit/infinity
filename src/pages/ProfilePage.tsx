import React, { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../contexts/AppContext';

export function ProfilePage() {
  const { user, profile, boards, workspaces, updateProfile, signOutUser } = useApp();
  const [name, setName] = useState(profile?.displayName || user?.displayName || '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const resolved = profile?.displayName || user?.displayName || '';
    if (resolved) setName(resolved);
  }, [profile?.displayName, user?.displayName]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await updateProfile({ displayName: name.trim() });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <AppShell title="Profile" breadcrumb="INFINITY / Profile">
      <div className="mx-auto max-w-[700px] space-y-6">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          <div className="flex items-center gap-4">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-600 text-xl font-semibold text-white">
                {(profile?.displayName || 'C').charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
                {profile?.displayName || user?.displayName || 'Creator'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {profile?.email || user?.email}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Save Profile
              </button>
              {saved && <span className="text-xs text-emerald-500">Profile updated</span>}
            </div>
          </form>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="text-xs text-neutral-500">Workspaces</div>
            <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
              {workspaces.length}
            </div>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="text-xs text-neutral-500">Sketchboards</div>
            <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
              {boards.filter((b) => !b.isDeleted && b.type === 'sketchboard').length}
            </div>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="text-xs text-neutral-500">Moodboards</div>
            <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
              {boards.filter((b) => !b.isDeleted && b.type === 'moodboard').length}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          <button
            type="button"
            onClick={signOutUser}
            className="rounded-lg border border-red-500/30 px-4 py-2 text-xs font-medium text-red-500 hover:bg-red-500/10"
          >
            Sign Out of Account
          </button>
        </div>
      </div>
    </AppShell>
  );
}
