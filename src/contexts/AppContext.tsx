import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { initGscVerification, trackPageView } from '../lib/analytics';
import { auth, googleAuthProvider } from '../lib/firebase';
import { applyRouteSeo, PATH_TO_PUBLIC_ROUTE, ROUTE_SEO } from '../lib/seo';
import { compressDataUrlForFirestore, makeId, storageService } from '../services/storage/StorageAdapter';
import { GENERATED_IMAGES } from '../data/templates';
import {
  AppRoute,
  Board,
  BoardType,
  CanvasElement,
  MoodCollection,
  MoodItem,
  TemplateDef,
  ThemeMode,
  UserProfile,
  Workspace,
} from '../types/infinity';

interface AppContextValue {
  route: AppRoute;
  activeBoardId: string | null;
  navigate: (route: AppRoute, boardId?: string | null) => void;

  user: User | null;
  authReady: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;

  profile: UserProfile | null;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  resolvedTheme: ThemeMode;
  toggleTheme: () => void;

  workspaces: Workspace[];
  boards: Board[];
  loadingData: boolean;
  refreshData: () => Promise<void>;

  createBoard: (opts: {
    title: string;
    type: BoardType;
    workspaceId?: string;
  }) => Promise<Board | null>;
  createBoardFromTemplate: (tpl: TemplateDef, workspaceId?: string) => Promise<Board | null>;
  updateBoardMeta: (boardId: string, patch: Partial<Board>) => Promise<void>;
  duplicateBoard: (board: Board) => Promise<Board | null>;
  softDeleteBoard: (boardId: string) => Promise<void>;
  restoreBoard: (boardId: string) => Promise<void>;
  deleteBoardPermanently: (boardId: string) => Promise<void>;

  createWorkspace: (name: string, description: string, color: string) => Promise<Workspace | null>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;

  sendMoodItemToSketchboard: (item: MoodItem, targetBoardId: string) => Promise<void>;
  sendSketchImageToMoodboard: (dataUrl: string, title: string, targetBoardId: string) => Promise<void>;
  linkBoards: (boardAId: string, boardBId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function resolveThemeValue(pref?: 'light' | 'dark' | 'system'): ThemeMode {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [localTheme, setLocalTheme] = useState<ThemeMode>('dark');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const initPromiseByUidRef = useRef<Record<string, Promise<void> | undefined>>({});

  const resolvedTheme: ThemeMode = profile ? resolveThemeValue(profile.theme) : localTheme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  // Read initial URL path or shared board query (?board=...) and sync browser history
  useEffect(() => {
    initGscVerification();
    const syncFromLocation = () => {
      const params = new URLSearchParams(window.location.search);
      const sharedBoard = params.get('board');
      const sharedType = params.get('type');
      if (sharedBoard) {
        setActiveBoardId(sharedBoard);
        setRoute(sharedType === 'moodboard' ? 'moodboard' : 'sketchboard');
        return;
      }
      const path = window.location.pathname.replace(/\/+$/, '') || '/';
      const mapped = PATH_TO_PUBLIC_ROUTE[path];
      if (mapped) {
        setRoute(mapped);
      }
    };
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  useEffect(() => {
    applyRouteSeo(route);
    trackPageView(route);
  }, [route]);

  const navigate = useCallback((nextRoute: AppRoute, boardId: string | null = null) => {
    setRoute(nextRoute);
    if (boardId !== undefined) {
      setActiveBoardId(boardId);
    }
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (boardId && (nextRoute === 'sketchboard' || nextRoute === 'moodboard')) {
      url.pathname = '/';
      url.searchParams.set('board', boardId);
      url.searchParams.set('type', nextRoute);
      window.history.pushState({}, '', url.toString());
    } else if (nextRoute !== 'sketchboard' && nextRoute !== 'moodboard') {
      url.searchParams.delete('board');
      url.searchParams.delete('type');
      const targetPath = ROUTE_SEO[nextRoute]?.path || '/';
      url.pathname = targetPath;
      window.history.pushState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const seedStarterContentIfNeeded = useCallback(async (prof: UserProfile) => {
    if (prof.seededStarter) return;
    try {
      const wsId = makeId('ws');
      const ws: Workspace = {
        id: wsId,
        name: 'Creative Studio',
        description: 'Primary workspace for visual moodboards, sketches, and planning.',
        color: '#6366F1',
        ownerId: prof.uid,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await storageService.saveWorkspace(ws, true);

      const sketchId = makeId('brd');
      const moodId = makeId('brd');

      const sketchBoard: Board = {
        id: sketchId,
        title: 'Studio Architecture Concept',
        type: 'sketchboard',
        workspaceId: wsId,
        ownerId: prof.uid,
        ownerName: prof.displayName,
        isStarred: true,
        isDeleted: false,
        shareMode: 'private',
        thumbnailUrl: '',
        linkedBoardIds: [moodId],
        canvasTheme: prof.canvasThemeDefault || 'dark',
        canvasBg: prof.canvasThemeDefault === 'light' ? '#F8F9FA' : '#111216',
        gridEnabled: prof.gridDefault ?? true,
        gridSize: prof.gridSizeDefault ?? 32,
        elementCount: 4,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      const moodBoard: Board = {
        id: moodId,
        title: 'Material & Light Inspiration',
        type: 'moodboard',
        workspaceId: wsId,
        ownerId: prof.uid,
        ownerName: prof.displayName,
        isStarred: true,
        isDeleted: false,
        shareMode: 'private',
        thumbnailUrl: GENERATED_IMAGES.archPavilion,
        linkedBoardIds: [sketchId],
        canvasTheme: prof.canvasThemeDefault || 'dark',
        canvasBg: prof.canvasThemeDefault === 'light' ? '#F8F9FA' : '#111216',
        gridEnabled: true,
        gridSize: 32,
        elementCount: 6,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await Promise.all([
        storageService.saveBoard(sketchBoard, true),
        storageService.saveBoard(moodBoard, true),
      ]);

      const starterElements: CanvasElement[] = [
        {
          id: makeId('el'),
          boardId: sketchId,
          ownerId: prof.uid,
          kind: 'frame',
          name: 'Concept Frame',
          x: 80,
          y: 80,
          width: 480,
          height: 340,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 0,
          payload: {
            fill: 'rgba(99, 102, 241, 0.05)',
            stroke: '#6366F1',
            strokeWidth: 1.5,
            cornerRadius: 12,
            title: '01. Courtyard Study',
          },
        },
        {
          id: makeId('el'),
          boardId: sketchId,
          ownerId: prof.uid,
          kind: 'sticky',
          name: 'Material Note',
          x: 110,
          y: 120,
          width: 220,
          height: 150,
          rotation: -1,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 1,
          payload: {
            fill: '#FEF08A',
            textColor: '#111827',
            title: 'Material Palette',
            text: 'Pair board-formed concrete with smoked oak and Belgian linen.',
          },
        },
        {
          id: makeId('el'),
          boardId: sketchId,
          ownerId: prof.uid,
          kind: 'image',
          name: 'Reference Pavilion',
          x: 350,
          y: 120,
          width: 190,
          height: 145,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 2,
          payload: {
            imageUrl: GENERATED_IMAGES.archPavilion,
            cornerRadius: 8,
          },
        },
        {
          id: makeId('el'),
          boardId: sketchId,
          ownerId: prof.uid,
          kind: 'text',
          name: 'Heading',
          x: 110,
          y: 300,
          width: 420,
          height: 60,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: 3,
          payload: {
            text: 'Double-click any text or sticky note to edit, or draw freely anywhere.',
            fontSize: 15,
            textColor: '#9CA3AF',
            textFormat: 'paragraph',
          },
        },
      ];

      await storageService.replaceAllElements(sketchId, prof.uid, starterElements);

      const defaultCollections: MoodCollection[] = [
        { id: makeId('col'), boardId: moodId, ownerId: prof.uid, name: 'Architecture', description: 'Concrete, timber & daylight spaces', color: '#6366F1' },
        { id: makeId('col'), boardId: moodId, ownerId: prof.uid, name: 'Dream House', description: 'Interior furniture & soft textiles', color: '#0EA5E9' },
        { id: makeId('col'), boardId: moodId, ownerId: prof.uid, name: 'Branding', description: 'Objects, craft & hardware', color: '#10B981' },
        { id: makeId('col'), boardId: moodId, ownerId: prof.uid, name: 'Fashion', description: 'Silhouettes & muted layering', color: '#EC4899' },
      ];
      await Promise.all(defaultCollections.map((c) => storageService.saveCollection(moodId, c, true)));

      const starterMoods: MoodItem[] = [
        {
          id: makeId('mood'),
          boardId: moodId,
          ownerId: prof.uid,
          imageUrl: GENERATED_IMAGES.archPavilion,
          title: 'Lakeside Concrete Pavilion',
          caption: 'Horizontal cedar soffit over still water reflection.',
          description: 'Reference for open courtyard geometry and overcast light diffusion.',
          tags: ['architecture', 'concrete', 'cedar'],
          collectionName: 'Architecture',
          isFavorite: true,
          x: 60,
          y: 60,
          width: 340,
          height: 255,
          rotation: 0,
          opacity: 1,
          orderIndex: 0,
        },
        {
          id: makeId('mood'),
          boardId: moodId,
          ownerId: prof.uid,
          imageUrl: GENERATED_IMAGES.interiorLiving,
          title: 'Smoked Oak & Linen Corner',
          caption: 'Directional morning shadow lines on lime plaster.',
          description: 'Balanced warmth between raw travertine and woven linen.',
          tags: ['interior', 'oak', 'linen'],
          collectionName: 'Dream House',
          isFavorite: true,
          x: 430,
          y: 60,
          width: 260,
          height: 346,
          rotation: 0,
          opacity: 1,
          orderIndex: 1,
        },
        {
          id: makeId('mood'),
          boardId: moodId,
          ownerId: prof.uid,
          imageUrl: GENERATED_IMAGES.ceramicCraft,
          title: 'Raw Stoneware Vessels',
          caption: 'Matte charcoal mineral glaze on limestone plinth.',
          description: 'Tactile surface study.',
          tags: ['ceramics', 'texture', 'craft'],
          collectionName: 'Branding',
          isFavorite: false,
          x: 720,
          y: 60,
          width: 320,
          height: 240,
          rotation: 0,
          opacity: 1,
          orderIndex: 2,
        },
        {
          id: makeId('mood'),
          boardId: moodId,
          ownerId: prof.uid,
          imageUrl: GENERATED_IMAGES.fashionEditorial,
          title: 'Tailored Charcoal Coat',
          caption: 'Structured wool lapel silhouette.',
          description: 'Restrained neutral editorial study.',
          tags: ['fashion', 'minimal', 'wool'],
          collectionName: 'Fashion',
          isFavorite: false,
          x: 60,
          y: 350,
          width: 250,
          height: 330,
          rotation: 0,
          opacity: 1,
          orderIndex: 3,
        },
        {
          id: makeId('mood'),
          boardId: moodId,
          ownerId: prof.uid,
          imageUrl: GENERATED_IMAGES.industrialObject,
          title: 'Anodized Desk Monitor',
          caption: 'Brushed aluminum housing with tactile dial.',
          description: 'Precision hardware form reference.',
          tags: ['industrial', 'aluminum', 'minimal'],
          collectionName: 'Branding',
          isFavorite: true,
          x: 720,
          y: 330,
          width: 260,
          height: 260,
          rotation: 0,
          opacity: 1,
          orderIndex: 4,
        },
        {
          id: makeId('mood'),
          boardId: moodId,
          ownerId: prof.uid,
          imageUrl: GENERATED_IMAGES.heroStudio,
          title: 'North-Light Studio Desk',
          caption: 'Physical sketches beside digital canvas display.',
          description: 'Workspace layout inspiration.',
          tags: ['studio', 'desk', 'workflow'],
          collectionName: 'Architecture',
          isFavorite: false,
          x: 340,
          y: 440,
          width: 350,
          height: 200,
          rotation: 0,
          opacity: 1,
          orderIndex: 5,
        },
      ];
      await Promise.all(starterMoods.map((m) => storageService.upsertMoodItem(moodId, m, true)));

      await storageService.updateUserProfile(prof.uid, { seededStarter: true });
    } catch (err) {
      console.error('Starter seeding skipped or failed:', err);
    }
  }, []);

  const refreshData = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingData(true);
    try {
      const uid = auth.currentUser.uid;
      const [wsList, brdList] = await Promise.all([
        storageService.listWorkspaces(uid),
        storageService.listBoards(uid),
      ]);
      setWorkspaces(wsList);
      setBoards(brdList);
    } catch (err) {
      console.error('Failed loading data:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        const uid = fbUser.uid;
        if (!initPromiseByUidRef.current[uid]) {
          initPromiseByUidRef.current[uid] = (async () => {
            try {
              const prof = await storageService.getOrCreateUserProfile({
                uid: fbUser.uid,
                email: fbUser.email || '',
                displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Creator',
                photoURL: fbUser.photoURL || '',
              });
              await seedStarterContentIfNeeded(prof);
              setProfile({ ...prof, seededStarter: true });
              await refreshData();
              setRoute((curr) => (curr === 'auth' ? 'dashboard' : curr));
            } catch (err) {
              console.error('Auth profile init error:', err);
              setAuthError(err instanceof Error ? err.message : 'Unable to initialize profile.');
            } finally {
              delete initPromiseByUidRef.current[uid];
            }
          })();
        }
        await initPromiseByUidRef.current[uid];
      } else {
        setProfile(null);
        setWorkspaces([]);
        setBoards([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [refreshData, seedStarterContentIfNeeded]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      navigate('dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  }, [navigate]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    navigate('landing');
  }, [navigate]);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user || !profile) return;
      const next = { ...profile, ...patch };
      setProfile(next);
      await storageService.updateUserProfile(user.uid, patch);
    },
    [profile, user],
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setLocalTheme(next);
    if (profile && user) {
      updateProfile({ theme: next });
    }
  }, [profile, resolvedTheme, updateProfile, user]);

  const createBoard = useCallback(
    async ({ title, type, workspaceId }: { title: string; type: BoardType; workspaceId?: string }) => {
      if (!user) return null;
      const id = makeId('brd');
      const canvasTheme = profile?.canvasThemeDefault || 'dark';
      const newBoard: Board = {
        id,
        title: title.trim() || (type === 'sketchboard' ? 'Untitled Sketchboard' : 'Untitled Moodboard'),
        type,
        workspaceId: workspaceId || workspaces[0]?.id || '',
        ownerId: user.uid,
        ownerName: profile?.displayName || user.displayName || 'Creator',
        isStarred: false,
        isDeleted: false,
        shareMode: 'private',
        thumbnailUrl: '',
        linkedBoardIds: [],
        canvasTheme,
        canvasBg: canvasTheme === 'dark' ? '#111216' : '#F8F9FA',
        gridEnabled: profile?.gridDefault ?? true,
        gridSize: profile?.gridSizeDefault ?? 32,
        elementCount: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await storageService.saveBoard(newBoard, true);
      setBoards((prev) => [newBoard, ...prev]);
      return newBoard;
    },
    [profile, user, workspaces],
  );

  const createBoardFromTemplate = useCallback(
    async (tpl: TemplateDef, workspaceId?: string) => {
      if (!user) return null;
      const board = await createBoard({
        title: tpl.title,
        type: tpl.boardType,
        workspaceId,
      });
      if (!board) return null;

      if (tpl.boardType === 'sketchboard' && tpl.elements) {
        const elems: CanvasElement[] = tpl.elements.map((e, i) => ({
          ...e,
          id: makeId('el'),
          boardId: board.id,
          ownerId: user.uid,
          zIndex: i,
        }));
        await storageService.replaceAllElements(board.id, user.uid, elems);
        await storageService.updateBoardFields(board.id, { elementCount: elems.length });
      } else if (tpl.boardType === 'moodboard' && tpl.moodItems) {
        const items: MoodItem[] = tpl.moodItems.map((m, i) => ({
          ...m,
          id: makeId('mood'),
          boardId: board.id,
          ownerId: user.uid,
          orderIndex: i,
        }));
        await Promise.all(items.map((m) => storageService.upsertMoodItem(board.id, m, true)));
        await storageService.updateBoardFields(board.id, {
          elementCount: items.length,
          thumbnailUrl: tpl.previewImage || items[0]?.imageUrl || '',
        });
      }
      await refreshData();
      return board;
    },
    [createBoard, refreshData, user],
  );

  const updateBoardMeta = useCallback(async (boardId: string, patch: Partial<Board>) => {
    setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, ...patch, updatedAt: Date.now() } : b)));
    await storageService.updateBoardFields(boardId, patch);
  }, []);

  const duplicateBoard = useCallback(
    async (board: Board) => {
      if (!user) return null;
      const copy = await createBoard({
        title: `${board.title} (Copy)`,
        type: board.type,
        workspaceId: board.workspaceId,
      });
      if (!copy) return null;
      if (board.type === 'sketchboard') {
        const elems = await storageService.listElements(board.id);
        const cloned = elems.map((el) => ({
          ...el,
          id: makeId('el'),
          boardId: copy.id,
          ownerId: user.uid,
        }));
        await storageService.replaceAllElements(copy.id, user.uid, cloned);
        await updateBoardMeta(copy.id, { elementCount: cloned.length });
      } else {
        const items = await storageService.listMoodItems(board.id);
        await Promise.all(
          items.map((item) =>
            storageService.upsertMoodItem(
              copy.id,
              { ...item, id: makeId('mood'), boardId: copy.id, ownerId: user.uid },
              true,
            ),
          ),
        );
        await updateBoardMeta(copy.id, {
          elementCount: items.length,
          thumbnailUrl: board.thumbnailUrl || '',
        });
      }
      await refreshData();
      return copy;
    },
    [createBoard, refreshData, updateBoardMeta, user],
  );

  const softDeleteBoard = useCallback(
    async (boardId: string) => {
      await updateBoardMeta(boardId, { isDeleted: true });
    },
    [updateBoardMeta],
  );

  const restoreBoard = useCallback(
    async (boardId: string) => {
      await updateBoardMeta(boardId, { isDeleted: false });
    },
    [updateBoardMeta],
  );

  const deleteBoardPermanently = useCallback(async (boardId: string) => {
    await storageService.deleteBoardPermanently(boardId);
    setBoards((prev) => prev.filter((b) => b.id !== boardId));
  }, []);

  const createWorkspace = useCallback(
    async (name: string, description: string, color: string) => {
      if (!user) return null;
      const ws: Workspace = {
        id: makeId('ws'),
        name: name.trim() || 'Untitled Workspace',
        description: description.trim(),
        color: color || '#6366F1',
        ownerId: user.uid,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await storageService.saveWorkspace(ws, true);
      setWorkspaces((prev) => [...prev, ws]);
      return ws;
    },
    [user],
  );

  const deleteWorkspace = useCallback(async (workspaceId: string) => {
    await storageService.deleteWorkspace(workspaceId);
    setWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
  }, []);

  const sendMoodItemToSketchboard = useCallback(
    async (item: MoodItem, targetBoardId: string) => {
      if (!user) return;
      const existing = await storageService.listElements(targetBoardId);
      const newEl: CanvasElement = {
        id: makeId('el'),
        boardId: targetBoardId,
        ownerId: user.uid,
        kind: 'image',
        name: item.title || 'Mood Reference',
        x: 120 + (existing.length % 5) * 40,
        y: 120 + (existing.length % 5) * 40,
        width: Math.min(360, item.width || 280),
        height: Math.min(360, item.height || 240),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        zIndex: existing.length,
        payload: {
          imageUrl: item.imageUrl,
          moodItemId: item.id,
          sourceBoardId: item.boardId,
          caption: item.caption,
          cornerRadius: 8,
        },
      };
      await storageService.upsertElement(targetBoardId, newEl, true);
      await updateBoardMeta(targetBoardId, { elementCount: existing.length + 1 });
    },
    [updateBoardMeta, user],
  );

  const sendSketchImageToMoodboard = useCallback(
    async (dataUrl: string, title: string, targetBoardId: string) => {
      if (!user) return;
      const existing = await storageService.listMoodItems(targetBoardId);
      let finalUrl = dataUrl;
      let uploadedToServer = false;
      try {
        const token = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/uploads', {
          method: 'POST',
          headers,
          body: JSON.stringify({ mimeType: 'image/png', dataBase64: dataUrl }),
        });
        const isJson = (res.headers.get('content-type') || '').toLowerCase().includes('application/json');
        if (res.ok && isJson) {
          const json = await res.json();
          if (json?.url) {
            finalUrl = json.url;
            uploadedToServer = true;
          }
        }
      } catch {
        // fallback to compressed dataUrl if on static hosting
      }
      if (!uploadedToServer) {
        finalUrl = await compressDataUrlForFirestore(dataUrl);
      }
      const newItem: MoodItem = {
        id: makeId('mood'),
        boardId: targetBoardId,
        ownerId: user.uid,
        imageUrl: finalUrl,
        title: title || 'Sketch Snapshot',
        caption: 'Sent directly from Infinite Sketchboard',
        description: '',
        tags: ['sketch', 'snapshot'],
        collectionName: 'All References',
        isFavorite: false,
        x: 80 + (existing.length % 4) * 50,
        y: 80 + (existing.length % 4) * 50,
        width: 320,
        height: 220,
        rotation: 0,
        opacity: 1,
        orderIndex: existing.length,
      };
      await storageService.upsertMoodItem(targetBoardId, newItem, true);
      await updateBoardMeta(targetBoardId, { elementCount: existing.length + 1 });
    },
    [updateBoardMeta, user],
  );

  const linkBoards = useCallback(
    async (boardAId: string, boardBId: string) => {
      const boardA = boards.find((b) => b.id === boardAId);
      const boardB = boards.find((b) => b.id === boardBId);
      if (boardA && !boardA.linkedBoardIds.includes(boardBId)) {
        await updateBoardMeta(boardAId, {
          linkedBoardIds: [...boardA.linkedBoardIds, boardBId],
        });
      }
      if (boardB && !boardB.linkedBoardIds.includes(boardAId)) {
        await updateBoardMeta(boardBId, {
          linkedBoardIds: [...boardB.linkedBoardIds, boardAId],
        });
      }
    },
    [boards, updateBoardMeta],
  );

  return (
    <AppContext.Provider
      value={{
        route,
        activeBoardId,
        navigate,
        user,
        authReady,
        authError,
        signInWithGoogle,
        signOutUser,
        profile,
        updateProfile,
        resolvedTheme,
        toggleTheme,
        workspaces,
        boards,
        loadingData,
        refreshData,
        createBoard,
        createBoardFromTemplate,
        updateBoardMeta,
        duplicateBoard,
        softDeleteBoard,
        restoreBoard,
        deleteBoardPermanently,
        createWorkspace,
        deleteWorkspace,
        sendMoodItemToSketchboard,
        sendSketchImageToMoodboard,
        linkBoards,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
