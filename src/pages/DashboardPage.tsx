import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  FileUp,
  FolderOpen,
  Grid2x2,
  Image as ImageIcon,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../contexts/AppContext';
import { BUILT_IN_TEMPLATES } from '../data/templates';
import { makeId, storageService } from '../services/storage/StorageAdapter';
import { Board, BoardType, CanvasElement, MoodItem } from '../types/infinity';

function formatRelative(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ms).toLocaleDateString();
}

export function DashboardPage() {
  const {
    user,
    profile,
    boards,
    workspaces,
    loadingData,
    navigate,
    createBoard,
    createBoardFromTemplate,
    updateBoardMeta,
    duplicateBoard,
    softDeleteBoard,
    restoreBoard,
    deleteBoardPermanently,
    refreshData,
  } = useApp();

  const [tab, setTab] = useState<'recent' | 'starred' | 'shared' | 'trash'>('recent');
  const [typeFilter, setTypeFilter] = useState<'all' | BoardType>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'type'>('updated');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState('');
  const [newBoardType, setNewBoardType] = useState<BoardType>('sketchboard');
  const [newBoardWs, setNewBoardWs] = useState('');
  const [creating, setCreating] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteBoard, setConfirmDeleteBoard] = useState<Board | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const filteredBoards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return boards
      .filter((b) => {
        if (tab === 'trash') return b.isDeleted;
        if (b.isDeleted) return false;
        if (tab === 'starred' && !b.isStarred) return false;
        if (tab === 'shared' && b.ownerId === user?.uid && b.shareMode === 'private') return false;
        if (typeFilter !== 'all' && b.type !== typeFilter) return false;
        if (q && !b.title.toLowerCase().includes(q) && !b.ownerName.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'type') return a.type.localeCompare(b.type);
        return b.updatedAt - a.updatedAt;
      });
  }, [boards, searchQuery, sortBy, tab, typeFilter, user?.uid]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const board = await createBoard({
        title: newBoardTitle || (newBoardType === 'sketchboard' ? 'Untitled Sketchboard' : 'Untitled Moodboard'),
        type: newBoardType,
        workspaceId: newBoardWs || workspaces[0]?.id || '',
      });
      setShowCreateModal(false);
      setNewBoardTitle('');
      if (board) {
        navigate(board.type, board.id);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.board || !parsed.board.type) return;
      const bType: BoardType = parsed.board.type === 'moodboard' ? 'moodboard' : 'sketchboard';
      const created = await createBoard({
        title: `${parsed.board.title || 'Imported Board'}`,
        type: bType,
      });
      if (!created) return;
      if (bType === 'sketchboard' && Array.isArray(parsed.elements)) {
        const elems: CanvasElement[] = parsed.elements.map((el: CanvasElement, idx: number) => ({
          ...el,
          id: makeId('el'),
          boardId: created.id,
          ownerId: user.uid,
          zIndex: idx,
        }));
        await storageService.replaceAllElements(created.id, user.uid, elems);
        await updateBoardMeta(created.id, { elementCount: elems.length });
      } else if (bType === 'moodboard' && Array.isArray(parsed.moodItems)) {
        const items: MoodItem[] = parsed.moodItems.map((m: MoodItem, idx: number) => ({
          ...m,
          id: makeId('mood'),
          boardId: created.id,
          ownerId: user.uid,
          orderIndex: idx,
        }));
        await Promise.all(items.map((m) => storageService.upsertMoodItem(created.id, m, true)));
        await updateBoardMeta(created.id, { elementCount: items.length });
      }
      await refreshData();
      navigate(created.type, created.id);
    } catch (err) {
      console.error('Failed to import board JSON:', err);
    } finally {
      e.target.value = '';
    }
  };

  const commitRename = async (boardId: string) => {
    if (renameValue.trim()) {
      await updateBoardMeta(boardId, { title: renameValue.trim() });
    }
    setRenamingId(null);
  };

  return (
    <AppShell
      title={`Welcome back, ${profile?.displayName || user?.displayName || 'Creator'}`}
      breadcrumb="INFINITY / Dashboard"
      actions={
        <div className="flex items-center gap-2.5">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#16181F] dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>Import Board</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewBoardType('sketchboard');
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create New Board</span>
          </button>
        </div>
      }
    >
      <div className="mx-auto max-w-[1280px] space-y-8">
        {/* Quick Create & Templates Strip */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              setNewBoardType('sketchboard');
              setShowCreateModal(true);
            }}
            className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-indigo-500/60 dark:border-neutral-800 dark:bg-[#15171E]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
              <Pencil className="h-4 w-4" />
            </div>
            <div className="mt-4">
              <div className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
                New Sketchboard
              </div>
              <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                Infinite canvas for drawing & notes
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setNewBoardType('moodboard');
              setShowCreateModal(true);
            }}
            className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-indigo-500/60 dark:border-neutral-800 dark:bg-[#15171E]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div className="mt-4">
              <div className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
                New Moodboard
              </div>
              <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                Visual gallery, masonry & collections
              </div>
            </div>
          </button>

          {BUILT_IN_TEMPLATES.slice(0, 2).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={async () => {
                const created = await createBoardFromTemplate(tpl);
                if (created) navigate(created.type, created.id);
              }}
              className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-indigo-500/60 dark:border-neutral-800 dark:bg-[#15171E]"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                  <Sparkles className="h-4 w-4" />
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Template</span>
              </div>
              <div className="mt-4">
                <div className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
                  {tpl.title}
                </div>
                <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {tpl.category}
                </div>
              </div>
            </button>
          ))}
        </section>

        {/* Filter, Search & View Controls */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#15171E]">
              {(
                [
                  { id: 'recent', label: 'Recent Boards' },
                  { id: 'starred', label: 'Starred' },
                  { id: 'shared', label: 'Shared' },
                  { id: 'trash', label: 'Trash' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64 sm:flex-initial">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search boards..."
                  className="w-full rounded-lg border border-neutral-200 bg-white py-2 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-indigo-500 focus:outline-none dark:border-neutral-800 dark:bg-[#15171E] dark:text-white"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | BoardType)}
                aria-label="Filter by board type"
                className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 focus:outline-none dark:border-neutral-800 dark:bg-[#15171E] dark:text-neutral-300"
              >
                <option value="all">All types</option>
                <option value="sketchboard">Sketchboards</option>
                <option value="moodboard">Moodboards</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'updated' | 'title' | 'type')}
                aria-label="Sort boards"
                className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 focus:outline-none dark:border-neutral-800 dark:bg-[#15171E] dark:text-neutral-300"
              >
                <option value="updated">Recently edited</option>
                <option value="title">Name A–Z</option>
                <option value="type">Board type</option>
              </select>

              <div className="flex items-center rounded-lg border border-neutral-200 bg-white p-0.5 dark:border-neutral-800 dark:bg-[#15171E]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid view"
                  className={`rounded-md p-1.5 ${
                    viewMode === 'grid'
                      ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  <Grid2x2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List view"
                  className={`rounded-md p-1.5 ${
                    viewMode === 'list'
                      ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {loadingData ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-56 animate-pulse rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15171E]"
                />
              ))}
            </div>
          ) : filteredBoards.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center dark:border-neutral-800 dark:bg-[#15171E]">
              <FolderOpen className="mx-auto h-8 w-8 text-neutral-400" />
              <h3 className="mt-3 font-display text-base font-semibold text-neutral-900 dark:text-white">
                {tab === 'trash' ? 'Trash is empty' : 'No boards match your view'}
              </h3>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {tab === 'trash'
                  ? 'Deleted boards appear here so you can recover or permanently remove them.'
                  : 'Create a new Sketchboard or Moodboard to start organizing your ideas.'}
              </p>
              {tab !== 'trash' && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create New Board</span>
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredBoards.map((board) => (
                <div
                  key={board.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition-colors hover:border-indigo-500/50 dark:border-neutral-800 dark:bg-[#15171E]"
                >
                  <button
                    type="button"
                    onClick={() => !board.isDeleted && navigate(board.type, board.id)}
                    className="relative aspect-[16/10] w-full overflow-hidden border-b border-neutral-200 bg-neutral-100 text-left dark:border-neutral-800 dark:bg-[#0F1116]"
                  >
                    {board.thumbnailUrl ? (
                      <img
                        src={board.thumbnailUrl}
                        alt={board.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-neutral-400">
                        {board.type === 'sketchboard' ? (
                          <Pencil className="h-6 w-6" />
                        ) : (
                          <ImageIcon className="h-6 w-6" />
                        )}
                        <span className="text-xs font-mono tabular-nums">
                          {board.elementCount} {board.type === 'sketchboard' ? 'objects' : 'items'}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        {renamingId === board.id ? (
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={() => commitRename(board.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(board.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            className="w-full rounded border border-indigo-500 bg-transparent px-1.5 py-0.5 text-sm font-medium focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => !board.isDeleted && navigate(board.type, board.id)}
                            className="truncate text-left font-display text-sm font-semibold text-neutral-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                          >
                            {board.title}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateBoardMeta(board.id, { isStarred: !board.isStarred })}
                          title={board.isStarred ? 'Unstar board' : 'Star board'}
                          className={`shrink-0 rounded p-1 ${
                            board.isStarred ? 'text-amber-500' : 'text-neutral-400 hover:text-neutral-600'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${board.isStarred ? 'fill-amber-500' : ''}`} />
                        </button>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                        <span>{board.type === 'sketchboard' ? 'Sketchboard' : 'Moodboard'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[110px]">{board.ownerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatRelative(board.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3 dark:border-neutral-800/80">
                      {board.isDeleted ? (
                        <div className="flex w-full items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => restoreBoard(board.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBoard(board)}
                            className="text-xs font-medium text-red-500 hover:underline"
                          >
                            Delete permanently
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => navigate(board.type, board.id)}
                            className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            Open board
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(board.id);
                                setRenameValue(board.title);
                              }}
                              title="Rename board"
                              className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateBoard(board)}
                              title="Duplicate board"
                              className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBoard(board)}
                              title="Delete board"
                              className="rounded p-1.5 text-neutral-500 hover:bg-red-500/10 hover:text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15171E]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Board Name</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Owner</th>
                    <th className="px-4 py-3 font-medium">Modified</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredBoards.map((board) => (
                    <tr key={board.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                      <td className="px-4 py-3 font-medium text-neutral-900 dark:text-white">
                        <button
                          type="button"
                          onClick={() => !board.isDeleted && navigate(board.type, board.id)}
                          className="hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          {board.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400">
                        {board.type === 'sketchboard' ? 'Sketchboard' : 'Moodboard'}
                      </td>
                      <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400">
                        {board.ownerName}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                        {formatRelative(board.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateBoardMeta(board.id, { isStarred: !board.isStarred })}
                            className={board.isStarred ? 'text-amber-500' : 'text-neutral-400'}
                          >
                            <Star className={`h-3.5 w-3.5 ${board.isStarred ? 'fill-amber-500' : ''}`} />
                          </button>
                          {board.isDeleted ? (
                            <button
                              type="button"
                              onClick={() => restoreBoard(board.id)}
                              className="text-indigo-600 dark:text-indigo-400"
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => duplicateBoard(board)}
                              className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                            >
                              Duplicate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBoard(board)}
                            className="text-red-500 hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Create New Board Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]"
          >
            <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
              Create New Board
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Board Title
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newBoardTitle}
                  onChange={(e) => setNewBoardTitle(e.target.value)}
                  placeholder={newBoardType === 'sketchboard' ? 'e.g. Architecture Floorplan' : 'e.g. Autumn Editorial Mood'}
                  className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-sm text-neutral-900 focus:border-indigo-500 focus:outline-none dark:border-neutral-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Workspace Mode
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewBoardType('sketchboard')}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      newBoardType === 'sketchboard'
                        ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">Sketchboard</div>
                    <div className="mt-0.5 text-[11px] opacity-80">Infinite drawing & notes</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewBoardType('moodboard')}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      newBoardType === 'moodboard'
                        ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">Moodboard</div>
                    <div className="mt-0.5 text-[11px] opacity-80">Visual inspiration gallery</div>
                  </button>
                </div>
              </div>

              {workspaces.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Workspace
                  </label>
                  <select
                    value={newBoardWs || workspaces[0].id}
                    onChange={(e) => setNewBoardWs(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none dark:border-neutral-800 dark:bg-[#111216] dark:text-white"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Board'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteBoard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
              {confirmDeleteBoard.isDeleted ? 'Permanently Delete Board?' : 'Move Board to Trash?'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {confirmDeleteBoard.isDeleted
                ? `"${confirmDeleteBoard.title}" will be permanently removed and cannot be recovered.`
                : `"${confirmDeleteBoard.title}" will be moved to Trash where you can restore it anytime.`}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteBoard(null)}
                className="rounded-lg px-3.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDeleteBoard;
                  setConfirmDeleteBoard(null);
                  if (target.isDeleted) await deleteBoardPermanently(target.id);
                  else await softDeleteBoard(target.id);
                }}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-500"
              >
                {confirmDeleteBoard.isDeleted ? 'Delete Forever' : 'Move to Trash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
