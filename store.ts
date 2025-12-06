import { create } from 'zustand';
import { AppState, TreeState, HandGesture } from './types';
import { COUNTS } from './constants';

export const useStore = create<AppState>((set) => ({
  treeState: TreeState.FORMED,
  targetProgress: 1, // 1 = Tree, 0 = Chaos
  cameraAccess: false,
  gesture: 'CLOSED',
  handPosition: null,
  activePhotoIndex: 0,
  isMagnified: false,
  panPosition: { x: 0, y: 0 },
  
  setTreeState: (state) => set((s) => {
    // When state changes, we also update the target progress for the lerp
    // Gallery behaves like Chaos (0) physics-wise for the background elements
    const targetProgress = state === TreeState.FORMED ? 1 : 0;
    // Reset magnification on state change
    return { treeState: state, targetProgress, isMagnified: false, panPosition: { x: 0, y: 0 } };
  }),
  
  setGesture: (gesture) => set((state) => {
    if (gesture === state.gesture) return {};

    // Logic: 
    // Closed Hand = Form Tree
    // Open Hand = Unleash (Chaos)
    // Victory (V) = Gallery Mode (Only if currently in Chaos or Gallery)
    // Thumb Up = Toggle Magnification (Only in Gallery)
    
    let newState = state.treeState;
    let targetProgress = state.targetProgress;
    let isMagnified = state.isMagnified;

    if (gesture === 'CLOSED') {
        newState = TreeState.FORMED;
        targetProgress = 1;
        isMagnified = false;
    } else if (gesture === 'OPEN') {
        // Only switch to Chaos if we are in Formed or Gallery
        newState = TreeState.CHAOS;
        targetProgress = 0;
        isMagnified = false;
    } else if (gesture === 'VICTORY') {
        // Enter Gallery only if we are already unleashed (Chaos)
        if (state.treeState === TreeState.CHAOS || state.treeState === TreeState.GALLERY) {
            newState = TreeState.GALLERY;
            targetProgress = 0; // Keep background chaotic
        } 
    } else if (gesture === 'THUMB_UP') {
        if (state.treeState === TreeState.GALLERY) {
            // Toggle magnification
            isMagnified = !isMagnified;
            // Reset pan when toggling
            return { gesture, isMagnified, panPosition: { x: 0, y: 0 } };
        }
    }

    return { gesture, treeState: newState, targetProgress, isMagnified };
  }),

  setCameraAccess: (access) => set({ cameraAccess: access }),
  
  setHandPosition: (pos) => set({ handPosition: pos }),
  
  setPanPosition: (pos) => set({ panPosition: pos }),
  
  toggleMagnification: () => set((state) => ({ 
      isMagnified: !state.isMagnified,
      panPosition: { x: 0, y: 0 } 
  })),

  nextPhoto: () => set((state) => ({
      activePhotoIndex: (state.activePhotoIndex + 1) % COUNTS.POLAROIDS,
      isMagnified: false,
      panPosition: { x: 0, y: 0 }
  })),

  prevPhoto: () => set((state) => ({
      activePhotoIndex: (state.activePhotoIndex - 1 + COUNTS.POLAROIDS) % COUNTS.POLAROIDS,
      isMagnified: false,
      panPosition: { x: 0, y: 0 }
  })),
}));