export function isSafeImageUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;

  // Allow relative local upload/asset paths (single leading slash, no protocol-relative //)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return (
      trimmed.startsWith('/api/uploads/') ||
      trimmed.startsWith('/src/assets/') ||
      trimmed === '/og-image.jpg' ||
      trimmed === '/favicon.svg'
    );
  }

  // Allow safe raster image data URLs only (explicitly exclude SVG/HTML data URIs)
  if (trimmed.startsWith('data:')) {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  return isSafeImageUrl(trimmed) ? trimmed : '';
}
