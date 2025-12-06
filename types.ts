export enum TreeState {
  CHAOS = 'CHAOS',
  FORMING = 'FORMING',
  FORMED = 'FORMED',
  GALLERY = 'GALLERY'
}

export interface DualPosition {
  chaos: [number, number, number];
  tree: [number, number, number];
  scale: number;
  rotation: [number, number, number];
  speed: number;
}

export type HandGesture = 'OPEN' | 'CLOSED' | 'VICTORY' | 'THUMB_UP' | 'NONE';

export interface AppState {
  treeState: TreeState;
  targetProgress: number; // 0 for Chaos, 1 for Tree
  cameraAccess: boolean;
  gesture: HandGesture;
  handPosition: { x: number; y: number } | null;
  activePhotoIndex: number;
  isMagnified: boolean;
  panPosition: { x: number; y: number };
  
  setTreeState: (state: TreeState) => void;
  setGesture: (gesture: HandGesture) => void;
  setCameraAccess: (access: boolean) => void;
  setHandPosition: (pos: { x: number; y: number } | null) => void;
  setPanPosition: (pos: { x: number; y: number }) => void;
  toggleMagnification: () => void;
  nextPhoto: () => void;
  prevPhoto: () => void;
}