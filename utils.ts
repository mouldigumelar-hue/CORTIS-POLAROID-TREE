import * as THREE from 'three';
import { TREE_DIMENSIONS } from './constants';

export const getRandomSpherePoint = (radius: number): [number, number, number] => {
  const u = Math.random();
  const v = Math.random();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);
  const r = Math.cbrt(Math.random()) * radius;
  const sinPhi = Math.sin(phi);
  return [
    r * sinPhi * Math.cos(theta),
    r * sinPhi * Math.sin(theta),
    r * Math.cos(phi)
  ];
};

export const getConePoint = (height: number, baseRadius: number, yRatio: number): [number, number, number] => {
  // y goes from -height/2 to height/2 generally, but for a tree let's do 0 to height
  const y = yRatio * height - (height / 2);
  const r = (1 - yRatio) * baseRadius; // Radius gets smaller as we go up
  const theta = Math.random() * Math.PI * 2;
  
  // Add some noise to make it organic
  const rNoise = (Math.random() - 0.5) * 0.5;
  const finalR = Math.max(0, r + rNoise);
  
  return [
    finalR * Math.cos(theta),
    y,
    finalR * Math.sin(theta)
  ];
};

export const getSpiralPoint = (height: number, baseRadius: number, idx: number, total: number): [number, number, number] => {
  const yRatio = idx / total;
  const y = yRatio * height - (height / 2);
  const r = (1 - yRatio) * baseRadius;
  const theta = yRatio * Math.PI * 20; // 10 loops
  
  return [
    r * Math.cos(theta),
    y,
    r * Math.sin(theta)
  ];
};
