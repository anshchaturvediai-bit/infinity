import React, { useState } from 'react';
import { FolderPlus, Image as ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../contexts/AppContext';

const WORKSPACE_COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];

export function WorkspacesPage() {
  const { workspaces, boards, createWorkspace, deleteWorkspace, createBoard, navigate } = useApp();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState(WORKSPACE_COLORS[0]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createWorkspace(name, desc, color);
    setName('');
    setDesc('');
    setShowCreate(false);
  };

  return (
    <AppShell
      title="My Workspaces"
      breadcrumb="INFINITY / Workspaces"
      actions={
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          <span>New Workspace</span>
        </button>
      }
    >
      <div className="mx-auto max-w-[1200px] space-y-6">
        {workspaces.map((ws) => {
          const wsBoards = boards.filter((b) => !b.isDeleted && b.workspaceId === ws.id);
          return (
            <section
              key={ws.id}
              className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className="mt-1 h-3.5 w-3.5 rounded-sm shrink-0"
                    style={{ backgroundColor: ws.color }}
                  />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
                      {ws.name}
                    </h2>
                    {ws.description && (
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        {ws.description}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                      {wsBoards.length} active boards
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const b = await createBoard({
                        title: `${ws.name} Sketch`,
                        type: 'sketchboard',
                        workspaceId: ws.id,
                      });
                      if (b) navigate('sketchboard', b.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Sketchboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const b = await createBoard({
                        title: `${ws.name} Moodboard`,
                        type: 'moodboard',
                        workspaceId: ws.id,
                      });
                      if (b) navigate('moodboard', b.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Moodboard</span>
                  </button>
                  {workspaces.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteWorkspace(ws.id)}
                      title="Delete workspace"
                      className="rounded-lg p-1.5 text-neutral-400 hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {wsBoards.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {wsBoards.map((board) => (
                    <button
                      key={board.id}
                      type="button"
                      onClick={() => navigate(board.type, board.id)}
                      className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-left transition-colors hover:border-indigo-500/50 dark:border-neutral-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                          {board.type === 'sketchboard' ? (
                            <Pencil className="h-3.5 w-3.5" />
                          ) : (
                            <ImageIcon className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-neutral-900 dark:text-white">
                            {board.title}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {board.type === 'sketchboard' ? 'Sketchboard' : 'Moodboard'}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]"
          >
            <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
              Create Workspace
            </h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Workspace Name
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Architecture Thesis"
                  className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Description
                </label>
                <input
                  type="text"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Optional notes about this space"
                  className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-transparent px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Color Marker
                </label>
                <div className="mt-2 flex items-center gap-2.5">
                  {WORKSPACE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-6 w-6 rounded-full ${color === c ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-[#16181F]' : ''}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Create Workspace
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
