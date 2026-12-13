import React, { useState } from 'react';
import {
  FolderKanban,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Settings,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { InfinityLogo, ThemeToggleButton } from './BrandMark';
import { useApp } from '../contexts/AppContext';
import { AppRoute } from '../types/infinity';

interface AppShellProps {
  title: string;
  breadcrumb: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ title, breadcrumb, actions, children }: AppShellProps) {
  const { route, navigate, user, profile, signOutUser, resolvedTheme, toggleTheme } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'workspaces', label: 'My Workspaces', icon: FolderKanban },
    { id: 'templates', label: 'Templates Gallery', icon: Sparkles },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="flex min-h-screen bg-[#F6F6F7] text-[#111216] dark:bg-[#0D0E12] dark:text-[#F4F5F7]">
      {/* Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#12141A] md:flex">
        <div>
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2.5 px-2 py-1.5 text-left"
          >
            <InfinityLogo size={24} />
            <span className="font-display text-base font-semibold tracking-tight text-neutral-900 dark:text-white">
              INFINITY
            </span>
          </button>

          <nav className="mt-6 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
          {user && (
            <div className="flex items-center gap-2.5 px-2">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                  {(profile?.displayName || 'C').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-neutral-900 dark:text-white">
                  {profile?.displayName || user.displayName || 'Creator'}
                </div>
                <div className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                  {profile?.email || user.email}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1">
            <ThemeToggleButton theme={resolvedTheme} onToggle={toggleTheme} />
            {user ? (
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-neutral-200 bg-[#F6F6F7]/90 px-6 py-3.5 backdrop-blur-md dark:border-neutral-800 dark:bg-[#0D0E12]/90">
          <div className="min-w-0">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">{breadcrumb}</div>
            <h1 className="truncate font-display text-lg font-semibold text-neutral-900 dark:text-white">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex md:hidden items-center justify-center rounded-lg border border-neutral-200 p-2 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            {actions}
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#12141A] md:hidden">
            <nav className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      active
                        ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400'
                        : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <ThemeToggleButton theme={resolvedTheme} onToggle={toggleTheme} />
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signOutUser();
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('auth');
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Sign in</span>
                </button>
              )}
            </div>
          </div>
        )}

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
