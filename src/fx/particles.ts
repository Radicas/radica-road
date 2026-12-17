// @ts-nocheck
import * as THREE from 'three';
import { transparent } from '../world/sky';
import { size, transparent } from './wonders';
import { canvas, scene } from '../core/refs';
import { sky } from '../world/sky';

/* ---------- 空气中的浮尘 / 雪 / 萤火 ---------- */
export let motes, moteMat, motePos;
(() => {
  const N = 620;
  motePos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++){
    motePos[i * 3]     = (Math.random() - 0.5) * 155;
    motePos[i * 3 + 1] = Math.random() * 48;
    motePos[i * 3 + 2] = -Math.random() * 195 + 15;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const cx2 = cv.getContext('2d');
  const rg = cx2.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  cx2.fillStyle = rg; cx2.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  moteMat = new THREE.PointsMaterial({ size: 0.62, map: tex, transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending });
  motes = new THREE.Points(g, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);
})();

