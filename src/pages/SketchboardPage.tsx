import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  Circle,
  Download,
  Eraser,
  Frame,
  GitCommitHorizontal,
  Grid,
  Hand,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  Maximize2,
  MessageSquarePlus,
  Minus,
  MousePointer2,
  PanelRight,
  Pencil,
  Plus,
  Redo2,
  Share2,
  Square,
  StickyNote,
  Triangle,
  Type,
  Undo2,
  Users,
} from 'lucide-react';
import { InspectorPanel } from '../components/InspectorPanel';
import { useApp } from '../contexts/AppContext';
import { SketchEngine, SketchStyleState } from '../engine/SketchEngine';
import {
  exportBoardJson,
  exportDataUrlAsPdf,
  exportDataUrlAsPng,
  exportSketchboardToSvg,
} from '../services/export/ExportService';
import { CollabClient } from '../services/realtime/CollabClient';
import { makeId, optimizeAndUploadImage, storageService } from '../services/storage/StorageAdapter';
import {
  Board,
  BoardCollaborator,
  BoardComment,
  BoardVersion,
  CanvasElement,
  CollaboratorPresence,
  MoodItem,
  ShareMode,
  StrokeStyle,
  ToolType,
} from '../types/infinity';

const STICKY_COLORS = ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FBCFE8', '#FED7AA', '#E9D5FF'];
const STROKE_COLORS = ['#F4F5F7', '#111216', '#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444'];

export function SketchboardPage({ boardId }: { boardId: string }) {
  const {
    user,
    profile,
    boards,
    navigate,
    updateBoardMeta,
    sendSketchImageToMoodboard,
    linkBoards,
  } = useApp();

  const [board, setBoard] = useState<Board | null>(null);
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comments, setComments] = useState<BoardComment[]>([]);
  const [versions, setVersions] = useState<BoardVersion[]>([]);
  const [collaborators, setCollaborators] = useState<BoardCollaborator[]>([]);
  const [peers, setPeers] = useState<CollaboratorPresence[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [zoomPercent, setZoomPercent] = useState(100);
  const [showInspector, setShowInspector] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');

  const [style, setStyle] = useState<SketchStyleState>({
    stroke: '#F4F5F7',
    fill: 'rgba(99, 102, 241, 0.16)',
    strokeWidth: 2.5,
    brushSize: 6,
    opacity: 1,
    strokeStyle: 'solid',
    stickyColor: '#FEF08A',
    fontSize: 16,
    textColor: '#F4F5F7',
  });

  // Undo / Redo Stacks
  const historyRef = useRef<CanvasElement[][]>([]);
  const redoRef = useRef<CanvasElement[][]>([]);
  const clipboardRef = useRef<CanvasElement[]>([]);
  const elementsRef = useRef<CanvasElement[]>([]);
  const syncedElementMapRef = useRef<Map<string, string>>(new Map());
  const pendingElementsRef = useRef<CanvasElement[] | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SketchEngine | null>(null);
  const collabRef = useRef<CollabClient | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modals & Overlays
  const [editingTextEl, setEditingTextEl] = useState<{
    el: CanvasElement;
    rect: { x: number; y: number; width: number; height: number };
    titleDraft: string;
    textDraft: string;
  } | null>(null);

  const [pendingCommentPos, setPendingCommentPos] = useState<{ x: number; y: number } | null>(null);
  const [pendingCommentText, setPendingCommentText] = useState('');

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportScope, setExportScope] = useState<'board' | 'viewport' | 'selection'>('board');
  const [showShareModal, setShowShareModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'view' | 'edit'>('edit');
  const [copiedLink, setCopiedLink] = useState(false);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');

  const [showBridgeModal, setShowBridgeModal] = useState(false);
  const [bridgeMoodBoards, setBridgeMoodBoards] = useState<Board[]>([]);
  const [selectedBridgeBoardId, setSelectedBridgeBoardId] = useState('');
  const [bridgeMoodItems, setBridgeMoodItems] = useState<MoodItem[]>([]);
  const [bridgeTab, setBridgeTab] = useState<'import' | 'send' | 'link'>('import');
  const [bridgeStatus, setBridgeStatus] = useState('');

  const readOnly = useMemo(() => {
    if (!board || !user) return true;
    if (board.ownerId === user.uid) return false;
    if (board.shareMode === 'edit') return false;
    const match = collaborators.find((c) => c.uid === user.uid || c.email === user.email);
    return match?.role !== 'edit';
  }, [board, collaborators, user]);

  // Warn if unsaved changes exist before closing browser unexpectedly
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (saveState !== 'saved') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [saveState]);

  // Load board + elements + comments + collaborators
  useEffect(() => {
    let active = true;
    async function load() {
      const [b, els, cmts, collabs] = await Promise.all([
        storageService.getBoard(boardId),
        storageService.listElements(boardId),
        storageService.listComments(boardId),
        storageService.listCollaborators(boardId),
      ]);
      if (!active) return;
      if (b) {
        setBoard(b);
        setStyle((prev) => ({
          ...prev,
          stroke: b.canvasTheme === 'light' ? '#111216' : '#F4F5F7',
          textColor: b.canvasTheme === 'light' ? '#111216' : '#F4F5F7',
        }));
      }
      setElements(els);
      elementsRef.current = els;
      syncedElementMapRef.current = new Map(els.map((e) => [e.id, JSON.stringify(e)]));
      pendingElementsRef.current = null;
      historyRef.current = [els];
      redoRef.current = [];
      setComments(cmts);
      setCollaborators(collabs);
    }
    load();
    return () => {
      active = false;
    };
  }, [boardId]);

  const flushAutosave = useCallback(
    async (elementsOverride?: CanvasElement[]) => {
      const targetElements = elementsOverride ?? pendingElementsRef.current;
      if (!targetElements || readOnly || !board) return;

      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      setSaveState('saving');
      try {
        const nextMap = new Map<string, string>();
        targetElements.forEach((e) => nextMap.set(e.id, JSON.stringify(e)));
        const prevMap = syncedElementMapRef.current;

        const toDelete = Array.from(prevMap.keys()).filter((id) => !nextMap.has(id));
        const toUpsert = targetElements.filter((el) => prevMap.get(el.id) !== nextMap.get(el.id));

        await Promise.all([
          ...toDelete.map((id) => storageService.deleteElement(boardId, id)),
          ...toUpsert.map((el) => storageService.upsertElement(boardId, el, !prevMap.has(el.id))),
        ]);
        syncedElementMapRef.current = nextMap;
        if (pendingElementsRef.current === targetElements) {
          pendingElementsRef.current = null;
        }
        retryCountRef.current = 0;

        const thumb = engineRef.current?.captureThumbnailDataUrl(board.canvasBg || '#111216') || '';
        await updateBoardMeta(boardId, {
          elementCount: targetElements.length,
          thumbnailUrl: thumb || board.thumbnailUrl || '',
        });
        setSaveState('saved');
      } catch (err) {
        console.error('Autosave error:', err);
        pendingElementsRef.current = targetElements;
        setSaveState('error');
        if (retryCountRef.current < 5) {
          const delay = Math.min(30000, 2000 * Math.pow(2, retryCountRef.current));
          retryCountRef.current += 1;
          retryTimerRef.current = window.setTimeout(() => {
            void flushAutosave();
          }, delay);
        }
      }
    },
    [board, boardId, readOnly, updateBoardMeta],
  );

  const scheduleAutosave = useCallback(
    (nextElements: CanvasElement[]) => {
      if (readOnly || !board) return;
      pendingElementsRef.current = nextElements;
      setSaveState('unsaved');
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        void flushAutosave(nextElements);
      }, 900);
    },
    [board, flushAutosave, readOnly],
  );

  useEffect(() => {
    const onOnline = () => {
      if (pendingElementsRef.current) {
        retryCountRef.current = 0;
        void flushAutosave();
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
      if (pendingElementsRef.current) {
        void flushAutosave();
      }
    };
  }, [flushAutosave]);

  const commitElements = useCallback(
    (next: CanvasElement[], broadcastDiff = true) => {
      const prev = elementsRef.current;
      historyRef.current.push(prev);
      if (historyRef.current.length > 60) historyRef.current.shift();
      redoRef.current = [];

      elementsRef.current = next;
      setElements(next);
      engineRef.current?.setElements(next);
      scheduleAutosave(next);

      if (broadcastDiff && collabRef.current) {
        const nextMap = new Map(next.map((e) => [e.id, e]));
        const prevMap = new Map(prev.map((e) => [e.id, e]));
        for (const el of next) {
          const old = prevMap.get(el.id);
          if (!old || JSON.stringify(old) !== JSON.stringify(el)) {
            collabRef.current.sendElementUpsert(el);
          }
        }
        for (const old of prev) {
          if (!nextMap.has(old.id)) {
            collabRef.current.sendElementDelete(old.id);
          }
        }
      }
    },
    [scheduleAutosave],
  );

  // Initialize Konva SketchEngine
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new SketchEngine(container, style, {
      onElementsCommit: (next) => {
        commitElements(next, true);
      },
      onSelectionChange: (ids) => setSelectedIds(ids),
      onZoomChange: (z) => setZoomPercent(z),
      onCursorMove: (x, y) => collabRef.current?.sendCursor(x, y),
      onRequestTextEdit: (el, rect) => {
        setEditingTextEl({
          el,
          rect,
          titleDraft: el.payload.title || 'Note',
          textDraft: el.payload.text || '',
        });
      },
      onRequestCommentPin: (x, y) => {
        setPendingCommentPos({ x, y });
        setPendingCommentText('');
      },
      onToolChange: (tool) => setActiveTool(tool),
    });

    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [commitElements]);

  // Sync engine context, grid, and elements
  useEffect(() => {
    if (!engineRef.current || !board) return;
    engineRef.current.setContext(board.id, user?.uid || 'guest', readOnly);
    engineRef.current.setGrid(board.gridEnabled, board.gridSize, board.canvasTheme);
    engineRef.current.setElements(elements);
  }, [board, elements, readOnly, user?.uid]);

  useEffect(() => {
    engineRef.current?.setStyle(style);
  }, [style]);

  useEffect(() => {
    engineRef.current?.renderCollaborators(peers, comments, true);
  }, [peers, comments]);

  // Real-Time WebSocket Room Connection
  useEffect(() => {
    const client = new CollabClient(profile?.displayName || user?.displayName || 'Creator');
    collabRef.current = client;

    const unsubStatus = client.onStatus((connected) => setWsConnected(connected));
    const unsubEvents = client.onEvent((ev) => {
      if (ev.type === 'presence:sync') {
        setPeers(ev.peers.filter((p) => p.peerId !== client.getPeerId()));
      } else if (ev.type === 'presence:join') {
        if (ev.peer.peerId !== client.getPeerId()) {
          setPeers((prev) => [...prev.filter((p) => p.peerId !== ev.peer.peerId), ev.peer]);
        }
      } else if (ev.type === 'presence:leave') {
        setPeers((prev) => prev.filter((p) => p.peerId !== ev.peerId));
      } else if (ev.type === 'cursor:move') {
        setPeers((prev) => {
          const exists = prev.some((p) => p.peerId === ev.peerId);
          if (!exists) {
            return [...prev, { peerId: ev.peerId, name: ev.name, color: ev.color, cursor: { x: ev.x, y: ev.y } }];
          }
          return prev.map((p) =>
            p.peerId === ev.peerId ? { ...p, cursor: { x: ev.x, y: ev.y } } : p,
          );
        });
      } else if (ev.type === 'element:upsert') {
        const curr = elementsRef.current;
        const exists = curr.some((e) => e.id === ev.element.id);
        const next = exists
          ? curr.map((e) => (e.id === ev.element.id ? ev.element : e))
          : [...curr, ev.element];
        elementsRef.current = next;
        setElements(next);
        engineRef.current?.setElements(next);
      } else if (ev.type === 'element:delete') {
        const next = elementsRef.current.filter((e) => e.id !== ev.elementId);
        elementsRef.current = next;
        setElements(next);
        engineRef.current?.setElements(next);
      } else if (ev.type === 'comment:add') {
        setComments((prev) =>
          prev.some((c) => c.id === ev.comment.id) ? prev : [ev.comment, ...prev],
        );
      }
    });

    client.connect(boardId);
    return () => {
      unsubStatus();
      unsubEvents();
      client.disconnect();
    };
  }, [boardId, profile?.displayName, user?.displayName]);

  const handleSelectTool = (tool: ToolType) => {
    if (tool === 'image') {
      fileInputRef.current?.click();
      return;
    }
    setActiveTool(tool);
    engineRef.current?.setTool(tool);
  };

  const handleUndo = useCallback(() => {
    if (readOnly || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    redoRef.current.push(elementsRef.current);
    elementsRef.current = prev;
    setElements(prev);
    engineRef.current?.setElements(prev);
    scheduleAutosave(prev);
  }, [readOnly, scheduleAutosave]);

  const handleRedo = useCallback(() => {
    if (readOnly || redoRef.current.length === 0) return;
    const next = redoRef.current.pop();
    if (!next) return;
    historyRef.current.push(elementsRef.current);
    elementsRef.current = next;
    setElements(next);
    engineRef.current?.setElements(next);
    scheduleAutosave(next);
  }, [readOnly, scheduleAutosave]);

  const handleUpdateElement = useCallback(
    (
      id: string,
      patch: Partial<CanvasElement>,
      payloadPatch?: Partial<CanvasElement['payload']>,
    ) => {
      const next = elementsRef.current.map((el) => {
        if (el.id !== id) return el;
        return {
          ...el,
          ...patch,
          payload: payloadPatch ? { ...el.payload, ...payloadPatch } : el.payload,
        };
      });
      commitElements(next, true);
    },
    [commitElements],
  );

  const handleDuplicateSelected = useCallback(() => {
    if (readOnly || selectedIds.length === 0) return;
    const clones: CanvasElement[] = [];
    const baseZ = elementsRef.current.length;
    selectedIds.forEach((id, idx) => {
      const src = elementsRef.current.find((e) => e.id === id);
      if (src) {
        clones.push({
          ...src,
          id: makeId('el'),
          x: src.x + 28,
          y: src.y + 28,
          zIndex: baseZ + idx,
          name: `${src.name} Copy`,
        });
      }
    });
    const next = [...elementsRef.current, ...clones];
    commitElements(next, true);
    engineRef.current?.setSelection(clones.map((c) => c.id));
  }, [commitElements, readOnly, selectedIds]);

  const handleDeleteSelected = useCallback(() => {
    if (readOnly || selectedIds.length === 0) return;
    const next = elementsRef.current.filter(
      (e) => !selectedIds.includes(e.id) || e.locked,
    );
    commitElements(next, true);
    engineRef.current?.setSelection([]);
  }, [commitElements, readOnly, selectedIds]);

  const handleGroupToggle = useCallback(() => {
    if (readOnly || selectedIds.length < 2) return;
    const selected = elementsRef.current.filter((e) => selectedIds.includes(e.id));
    const hasGroup = selected.some((e) => Boolean(e.groupId));
    const newGroupId = hasGroup ? undefined : makeId('grp');
    const next = elementsRef.current.map((e) =>
      selectedIds.includes(e.id) ? { ...e, groupId: newGroupId } : e,
    );
    commitElements(next, true);
  }, [commitElements, readOnly, selectedIds]);

  const handleReorderLayer = useCallback(
    (id: string, dir: 'up' | 'down') => {
      const sorted = [...elementsRef.current].sort((a, b) => a.zIndex - b.zIndex);
      const idx = sorted.findIndex((e) => e.id === id);
      if (idx === -1) return;
      const swapIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (swapIdx < 0 || swapIdx >= sorted.length) return;
      const temp = sorted[idx];
      sorted[idx] = sorted[swapIdx];
      sorted[swapIdx] = temp;
      const reindexed = sorted.map((el, i) => ({ ...el, zIndex: i }));
      commitElements(reindexed, true);
    },
    [commitElements],
  );

  const placeImageOnCanvas = useCallback(
    async (imageUrl: string, title = 'Image', meta?: { moodItemId?: string; sourceBoardId?: string; caption?: string }) => {
      if (readOnly || !user) return;
      const center = engineRef.current?.getViewportCenterWorld() || { x: 240, y: 200 };
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 380;
          const scale = img.width > maxW ? maxW / img.width : 1;
          resolve({ w: Math.round(img.width * scale), h: Math.round(img.height * scale) });
        };
        img.onerror = () => resolve({ w: 280, h: 200 });
        img.src = imageUrl;
      });
      const el: CanvasElement = {
        id: makeId('el'),
        boardId,
        ownerId: user.uid,
        kind: 'image',
        name: title,
        x: center.x - dims.w / 2,
        y: center.y - dims.h / 2,
        width: dims.w,
        height: dims.h,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        zIndex: elementsRef.current.length,
        payload: {
          imageUrl,
          cornerRadius: 8,
          ...meta,
        },
      };
      const next = [...elementsRef.current, el];
      commitElements(next, true);
      engineRef.current?.setSelection([el.id]);
    },
    [boardId, commitElements, readOnly, user],
  );

  const handleImageFiles = async (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const url = await optimizeAndUploadImage(file);
        await placeImageOnCanvas(url, file.name.replace(/\.[^.]+$/, ''));
      } catch (err) {
        console.error('Image upload rejected:', err);
      }
    }
  };

  // Keyboard shortcuts (Undo, Redo, Copy, Paste, Delete, Duplicate, Tools)
  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        clipboardRef.current = elementsRef.current.filter((el) => selectedIds.includes(el.id));
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        if (clipboardRef.current.length > 0 && !readOnly) {
          const baseZ = elementsRef.current.length;
          const pasted = clipboardRef.current.map((src, i) => ({
            ...src,
            id: makeId('el'),
            x: src.x + 32,
            y: src.y + 32,
            zIndex: baseZ + i,
          }));
          commitElements([...elementsRef.current, ...pasted], true);
          engineRef.current?.setSelection(pasted.map((p) => p.id));
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        handleGroupToggle();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
        return;
      }

      if (!mod) {
        const keyMap: Record<string, ToolType> = {
          v: 'select',
          h: 'hand',
          p: 'pencil',
          b: 'brush',
          e: 'eraser',
          t: 'text',
          s: 'sticky',
          r: 'rect',
          o: 'circle',
          l: 'line',
          a: 'arrow',
          c: 'connector',
          f: 'frame',
          m: 'comment',
        };
        const mapped = keyMap[e.key.toLowerCase()];
        if (mapped) {
          handleSelectTool(mapped);
        } else if (e.key === '0') {
          engineRef.current?.centerCanvas();
        } else if (e.key === '1') {
          engineRef.current?.fitToElements();
        }
      }
    };

    const onPaste = async (e: ClipboardEvent) => {
      if (readOnly) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        await handleImageFiles(files);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    commitElements,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleGroupToggle,
    handleRedo,
    handleUndo,
    readOnly,
    selectedIds,
  ]);

  const handleBoardUpdate = async (patch: Partial<Board>) => {
    if (!board) return;
    const next = { ...board, ...patch };
    setBoard(next);
    await updateBoardMeta(board.id, patch);
  };

  const handleExport = (format: 'png' | 'svg' | 'pdf' | 'json') => {
    if (!board || !engineRef.current) return;
    const filename = board.title.replace(/[^a-z0-9_-]/gi, '_') || 'sketchboard';
    if (format === 'json') {
      exportBoardJson(board, { elements });
    } else if (format === 'svg') {
      const target =
        exportScope === 'selection' && selectedIds.length > 0
          ? elements.filter((e) => selectedIds.includes(e.id))
          : elements;
      exportSketchboardToSvg(target, board.canvasBg || '#111216', filename);
    } else if (format === 'png') {
      const url = engineRef.current.exportPng(exportScope, board.canvasBg || '#111216');
      if (url) exportDataUrlAsPng(url, filename);
    } else if (format === 'pdf') {
      const url = engineRef.current.exportPng(exportScope, board.canvasBg || '#111216');
      if (url) exportDataUrlAsPdf(url, filename, 1400, 900);
    }
    setShowExportMenu(false);
  };

  const openBridgeModal = async () => {
    const moodBoards = boards.filter((b) => !b.isDeleted && b.type === 'moodboard');
    setBridgeMoodBoards(moodBoards);
    if (moodBoards.length > 0) {
      const firstId = selectedBridgeBoardId || moodBoards[0].id;
      setSelectedBridgeBoardId(firstId);
      const items = await storageService.listMoodItems(firstId);
      setBridgeMoodItems(items);
    }
    setBridgeStatus('');
    setShowBridgeModal(true);
  };

  const openHistoryModal = async () => {
    const list = await storageService.listVersions(boardId);
    setVersions(list);
    setShowHistoryModal(true);
  };

  const handleSaveSnapshot = async () => {
    if (!user || !board) return;
    const ver: BoardVersion = {
      id: makeId('ver'),
      boardId: board.id,
      ownerId: user.uid,
      label: versionLabel.trim() || `Snapshot ${versions.length + 1}`,
      elementCount: elements.length,
      snapshot: { elements },
      createdAt: Date.now(),
    };
    await storageService.saveVersion(board.id, ver);
    setVersions((prev) => [ver, ...prev]);
    setVersionLabel('');
  };

  const handleAddComment = async (text: string, x = 220, y = 180) => {
    if (!user) return;
    const comment: BoardComment = {
      id: makeId('cmt'),
      boardId,
      authorId: user.uid,
      authorName: profile?.displayName || user.displayName || 'Creator',
      text,
      x,
      y,
      resolved: false,
      createdAt: Date.now(),
    };
    setComments((prev) => [comment, ...prev]);
    await storageService.addComment(boardId, comment);
    collabRef.current?.sendCommentAdd(comment);
  };

  const tools: Array<{
    id: ToolType;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
    { id: 'hand', label: 'Hand', shortcut: 'H', icon: Hand },
    { id: 'pencil', label: 'Pencil', shortcut: 'P', icon: Pencil },
    { id: 'brush', label: 'Brush', shortcut: 'B', icon: Brush },
    { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
    { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
    { id: 'sticky', label: 'Sticky Note', shortcut: 'S', icon: StickyNote },
    { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: Square },
    { id: 'circle', label: 'Circle', shortcut: 'O', icon: Circle },
    { id: 'triangle', label: 'Triangle', shortcut: '', icon: Triangle },
    { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
    { id: 'arrow', label: 'Arrow', shortcut: 'A', icon: ArrowRight },
    { id: 'connector', label: 'Connector', shortcut: 'C', icon: GitCommitHorizontal },
    { id: 'image', label: 'Image', shortcut: '', icon: ImageIcon },
    { id: 'frame', label: 'Frame', shortcut: 'F', icon: Frame },
    { id: 'comment', label: 'Comment', shortcut: 'M', icon: MessageSquarePlus },
  ];

  if (!board) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0D0E12] text-sm text-neutral-400">
        Loading Infinite Sketchboard...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F6F7] text-[#111216] dark:bg-[#0D0E12] dark:text-[#F4F5F7]">
      {/* Studio Top Bar */}
      <header className="z-30 flex h-13 shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-[#14161D]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={async () => {
              await flushAutosave();
              navigate('dashboard');
            }}
            title="Back to Dashboard"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <input
            type="text"
            disabled={readOnly}
            value={board.title}
            onChange={(e) => setBoard({ ...board, title: e.target.value })}
            onBlur={(e) => handleBoardUpdate({ title: e.target.value.trim() || 'Untitled Sketchboard' })}
            className="min-w-0 max-w-[220px] truncate rounded-md bg-transparent px-1.5 py-1 font-display text-sm font-semibold text-neutral-900 hover:bg-neutral-100 focus:bg-neutral-100 focus:outline-none dark:text-white dark:hover:bg-neutral-800 dark:focus:bg-neutral-800"
          />

          {readOnly ? (
            <span className="hidden sm:inline text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
              View only
            </span>
          ) : saveState === 'error' ? (
            <button
              type="button"
              onClick={() => {
                retryCountRef.current = 0;
                void flushAutosave();
              }}
              className="hidden sm:inline text-[11px] font-medium text-amber-500 hover:underline whitespace-nowrap"
            >
              Save failed · Retry
            </button>
          ) : (
            <span className="hidden sm:inline text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
              {saveState === 'saving'
                ? 'Saving...'
                : saveState === 'unsaved'
                ? 'Unsaved changes'
                : 'Saved'}
            </span>
          )}
        </div>

        {/* Center Undo/Redo & Quick Style */}
        <div className="hidden lg:flex items-center gap-2">
          <button
            type="button"
            disabled={readOnly || historyRef.current.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={readOnly || redoRef.current.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

          {/* Stroke Colors */}
          <div className="flex items-center gap-1">
            {STROKE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setStyle((s) => ({ ...s, stroke: c, textColor: c }))}
                className={`h-4.5 w-4.5 rounded-full border border-neutral-400/40 ${
                  style.stroke === c ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-[#14161D]' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <div className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

          <label className="flex items-center gap-1.5 text-[11px] text-neutral-500">
            <span>Size</span>
            <input
              type="range"
              min={1}
              max={18}
              value={style.strokeWidth}
              onChange={(e) => setStyle((s) => ({ ...s, strokeWidth: Number(e.target.value), brushSize: Number(e.target.value) }))}
              className="w-16 accent-indigo-600"
            />
          </label>

          <select
            value={style.strokeStyle}
            onChange={(e) => setStyle((s) => ({ ...s, strokeStyle: e.target.value as StrokeStyle }))}
            className="rounded-md border border-neutral-200 bg-transparent px-2 py-1 text-[11px] dark:border-neutral-800"
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>

          {activeTool === 'sticky' && (
            <div className="flex items-center gap-1 border-l border-neutral-200 pl-2 dark:border-neutral-800">
              {STICKY_COLORS.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setStyle((s) => ({ ...s, stickyColor: sc }))}
                  className={`h-4.5 w-4.5 rounded border border-neutral-400/30 ${
                    style.stickyColor === sc ? 'ring-2 ring-indigo-500' : ''
                  }`}
                  style={{ backgroundColor: sc }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {wsConnected && peers.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1 text-xs dark:border-neutral-800">
              <Users className="h-3.5 w-3.5 text-indigo-500" />
              <span className="tabular-nums">{peers.length + 1}</span>
            </div>
          )}

          <button
            type="button"
            onClick={openBridgeModal}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Moodboard</span>
          </button>

          <button
            type="button"
            onClick={openHistoryModal}
            title="Version history"
            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <History className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-neutral-200 bg-white p-3 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
                <div className="mb-2 text-[11px] font-medium text-neutral-500">Export Scope</div>
                <div className="mb-3 grid grid-cols-3 gap-1">
                  {(['board', 'viewport', 'selection'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setExportScope(sc)}
                      className={`rounded-md py-1 text-[11px] capitalize ${
                        exportScope === sc
                          ? 'bg-indigo-600 text-white'
                          : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 text-xs">
                  <button
                    type="button"
                    onClick={() => handleExport('png')}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span>PNG Image</span>
                    <span className="text-[10px] text-neutral-400">2x</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('svg')}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span>SVG Vector</span>
                    <span className="text-[10px] text-neutral-400">Scalable</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('pdf')}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span>PDF Document</span>
                    <span className="text-[10px] text-neutral-400">Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('json')}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span>INFINITY JSON</span>
                    <span className="text-[10px] text-neutral-400">Backup</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
            title="Toggle Inspector"
            className={`rounded-lg border p-1.5 ${
              showInspector
                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                : 'border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-300'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Hidden File Input for Image Upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            if (e.target.files) handleImageFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Canvas Viewport with Drag-and-Drop */}
        <div
          className="relative flex-1 overflow-hidden"
          style={{ backgroundColor: board.canvasBg || '#111216' }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (readOnly) return;
            if (e.dataTransfer.files?.length > 0) {
              handleImageFiles(e.dataTransfer.files);
            }
          }}
        >
          <div ref={containerRef} className="h-full w-full" />

          {/* Floating Left Toolbar */}
          <div className="absolute top-4 left-4 z-20 flex max-h-[calc(100%-90px)] flex-col gap-1 overflow-y-auto rounded-2xl border border-neutral-200/80 bg-white/95 p-1.5 shadow-lg backdrop-blur-md dark:border-neutral-800 dark:bg-[#16181F]/95">
            {tools.map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  disabled={readOnly && tool.id !== 'select' && tool.id !== 'hand'}
                  onClick={() => handleSelectTool(tool.id)}
                  title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}`}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors disabled:opacity-35 ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>

          {/* Bottom-Left Canvas Navigation HUD */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-xl border border-neutral-200/80 bg-white/95 p-1 shadow-md backdrop-blur-md dark:border-neutral-800 dark:bg-[#16181F]/95">
            <button
              type="button"
              onClick={() => engineRef.current?.setZoomPercent(zoomPercent - 15)}
              title="Zoom out"
              className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.centerCanvas()}
              title="Reset zoom to 100%"
              className="px-2 font-mono text-xs font-medium tabular-nums text-neutral-700 dark:text-neutral-200"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.setZoomPercent(zoomPercent + 15)}
              title="Zoom in"
              className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

            <button
              type="button"
              onClick={() => engineRef.current?.fitToElements()}
              title="Fit board to screen (1)"
              className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => engineRef.current?.fitToSelection()}
                title="Fit to selection"
                className="rounded-lg px-2 py-1 text-[11px] font-medium text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-400"
              >
                Fit Sel
              </button>
            )}
            <button
              type="button"
              disabled={readOnly}
              onClick={() => handleBoardUpdate({ gridEnabled: !board.gridEnabled })}
              title="Toggle grid"
              className={`rounded-lg p-1.5 ${
                board.gridEnabled
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-neutral-500'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Inline Text / Sticky Editor Overlay */}
          {editingTextEl && (
            <div
              className="absolute z-30 rounded-xl border border-indigo-500 bg-white p-3 shadow-2xl dark:bg-[#16181F]"
              style={{
                left: Math.max(16, Math.min(window.innerWidth - 360, editingTextEl.rect.x)),
                top: Math.max(16, Math.min(window.innerHeight - 280, editingTextEl.rect.y)),
                width: Math.max(240, Math.min(360, editingTextEl.rect.width)),
              }}
            >
              {editingTextEl.el.kind === 'sticky' && (
                <input
                  type="text"
                  value={editingTextEl.titleDraft}
                  onChange={(e) =>
                    setEditingTextEl((prev) => (prev ? { ...prev, titleDraft: e.target.value } : null))
                  }
                  placeholder="Sticky title"
                  className="mb-2 w-full rounded-lg border border-neutral-200 bg-transparent px-2.5 py-1.5 text-xs font-semibold focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                />
              )}
              <textarea
                autoFocus
                rows={4}
                value={editingTextEl.textDraft}
                onChange={(e) =>
                  setEditingTextEl((prev) => (prev ? { ...prev, textDraft: e.target.value } : null))
                }
                placeholder="Type your note or use lines for lists..."
                className="w-full rounded-lg border border-neutral-200 bg-transparent p-2.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
              />
              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTextEl(null)}
                  className="rounded-lg px-2.5 py-1 text-xs text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleUpdateElement(editingTextEl.el.id, {}, {
                      title: editingTextEl.titleDraft,
                      text: editingTextEl.textDraft,
                    });
                    setEditingTextEl(null);
                  }}
                  className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  Apply
                </button>
              </div>
            </div>
          )}

          {/* Pin Comment Modal */}
          {pendingCommentPos && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!pendingCommentText.trim()) return;
                  await handleAddComment(pendingCommentText.trim(), pendingCommentPos.x, pendingCommentPos.y);
                  setPendingCommentPos(null);
                }}
                className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]"
              >
                <h3 className="font-display text-sm font-semibold">Pin Comment</h3>
                <textarea
                  autoFocus
                  rows={3}
                  value={pendingCommentText}
                  onChange={(e) => setPendingCommentText(e.target.value)}
                  placeholder="Write feedback at this location..."
                  className="mt-3 w-full rounded-xl border border-neutral-200 bg-transparent p-2.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                />
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingCommentPos(null)}
                    className="rounded-lg px-3 py-1.5 text-xs text-neutral-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    Add Pin
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Right Inspector (drawer overlay on small screens, docked on lg+) */}
        {showInspector && (
          <div className="fixed inset-y-13 right-0 z-30 flex lg:static lg:inset-auto">
            <InspectorPanel
              board={board}
              elements={elements}
              selectedIds={selectedIds}
              comments={comments}
              readOnly={readOnly}
              onUpdateElement={handleUpdateElement}
              onSelectIds={(ids) => engineRef.current?.setSelection(ids)}
              onReorderLayer={handleReorderLayer}
              onDuplicateSelected={handleDuplicateSelected}
              onDeleteSelected={handleDeleteSelected}
              onGroupToggle={handleGroupToggle}
              onUpdateBoard={handleBoardUpdate}
              onToggleCommentResolved={async (cid, resolved) => {
                setComments((prev) => prev.map((c) => (c.id === cid ? { ...c, resolved } : c)));
                await storageService.toggleCommentResolved(boardId, cid, resolved);
              }}
              onAddComment={(txt) => handleAddComment(txt)}
            />
          </div>
        )}
      </div>

      {/* Share & Collaborate Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
              Share & Collaborate
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Control link permissions and invite teammates to work live on this board.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Link Access
                </label>
                <select
                  disabled={board.ownerId !== user?.uid}
                  value={board.shareMode}
                  onChange={(e) => handleBoardUpdate({ shareMode: e.target.value as ShareMode })}
                  className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs dark:border-neutral-800 dark:bg-[#111216]"
                >
                  <option value="private">Private (Owner & invited collaborators)</option>
                  <option value="view">Anyone signed in with link can view</option>
                  <option value="edit">Anyone signed in with link can edit</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/?board=${board.id}&type=sketchboard`}
                  className="flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-[11px] dark:border-neutral-800 dark:bg-[#111216]"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `${window.location.origin}/?board=${board.id}&type=sketchboard`,
                    );
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
                >
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              {board.ownerId === user?.uid && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!inviteEmail.trim() || !user) return;
                    const collab: BoardCollaborator = {
                      uid: makeId('colb'),
                      email: inviteEmail.trim(),
                      displayName: inviteEmail.trim().split('@')[0],
                      role: inviteRole,
                      addedBy: user.uid,
                      createdAt: Date.now(),
                    };
                    await storageService.addCollaborator(board.id, collab);
                    setCollaborators((prev) => [...prev, collab]);
                    setInviteEmail('');
                  }}
                  className="flex items-center gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800"
                >
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="Invite by email..."
                    className="flex-1 rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'view' | 'edit')}
                    className="rounded-xl border border-neutral-200 bg-white px-2.5 py-2 text-xs dark:border-neutral-800 dark:bg-[#111216]"
                  >
                    <option value="edit">Can edit</option>
                    <option value="view">Can view</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                  >
                    Invite
                  </button>
                </form>
              )}

              {collaborators.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  {collaborators.map((c) => (
                    <div key={c.uid} className="flex items-center justify-between py-1">
                      <span className="truncate">{c.email}</span>
                      <span className="text-[11px] text-neutral-500">{c.role}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white dark:bg-white dark:text-neutral-900"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <h2 className="font-display text-lg font-semibold">Version History</h2>
            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Milestone label (e.g. Concept v2)"
                className="flex-1 rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
              />
              <button
                type="button"
                disabled={readOnly}
                onClick={handleSaveSnapshot}
                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
              >
                Save Snapshot
              </button>
            </div>

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {versions.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  No snapshots saved yet.
                </div>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-xl border border-neutral-200 p-3 text-xs dark:border-neutral-800"
                  >
                    <div>
                      <div className="font-medium">{v.label}</div>
                      <div className="text-[11px] text-neutral-500 tabular-nums">
                        {v.elementCount} objects · {new Date(v.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          if (v.snapshot.elements) {
                            commitElements(v.snapshot.elements, true);
                            setShowHistoryModal(false);
                          }
                        }}
                        className="rounded-lg border border-neutral-200 px-2.5 py-1 text-[11px] font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Moodboard & Cross-Board Bridge Modal */}
      {showBridgeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                Connect Sketchboard & Moodboards
              </h2>
              <div className="flex rounded-lg border border-neutral-200 p-0.5 text-xs dark:border-neutral-800">
                {(
                  [
                    { id: 'import', label: 'Place from Moodboard' },
                    { id: 'send', label: 'Send Sketch to Moodboard' },
                    { id: 'link', label: 'Linked Boards' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBridgeTab(t.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      bridgeTab === t.id ? 'bg-indigo-600 text-white' : 'text-neutral-500'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {bridgeMoodBoards.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-500">
                Create a Moodboard first to connect visual references with this Sketchboard.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-500">Target Moodboard</label>
                  <select
                    value={selectedBridgeBoardId}
                    onChange={async (e) => {
                      setSelectedBridgeBoardId(e.target.value);
                      const items = await storageService.listMoodItems(e.target.value);
                      setBridgeMoodItems(items);
                    }}
                    className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs dark:border-neutral-800 dark:bg-[#111216]"
                  >
                    {bridgeMoodBoards.map((mb) => (
                      <option key={mb.id} value={mb.id}>
                        {mb.title}
                      </option>
                    ))}
                  </select>
                </div>

                {bridgeTab === 'import' && (
                  <div className="grid max-h-72 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
                    {bridgeMoodItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={async () => {
                          await placeImageOnCanvas(item.imageUrl, item.title, {
                            moodItemId: item.id,
                            sourceBoardId: item.boardId,
                            caption: item.caption,
                          });
                          setBridgeStatus(`Placed "${item.title}" onto canvas.`);
                        }}
                        className="group overflow-hidden rounded-xl border border-neutral-200 text-left hover:border-indigo-500 dark:border-neutral-800"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="aspect-[4/3] w-full object-cover"
                        />
                        <div className="truncate p-2 text-[11px] font-medium">{item.title}</div>
                      </button>
                    ))}
                  </div>
                )}

                {bridgeTab === 'send' && (
                  <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Capture a crisp PNG snapshot of this Sketchboard and add it directly to the selected Moodboard's visual library.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!engineRef.current || !selectedBridgeBoardId) return;
                        const png = engineRef.current.exportPng('board', board.canvasBg || '#111216');
                        if (png) {
                          await sendSketchImageToMoodboard(png, `${board.title} Sketch`, selectedBridgeBoardId);
                          setBridgeStatus('Sketch snapshot sent to Moodboard!');
                        }
                      }}
                      className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      Send Sketch Snapshot to Moodboard
                    </button>
                  </div>
                )}

                {bridgeTab === 'link' && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!selectedBridgeBoardId) return;
                        await linkBoards(board.id, selectedBridgeBoardId);
                        setBoard((prev) =>
                          prev && !prev.linkedBoardIds.includes(selectedBridgeBoardId)
                            ? { ...prev, linkedBoardIds: [...prev.linkedBoardIds, selectedBridgeBoardId] }
                            : prev,
                        );
                        setBridgeStatus('Boards linked!');
                      }}
                      className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      Link Selected Moodboard
                    </button>
                    <div className="space-y-1.5">
                      {board.linkedBoardIds.map((lid) => {
                        const target = boards.find((b) => b.id === lid);
                        if (!target) return null;
                        return (
                          <div
                            key={lid}
                            className="flex items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-xs dark:border-neutral-800"
                          >
                            <span>{target.title}</span>
                            <button
                              type="button"
                              onClick={() => navigate(target.type, target.id)}
                              className="text-indigo-500 hover:underline"
                            >
                              Open Board
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {bridgeStatus && (
                  <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500">
                    {bridgeStatus}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowBridgeModal(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
