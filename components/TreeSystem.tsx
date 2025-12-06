
import React, { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../store';
import { COUNTS, TREE_DIMENSIONS, COLORS } from '../constants';
import { getConePoint, getRandomSpherePoint } from '../utils';

// --- Shaders ---
const FOLIAGE_VERTEX_SHADER = `
  uniform float uProgress;
  uniform float uTime;
  attribute vec3 aChaosPos;
  attribute vec3 aTargetPos;
  attribute float aRandom;
  
  varying vec2 vUv;
  varying float vRandom;
  varying float vHeight;

  // Cubic Ease Out
  float easeOut(float t) {
    return 1.0 - pow(1.0 - t, 3.0);
  }

  void main() {
    vUv = uv;
    vRandom = aRandom;
    
    // Add some individual timing offset
    float p = clamp(uProgress * 1.2 - aRandom * 0.2, 0.0, 1.0);
    p = easeOut(p);

    vec3 pos = mix(aChaosPos, aTargetPos, p);
    
    // Hover animation
    float hover = sin(uTime * 2.0 + aRandom * 10.0) * 0.1 * (1.0 - uProgress); // Only hover in chaos
    pos.y += hover;

    // Tree wind animation
    if(uProgress > 0.8) {
       float wind = sin(uTime * 1.5 + pos.y * 0.5) * 0.05 * (uProgress);
       pos.x += wind;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    
    // Size attenuation
    gl_PointSize = (4.0 * (1.0 + aRandom)) * (20.0 / -mvPosition.z);
    
    vHeight = pos.y;
  }
`;

const FOLIAGE_FRAGMENT_SHADER = `
  varying float vRandom;
  varying float vHeight;
  
  void main() {
    // Circular particle
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;

    // Gradient Color: Emerald at bottom, Gold/Light at top
    vec3 colBottom = vec3(0.01, 0.19, 0.13); // Deep Emerald
    vec3 colTop = vec3(0.1, 0.4, 0.2);
    
    vec3 color = mix(colBottom, colTop, (vHeight + 7.0) / 14.0);
    
    // Gold sparkle
    if (vRandom > 0.85) {
      color = mix(color, vec3(1.0, 0.84, 0.0), 0.8);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

const GLITTER_VERTEX_SHADER = `
  uniform float uProgress;
  uniform float uTime;
  attribute vec3 aChaosPos;
  attribute vec3 aTargetPos;
  attribute float aRandom;
  
  varying float vAlpha;

  // Exponential Ease Out
  float easeOut(float t) {
    return t == 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * t);
  }

  void main() {
    float p = clamp(uProgress * 1.1 - aRandom * 0.1, 0.0, 1.0);
    p = easeOut(p);

    vec3 pos = mix(aChaosPos, aTargetPos, p);
    
    // Chaotic drift
    // In chaos (p=0), drift is large. When formed (p=1), we still want some floating feel for glitter.
    float driftStrength = (1.0 - uProgress) * 0.5 + 0.1; // Always drifting a little
    
    pos.x += sin(uTime * 0.5 + aRandom * 10.0) * driftStrength;
    pos.y += cos(uTime * 0.3 + aRandom * 20.0) * driftStrength;
    pos.z += sin(uTime * 0.4 + aRandom * 30.0) * driftStrength;

    // Sparkle Size
    float breathe = sin(uTime * 3.0 + aRandom * 50.0);
    float size = 2.0 + breathe * 1.0;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = size * (20.0 / -mvPosition.z);
    
    vAlpha = 0.6 + 0.4 * breathe;
  }
`;

const GLITTER_FRAGMENT_SHADER = `
  varying float vAlpha;
  
  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;
    
    // Pure Gold
    gl_FragColor = vec4(1.0, 0.84, 0.0, vAlpha);
  }
`;

const GOLD_DUST_VERTEX_SHADER = `
  uniform float uProgress;
  uniform float uTime;
  attribute vec3 aChaosPos;
  attribute vec3 aTargetPos;
  attribute float aRandom;
  
  varying float vAlpha;

  float easeOut(float t) {
    return 1.0 - pow(1.0 - t, 3.0);
  }

  void main() {
    float p = clamp(uProgress * 1.2 - aRandom * 0.2, 0.0, 1.0);
    p = easeOut(p);

    vec3 pos = mix(aChaosPos, aTargetPos, p);
    
    // Tree wind animation - match Foliage exactly so dust sticks to branches
    if(uProgress > 0.8) {
       float wind = sin(uTime * 1.5 + pos.y * 0.5) * 0.05 * (uProgress);
       pos.x += wind;
    }

    // High frequency sparkle logic
    float twinkle = sin(uTime * 8.0 + aRandom * 100.0);
    // Smaller than foliage (which is ~4.0)
    float size = 1.0 + twinkle * 0.5; 

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    
    gl_PointSize = size * (18.0 / -mvPosition.z);
    
    vAlpha = 0.8 + 0.2 * twinkle;
  }
`;

const GOLD_DUST_FRAGMENT_SHADER = `
  varying float vAlpha;
  
  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;
    
    // Rich Gold
    gl_FragColor = vec4(1.0, 0.85, 0.1, vAlpha);
  }
`;

const SNOW_VERTEX_SHADER = `
  uniform float uTime;
  attribute vec3 aOffset;
  attribute float aScale;
  attribute float aSpeed;
  
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    
    // Downward movement loop
    // Assume Box Height is ~60 units (-20 to 40)
    float yRange = 60.0;
    float fallSpeed = 2.0 * aSpeed;
    
    float y = mod(pos.y + aOffset.y - uTime * fallSpeed, yRange);
    if (y < 0.0) y += yRange; // GLSL mod can be negative depending on implementation, ensuring 0..range
    pos.y = y - 20.0; // Offset to center vertically roughly
    
    // Add random drift x/z
    float drift = sin(uTime * 0.5 + aOffset.x) * 1.5;
    pos.x += drift * 0.2;
    pos.z += cos(uTime * 0.3 + aOffset.z) * 0.5;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    
    // Size attenuation
    gl_PointSize = aScale * (30.0 / -mvPosition.z);
    
    // Fade out at top and bottom boundaries to avoid popping
    float h = (pos.y + 20.0) / yRange; // 0 to 1
    vAlpha = smoothstep(0.0, 0.1, h) * (1.0 - smoothstep(0.9, 1.0, h));
    
    // Twinkle
    vAlpha *= 0.5 + 0.5 * sin(uTime * 3.0 + aOffset.x * 10.0);
  }
`;

const SNOW_FRAGMENT_SHADER = `
  varying float vAlpha;
  
  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;
    
    // Silver White
    gl_FragColor = vec4(0.95, 0.98, 1.0, vAlpha * 0.8);
  }
`;

const FLOATING_VERTEX_SHADER = `
  uniform float uTime;
  attribute vec3 aRandom;
  
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    
    // Gentle floating movement (Lissajous-like figures)
    // Use aRandom components for phase offsets and speed variations
    float time = uTime * 0.5;
    
    pos.x += sin(time * 0.5 + aRandom.x * 10.0) * 0.5;
    pos.y += cos(time * 0.3 + aRandom.y * 10.0) * 0.5;
    pos.z += sin(time * 0.4 + aRandom.z * 10.0) * 0.5;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    
    // Size attenuation
    // Random size variation + breathing
    float size = (2.0 + aRandom.x * 2.0) + sin(time * 2.0 + aRandom.y * 20.0); 
    gl_PointSize = size * (25.0 / -mvPosition.z);
    
    // Twinkle alpha
    // Base alpha + twinkle
    vAlpha = 0.4 + 0.6 * sin(time * 3.0 + aRandom.z * 30.0);
  }
`;

const FLOATING_FRAGMENT_SHADER = `
  varying float vAlpha;
  
  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;
    
    // Silver White
    gl_FragColor = vec4(0.95, 0.98, 1.0, vAlpha);
  }
`;

// --- Components ---

const Foliage: React.FC<{ progress: React.MutableRefObject<number> }> = ({ progress }) => {
  const pointsRef = useRef<THREE.Points>(null);
  
  const { positions, chaosPositions, randoms } = useMemo(() => {
    const pos = new Float32Array(COUNTS.NEEDLES * 3);
    const chaos = new Float32Array(COUNTS.NEEDLES * 3);
    const rnd = new Float32Array(COUNTS.NEEDLES);

    for (let i = 0; i < COUNTS.NEEDLES; i++) {
      const treeP = getConePoint(TREE_DIMENSIONS.HEIGHT, TREE_DIMENSIONS.RADIUS_BASE, Math.random());
      const chaosP = getRandomSpherePoint(TREE_DIMENSIONS.CHAOS_RADIUS);
      
      pos.set(treeP, i * 3);
      chaos.set(chaosP, i * 3);
      rnd[i] = Math.random();
    }
    return { positions: pos, chaosPositions: chaos, randoms: rnd };
  }, []);

  const uniforms = useMemo(() => ({
    uProgress: { value: 0 },
    uTime: { value: 0 }
  }), []);

  useFrame((state) => {
    if (pointsRef.current && pointsRef.current.material) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uProgress.value = progress.current;
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={COUNTS.NEEDLES} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aTargetPos" count={COUNTS.NEEDLES} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aChaosPos" count={COUNTS.NEEDLES} array={chaosPositions} itemSize={3} />
        <bufferAttribute attach="attributes-aRandom" count={COUNTS.NEEDLES} array={randoms} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        vertexShader={FOLIAGE_VERTEX_SHADER}
        fragmentShader={FOLIAGE_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

const GoldDust: React.FC<{ progress: React.MutableRefObject<number> }> = ({ progress }) => {
  const pointsRef = useRef<THREE.Points>(null);
  
  const { positions, chaosPositions, randoms } = useMemo(() => {
    const pos = new Float32Array(COUNTS.GOLD_DUST * 3);
    const chaos = new Float32Array(COUNTS.GOLD_DUST * 3);
    const rnd = new Float32Array(COUNTS.GOLD_DUST);

    for (let i = 0; i < COUNTS.GOLD_DUST; i++) {
      // Use exact same logic as foliage to cover the tree volume
      const treeP = getConePoint(TREE_DIMENSIONS.HEIGHT, TREE_DIMENSIONS.RADIUS_BASE, Math.random());
      const chaosP = getRandomSpherePoint(TREE_DIMENSIONS.CHAOS_RADIUS);
      
      pos.set(treeP, i * 3);
      chaos.set(chaosP, i * 3);
      rnd[i] = Math.random();
    }
    return { positions: pos, chaosPositions: chaos, randoms: rnd };
  }, []);

  const uniforms = useMemo(() => ({
    uProgress: { value: 0 },
    uTime: { value: 0 }
  }), []);

  useFrame((state) => {
    if (pointsRef.current && pointsRef.current.material) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uProgress.value = progress.current;
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={COUNTS.GOLD_DUST} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aTargetPos" count={COUNTS.GOLD_DUST} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aChaosPos" count={COUNTS.GOLD_DUST} array={chaosPositions} itemSize={3} />
        <bufferAttribute attach="attributes-aRandom" count={COUNTS.GOLD_DUST} array={randoms} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        vertexShader={GOLD_DUST_VERTEX_SHADER}
        fragmentShader={GOLD_DUST_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

const Glitter: React.FC<{ progress: React.MutableRefObject<number> }> = ({ progress }) => {
  const pointsRef = useRef<THREE.Points>(null);
  
  const { positions, chaosPositions, randoms } = useMemo(() => {
    const pos = new Float32Array(COUNTS.GLITTER * 3);
    const chaos = new Float32Array(COUNTS.GLITTER * 3);
    const rnd = new Float32Array(COUNTS.GLITTER);

    for (let i = 0; i < COUNTS.GLITTER; i++) {
      // Tree position: A diffused Aura. 
      // Base Radius is significantly wider (* 2.5) and has random noise (+/- 3.0)
      const rNoise = (Math.random() - 0.5) * 6.0;
      const hNoise = (Math.random() - 0.5) * 4.0;
      
      const treeP = getConePoint(
          TREE_DIMENSIONS.HEIGHT * 1.2, 
          TREE_DIMENSIONS.RADIUS_BASE * 2.5 + rNoise, 
          Math.random()
      );
      
      // Vertical spread tweak
      treeP[1] += hNoise; 

      const chaosP = getRandomSpherePoint(TREE_DIMENSIONS.CHAOS_RADIUS * 1.2);
      
      pos.set(treeP, i * 3);
      chaos.set(chaosP, i * 3);
      rnd[i] = Math.random();
    }
    return { positions: pos, chaosPositions: chaos, randoms: rnd };
  }, []);

  const uniforms = useMemo(() => ({
    uProgress: { value: 0 },
    uTime: { value: 0 }
  }), []);

  useFrame((state) => {
    if (pointsRef.current && pointsRef.current.material) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uProgress.value = progress.current;
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={COUNTS.GLITTER} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aTargetPos" count={COUNTS.GLITTER} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aChaosPos" count={COUNTS.GLITTER} array={chaosPositions} itemSize={3} />
        <bufferAttribute attach="attributes-aRandom" count={COUNTS.GLITTER} array={randoms} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        vertexShader={GLITTER_VERTEX_SHADER}
        fragmentShader={GLITTER_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

const Snowfall: React.FC = () => {
    const pointsRef = useRef<THREE.Points>(null);

    const { positions, offsets, scales, speeds } = useMemo(() => {
        const count = COUNTS.SNOW;
        const pos = new Float32Array(count * 3);
        const off = new Float32Array(count * 3);
        const scl = new Float32Array(count);
        const spd = new Float32Array(count);
        
        // Large bounding box for snow environment
        const rangeX = 60;
        const rangeY = 60;
        const rangeZ = 60;

        for(let i=0; i<count; i++) {
            // Random initial position in large box
            pos[i*3] = (Math.random() - 0.5) * rangeX;
            pos[i*3+1] = (Math.random() - 0.5) * rangeY;
            pos[i*3+2] = (Math.random() - 0.5) * rangeZ;
            
            // Random offsets for noise
            off[i*3] = Math.random() * 100;
            off[i*3+1] = Math.random() * 100;
            off[i*3+2] = Math.random() * 100;
            
            // Random scales (small dust to larger flakes)
            scl[i] = Math.random() * 2.0 + 0.5;
            
            // Random speeds
            spd[i] = Math.random() * 0.5 + 0.5;
        }
        return { positions: pos, offsets: off, scales: scl, speeds: spd };
    }, []);

    const uniforms = useMemo(() => ({
        uTime: { value: 0 }
    }), []);

    useFrame((state) => {
        if(pointsRef.current && pointsRef.current.material) {
            const mat = pointsRef.current.material as THREE.ShaderMaterial;
            mat.uniforms.uTime.value = state.clock.elapsedTime;
        }
    });

    return (
        <points ref={pointsRef}>
            <bufferGeometry>
                <bufferAttribute attach="attributes-position" count={COUNTS.SNOW} array={positions} itemSize={3} />
                <bufferAttribute attach="attributes-aOffset" count={COUNTS.SNOW} array={offsets} itemSize={3} />
                <bufferAttribute attach="attributes-aScale" count={COUNTS.SNOW} array={scales} itemSize={1} />
                <bufferAttribute attach="attributes-aSpeed" count={COUNTS.SNOW} array={speeds} itemSize={1} />
            </bufferGeometry>
            <shaderMaterial
                vertexShader={SNOW_VERTEX_SHADER}
                fragmentShader={SNOW_FRAGMENT_SHADER}
                uniforms={uniforms}
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
            />
        </points>
    );
};

const FloatingParticles: React.FC = () => {
    const pointsRef = useRef<THREE.Points>(null);

    const { positions, randoms } = useMemo(() => {
        const count = COUNTS.FLOATING;
        const pos = new Float32Array(count * 3);
        const rnd = new Float32Array(count * 3);
        
        const range = 50; 

        for(let i=0; i<count; i++) {
            pos[i*3] = (Math.random() - 0.5) * range;
            pos[i*3+1] = (Math.random() - 0.5) * range;
            pos[i*3+2] = (Math.random() - 0.5) * range;
            
            rnd[i*3] = Math.random();
            rnd[i*3+1] = Math.random();
            rnd[i*3+2] = Math.random();
        }
        return { positions: pos, randoms: rnd };
    }, []);

    const uniforms = useMemo(() => ({
        uTime: { value: 0 }
    }), []);

    useFrame((state) => {
        if(pointsRef.current && pointsRef.current.material) {
            const mat = pointsRef.current.material as THREE.ShaderMaterial;
            mat.uniforms.uTime.value = state.clock.elapsedTime;
        }
    });

    return (
        <points ref={pointsRef}>
            <bufferGeometry>
                <bufferAttribute attach="attributes-position" count={COUNTS.FLOATING} array={positions} itemSize={3} />
                <bufferAttribute attach="attributes-aRandom" count={COUNTS.FLOATING} array={randoms} itemSize={3} />
            </bufferGeometry>
            <shaderMaterial
                vertexShader={FLOATING_VERTEX_SHADER}
                fragmentShader={FLOATING_FRAGMENT_SHADER}
                uniforms={uniforms}
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
            />
        </points>
    );
};

const Ornaments: React.FC<{ progress: React.MutableRefObject<number> }> = ({ progress }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const { data } = useMemo(() => {
    const d = [];
    for (let i = 0; i < COUNTS.ORNAMENTS; i++) {
      // Bias height for ornaments to look nice
      const yRatio = Math.random() * 0.9;
      const treeP = getConePoint(TREE_DIMENSIONS.HEIGHT, TREE_DIMENSIONS.RADIUS_BASE * 1.1, yRatio); // Slightly outside foliage
      const chaosP = getRandomSpherePoint(TREE_DIMENSIONS.CHAOS_RADIUS);
      const scale = 0.2 + Math.random() * 0.3;
      
      // Assign a color
      // Logic adjusted: More Silver, MORE Red, rest Gold.
      const rnd = Math.random();
      let color = COLORS.GOLD;
      if (rnd > 0.65) {
          color = COLORS.RED_VELVET; // 35% Red (1.0 - 0.65)
      } else if (rnd > 0.35) {
          color = COLORS.SILVER;     // 30% Silver (0.65 - 0.35)
      } else {
          color = COLORS.GOLD;       // 35% Gold (0.35 - 0.0)
      }

      d.push({ 
          treeP, 
          chaosP, 
          scale, 
          color, 
          speed: 0.5 + Math.random() * 1.5,
          phase: Math.random() * Math.PI * 2
      });
    }
    return { data: d };
  }, []);

  // Init colors once
  React.useLayoutEffect(() => {
    if (meshRef.current) {
        data.forEach((item, i) => {
            meshRef.current!.setColorAt(i, item.color);
        });
        meshRef.current.instanceColor!.needsUpdate = true;
    }
  }, [data]);

  useFrame((state) => {
    if (!meshRef.current) return;
    const time = state.clock.elapsedTime;
    
    // Lerp instances
    data.forEach((item, i) => {
      // Individual progress ease
      const p = THREE.MathUtils.clamp(progress.current * item.speed, 0, 1);
      // Cubic ease
      const ease = 1 - Math.pow(1 - p, 3);

      // --- Physics Refinement ---
      
      // 1. Chaotic Drift (Damping effect in Chaos state)
      // When formed (p=1), drift is 0. When chaos (p=0), drift is max.
      const driftIntensity = (1.0 - ease) * 0.5;
      const driftX = Math.sin(time * 0.5 + item.phase) * driftIntensity;
      const driftY = Math.cos(time * 0.3 + item.phase) * driftIntensity;
      const driftZ = Math.sin(time * 0.4 + item.phase) * driftIntensity;
      
      const chaosPos = new THREE.Vector3(
          item.chaosP[0] + driftX,
          item.chaosP[1] + driftY,
          item.chaosP[2] + driftZ
      );

      // 2. Heavy Sway (Wobble when formed)
      // Simulating heavy object inertia hanging on a branch
      const swayIntensity = ease * 0.08; // Only sway when formed
      const swayX = Math.sin(time * 2.0 + item.phase) * swayIntensity;
      const swayY = Math.sin(time * 4.0 + item.phase) * swayIntensity * 0.5; // Vertical bob
      const swayZ = Math.cos(time * 1.8 + item.phase) * swayIntensity;

      const treePos = new THREE.Vector3(
          item.treeP[0] + swayX,
          item.treeP[1] + swayY,
          item.treeP[2] + swayZ
      );

      // 3. Arrival Wobble (The "pronounced wobble" when forming)
      // We detect the transition phase (e.g., 0.8 to 0.99) and add high frequency vibration
      let arrivalWobble = 0;
      if (p > 0.7 && p < 1.0) {
          const wPhase = (p - 0.7) / 0.3; // 0 to 1
          arrivalWobble = Math.sin(wPhase * 20.0) * (1.0 - wPhase) * 0.2;
      }

      // Interpolate
      const finalPos = new THREE.Vector3().lerpVectors(chaosPos, treePos, ease);
      finalPos.x += arrivalWobble;
      finalPos.z += arrivalWobble; // shake horizontally

      // Rotate while flying, stabilize when formed
      dummy.position.copy(finalPos);
      
      // Rotation logic: Spin fast in chaos, settle to slow sway in tree
      const rotSpeed = THREE.MathUtils.lerp(1.0, 0.1, ease);
      dummy.rotation.set(
          time * rotSpeed + item.phase, 
          time * rotSpeed * 0.5 + item.phase, 
          0
      );
      
      dummy.scale.setScalar(item.scale * (0.5 + 0.5 * ease)); // Grow when forming

      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, COUNTS.ORNAMENTS]} castShadow receiveShadow>
      <sphereGeometry args={[1, 16, 16]} />
      <meshStandardMaterial 
        roughness={0.1} 
        metalness={0.9} 
        envMapIntensity={1.5}
      />
    </instancedMesh>
  );
};

// --- Photos / Polaroids ---

const POLAROID_IMAGES = [
    "https://img.heliar.top/file/1765022248298_edf7c5f7b2611d8dda496e8585cd729d.jpg",
    "https://img.heliar.top/file/1765022254964_d2209c2c6db702da28dee122076b4920.jpg",
    "https://img.heliar.top/file/1765022245539_062bb89b58afe1e8a6db5d4c543e46e2.jpg",
    "https://img.heliar.top/file/1765022253328_8ed7254ad1e78aa9ffdd477a23569b75.jpg",
    "https://img.heliar.top/file/1765022252585_7f2c8589ea5e6ffaa449e787e17a716b.jpg",
    "https://img.heliar.top/file/1765022234991_7d4cd12f5e3878e011ca0cc7c02102b6.jpg",
    "https://img.heliar.top/file/1765027220745_1c7a04ec9b161c6e0c58928bc78a7814.jpg",
    "https://img.heliar.top/file/1765027532982_e548a53a6476e93b4234d92bab411725.jpg",
    "https://img.heliar.top/file/1765027527142_d71b2b619af613e078eccfec61b06d5d.jpg",
    "https://img.heliar.top/file/1765027527855_b76eb72616d0e5e73526a49d821c7fd0.jpg",
    "https://img.heliar.top/file/1765027517538_bef54e39764a7d33fb292550bf3ba103.jpg",
    "https://img.heliar.top/file/1765027514508_b5ba15d693dec6c051d0c111f1f226f9.jpg",
    "https://img.heliar.top/file/1765027509239_b1b331c263cc0d24c61f6815f8b9b8d6.jpg",
    "https://img.heliar.top/file/1765027506074_af5fb806d451c25521832226f44624e2.jpg",
    "https://img.heliar.top/file/1765027510136_a65ae57813e04194e233bf99c959d47b.jpg",
    "https://img.heliar.top/file/1765027506007_3880725ceda02d80fd061109821bf2e5.jpg",
    "https://img.heliar.top/file/1765027482584_879022c8ab5e43e96b120be5c385e768.jpg",
    "https://img.heliar.top/file/1765027470042_634e713659c85cd1c0c71e7eebb74618.jpg",
    "https://img.heliar.top/file/1765027474305_689d4370afe12ff4843a5186f6797a01.jpg",
    "https://img.heliar.top/file/1765027469191_464b90cb88baf72f3ec09e5cc70eda57.jpg",
    "https://img.heliar.top/file/1765027434874_8d38d1a54e857cba64aa8edae209aee3.jpg",
    "https://img.heliar.top/file/1765027453079_91f6bbce4910ce436a4b38dc6d8e2662.jpg",
    "https://img.heliar.top/file/1765029073409_2c35fc38164c32867ece8012aa6704fb.jpg",
    "https://img.heliar.top/file/1765029077492_13dff00f77fa8bb83bac1daf4628dc89.jpg",
    "https://img.heliar.top/file/1765029075600_b6c3bf6a9003144ac70793a458a71736.jpg",
    "https://img.heliar.top/file/1765029076660_a3c0f00058bbf93a27e95507a07db668.jpg",
    "https://img.heliar.top/file/1765029075974_09c2cea1b173b8513799fe0868dffc90.jpg",
    "https://img.heliar.top/file/1765029084164_64ae2d2cbf7ef238a65562ebcba3013e.jpg",
    "https://img.heliar.top/file/1765029089840_e87f12653972c08d6d53949c1b5ca8e1.jpg",
    "https://img.heliar.top/file/1765029086981_d10e3781020a703372264a8800f98ed7.jpg",
    "https://img.heliar.top/file/1765029083740_ec3b23fb100aaa94cd26fce70ab46959.jpg",
    "https://img.heliar.top/file/1765029088834_f1f92b624c0fdb241e08df91778d5a63.jpg",
    "https://img.heliar.top/file/1765029090650_a44c2f538a087ac06b661ec904ae8edb.jpg",
    "https://img.heliar.top/file/1765029089868_e76a5e7e29ac4bf3b615b5e4ee542fc2.jpg",
    "https://img.heliar.top/file/1765029090469_b2f65e2f0be7f1738e0f7e3f30697fbd.jpg",
    "https://img.heliar.top/file/1765022234259_4d703d7834b69c43a206da544414ef71.jpg",
    "https://img.heliar.top/file/1765034433637_a4f3ac091f4ba43d1cee6d4f9db78b6d.jpg",
    "https://img.heliar.top/file/1765034444027_2206cd8f4bf27d37c51d2f8c54b9be14.jpg",
    "https://img.heliar.top/file/1765034447415_fc4d6f81fa06edcfa081f4ec24327acf.jpg",
    "https://img.heliar.top/file/1765034470469_7bf5ad9d0a0dc8af0558adf2ce826e80.jpg",
    "https://img.heliar.top/file/1765035829484_8197fc8556a1f7230de3db4842853218.jpg",
    "https://img.heliar.top/file/1765035819199_3a517da544b803a0ac4e477c769049b1.jpg",
    "https://img.heliar.top/file/1765035801662_4db8db42c3407320530565fc82f06828.jpg",
    "https://img.heliar.top/file/1765035801728_6d68eec0e506b5ee1394e1ba270b32de.jpg",
    "https://img.heliar.top/file/1765035799509_e49db93544f74d8452fa31b3ca9b6909.jpg",
    "https://img.heliar.top/file/1765035799470_f922b3de1c718cd018a5b154cae7f1b3.jpg",
    "https://img.heliar.top/file/1765035791774_315f6253ce7786aa389edab69cc533bb.jpg",
    "https://img.heliar.top/file/1765035789561_ea2817396e3e5838a959f909ecad3c43.jpg",
    "https://img.heliar.top/file/1765035790413_fbf1f792121db70fe42a95dbe57c6136.jpg",
    "https://img.heliar.top/file/1765035791125_3fc2cee92aabd0607363f79dc4085179.jpg",
    "https://img.heliar.top/file/1765035788324_3e33a5ad725367bc17dd7e178327c6dd.jpg",
    "https://img.heliar.top/file/1765035781634_d06a101844a3ba2661437d7a805b5e9d.jpg",
    "https://img.heliar.top/file/1765035781067_355fdd019f0ec257e2805d64475ac7d1.jpg",
    "https://img.heliar.top/file/1765035780480_5af108fb14fc008929491fd671e4c52b.jpg",
    "https://img.heliar.top/file/1765035772734_6073c8c603e7acb9cc0f4e8dc945b4af.jpg"
];

const PolaroidItem: React.FC<{ 
    url: string; 
    chaosP: [number, number, number]; 
    treeP: [number, number, number]; 
    index: number; 
    progress: React.MutableRefObject<number>; 
    activePhotoIndex: number;
    treeState: string;
    isMagnified: boolean;
    panPosition: { x: number; y: number };
}> = ({ url, chaosP, treeP, index, progress, activePhotoIndex, treeState, isMagnified, panPosition }) => {
    const groupRef = useRef<THREE.Group>(null);
    const texture = useTexture(url);
    
    // Store animated values ref to avoid state re-renders
    const currentScale = useRef(0.8);

    const isGallery = treeState === 'GALLERY';
    const isActive = isGallery && index === activePhotoIndex;

    useFrame((state, delta) => {
        if (!groupRef.current) return;
        
        const time = state.clock.elapsedTime;
        // Use same ease as system
        const ease = 1 - Math.pow(1 - progress.current, 4);
        
        let targetPos = new THREE.Vector3();
        let targetScale = 0.8;
        let targetLookAt = state.camera.position;

        if (isGallery) {
             if (isActive) {
                 // Active Photo: Moves to front center, large
                 // If magnified, come closer and apply Pan offset
                 if (isMagnified) {
                     targetPos.set(panPosition.x, 4.5 + panPosition.y, 17); // Closer to camera (20)
                     targetScale = 6.0; // Huge zoom
                 } else {
                     targetPos.set(0, 4.5, 14); 
                     targetScale = 3.5;
                 }
                 // Keep looking at camera
                 targetLookAt = state.camera.position;
             } else {
                 // Inactive Photos: Float in background (Chaos positions)
                 targetPos.set(chaosP[0], chaosP[1], chaosP[2]);
                 targetScale = 0.5;
             }
        } else {
            // Standard Dual Position Logic
            const x = THREE.MathUtils.lerp(chaosP[0], treeP[0], ease);
            const y = THREE.MathUtils.lerp(chaosP[1], treeP[1], ease);
            const z = THREE.MathUtils.lerp(chaosP[2], treeP[2], ease);
            
            // Add bobbing
            const bobOffset = Math.sin(time * 2.0 + index * 100) * 0.2; 
            targetPos.set(x, y + bobOffset, z);
            targetScale = 0.8;
        }

        // Smoothly interpolate current position to target
        const speed = isGallery ? 1.2 : 5; 
        
        groupRef.current.position.lerp(targetPos, speed * delta);
        
        // Scale interpolation
        currentScale.current = THREE.MathUtils.lerp(currentScale.current, targetScale, speed * delta);
        groupRef.current.scale.setScalar(currentScale.current);

        // Orientation
        // While magnified and panning, don't necessarily look at camera if you want flat panning?
        // Actually billboard behavior is fine for a flat photo
        groupRef.current.lookAt(targetLookAt);

        // Animations based on state
        if (isGallery && isActive) {
            // No rotation when magnified for clear view
            if (!isMagnified) {
               groupRef.current.rotateZ(Math.sin(time) * 0.02);
            }
        } else {
            // Whimsical float for others
            const tilt = Math.sin(time * 1.5 + index * 50) * 0.15;
            groupRef.current.rotateZ(tilt);
            const twist = Math.sin(time * 0.5 + index * 20) * 0.1;
            groupRef.current.rotateY(twist);
        }
    });

    return (
        <group ref={groupRef}>
            {/* Paper backing */}
            <mesh castShadow receiveShadow>
                <boxGeometry args={[1.2, 1.5, 0.02]} />
                <meshStandardMaterial 
                  color="#fffbf0" 
                  roughness={0.6} 
                  transparent 
                  opacity={isGallery && !isActive ? 0.3 : 1.0} // Fade out inactive
                />
            </mesh>
            {/* Photo Image */}
            <mesh position={[0, 0.15, 0.02]} receiveShadow>
                <planeGeometry args={[1.0, 1.0]} />
                <meshBasicMaterial 
                  map={texture} 
                  toneMapped={false} 
                  transparent
                  opacity={isGallery && !isActive ? 0.3 : 1.0}
                />
            </mesh>
        </group>
    );
};

const Polaroids: React.FC<{ progress: React.MutableRefObject<number> }> = ({ progress }) => {
    const { treeState, activePhotoIndex, isMagnified, panPosition } = useStore();
    
    const { data } = useMemo(() => {
        const d = [];
        for(let i=0; i<COUNTS.POLAROIDS; i++) {
             const treeP = getConePoint(TREE_DIMENSIONS.HEIGHT, TREE_DIMENSIONS.RADIUS_BASE * 1.3, (i + 0.5) / COUNTS.POLAROIDS);
             // Jitter
             treeP[0] += (Math.random() - 0.5) * 0.5;
             treeP[2] += (Math.random() - 0.5) * 0.5;
             
             const chaosP = getRandomSpherePoint(TREE_DIMENSIONS.CHAOS_RADIUS * 0.8);
             d.push({ treeP, chaosP });
        }
        return { data: d };
    }, []);

    return (
        <group>
            {data.map((item, i) => (
                <PolaroidItem 
                    key={i}
                    url={POLAROID_IMAGES[i % POLAROID_IMAGES.length]}
                    chaosP={item.chaosP as [number, number, number]}
                    treeP={item.treeP as [number, number, number]}
                    index={i}
                    progress={progress}
                    activePhotoIndex={activePhotoIndex}
                    treeState={treeState}
                    isMagnified={isMagnified}
                    panPosition={panPosition}
                />
            ))}
        </group>
    );
}

// --- Main System ---

const TreeSystem: React.FC = () => {
  const { targetProgress } = useStore();
  const currentProgress = useRef(1); // Start formed

  useFrame((state, delta) => {
    // Smooth damp towards target state
    currentProgress.current = THREE.MathUtils.damp(
      currentProgress.current,
      targetProgress,
      2, // Lambda (smoothing speed)
      delta
    );
  });

  return (
    <group>
      <Snowfall />
      <FloatingParticles />
      <Glitter progress={currentProgress} />
      <GoldDust progress={currentProgress} />
      <Foliage progress={currentProgress} />
      <Ornaments progress={currentProgress} />
      <Polaroids progress={currentProgress} />
      
      {/* Tree Top Star - casts shadow */}
      <mesh position={[0, TREE_DIMENSIONS.HEIGHT / 2 + 0.5, 0]} castShadow>
         <octahedronGeometry args={[0.8, 0]} />
         <meshStandardMaterial 
            color={COLORS.GOLD} 
            emissive={COLORS.GOLD} 
            emissiveIntensity={2} 
            toneMapped={false} 
         />
      </mesh>
    </group>
  );
};

export default TreeSystem;
