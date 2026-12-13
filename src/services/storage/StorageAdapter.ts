import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { sanitizeImageUrl } from '../../lib/security';
import {
  Board,
  BoardCollaborator,
  BoardComment,
  BoardVersion,
  CanvasElement,
  MoodCollection,
  MoodItem,
  UserProfile,
  Workspace,
} from '../../types/infinity';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const MAX_FIRESTORE_IMAGE_CHARS = 420_000;
const MAX_FIRESTORE_THUMB_CHARS = 185_000;

function isJsonResponse(res: Response): boolean {
  return (res.headers.get('content-type') || '').toLowerCase().includes('application/json');
}

export async function compressDataUrlForFirestore(
  dataUrl: string,
  maxChars = MAX_FIRESTORE_IMAGE_CHARS,
): Promise<string> {
  const clean = sanitizeImageUrl(dataUrl);
  if (!clean) return '';
  if (!clean.startsWith('data:') || clean.length <= maxChars) return clean;
  if (typeof document === 'undefined') return '';

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const dims = [1600, 1280, 960, 720, 520, 360];
      const qualities = [0.84, 0.72, 0.6, 0.48, 0.36];
      let best = '';

      for (const maxDim of dims) {
        let w = img.naturalWidth || img.width || 800;
        let h = img.naturalHeight || img.height || 600;
        if (w > maxDim || h > maxDim) {
          const scale = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        ctx.drawImage(img, 0, 0, w, h);

        for (const q of qualities) {
          const candidate = canvas.toDataURL('image/jpeg', q);
          best = candidate;
          if (candidate.length <= maxChars) {
            resolve(candidate);
            return;
          }
        }
      }

      resolve(best.length <= maxChars ? best : '');
    };
    img.onerror = () => resolve('');
    img.src = clean;
  });
}

async function boundBoardThumbnail(raw?: string): Promise<string> {
  const clean = sanitizeImageUrl(raw || '');
  if (!clean) return '';
  if (!clean.startsWith('data:')) return clean.slice(0, 2000);
  if (clean.length <= MAX_FIRESTORE_THUMB_CHARS) return clean;
  return compressDataUrlForFirestore(clean, MAX_FIRESTORE_THUMB_CHARS);
}

async function boundItemImage(raw?: string): Promise<string> {
  const clean = sanitizeImageUrl(raw || '');
  if (!clean) return '';
  if (!clean.startsWith('data:')) return clean.slice(0, 2000);
  if (clean.length <= MAX_FIRESTORE_IMAGE_CHARS) return clean;
  return compressDataUrlForFirestore(clean, MAX_FIRESTORE_IMAGE_CHARS);
}

async function rasterizeSafeSvgToDataUrl(svgDataUrl: string, svgText: string): Promise<string> {
  const dangerous =
    /<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|\son[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;
  if (!/<svg[\s>]/i.test(svgText) || dangerous.test(svgText)) {
    throw new Error('SVG contains unsupported or active script markup');
  }

  const pngUrl = await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = Math.min(1600, Math.max(64, img.naturalWidth || 800));
      const h = Math.min(1600, Math.max(64, img.naturalHeight || 600));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Unable to process SVG image'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to render SVG image'));
    img.src = svgDataUrl;
  });

  if (pngUrl.length <= MAX_FIRESTORE_IMAGE_CHARS) return pngUrl;
  return compressDataUrlForFirestore(pngUrl, MAX_FIRESTORE_IMAGE_CHARS);
}

/**
 * Image optimization & upload abstraction (desktop & web compatible).
 * Resizes oversized uploads to max 1920px while preserving aspect ratio,
 * persists via Express /api/uploads when available, and falls back to
 * Firestore-safe compressed data URLs on static hosting (e.g. Netlify).
 */
export async function optimizeAndUploadImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const token = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (file.type === 'image/svg+xml') {
    try {
      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mimeType: file.type, dataBase64: dataUrl }),
      });
      if (isJsonResponse(res)) {
        if (res.ok) {
          const json = await res.json();
          return json.url;
        }
        const err = await res.json().catch(() => ({ error: 'SVG upload rejected' }));
        throw new Error(err.error || 'SVG upload rejected');
      }
    } catch (err) {
      if (err instanceof Error && err.message !== 'Failed to fetch') {
        throw err;
      }
    }
    const svgText = await file.text();
    return rasterizeSafeSvgToDataUrl(dataUrl, svgText);
  }

  const optimized = await new Promise<{ mimeType: string; dataBase64: string }>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const MAX_DIM = 1920;
      let { width, height } = img;
      if (width > MAX_DIM || height > MAX_DIM) {
        const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const outData = canvas.toDataURL(outMime, 0.88);
        resolve({ mimeType: outMime, dataBase64: outData });
      } else {
        resolve({ mimeType: file.type || 'image/jpeg', dataBase64: dataUrl });
      }
    };
    img.onerror = () => resolve({ mimeType: file.type || 'image/jpeg', dataBase64: dataUrl });
    img.src = dataUrl;
  });

  try {
    const res = await fetch('/api/uploads', {
      method: 'POST',
      headers,
      body: JSON.stringify(optimized),
    });
    if (res.ok && isJsonResponse(res)) {
      const json = await res.json();
      if (json?.url) return json.url;
    }
  } catch {
    // Fallback to Firestore-bounded raster data URL if static hosting / offline
  }

  return compressDataUrlForFirestore(optimized.dataBase64, MAX_FIRESTORE_IMAGE_CHARS);
}

export interface StorageAdapter {
  getOrCreateUserProfile(user: {
    uid: string;
    email: string;
    displayName: string;
    photoURL: string;
  }): Promise<UserProfile>;
  updateUserProfile(uid: string, patch: Partial<UserProfile>): Promise<void>;

  listWorkspaces(uid: string): Promise<Workspace[]>;
  saveWorkspace(ws: Workspace, isNew?: boolean): Promise<void>;
  deleteWorkspace(workspaceId: string): Promise<void>;

  listBoards(uid: string): Promise<Board[]>;
  getBoard(boardId: string): Promise<Board | null>;
  saveBoard(board: Board, isNew?: boolean): Promise<void>;
  updateBoardFields(boardId: string, patch: Partial<Board>): Promise<void>;
  deleteBoardPermanently(boardId: string): Promise<void>;

  listElements(boardId: string): Promise<CanvasElement[]>;
  upsertElement(boardId: string, el: CanvasElement, isNew?: boolean): Promise<void>;
  deleteElement(boardId: string, elementId: string): Promise<void>;
  replaceAllElements(boardId: string, ownerId: string, elements: CanvasElement[]): Promise<void>;

  listMoodItems(boardId: string): Promise<MoodItem[]>;
  upsertMoodItem(boardId: string, item: MoodItem, isNew?: boolean): Promise<void>;
  deleteMoodItem(boardId: string, itemId: string): Promise<void>;

  listCollections(boardId: string): Promise<MoodCollection[]>;
  saveCollection(boardId: string, col: MoodCollection, isNew?: boolean): Promise<void>;
  deleteCollection(boardId: string, collectionId: string): Promise<void>;

  listComments(boardId: string): Promise<BoardComment[]>;
  addComment(boardId: string, comment: BoardComment): Promise<void>;
  toggleCommentResolved(boardId: string, commentId: string, resolved: boolean): Promise<void>;

  listVersions(boardId: string): Promise<BoardVersion[]>;
  saveVersion(boardId: string, version: BoardVersion): Promise<void>;

  listCollaborators(boardId: string): Promise<BoardCollaborator[]>;
  addCollaborator(boardId: string, collab: BoardCollaborator): Promise<void>;
  removeCollaborator(boardId: string, uid: string): Promise<void>;
}

export class FirestoreStorageAdapter implements StorageAdapter {
  async getOrCreateUserProfile(user: {
    uid: string;
    email: string;
    displayName: string;
    photoURL: string;
  }): Promise<UserProfile> {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: d.uid,
        email: d.email,
        displayName: d.displayName,
        photoURL: d.photoURL || '',
        theme: d.theme || 'dark',
        gridDefault: d.gridDefault ?? true,
        gridSizeDefault: d.gridSizeDefault ?? 32,
        canvasThemeDefault: d.canvasThemeDefault || 'dark',
        notificationsEnabled: d.notificationsEnabled ?? true,
        seededStarter: d.seededStarter ?? false,
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    }

    const safeDisplayName = (user.displayName || 'Creator').trim().slice(0, 120) || 'Creator';
    const profile: UserProfile = {
      uid: user.uid,
      email: (user.email || '').slice(0, 320),
      displayName: safeDisplayName,
      photoURL: (user.photoURL || '').slice(0, 1000),
      theme: 'dark',
      gridDefault: true,
      gridSizeDefault: 32,
      canvasThemeDefault: 'dark',
      notificationsEnabled: true,
      seededStarter: false,
    };

    try {
      await setDoc(ref, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ...profile, createdAt: Date.now(), updatedAt: Date.now() };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  async updateUserProfile(uid: string, patch: Partial<UserProfile>): Promise<void> {
    const path = `users/${uid}`;
    try {
      const allowed = stripUndefined({
        displayName: patch.displayName,
        photoURL: patch.photoURL,
        theme: patch.theme,
        gridDefault: patch.gridDefault,
        gridSizeDefault: patch.gridSizeDefault,
        canvasThemeDefault: patch.canvasThemeDefault,
        notificationsEnabled: patch.notificationsEnabled,
        seededStarter: patch.seededStarter,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid), allowed);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async listWorkspaces(uid: string): Promise<Workspace[]> {
    const path = 'workspaces';
    try {
      const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          name: data.name,
          description: data.description || '',
          color: data.color || '#6366F1',
          ownerId: data.ownerId,
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async saveWorkspace(ws: Workspace, isNew = false): Promise<void> {
    const path = `workspaces/${ws.id}`;
    try {
      const ref = doc(db, 'workspaces', ws.id);
      if (isNew) {
        await setDoc(ref, {
          id: ws.id,
          name: ws.name.slice(0, 120),
          description: (ws.description || '').slice(0, 500),
          color: ws.color || '#6366F1',
          ownerId: ws.ownerId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          name: ws.name.slice(0, 120),
          description: (ws.description || '').slice(0, 500),
          color: ws.color || '#6366F1',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  }

  async deleteWorkspace(workspaceId: string): Promise<void> {
    const path = `workspaces/${workspaceId}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async listBoards(uid: string): Promise<Board[]> {
    const path = 'boards';
    try {
      const ownedQ = query(collection(db, path), where('ownerId', '==', uid), limit(100));
      const sharedViewQ = query(collection(db, path), where('shareMode', 'in', ['view', 'edit']), limit(40));
      const [ownedSnap, sharedSnap] = await Promise.all([getDocs(ownedQ), getDocs(sharedViewQ)]);
      const map = new Map<string, Board>();
      for (const docSnap of [...ownedSnap.docs, ...sharedSnap.docs]) {
        const d = docSnap.data();
        map.set(d.id, {
          id: d.id,
          title: d.title,
          type: d.type,
          workspaceId: d.workspaceId || '',
          ownerId: d.ownerId,
          ownerName: d.ownerName || 'Creator',
          isStarred: Boolean(d.isStarred),
          isDeleted: Boolean(d.isDeleted),
          shareMode: d.shareMode || 'private',
          thumbnailUrl: d.thumbnailUrl || '',
          linkedBoardIds: Array.isArray(d.linkedBoardIds) ? d.linkedBoardIds : [],
          canvasTheme: d.canvasTheme || 'dark',
          canvasBg: d.canvasBg || '#111216',
          gridEnabled: d.gridEnabled ?? true,
          gridSize: d.gridSize ?? 32,
          elementCount: d.elementCount ?? 0,
          createdAt: toMillis(d.createdAt),
          updatedAt: toMillis(d.updatedAt),
        });
      }
      return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async getBoard(boardId: string): Promise<Board | null> {
    const path = `boards/${boardId}`;
    try {
      const snap = await getDoc(doc(db, 'boards', boardId));
      if (!snap.exists()) return null;
      const d = snap.data();
      return {
        id: d.id,
        title: d.title,
        type: d.type,
        workspaceId: d.workspaceId || '',
        ownerId: d.ownerId,
        ownerName: d.ownerName || 'Creator',
        isStarred: Boolean(d.isStarred),
        isDeleted: Boolean(d.isDeleted),
        shareMode: d.shareMode || 'private',
        thumbnailUrl: d.thumbnailUrl || '',
        linkedBoardIds: Array.isArray(d.linkedBoardIds) ? d.linkedBoardIds : [],
        canvasTheme: d.canvasTheme || 'dark',
        canvasBg: d.canvasBg || '#111216',
        gridEnabled: d.gridEnabled ?? true,
        gridSize: d.gridSize ?? 32,
        elementCount: d.elementCount ?? 0,
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  async saveBoard(board: Board, isNew = false): Promise<void> {
    const path = `boards/${board.id}`;
    try {
      const ref = doc(db, 'boards', board.id);
      const safeThumb = board.thumbnailUrl ? await boundBoardThumbnail(board.thumbnailUrl) : '';
      const safeTitle = (board.title || '').trim().slice(0, 160) || 'Untitled Board';
      if (isNew) {
        await setDoc(ref, {
          id: board.id,
          title: safeTitle,
          type: board.type,
          workspaceId: board.workspaceId || '',
          ownerId: board.ownerId,
          ownerName: ((board.ownerName || 'Creator').trim() || 'Creator').slice(0, 120),
          isStarred: Boolean(board.isStarred),
          isDeleted: Boolean(board.isDeleted),
          shareMode: board.shareMode || 'private',
          thumbnailUrl: safeThumb,
          linkedBoardIds: (board.linkedBoardIds || []).slice(0, 20),
          canvasTheme: board.canvasTheme || 'dark',
          canvasBg: board.canvasBg || '#111216',
          gridEnabled: board.gridEnabled ?? true,
          gridSize: board.gridSize ?? 32,
          elementCount: board.elementCount ?? 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          title: safeTitle,
          workspaceId: board.workspaceId || '',
          isStarred: Boolean(board.isStarred),
          isDeleted: Boolean(board.isDeleted),
          shareMode: board.shareMode || 'private',
          thumbnailUrl: safeThumb,
          linkedBoardIds: (board.linkedBoardIds || []).slice(0, 20),
          canvasTheme: board.canvasTheme || 'dark',
          canvasBg: board.canvasBg || '#111216',
          gridEnabled: board.gridEnabled ?? true,
          gridSize: board.gridSize ?? 32,
          elementCount: board.elementCount ?? 0,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  }

  async updateBoardFields(boardId: string, patch: Partial<Board>): Promise<void> {
    const path = `boards/${boardId}`;
    try {
      const clean = stripUndefined({
        title: patch.title !== undefined ? patch.title.slice(0, 160) : undefined,
        workspaceId: patch.workspaceId,
        isStarred: patch.isStarred,
        isDeleted: patch.isDeleted,
        shareMode: patch.shareMode,
        thumbnailUrl: patch.thumbnailUrl !== undefined ? await boundBoardThumbnail(patch.thumbnailUrl) : undefined,
        linkedBoardIds: patch.linkedBoardIds !== undefined ? patch.linkedBoardIds.slice(0, 20) : undefined,
        canvasTheme: patch.canvasTheme,
        canvasBg: patch.canvasBg,
        gridEnabled: patch.gridEnabled,
        gridSize: patch.gridSize,
        elementCount: patch.elementCount,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'boards', boardId), clean);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async deleteBoardPermanently(boardId: string): Promise<void> {
    const path = `boards/${boardId}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async listElements(boardId: string): Promise<CanvasElement[]> {
    const path = `boards/${boardId}/elements`;
    try {
      const q = query(collection(db, 'boards', boardId, 'elements'), limit(500));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: data.id,
            boardId: data.boardId,
            ownerId: data.ownerId,
            kind: data.kind,
            name: data.name || data.kind,
            x: Number(data.x ?? 0),
            y: Number(data.y ?? 0),
            width: Number(data.width ?? 100),
            height: Number(data.height ?? 100),
            rotation: Number(data.rotation ?? 0),
            opacity: Number(data.opacity ?? 1),
            visible: data.visible ?? true,
            locked: data.locked ?? false,
            zIndex: Number(data.zIndex ?? 0),
            groupId: data.groupId || undefined,
            payload: data.payload || {},
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          } as CanvasElement;
        })
        .sort((a, b) => a.zIndex - b.zIndex);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async upsertElement(boardId: string, el: CanvasElement, isNew = false): Promise<void> {
    const path = `boards/${boardId}/elements/${el.id}`;
    const actorUid = auth.currentUser?.uid || el.ownerId;
    try {
      const ref = doc(db, 'boards', boardId, 'elements', el.id);
      const normalizedPayload =
        el.kind === 'image' && el.payload?.imageUrl
          ? { ...el.payload, imageUrl: await boundItemImage(el.payload.imageUrl) }
          : el.payload || {};
      const base = stripUndefined({
        kind: el.kind,
        name: (el.name || el.kind).slice(0, 120),
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        rotation: el.rotation,
        opacity: el.opacity,
        visible: el.visible,
        locked: el.locked,
        zIndex: el.zIndex,
        groupId: el.groupId || '',
        payload: normalizedPayload,
        updatedAt: serverTimestamp(),
      });
      if (isNew) {
        await setDoc(ref, {
          ...base,
          id: el.id,
          boardId,
          ownerId: actorUid,
          createdAt: serverTimestamp(),
        });
      } else {
        try {
          await updateDoc(ref, base);
        } catch {
          await setDoc(ref, {
            ...base,
            id: el.id,
            boardId,
            ownerId: actorUid,
            createdAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  }

  async deleteElement(boardId: string, elementId: string): Promise<void> {
    const path = `boards/${boardId}/elements/${elementId}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId, 'elements', elementId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async replaceAllElements(boardId: string, ownerId: string, elements: CanvasElement[]): Promise<void> {
    const path = `boards/${boardId}/elements`;
    const actorUid = auth.currentUser?.uid || ownerId;
    try {
      const existingSnap = await getDocs(collection(db, 'boards', boardId, 'elements'));
      const existingIds = new Set(existingSnap.docs.map((d) => d.id));
      const nextIds = new Set(elements.map((el) => el.id));
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      existingSnap.docs.forEach((d) => {
        if (!nextIds.has(d.id)) {
          ops.push((b) => b.delete(d.ref));
        }
      });

      const sanitizedPayloads = await Promise.all(
        elements.map(async (el) =>
          el.kind === 'image' && el.payload?.imageUrl
            ? { ...el.payload, imageUrl: await boundItemImage(el.payload.imageUrl) }
            : el.payload || {},
        ),
      );

      elements.forEach((el, idx) => {
        const ref = doc(db, 'boards', boardId, 'elements', el.id);
        const updatePayload = stripUndefined({
          kind: el.kind,
          name: (el.name || el.kind).slice(0, 120),
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
          rotation: el.rotation,
          opacity: el.opacity,
          visible: el.visible,
          locked: el.locked,
          zIndex: idx,
          groupId: el.groupId || '',
          payload: sanitizedPayloads[idx],
          updatedAt: serverTimestamp(),
        });
        if (existingIds.has(el.id)) {
          ops.push((b) => b.update(ref, updatePayload));
        } else {
          ops.push((b) =>
            b.set(ref, {
              ...updatePayload,
              id: el.id,
              boardId,
              ownerId: actorUid,
              createdAt: serverTimestamp(),
            }),
          );
        }
      });

      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        ops.slice(i, i + 450).forEach((fn) => fn(batch));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  async listMoodItems(boardId: string): Promise<MoodItem[]> {
    const path = `boards/${boardId}/moodItems`;
    try {
      const q = query(collection(db, 'boards', boardId, 'moodItems'), limit(300));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: data.id,
            boardId: data.boardId,
            ownerId: data.ownerId,
            imageUrl: data.imageUrl,
            title: data.title || 'Untitled',
            caption: data.caption || '',
            description: data.description || '',
            tags: Array.isArray(data.tags) ? data.tags : [],
            collectionName: data.collectionName || 'All References',
            isFavorite: Boolean(data.isFavorite),
            x: Number(data.x ?? 0),
            y: Number(data.y ?? 0),
            width: Number(data.width ?? 280),
            height: Number(data.height ?? 320),
            rotation: Number(data.rotation ?? 0),
            opacity: Number(data.opacity ?? 1),
            crop: data.crop || undefined,
            orderIndex: Number(data.orderIndex ?? 0),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          } as MoodItem;
        })
        .sort((a, b) => a.orderIndex - b.orderIndex);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async upsertMoodItem(boardId: string, item: MoodItem, isNew = false): Promise<void> {
    const path = `boards/${boardId}/moodItems/${item.id}`;
    const actorUid = auth.currentUser?.uid || item.ownerId;
    try {
      const ref = doc(db, 'boards', boardId, 'moodItems', item.id);
      const safeImageUrl = await boundItemImage(item.imageUrl || '');
      const base = stripUndefined({
        imageUrl: safeImageUrl,
        title: (item.title || 'Untitled').slice(0, 160),
        caption: (item.caption || '').slice(0, 300),
        description: (item.description || '').slice(0, 2000),
        tags: (item.tags || []).slice(0, 20).map(String),
        collectionName: (item.collectionName || 'All References').slice(0, 120),
        isFavorite: Boolean(item.isFavorite),
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        rotation: item.rotation ?? 0,
        opacity: item.opacity ?? 1,
        crop: item.crop,
        orderIndex: item.orderIndex,
        updatedAt: serverTimestamp(),
      });
      if (isNew) {
        await setDoc(ref, {
          ...base,
          id: item.id,
          boardId,
          ownerId: actorUid,
          createdAt: serverTimestamp(),
        });
      } else {
        try {
          await updateDoc(ref, base);
        } catch {
          await setDoc(ref, {
            ...base,
            id: item.id,
            boardId,
            ownerId: actorUid,
            createdAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  }

  async deleteMoodItem(boardId: string, itemId: string): Promise<void> {
    const path = `boards/${boardId}/moodItems/${itemId}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId, 'moodItems', itemId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async listCollections(boardId: string): Promise<MoodCollection[]> {
    const path = `boards/${boardId}/collections`;
    try {
      const snap = await getDocs(query(collection(db, 'boards', boardId, 'collections'), limit(100)));
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          boardId: data.boardId,
          ownerId: data.ownerId,
          name: data.name,
          description: data.description || '',
          color: data.color || '#6366F1',
          createdAt: toMillis(data.createdAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async saveCollection(boardId: string, col: MoodCollection, isNew = false): Promise<void> {
    const path = `boards/${boardId}/collections/${col.id}`;
    try {
      const ref = doc(db, 'boards', boardId, 'collections', col.id);
      if (isNew) {
        await setDoc(ref, {
          id: col.id,
          boardId,
          ownerId: col.ownerId,
          name: col.name.slice(0, 120),
          description: (col.description || '').slice(0, 400),
          color: col.color || '#6366F1',
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          name: col.name.slice(0, 120),
          description: (col.description || '').slice(0, 400),
          color: col.color || '#6366F1',
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  }

  async deleteCollection(boardId: string, collectionId: string): Promise<void> {
    const path = `boards/${boardId}/collections/${collectionId}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId, 'collections', collectionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async listComments(boardId: string): Promise<BoardComment[]> {
    const path = `boards/${boardId}/comments`;
    try {
      const q = query(
        collection(db, 'boards', boardId, 'comments'),
        orderBy('createdAt', 'desc'),
        limit(100),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          boardId: data.boardId,
          authorId: data.authorId,
          authorName: data.authorName,
          text: data.text,
          x: Number(data.x ?? 0),
          y: Number(data.y ?? 0),
          resolved: Boolean(data.resolved),
          createdAt: toMillis(data.createdAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async addComment(boardId: string, comment: BoardComment): Promise<void> {
    const path = `boards/${boardId}/comments/${comment.id}`;
    try {
      await setDoc(doc(db, 'boards', boardId, 'comments', comment.id), {
        id: comment.id,
        boardId,
        authorId: comment.authorId,
        authorName: comment.authorName.slice(0, 120),
        text: comment.text.slice(0, 1000),
        x: comment.x,
        y: comment.y,
        resolved: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  async toggleCommentResolved(boardId: string, commentId: string, resolved: boolean): Promise<void> {
    const path = `boards/${boardId}/comments/${commentId}`;
    try {
      await updateDoc(doc(db, 'boards', boardId, 'comments', commentId), { resolved });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async listVersions(boardId: string): Promise<BoardVersion[]> {
    const path = `boards/${boardId}/versions`;
    try {
      const q = query(
        collection(db, 'boards', boardId, 'versions'),
        orderBy('createdAt', 'desc'),
        limit(30),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id,
          boardId: data.boardId,
          ownerId: data.ownerId,
          label: data.label,
          elementCount: Number(data.elementCount ?? 0),
          snapshot: data.snapshot || {},
          createdAt: toMillis(data.createdAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async saveVersion(boardId: string, version: BoardVersion): Promise<void> {
    const path = `boards/${boardId}/versions/${version.id}`;
    try {
      await setDoc(doc(db, 'boards', boardId, 'versions', version.id), {
        id: version.id,
        boardId,
        ownerId: version.ownerId,
        label: version.label.slice(0, 120),
        elementCount: version.elementCount,
        snapshot: version.snapshot,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  async listCollaborators(boardId: string): Promise<BoardCollaborator[]> {
    const path = `boards/${boardId}/collaborators`;
    try {
      const snap = await getDocs(query(collection(db, 'boards', boardId, 'collaborators'), limit(50)));
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: data.uid,
          email: data.email,
          displayName: data.displayName || data.email,
          role: data.role || 'view',
          addedBy: data.addedBy,
          createdAt: toMillis(data.createdAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async addCollaborator(boardId: string, collab: BoardCollaborator): Promise<void> {
    const path = `boards/${boardId}/collaborators/${collab.uid}`;
    try {
      await setDoc(doc(db, 'boards', boardId, 'collaborators', collab.uid), {
        uid: collab.uid,
        email: collab.email.slice(0, 320),
        displayName: (collab.displayName || collab.email).slice(0, 120),
        role: collab.role,
        addedBy: collab.addedBy,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  async removeCollaborator(boardId: string, uid: string): Promise<void> {
    const path = `boards/${boardId}/collaborators/${uid}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId, 'collaborators', uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}

export const storageService = new FirestoreStorageAdapter();
