export type AppRoute =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'workspaces'
  | 'sketchboard'
  | 'moodboard'
  | 'templates'
  | 'settings'
  | 'profile'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'contact';

export type BoardType = 'sketchboard' | 'moodboard';
export type ShareMode = 'private' | 'view' | 'edit';
export type ThemeMode = 'light' | 'dark';

export type ToolType =
  | 'select'
  | 'hand'
  | 'pencil'
  | 'brush'
  | 'eraser'
  | 'text'
  | 'sticky'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'line'
  | 'arrow'
  | 'connector'
  | 'image'
  | 'frame'
  | 'comment';

export type ElementKind =
  | 'freehand'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'line'
  | 'arrow'
  | 'connector'
  | 'text'
  | 'sticky'
  | 'image'
  | 'frame';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type TextAlign = 'left' | 'center' | 'right';
export type TextFormat = 'paragraph' | 'heading' | 'bullets' | 'numbered' | 'checklist';

export interface ElementPayload {
  // Freehand / Line / Arrow / Connector
  points?: number[];
  stroke?: string;
  strokeWidth?: number;
  strokeStyle?: StrokeStyle;
  tension?: number;
  isBrush?: boolean;
  startElementId?: string;
  endElementId?: string;

  // Shapes / Frame / Sticky
  fill?: string;
  cornerRadius?: number;

  // Text & Sticky
  text?: string;
  title?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textAlign?: TextAlign;
  textColor?: string;
  textFormat?: TextFormat;
  checklistChecked?: boolean[];

  // Image
  imageUrl?: string;
  moodItemId?: string;
  sourceBoardId?: string;
  caption?: string;
}

export interface CanvasElement {
  id: string;
  boardId: string;
  ownerId: string;
  kind: ElementKind;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  zIndex: number;
  groupId?: string;
  payload: ElementPayload;
  createdAt?: number;
  updatedAt?: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MoodItem {
  id: string;
  boardId: string;
  ownerId: string;
  imageUrl: string;
  title: string;
  caption: string;
  description: string;
  tags: string[];
  collectionName: string;
  isFavorite: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  crop?: CropRect;
  orderIndex: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface MoodCollection {
  id: string;
  boardId: string;
  ownerId: string;
  name: string;
  description: string;
  color: string;
  createdAt?: number;
}

export interface BoardComment {
  id: string;
  boardId: string;
  authorId: string;
  authorName: string;
  text: string;
  x: number;
  y: number;
  resolved: boolean;
  createdAt: number;
}

export interface BoardVersion {
  id: string;
  boardId: string;
  ownerId: string;
  label: string;
  elementCount: number;
  snapshot: {
    elements?: CanvasElement[];
    moodItems?: MoodItem[];
  };
  createdAt: number;
}

export interface BoardCollaborator {
  uid: string;
  email: string;
  displayName: string;
  role: 'view' | 'edit';
  addedBy: string;
  createdAt: number;
}

export interface Board {
  id: string;
  title: string;
  type: BoardType;
  workspaceId: string;
  ownerId: string;
  ownerName: string;
  isStarred: boolean;
  isDeleted: boolean;
  shareMode: ShareMode;
  thumbnailUrl?: string;
  linkedBoardIds: string[];
  canvasTheme: ThemeMode;
  canvasBg: string;
  gridEnabled: boolean;
  gridSize: number;
  elementCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  color: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  theme: 'light' | 'dark' | 'system';
  gridDefault: boolean;
  gridSizeDefault: number;
  canvasThemeDefault: ThemeMode;
  notificationsEnabled: boolean;
  seededStarter?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface CollaboratorPresence {
  peerId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
}

export interface TemplateDef {
  id: string;
  title: string;
  category:
    | 'Brainstorming'
    | 'Mind Maps'
    | 'Study Planning'
    | 'Business Planning'
    | 'Project Management'
    | 'Wireframes'
    | 'Moodboards'
    | 'Vision Boards'
    | 'Daily Planning'
    | 'Storyboards'
    | 'Design Systems'
    | 'Research Boards';
  boardType: BoardType;
  description: string;
  previewImage?: string;
  accentColor: string;
  elements?: Omit<CanvasElement, 'id' | 'boardId' | 'ownerId'>[];
  moodItems?: Omit<MoodItem, 'id' | 'boardId' | 'ownerId'>[];
}
