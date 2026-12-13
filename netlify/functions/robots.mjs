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

export async function handler(event) {
  const origin = resolveOrigin(event);
  const lines = [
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
  ];

  if (origin) {
    lines.push(`Sitemap: ${origin}/sitemap.xml`);
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
    body: `${lines.join('\n')}\n`,
  };
}
