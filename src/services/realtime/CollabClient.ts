import { BoardComment, CanvasElement, CollaboratorPresence, MoodItem } from '../../types/infinity';

export type CollabInboundEvent =
  | { type: 'presence:sync'; peers: CollaboratorPresence[] }
  | { type: 'presence:join'; peer: CollaboratorPresence }
  | { type: 'presence:leave'; peerId: string }
  | { type: 'cursor:move'; peerId: string; name: string; color: string; x: number; y: number }
  | { type: 'element:upsert'; element: CanvasElement; senderId: string }
  | { type: 'element:delete'; elementId: string; senderId: string }
  | { type: 'mood:upsert'; item: MoodItem; senderId: string }
  | { type: 'mood:delete'; itemId: string; senderId: string }
  | { type: 'comment:add'; comment: BoardComment; senderId: string }
  | { type: 'board:meta'; patch: Record<string, unknown>; senderId: string };

const PEER_COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];

export class CollabClient {
  private ws: WebSocket | null = null;
  private boardId: string | null = null;
  private peerId: string;
  private name: string;
  private color: string;
  private listeners = new Set<(ev: CollabInboundEvent) => void>();
  private statusListeners = new Set<(connected: boolean) => void>();
  private reconnectTimer: number | null = null;
  private closedManually = false;
  private pendingQueue: string[] = [];
  private lastCursorEmit = 0;
  private reconnectAttempts = 0;
  private static sameOriginWsAvailable: boolean | null = null;

  constructor(name: string) {
    this.peerId = crypto.randomUUID ? crypto.randomUUID() : `peer_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.name = name || 'Creator';
    this.color = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
  }

  public getPeerId(): string {
    return this.peerId;
  }

  public setDisplayName(name: string): void {
    this.name = name || 'Creator';
  }

  public onEvent(cb: (ev: CollabInboundEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public onStatus(cb: (connected: boolean) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  public connect(boardId: string): void {
    if (this.boardId === boardId && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }
    this.disconnect();
    this.boardId = boardId;
    this.closedManually = false;
    this.reconnectAttempts = 0;
    void this.openSocket();
  }

  private async resolveWebSocketUrl(): Promise<string | null> {
    const customWs = (import.meta.env.VITE_COLLAB_WS_URL || '').trim();
    if (customWs) {
      return customWs.replace(/\/+$/, '');
    }

    if (CollabClient.sameOriginWsAvailable === false) {
      return null;
    }

    if (CollabClient.sameOriginWsAvailable === null) {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !contentType.includes('application/json')) {
          CollabClient.sameOriginWsAvailable = false;
          return null;
        }
        const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
        if (!data?.ok) {
          CollabClient.sameOriginWsAvailable = false;
          return null;
        }
        CollabClient.sameOriginWsAvailable = true;
      } catch {
        CollabClient.sameOriginWsAvailable = false;
        return null;
      }
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/boards`;
  }

  private async openSocket(): Promise<void> {
    if (!this.boardId || typeof window === 'undefined') return;
    try {
      const wsUrl = await this.resolveWebSocketUrl();
      if (!wsUrl || this.closedManually || !this.boardId) return;

      const { auth } = await import('../../lib/firebase');
      const token = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
      if (!token || this.closedManually || !this.boardId) return;

      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.statusListeners.forEach((fn) => fn(true));
        socket.send(
          JSON.stringify({
            type: 'room:join',
            boardId: this.boardId,
            peerId: this.peerId,
            name: this.name,
            color: this.color,
            token,
          }),
        );
        while (this.pendingQueue.length > 0) {
          const msg = this.pendingQueue.shift();
          if (msg) socket.send(msg);
        }
      };

      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as CollabInboundEvent;
          this.listeners.forEach((fn) => fn(parsed));
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = (ev) => {
        this.statusListeners.forEach((fn) => fn(false));
        if (!this.closedManually && this.boardId && ev.code !== 4001 && this.reconnectAttempts < 4) {
          this.reconnectAttempts += 1;
          const delay = Math.min(12000, 2500 * this.reconnectAttempts);
          this.reconnectTimer = window.setTimeout(() => {
            void this.openSocket();
          }, delay);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    } catch {
      this.statusListeners.forEach((fn) => fn(false));
    }
  }

  public disconnect(): void {
    this.closedManually = true;
    this.boardId = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.statusListeners.forEach((fn) => fn(false));
  }

  private send(payload: Record<string, unknown>): void {
    const serialized = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(serialized);
    } else if (this.boardId) {
      if (this.pendingQueue.length < 40) {
        this.pendingQueue.push(serialized);
      }
    }
  }

  public sendCursor(x: number, y: number): void {
    const now = performance.now();
    if (now - this.lastCursorEmit < 45) return;
    this.lastCursorEmit = now;
    this.send({ type: 'cursor:move', x, y });
  }

  public sendElementUpsert(element: CanvasElement): void {
    this.send({ type: 'element:upsert', element });
  }

  public sendElementDelete(elementId: string): void {
    this.send({ type: 'element:delete', elementId });
  }

  public sendMoodUpsert(item: MoodItem): void {
    this.send({ type: 'mood:upsert', item });
  }

  public sendMoodDelete(itemId: string): void {
    this.send({ type: 'mood:delete', itemId });
  }

  public sendCommentAdd(comment: BoardComment): void {
    this.send({ type: 'comment:add', comment });
  }

  public sendBoardMeta(patch: Record<string, unknown>): void {
    this.send({ type: 'board:meta', patch });
  }
}
