// @ts-nocheck
import * as THREE from 'three';
import { mat } from '../core/geom';
import { transparent } from '../world/sky';
import { transparent } from '../fx/wonders';
import { canvas, scene } from '../core/refs';
import { sky } from '../world/sky';

/* ---------- 夜间车灯：路面光斑 + 光锥 + 真实聚光 ---------- */
export let lampPool, headLights = [], lampGlow = null;
(() => {
  /* 光斑贴图：一条连续的投光带，近亮远淡，两端收口 */
  const W = 192, H = 384;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c2 = cv.getContext('2d');
  const img = c2.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++){
    const u = 1 - y / (H - 1);          // 1 = 近端
    const halfW = 48 + (1 - u) * 84;
    const dist = 4 + (1 - u) * 78;
    const along = Math.exp(-(dist - 4) / 52) * Math.min(1, (dist - 3.0) / 2.0) * Math.min(1, (1 - u) / 0.10);
    for (let x = 0; x < W; x++){
      const dx = Math.abs(x - W / 2 + 0.5) / halfW;
      if (dx > 1.35) continue;
      const side = Math.max(0, 1 - dx * dx);
      const core = Math.exp(-dx * dx * 7) * 0.12;
      let a = (Math.pow(side, 1.6) * 0.46 + core) * along;
      if (a <= 0.003) continue;
      const k = (y * W + x) * 4;
      d[k] = 255; d[k + 1] = 231; d[k + 2] = 176; d[k + 3] = Math.min(1, a) * 255;
    }
  }
  c2.putImageData(img, 0, 0);
  const baseTex = new THREE.CanvasTexture(cv);
  baseTex.minFilter = THREE.LinearFilter;
  baseTex.wrapS = THREE.ClampToEdgeWrapping;
  baseTex.wrapT = THREE.ClampToEdgeWrapping;

  lampPool = new THREE.Group();
  lampPool.userData.segs = [];
  const SEGS = [[17.5, 2 / 3], [43.5, 1 / 3], [69.5, 0.0]];
  for (const sx of [-1, 1]){
    for (const [off, vy] of SEGS){
      const tx = baseTex.clone();
      tx.needsUpdate = true;
      tx.offset.set(0, vy);
      tx.repeat.set(1, 1 / 3);
      const mt = new THREE.MeshBasicMaterial({ map: tx, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(16, 26), mt);
      p.rotation.x = -Math.PI / 2;
      p.userData.off = off; p.userData.sx = sx;
      lampPool.add(p);
      lampPool.userData.segs.push(p);
    }
  }
  lampPool.frustumCulled = false;
  scene.add(lampPool);

  /* 光锥贴图：纵向橄榄形，中段最实 */
  const bw = 64, bh = 256;
  const bc = document.createElement('canvas'); bc.width = bw; bc.height = bh;
  const b2 = bc.getContext('2d');
  const bimg = b2.createImageData(bw, bh);
  const bd = bimg.data;
  for (let y = 0; y < bh; y++){
    const v = y / (bh - 1);
    const along = Math.pow(Math.sin(Math.PI * v), 0.85);
    for (let x = 0; x < bw; x++){
      const dx = Math.abs(x - bw / 2) / (bw * 0.5);
      const side = Math.max(0, 1 - dx * dx);
      const a = along * Math.pow(side, 1.4);
      const k = (y * bw + x) * 4;
      bd[k] = 255; bd[k + 1] = 238; bd[k + 2] = 205; bd[k + 3] = a * 255;
    }
  }
  b2.putImageData(bimg, 0, 0);
  const btex = new THREE.CanvasTexture(bc);
  btex.minFilter = THREE.LinearFilter;

  const beamMat = new THREE.MeshBasicMaterial({ map: btex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beams = new THREE.Group();
  const LAYER = [[2.6, 0.050], [3.7, 0.030], [4.9, 0.016]];
  for (const sx of [-1, 1]){
    for (const [rad, op] of LAYER){
      const bm = new THREE.Mesh(new THREE.ConeGeometry(rad, 30, 10, 1, true), beamMat.clone());
      bm.material.opacity = 0;
      bm.userData.op = op;
      bm.rotation.x = Math.PI / 2;
      bm.position.set(sx * 0.66, 0, -16.4);
      beams.add(bm);
    }
  }
  beams.frustumCulled = false;
  lampPool.userData.beams = beams;
  scene.add(beams);

  /* 灯口光晕 */
  const gw = 96;
  const gc = document.createElement('canvas'); gc.width = gw; gc.height = gw;
  const g2 = gc.getContext('2d');
  const gg = g2.createRadialGradient(gw/2, gw/2, 1, gw/2, gw/2, gw/2);
  gg.addColorStop(0, 'rgba(255,250,235,1)');
  gg.addColorStop(0.25, 'rgba(255,238,200,0.55)');
  gg.addColorStop(1, 'rgba(255,225,170,0)');
  g2.fillStyle = gg; g2.fillRect(0, 0, gw, gw);
  const gtex = new THREE.CanvasTexture(gc);
  const gmat = new THREE.SpriteMaterial({ map: gtex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  lampGlow = new THREE.Group();
  for (const sx of [-1, 1]){
    const sp = new THREE.Sprite(gmat);
    sp.scale.set(0.52, 0.34, 1);
    sp.position.set(sx * 0.74, 0.66, -2.06);
    lampGlow.add(sp);
  }
  lampGlow.userData.mat = gmat;
})();

export const moonLight = new THREE.DirectionalLight(0x9ec8ff, 0);
scene.add(moonLight);
scene.add(moonLight.target);

