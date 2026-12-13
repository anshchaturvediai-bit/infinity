import { AppRoute } from '../types/infinity';

const GA_OPTOUT_KEY = 'infinity_analytics_optout';

const RAW_GA_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
const GA_MEASUREMENT_ID = /^G-[A-Z0-9]{6,16}$/i.test(RAW_GA_ID) ? RAW_GA_ID : '';

const RAW_GSC_TOKEN = (import.meta.env.VITE_GSC_VERIFICATION || '').trim();
const GSC_VERIFICATION = /^[a-zA-Z0-9_-]{10,128}$/.test(RAW_GSC_TOKEN) ? RAW_GSC_TOKEN : '';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let gtagInitialized = false;

export function isAnalyticsConfigured(): boolean {
  return Boolean(GA_MEASUREMENT_ID);
}

export function isAnalyticsOptedOut(): boolean {
  if (typeof window === 'undefined') return true;
  if (navigator.doNotTrack === '1' || (window as { doNotTrack?: string }).doNotTrack === '1') {
    return true;
  }
  try {
    return window.localStorage.getItem(GA_OPTOUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAnalyticsOptOut(optOut: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (optOut) {
      window.localStorage.setItem(GA_OPTOUT_KEY, '1');
    } else {
      window.localStorage.removeItem(GA_OPTOUT_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

export function initGscVerification(): void {
  if (typeof document === 'undefined' || !GSC_VERIFICATION) return;
  const existing = document.head.querySelector('meta[name="google-site-verification"]');
  if (existing) return;
  const meta = document.createElement('meta');
  meta.name = 'google-site-verification';
  meta.content = GSC_VERIFICATION;
  document.head.appendChild(meta);
}

function ensureGtagLoaded(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (!GA_MEASUREMENT_ID || isAnalyticsOptedOut() || gtagInitialized) return;
  gtagInitialized = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', GA_MEASUREMENT_ID, {
    anonymize_ip: true,
    send_page_view: false,
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(script);
}

export function trackPageView(route: AppRoute): void {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID || isAnalyticsOptedOut()) return;
  ensureGtagLoaded();
  if (typeof window.gtag !== 'function') return;

  // Never include private board IDs or user query params in analytics paths
  const cleanPath =
    route === 'sketchboard'
      ? '/app/sketchboard'
      : route === 'moodboard'
      ? '/app/moodboard'
      : route === 'landing'
      ? '/'
      : `/${route}`;

  window.gtag('event', 'page_view', {
    page_path: cleanPath,
    page_title: document.title,
  });
}
