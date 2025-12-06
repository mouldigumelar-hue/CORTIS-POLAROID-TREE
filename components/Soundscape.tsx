
import React, { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { TreeState } from '../types';

// Updated Background Music URL
const BG_MUSIC_URL = "https://img.heliar.top/file/1765036720498_18833959c849682705b0a72064c12663.mp3"; 

/**
 * Soundscape Component
 * 
 * - Background: Plays the provided MP3 in a loop.
 * - Ambience: Procedural "Soft Wind" and "Warm Drone" using Web Audio API.
 * - Interaction: 
 *   - CHAOS: Audio becomes muffled (Low-pass filter ~300Hz).
 *   - FORMED: Audio opens up (Full frequency).
 */
export const Soundscape: React.FC = () => {
  const { treeState } = useStore();
  
  // Audio Context Refs
  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  
  // File Playback Refs
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const bgGainRef = useRef<GainNode | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const isAmbiencePlayingRef = useRef<boolean>(false);

  // Chime Refs
  const chimeIntervalRef = useRef<number | null>(null);

  // 1. Initialize Audio Engine & Load File
  useEffect(() => {
    const initAudio = async () => {
      if (ctxRef.current) return;
      
      // Create Context
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      ctxRef.current = ctx;

      // Master Gain
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.4; // Slightly lower master to accommodate layers
      masterGain.connect(ctx.destination);
      masterGainRef.current = masterGain;

      // Background Music Chain: Source -> Gain -> Filter -> Master
      const bgGain = ctx.createGain();
      bgGain.gain.value = 0; // Start silent, fade in later
      
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 20000; // Start open
      filter.Q.value = 1;

      bgGain.connect(filter);
      filter.connect(masterGain);
      
      bgGainRef.current = bgGain;
      filterNodeRef.current = filter;

      // Start Procedural Ambience (Wind/Drone)
      if (!isAmbiencePlayingRef.current) {
          startAmbience(ctx, masterGain);
          isAmbiencePlayingRef.current = true;
      }

      // Load Audio File
      try {
          const response = await fetch(BG_MUSIC_URL);
          if (!response.ok) throw new Error("Network response was not ok");
          
          const arrayBuffer = await response.arrayBuffer();
          if (arrayBuffer.byteLength === 0) throw new Error("Empty buffer");

          const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
          bufferRef.current = audioBuffer;
          
          // If context is already running (user interacted), start playing
          if (ctx.state === 'running') {
              startBackgroundAudio();
          }
      } catch (err) {
          console.warn("Soundscape: Failed to load audio.", err);
      }
    };

    const startBackgroundAudio = () => {
        if (!ctxRef.current || !bufferRef.current || isPlayingRef.current) return;
        
        try {
            const source = ctxRef.current.createBufferSource();
            source.buffer = bufferRef.current;
            source.loop = true; // Ensure looping is enabled
            
            // Connect to the chain created in init
            if (bgGainRef.current) {
                source.connect(bgGainRef.current);
            }
            
            source.start(0);
            sourceNodeRef.current = source;
            isPlayingRef.current = true;
            
            // Fade in
            if (bgGainRef.current) {
                bgGainRef.current.gain.setTargetAtTime(0.5, ctxRef.current.currentTime, 4.0);
            }
        } catch (e) {
            console.error("Error starting background audio:", e);
        }
    };

    // User Interaction Listener (Browser Autoplay Policy)
    const handleInteraction = () => {
        if (!ctxRef.current) {
            initAudio();
        } else if (ctxRef.current.state === 'suspended') {
            ctxRef.current.resume();
        }
        
        // Try to start audio if buffer is ready
        if (bufferRef.current && !isPlayingRef.current) {
            startBackgroundAudio();
        }
    };

    window.addEventListener('click', handleInteraction);
    window.addEventListener('touchstart', handleInteraction);
    window.addEventListener('keydown', handleInteraction);

    return () => {
        window.removeEventListener('click', handleInteraction);
        window.removeEventListener('touchstart', handleInteraction);
        window.removeEventListener('keydown', handleInteraction);
        if (ctxRef.current) ctxRef.current.close();
    };
  }, []);

  // 2. State Management (Filter & Chimes)
  useEffect(() => {
    if (!ctxRef.current || !filterNodeRef.current) return;
    
    const ctx = ctxRef.current;
    const filter = filterNodeRef.current;
    const now = ctx.currentTime;

    if (treeState === TreeState.FORMED) {
       // --- Formed State: Clear, Magical ---
       
       // Open Filter (Bright sound)
       filter.frequency.exponentialRampToValueAtTime(20000, now + 3);
       
       // Procedural Chimes to accent the music
       if (!chimeIntervalRef.current) {
           chimeIntervalRef.current = window.setInterval(() => {
               playChime(ctx, masterGainRef.current!);
           }, 5000 + Math.random() * 4000); // Sparse chimes
       }

    } else {
       // --- Chaos State: Muffled, Distant ---
       
       // Close Filter (Underwater/Muffled sound)
       filter.frequency.exponentialRampToValueAtTime(300, now + 3);
       
       // Stop Chimes
       if (chimeIntervalRef.current) {
           clearInterval(chimeIntervalRef.current);
           chimeIntervalRef.current = null;
       }
    }
    
  }, [treeState]);

  // --- Procedural Audio Generators ---

  /**
   * Generates a soft, continuous background presence.
   * 1. Pink Noise (filtered) -> Wind/Air texture
   * 2. Detuned Sine Waves -> Warm tonal drone
   */
  const startAmbience = (ctx: AudioContext, output: AudioNode) => {
      // 1. Pink Noise Generator for "Soft Air" texture
      // Create a 4-second buffer of pink noise
      const bufferSize = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0, b1, b2, b3, b4, b5, b6;
      b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0;
      for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
          data[i] *= 0.11; // Compensate to 0dB
          b6 = white * 0.115926;
      }
      
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;
      noiseSrc.loop = true;
      
      // Filter the noise to make it "soft wind" rather than "static"
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.value = 400; // Low rumble
      noiseFilter.Q.value = 0.5;
      
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.06; // Very subtle
      
      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(output);
      noiseSrc.start();
      
      // 2. Warm Drone (Sine waves)
      // Adds a magical, suspended feel
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 110.0; // A2
      
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 164.81; // E3 (Perfect Fifth)
      
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.02; // Barely audible
      
      osc1.connect(droneGain);
      osc2.connect(droneGain);
      droneGain.connect(output);
      
      osc1.start();
      osc2.start();
  };

  /**
   * Play a single procedural chime sound (Softened for gentleness)
   */
  const playChime = (ctx: AudioContext, output: AudioNode) => {
      // Pentatonic Scale (C Major Pentatonic High)
      const frequencies = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
      const freq = frequencies[Math.floor(Math.random() * frequencies.length)];

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.frequency.value = freq;
      osc.type = 'sine'; // Sine is naturally softest
      
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 0.1); // Slower attack (0.1s)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 3.0); // Longer, softer release (3s)

      osc.connect(gain);
      gain.connect(output);
      
      osc.start();
      osc.stop(ctx.currentTime + 3.1);
  };

  return null;
};
