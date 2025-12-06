
import React from 'react';
import { useStore } from '../store';
import { HandGesture } from '../types';

const Overlay: React.FC = () => {
  const { treeState, gesture, setGesture, cameraAccess, isMagnified } = useStore();

  const toggleGesture = () => {
    // Toggle logic for button: 
    // If Formed -> Open (Chaos)
    // If Chaos -> Victory (Gallery)
    // If Gallery -> Closed (Form)
    if (treeState === 'FORMED') setGesture('OPEN');
    else if (treeState === 'CHAOS') setGesture('VICTORY');
    else setGesture('CLOSED');
  };

  const getButtonText = () => {
      if (treeState === 'FORMED') return 'UNLEASH (OPEN HAND)';
      if (treeState === 'CHAOS') return 'VIEW GALLERY (PEACE SIGN)';
      if (treeState === 'GALLERY') return 'RETURN (CLOSE FIST)';
      return 'INTERACT';
  };

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-8 z-10">
      
      {/* Header */}
      <div className="flex flex-col items-center">
        <h1 className="font-['Cinzel'] text-4xl md:text-6xl text-[#FFD700] tracking-widest drop-shadow-[0_2px_10px_rgba(255,215,0,0.5)] text-center">
          CORTIS POLAROID TREE
        </h1>
        <h2 className="font-['Playfair_Display'] italic text-xl md:text-2xl text-white opacity-80 mt-2 tracking-wide">
          Cortis Interactive Christmas Tree
        </h2>
      </div>

      {/* Center Message / Status */}
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center transition-opacity duration-1000">
         {treeState === 'CHAOS' && (
             <div className="text-red-500 font-['Cinzel'] text-2xl tracking-[0.5em] animate-pulse">
                 UNLEASHED
             </div>
         )}
         {treeState === 'GALLERY' && (
             <div className="text-[#FFD700] font-['Cinzel'] text-xl tracking-[0.3em] bg-black/50 p-4 rounded-xl backdrop-blur-sm">
                 GALLERY MODE<br/>
                 <span className="text-sm text-white/70 block mt-2 font-sans tracking-normal">
                    {isMagnified ? 
                       "ZOOM ACTIVE - Move Hand to Pan" : 
                       "Swipe Left/Right to browse • Thumb Up to Zoom"
                    }
                 </span>
             </div>
         )}
      </div>

      {/* Controls Footer */}
      <div className="pointer-events-auto flex flex-col items-center gap-4 mb-8">
        
        <div className="flex items-center gap-6 bg-black/60 backdrop-blur-md p-6 rounded-lg border border-[#FFD700]/30 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
           
           {/* Camera Status Indicator */}
           <div className="flex flex-col items-center">
              <div className={`w-3 h-3 rounded-full mb-1 ${cameraAccess ? 'bg-green-500 shadow-[0_0_10px_#0f0]' : 'bg-red-500'}`} />
              <span className="text-[10px] text-[#C0C0C0] font-sans uppercase tracking-wider">
                {cameraAccess ? 'Vision Active' : 'Vision Offline'}
              </span>
           </div>

           <div className="h-10 w-px bg-[#FFD700]/30 mx-2"></div>

           {/* Interactive Button mimicking Hand Gesture */}
           <button 
             onClick={toggleGesture}
             className={`
                relative px-8 py-3 font-['Cinzel'] font-bold text-sm tracking-widest transition-all duration-500
                border border-[#FFD700] overflow-hidden group min-w-[200px]
                ${treeState !== 'FORMED' ? 'bg-[#800020] text-white' : 'bg-transparent text-[#FFD700] hover:bg-[#FFD700]/10'}
             `}
           >
             <span className="relative z-10">
               {getButtonText()}
             </span>
             {/* Shine effect */}
             <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
           </button>

        </div>

        <p className="text-[#C0C0C0]/60 text-xs font-['Playfair_Display'] italic">
           Gestures: Open Hand (Unleash) • Peace Sign (Gallery) • Closed Fist (Return) • Thumb Up (Zoom)
        </p>

        <p className="text-white/30 text-[10px] font-sans tracking-widest uppercase">
            Producer: Ninooo
        </p>

      </div>
      
      {/* Decorative Corners */}
      <div className="absolute top-8 left-8 w-16 h-16 border-t-2 border-l-2 border-[#FFD700] opacity-50"></div>
      <div className="absolute top-8 right-8 w-16 h-16 border-t-2 border-r-2 border-[#FFD700] opacity-50"></div>
      <div className="absolute bottom-8 left-8 w-16 h-16 border-b-2 border-l-2 border-[#FFD700] opacity-50"></div>
      <div className="absolute bottom-8 right-8 w-16 h-16 border-b-2 border-r-2 border-[#FFD700] opacity-50"></div>

    </div>
  );
};

export default Overlay;
