import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Crop,
  Download,
  FolderPlus,
  Grid2x2,
  Heart,
  ImagePlus,
  LayoutDashboard,
  Link2,
  Move,
  PanelRight,
  RotateCw,
  Search,
  Send,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  exportBoardJson,
  exportDataUrlAsPdf,
  exportDataUrlAsPng,
  exportMoodboardZip,
  renderMoodboardSheetDataUrl,
} from '../services/export/ExportService';
import { CollabClient } from '../services/realtime/CollabClient';
import { isSafeImageUrl } from '../lib/security';
import { makeId, optimizeAndUploadImage, storageService } from '../services/storage/StorageAdapter';
import { Board, BoardComment, MoodCollection, MoodItem, ShareMode } from '../types/infinity';

type MoodLayoutMode = 'freeform' | 'masonry' | 'grid';

export function MoodboardPage({ boardId }: { boardId: string }) {
  const {
    user,
    profile,
    boards,
    navigate,
    updateBoardMeta,
    sendMoodItemToSketchboard,
    linkBoards,
  } = useApp();

  const [board, setBoard] = useState<Board | null>(null);
  const [items, setItems] = useState<MoodItem[]>([]);
  const [collections, setCollections] = useState<MoodCollection[]>([]);
  const [comments, setComments] = useState<BoardComment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [layoutMode, setLayoutMode] = useState<MoodLayoutMode>('masonry');
  const [activeCollection, setActiveCollection] = useState<string>('All');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [activeTag, setActiveTag] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'order' | 'newest' | 'title'>('order');
  const [showInspector, setShowInspector] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'comments'>('properties');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');

  // Add via URL / Collection / Crop / Send / Share Modals
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [urlError, setUrlError] = useState('');
  const [showNewColModal, setShowNewColModal] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [cropTarget, setCropTarget] = useState<MoodItem | null>(null);
  const [cropDraft, setCropDraft] = useState({ x: 0, y: 0, width: 100, height: 100 });
  const [sendTargetItem, setSendTargetItem] = useState<MoodItem | null>(null);
  const [targetSketchId, setTargetSketchId] = useState('');
  const [sendFeedback, setSendFeedback] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');

  // Freeform pan/drag state
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const draggingRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const resizingRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const collabRef = useRef<CollabClient | null>(null);
  const itemsRef = useRef<MoodItem[]>([]);
  const pendingItemTimerRef = useRef<number | null>(null);
  const pendingItemRef = useRef<MoodItem | null>(null);
  const failedPersistRef = useRef<{ item: MoodItem; isNew: boolean } | null>(null);

  const readOnly = useMemo(() => {
    if (!board || !user) return true;
    if (board.ownerId === user.uid) return false;
    return board.shareMode !== 'edit';
  }, [board, user]);

  useEffect(() => {
    let active = true;
    async function load() {
      const [b, moodList, colList, cmtList] = await Promise.all([
        storageService.getBoard(boardId),
        storageService.listMoodItems(boardId),
        storageService.listCollections(boardId),
        storageService.listComments(boardId),
      ]);
      if (!active) return;
      if (b) setBoard(b);
      setItems(moodList);
      itemsRef.current = moodList;
      setCollections(colList);
      setComments(cmtList);
    }
    load();
    return () => {
      active = false;
    };
  }, [boardId]);

  useEffect(() => {
    const client = new CollabClient(profile?.displayName || user?.displayName || 'Creator');
    collabRef.current = client;
    const unsub = client.onEvent((ev) => {
      if (ev.type === 'mood:upsert') {
        setItems((prev) => {
          const exists = prev.some((m) => m.id === ev.item.id);
          return exists ? prev.map((m) => (m.id === ev.item.id ? ev.item : m)) : [...prev, ev.item];
        });
      } else if (ev.type === 'mood:delete') {
        setItems((prev) => prev.filter((m) => m.id !== ev.itemId));
      } else if (ev.type === 'comment:add') {
        setComments((prev) => (prev.some((c) => c.id === ev.comment.id) ? prev : [ev.comment, ...prev]));
      }
    });
    client.connect(boardId);
    return () => {
      unsub();
      client.disconnect();
    };
  }, [boardId, profile?.displayName, user?.displayName]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    items.forEach((m) => m.tags.forEach((t) => set.add(t)));
    return ['All', ...Array.from(set)];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        if (onlyFavorites && !item.isFavorite) return false;
        if (activeCollection !== 'All' && item.collectionName !== activeCollection) return false;
        if (activeTag !== 'All' && !item.tags.includes(activeTag)) return false;
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !item.caption.toLowerCase().includes(q) &&
          !item.description.toLowerCase().includes(q) &&
          !item.tags.some((t) => t.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'newest') return (b.createdAt || 0) - (a.createdAt || 0);
        return a.orderIndex - b.orderIndex;
      });
  }, [activeCollection, activeTag, items, onlyFavorites, searchQuery, sortBy]);

  const selectedItem = useMemo(
    () => items.find((m) => m.id === selectedId) || null,
    [items, selectedId],
  );

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const persistItem = useCallback(
    async (item: MoodItem, isNew = false) => {
      setSaveState('saving');
      setItems((prev) => {
        const exists = prev.some((m) => m.id === item.id);
        const next = exists ? prev.map((m) => (m.id === item.id ? item : m)) : [...prev, item];
        itemsRef.current = next;
        return next;
      });
      collabRef.current?.sendMoodUpsert(item);
      try {
        await storageService.upsertMoodItem(boardId, item, isNew);
        if (board && isNew) {
          await updateBoardMeta(boardId, {
            elementCount: itemsRef.current.length,
            thumbnailUrl: board.thumbnailUrl || item.imageUrl,
          });
        }
        failedPersistRef.current = null;
        setSaveState('saved');
      } catch (err) {
        console.error('MoodItem save error:', err);
        failedPersistRef.current = { item, isNew };
        setSaveState('error');
      }
    },
    [board, boardId, updateBoardMeta],
  );

  const flushPendingItemSave = useCallback(async () => {
    if (pendingItemTimerRef.current !== null) {
      window.clearTimeout(pendingItemTimerRef.current);
      pendingItemTimerRef.current = null;
    }
    const pending = pendingItemRef.current;
    if (pending) {
      pendingItemRef.current = null;
      await persistItem(pending, false);
    } else if (failedPersistRef.current) {
      const { item, isNew } = failedPersistRef.current;
      await persistItem(item, isNew);
    }
  }, [persistItem]);

  useEffect(() => {
    const onOnline = () => {
      if (pendingItemRef.current || failedPersistRef.current) {
        void flushPendingItemSave();
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (pendingItemTimerRef.current !== null) {
        window.clearTimeout(pendingItemTimerRef.current);
      }
      if (pendingItemRef.current) {
        void persistItem(pendingItemRef.current, false);
      }
    };
  }, [flushPendingItemSave, persistItem]);

  const handleUpdateItem = useCallback(
    async (id: string, patch: Partial<MoodItem>, debounce = false) => {
      const target = itemsRef.current.find((m) => m.id === id);
      if (!target || readOnly) return;
      const updated = { ...target, ...patch, updatedAt: Date.now() };
      setItems((prev) => {
        const next = prev.map((m) => (m.id === id ? updated : m));
        itemsRef.current = next;
        return next;
      });

      if (debounce) {
        pendingItemRef.current = updated;
        setSaveState('saving');
        if (pendingItemTimerRef.current !== null) {
          window.clearTimeout(pendingItemTimerRef.current);
        }
        pendingItemTimerRef.current = window.setTimeout(() => {
          pendingItemTimerRef.current = null;
          const latest = pendingItemRef.current;
          pendingItemRef.current = null;
          if (latest) void persistItem(latest, false);
        }, 600);
        return;
      }

      await persistItem(updated, false);
    },
    [persistItem, readOnly],
  );

  const handleDeleteItem = useCallback(
    async (id: string) => {
      if (readOnly) return;
      setSaveState('saving');
      setItems((prev) => {
        const next = prev.filter((m) => m.id !== id);
        itemsRef.current = next;
        return next;
      });
      if (selectedId === id) setSelectedId(null);
      collabRef.current?.sendMoodDelete(id);
      try {
        await storageService.deleteMoodItem(boardId, id);
        await updateBoardMeta(boardId, { elementCount: itemsRef.current.length });
        setSaveState('saved');
      } catch (err) {
        console.error('Delete mood item error:', err);
        setSaveState('error');
      }
    },
    [boardId, readOnly, selectedId, updateBoardMeta],
  );

  const handleDuplicateItem = useCallback(
    async (item: MoodItem) => {
      if (readOnly || !user) return;
      const copy: MoodItem = {
        ...item,
        id: makeId('mood'),
        ownerId: user.uid,
        title: `${item.title} (Copy)`,
        x: item.x + 36,
        y: item.y + 36,
        orderIndex: itemsRef.current.length,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await persistItem(copy, true);
      setSelectedId(copy.id);
    },
    [persistItem, readOnly, user],
  );

  const addImageFromUrl = async (url: string, title: string) => {
    if (!user || readOnly) return;
    if (!isSafeImageUrl(url)) {
      throw new Error('Please enter a valid http:// or https:// image URL.');
    }
    const item: MoodItem = {
      id: makeId('mood'),
      boardId,
      ownerId: user.uid,
      imageUrl: url,
      title: title || 'Visual Reference',
      caption: '',
      description: '',
      tags: [],
      collectionName: activeCollection === 'All' ? 'All References' : activeCollection,
      isFavorite: false,
      x: 80 + (itemsRef.current.length % 4) * 60,
      y: 80 + Math.floor(itemsRef.current.length / 4) * 60,
      width: 300,
      height: 260,
      rotation: 0,
      opacity: 1,
      orderIndex: itemsRef.current.length,
    };
    await persistItem(item, true);
    setSelectedId(item.id);
  };

  const handleFiles = async (files: FileList | File[]) => {
    if (!user || readOnly) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const url = await optimizeAndUploadImage(file);
        await addImageFromUrl(url, file.name.replace(/\.[^.]+$/, ''));
      } catch (err) {
        console.error('Moodboard image upload failed:', err);
      }
    }
  };

  // Clipboard paste support
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (readOnly) return;
      const list = e.clipboardData?.items;
      if (!list) return;
      const files: File[] = [];
      for (const entry of Array.from(list)) {
        if (entry.type.startsWith('image/')) {
          const f = entry.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        await handleFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  // Freeform pointer move/up handlers (uses itemsRef so listeners stay stable across drag frames)
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (draggingRef.current) {
        const d = draggingRef.current;
        const dx = (e.clientX - d.startX) / zoom;
        const dy = (e.clientY - d.startY) / zoom;
        setItems((prev) => {
          const next = prev.map((m) =>
            m.id === d.id ? { ...m, x: Math.round(d.origX + dx), y: Math.round(d.origY + dy) } : m,
          );
          itemsRef.current = next;
          return next;
        });
      } else if (resizingRef.current) {
        const r = resizingRef.current;
        const dx = (e.clientX - r.startX) / zoom;
        const dy = (e.clientY - r.startY) / zoom;
        setItems((prev) => {
          const next = prev.map((m) =>
            m.id === r.id
              ? { ...m, width: Math.max(120, Math.round(r.origW + dx)), height: Math.max(100, Math.round(r.origH + dy)) }
              : m,
          );
          itemsRef.current = next;
          return next;
        });
      }
    };
    const onUp = () => {
      if (draggingRef.current) {
        const id = draggingRef.current.id;
        draggingRef.current = null;
        const item = itemsRef.current.find((m) => m.id === id);
        if (item) void persistItem(item, false);
      }
      if (resizingRef.current) {
        const id = resizingRef.current.id;
        resizingRef.current = null;
        const item = itemsRef.current.find((m) => m.id === id);
        if (item) void persistItem(item, false);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [persistItem, zoom]);

  const handleExport = async (format: 'png' | 'pdf' | 'zip' | 'json') => {
    if (!board) return;
    setShowExportMenu(false);
    const filename = board.title.replace(/[^a-z0-9_-]/gi, '_') || 'moodboard';
    if (format === 'json') {
      exportBoardJson(board, { moodItems: items });
    } else if (format === 'zip') {
      await exportMoodboardZip(filteredItems, board.title);
    } else {
      const sheet = await renderMoodboardSheetDataUrl(
        filteredItems,
        board.title,
        document.documentElement.classList.contains('dark'),
      );
      if (format === 'png') exportDataUrlAsPng(sheet.dataUrl, filename);
      else exportDataUrlAsPdf(sheet.dataUrl, filename, sheet.width, sheet.height);
    }
  };

  const sketchBoards = boards.filter((b) => !b.isDeleted && b.type === 'sketchboard');

  if (!board) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0D0E12] text-sm text-neutral-400">
        Loading Visual Moodboard...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F6F7] text-[#111216] dark:bg-[#0D0E12] dark:text-[#F4F5F7]">
      {/* Header */}
      <header className="z-30 flex h-13 shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-[#14161D]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={async () => {
              await flushPendingItemSave();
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
            onBlur={(e) => updateBoardMeta(board.id, { title: e.target.value.trim() || 'Untitled Moodboard' })}
            className="min-w-0 max-w-[220px] truncate rounded-md bg-transparent px-1.5 py-1 font-display text-sm font-semibold focus:bg-neutral-100 focus:outline-none dark:focus:bg-neutral-800"
          />
          {saveState === 'error' ? (
            <button
              type="button"
              onClick={() => void flushPendingItemSave()}
              className="hidden sm:inline text-[11px] font-medium text-amber-500 hover:underline whitespace-nowrap"
            >
              Save failed · Retry
            </button>
          ) : (
            <span className="hidden sm:inline text-[11px] text-neutral-500 whitespace-nowrap">
              {saveState === 'saving' ? 'Saving...' : 'Saved'}
            </span>
          )}
        </div>

        {/* Layout Mode Switcher */}
        <div className="flex items-center rounded-xl border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-800 dark:bg-[#0D0E12]">
          {(
            [
              { id: 'freeform', label: 'Freeform', icon: Move },
              { id: 'masonry', label: 'Masonry', icon: LayoutDashboard },
              { id: 'grid', label: 'Grid', icon: Grid2x2 },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = layoutMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setLayoutMode(mode.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{mode.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files) handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUrlModal(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800 whitespace-nowrap"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Add URL</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            title="Share board"
          >
            <Share2 className="h-4 w-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Export</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-neutral-200 bg-white p-2 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
                <button
                  type="button"
                  onClick={() => handleExport('png')}
                  className="flex w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  PNG Moodboard Sheet
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  className="flex w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  PDF Document
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('zip')}
                  className="flex w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Original Images ZIP
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json')}
                  className="flex w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  INFINITY JSON
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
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

      {/* Main 3-Column Moodboard Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Collections Sidebar */}
        <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-[#14161D] lg:flex">
          <div className="space-y-5 overflow-y-auto">
            <div>
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-[11px] font-medium text-neutral-500">Library</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveCollection('All');
                  setOnlyFavorites(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  activeCollection === 'All' && !onlyFavorites
                    ? 'bg-indigo-600/10 text-indigo-600 dark:text-indigo-400'
                    : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                }`}
              >
                <span>All References</span>
                <span className="font-mono text-[11px] tabular-nums">{items.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
                className={`mt-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  onlyFavorites
                    ? 'bg-indigo-600/10 text-indigo-600 dark:text-indigo-400'
                    : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                }`}
              >
                <span>Favorites</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {items.filter((m) => m.isFavorite).length}
                </span>
              </button>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-[11px] font-medium text-neutral-500">Collections</span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setShowNewColModal(true)}
                    title="New collection"
                    className="rounded p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-1">
                {collections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      setActiveCollection(col.name);
                      setOnlyFavorites(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                      activeCollection === col.name
                        ? 'bg-indigo-600/10 text-indigo-600 dark:text-indigo-400'
                        : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {items.filter((m) => m.collectionName === col.name).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-neutral-200 pt-3 text-[11px] text-neutral-500 dark:border-neutral-800">
            Drag & drop or paste images anywhere on the board.
          </div>
        </aside>

        {/* Center Moodboard Viewport */}
        <div
          className="flex min-w-0 flex-1 flex-col overflow-hidden"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!readOnly && e.dataTransfer.files?.length > 0) {
              handleFiles(e.dataTransfer.files);
            }
          }}
        >
          {/* Search & Tag Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-[#F6F6F7] px-5 py-2.5 dark:border-neutral-800 dark:bg-[#0D0E12]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search captions, tags..."
                  className="w-full rounded-lg border border-neutral-200 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800 dark:bg-[#15171E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {allTags.slice(0, 7).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(tag)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activeTag === tag
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-neutral-600 hover:bg-neutral-200/70 dark:bg-[#15171E] dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {tag === 'All' ? 'All tags' : `#${tag}`}
                  </button>
                ))}
              </div>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'order' | 'newest' | 'title')}
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-800 dark:bg-[#15171E]"
            >
              <option value="order">Custom order</option>
              <option value="newest">Newest first</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>

          {/* Layout Render Area */}
          {filteredItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <ImagePlus className="h-10 w-10 text-neutral-400" />
              <h3 className="mt-3 font-display text-base font-semibold">
                Add visual inspiration to this board
              </h3>
              <p className="mt-1 max-w-sm text-xs text-neutral-500">
                Upload photos, paste directly from your clipboard, drop files from your desktop, or import by URL.
              </p>
              {!readOnly && (
                <div className="mt-5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    Upload Images
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUrlModal(true)}
                    className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium dark:border-neutral-700"
                  >
                    Add from URL
                  </button>
                </div>
              )}
            </div>
          ) : layoutMode === 'freeform' ? (
            <div
              className="relative flex-1 overflow-hidden bg-[#ECEEF2] dark:bg-[#0B0C10]"
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  setZoom((z) => Math.max(0.3, Math.min(2.5, z - e.deltaY * 0.002)));
                } else {
                  setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
                }
              }}
            >
              <div
                className="absolute inset-0 origin-top-left"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                }}
              >
                {filteredItems.map((item) => {
                  const selected = selectedId === item.id;
                  return (
                    <div
                      key={item.id}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(item.id);
                        if (!readOnly) {
                          draggingRef.current = {
                            id: item.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: item.x,
                            origY: item.y,
                          };
                        }
                      }}
                      style={{
                        left: item.x,
                        top: item.y,
                        width: item.width,
                        height: item.height,
                        transform: `rotate(${item.rotation || 0}deg)`,
                        opacity: item.opacity ?? 1,
                      }}
                      className={`group absolute cursor-grab overflow-hidden rounded-xl bg-white shadow-lg transition-shadow active:cursor-grabbing dark:bg-[#16181F] ${
                        selected ? 'ring-2 ring-indigo-500' : 'ring-1 ring-black/10 dark:ring-white/10'
                      }`}
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="h-full w-full object-cover"
                        style={
                          item.crop
                            ? {
                                objectPosition: `${item.crop.x}% ${item.crop.y}%`,
                              }
                            : undefined
                        }
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <div className="truncate text-xs font-medium">{item.title}</div>
                      </div>
                      {!readOnly && selected && (
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            resizingRef.current = {
                              id: item.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              origW: item.width,
                              origH: item.height,
                            };
                          }}
                          className="absolute right-1 bottom-1 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-indigo-600"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-xl border border-neutral-200 bg-white/90 px-3 py-1.5 text-xs shadow dark:border-neutral-800 dark:bg-[#16181F]/90">
                <button type="button" onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}>
                  -
                </button>
                <span className="font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(2, z + 0.15))}>
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPan({ x: 0, y: 0 });
                    setZoom(1);
                  }}
                  className="ml-1 text-indigo-500 hover:underline"
                >
                  Reset
                </button>
              </div>
            </div>
          ) : layoutMode === 'masonry' ? (
            <div className="flex-1 overflow-y-auto p-6">
              <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 xl:columns-4">
                {filteredItems.map((item) => {
                  const selected = selectedId === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`group mb-5 break-inside-avoid overflow-hidden rounded-2xl border bg-white transition-all dark:bg-[#15171E] ${
                        selected
                          ? 'border-indigo-500 ring-1 ring-indigo-500'
                          : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700'
                      }`}
                    >
                      <div className="relative overflow-hidden">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full object-cover"
                          style={{ transform: `rotate(${item.rotation || 0}deg)` }}
                        />
                        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateItem(item.id, { isFavorite: !item.isFavorite });
                            }}
                            className="rounded-lg bg-black/60 p-1.5 text-white backdrop-blur-sm hover:bg-black/80"
                          >
                            <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-pink-500 text-pink-500' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSendTargetItem(item);
                              if (sketchBoards[0]) setTargetSketchId(sketchBoards[0].id);
                            }}
                            title="Send to Sketchboard"
                            className="rounded-lg bg-black/60 p-1.5 text-white backdrop-blur-sm hover:bg-black/80"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3.5">
                        <div className="truncate font-display text-sm font-semibold text-neutral-900 dark:text-white">
                          {item.title}
                        </div>
                        {item.caption && (
                          <p className="mt-1 line-clamp-2 text-xs text-neutral-500 dark:text-neutral-400">
                            {item.caption}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-400">
                          <span>{item.collectionName}</span>
                          {item.tags.length > 0 && (
                            <span className="truncate max-w-[120px]">
                              {item.tags.map((t) => `#${t}`).join(' ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredItems.map((item) => {
                  const selected = selectedId === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`group overflow-hidden rounded-2xl border bg-white dark:bg-[#15171E] ${
                        selected
                          ? 'border-indigo-500 ring-1 ring-indigo-500'
                          : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-neutral-100 dark:bg-[#0D0E12]">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUpdateItem(item.id, { isFavorite: !item.isFavorite });
                          }}
                          className="absolute top-2.5 right-2.5 rounded-lg bg-black/60 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-pink-500 text-pink-500' : ''}`} />
                        </button>
                      </div>
                      <div className="p-3.5">
                        <div className="truncate font-display text-sm font-semibold">{item.title}</div>
                        <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                          {item.collectionName}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Inspector (drawer overlay on small screens, docked on lg+) */}
        {showInspector && (
          <aside className="fixed inset-y-13 right-0 z-30 flex h-[calc(100%-3.25rem)] w-76 shrink-0 flex-col border-l border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-[#14161D] lg:static lg:h-full lg:shadow-none">
            <div className="grid grid-cols-2 border-b border-neutral-200 p-1.5 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setInspectorTab('properties')}
                className={`rounded-lg py-1.5 text-xs font-medium ${
                  inspectorTab === 'properties'
                    ? 'bg-indigo-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Properties
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('comments')}
                className={`rounded-lg py-1.5 text-xs font-medium ${
                  inspectorTab === 'comments'
                    ? 'bg-indigo-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Comments ({comments.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 text-xs">
              {inspectorTab === 'properties' ? (
                selectedItem ? (
                  <div className="space-y-4">
                    <div className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
                      <img
                        src={selectedItem.imageUrl}
                        alt={selectedItem.title}
                        referrerPolicy="no-referrer"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => {
                          setCropTarget(selectedItem);
                          setCropDraft(selectedItem.crop || { x: 50, y: 50, width: 100, height: 100 });
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 py-1.5 font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                      >
                        <Crop className="h-3.5 w-3.5" />
                        <span>Crop</span>
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          handleUpdateItem(selectedItem.id, {
                            rotation: ((selectedItem.rotation || 0) + 90) % 360,
                          })
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 py-1.5 font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>Rotate</span>
                      </button>
                    </div>

                    <div className="space-y-3">
                      <label className="block">
                        <span className="text-[11px] font-medium text-neutral-500">Title</span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={selectedItem.title}
                          onChange={(e) => handleUpdateItem(selectedItem.id, { title: e.target.value }, true)}
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                        />
                      </label>

                      <label className="block">
                        <span className="text-[11px] font-medium text-neutral-500">Caption</span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={selectedItem.caption}
                          onChange={(e) => handleUpdateItem(selectedItem.id, { caption: e.target.value }, true)}
                          placeholder="Short caption..."
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                        />
                      </label>

                      <label className="block">
                        <span className="text-[11px] font-medium text-neutral-500">Description</span>
                        <textarea
                          rows={2}
                          disabled={readOnly}
                          value={selectedItem.description}
                          onChange={(e) =>
                            handleUpdateItem(selectedItem.id, { description: e.target.value }, true)
                          }
                          placeholder="Reference notes..."
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent p-2 focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                        />
                      </label>

                      <label className="block">
                        <span className="text-[11px] font-medium text-neutral-500">
                          Tags (comma separated)
                        </span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={selectedItem.tags.join(', ')}
                          onChange={(e) =>
                            handleUpdateItem(
                              selectedItem.id,
                              {
                                tags: e.target.value
                                  .split(',')
                                  .map((t) => t.trim())
                                  .filter(Boolean),
                              },
                              true,
                            )
                          }
                          placeholder="architecture, stone, light"
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent px-2.5 py-1.5 focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                        />
                      </label>

                      <label className="block">
                        <span className="text-[11px] font-medium text-neutral-500">Collection</span>
                        <select
                          disabled={readOnly}
                          value={selectedItem.collectionName}
                          onChange={(e) =>
                            handleUpdateItem(selectedItem.id, { collectionName: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 dark:border-neutral-800 dark:bg-[#111216]"
                        >
                          <option value="All References">All References</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                        <label className="flex items-center justify-between rounded-lg border border-neutral-200 px-2 py-1.5 dark:border-neutral-800">
                          <span className="text-[10px] text-neutral-400">W</span>
                          <input
                            type="number"
                            disabled={readOnly}
                            value={Math.round(selectedItem.width)}
                            onChange={(e) =>
                              handleUpdateItem(selectedItem.id, { width: Math.max(80, Number(e.target.value) || 80) }, true)
                            }
                            className="w-14 bg-transparent text-right focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center justify-between rounded-lg border border-neutral-200 px-2 py-1.5 dark:border-neutral-800">
                          <span className="text-[10px] text-neutral-400">H</span>
                          <input
                            type="number"
                            disabled={readOnly}
                            value={Math.round(selectedItem.height)}
                            onChange={(e) =>
                              handleUpdateItem(selectedItem.id, { height: Math.max(80, Number(e.target.value) || 80) }, true)
                            }
                            className="w-14 bg-transparent text-right focus:outline-none"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                      <button
                        type="button"
                        onClick={() => {
                          setSendTargetItem(selectedItem);
                          if (sketchBoards[0]) setTargetSketchId(sketchBoards[0].id);
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-500"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Send to Sketchboard</span>
                      </button>

                      {!readOnly && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleDuplicateItem(selectedItem)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 py-1.5 hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>Duplicate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(selectedItem.id)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/30 py-1.5 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-neutral-500">
                    Select any reference image to edit its caption, tags, collection, crop, or send it to a Sketchboard.
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!commentDraft.trim() || !user) return;
                      const c: BoardComment = {
                        id: makeId('cmt'),
                        boardId,
                        authorId: user.uid,
                        authorName: profile?.displayName || user.displayName || 'Creator',
                        text: commentDraft.trim(),
                        x: 0,
                        y: 0,
                        resolved: false,
                        createdAt: Date.now(),
                      };
                      setComments((prev) => [c, ...prev]);
                      setCommentDraft('');
                      await storageService.addComment(boardId, c);
                      collabRef.current?.sendCommentAdd(c);
                    }}
                    className="space-y-2"
                  >
                    <textarea
                      rows={2}
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Leave feedback on this moodboard..."
                      className="w-full rounded-xl border border-neutral-200 bg-transparent p-2.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-indigo-600 py-1.5 font-medium text-white hover:bg-indigo-500"
                    >
                      Post Comment
                    </button>
                  </form>
                  <div className="space-y-2">
                    {comments.map((c) => (
                      <div key={c.id} className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                        <div className="font-medium text-neutral-900 dark:text-white">{c.authorName}</div>
                        <p className="mt-1 text-neutral-600 dark:text-neutral-300">{c.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add URL Modal */}
      {showUrlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setUrlError('');
              if (!urlInput.trim()) return;
              try {
                await addImageFromUrl(urlInput.trim(), urlTitle.trim() || 'Web Reference');
                setUrlInput('');
                setUrlTitle('');
                setShowUrlModal(false);
              } catch (err) {
                setUrlError(err instanceof Error ? err.message : 'Invalid image URL.');
              }
            }}
            className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]"
          >
            <h2 className="font-display text-lg font-semibold">Add Image by URL</h2>
            <div className="mt-4 space-y-3">
              <input
                type="url"
                required
                autoFocus
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlError('');
                }}
                placeholder="https://example.com/reference.jpg"
                className="w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
              />
              <input
                type="text"
                value={urlTitle}
                onChange={(e) => setUrlTitle(e.target.value)}
                placeholder="Reference title"
                className="w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
              />
              {urlError && <p className="text-xs text-red-500">{urlError}</p>}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setUrlError('');
                  setShowUrlModal(false);
                }}
                className="rounded-lg px-3.5 py-2 text-xs text-neutral-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Add Image
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Collection Modal */}
      {showNewColModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newColName.trim() || !user) return;
              const col: MoodCollection = {
                id: makeId('col'),
                boardId,
                ownerId: user.uid,
                name: newColName.trim(),
                description: '',
                color: '#6366F1',
              };
              setCollections((prev) => [...prev, col]);
              await storageService.saveCollection(boardId, col, true);
              setNewColName('');
              setShowNewColModal(false);
            }}
            className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]"
          >
            <h2 className="font-display text-base font-semibold">New Collection</h2>
            <input
              type="text"
              autoFocus
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g. Dream House, Travel Ideas"
              className="mt-3 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewColModal(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-neutral-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Crop Modal */}
      {cropTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <h2 className="font-display text-base font-semibold">Adjust Image Focal Crop</h2>
            <div className="mt-4 aspect-[4/3] overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
              <img
                src={cropTarget.imageUrl}
                alt={cropTarget.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                style={{ objectPosition: `${cropDraft.x}% ${cropDraft.y}%` }}
              />
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <label className="block">
                <span>Horizontal Focus ({cropDraft.x}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cropDraft.x}
                  onChange={(e) => setCropDraft((c) => ({ ...c, x: Number(e.target.value) }))}
                  className="w-full accent-indigo-600"
                />
              </label>
              <label className="block">
                <span>Vertical Focus ({cropDraft.y}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cropDraft.y}
                  onChange={(e) => setCropDraft((c) => ({ ...c, y: Number(e.target.value) }))}
                  className="w-full accent-indigo-600"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCropTarget(null)}
                className="rounded-lg px-3 py-1.5 text-xs text-neutral-500"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleUpdateItem(cropTarget.id, { crop: cropDraft });
                  setCropTarget(null);
                }}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white"
              >
                Apply Crop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send to Sketchboard Modal */}
      {sendTargetItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <h2 className="font-display text-base font-semibold">Send Image to Sketchboard</h2>
            <p className="mt-1 text-xs text-neutral-500">
              Place "{sendTargetItem.title}" onto a Sketchboard while keeping metadata linked.
            </p>
            {sketchBoards.length === 0 ? (
              <p className="mt-4 text-xs text-neutral-500">
                No Sketchboards found yet. Create one from your Dashboard first.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <select
                  value={targetSketchId}
                  onChange={(e) => setTargetSketchId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs dark:border-neutral-800 dark:bg-[#111216]"
                >
                  {sketchBoards.map((sb) => (
                    <option key={sb.id} value={sb.id}>
                      {sb.title}
                    </option>
                  ))}
                </select>
                {sendFeedback && (
                  <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500">
                    {sendFeedback}
                  </div>
                )}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSendTargetItem(null);
                  setSendFeedback('');
                }}
                className="rounded-lg px-3.5 py-2 text-xs text-neutral-500"
              >
                Close
              </button>
              {sketchBoards.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await sendMoodItemToSketchboard(sendTargetItem, targetSketchId);
                      await linkBoards(board.id, targetSketchId);
                      setSendFeedback('Image placed on Sketchboard!');
                    }}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    Send Image
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('sketchboard', targetSketchId)}
                    className="rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium dark:border-neutral-700"
                  >
                    Open Board
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <h2 className="font-display text-lg font-semibold">Share Moodboard</h2>
            <div className="mt-4 space-y-4">
              <select
                disabled={board.ownerId !== user?.uid}
                value={board.shareMode}
                onChange={(e) => {
                  const mode = e.target.value as ShareMode;
                  setBoard({ ...board, shareMode: mode });
                  updateBoardMeta(board.id, { shareMode: mode });
                }}
                className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs dark:border-neutral-800 dark:bg-[#111216]"
              >
                <option value="private">Private</option>
                <option value="view">Anyone signed in with link can view</option>
                <option value="edit">Anyone signed in with link can edit</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/?board=${board.id}&type=moodboard`}
                  className="flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-[11px] dark:border-neutral-800 dark:bg-[#111216]"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `${window.location.origin}/?board=${board.id}&type=moodboard`,
                    );
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white"
                >
                  {copiedLink ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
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
    </div>
  );
}
