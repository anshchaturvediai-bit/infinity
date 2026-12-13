function resolveOrigin(event) {
  const host = event.headers?.['x-forwarded-host'] || event.headers?.host || '';
  const proto = event.headers?.['x-forwarded-proto'] || 'https';
  if (host) {
    return `${proto}://${host}`.replace(/\/+$/, '');
  }
  const envOrigin = (process.env.URL || process.env.SITE_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envOrigin && envOrigin !== 'MY_APP_URL' && /^https?:\/\//i.test(envOrigin)) {
    return envOrigin;
  }
  return '';
}

const PUBLIC_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/templates', changefreq: 'weekly', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.6' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.5' },
  { path: '/terms', changefreq: 'monthly', priority: '0.5' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
];

export async function handler(event) {
  const origin = resolveOrigin(event);
  if (!origin) {
    return {
      statusCode: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: 'Site origin unavailable',
    };
  }

  const today = new Date().toISOString().split('T')[0];
  const entries = PUBLIC_ROUTES.map(
    (r) => `  <url>
    <loc>${origin}${r.path}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`,
  ).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
    body: xml,
  };
}
