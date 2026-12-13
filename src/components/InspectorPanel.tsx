import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  Eye,
  EyeOff,
  Group,
  Italic,
  Lock,
  MessageSquare,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import {
  Board,
  BoardComment,
  CanvasElement,
  StrokeStyle,
  TextAlign,
  TextFormat,
} from '../types/infinity';

interface InspectorPanelProps {
  board: Board;
  elements: CanvasElement[];
  selectedIds: string[];
  comments: BoardComment[];
  readOnly: boolean;
  onUpdateElement: (id: string, patch: Partial<CanvasElement>, payloadPatch?: Partial<CanvasElement['payload']>) => void;
  onSelectIds: (ids: string[]) => void;
  onReorderLayer: (id: string, dir: 'up' | 'down') => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onGroupToggle: () => void;
  onUpdateBoard: (patch: Partial<Board>) => void;
  onToggleCommentResolved: (commentId: string, resolved: boolean) => void;
  onAddComment: (text: string) => void;
}

const COLOR_SWATCHES = [
  '#F4F5F7',
  '#111216',
  '#6366F1',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#FEF08A',
  '#BFDBFE',
  '#BBF7D0',
  '#E9D5FF',
];

export function InspectorPanel({
  board,
  elements,
  selectedIds,
  comments,
  readOnly,
  onUpdateElement,
  onSelectIds,
  onReorderLayer,
  onDuplicateSelected,
  onDeleteSelected,
  onGroupToggle,
  onUpdateBoard,
  onToggleCommentResolved,
  onAddComment,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<'properties' | 'layers' | 'comments'>('properties');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [layerNameDraft, setLayerNameDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState('');

  const selectedElements = elements.filter((e) => selectedIds.includes(e.id));
  const primary = selectedElements.length === 1 ? selectedElements[0] : null;
  const hasGroup = selectedElements.some((e) => Boolean(e.groupId));

  const sortedLayers = [...elements].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <aside className="flex h-full w-76 shrink-0 flex-col border-l border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#14161D]">
      {/* Tab Header */}
      <div className="grid grid-cols-3 border-b border-neutral-200 p-1.5 dark:border-neutral-800">
        {(
          [
            { id: 'properties', label: 'Properties' },
            { id: 'layers', label: `Layers (${elements.length})` },
            { id: 'comments', label: `Comments (${comments.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-indigo-600 text-white'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'properties' && (
          <div className="space-y-5 text-xs">
            {selectedElements.length === 0 ? (
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-xs font-semibold text-neutral-900 dark:text-white">
                    Canvas Settings
                  </h3>
                  <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                    Select any object on the canvas to inspect its geometry, fill, border, or typography.
                  </p>
                </div>

                <div className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                  <label className="block text-[11px] font-medium text-neutral-500">Canvas Theme</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['dark', 'light'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          onUpdateBoard({
                            canvasTheme: mode,
                            canvasBg: mode === 'dark' ? '#111216' : '#F8F9FA',
                          })
                        }
                        className={`rounded-lg border py-1.5 text-xs font-medium capitalize ${
                          board.canvasTheme === mode
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                            : 'border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-medium text-neutral-500">Background Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={readOnly}
                      value={board.canvasBg || '#111216'}
                      onChange={(e) => onUpdateBoard({ canvasBg: e.target.value })}
                      className="h-8 w-10 cursor-pointer rounded border border-neutral-200 bg-transparent dark:border-neutral-800"
                    />
                    <span className="font-mono text-xs text-neutral-600 dark:text-neutral-400">
                      {board.canvasBg}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-neutral-200 pt-4 dark:border-neutral-800">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">Show Grid</span>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => onUpdateBoard({ gridEnabled: !board.gridEnabled })}
                    className={`rounded-lg px-3 py-1 text-xs font-medium ${
                      board.gridEnabled
                        ? 'bg-indigo-600 text-white'
                        : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {board.gridEnabled ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-neutral-500">
                    <span>Grid Spacing</span>
                    <span className="font-mono tabular-nums">{board.gridSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={64}
                    step={8}
                    disabled={readOnly}
                    value={board.gridSize}
                    onChange={(e) => onUpdateBoard({ gridSize: Number(e.target.value) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>
            ) : selectedElements.length > 1 ? (
              <div className="space-y-4">
                <div className="font-display text-xs font-semibold text-neutral-900 dark:text-white">
                  {selectedElements.length} Objects Selected
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={onGroupToggle}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 py-2 font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                  >
                    {hasGroup ? <Ungroup className="h-3.5 w-3.5" /> : <Group className="h-3.5 w-3.5" />}
                    <span>{hasGroup ? 'Ungroup' : 'Group'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={onDuplicateSelected}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 py-2 font-medium hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={onDeleteSelected}
                    className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/30 py-2 font-medium text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Selected</span>
                  </button>
                </div>
              </div>
            ) : primary ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-neutral-900 dark:text-white">
                    {primary.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onUpdateElement(primary.id, { locked: !primary.locked })}
                      title={primary.locked ? 'Unlock' : 'Lock'}
                      className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      {primary.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={onDuplicateSelected}
                      title="Duplicate"
                      className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={onDeleteSelected}
                      title="Delete"
                      className="rounded p-1.5 text-neutral-500 hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Transform */}
                <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <div className="text-[11px] font-medium text-neutral-500">Position & Size</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    {(
                      [
                        { label: 'X', key: 'x', val: Math.round(primary.x) },
                        { label: 'Y', key: 'y', val: Math.round(primary.y) },
                        { label: 'W', key: 'width', val: Math.round(primary.width) },
                        { label: 'H', key: 'height', val: Math.round(primary.height) },
                      ] as const
                    ).map((field) => (
                      <label
                        key={field.key}
                        className="flex items-center justify-between rounded-lg border border-neutral-200 px-2.5 py-1.5 dark:border-neutral-800"
                      >
                        <span className="text-[10px] text-neutral-400">{field.label}</span>
                        <input
                          type="number"
                          disabled={readOnly || primary.locked}
                          value={field.val}
                          onChange={(e) =>
                            onUpdateElement(primary.id, {
                              [field.key]: Number(e.target.value),
                            })
                          }
                          className="w-16 bg-transparent text-right text-xs focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <label className="flex items-center justify-between rounded-lg border border-neutral-200 px-2.5 py-1.5 dark:border-neutral-800">
                      <span className="text-[10px] text-neutral-400">Rot</span>
                      <input
                        type="number"
                        disabled={readOnly || primary.locked}
                        value={Math.round(primary.rotation || 0)}
                        onChange={(e) => onUpdateElement(primary.id, { rotation: Number(e.target.value) })}
                        className="w-14 bg-transparent text-right text-xs focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-lg border border-neutral-200 px-2.5 py-1.5 dark:border-neutral-800">
                      <span className="text-[10px] text-neutral-400">Op%</span>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        disabled={readOnly || primary.locked}
                        value={Math.round((primary.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          onUpdateElement(primary.id, {
                            opacity: Math.max(0.1, Math.min(1, Number(e.target.value) / 100)),
                          })
                        }
                        className="w-14 bg-transparent text-right text-xs focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                {/* Shape / Stroke / Sticky Appearance */}
                {(primary.kind === 'rect' ||
                  primary.kind === 'circle' ||
                  primary.kind === 'triangle' ||
                  primary.kind === 'frame' ||
                  primary.kind === 'sticky' ||
                  primary.kind === 'freehand' ||
                  primary.kind === 'line' ||
                  primary.kind === 'arrow' ||
                  primary.kind === 'connector') && (
                  <div className="space-y-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <div className="text-[11px] font-medium text-neutral-500">Appearance</div>
                    {primary.kind !== 'freehand' &&
                      primary.kind !== 'line' &&
                      primary.kind !== 'arrow' &&
                      primary.kind !== 'connector' && (
                        <div>
                          <div className="mb-1.5 text-[11px] text-neutral-500">Fill Color</div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {COLOR_SWATCHES.map((c) => (
                              <button
                                key={c}
                                type="button"
                                disabled={readOnly}
                                onClick={() => onUpdateElement(primary.id, {}, { fill: c })}
                                className={`h-5 w-5 rounded border border-neutral-300 dark:border-neutral-700 ${
                                  primary.payload.fill === c ? 'ring-2 ring-indigo-500' : ''
                                }`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                            <input
                              type="color"
                              disabled={readOnly}
                              value={primary.payload.fill?.startsWith('#') ? primary.payload.fill : '#6366F1'}
                              onChange={(e) => onUpdateElement(primary.id, {}, { fill: e.target.value })}
                              className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                            />
                          </div>
                        </div>
                      )}

                    {primary.kind !== 'sticky' && (
                      <>
                        <div>
                          <div className="mb-1.5 text-[11px] text-neutral-500">Stroke Color</div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {COLOR_SWATCHES.slice(0, 8).map((c) => (
                              <button
                                key={c}
                                type="button"
                                disabled={readOnly}
                                onClick={() => onUpdateElement(primary.id, {}, { stroke: c })}
                                className={`h-5 w-5 rounded border border-neutral-300 dark:border-neutral-700 ${
                                  primary.payload.stroke === c ? 'ring-2 ring-indigo-500' : ''
                                }`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                            <input
                              type="color"
                              disabled={readOnly}
                              value={primary.payload.stroke?.startsWith('#') ? primary.payload.stroke : '#6366F1'}
                              onChange={(e) => onUpdateElement(primary.id, {}, { stroke: e.target.value })}
                              className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-neutral-500">
                            <span>Border Width</span>
                            <span className="font-mono tabular-nums">{primary.payload.strokeWidth ?? 2}px</span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={20}
                            disabled={readOnly}
                            value={primary.payload.strokeWidth ?? 2}
                            onChange={(e) =>
                              onUpdateElement(primary.id, {}, { strokeWidth: Number(e.target.value) })
                            }
                            className="w-full accent-indigo-600"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 text-[11px] text-neutral-500">Stroke Style</div>
                          <div className="grid grid-cols-3 gap-1">
                            {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={readOnly}
                                onClick={() => onUpdateElement(primary.id, {}, { strokeStyle: st })}
                                className={`rounded-md border py-1 text-[11px] capitalize ${
                                  (primary.payload.strokeStyle || 'solid') === st
                                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                    : 'border-neutral-200 dark:border-neutral-800'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    {(primary.kind === 'rect' || primary.kind === 'frame') && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-neutral-500">
                          <span>Corner Radius</span>
                          <span className="font-mono tabular-nums">{primary.payload.cornerRadius ?? 8}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={48}
                          disabled={readOnly}
                          value={primary.payload.cornerRadius ?? 8}
                          onChange={(e) =>
                            onUpdateElement(primary.id, {}, { cornerRadius: Number(e.target.value) })
                          }
                          className="w-full accent-indigo-600"
                        />
                      </div>
                    )}
                  </div>
                )}

                {primary.kind === 'image' && (
                  <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <div className="flex justify-between text-[11px] text-neutral-500">
                      <span>Corner Radius</span>
                      <span className="font-mono tabular-nums">{primary.payload.cornerRadius ?? 8}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      disabled={readOnly}
                      value={primary.payload.cornerRadius ?? 8}
                      onChange={(e) =>
                        onUpdateElement(primary.id, {}, { cornerRadius: Number(e.target.value) })
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}

                {/* Text Properties */}
                {primary.kind === 'text' && (
                  <div className="space-y-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <div className="text-[11px] font-medium text-neutral-500">Typography</div>
                    <select
                      disabled={readOnly}
                      value={primary.payload.textFormat || 'paragraph'}
                      onChange={(e) =>
                        onUpdateElement(primary.id, {}, { textFormat: e.target.value as TextFormat })
                      }
                      className="w-full rounded-lg border border-neutral-200 bg-transparent px-2.5 py-1.5 text-xs dark:border-neutral-800"
                    >
                      <option value="paragraph">Paragraph</option>
                      <option value="heading">Heading</option>
                      <option value="bullets">Bullet List</option>
                      <option value="numbered">Numbered List</option>
                      <option value="checklist">Checklist</option>
                    </select>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          onUpdateElement(primary.id, {}, {
                            fontWeight: primary.payload.fontWeight === 'bold' ? 'normal' : 'bold',
                          })
                        }
                        className={`rounded-md border p-1.5 ${
                          primary.payload.fontWeight === 'bold'
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                            : 'border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        <Bold className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          onUpdateElement(primary.id, {}, {
                            fontStyle: primary.payload.fontStyle === 'italic' ? 'normal' : 'italic',
                          })
                        }
                        className={`rounded-md border p-1.5 ${
                          primary.payload.fontStyle === 'italic'
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                            : 'border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        <Italic className="h-3.5 w-3.5" />
                      </button>
                      {(
                        [
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight },
                        ] as const
                      ).map((al) => {
                        const Icon = al.icon;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            disabled={readOnly}
                            onClick={() =>
                              onUpdateElement(primary.id, {}, { textAlign: al.id as TextAlign })
                            }
                            className={`rounded-md border p-1.5 ${
                              (primary.payload.textAlign || 'left') === al.id
                                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                                : 'border-neutral-200 dark:border-neutral-800'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-neutral-500">
                        <span>Font Size</span>
                        <span className="font-mono tabular-nums">{primary.payload.fontSize ?? 16}px</span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={64}
                        disabled={readOnly}
                        value={primary.payload.fontSize ?? 16}
                        onChange={(e) =>
                          onUpdateElement(primary.id, {}, { fontSize: Number(e.target.value) })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] text-neutral-500">Text Color</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {COLOR_SWATCHES.slice(0, 8).map((c) => (
                          <button
                            key={c}
                            type="button"
                            disabled={readOnly}
                            onClick={() => onUpdateElement(primary.id, {}, { textColor: c })}
                            className={`h-5 w-5 rounded border border-neutral-300 dark:border-neutral-700 ${
                              primary.payload.textColor === c ? 'ring-2 ring-indigo-500' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {primary.kind === 'image' && (
                  <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <div className="text-[11px] font-medium text-neutral-500">Image Metadata</div>
                    {primary.payload.caption && (
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {primary.payload.caption}
                      </p>
                    )}
                    <div className="text-[11px] text-neutral-500">
                      Aspect preserved · Drag corner handles to resize
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {tab === 'layers' && (
          <div className="space-y-1.5">
            {sortedLayers.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-500">
                No layers yet. Draw or add an object to begin.
              </div>
            ) : (
              sortedLayers.map((el) => {
                const isSelected = selectedIds.includes(el.id);
                return (
                  <div
                    key={el.id}
                    onClick={() => onSelectIds([el.id])}
                    className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      isSelected
                        ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {editingLayerId === el.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={layerNameDraft}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setLayerNameDraft(e.target.value)}
                          onBlur={() => {
                            if (layerNameDraft.trim()) {
                              onUpdateElement(el.id, { name: layerNameDraft.trim() });
                            }
                            setEditingLayerId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (layerNameDraft.trim()) {
                                onUpdateElement(el.id, { name: layerNameDraft.trim() });
                              }
                              setEditingLayerId(null);
                            }
                          }}
                          className="w-full rounded border border-indigo-500 bg-transparent px-1 py-0.5 text-xs focus:outline-none"
                        />
                      ) : (
                        <div
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!readOnly) {
                              setEditingLayerId(el.id);
                              setLayerNameDraft(el.name);
                            }
                          }}
                          className="truncate font-medium"
                        >
                          {el.name}
                        </div>
                      )}
                      <div className="text-[10px] text-neutral-400 capitalize">{el.kind}</div>
                    </div>

                    {!readOnly && (
                      <div
                        className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onReorderLayer(el.id, 'up')}
                          title="Bring forward"
                          className="rounded p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onReorderLayer(el.id, 'down')}
                          title="Send backward"
                          className="rounded p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateElement(el.id, { visible: !el.visible })}
                          title={el.visible ? 'Hide' : 'Show'}
                          className="rounded p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                        >
                          {el.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateElement(el.id, { locked: !el.locked })}
                          title={el.locked ? 'Unlock' : 'Lock'}
                          className="rounded p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                        >
                          {el.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'comments' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentDraft.trim()) return;
                onAddComment(commentDraft.trim());
                setCommentDraft('');
              }}
              className="space-y-2"
            >
              <textarea
                rows={2}
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Add a board comment or use the Comment tool to pin..."
                className="w-full rounded-xl border border-neutral-200 bg-transparent p-2.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-neutral-800"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Post Comment
              </button>
            </form>

            <div className="space-y-2.5">
              {comments.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  <MessageSquare className="mx-auto mb-2 h-5 w-5 opacity-60" />
                  No comments yet.
                </div>
              ) : (
                comments.map((c, idx) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 text-xs ${
                      c.resolved
                        ? 'border-neutral-200/60 opacity-60 dark:border-neutral-800/60'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-neutral-900 dark:text-white">
                        #{idx + 1} · {c.authorName}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleCommentResolved(c.id, !c.resolved)}
                        title={c.resolved ? 'Reopen' : 'Resolve'}
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        <Check className="h-3 w-3" />
                        <span>{c.resolved ? 'Resolved' : 'Resolve'}</span>
                      </button>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-neutral-600 dark:text-neutral-300">
                      {c.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
