import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Eraser,
  Hand,
  MousePointer2,
  Pencil,
  RotateCcw,
  Square,
  StickyNote,
} from 'lucide-react';
import { InfinityLogo, ThemeToggleButton } from '../components/BrandMark';
import { useApp } from '../contexts/AppContext';
import { BUILT_IN_TEMPLATES, GENERATED_IMAGES } from '../data/templates';
import { SketchEngine } from '../engine/SketchEngine';
import { CanvasElement, ToolType } from '../types/infinity';

const PREVIEW_INITIAL_ELEMENTS: CanvasElement[] = [
  {
    id: 'prev_frame',
    boardId: 'preview',
    ownerId: 'demo',
    kind: 'frame',
    name: 'Studio Concept',
    x: 40,
    y: 40,
    width: 460,
    height: 290,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 0,
    payload: {
      stroke: '#6366F1',
      strokeWidth: 1.5,
      fill: 'rgba(99,102,241,0.04)',
      cornerRadius: 12,
      title: '01. Live Interactive Canvas',
    },
  },
  {
    id: 'prev_sticky_1',
    boardId: 'preview',
    ownerId: 'demo',
    kind: 'sticky',
    name: 'Note 1',
    x: 68,
    y: 80,
    width: 190,
    height: 120,
    rotation: -1.5,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 1,
    payload: {
      fill: '#FEF08A',
      textColor: '#111827',
      title: 'Drag or Sketch',
      text: 'Pick Pencil or Sticky Note above to test the engine live.',
    },
  },
  {
    id: 'prev_img',
    boardId: 'preview',
    ownerId: 'demo',
    kind: 'image',
    name: 'Pavilion',
    x: 280,
    y: 78,
    width: 195,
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
    id: 'prev_arrow',
    boardId: 'preview',
    ownerId: 'demo',
    kind: 'arrow',
    name: 'Arrow',
    x: 245,
    y: 255,
    width: 110,
    height: 10,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 3,
    payload: {
      points: [0, 0, 110, -25],
      stroke: '#818CF8',
      strokeWidth: 2.5,
    },
  },
  {
    id: 'prev_text',
    boardId: 'preview',
    ownerId: 'demo',
    kind: 'text',
    name: 'Caption',
    x: 68,
    y: 235,
    width: 170,
    height: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 4,
    payload: {
      text: 'Scroll to zoom.\nSpace + drag to pan.',
      fontSize: 13,
      textColor: '#9CA3AF',
    },
  },
];

const DEMO_TESTIMONIALS = [
  {
    quote:
      'Before moving our architectural reviews into INFINITY, floorplan markups lived in one drive and stone references in another. Now our team cuts critique prep time from 45 minutes to under 10.',
    name: 'Clara Lindqvist',
    role: 'Principal Architect, Nordhaus Studio (Demo Review)',
  },
  {
    quote:
      'Having an infinite sketchboard connected directly to tagged moodboard collections replaced three separate apps across our product and brand sprints.',
    name: 'Devon Takahashi',
    role: 'Design Systems Lead, Kestrel Labs (Demo Review)',
  },
  {
    quote:
      'I use it daily to map thesis chapters alongside archival photographs. Automatic saving and instant PNG/PDF exports keep every seminar deck effortless.',
    name: 'Nadia Okafor',
    role: 'Graduate Researcher & Writer (Demo Review)',
  },
];

const FAQS = [
  {
    q: 'How does INFINITY connect Sketchboards and Visual Moodboards?',
    a: 'Every Sketchboard and Moodboard can be linked directly. You can send any curated moodboard reference onto an infinite sketch canvas with one click, or capture a sketch snapshot straight into a moodboard collection while keeping source metadata intact.',
  },
  {
    q: 'Is my work saved automatically?',
    a: 'Yes. Changes to drawings, notes, moodboard layouts, and properties autosave seamlessly to your cloud workspace with clear Saving and Saved status indicators, plus manual version snapshots whenever you want a milestone.',
  },
  {
    q: 'Can I collaborate with teammates in real time?',
    a: 'Yes. Share any board with view-only or editing permissions, invite collaborators, leave pinned spatial comments, and see live cursor presence powered by WebSockets.',
  },
  {
    q: 'What export formats are supported?',
    a: 'Sketchboards export to PNG, SVG, PDF, and structured JSON across the entire board, current viewport, or selected objects. Moodboards export to presentation PNG sheets, PDF documents, and original image ZIP archives.',
  },
];

export function LandingPage() {
  const { user, navigate, resolvedTheme, toggleTheme } = useApp();
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SketchEngine | null>(null);
  const [previewTool, setPreviewTool] = useState<ToolType>('pencil');
  const [previewZoom, setPreviewZoom] = useState(100);
  const [previewElements, setPreviewElements] = useState<CanvasElement[]>(PREVIEW_INITIAL_ELEMENTS);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<'sketchboard' | 'moodboard' | 'inspector'>('sketchboard');

  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;

    const engine = new SketchEngine(
      el,
      {
        stroke: resolvedTheme === 'dark' ? '#F4F5F7' : '#111216',
        fill: 'rgba(99, 102, 241, 0.16)',
        strokeWidth: 2.5,
        brushSize: 5,
        opacity: 1,
        strokeStyle: 'solid',
        stickyColor: '#FEF08A',
        fontSize: 15,
        textColor: resolvedTheme === 'dark' ? '#F4F5F7' : '#111216',
      },
      {
        onElementsCommit: (next) => setPreviewElements(next),
        onSelectionChange: () => {},
        onZoomChange: (z) => setPreviewZoom(z),
        onCursorMove: () => {},
        onRequestTextEdit: () => {},
        onRequestCommentPin: () => {},
        onToolChange: (t) => setPreviewTool(t),
      },
    );
    engine.setContext('preview', 'demo', false);
    engine.setElements(PREVIEW_INITIAL_ELEMENTS);
    engine.setTool('pencil');
    engine.setGrid(true, 28, resolvedTheme);
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.setGrid(true, 28, resolvedTheme);
    engineRef.current.setStyle({
      stroke: resolvedTheme === 'dark' ? '#F4F5F7' : '#111216',
      fill: 'rgba(99, 102, 241, 0.16)',
      strokeWidth: 2.5,
      brushSize: 5,
      opacity: 1,
      strokeStyle: 'solid',
      stickyColor: '#FEF08A',
      fontSize: 15,
      textColor: resolvedTheme === 'dark' ? '#F4F5F7' : '#111216',
    });
  }, [resolvedTheme]);

  const handlePreviewTool = (t: ToolType) => {
    setPreviewTool(t);
    engineRef.current?.setTool(t);
  };

  const resetPreview = () => {
    setPreviewElements(PREVIEW_INITIAL_ELEMENTS);
    engineRef.current?.setElements(PREVIEW_INITIAL_ELEMENTS);
    engineRef.current?.centerCanvas();
  };

  const primaryAction = () => {
    if (user) navigate('dashboard');
    else navigate('auth');
  };

  return (
    <div className="min-h-screen bg-[#F6F6F7] text-[#111216] dark:bg-[#0D0E12] dark:text-[#F4F5F7]">
      {/* Strict 3-Zone Top Navigation Contract */}
      <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-[#F6F6F7]/90 backdrop-blur-md dark:border-neutral-800/80 dark:bg-[#0D0E12]/90">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('landing');
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <InfinityLogo size={26} />
            <span className="font-display text-lg font-semibold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0">
              INFINITY
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600 dark:text-neutral-400">
            <a href="#features" className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#templates" className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Templates
            </a>
            <a href="#faq" className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 whitespace-nowrap shrink-0"
            >
              <span>{user ? 'Open Workspace' : 'Start Creating Free'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main>
      {/* Hero Section */}
      <section className="mx-auto max-w-[1200px] px-6 pt-16 pb-14 md:pt-24 md:pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
            INFINITY · Think freely. Create endlessly.
          </p>
          <h1
            className="mt-4 font-display font-semibold tracking-tight text-neutral-900 dark:text-white [text-wrap:balance]"
            style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)', lineHeight: 1.08 }}
          >
            Your Ideas Deserve Infinite Space.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-neutral-600 dark:text-neutral-400 md:text-lg">
            Draw, organize, collect inspiration and bring your imagination to life on one unlimited creative canvas.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-500 whitespace-nowrap shrink-0"
            >
              <span>Start Creating Free</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <a
              href="/templates"
              onClick={(e) => {
                e.preventDefault();
                navigate('templates');
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#16181F] dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
            >
              <span>Explore Templates</span>
            </a>
          </div>
        </div>

        {/* Live Interactive Canvas Preview */}
        <div className="mt-12 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#14161C]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">Interactive Canvas Preview</span>
              <span aria-hidden="true">·</span>
              <span>{previewElements.length} objects</span>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-800 dark:bg-[#0D0E12]">
              {(
                [
                  { id: 'select', icon: MousePointer2, label: 'Select' },
                  { id: 'hand', icon: Hand, label: 'Pan' },
                  { id: 'pencil', icon: Pencil, label: 'Pencil' },
                  { id: 'rect', icon: Square, label: 'Rectangle' },
                  { id: 'sticky', icon: StickyNote, label: 'Sticky Note' },
                  { id: 'eraser', icon: Eraser, label: 'Eraser' },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = previewTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handlePreviewTool(t.id)}
                    title={t.label}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                {previewZoom}%
              </span>
              <button
                type="button"
                onClick={resetPreview}
                title="Reset preview canvas"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
          <div
            ref={previewContainerRef}
            className="h-[420px] w-full bg-[#F8F9FA] dark:bg-[#111216]"
          />
        </div>
      </section>

      {/* Feature Showcase — Asymmetric Bento Grid */}
      <section id="features" className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            Two spatial engines, unified in one calm studio.
          </h2>
          <p className="mt-3 text-base text-neutral-600 dark:text-neutral-400">
            Designed for architects, designers, writers, engineers, students, and everyday visual thinkers.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="aspect-[16/9] w-full overflow-hidden bg-neutral-900">
              <img
                src={GENERATED_IMAGES.heroStudio}
                alt="INFINITY Sketchboard creative workstation with architectural sketches and material swatches"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="p-6">
              <h3 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
                01. Infinite Sketchboard
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Zoom smoothly from 10% overview to 400% detail. Sketch with pressure-smooth pencil and brush strokes, structure ideas with frames, sticky notes, rich checklists, connectors, and manipulate multi-selected layers with precision handles.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="grid grid-cols-2 gap-1.5 p-2">
              <img
                src={GENERATED_IMAGES.interiorLiving}
                alt="Interior moodboard reference"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="aspect-[3/4] w-full rounded-lg object-cover"
              />
              <img
                src={GENERATED_IMAGES.ceramicCraft}
                alt="Ceramic craft reference"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="aspect-[3/4] w-full rounded-lg object-cover"
              />
            </div>
            <div className="p-6">
              <h3 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
                02. Visual Moodboard
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Collect visual references via drag-and-drop, clipboard paste, or URLs. Switch effortlessly between Freeform Canvas, Masonry, and Grid views with tags, captions, cropping, and collections.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
            <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
              03. Cross-Board Connections
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Send any moodboard photograph straight onto a sketchboard, capture a sketch directly into an inspiration collection, and link related boards side by side.
            </p>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-lg">
                <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
                  04. Real-Time Collaboration, Autosave & Export
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  Share view or edit links with live cursor presence, pinned comments, version history snapshots, and one-click export to PNG, SVG, PDF, or original image ZIP archives.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={primaryAction}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  Launch Studio
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Screenshots / Interactive Mode Switcher */}
      <section className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
              Built like native creative software.
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              Inspect every layer, adjust typography or stroke geometry, and switch canvas modes cleanly.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#15171E]">
            {(
              [
                { id: 'sketchboard', label: 'Sketchboard' },
                { id: 'moodboard', label: 'Moodboard' },
                { id: 'inspector', label: 'Inspector & Layers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveShowcaseTab(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeShowcaseTab === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]">
          {activeShowcaseTab === 'sketchboard' && (
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-5">
              <div className="lg:col-span-3 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
                <img
                  src={GENERATED_IMAGES.heroStudio}
                  alt="Infinite Sketchboard product view"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
              <div className="lg:col-span-2 space-y-4">
                <h3 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
                  Unrestricted Spatial Canvas
                </h3>
                <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  16 precision tools sit cleanly along a floating studio dock—freehand pencil, brush, eraser, shapes, arrows, connectors, frames, sticky notes, checklists, and comments—leaving 90% of your display open for thinking.
                </p>
                <div className="border-t border-neutral-200 pt-4 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  Supports 10%–400% zoom · Spacebar panning · Undo/Redo history · SVG/PNG/PDF export
                </div>
              </div>
            </div>
          )}

          {activeShowcaseTab === 'moodboard' && (
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-5">
              <div className="lg:col-span-3 grid grid-cols-3 gap-3">
                <img
                  src={GENERATED_IMAGES.archPavilion}
                  alt="Architecture reference"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full rounded-xl object-cover"
                />
                <img
                  src={GENERATED_IMAGES.fashionEditorial}
                  alt="Fashion silhouette reference"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-[3/4] w-full rounded-xl object-cover"
                />
                <img
                  src={GENERATED_IMAGES.industrialObject}
                  alt="Industrial object reference"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-square w-full rounded-xl object-cover"
                />
              </div>
              <div className="lg:col-span-2 space-y-4">
                <h3 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
                  Freeform, Masonry & Grid Modes
                </h3>
                <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  Replace messy desktop image folders with structured inspiration collections. Crop, rotate, caption, tag, favorite, and export original image ZIP archives anytime.
                </p>
                <div className="border-t border-neutral-200 pt-4 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  Clipboard paste · Drag-and-drop upload · URL import · Cross-board linking
                </div>
              </div>
            </div>
          )}

          {activeShowcaseTab === 'inspector' && (
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-5">
              <div className="lg:col-span-3 rounded-xl border border-neutral-200 bg-[#F6F6F7] p-6 dark:border-neutral-800 dark:bg-[#0D0E12]">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#16181F]">
                    <p className="font-medium text-neutral-900 dark:text-white">Properties Inspector</p>
                    <div className="mt-3 space-y-2 font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                      <div className="flex justify-between"><span>X / Y</span><span>120 / 80</span></div>
                      <div className="flex justify-between"><span>W / H</span><span>340 / 260</span></div>
                      <div className="flex justify-between"><span>Opacity</span><span>100%</span></div>
                      <div className="flex justify-between"><span>Radius</span><span>12px</span></div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#16181F]">
                    <p className="font-medium text-neutral-900 dark:text-white">Layers Stack</p>
                    <div className="mt-3 space-y-2 text-neutral-600 dark:text-neutral-400">
                      <div className="rounded bg-indigo-600/10 px-2 py-1 text-indigo-600 dark:text-indigo-400">01. Concept Frame</div>
                      <div className="px-2 py-1">02. Material Palette Sticky</div>
                      <div className="px-2 py-1">03. Pavilion Photo Ref</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-2 space-y-4">
                <h3 className="font-display text-xl font-semibold text-neutral-900 dark:text-white">
                  Context-Aware Properties & Layers
                </h3>
                <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  Switch between Properties, Layers, and Comments in the right-side inspector. Reorder, rename, lock, group, hide, or fine-tune exact dimensions, fills, borders, typography, and crops.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Example Templates Preview */}
      <section id="templates" className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
              Start fast with ready-to-adapt boards.
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              12 curated templates for brainstorming, wireframes, study planning, vision boards, and research.
            </p>
          </div>
          <a
            href="/templates"
            onClick={(e) => {
              e.preventDefault();
              navigate('templates');
            }}
            className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400 whitespace-nowrap"
          >
            Browse all 12 templates
          </a>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BUILT_IN_TEMPLATES.slice(0, 4).map((tpl) => (
            <a
              key={tpl.id}
              href="/templates"
              onClick={(e) => {
                e.preventDefault();
                navigate('templates');
              }}
              className="group rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-indigo-500/60 dark:border-neutral-800 dark:bg-[#15171E]"
            >
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {tpl.category} · {tpl.boardType === 'sketchboard' ? 'Sketchboard' : 'Moodboard'}
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-neutral-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                {tpl.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                {tpl.description}
              </p>
            </a>
          ))}
        </div>
      </section>

      {/* Testimonials (Clearly labeled Demo Content) */}
      <section className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="mb-8">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            How thinkers organize visual work.
          </h2>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Illustrative customer stories (demo content)
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {DEMO_TESTIMONIALS.map((t) => (
            <div
              key={t.name}
              className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#15171E]"
            >
              <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                "{t.quote}"
              </p>
              <div className="mt-6 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                <div className="text-sm font-medium text-neutral-900 dark:text-white">{t.name}</div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">{t.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-[900px] px-6 py-16">
        <h2 className="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
          Frequently asked questions
        </h2>
        <div className="mt-8 divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-5">
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left"
                  >
                    <span className="font-display text-base font-medium text-neutral-900 dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </h3>
                {isOpen && (
                  <p className="mt-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-6 py-10 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <InfinityLogo size={22} />
            <span className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
              INFINITY
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              Think freely. Create endlessly.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-neutral-500 dark:text-neutral-400">
            <a href="/about" onClick={(e) => { e.preventDefault(); navigate('about'); }} className="hover:text-neutral-900 dark:hover:text-white">
              About
            </a>
            <a href="/templates" onClick={(e) => { e.preventDefault(); navigate('templates'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Templates
            </a>
            <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('privacy'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Privacy Policy
            </a>
            <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('terms'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Terms of Service
            </a>
            <a href="/contact" onClick={(e) => { e.preventDefault(); navigate('contact'); }} className="hover:text-neutral-900 dark:hover:text-white">
              Contact
            </a>
            <a
              href="/auth"
              onClick={(e) => {
                e.preventDefault();
                primaryAction();
              }}
              className="hover:text-neutral-900 dark:hover:text-white"
            >
              Sign In
            </a>
            <ThemeToggleButton theme={resolvedTheme} onToggle={toggleTheme} />
          </div>
        </div>
      </footer>
    </div>
  );
}
