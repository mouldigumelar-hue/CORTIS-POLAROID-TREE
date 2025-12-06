
import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, OrbitControls, PerspectiveCamera, Stars } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import * as THREE from 'three';
import TreeSystem from './TreeSystem';
import { useStore } from '../store';
import { COLORS } from '../constants';
import { Soundscape } from './Soundscape';

const Experience: React.FC = () => {
  const { treeState, handPosition, cameraAccess } = useStore();
  const controlsRef = useRef<any>(null);

  useFrame((state, delta) => {
    // Subtle rotation of the entire scene or camera based on state
    if (controlsRef.current) {
        
        // --- Hand Tracking Camera Control ---
        // Only allow hand to rotate camera if NOT in Gallery mode
        if (cameraAccess && handPosition && treeState !== 'GALLERY') {
            // Disable default mouse interaction while hand is controlling
            controlsRef.current.autoRotate = false;
            
            // Calculate current camera offset from target
            const target = controlsRef.current.target;
            const offset = new THREE.Vector3().subVectors(state.camera.position, target);
            const spherical = new THREE.Spherical().setFromVector3(offset);
            
            // Map Hand X (0..1) to Azimuth (Theta)
            // 0.5 is center. 0 (left) -> rotates camera right (positive theta). 
            // Range: -1.5 rad to 1.5 rad (approx +/- 85 degrees)
            const targetTheta = (0.5 - handPosition.x) * 3.0;
            
            // Map Hand Y (0..1) to Polar (Phi)
            // 0 (Top) -> Look down from higher up (small Phi)
            // 1 (Bottom) -> Look up from lower down (large Phi)
            // Range: 45 degrees to 110 degrees
            const targetPhi = THREE.MathUtils.mapLinear(handPosition.y, 0, 1, Math.PI / 4, Math.PI / 1.6);

            // Smoothly interpolate current spherical coords to target
            const smoothing = 3.0 * delta; // Adjust speed/weight
            
            spherical.theta = THREE.MathUtils.lerp(spherical.theta, targetTheta, smoothing);
            spherical.phi = THREE.MathUtils.lerp(spherical.phi, targetPhi, smoothing);
            
            // Safety clamp
            spherical.makeSafe();

            // Convert back to Cartesian and apply to camera
            const newOffset = new THREE.Vector3().setFromSpherical(spherical);
            state.camera.position.copy(target).add(newOffset);
            state.camera.lookAt(target);
            
            // Sync controls
            controlsRef.current.update();

        } else if (treeState === 'GALLERY') {
            // --- GALLERY MODE: LOCK CAMERA ---
            // Gently bring camera back to center front view so user focuses on photo
            controlsRef.current.autoRotate = false;
            
            const target = controlsRef.current.target; // Usually 0,0,0
            const currentPos = state.camera.position;
            
            // Ideal position: Center front, slightly elevated
            const idealPos = new THREE.Vector3(0, 4, 20); 
            
            // Very slow drift to ideal position
            currentPos.lerp(idealPos, 1.0 * delta);
            state.camera.lookAt(target);
            controlsRef.current.update();
        } else {
            // --- Auto Rotation Fallback ---
            // Auto-rotate slower when in tree mode for majesty
            controlsRef.current.autoRotate = treeState === 'FORMED';
            controlsRef.current.autoRotateSpeed = 0.5;
            controlsRef.current.update();
        }
    }
    
    // Smooth background color transition
    state.scene.background = new THREE.Color('#000502');
  });

  return (
    <>
      <Soundscape />
      <PerspectiveCamera makeDefault position={[0, 4, 20]} fov={50} />
      <OrbitControls 
        ref={controlsRef}
        enablePan={false} 
        enableZoom={true} 
        maxPolarAngle={Math.PI / 1.5}
        minDistance={5}
        maxDistance={40}
        // Increase damping for heavier feel
        enableDamping={true}
        dampingFactor={0.05}
      />

      {/* Lighting - Luxury Gold Setup with Dynamic Shadows */}
      <ambientLight intensity={0.25} color={COLORS.EMERALD} />
      
      <spotLight 
        position={[10, 25, 12]} 
        angle={0.25} 
        penumbra={0.5} 
        intensity={3} 
        color={COLORS.GOLD_LIGHT} 
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0001}
      />
      
      {/* Fill lights for volume */}
      <pointLight position={[-10, 5, -10]} intensity={1} color="#00ffcc" />
      <pointLight position={[0, -5, 5]} intensity={0.5} color={COLORS.GOLD} />

      <Environment preset="lobby" background={false} blur={0.8} />
      
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

      <group position={[0, -2, 0]}>
        <TreeSystem />
      </group>

      <EffectComposer disableNormalPass>
        <Bloom 
          luminanceThreshold={0.65} 
          luminanceSmoothing={0.9} 
          height={300} 
          intensity={1.5} 
        />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
        <Noise opacity={0.02} blendFunction={BlendFunction.OVERLAY} />
      </EffectComposer>
    </>
  );
};

export default Experience;
