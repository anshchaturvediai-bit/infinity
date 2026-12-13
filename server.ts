import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const UPLOADS_DIR = path.resolve(__dirname, 'data', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Read Firebase projectId from firebase-applet-config.json for ID token audience/issuer verification
function loadFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID.trim();
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (typeof cfg.projectId === 'string' && cfg.projectId.trim()) {
        return cfg.projectId.trim();
      }
    }
  } catch {
    // ignore
  }
  return '';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google certs (${resp.status})`);
  }
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpireAt = Date.now() + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  if (!token || !FIREBASE_PROJECT_ID) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    const certs = await getGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      name: typeof payload.name === 'string' ? payload.name : '',
    };
  } catch {
    return null;
  }
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

function validateImageMagicBytes(ext: string, buffer: Buffer): boolean {
  if (ext === 'png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (ext === 'jpg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'gif') {
    const hdr = buffer.subarray(0, 4).toString('ascii');
    return hdr === 'GIF8';
  }
  if (ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'svg') {
    const text = buffer.toString('utf8');
    if (!/<svg[\s>]/i.test(text)) return false;
    // Block active script/handler/object vectors inside uploaded SVG assets
    const dangerous =
      /<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|\son[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;
    return !dangerous.test(text);
  }
  return false;
}

function resolvePublicOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const host = req.get('host');
  const proto = req.protocol || 'https';
  return host ? `${proto}://${host}` : '';
}

interface PeerSession {
  ws: WebSocket;
  uid: string;
  peerId: string;
  boardId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
}

interface RoomState {
  peers: Map<string, PeerSession>;
}

const rooms = new Map<string, RoomState>();

function getOrCreateRoom(boardId: string): RoomState {
  let room = rooms.get(boardId);
  if (!room) {
    room = { peers: new Map() };
    rooms.set(boardId, room);
  }
  return room;
}

function broadcastToRoom(boardId: string, excludePeerId: string | null, payload: unknown) {
  const room = rooms.get(boardId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const [id, peer] of room.peers.entries()) {
    if (excludePeerId && id === excludePeerId) continue;
    if (peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(serialized);
    }
  }
}

function getPresenceList(room: RoomState) {
  return Array.from(room.peers.values()).map((p) => ({
    peerId: p.peerId,
    name: p.name,
    color: p.color,
    cursor: p.cursor,
  }));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));

  // Baseline security headers (preserve iframe embedding compatibility for AI Studio)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // Dynamic robots.txt with actual configured origin sitemap reference
  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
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
    res.type('text/plain').send(lines.join('\n') + '\n');
  });

  // Dynamic XML sitemap for public indexable pages
  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    if (!origin) {
      return res.status(404).type('text/plain').send('Site origin not configured');
    }
    const today = new Date().toISOString().split('T')[0];
    const publicPaths = ['/', '/templates', '/about', '/privacy', '/terms', '/contact'];
    const urlEntries = publicPaths
      .map(
        (p) => `  <url>
    <loc>${origin}${p}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p === '/' || p === '/templates' ? 'weekly' : 'monthly'}</changefreq>
    <priority>${p === '/' ? '1.0' : p === '/templates' ? '0.8' : '0.6'}</priority>
  </url>`,
      )
      .join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
    return res.type('application/xml').send(xml);
  });

  // Public contact message submission endpoint
  app.post('/api/contact', (req, res) => {
    const { name, email, topic, message } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.trim().length > 100 ||
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof message !== 'string' ||
      message.trim().length < 10 ||
      message.trim().length > 2000
    ) {
      return res.status(400).json({ error: 'Please complete all fields with a valid email and message.' });
    }
    const safeTopic = typeof topic === 'string' ? topic.slice(0, 60) : 'General';
    console.info(`[contact] Received inquiry (${safeTopic}) at ${new Date().toISOString()}`);
    return res.json({ ok: true });
  });

  // Upload optimized image file (requires valid Firebase ID token)
  app.post('/api/uploads', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verifiedUser = await verifyFirebaseIdToken(token);
      if (!verifiedUser) {
        return res.status(401).json({ error: 'Authentication required to upload images' });
      }

      const { mimeType, dataBase64 } = req.body ?? {};
      if (typeof mimeType !== 'string' || typeof dataBase64 !== 'string') {
        return res.status(400).json({ error: 'Invalid upload payload' });
      }
      const normalizedMime = mimeType.toLowerCase().trim();
      const ext = ALLOWED_MIME_EXT[normalizedMime];
      if (!ext) {
        return res.status(415).json({ error: 'Unsupported image MIME type' });
      }

      const cleanedBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanedBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image size must be between 1 byte and 10MB' });
      }

      if (!validateImageMagicBytes(ext, buffer)) {
        return res.status(400).json({ error: 'Uploaded file content does not match a safe image format' });
      }

      const id = crypto.randomUUID();
      const safeFilename = `${id}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(403).json({ error: 'Forbidden path' });
      }

      fs.writeFileSync(targetPath, buffer);
      return res.json({
        url: `/api/uploads/${safeFilename}`,
        size: buffer.length,
        mimeType: normalizedMime,
      });
    } catch (err) {
      console.error('Upload error:', err);
      return res.status(500).json({ error: 'Failed to store uploaded image' });
    }
  });

  // Serve uploaded images securely
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif|svg)$/.test(filename)) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (filename.endsWith('.svg')) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }
    return res.sendFile(targetPath);
  });

  const server = http.createServer(app);

  // Real-time WebSocket collaboration server on same port (3000) with payload cap & auth verification
  const wss = new WebSocketServer({
    server,
    path: '/ws/boards',
    maxPayload: 512 * 1024,
  });

  wss.on('connection', (ws) => {
    let activePeer: PeerSession | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'room:join') {
          const token = typeof msg.token === 'string' ? msg.token.trim() : '';
          const verified = await verifyFirebaseIdToken(token);
          if (!verified) {
            ws.send(JSON.stringify({ type: 'error', error: 'Authentication required' }));
            ws.close(4001, 'Unauthorized');
            return;
          }

          const boardId = typeof msg.boardId === 'string' ? msg.boardId.slice(0, 128) : '';
          if (!boardId || !/^[a-zA-Z0-9_-]+$/.test(boardId)) return;

          if (activePeer) {
            const oldRoom = rooms.get(activePeer.boardId);
            oldRoom?.peers.delete(activePeer.peerId);
            broadcastToRoom(activePeer.boardId, activePeer.peerId, {
              type: 'presence:leave',
              peerId: activePeer.peerId,
            });
          }

          const peerId =
            typeof msg.peerId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(msg.peerId)
              ? msg.peerId
              : crypto.randomUUID();
          const name =
            typeof msg.name === 'string' && msg.name.trim()
              ? msg.name.trim().slice(0, 60)
              : verified.name || 'Collaborator';
          const color =
            typeof msg.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(msg.color)
              ? msg.color
              : '#6366F1';

          activePeer = { ws, uid: verified.uid, peerId, boardId, name, color, cursor: null };
          const room = getOrCreateRoom(boardId);
          room.peers.set(peerId, activePeer);

          ws.send(
            JSON.stringify({
              type: 'presence:sync',
              peers: getPresenceList(room),
            }),
          );

          broadcastToRoom(boardId, peerId, {
            type: 'presence:join',
            peer: { peerId, name, color, cursor: null },
          });
          return;
        }

        if (!activePeer) return;

        if (msg.type === 'cursor:move') {
          if (
            typeof msg.x === 'number' &&
            typeof msg.y === 'number' &&
            Number.isFinite(msg.x) &&
            Number.isFinite(msg.y)
          ) {
            activePeer.cursor = { x: msg.x, y: msg.y };
            broadcastToRoom(activePeer.boardId, activePeer.peerId, {
              type: 'cursor:move',
              peerId: activePeer.peerId,
              name: activePeer.name,
              color: activePeer.color,
              x: msg.x,
              y: msg.y,
            });
          }
          return;
        }

        // Relay real-time board mutations to all other peers in the room
        if (
          msg.type === 'element:upsert' ||
          msg.type === 'element:delete' ||
          msg.type === 'mood:upsert' ||
          msg.type === 'mood:delete' ||
          msg.type === 'comment:add' ||
          msg.type === 'board:meta'
        ) {
          broadcastToRoom(activePeer.boardId, activePeer.peerId, {
            ...msg,
            senderId: activePeer.peerId,
          });
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      if (activePeer) {
        const room = rooms.get(activePeer.boardId);
        if (room) {
          room.peers.delete(activePeer.peerId);
          broadcastToRoom(activePeer.boardId, activePeer.peerId, {
            type: 'presence:leave',
            peerId: activePeer.peerId,
          });
          if (room.peers.size === 0) {
            rooms.delete(activePeer.boardId);
          }
        }
        activePeer = null;
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`INFINITY server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start INFINITY server:', err);
  process.exit(1);
});
