import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

interface StaticRouteMeta {
  route: string;
  title: string;
  description: string;
  heading: string;
  summary: string;
  highlights: string[];
}

const PUBLIC_STATIC_ROUTES: StaticRouteMeta[] = [
  {
    route: 'templates',
    title: 'Free Canvas & Moodboard Templates – INFINITY',
    description:
      'Explore 12 ready-to-use sketchboard and visual moodboard templates for brainstorming, wireframes, study planning, vision boards, and creative research.',
    heading: 'Canvas & Visual Moodboard Templates',
    summary:
      'Start faster with 12 customizable sketchboard and moodboard templates across brainstorming, product wireframes, architecture references, editorial styling, study planning, and design research.',
    highlights: [
      'Product Architecture & User Flow Wireframes',
      'Architectural Material & Light Moodboards',
      'Mind Maps, Storyboards & Study Research Boards',
    ],
  },
  {
    route: 'about',
    title: 'About INFINITY – Infinite Canvas & Moodboard',
    description:
      'Learn how INFINITY unifies an unrestricted infinite sketchboard with structured visual moodboards for calm, focused visual thinking and collaboration.',
    heading: 'One calm workspace for spatial sketching and visual inspiration.',
    summary:
      'INFINITY brings an unrestricted infinite sketchboard together with structured visual moodboards so designers, students, architects, writers, engineers, and creative thinkers can organize ideas in one place.',
    highlights: [
      'Connected Sketchboards and Moodboards with cross-board reference linking',
      'Private-by-default workspaces with explicit link view or edit controls',
      'Autosave, milestone snapshots, and PNG, SVG, PDF, JSON, and ZIP exports',
    ],
  },
  {
    route: 'privacy',
    title: 'Privacy Policy – INFINITY Studio Workspace',
    description:
      'Read the INFINITY Privacy Policy to learn how we protect your private boards, uploaded references, account credentials, and real-time collaboration data.',
    heading: 'Privacy Policy',
    summary:
      'Every board and workspace in INFINITY starts in Private mode scoped to your authenticated account, with transparent data storage, optional analytics controls, and full export or deletion options.',
    highlights: [
      'Google Authentication account identifiers and preferences',
      'Private-by-default Cloud Firestore board access rules',
      'Full export in JSON, PNG, SVG, PDF, or ZIP and permanent board deletion',
    ],
  },
  {
    route: 'terms',
    title: 'Terms of Service – INFINITY Studio Workspace',
    description:
      'Review the Terms of Service governing your use of the INFINITY infinite sketchboard, visual moodboard collections, exports, and shared studio boards.',
    heading: 'Terms of Service',
    summary:
      'You retain full ownership of all sketches, diagrams, notes, moodboards, and images created or uploaded in INFINITY.',
    highlights: [
      'Full creator ownership of boards, drawings, and uploaded references',
      'Responsible acceptable use and collaborator access rules',
      'Cloud autosave, milestone snapshots, and user-initiated exports',
    ],
  },
  {
    route: 'contact',
    title: 'Contact INFINITY – Support, Bugs & Feedback',
    description:
      'Contact the INFINITY team for product support, bug reports, privacy requests, or feedback on the infinite sketchboard and visual moodboard workspace.',
    heading: 'Contact INFINITY',
    summary:
      'Have feedback, bug reports, feature suggestions, or privacy questions? Send a message directly to the INFINITY team.',
    highlights: [
      'General questions & workflow support',
      'Bug reports & export diagnostics',
      'Privacy or account requests',
    ],
  },
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveBuildSiteOrigin(): string {
  const candidates = [process.env.VITE_SITE_URL, process.env.URL, process.env.APP_URL];
  for (const raw of candidates) {
    const val = (raw || '').trim().replace(/\/+$/, '');
    if (val && val !== 'MY_APP_URL' && /^https?:\/\//i.test(val)) {
      return val;
    }
  }
  return '';
}

function buildRouteDocument(baseHtml: string, meta: StaticRouteMeta, siteOrigin: string): string {
  const escapedTitle = escapeHtml(meta.title);
  const escapedDesc = escapeHtml(meta.description);
  const routePath = `/${meta.route}`;
  const canonicalUrl = siteOrigin ? `${siteOrigin}${routePath}` : '';
  const ogImageUrl = siteOrigin ? `${siteOrigin}/og-image.jpg` : '/og-image.jpg';

  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapedTitle}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/,
      `<meta name="description" content="${escapedDesc}" />`,
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/,
      `<meta property="og:title" content="${escapedTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/,
      `<meta property="og:description" content="${escapedDesc}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/,
      `<meta name="twitter:title" content="${escapedTitle}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/,
      `<meta name="twitter:description" content="${escapedDesc}" />`,
    );

  if (canonicalUrl) {
    html = html
      .replace(/<link\s+rel="canonical"[\s\S]*?\/>/g, '')
      .replace(/<meta\s+property="og:url"[\s\S]*?\/>/g, '')
      .replace(/content="[^"]*\/og-image\.jpg"/g, `content="${escapeHtml(ogImageUrl)}"`)
      .replace(
        /<\/head>/,
        `    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />\n  </head>`,
      );
  }

  const breadcrumbJsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'INFINITY',
        ...(siteOrigin ? { item: `${siteOrigin}/` } : {}),
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: meta.heading,
        ...(canonicalUrl ? { item: canonicalUrl } : {}),
      },
    ],
  });

  html = html.replace(
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">${breadcrumbJsonLd}</script>`,
  );

  const listItems = meta.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('');
  const semanticRoot = `<div id="root">
      <header style="max-width:1200px;margin:0 auto;padding:16px 24px;display:flex;justify-content:space-between;align-items:center">
        <a href="/"><strong>INFINITY</strong></a>
        <nav aria-label="Primary">
          <a href="/templates">Templates</a>
          <a href="/about">About</a>
          <a href="/contact">Contact</a>
        </nav>
      </header>
      <main style="max-width:920px;margin:0 auto;padding:48px 24px">
        <h1>${escapeHtml(meta.heading)}</h1>
        <p>${escapeHtml(meta.summary)}</p>
        <ul>${listItems}</ul>
      </main>
      <footer style="max-width:1200px;margin:0 auto;padding:24px;font-size:12px">
        <a href="/">Home</a> · <a href="/templates">Templates</a> · <a href="/about">About</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/contact">Contact</a>
      </footer>
    </div>`;

  return html.replace(/<div id="root">[\s\S]*?<\/div>(?=\s*(?:<form|<script|<\/body>))/, semanticRoot);
}

export default defineConfig(() => {
  const rootDir = import.meta.dirname;
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets and emits pre-rendered public route HTML shells + optional sitemap/robots
      {
        name: 'infinity-static-seo-and-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          const indexHtmlPath = path.resolve(distDir, 'index.html');
          if (!fs.existsSync(indexHtmlPath)) return;

          const siteOrigin = resolveBuildSiteOrigin();
          let rootHtml = fs.readFileSync(indexHtmlPath, 'utf8');

          if (siteOrigin) {
            const absOgImage = `${siteOrigin}/og-image.jpg`;
            rootHtml = rootHtml
              .replace(/<link\s+rel="canonical"[\s\S]*?\/>/g, '')
              .replace(/<meta\s+property="og:url"[\s\S]*?\/>/g, '')
              .replace(/content="\/og-image\.jpg"/g, `content="${escapeHtml(absOgImage)}"`)
              .replace(
                /"@type":\s*"WebSite",/g,
                `"@type": "WebSite",\n            "url": ${JSON.stringify(`${siteOrigin}/`)},`,
              )
              .replace(
                /"@type":\s*"SoftwareApplication",/g,
                `"@type": "SoftwareApplication",\n            "url": ${JSON.stringify(`${siteOrigin}/`)},`,
              )
              .replace(
                /<\/head>/,
                `    <link rel="canonical" href="${escapeHtml(`${siteOrigin}/`)}" />\n    <meta property="og:url" content="${escapeHtml(`${siteOrigin}/`)}" />\n  </head>`,
              );
            fs.writeFileSync(indexHtmlPath, rootHtml, 'utf8');

            const today = new Date().toISOString().split('T')[0];
            const publicPaths = ['/', '/templates', '/about', '/privacy', '/terms', '/contact'];
            const urlEntries = publicPaths
              .map(
                (p) => `  <url>
    <loc>${siteOrigin}${p}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p === '/' || p === '/templates' ? 'weekly' : 'monthly'}</changefreq>
    <priority>${p === '/' ? '1.0' : p === '/templates' ? '0.8' : '0.6'}</priority>
  </url>`,
              )
              .join('\n');
            fs.writeFileSync(
              path.resolve(distDir, 'sitemap.xml'),
              `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>\n`,
              'utf8',
            );
            fs.writeFileSync(
              path.resolve(distDir, 'robots.txt'),
              [
                'User-agent: *',
                'Allow: /',
                'Allow: /templates',
                'Allow: /about',
                'Allow: /privacy',
                'Allow: /terms',
                'Allow: /contact',
                'Disallow: /api/',
                'Disallow: /ws/',
                'Disallow: /dashboard',
                'Disallow: /workspaces',
                'Disallow: /settings',
                'Disallow: /profile',
                'Disallow: /auth',
                `Sitemap: ${siteOrigin}/sitemap.xml`,
                '',
              ].join('\n'),
              'utf8',
            );
          }

          for (const meta of PUBLIC_STATIC_ROUTES) {
            const outDir = path.resolve(distDir, meta.route);
            fs.mkdirSync(outDir, { recursive: true });
            const routeHtml = buildRouteDocument(rootHtml, meta, siteOrigin);
            fs.writeFileSync(path.resolve(outDir, 'index.html'), routeHtml, 'utf8');
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 650,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/@firebase/firestore')) {
              return 'vendor-firestore';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/konva')) {
              return 'vendor-konva';
            }
            if (id.includes('node_modules/jspdf') || id.includes('node_modules/html2canvas')) {
              return 'vendor-pdf';
            }
            if (id.includes('node_modules/jszip')) {
              return 'vendor-zip';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
