import { AppRoute } from '../types/infinity';

interface RouteSeoConfig {
  path: string;
  title: string;
  description: string;
  indexable: boolean;
}

const DEFAULT_DESCRIPTION =
  'Create, sketch, brainstorm and organize visual ideas on one unlimited creative canvas. Collect inspiration and bring your ideas to life with INFINITY.';

export const ROUTE_SEO: Record<AppRoute, RouteSeoConfig> = {
  landing: {
    path: '/',
    title: 'INFINITY – Infinite Canvas & Visual Moodboard',
    description: DEFAULT_DESCRIPTION,
    indexable: true,
  },
  templates: {
    path: '/templates',
    title: 'Free Canvas & Moodboard Templates – INFINITY',
    description:
      'Explore 12 ready-to-use sketchboard and visual moodboard templates for brainstorming, wireframes, study planning, vision boards, and creative research.',
    indexable: true,
  },
  about: {
    path: '/about',
    title: 'About INFINITY – Infinite Canvas & Moodboard',
    description:
      'Learn how INFINITY unifies an unrestricted infinite sketchboard with structured visual moodboards for calm, focused visual thinking and collaboration.',
    indexable: true,
  },
  privacy: {
    path: '/privacy',
    title: 'Privacy Policy – INFINITY Studio Workspace',
    description:
      'Read the INFINITY Privacy Policy to learn how we protect your private boards, uploaded references, account credentials, and real-time collaboration data.',
    indexable: true,
  },
  terms: {
    path: '/terms',
    title: 'Terms of Service – INFINITY Studio Workspace',
    description:
      'Review the Terms of Service governing your use of the INFINITY infinite sketchboard, visual moodboard collections, exports, and shared studio boards.',
    indexable: true,
  },
  contact: {
    path: '/contact',
    title: 'Contact INFINITY – Support, Bugs & Feedback',
    description:
      'Contact the INFINITY team for product support, bug reports, privacy requests, or feedback on the infinite sketchboard and visual moodboard workspace.',
    indexable: true,
  },
  auth: {
    path: '/auth',
    title: 'Sign In — INFINITY',
    description: 'Sign in to access your INFINITY workspaces, sketchboards, and visual moodboards.',
    indexable: false,
  },
  dashboard: {
    path: '/dashboard',
    title: 'Dashboard — INFINITY',
    description: 'Manage your INFINITY sketchboards and visual moodboards.',
    indexable: false,
  },
  workspaces: {
    path: '/workspaces',
    title: 'Workspaces — INFINITY',
    description: 'Organize your INFINITY boards into dedicated project workspaces.',
    indexable: false,
  },
  sketchboard: {
    path: '/sketchboard',
    title: 'Sketchboard — INFINITY',
    description: 'Infinite spatial drawing and diagramming canvas in INFINITY.',
    indexable: false,
  },
  moodboard: {
    path: '/moodboard',
    title: 'Moodboard — INFINITY',
    description: 'Visual moodboard and inspiration collection in INFINITY.',
    indexable: false,
  },
  settings: {
    path: '/settings',
    title: 'Settings — INFINITY',
    description: 'Configure canvas defaults, theme, and privacy preferences in INFINITY.',
    indexable: false,
  },
  profile: {
    path: '/profile',
    title: 'Profile — INFINITY',
    description: 'Manage your INFINITY account profile.',
    indexable: false,
  },
};

export const PATH_TO_PUBLIC_ROUTE: Record<string, AppRoute> = {
  '/': 'landing',
  '/templates': 'templates',
  '/about': 'about',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/contact': 'contact',
  '/auth': 'auth',
  '/dashboard': 'dashboard',
  '/workspaces': 'workspaces',
  '/settings': 'settings',
  '/profile': 'profile',
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function applyRouteSeo(route: AppRoute) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const cfg = ROUTE_SEO[route] || ROUTE_SEO.landing;
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${cfg.path === '/' ? '/' : cfg.path}`;

  document.title = cfg.title;
  upsertMeta('name', 'description', cfg.description);
  upsertMeta('name', 'robots', cfg.indexable ? 'index, follow' : 'noindex, nofollow');
  upsertMeta('property', 'og:title', cfg.title);
  upsertMeta('property', 'og:description', cfg.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', `${origin}/og-image.jpg`);
  upsertMeta('name', 'twitter:title', cfg.title);
  upsertMeta('name', 'twitter:description', cfg.description);
  upsertMeta('name', 'twitter:image', `${origin}/og-image.jpg`);
  upsertCanonical(canonicalUrl);
}
