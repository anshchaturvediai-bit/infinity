import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, Shield, Sparkles } from 'lucide-react';
import { InfinityLogo, ThemeToggleButton } from '../components/BrandMark';
import { useApp } from '../contexts/AppContext';
import { AppRoute } from '../types/infinity';

function PublicPageLayout({
  activeRoute,
  children,
}: {
  activeRoute: AppRoute;
  children: React.ReactNode;
}) {
  const { user, navigate, resolvedTheme, toggleTheme } = useApp();

  const primaryAction = () => {
    if (user) navigate('dashboard');
    else navigate('auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F7] text-[#111216] dark:bg-[#0D0E12] dark:text-[#F4F5F7]">
      <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-[#F6F6F7]/90 backdrop-blur-md dark:border-neutral-800/80 dark:bg-[#0D0E12]/90">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('landing');
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <InfinityLogo size={26} />
            <span className="font-display text-lg font-semibold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0">
              INFINITY
            </span>
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600 dark:text-neutral-400">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('landing');
              }}
              className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Home
            </a>
            <a
              href="/templates"
              onClick={(e) => {
                e.preventDefault();
                navigate('templates');
              }}
              className={`hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap ${
                activeRoute === 'templates' ? 'text-indigo-600 dark:text-indigo-400' : ''
              }`}
            >
              Templates
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigate('about');
              }}
              className={`hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap ${
                activeRoute === 'about' ? 'text-indigo-600 dark:text-indigo-400' : ''
              }`}
            >
              About
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('contact');
              }}
              className={`hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap ${
                activeRoute === 'contact' ? 'text-indigo-600 dark:text-indigo-400' : ''
              }`}
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 whitespace-nowrap shrink-0"
            >
              <span>{user ? 'Open Workspace' : 'Start Creating Free'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[920px] flex-1 px-6 py-14 md:py-20">
        {children}
      </main>

      <footer className="border-t border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-6 py-10 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <InfinityLogo size={22} />
            <span className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
              INFINITY
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              Think freely. Create endlessly.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-neutral-500 dark:text-neutral-400">
            <a href="/about" onClick={(e) => { e.preventDefault(); navigate('about'); }} className="hover:text-neutral-900 dark:hover:text-white">
              About
            </a>
            <a href="/templates" onClick={(e) => { e.preventDefault(); navigate('templates'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Templates
            </a>
            <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('privacy'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Privacy Policy
            </a>
            <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('terms'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Terms of Service
            </a>
            <a href="/contact" onClick={(e) => { e.preventDefault(); navigate('contact'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Contact
            </a>
            <ThemeToggleButton theme={resolvedTheme} onToggle={toggleTheme} />
          </div>
        </div>
      </footer>
    </div>
  );
}

export function AboutPage() {
  const { user, navigate } = useApp();

  return (
    <PublicPageLayout activeRoute="about">
      <article className="space-y-10">
        <header>
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            About INFINITY
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white md:text-4xl">
            One calm workspace for spatial sketching and visual inspiration.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-neutral-600 dark:text-neutral-400">
            INFINITY combines an unrestricted infinite sketchboard with structured visual moodboards so designers, students, architects, writers, engineers, and everyday creative thinkers can capture and connect ideas in one place.
          </p>
        </header>

        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="mt-4 font-display text-lg font-semibold text-neutral-900 dark:text-white">
              Connected Visual Thinking
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Instead of scattering screenshots across desktop folders and diagrams across separate tools, INFINITY links Sketchboards and Moodboards directly. Drop visual references onto an active canvas or capture sketch snapshots straight into organized collections.
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
              <Shield className="h-4 w-4" />
            </div>
            <h2 className="mt-4 font-display text-lg font-semibold text-neutral-900 dark:text-white">
              Private by Default
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Every newly created workspace, sketchboard, and moodboard defaults to private access scoped to your authenticated account. Share links and collaborator permissions are always explicit and under your control.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
            Core Capabilities
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 text-sm text-neutral-600 dark:text-neutral-400 sm:grid-cols-2">
            <li>Infinite canvas with 10%–400% zoom and smooth panning</li>
            <li>Freehand pencil, brush, shapes, arrows, frames, and sticky notes</li>
            <li>Freeform, Masonry, and Grid moodboard viewing modes</li>
            <li>Collections, tags, focal cropping, and original ZIP image export</li>
            <li>Real-time WebSocket presence, cursors, and pinned comments</li>
            <li>Cloud autosave, milestone snapshots, and PNG/SVG/PDF/JSON exports</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate(user ? 'dashboard' : 'auth')}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {user ? 'Go to Dashboard' : 'Start Creating Free'}
            </button>
            <a
              href="/templates"
              onClick={(e) => {
                e.preventDefault();
                navigate('templates');
              }}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              Explore Templates
            </a>
          </div>
        </section>
      </article>
    </PublicPageLayout>
  );
}

export function PrivacyPage() {
  return (
    <PublicPageLayout activeRoute="privacy">
      <article className="space-y-8">
        <header>
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            Legal & Privacy
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            Privacy Policy
          </h1>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Last updated: December 2026
          </p>
        </header>

        <section className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 text-sm leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-[#15171E] dark:text-neutral-300 md:p-8">
          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              1. Information We Collect
            </h2>
            <p className="mt-2">
              When you sign in to INFINITY with Google Authentication, we receive your account identifier, display name, email address, and profile photo URL provided by your sign-in provider. We also store the workspaces, boards, drawings, notes, comments, and uploaded images you choose to save.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              2. How Your Data Is Used
            </h2>
            <p className="mt-2">
              Your account details and board contents are used solely to operate INFINITY, persist your creative work across sessions, display your authorship inside shared boards, and synchronize real-time collaboration events when you open a board.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              3. Board Privacy & Access Controls
            </h2>
            <p className="mt-2">
              Every board and workspace you create starts in Private mode. Private boards are accessible only to you unless you explicitly invite collaborators by account or change a board&apos;s sharing mode to link view or link edit.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              4. Storage, Uploads & Optional Analytics
            </h2>
            <p className="mt-2">
              Board documents and user settings are stored in Google Firebase Cloud Firestore protected by per-user security rules. Uploaded image files are stored on the application server for fast retrieval. If optional site analytics is enabled by the site administrator, INFINITY respects browser Do Not Track signals and provides an opt-out toggle in Settings without recording private board IDs.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              5. Your Choices & Deletion
            </h2>
            <p className="mt-2">
              You can export your boards at any time in JSON, PNG, SVG, PDF, or ZIP format, move boards to Trash, or permanently delete boards directly from your Dashboard.
            </p>
          </div>
        </section>
      </article>
    </PublicPageLayout>
  );
}

export function TermsPage() {
  return (
    <PublicPageLayout activeRoute="terms">
      <article className="space-y-8">
        <header>
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            Legal & Usage
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            Terms of Service
          </h1>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Last updated: December 2026
          </p>
        </header>

        <section className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 text-sm leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-[#15171E] dark:text-neutral-300 md:p-8">
          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              1. Acceptance of Terms
            </h2>
            <p className="mt-2">
              By accessing or using INFINITY, you agree to use the application responsibly and in compliance with applicable laws.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              2. Your Content & Ownership
            </h2>
            <p className="mt-2">
              You retain ownership of all sketches, diagrams, notes, moodboards, and images you create or upload to INFINITY. You are responsible for ensuring you have the right to upload and share any external images or references you add to boards.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              3. Acceptable Use
            </h2>
            <p className="mt-2">
              You agree not to misuse the service, attempt unauthorized access to another user&apos;s private boards or accounts, upload malicious payloads or executable scripts disguised as media files, or disrupt real-time collaboration channels.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              4. Service Availability & Backups
            </h2>
            <p className="mt-2">
              While INFINITY includes automatic saving and version snapshots, you are encouraged to export periodic JSON or image backups of critical work. The service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without uninterrupted uptime guarantees.
            </p>
          </div>
        </section>
      </article>
    </PublicPageLayout>
  );
}

export function ContactPage() {
  const { navigate } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General Question');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    setErrorMsg('');
    const payload = {
      name: name.trim(),
      email: email.trim(),
      topic,
      message: message.trim(),
    };
    try {
      let delivered = false;
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const isJson = (res.headers.get('content-type') || '').toLowerCase().includes('application/json');
        if (res.ok && isJson) {
          delivered = true;
        } else if (isJson) {
          const err = await res.json().catch(() => ({ error: 'Unable to submit message' }));
          throw new Error(err.error || 'Unable to submit message');
        }
      } catch (err) {
        if (err instanceof Error && err.message !== 'Failed to fetch') {
          throw err;
        }
      }

      if (!delivered) {
        const formBody = new URLSearchParams({
          'form-name': 'contact',
          'bot-field': '',
          ...payload,
        });
        const nfRes = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formBody.toString(),
        });
        if (!nfRes.ok) {
          throw new Error('Unable to submit message right now.');
        }
      }

      setStatus('sent');
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit message.');
    }
  };

  return (
    <PublicPageLayout activeRoute="contact">
      <div className="space-y-8">
        <header>
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            Support & Feedback
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            Contact INFINITY
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            Have feedback, bug reports, or privacy questions? Send a message below or review our policies and guides.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <form
            name="contact"
            method="POST"
            data-netlify="true"
            onSubmit={handleSubmit}
            className="md:col-span-2 space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]"
          >
            {status === 'sent' ? (
              <div className="flex flex-col items-start gap-3 py-6">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
                  Message recorded
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  Thank you for writing to INFINITY. Your message has been received.
                </p>
                <button
                  type="button"
                  onClick={() => setStatus('idle')}
                  className="mt-2 rounded-lg border border-neutral-300 px-3.5 py-1.5 text-xs font-medium dark:border-neutral-700"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">Your Name</span>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">Email Address</span>
                    <input
                      type="email"
                      required
                      maxLength={180}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                    />
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="font-medium text-neutral-600 dark:text-neutral-400">Topic</span>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm dark:border-neutral-800 dark:bg-[#111216]"
                  >
                    <option value="General Question">General Question</option>
                    <option value="Bug Report">Bug Report</option>
                    <option value="Feature Feedback">Feature Feedback</option>
                    <option value="Privacy or Account Request">Privacy or Account Request</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-neutral-600 dark:text-neutral-400">Message</span>
                  <textarea
                    required
                    rows={5}
                    minLength={10}
                    maxLength={2000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share details about your question or issue..."
                    className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent p-3 text-sm focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                  />
                </label>

                {status === 'error' && (
                  <p className="text-xs text-red-500">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={status === 'sending'}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{status === 'sending' ? 'Sending...' : 'Send Message'}</span>
                </button>
              </>
            )}
          </form>

          <aside className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 text-xs dark:border-neutral-800 dark:bg-[#15171E]">
            <h2 className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
              Quick Resources
            </h2>
            <p className="leading-relaxed text-neutral-600 dark:text-neutral-400">
              Looking for answers about board sharing, exports, or account privacy?
            </p>
            <div className="space-y-2 pt-2">
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('privacy');
                }}
                className="block w-full rounded-lg border border-neutral-200 px-3 py-2 text-left font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                Privacy Policy
              </a>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('terms');
                }}
                className="block w-full rounded-lg border border-neutral-200 px-3 py-2 text-left font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                Terms of Service
              </a>
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('about');
                }}
                className="block w-full rounded-lg border border-neutral-200 px-3 py-2 text-left font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                About INFINITY
              </a>
            </div>
          </aside>
        </div>
      </div>
    </PublicPageLayout>
  );
}
