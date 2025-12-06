
import React, { Suspense, useEffect, useState, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Loader } from '@react-three/drei';
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import Experience from './components/Experience';
import Overlay from './components/Overlay';
import { TreeState } from './types';
import { useStore } from './store';

// Robust suppression of MediaPipe/TFLite info logs across all console channels
const filterLog = (args: any[]) => {
  try {
    // Join all args into a string to catch the message wherever it is
    const msg = args.map(a => String(a)).join(' ');
    if (
      msg.includes('Created TensorFlow Lite XNNPACK delegate for CPU') ||
      msg.includes('XNNPACK delegate')
    ) {
      return true;
    }
  } catch (e) {
    // ignore errors in filter
  }
  return false;
};

const originalInfo = console.info;
console.info = (...args) => {
  if (filterLog(args)) return;
  originalInfo(...args);
};

const originalLog = console.log;
console.log = (...args) => {
  if (filterLog(args)) return;
  originalLog(...args);
};

const originalWarn = console.warn;
console.warn = (...args) => {
  if (filterLog(args)) return;
  originalWarn(...args);
};

const originalError = console.error;
console.error = (...args) => {
    // Sometimes TFLite logs to stderr which might come through as error in some envs
    if (filterLog(args)) return;
    originalError(...args);
}

const App: React.FC = () => {
  const { 
    setTreeState, 
    setGesture, 
    setCameraAccess, 
    setHandPosition, 
    setPanPosition,
    nextPhoto, 
    prevPhoto, 
    treeState,
    isMagnified 
  } = useStore();

  const videoRef = useRef<HTMLVideoElement>(null);
  const [recognizer, setRecognizer] = useState<GestureRecognizer | null>(null);
  const requestRef = useRef<number>(0);
  const lastSwipeTime = useRef<number>(0);
  const lastGestureTime = useRef<number>(0);
  
  // 1. Initialize Gesture Recognizer
  useEffect(() => {
    let recognizerInstance: GestureRecognizer | null = null;
    let isMounted = true;

    const createRecognizer = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        
        if (!isMounted) return;

        recognizerInstance = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        });
        
        if (isMounted) {
            setRecognizer(recognizerInstance);
            console.log("Gesture Recognizer Loaded");
        } else {
            // If component unmounted during load, close the instance immediately
            recognizerInstance.close();
        }
      } catch (error) {
        console.error("Error loading Gesture Recognizer:", error);
      }
    };

    createRecognizer();

    return () => {
        isMounted = false;
        // We cannot close recognizerInstance here directly because it's local to the async function
        // The separate effect below handles closing the active state recognizer
    };
  }, []);

  // Cleanup active recognizer on unmount
  useEffect(() => {
      return () => {
          if (recognizer) {
              recognizer.close();
          }
      }
  }, [recognizer]);

  // 2. Initialize Camera
  useEffect(() => {
    const startVideo = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                width: 640,
                height: 480,
                frameRate: { ideal: 30 }
            } 
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          // Wait for video to load metadata to ensure dimensions are ready
          videoRef.current.onloadedmetadata = () => {
              videoRef.current?.play().catch(e => console.error("Play error:", e));
              setCameraAccess(true);
          };
        }
      } catch (err) {
        console.error("Camera access denied", err);
        setCameraAccess(false);
      }
    };
    startVideo();
  }, [setCameraAccess]);

  // 3. Detection Loop
  useEffect(() => {
    const predictWebcam = () => {
      if (recognizer && videoRef.current && videoRef.current.readyState === 4) {
        const nowInMs = Date.now();
        // Ensure the video is actually playing and has dimensions
        if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
            try {
                const results = recognizer.recognizeForVideo(videoRef.current, nowInMs);

                // 1. Handle Gestures (State Switching)
                if (results.gestures.length > 0) {
                  const primaryGesture = results.gestures[0][0];
                  const gestureName = primaryGesture.categoryName;
                  const score = primaryGesture.score;

                  // Refined Thresholds for smoother interaction
                  const OPEN_THRESHOLD = 0.5;
                  const CLOSED_THRESHOLD = 0.5;
                  const VICTORY_THRESHOLD = 0.55;
                  const THUMB_THRESHOLD = 0.6;

                  // Debounce gestures slightly
                  if (nowInMs - lastGestureTime.current > 500) {
                      if (gestureName === "Open_Palm" && score > OPEN_THRESHOLD) {
                        setGesture('OPEN');
                        lastGestureTime.current = nowInMs;
                      } else if (gestureName === "Closed_Fist" && score > CLOSED_THRESHOLD) {
                        setGesture('CLOSED');
                        lastGestureTime.current = nowInMs;
                      } else if (gestureName === "Victory" && score > VICTORY_THRESHOLD) {
                        setGesture('VICTORY');
                        lastGestureTime.current = nowInMs;
                      } else if (gestureName === "Thumb_Up" && score > THUMB_THRESHOLD) {
                        setGesture('THUMB_UP');
                        lastGestureTime.current = nowInMs;
                      }
                  }
                }

                // 2. Handle Hand Position (Camera Control & Gallery Swipe)
                if (results.landmarks && results.landmarks.length > 0) {
                    const hand = results.landmarks[0];
                    const x = hand[9].x; 
                    const y = hand[9].y;
                    setHandPosition({ x, y });

                    // --- Mode Specific Logic ---
                    if (treeState === 'GALLERY') {
                        if (isMagnified) {
                            // --- Pan Logic (Zoomed In) ---
                            // Map center of screen (0.5, 0.5) to no offset (0, 0)
                            // Factor determines how much the photo moves. 
                            const PAN_FACTOR = 8.0;
                            // Hand Left (<0.5) -> Photo moves Left (Positive X in camera view? No, Negative X)
                            // Let's align hand movement to content movement
                            const panX = (0.5 - x) * PAN_FACTOR;
                            // Hand Up (<0.5) -> Photo moves Down? Or Up? 
                            // Usually "Drag" logic: Hand Up -> View Up (Content Down).
                            // Camera pan logic: Hand Up -> Look Up.
                            // Let's try direct mapping: Hand Up -> Photo moves Up
                            const panY = (0.5 - y) * PAN_FACTOR; 
                            
                            setPanPosition({ x: panX, y: panY });
                        } else {
                            // --- Swipe Logic (Not Zoomed) ---
                            // Debounce swipe: Wait 1.5 seconds between swipes for SLOW browsing
                            if (nowInMs - lastSwipeTime.current > 1500) {
                                if (x < 0.25) {
                                    // Hand on far left -> Next Photo
                                    nextPhoto(); 
                                    lastSwipeTime.current = nowInMs;
                                } else if (x > 0.75) {
                                    // Hand on far right -> Previous Photo
                                    prevPhoto();
                                    lastSwipeTime.current = nowInMs;
                                }
                            }
                        }
                    }

                } else {
                    setHandPosition(null);
                }
            } catch (e) {
                // Ignore transient errors during stream resizing/init
            }
        }
      }
      requestRef.current = requestAnimationFrame(predictWebcam);
    };

    if (recognizer && videoRef.current) {
        predictWebcam();
    }

    return () => {
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [recognizer, setGesture, setHandPosition, treeState, nextPhoto, prevPhoto, isMagnified, setPanPosition]);
  
  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      {/* Video Element for ML Input - Must NOT be hidden with display:none, using opacity 0 instead */}
      <video 
        ref={videoRef} 
        autoPlay
        playsInline
        muted
        className="fixed top-0 left-0 w-32 h-24 object-cover opacity-0 pointer-events-none z-[-1]" 
      />

      <Canvas
        shadows
        camera={{ position: [0, 2, 18], fov: 45 }}
        gl={{ antialias: false, toneMapping: 3, toneMappingExposure: 1.5 }} // Custom tone mapping
        dpr={[1, 2]}
      >
        <Suspense fallback={null}>
          <Experience />
        </Suspense>
      </Canvas>
      
      <Loader 
        containerStyles={{ background: '#000502' }}
        innerStyles={{ width: '400px', height: '10px', background: '#333' }}
        barStyles={{ height: '10px', background: '#FFD700' }}
        dataStyles={{ fontFamily: 'Cinzel', color: '#FFD700' }}
      />
      
      <Overlay />
    </div>
  );
};

export default App;
