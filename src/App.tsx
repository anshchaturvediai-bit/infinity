import React, { Suspense } from 'react';
import { AppErrorBoundary } from './components/BrandMark';
import { AppProvider, useApp } from './contexts/AppContext';

const LandingPage = React.lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const AuthPage = React.lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const TemplatesPage = React.lazy(() =>
  import('./pages/TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
);
const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const WorkspacesPage = React.lazy(() =>
  import('./pages/WorkspacesPage').then((m) => ({ default: m.WorkspacesPage })),
);
const SketchboardPage = React.lazy(() =>
  import('./pages/SketchboardPage').then((m) => ({ default: m.SketchboardPage })),
);
const MoodboardPage = React.lazy(() =>
  import('./pages/MoodboardPage').then((m) => ({ default: m.MoodboardPage })),
);
const SettingsPage = React.lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const ProfilePage = React.lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const AboutPage = React.lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.AboutPage })),
);
const PrivacyPage = React.lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = React.lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.TermsPage })),
);
const ContactPage = React.lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.ContactPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F6F7] text-sm text-neutral-500 dark:bg-[#0D0E12] dark:text-neutral-400">
      Loading INFINITY...
    </div>
  );
}

function InfinityRouter() {
  const { route, activeBoardId, user, authReady } = useApp();

  if (!authReady) {
    return <RouteLoadingFallback />;
  }

  let view: React.ReactNode;

  if (route === 'landing') view = <LandingPage />;
  else if (route === 'auth') view = <AuthPage />;
  else if (route === 'templates') view = <TemplatesPage />;
  else if (route === 'about') view = <AboutPage />;
  else if (route === 'privacy') view = <PrivacyPage />;
  else if (route === 'terms') view = <TermsPage />;
  else if (route === 'contact') view = <ContactPage />;
  else if (!user) {
    // Protected routes redirect cleanly to AuthPage if not signed in
    view = <AuthPage />;
  } else if (route === 'sketchboard' && activeBoardId) {
    view = <SketchboardPage boardId={activeBoardId} />;
  } else if (route === 'moodboard' && activeBoardId) {
    view = <MoodboardPage boardId={activeBoardId} />;
  } else if (route === 'workspaces') {
    view = <WorkspacesPage />;
  } else if (route === 'settings') {
    view = <SettingsPage />;
  } else if (route === 'profile') {
    view = <ProfilePage />;
  } else {
    view = <DashboardPage />;
  }

  return <Suspense fallback={<RouteLoadingFallback />}>{view}</Suspense>;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <InfinityRouter />
      </AppProvider>
    </AppErrorBoundary>
  );
}
