import { Board, CanvasElement, MoodItem } from '../../types/infinity';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportDataUrlAsPng(dataUrl: string, filename: string) {
  const byteString = atob(dataUrl.split(',')[1]);
  const mime = dataUrl.split(',')[0].split(':')[1].split(';')[0];
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  triggerDownload(new Blob([ab], { type: mime }), `${filename}.png`);
}

export async function exportDataUrlAsPdf(
  dataUrl: string,
  filename: string,
  width = 1200,
  height = 800,
) {
  const { jsPDF } = await import('jspdf');
  const orientation = width >= height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [width, height],
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
  pdf.save(`${filename}.pdf`);
}

export function exportSketchboardToSvg(
  elements: CanvasElement[],
  bgColor: string,
  filename: string,
) {
  const esc = (s: string | number | undefined) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const safeHref = (url: string) => {
    const trimmed = (url || '').trim();
    if (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/api/uploads/') ||
      trimmed.startsWith('/src/assets/') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)
    ) {
      return esc(trimmed);
    }
    return '';
  };

  if (elements.length === 0) {
    const emptySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="${esc(bgColor)}"/></svg>`;
    triggerDownload(new Blob([emptySvg], { type: 'image/svg+xml' }), `${filename}.svg`);
    return;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  elements.forEach((el) => {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + Math.max(el.width, 40));
    maxY = Math.max(maxY, el.y + Math.max(el.height, 40));
  });

  const pad = 48;
  const vbX = Math.floor(minX - pad);
  const vbY = Math.floor(minY - pad);
  const vbW = Math.max(400, Math.ceil(maxX - minX + pad * 2));
  const vbH = Math.max(300, Math.ceil(maxY - minY + pad * 2));

  const body = elements
    .filter((el) => el.visible)
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((el) => {
      const p = el.payload || {};
      const opacity = Number(el.opacity ?? 1);
      const x = Number(el.x || 0);
      const y = Number(el.y || 0);
      const w = Number(el.width || 0);
      const h = Number(el.height || 0);
      const rot = Number(el.rotation || 0);
      const transform = `translate(${x}, ${y}) rotate(${rot})`;
      if (el.kind === 'rect' || el.kind === 'frame') {
        return `<g transform="${transform}" opacity="${opacity}"><rect width="${w}" height="${h}" rx="${Number(p.cornerRadius ?? 8)}" fill="${esc(p.fill || 'none')}" stroke="${esc(p.stroke || '#6366F1')}" stroke-width="${Number(p.strokeWidth ?? 2)}"/></g>`;
      }
      if (el.kind === 'circle') {
        const rx = w / 2;
        const ry = h / 2;
        return `<g transform="${transform}" opacity="${opacity}"><ellipse cx="${rx}" cy="${ry}" rx="${rx}" ry="${ry}" fill="${esc(p.fill || 'none')}" stroke="${esc(p.stroke || '#6366F1')}" stroke-width="${Number(p.strokeWidth ?? 2)}"/></g>`;
      }
      if (el.kind === 'triangle') {
        const pts = `${w / 2},0 ${w},${h} 0,${h}`;
        return `<g transform="${transform}" opacity="${opacity}"><polygon points="${pts}" fill="${esc(p.fill || 'none')}" stroke="${esc(p.stroke || '#6366F1')}" stroke-width="${Number(p.strokeWidth ?? 2)}"/></g>`;
      }
      if (el.kind === 'freehand' || el.kind === 'line' || el.kind === 'arrow' || el.kind === 'connector') {
        const pts = (p.points || [0, 0, w, h]).map((n) => Number(n) || 0);
        const pairs: string[] = [];
        for (let i = 0; i < pts.length; i += 2) {
          pairs.push(`${pts[i]},${pts[i + 1]}`);
        }
        return `<g transform="${transform}" opacity="${opacity}"><polyline points="${pairs.join(' ')}" fill="none" stroke="${esc(p.stroke || '#FFFFFF')}" stroke-width="${Number(p.strokeWidth ?? 3)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
      }
      if (el.kind === 'sticky') {
        return `<g transform="${transform}" opacity="${opacity}"><rect width="${w}" height="${h}" rx="10" fill="${esc(p.fill || '#FEF08A')}"/><text x="16" y="34" font-family="sans-serif" font-size="14" font-weight="600" fill="${esc(p.textColor || '#111827')}">${esc(p.title || '')}</text><text x="16" y="58" font-family="sans-serif" font-size="13" fill="${esc(p.textColor || '#1F2937')}">${esc(p.text || '')}</text></g>`;
      }
      if (el.kind === 'text') {
        const fs = Number(p.fontSize || 20);
        return `<g transform="${transform}" opacity="${opacity}"><text x="4" y="${fs}" font-family="sans-serif" font-size="${fs}" font-weight="${esc(p.fontWeight || 'normal')}" fill="${esc(p.textColor || '#F4F5F7')}">${esc(p.text || '')}</text></g>`;
      }
      if (el.kind === 'image' && p.imageUrl) {
        const href = safeHref(p.imageUrl);
        if (!href) return '';
        return `<g transform="${transform}" opacity="${opacity}"><image href="${href}" width="${w}" height="${h}"/></g>`;
      }
      return '';
    })
    .join('\n  ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="${esc(bgColor)}" />
  ${body}
</svg>`;
  triggerDownload(new Blob([svg], { type: 'image/svg+xml' }), `${filename}.svg`);
}

export function exportBoardJson(
  board: Board,
  data: { elements?: CanvasElement[]; moodItems?: MoodItem[] },
) {
  const payload = {
    schema: 'infinity-board-v1',
    exportedAt: new Date().toISOString(),
    board: {
      title: board.title,
      type: board.type,
      canvasTheme: board.canvasTheme,
      canvasBg: board.canvasBg,
      gridEnabled: board.gridEnabled,
      gridSize: board.gridSize,
    },
    ...data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${board.title.replace(/[^a-z0-9_-]/gi, '_')}.infinity.json`);
}

export async function renderMoodboardSheetDataUrl(
  items: MoodItem[],
  title: string,
  darkMode: boolean,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const cols = 3;
  const cardW = 360;
  const cardH = 300;
  const gap = 24;
  const pad = 48;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const width = pad * 2 + cols * cardW + (cols - 1) * gap;
  const height = pad * 2 + 64 + rows * cardH + (rows - 1) * gap;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  ctx.fillStyle = darkMode ? '#0D0E12' : '#F6F6F7';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = darkMode ? '#F4F5F7' : '#111216';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(title, pad, pad + 26);

  ctx.fillStyle = darkMode ? '#9CA3AF' : '#6B7280';
  ctx.font = '400 13px sans-serif';
  ctx.fillText(`INFINITY Moodboard · ${items.length} references`, pad, pad + 48);

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cardW + gap);
    const y = pad + 64 + row * (cardH + gap);

    ctx.fillStyle = darkMode ? '#16181F' : '#FFFFFF';
    ctx.fillRect(x, y, cardW, cardH);

    const img = await loadImage(item.imageUrl);
    if (img) {
      const imgH = cardH - 52;
      const scale = Math.max(cardW / img.width, imgH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cardW, imgH);
      ctx.clip();
      ctx.drawImage(img, x + (cardW - dw) / 2, y + (imgH - dh) / 2, dw, dh);
      ctx.restore();
    }
    ctx.fillStyle = darkMode ? '#F4F5F7' : '#111216';
    ctx.font = '500 14px sans-serif';
    ctx.fillText((item.title || 'Reference').slice(0, 34), x + 12, y + cardH - 28);
    ctx.fillStyle = darkMode ? '#9CA3AF' : '#6B7280';
    ctx.font = '400 12px sans-serif';
    ctx.fillText((item.collectionName || '').slice(0, 34), x + 12, y + cardH - 10);
  }

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}

export async function exportMoodboardZip(items: MoodItem[], boardTitle: string) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const folder = zip.folder(boardTitle.replace(/[^a-z0-9_-]/gi, '_') || 'moodboard');
  if (!folder) return;

  const manifest: Array<{ title: string; caption: string; tags: string[]; collection: string; file: string }> = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const safeName = `${String(i + 1).padStart(2, '0')}_${(item.title || 'image').replace(/[^a-z0-9_-]/gi, '_')}`;
    try {
      const response = await fetch(item.imageUrl);
      if (response.ok) {
        const blob = await response.blob();
        const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
        const filename = `${safeName}.${ext}`;
        folder.file(filename, blob);
        manifest.push({
          title: item.title,
          caption: item.caption,
          tags: item.tags,
          collection: item.collectionName,
          file: filename,
        });
      }
    } catch {
      // skip unreachable remote images
    }
  }

  folder.file('metadata.json', JSON.stringify(manifest, null, 2));
  const content = await zip.generateAsync({ type: 'blob' });
  triggerDownload(content, `${boardTitle.replace(/[^a-z0-9_-]/gi, '_')}_images.zip`);
}
