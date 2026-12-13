import React, { useMemo, useState } from 'react';
import { ArrowLeft, Copy, Eye, Image as ImageIcon, Pencil, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../contexts/AppContext';
import { BUILT_IN_TEMPLATES, TEMPLATE_CATEGORIES } from '../data/templates';
import { TemplateDef } from '../types/infinity';

export function TemplatesPage() {
  const { user, navigate, createBoardFromTemplate } = useApp();
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [previewTpl, setPreviewTpl] = useState<TemplateDef | null>(null);
  const [cloningId, setCloningId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BUILT_IN_TEMPLATES.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !t.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, search]);

  const handleUseTemplate = async (tpl: TemplateDef) => {
    if (!user) {
      navigate('auth');
      return;
    }
    setCloningId(tpl.id);
    try {
      const board = await createBoardFromTemplate(tpl);
      if (board) navigate(board.type, board.id);
    } finally {
      setCloningId(null);
    }
  };

  return (
    <AppShell
      title="Templates Gallery"
      breadcrumb="INFINITY / Templates"
      actions={
        user ? (
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </button>
        ) : (
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('landing');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </a>
        )
      }
    >
      <div className="mx-auto max-w-[1280px] space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              className="w-full rounded-xl border border-neutral-200 bg-white py-2 pr-3 pl-8 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800 dark:bg-[#15171E]"
            />
          </div>
          <div className="text-xs text-neutral-500 tabular-nums">
            Showing {filtered.length} of {BUILT_IN_TEMPLATES.length} templates
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-neutral-600 hover:bg-neutral-100 dark:bg-[#15171E] dark:text-neutral-400 dark:hover:bg-neutral-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15171E]"
            >
              <div>
                <div className="aspect-[16/9] overflow-hidden border-b border-neutral-200 bg-[#0F1117] dark:border-neutral-800">
                  {tpl.previewImage ? (
                    <img
                      src={tpl.previewImage}
                      alt={tpl.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: tpl.accentColor }}
                      >
                        {tpl.boardType === 'sketchboard' ? (
                          <Pencil className="h-4 w-4" />
                        ) : (
                          <ImageIcon className="h-4 w-4" />
                        )}
                      </div>
                      <div className="text-xs font-medium text-neutral-300">
                        {tpl.elements ? `${tpl.elements.length} pre-built objects` : 'Curated layout'}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    {tpl.category} · {tpl.boardType === 'sketchboard' ? 'Sketchboard' : 'Moodboard'}
                  </div>
                  <h2 className="mt-1.5 font-display text-base font-semibold text-neutral-900 dark:text-white">
                    {tpl.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    {tpl.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-neutral-100 px-5 py-3.5 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setPreviewTpl(tpl)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  disabled={cloningId === tpl.id}
                  onClick={() => handleUseTemplate(tpl)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{cloningId === tpl.id ? 'Creating...' : 'Use Template'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preview Modal */}
      {previewTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#16181F]">
            <div className="text-xs text-neutral-500">
              {previewTpl.category} · {previewTpl.boardType}
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold text-neutral-900 dark:text-white">
              {previewTpl.title}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {previewTpl.description}
            </p>

            <div className="mt-4 rounded-xl border border-neutral-200 bg-[#F6F6F7] p-4 dark:border-neutral-800 dark:bg-[#0D0E12]">
              <div className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Included Structure
              </div>
              <ul className="mt-2 space-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                {previewTpl.elements?.map((e, i) => (
                  <li key={i}>
                    {e.name} ({e.kind})
                  </li>
                ))}
                {previewTpl.moodItems?.map((m, i) => (
                  <li key={i}>
                    {m.title} — {m.collectionName}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleUseTemplate(previewTpl)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Duplicate into Workspace
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
