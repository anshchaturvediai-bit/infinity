import Konva from 'konva';
import {
  BoardComment,
  CanvasElement,
  CollaboratorPresence,
  StrokeStyle,
  ThemeMode,
  ToolType,
} from '../types/infinity';

export interface SketchStyleState {
  stroke: string;
  fill: string;
  strokeWidth: number;
  brushSize: number;
  opacity: number;
  strokeStyle: StrokeStyle;
  stickyColor: string;
  fontSize: number;
  textColor: string;
}

export interface SketchEngineCallbacks {
  onElementsCommit: (elements: CanvasElement[], description?: string) => void;
  onSelectionChange: (ids: string[]) => void;
  onZoomChange: (zoomPercent: number) => void;
  onCursorMove: (x: number, y: number) => void;
  onRequestTextEdit: (element: CanvasElement, screenPos: { x: number; y: number; width: number; height: number }) => void;
  onRequestCommentPin: (worldX: number, worldY: number) => void;
  onToolChange?: (tool: ToolType) => void;
}

function getDash(style?: StrokeStyle, width = 2): number[] | undefined {
  if (style === 'dashed') return [width * 4, width * 3];
  if (style === 'dotted') return [width, width * 2.5];
  return undefined;
}

function formatTextContent(el: CanvasElement): string {
  const p = el.payload || {};
  const raw = p.text || '';
  const fmt = p.textFormat || 'paragraph';
  if (fmt === 'bullets') {
    return raw
      .split('\n')
      .map((line) => (line.trim() ? `• ${line.replace(/^•\s*/, '')}` : ''))
      .join('\n');
  }
  if (fmt === 'numbered') {
    return raw
      .split('\n')
      .map((line, i) => (line.trim() ? `${i + 1}. ${line.replace(/^\d+\.\s*/, '')}` : ''))
      .join('\n');
  }
  if (fmt === 'checklist') {
    return raw
      .split('\n')
      .map((line) => {
        if (!line.trim()) return '';
        if (line.startsWith('[x]') || line.startsWith('[X]')) return `☑ ${line.slice(3).trim()}`;
        if (line.startsWith('[ ]')) return `☐ ${line.slice(3).trim()}`;
        if (line.startsWith('☑') || line.startsWith('☐')) return line;
        return `☐ ${line}`;
      })
      .join('\n');
  }
  return raw;
}

export class SketchEngine {
  private container: HTMLDivElement;
  private stage: Konva.Stage;
  private gridLayer: Konva.Layer;
  private contentLayer: Konva.Layer;
  private overlayLayer: Konva.Layer;
  private presenceLayer: Konva.Layer;
  private transformer: Konva.Transformer;
  private selectionBox: Konva.Rect;

  private elements: CanvasElement[] = [];
  private selectedIds: string[] = [];
  private activeTool: ToolType = 'select';
  private style: SketchStyleState;
  private gridEnabled = true;
  private gridSize = 32;
  private canvasTheme: ThemeMode = 'dark';
  private readOnly = false;
  private boardId = '';
  private ownerId = '';

  private callbacks: SketchEngineCallbacks;
  private imageCache = new Map<string, HTMLImageElement>();
  private nodeMap = new Map<string, Konva.Group | Konva.Shape>();

  private isSpaceDown = false;
  private isPanning = false;
  private isDrawing = false;
  private isSelectingBox = false;
  private drawStart = { x: 0, y: 0 };
  private selectBoxStart = { x: 0, y: 0 };
  private activeDraftElement: CanvasElement | null = null;
  private erasedIdsInStroke = new Set<string>();
  private resizeObserver: ResizeObserver;

  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;

  constructor(
    container: HTMLDivElement,
    initialStyle: SketchStyleState,
    callbacks: SketchEngineCallbacks,
  ) {
    this.container = container;
    this.style = initialStyle;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    this.stage = new Konva.Stage({
      container,
      width,
      height,
    });

    this.gridLayer = new Konva.Layer({ listening: false });
    this.contentLayer = new Konva.Layer();
    this.overlayLayer = new Konva.Layer();
    this.presenceLayer = new Konva.Layer({ listening: false });

    this.stage.add(this.gridLayer);
    this.stage.add(this.contentLayer);
    this.stage.add(this.overlayLayer);
    this.stage.add(this.presenceLayer);

    this.transformer = new Konva.Transformer({
      borderStroke: '#6366F1',
      borderStrokeWidth: 1.5,
      anchorStroke: '#6366F1',
      anchorFill: '#FFFFFF',
      anchorSize: 9,
      anchorCornerRadius: 2,
      rotateAnchorOffset: 24,
      keepRatio: false,
      enabledAnchors: [
        'top-left',
        'top-center',
        'top-right',
        'middle-right',
        'bottom-right',
        'bottom-center',
        'bottom-left',
        'middle-left',
      ],
    });
    this.overlayLayer.add(this.transformer);

    this.selectionBox = new Konva.Rect({
      fill: 'rgba(99, 102, 241, 0.12)',
      stroke: '#6366F1',
      strokeWidth: 1,
      dash: [4, 4],
      visible: false,
      listening: false,
    });
    this.overlayLayer.add(this.selectionBox);

    this.bindStageEvents();

    this.keyDownHandler = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !this.isInputFocused()) {
        this.isSpaceDown = true;
        this.updateCursor();
      }
    };
    this.keyUpHandler = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        this.isSpaceDown = false;
        this.isPanning = false;
        this.stage.draggable(this.activeTool === 'hand');
        this.updateCursor();
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);

    this.resizeObserver = new ResizeObserver(() => {
      const w = Math.max(this.container.clientWidth, 200);
      const h = Math.max(this.container.clientHeight, 200);
      this.stage.width(w);
      this.stage.height(h);
      this.drawGrid();
    });
    this.resizeObserver.observe(this.container);

    this.drawGrid();
  }

  private isInputFocused(): boolean {
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || (active as HTMLElement).isContentEditable;
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    this.resizeObserver.disconnect();
    this.stage.destroy();
  }

  public setContext(boardId: string, ownerId: string, readOnly: boolean): void {
    this.boardId = boardId;
    this.ownerId = ownerId;
    this.readOnly = readOnly;
    this.transformer.visible(!readOnly);
  }

  public setTool(tool: ToolType): void {
    this.activeTool = tool;
    this.stage.draggable(tool === 'hand');
    if (tool !== 'select') {
      this.setSelection([]);
    }
    this.updateCursor();
  }

  public setStyle(style: SketchStyleState): void {
    this.style = style;
  }

  public setGrid(enabled: boolean, size: number, theme: ThemeMode): void {
    this.gridEnabled = enabled;
    this.gridSize = Math.max(8, size);
    this.canvasTheme = theme;
    this.drawGrid();
  }

  public setElements(elements: CanvasElement[]): void {
    this.elements = [...elements].sort((a, b) => a.zIndex - b.zIndex);
    this.renderElements();
    this.syncTransformer();
  }

  public setSelection(ids: string[]): void {
    this.selectedIds = ids;
    this.syncTransformer();
    this.callbacks.onSelectionChange(ids);
  }

  public getStage(): Konva.Stage {
    return this.stage;
  }

  public getZoomPercent(): number {
    return Math.round(this.stage.scaleX() * 100);
  }

  public setZoomPercent(percent: number): void {
    const clamped = Math.max(10, Math.min(400, percent));
    const scale = clamped / 100;
    const oldScale = this.stage.scaleX();
    const center = { x: this.stage.width() / 2, y: this.stage.height() / 2 };
    const mousePointTo = {
      x: (center.x - this.stage.x()) / oldScale,
      y: (center.y - this.stage.y()) / oldScale,
    };
    this.stage.scale({ x: scale, y: scale });
    this.stage.position({
      x: center.x - mousePointTo.x * scale,
      y: center.y - mousePointTo.y * scale,
    });
    this.drawGrid();
    this.callbacks.onZoomChange(Math.round(scale * 100));
  }

  public centerCanvas(): void {
    this.stage.scale({ x: 1, y: 1 });
    this.stage.position({ x: 0, y: 0 });
    this.drawGrid();
    this.callbacks.onZoomChange(100);
  }

  public fitToElements(targetElements?: CanvasElement[]): void {
    const list = (targetElements && targetElements.length > 0 ? targetElements : this.elements).filter(
      (e) => e.visible,
    );
    if (list.length === 0) {
      this.centerCanvas();
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of list) {
      minX = Math.min(minX, el.x);
      minY = Math.min(minY, el.y);
      maxX = Math.max(maxX, el.x + Math.max(el.width, 20));
      maxY = Math.max(maxY, el.y + Math.max(el.height, 20));
    }
    const contentW = Math.max(80, maxX - minX);
    const contentH = Math.max(80, maxY - minY);
    const padding = 80;
    const scale = Math.min(
      1.5,
      Math.max(
        0.15,
        Math.min(
          (this.stage.width() - padding * 2) / contentW,
          (this.stage.height() - padding * 2) / contentH,
        ),
      ),
    );
    this.stage.scale({ x: scale, y: scale });
    this.stage.position({
      x: (this.stage.width() - contentW * scale) / 2 - minX * scale,
      y: (this.stage.height() - contentH * scale) / 2 - minY * scale,
    });
    this.drawGrid();
    this.callbacks.onZoomChange(Math.round(scale * 100));
  }

  public fitToSelection(): void {
    const selected = this.elements.filter((el) => this.selectedIds.includes(el.id));
    this.fitToElements(selected);
  }

  public getViewportCenterWorld(): { x: number; y: number } {
    const scale = this.stage.scaleX();
    return {
      x: (this.stage.width() / 2 - this.stage.x()) / scale,
      y: (this.stage.height() / 2 - this.stage.y()) / scale,
    };
  }

  public renderCollaborators(
    peers: CollaboratorPresence[],
    comments: BoardComment[],
    showComments: boolean,
  ): void {
    this.presenceLayer.destroyChildren();

    if (showComments) {
      comments.forEach((c, idx) => {
        const g = new Konva.Group({ x: c.x, y: c.y });
        g.add(
          new Konva.Circle({
            radius: 13,
            fill: c.resolved ? '#10B981' : '#6366F1',
            stroke: '#FFFFFF',
            strokeWidth: 2,
            shadowColor: 'rgba(0,0,0,0.3)',
            shadowBlur: 6,
          }),
        );
        g.add(
          new Konva.Text({
            text: String(idx + 1),
            x: -13,
            y: -6,
            width: 26,
            align: 'center',
            fontSize: 11,
            fontStyle: 'bold',
            fill: '#FFFFFF',
          }),
        );
        this.presenceLayer.add(g);
      });
    }

    peers.forEach((peer) => {
      if (!peer.cursor) return;
      const g = new Konva.Group({ x: peer.cursor.x, y: peer.cursor.y });
      g.add(
        new Konva.Line({
          points: [0, 0, 0, 16, 5, 12, 12, 12, 0, 0],
          closed: true,
          fill: peer.color,
          stroke: '#FFFFFF',
          strokeWidth: 1.5,
        }),
      );
      const labelBg = new Konva.Rect({
        x: 10,
        y: 14,
        width: Math.max(52, peer.name.length * 7 + 14),
        height: 20,
        cornerRadius: 4,
        fill: peer.color,
      });
      const labelText = new Konva.Text({
        x: 16,
        y: 18,
        text: peer.name,
        fontSize: 11,
        fill: '#FFFFFF',
      });
      g.add(labelBg);
      g.add(labelText);
      this.presenceLayer.add(g);
    });

    this.presenceLayer.batchDraw();
  }

  public captureThumbnailDataUrl(bgColor: string): string {
    try {
      this.transformer.visible(false);
      this.gridLayer.visible(false);
      this.presenceLayer.visible(false);
      this.stage.draw();
      const prevBg = this.container.style.backgroundColor;
      this.container.style.backgroundColor = bgColor;
      const url = this.stage.toDataURL({ pixelRatio: 0.35, mimeType: 'image/jpeg', quality: 0.7 });
      this.container.style.backgroundColor = prevBg;
      this.gridLayer.visible(true);
      this.presenceLayer.visible(true);
      this.transformer.visible(!this.readOnly);
      this.stage.draw();
      return url;
    } catch {
      return '';
    }
  }

  public exportPng(mode: 'viewport' | 'board' | 'selection', bgColor: string): string {
    this.transformer.visible(false);
    this.presenceLayer.visible(false);
    const gridWasVisible = this.gridLayer.visible();
    this.gridLayer.visible(false);

    let dataUrl = '';
    if (mode === 'viewport') {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = this.stage.width() * 2;
      tempCanvas.height = this.stage.height() * 2;
      const ctx = tempCanvas.getContext('2d');
      const stageCanvas = this.stage.toCanvas({ pixelRatio: 2 });
      if (ctx) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
        ctx.drawImage(stageCanvas, 0, 0);
        dataUrl = tempCanvas.toDataURL('image/png');
      }
    } else {
      const targetList =
        mode === 'selection' && this.selectedIds.length > 0
          ? this.elements.filter((e) => this.selectedIds.includes(e.id) && e.visible)
          : this.elements.filter((e) => e.visible);

      if (targetList.length === 0) {
        this.gridLayer.visible(gridWasVisible);
        this.presenceLayer.visible(true);
        this.transformer.visible(!this.readOnly);
        return this.exportPng('viewport', bgColor);
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      targetList.forEach((el) => {
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + Math.max(el.width, 40));
        maxY = Math.max(maxY, el.y + Math.max(el.height, 40));
      });
      const pad = 40;
      const scale = this.stage.scaleX();
      const stagePos = this.stage.position();
      const screenX = (minX - pad) * scale + stagePos.x;
      const screenY = (minY - pad) * scale + stagePos.y;
      const screenW = (maxX - minX + pad * 2) * scale;
      const screenH = (maxY - minY + pad * 2) * scale;

      const stageCanvas = this.stage.toCanvas({
        x: screenX,
        y: screenY,
        width: Math.max(200, screenW),
        height: Math.max(200, screenH),
        pixelRatio: 2,
      });

      const out = document.createElement('canvas');
      out.width = stageCanvas.width;
      out.height = stageCanvas.height;
      const ctx = out.getContext('2d');
      if (ctx) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(stageCanvas, 0, 0);
        dataUrl = out.toDataURL('image/png');
      }
    }

    this.gridLayer.visible(gridWasVisible);
    this.presenceLayer.visible(true);
    this.transformer.visible(!this.readOnly);
    this.stage.batchDraw();
    return dataUrl;
  }

  private getPointerWorldPos(): { x: number; y: number } {
    const pointer = this.stage.getPointerPosition() || { x: 0, y: 0 };
    const scale = this.stage.scaleX();
    return {
      x: (pointer.x - this.stage.x()) / scale,
      y: (pointer.y - this.stage.y()) / scale,
    };
  }

  private updateCursor(): void {
    if (this.isSpaceDown || this.activeTool === 'hand') {
      this.container.style.cursor = this.isPanning ? 'grabbing' : 'grab';
    } else if (this.activeTool === 'select') {
      this.container.style.cursor = 'default';
    } else if (this.activeTool === 'text') {
      this.container.style.cursor = 'text';
    } else {
      this.container.style.cursor = 'crosshair';
    }
  }

  private drawGrid(): void {
    this.gridLayer.destroyChildren();
    if (!this.gridEnabled) {
      this.gridLayer.batchDraw();
      return;
    }

    const scale = this.stage.scaleX();
    let step = this.gridSize;
    while (step * scale < 16) step *= 2;

    const startX = Math.floor(-this.stage.x() / scale / step) * step;
    const startY = Math.floor(-this.stage.y() / scale / step) * step;
    const endX = startX + this.stage.width() / scale + step * 2;
    const endY = startY + this.stage.height() / scale + step * 2;

    const dotColor =
      this.canvasTheme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(17, 18, 22, 0.14)';

    const gridShape = new Konva.Shape({
      listening: false,
      sceneFunc: (ctx) => {
        ctx.fillStyle = dotColor;
        const r = Math.max(0.8, 1.2 / scale);
        for (let x = startX; x <= endX; x += step) {
          for (let y = startY; y <= endY; y += step) {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
    });
    this.gridLayer.add(gridShape);
    this.gridLayer.batchDraw();
  }

  private bindStageEvents(): void {
    this.stage.on('wheel', (e) => {
      e.evt.preventDefault();
      const oldScale = this.stage.scaleX();
      const pointer = this.stage.getPointerPosition();
      if (!pointer) return;

      // Two-finger pan vs pinch/wheel zoom
      if (!e.evt.ctrlKey && !e.evt.metaKey && Math.abs(e.evt.deltaX) > 2) {
        this.stage.position({
          x: this.stage.x() - e.evt.deltaX,
          y: this.stage.y() - e.evt.deltaY,
        });
        this.drawGrid();
        return;
      }

      const scaleBy = 1.07;
      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const newScale = Math.max(0.1, Math.min(4, direction > 0 ? oldScale * scaleBy : oldScale / scaleBy));
      const mousePointTo = {
        x: (pointer.x - this.stage.x()) / oldScale,
        y: (pointer.y - this.stage.y()) / oldScale,
      };
      this.stage.scale({ x: newScale, y: newScale });
      this.stage.position({
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      });
      this.drawGrid();
      this.callbacks.onZoomChange(Math.round(newScale * 100));
    });

    this.stage.on('dragmove', () => {
      if (this.activeTool === 'hand' || this.isSpaceDown) {
        this.drawGrid();
      }
    });

    this.stage.on('mousedown touchstart', (e) => {
      const evt = e.evt as MouseEvent;
      if (this.isSpaceDown || this.activeTool === 'hand' || evt.button === 1) {
        this.isPanning = true;
        this.stage.draggable(true);
        this.stage.startDrag();
        this.updateCursor();
        return;
      }

      const world = this.getPointerWorldPos();

      if (this.activeTool === 'comment') {
        if (!this.readOnly) {
          this.callbacks.onRequestCommentPin(world.x, world.y);
          this.activeTool = 'select';
          this.callbacks.onToolChange?.('select');
          this.updateCursor();
        }
        return;
      }

      if (this.activeTool === 'select') {
        if (e.target === this.stage) {
          this.isSelectingBox = true;
          this.selectBoxStart = world;
          this.selectionBox.setAttrs({
            x: world.x,
            y: world.y,
            width: 0,
            height: 0,
            visible: true,
          });
          if (!evt.shiftKey) {
            this.setSelection([]);
          }
          this.overlayLayer.batchDraw();
        }
        return;
      }

      if (this.readOnly) return;

      if (this.activeTool === 'eraser') {
        this.isDrawing = true;
        this.erasedIdsInStroke.clear();
        this.eraseAtPoint(e.target);
        return;
      }

      if (this.activeTool === 'text') {
        const id = `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const newEl: CanvasElement = {
          id,
          boardId: this.boardId,
          ownerId: this.ownerId,
          kind: 'text',
          name: 'Text Box',
          x: world.x,
          y: world.y,
          width: 240,
          height: 44,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: this.elements.length,
          payload: {
            text: 'Double-click to edit',
            fontSize: this.style.fontSize,
            fontFamily: 'DM Sans',
            fontWeight: 'normal',
            fontStyle: 'normal',
            textAlign: 'left',
            textColor: this.style.textColor,
            textFormat: 'paragraph',
          },
        };
        const updated = [...this.elements, newEl];
        this.setElements(updated);
        this.setSelection([id]);
        this.callbacks.onElementsCommit(updated, 'Add text box');
        this.activeTool = 'select';
        this.callbacks.onToolChange?.('select');
        this.updateCursor();
        setTimeout(() => this.triggerTextEdit(newEl), 30);
        return;
      }

      if (this.activeTool === 'sticky') {
        const id = `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const newEl: CanvasElement = {
          id,
          boardId: this.boardId,
          ownerId: this.ownerId,
          kind: 'sticky',
          name: 'Sticky Note',
          x: world.x - 110,
          y: world.y - 80,
          width: 220,
          height: 160,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: this.elements.length,
          payload: {
            fill: this.style.stickyColor,
            textColor: '#111827',
            title: 'Note',
            text: 'Capture your idea...',
          },
        };
        const updated = [...this.elements, newEl];
        this.setElements(updated);
        this.setSelection([id]);
        this.callbacks.onElementsCommit(updated, 'Add sticky note');
        this.activeTool = 'select';
        this.callbacks.onToolChange?.('select');
        this.updateCursor();
        setTimeout(() => this.triggerTextEdit(newEl), 30);
        return;
      }

      // Drawing tools: pencil, brush, rect, circle, triangle, line, arrow, connector, frame
      this.isDrawing = true;
      this.drawStart = world;
      const id = `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const isFreehand = this.activeTool === 'pencil' || this.activeTool === 'brush';
      const isLineLike =
        this.activeTool === 'line' || this.activeTool === 'arrow' || this.activeTool === 'connector';

      const kind = isFreehand
        ? 'freehand'
        : (this.activeTool as CanvasElement['kind']);

      this.activeDraftElement = {
        id,
        boardId: this.boardId,
        ownerId: this.ownerId,
        kind,
        name: kind.charAt(0).toUpperCase() + kind.slice(1),
        x: world.x,
        y: world.y,
        width: isLineLike ? 1 : 4,
        height: isLineLike ? 1 : 4,
        rotation: 0,
        opacity: this.style.opacity,
        visible: true,
        locked: false,
        zIndex: this.elements.length,
        payload: isFreehand
          ? {
              points: [0, 0],
              stroke: this.style.stroke,
              strokeWidth: this.activeTool === 'brush' ? Math.max(6, this.style.brushSize * 2) : this.style.strokeWidth,
              strokeStyle: this.style.strokeStyle,
              tension: this.activeTool === 'brush' ? 0.6 : 0.45,
              isBrush: this.activeTool === 'brush',
            }
          : isLineLike
          ? {
              points: [0, 0, 2, 2],
              stroke: this.style.stroke,
              strokeWidth: this.style.strokeWidth,
              strokeStyle: this.style.strokeStyle,
            }
          : {
              fill: this.activeTool === 'frame' ? 'rgba(99,102,241,0.05)' : this.style.fill,
              stroke: this.style.stroke,
              strokeWidth: this.style.strokeWidth,
              strokeStyle: this.style.strokeStyle,
              cornerRadius: this.activeTool === 'frame' ? 12 : 8,
              title: this.activeTool === 'frame' ? 'Frame' : undefined,
            },
      };

      const node = this.buildKonvaNode(this.activeDraftElement);
      if (node) {
        this.nodeMap.set(id, node);
        this.contentLayer.add(node);
        this.contentLayer.batchDraw();
      }
    });

    this.stage.on('mousemove touchmove', (e) => {
      const world = this.getPointerWorldPos();
      this.callbacks.onCursorMove(world.x, world.y);

      if (this.isPanning) return;

      if (this.isSelectingBox) {
        const x = Math.min(this.selectBoxStart.x, world.x);
        const y = Math.min(this.selectBoxStart.y, world.y);
        const width = Math.abs(world.x - this.selectBoxStart.x);
        const height = Math.abs(world.y - this.selectBoxStart.y);
        this.selectionBox.setAttrs({ x, y, width, height });
        this.overlayLayer.batchDraw();
        return;
      }

      if (!this.isDrawing) return;

      if (this.activeTool === 'eraser') {
        this.eraseAtPoint(e.target);
        return;
      }

      if (!this.activeDraftElement) return;
      const el = this.activeDraftElement;

      if (el.kind === 'freehand') {
        const pts = el.payload.points || [0, 0];
        const dx = world.x - el.x;
        const dy = world.y - el.y;
        pts.push(dx, dy);
        el.payload.points = pts;
        const node = this.nodeMap.get(el.id) as Konva.Line | undefined;
        if (node) {
          node.points(pts);
          this.contentLayer.batchDraw();
        }
      } else if (el.kind === 'line' || el.kind === 'arrow' || el.kind === 'connector') {
        const dx = world.x - el.x;
        const dy = world.y - el.y;
        el.width = Math.abs(dx);
        el.height = Math.abs(dy);
        el.payload.points = [0, 0, dx, dy];
        const node = this.nodeMap.get(el.id) as Konva.Line | undefined;
        if (node) {
          node.points([0, 0, dx, dy]);
          this.contentLayer.batchDraw();
        }
      } else {
        const x = Math.min(this.drawStart.x, world.x);
        const y = Math.min(this.drawStart.y, world.y);
        const w = Math.max(8, Math.abs(world.x - this.drawStart.x));
        const h = Math.max(8, Math.abs(world.y - this.drawStart.y));
        el.x = x;
        el.y = y;
        el.width = w;
        el.height = h;
        this.updateExistingNodeGeometry(el);
        this.contentLayer.batchDraw();
      }
    });

    this.stage.on('mouseup touchend', () => {
      if (this.isPanning) {
        this.isPanning = false;
        this.stage.draggable(this.activeTool === 'hand');
        this.updateCursor();
        return;
      }

      if (this.isSelectingBox) {
        this.isSelectingBox = false;
        const box = this.selectionBox.getClientRect();
        this.selectionBox.visible(false);
        this.overlayLayer.batchDraw();

        if (box.width > 4 || box.height > 4) {
          const hitIds: string[] = [];
          for (const el of this.elements) {
            if (!el.visible || el.locked) continue;
            const node = this.nodeMap.get(el.id);
            if (!node) continue;
            const rect = node.getClientRect();
            if (Konva.Util.haveIntersection(box, rect)) {
              hitIds.push(el.id);
            }
          }
          this.setSelection(hitIds);
        }
        return;
      }

      if (!this.isDrawing) return;
      this.isDrawing = false;

      if (this.activeTool === 'eraser') {
        if (this.erasedIdsInStroke.size > 0) {
          const remaining = this.elements.filter((el) => !this.erasedIdsInStroke.has(el.id));
          this.erasedIdsInStroke.clear();
          this.setElements(remaining);
          this.callbacks.onElementsCommit(remaining, 'Erase objects');
        }
        return;
      }

      if (this.activeDraftElement) {
        const el = this.activeDraftElement;
        this.activeDraftElement = null;

        // Normalize bounding box for freehand strokes
        if (el.kind === 'freehand' && el.payload.points) {
          const pts = el.payload.points;
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (let i = 0; i < pts.length; i += 2) {
            minX = Math.min(minX, pts[i]);
            minY = Math.min(minY, pts[i + 1]);
            maxX = Math.max(maxX, pts[i]);
            maxY = Math.max(maxY, pts[i + 1]);
          }
          const normalizedPts = pts.map((v, idx) => (idx % 2 === 0 ? v - minX : v - minY));
          el.x += minX;
          el.y += minY;
          el.width = Math.max(12, maxX - minX);
          el.height = Math.max(12, maxY - minY);
          el.payload.points = normalizedPts;
        } else if (
          (el.kind === 'rect' || el.kind === 'circle' || el.kind === 'triangle' || el.kind === 'frame') &&
          el.width < 18 &&
          el.height < 18
        ) {
          el.width = el.kind === 'frame' ? 360 : 140;
          el.height = el.kind === 'frame' ? 260 : 100;
        }

        const updated = [...this.elements, el];
        this.setElements(updated);
        this.callbacks.onElementsCommit(updated, `Draw ${el.kind}`);

        // Keep pencil/brush active for continuous sketching; switch to select for shapes
        if (el.kind !== 'freehand') {
          this.setSelection([el.id]);
          this.activeTool = 'select';
          this.callbacks.onToolChange?.('select');
          this.updateCursor();
        }
      }
    });
  }

  private eraseAtPoint(target: Konva.Node): void {
    const id = this.findElementIdFromNode(target);
    if (id && !this.erasedIdsInStroke.has(id)) {
      const targetEl = this.elements.find((e) => e.id === id);
      if (targetEl && !targetEl.locked) {
        this.erasedIdsInStroke.add(id);
        const node = this.nodeMap.get(id);
        if (node) {
          node.opacity(0.2);
          this.contentLayer.batchDraw();
        }
      }
    }
  }

  private findElementIdFromNode(node: Konva.Node | null): string | null {
    let curr: Konva.Node | null = node;
    while (curr && curr !== this.stage) {
      const elId = curr.getAttr('elementId');
      if (typeof elId === 'string') return elId;
      curr = curr.getParent();
    }
    return null;
  }

  private triggerTextEdit(el: CanvasElement): void {
    if (this.readOnly || el.locked) return;
    const scale = this.stage.scaleX();
    const screenX = el.x * scale + this.stage.x();
    const screenY = el.y * scale + this.stage.y();
    this.callbacks.onRequestTextEdit(el, {
      x: screenX,
      y: screenY,
      width: Math.max(180, el.width * scale),
      height: Math.max(80, el.height * scale),
    });
  }

  private updateExistingNodeGeometry(el: CanvasElement): void {
    const node = this.nodeMap.get(el.id);
    if (!node) return;
    if (node instanceof Konva.Group) {
      node.position({ x: el.x, y: el.y });
      const bg = node.findOne('.shape-bg') as Konva.Rect | undefined;
      if (bg) bg.size({ width: el.width, height: el.height });
    } else if (el.kind === 'circle' && node instanceof Konva.Ellipse) {
      node.position({ x: el.x + el.width / 2, y: el.y + el.height / 2 });
      node.radiusX(Math.max(4, el.width / 2));
      node.radiusY(Math.max(4, el.height / 2));
    } else if (el.kind === 'triangle' && node instanceof Konva.Line) {
      node.position({ x: el.x, y: el.y });
      node.points([el.width / 2, 0, el.width, el.height, 0, el.height]);
    } else {
      node.position({ x: el.x, y: el.y });
      node.size({ width: el.width, height: el.height });
    }
  }

  private renderElements(): void {
    this.contentLayer.destroyChildren();
    this.nodeMap.clear();

    for (const el of this.elements) {
      if (!el.visible) continue;
      const node = this.buildKonvaNode(el);
      if (node) {
        this.nodeMap.set(el.id, node);
        this.contentLayer.add(node);
      }
    }
    this.contentLayer.batchDraw();
  }

  private buildKonvaNode(el: CanvasElement): Konva.Group | Konva.Shape | null {
    const p = el.payload || {};
    const common = {
      x: el.x,
      y: el.y,
      rotation: el.rotation || 0,
      opacity: el.opacity ?? 1,
      draggable: !this.readOnly && !el.locked && this.activeTool === 'select',
      elementId: el.id,
    };

    let node: Konva.Group | Konva.Shape | null = null;

    if (el.kind === 'rect') {
      node = new Konva.Rect({
        ...common,
        width: el.width,
        height: el.height,
        fill: p.fill || 'transparent',
        stroke: p.stroke || '#6366F1',
        strokeWidth: p.strokeWidth ?? 2,
        dash: getDash(p.strokeStyle, p.strokeWidth ?? 2),
        cornerRadius: p.cornerRadius ?? 8,
      });
    } else if (el.kind === 'circle') {
      node = new Konva.Ellipse({
        ...common,
        x: el.x + el.width / 2,
        y: el.y + el.height / 2,
        radiusX: Math.max(4, el.width / 2),
        radiusY: Math.max(4, el.height / 2),
        fill: p.fill || 'transparent',
        stroke: p.stroke || '#6366F1',
        strokeWidth: p.strokeWidth ?? 2,
        dash: getDash(p.strokeStyle, p.strokeWidth ?? 2),
      });
    } else if (el.kind === 'triangle') {
      node = new Konva.Line({
        ...common,
        points: [el.width / 2, 0, el.width, el.height, 0, el.height],
        closed: true,
        fill: p.fill || 'transparent',
        stroke: p.stroke || '#6366F1',
        strokeWidth: p.strokeWidth ?? 2,
        dash: getDash(p.strokeStyle, p.strokeWidth ?? 2),
      });
    } else if (el.kind === 'freehand' || el.kind === 'line' || el.kind === 'connector') {
      node = new Konva.Line({
        ...common,
        points: p.points || [0, 0, el.width, el.height],
        stroke: p.stroke || '#F4F5F7',
        strokeWidth: p.strokeWidth ?? 3,
        dash: getDash(p.strokeStyle, p.strokeWidth ?? 3),
        tension: p.tension ?? (el.kind === 'freehand' ? 0.45 : 0),
        lineCap: 'round',
        lineJoin: 'round',
        hitStrokeWidth: 16,
      });
    } else if (el.kind === 'arrow') {
      node = new Konva.Arrow({
        ...common,
        points: p.points || [0, 0, el.width, el.height],
        stroke: p.stroke || '#F4F5F7',
        fill: p.stroke || '#F4F5F7',
        strokeWidth: p.strokeWidth ?? 3,
        dash: getDash(p.strokeStyle, p.strokeWidth ?? 3),
        pointerLength: 12,
        pointerWidth: 10,
        lineCap: 'round',
        hitStrokeWidth: 16,
      });
    } else if (el.kind === 'frame') {
      const grp = new Konva.Group({ ...common, width: el.width, height: el.height });
      grp.add(
        new Konva.Rect({
          name: 'shape-bg',
          width: el.width,
          height: el.height,
          fill: p.fill || 'rgba(99,102,241,0.04)',
          stroke: p.stroke || '#6366F1',
          strokeWidth: p.strokeWidth ?? 1.5,
          dash: [6, 4],
          cornerRadius: p.cornerRadius ?? 12,
        }),
      );
      grp.add(
        new Konva.Text({
          x: 12,
          y: -22,
          text: p.title || el.name || 'Frame',
          fontSize: 12,
          fontStyle: 'bold',
          fill: p.stroke || '#818CF8',
        }),
      );
      node = grp;
    } else if (el.kind === 'sticky') {
      const grp = new Konva.Group({ ...common, width: el.width, height: el.height });
      grp.add(
        new Konva.Rect({
          name: 'shape-bg',
          width: el.width,
          height: el.height,
          fill: p.fill || '#FEF08A',
          cornerRadius: 10,
          shadowColor: 'rgba(0,0,0,0.22)',
          shadowBlur: 14,
          shadowOffsetY: 6,
        }),
      );
      grp.add(
        new Konva.Text({
          x: 14,
          y: 12,
          width: Math.max(40, el.width - 28),
          text: p.title || 'Note',
          fontSize: 14,
          fontStyle: 'bold',
          fill: p.textColor || '#111827',
          ellipsis: true,
        }),
      );
      grp.add(
        new Konva.Text({
          x: 14,
          y: 36,
          width: Math.max(40, el.width - 28),
          height: Math.max(30, el.height - 48),
          text: p.text || '',
          fontSize: 13,
          lineHeight: 1.45,
          fill: p.textColor || '#1F2937',
          wrap: 'word',
        }),
      );
      node = grp;
    } else if (el.kind === 'text') {
      const fontSize = p.textFormat === 'heading' ? Math.max(24, p.fontSize || 24) : p.fontSize || 16;
      const fontStyle =
        p.fontWeight === 'bold' && p.fontStyle === 'italic'
          ? 'bold italic'
          : p.fontWeight === 'bold' || p.textFormat === 'heading'
          ? 'bold'
          : p.fontStyle === 'italic'
          ? 'italic'
          : 'normal';

      node = new Konva.Text({
        ...common,
        width: el.width,
        text: formatTextContent(el),
        fontSize,
        fontFamily: p.fontFamily || 'DM Sans, sans-serif',
        fontStyle,
        align: p.textAlign || 'left',
        fill: p.textColor || '#F4F5F7',
        lineHeight: 1.45,
        padding: 4,
      });
    } else if (el.kind === 'image') {
      const grp = new Konva.Group({ ...common, width: el.width, height: el.height });
      const placeholder = new Konva.Rect({
        name: 'shape-bg',
        width: el.width,
        height: el.height,
        fill: 'rgba(128,134,148,0.16)',
        stroke: 'rgba(128,134,148,0.35)',
        strokeWidth: 1,
        cornerRadius: 6,
      });
      grp.add(placeholder);

      const url = p.imageUrl || '';
      if (url) {
        const cached = this.imageCache.get(url);
        if (cached) {
          grp.add(
            new Konva.Image({
              image: cached,
              width: el.width,
              height: el.height,
              cornerRadius: p.cornerRadius ?? 6,
            }),
          );
        } else {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            this.imageCache.set(url, img);
            grp.add(
              new Konva.Image({
                image: img,
                width: el.width,
                height: el.height,
                cornerRadius: p.cornerRadius ?? 6,
              }),
            );
            this.contentLayer.batchDraw();
          };
          img.src = url;
        }
      }
      node = grp;
    }

    if (!node) return null;
    const eventNode: Konva.Node = node;

    eventNode.on('mousedown touchstart', (e) => {
      if (this.activeTool === 'eraser' && !this.readOnly) {
        this.eraseAtPoint(e.target);
        return;
      }
      if (this.activeTool !== 'select' || this.isSpaceDown) return;
      e.cancelBubble = true;
      const evt = e.evt as MouseEvent;
      const targetGroupIds = el.groupId
        ? this.elements.filter((item) => item.groupId === el.groupId).map((item) => item.id)
        : [el.id];

      if (evt.shiftKey) {
        const exists = this.selectedIds.includes(el.id);
        const next = exists
          ? this.selectedIds.filter((id) => !targetGroupIds.includes(id))
          : Array.from(new Set([...this.selectedIds, ...targetGroupIds]));
        this.setSelection(next);
      } else if (!this.selectedIds.includes(el.id)) {
        this.setSelection(targetGroupIds);
      }
      this.syncNodeDraggability();
    });

    eventNode.on('dblclick dbltap', () => {
      if (el.kind === 'text' || el.kind === 'sticky') {
        this.triggerTextEdit(el);
      }
    });

    eventNode.on('dragend', () => {
      if (this.readOnly || el.locked) return;
      const newX = el.kind === 'circle' ? node!.x() - el.width / 2 : node!.x();
      const newY = el.kind === 'circle' ? node!.y() - el.height / 2 : node!.y();
      const dx = newX - el.x;
      const dy = newY - el.y;

      const updated = this.elements.map((item) => {
        if (item.id === el.id) {
          return { ...item, x: newX, y: newY };
        }
        if (this.selectedIds.includes(el.id) && this.selectedIds.includes(item.id) && !item.locked) {
          return { ...item, x: item.x + dx, y: item.y + dy };
        }
        return item;
      });
      this.setElements(updated);
      this.callbacks.onElementsCommit(updated, 'Move object');
    });

    eventNode.on('transformend', () => {
      if (this.readOnly || el.locked) return;
      const scaleX = node!.scaleX();
      const scaleY = node!.scaleY();
      node!.scaleX(1);
      node!.scaleY(1);

      const newW = Math.max(16, Math.round(el.width * scaleX));
      const newH = Math.max(16, Math.round(el.height * scaleY));
      const newX = el.kind === 'circle' ? node!.x() - newW / 2 : node!.x();
      const newY = el.kind === 'circle' ? node!.y() - newH / 2 : node!.y();
      const newRot = Math.round(node!.rotation());

      const updated = this.elements.map((item) => {
        if (item.id !== el.id) return item;
        if (item.kind === 'freehand' || item.kind === 'line' || item.kind === 'arrow' || item.kind === 'connector') {
          const pts = (item.payload.points || []).map((val, idx) =>
            idx % 2 === 0 ? val * scaleX : val * scaleY,
          );
          return {
            ...item,
            x: newX,
            y: newY,
            width: newW,
            height: newH,
            rotation: newRot,
            payload: { ...item.payload, points: pts },
          };
        }
        return {
          ...item,
          x: newX,
          y: newY,
          width: newW,
          height: newH,
          rotation: newRot,
        };
      });
      this.setElements(updated);
      this.callbacks.onElementsCommit(updated, 'Transform object');
    });

    return node;
  }

  private syncNodeDraggability(): void {
    for (const el of this.elements) {
      const node = this.nodeMap.get(el.id);
      if (node) {
        node.draggable(!this.readOnly && !el.locked && this.activeTool === 'select');
      }
    }
  }

  private syncTransformer(): void {
    if (this.readOnly) {
      this.transformer.nodes([]);
      this.overlayLayer.batchDraw();
      return;
    }
    const nodes: Konva.Node[] = [];
    for (const id of this.selectedIds) {
      const el = this.elements.find((item) => item.id === id);
      const node = this.nodeMap.get(id);
      if (el && node && el.visible && !el.locked) {
        nodes.push(node);
      }
    }
    this.transformer.nodes(nodes);
    this.overlayLayer.batchDraw();
  }
}
