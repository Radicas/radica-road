// @ts-nocheck
import { BIOME_LEN, biomeAt, groundY, roadDX, roadX, roadY, terrainY } from './path';
import { NOTE_SIGN, noteFor } from '../core/notes';
import { Builder, C, TPL, mat } from '../core/geom';
import { sky, water } from './sky';
import { M } from '../core/materials';
import { keys } from '../vehicle/eggs';
import { CHUNKS_AHEAD, CHUNKS_BEHIND, CHUNK_LEN, ROAD_HALF } from '../core/config';
import { scene } from '../core/refs';
import { state } from '../core/state';
import { clamp, lerp, mulberry32, smooth, vnoise } from '../core/util';
import * as THREE from 'three';

/* =========================================================
   7. 分块生成
   ========================================================= */
export const chunks = new Map();
export const chunkQueue = [];

export function buildChunk(ci){
  const s0 = ci * CHUNK_LEN;
  const rng = mulberry32(ci * 7919 + 104729);
  const group = new THREE.Group();
  group.position.z = 0;

  /* ---------- 地形 ---------- */
  const ROWS = CHUNK_LEN / 4 + 1;
  const COLS = 48;
  const LAT_MAX = 760;
  const posArr = new Float32Array(ROWS * COLS * 3);
  const colArr = new Float32Array(ROWS * COLS * 3);
  const idxArr = [];
  const rowAmp = new Float32Array(ROWS);
  const rowG  = new Float32Array(ROWS * 6);
  const rowSnow = new Float32Array(ROWS);
  const rowWater = new Float32Array(ROWS);

  const cA = new THREE.Color(), cB = new THREE.Color();
  const g1 = new THREE.Color(), g2 = new THREE.Color();

  for (let r = 0; r < ROWS; r++){
    const s = s0 + r * 4;
    const bp = biomeAt(s);
    rowAmp[r] = lerp(bp.a.amp, bp.b.amp, bp.f);
    rowSnow[r] = lerp(bp.a.snow, bp.b.snow, bp.f);
    rowWater[r] = lerp(bp.a.water, bp.b.water, bp.f);
    cA.setHex(bp.a.g1); cB.setHex(bp.b.g1); g1.copy(cA).lerp(cB, bp.f);
    cA.setHex(bp.a.g2); cB.setHex(bp.b.g2); g2.copy(cA).lerp(cB, bp.f);
    rowG[r * 6 + 0] = g1.r; rowG[r * 6 + 1] = g1.g; rowG[r * 6 + 2] = g1.b;
    rowG[r * 6 + 3] = g2.r; rowG[r * 6 + 4] = g2.g; rowG[r * 6 + 5] = g2.b;
  }

  for (let r = 0; r < ROWS; r++){
    const s = s0 + r * 4;
    const cx = roadX(s), amp = rowAmp[r], ry = roadY(s);
    for (let c = 0; c < COLS; c++){
      const t = (c / (COLS - 1)) * 2 - 1;
      const lat = Math.sign(t || 1) * Math.pow(Math.abs(t), 2.0) * LAT_MAX;
      const y = ry * (1 - smooth(70, 300, Math.abs(lat))) + terrainY(s, lat, amp, rowWater[r]);
      const i3 = (r * COLS + c) * 3;
      posArr[i3]     = cx + lat;
      posArr[i3 + 1] = y;
      posArr[i3 + 2] = -s;

      // 顶点色：低处 g1 → 高处 g2，加噪声，雪线以上转白
      const up = clamp((y + 6) / 34, 0, 1);
      const nz = vnoise(s * 0.08 + 3.1, lat * 0.08 + 7.7);
      let mix = clamp(up * 0.85 + nz * 0.28 - 0.12, 0, 1);
      const r1 = rowG[r * 6], g_1 = rowG[r * 6 + 1], b1 = rowG[r * 6 + 2];
      const r2 = rowG[r * 6 + 3], g_2 = rowG[r * 6 + 4], b2 = rowG[r * 6 + 5];
      let cr = lerp(r1, r2, mix), cg = lerp(g_1, g_2, mix), cb = lerp(b1, b2, mix);
      const sn = rowSnow[r];
      if (sn > 0){
        const snowMix = clamp((y - 12) / 26, 0, 1) * sn * (0.65 + nz * 0.5);
        cr = lerp(cr, 0.94, snowMix); cg = lerp(cg, 0.96, snowMix); cb = lerp(cb, 0.99, snowMix);
      }
      let shade = 0.92 + nz * 0.16;
      if (y < -1.0) shade *= lerp(1, 0.62, clamp((-y) / 9, 0, 1));
      colArr[i3] = cr * shade; colArr[i3 + 1] = cg * shade; colArr[i3 + 2] = cb * shade;
    }
  }
  for (let r = 0; r < ROWS - 1; r++){
    for (let c = 0; c < COLS - 1; c++){
      const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
      idxArr.push(a, b, d, b, e, d);
    }
  }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  tGeo.setIndex(idxArr);
  tGeo.computeVertexNormals();
  tGeo.computeBoundingSphere();
  const tMesh = new THREE.Mesh(tGeo, M.terra);
  tMesh.receiveShadow = true;
  group.add(tMesh);

  /* ---------- 路面 ---------- */
  const RC = 5;
  const rPos = new Float32Array(ROWS * RC * 3);
  const rUv  = new Float32Array(ROWS * RC * 2);
  const rIdx = [];
  for (let r = 0; r < ROWS; r++){
    const s = s0 + r * 4;
    const cx = roadX(s), ry = roadY(s);
    const dx = roadDX(s);
    // 沿法线方向偏移，使路面宽度在弯道处保持一致
    const nx = 1 / Math.sqrt(1 + dx * dx), nz = dx / Math.sqrt(1 + dx * dx);
    for (let c = 0; c < RC; c++){
      const t = c / (RC - 1);
      const lat = (t * 2 - 1) * ROAD_HALF;
      const i3 = (r * RC + c) * 3, i2 = (r * RC + c) * 2;
      rPos[i3]     = cx + nx * lat;
      rPos[i3 + 1] = ry + 0.06;
      rPos[i3 + 2] = -s + nz * lat;
      rUv[i2] = t;
      rUv[i2 + 1] = s / 8;
    }
  }
  for (let r = 0; r < ROWS - 1; r++){
    for (let c = 0; c < RC - 1; c++){
      const a = r * RC + c, b = a + 1, d = a + RC, e = d + 1;
      rIdx.push(a, b, d, b, e, d);
    }
  }
  const rdGeo = new THREE.BufferGeometry();
  rdGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  rdGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
  rdGeo.setIndex(rIdx);
  rdGeo.computeVertexNormals();
  const rdMesh = new THREE.Mesh(rdGeo, M.road);
  rdMesh.receiveShadow = true;
  group.add(rdMesh);

  /* ---------- 道具 ---------- */
  const b = new Builder();
  const tint = new THREE.Color();

  const addTree = (kind, x, y, z, s, bp) => {
    const sc = 0.8 + rng() * 0.75;
    const ry = rng() * Math.PI * 2;
    const rr2 = (a, bb) => a + rng() * (bb - a);

    if (kind === 'pine'){
      const h = 8.2 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.16 * sc, z, ry, 1.75 * sc, 0.36 * sc, 1.75 * sc), C.trunkD, 0.05);
      b.add(TPL.cyl5, mat(x, y + h * 0.30, z, ry, 0.66 * sc, h * 0.62, 0.66 * sc), C.trunk, 0.05);
      const snw = bp ? lerp(bp.a.snow, bp.b.snow, bp.f) : 0;
      for (let i = 0; i < 6; i++){
        const t = i / 5;
        const rad = (2.55 - 1.95 * t) * sc;
        const hh = (2.30 - 0.98 * t) * sc;
        const cy = y + h * (0.20 + 0.132 * i);
        b.add(TPL.cone,
          mat(x + rr2(-0.11, 0.11) * sc, cy + hh * 0.5, z + rr2(-0.11, 0.11) * sc,
              ry + i * 0.92, rad, hh, rad),
          i % 2 ? C.pine2 : C.pine, 0.09);
        // 高处积雪
        if (snw > 0.4 && i >= 2){
          b.add(TPL.cone,
            mat(x, cy + hh * 0.735, z, ry + i * 0.92 + 0.3,
                rad * 1.00, hh * 0.44, rad * 1.00), C.snowC, 0.03);
        }
      }
    } else if (kind === 'palm'){
      const h = 8.8 * sc;
      const lean = 0.10 + rng() * 0.16;
      for (let i = 0; i < 4; i++){
        const t0 = i / 4, t1 = (i + 1) / 4, seg = h / 4;
        const b0 = lean * h * t0 * t0 * 1.6, b1 = lean * h * t1 * t1 * 1.6;
        b.add(TPL.cyl5,
          mat(x + (b0 + b1) * 0.5, y + h * (t0 + t1) * 0.5, z, ry,
              (0.40 - 0.07 * i) * sc, seg * 1.04, (0.40 - 0.07 * i) * sc, 0, -(b1 - b0) / seg),
          C.wood, 0.05);
      }
      const tx = x + lean * h * 1.6, ty = y + h, tz = z;
      for (let i = 0; i < 10; i++){
        const a = (i / 10) * Math.PI * 2 + rng() * 0.35;
        b.add(TPL.cone,
          mat(tx + Math.cos(a) * 1.75, ty + 0.02, tz + Math.sin(a) * 1.75,
              -a + Math.PI / 2, 3.1, 0.26, 0.95, 0.55 + rng() * 0.35, 0.0),
          i % 2 ? C.palmL : C.leaf, 0.10);
      }
      for (let i = 0; i < 3; i++){
        const a = ry + i * 2.09;
        b.add(TPL.ico, mat(tx + Math.cos(a) * 0.42, ty - 0.24, tz + Math.sin(a) * 0.42, a,
            0.26, 0.24, 0.26), C.trunkD, 0.08);
      }
    } else if (kind === 'cactus'){
      const h = 3.6 * sc;
      b.add(TPL.cyl, mat(x, y + h * 0.5, z, ry, 1.05 * sc, h, 1.05 * sc), C.cactus, 0.09);
      b.add(TPL.ico, mat(x, y + h * 0.98, z, ry, 0.55 * sc, 0.40 * sc, 0.55 * sc), C.cactus, 0.08);
      b.add(TPL.cyl, mat(x + 0.82 * sc, y + h * 0.62, z, 0, 0.60 * sc, 1.50 * sc, 0.60 * sc), C.cactus, 0.09);
      b.add(TPL.cyl, mat(x + 0.82 * sc, y + h * 0.92, z, 0, 0.40 * sc, 0.88 * sc, 0.40 * sc), C.cactus, 0.09);
      b.add(TPL.cyl, mat(x - 0.72 * sc, y + h * 0.50, z + 0.1 * sc, 0, 0.50 * sc, 1.15 * sc, 0.50 * sc), C.cactus, 0.09);
      for (let i = 0; i < 4; i++){
        const a = ry + i * 1.57;
        b.add(TPL.cone,
          mat(x + Math.cos(a) * 0.50 * sc, y + h * (0.30 + i * 0.16), z + Math.sin(a) * 0.50 * sc,
              a, 0.15 * sc, 0.50 * sc, 0.15 * sc, 0, 1.57), C.grassD, 0.06);
      }
    } else if (kind === 'sakura'){
      const h = 4.8 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.15 * sc, z, ry, 1.15 * sc, 0.30 * sc, 1.15 * sc), C.trunkD, 0.05);
      b.add(TPL.cyl5, mat(x, y + h * 0.30, z, ry, 0.60 * sc, h * 0.62, 0.60 * sc), C.trunk, 0.05);
      for (let i = 0; i < 3; i++){
        const a = ry + i * 2.09 + rng() * 0.5;
        b.add(TPL.cyl5,
          mat(x + Math.cos(a) * 0.72 * sc, y + h * 0.68, z + Math.sin(a) * 0.72 * sc,
              a, 0.19 * sc, 1.70 * sc, 0.19 * sc, 0, 1.0), C.trunk, 0.05);
      }
      for (let i = 0; i < 7; i++){
        const a = ry + i * 0.898 + rr2(-0.28, 0.28);
        const dd = (0.55 + (i % 3) * 0.62) * sc;
        const rad = (1.55 - (i % 4) * 0.19) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + h * (0.74 + (i % 3) * 0.075), z + Math.sin(a) * dd,
              a, rad, rad * 0.78, rad),
          i % 2 ? C.sakura : C.sakura2, 0.10);
      }
      for (let k = 0; k < 6; k++){
        const a = rng() * Math.PI * 2, dd = (0.9 + rng() * 2.8) * sc;
        b.add(TPL.ico, mat(x + Math.cos(a) * dd, y + 0.09, z + Math.sin(a) * dd, 0,
            0.17, 0.05, 0.17), C.sakura2, 0.05);
      }
    } else if (kind === 'birch'){
      const h = 8.0 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.11 * sc, z, ry, 0.64 * sc, 0.22 * sc, 0.64 * sc), C.trunkD, 0.04);
      b.add(TPL.cyl5, mat(x, y + h * 0.46, z, ry, 0.34 * sc, h * 0.92, 0.34 * sc), C.birch, 0.03);
      for (let i = 0; i < 2; i++){
        const a = ry + i * 2.6 + 0.6;
        b.add(TPL.cyl5,
          mat(x + Math.cos(a) * 0.36 * sc, y + h * 0.74, z + Math.sin(a) * 0.36 * sc,
              a, 0.14 * sc, h * 0.38, 0.14 * sc, 0, 0.62), C.birch, 0.03);
      }
      for (let i = 0; i < 4; i++){
        const a = ry + i * 1.571 + rr2(-0.3, 0.3);
        const dd = (0.50 + (i % 2) * 0.70) * sc;
        const rad = (1.42 - (i % 3) * 0.18) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + h * (0.82 + (i % 2) * 0.10), z + Math.sin(a) * dd,
              a, rad, rad * 0.95, rad),
          i % 2 ? C.amber2 : C.amber, 0.11);
      }
      b.add(TPL.ico, mat(x, y + h * 1.00, z, ry, 1.10 * sc, 0.95 * sc, 1.10 * sc), C.amber2, 0.10);
    } else if (kind === 'spike'){
      const h = 3.2 * sc;
      b.add(TPL.pyr, mat(x, y + h * 0.5, z, ry, 1.05 * sc, h, 1.05 * sc), C.obsidian, 0.10);
      for (let i = 0; i < 3; i++){
        const a = ry + i * 2.09;
        const dd = (0.72 + i * 0.16) * sc;
        const hh = h * (0.52 - i * 0.10);
        b.add(TPL.pyr,
          mat(x + Math.cos(a) * dd, y + hh * 0.5, z + Math.sin(a) * dd, ry + i,
              0.44 * sc, hh, 0.44 * sc),
          i % 2 ? C.obsidian2 : C.obsidian, 0.10);
      }
      for (let i = 0; i < 3; i++){
        const a = rng() * 6.28, dd = (1.1 + rng() * 0.9) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + 0.06 * sc, z + Math.sin(a) * dd, 0,
              0.34 * sc, 0.12 * sc, 0.34 * sc), C.obsidian2, 0.08);
      }
    } else if (kind === 'glow'){
      const h = 2.6 * sc;
      b.add(TPL.cyl5, mat(x, y + h * 0.34, z, ry, 0.26 * sc, h * 0.68, 0.26 * sc), C.mushStem, 0.05);
      b.add(TPL.ico, mat(x, y + h * 0.72, z, ry, 1.05 * sc, 0.42 * sc, 1.05 * sc), C.glowC, 0.12);
      b.add(TPL.ico, mat(x, y + h * 0.75, z, ry + 0.6, 0.70 * sc, 0.28 * sc, 0.70 * sc), C.glowC2, 0.10);
      for (let k = 0; k < 4; k++){
        const a = rng() * Math.PI * 2, dd = (0.6 + rng() * 1.5) * sc;
        const s2 = 0.5 + rng() * 0.6;
        const mx = x + Math.cos(a) * dd, mz = z + Math.sin(a) * dd;
        b.add(TPL.cyl5, mat(mx, y + 0.20 * s2 * sc, mz, a, 0.13 * sc, 0.40 * s2 * sc, 0.13 * sc), C.mushStem, 0.05);
        b.add(TPL.ico, mat(mx, y + 0.42 * s2 * sc, mz, a, 0.44 * s2 * sc, 0.19 * s2 * sc, 0.44 * s2 * sc), C.glowC, 0.10);
      }
    } else {
      const h = 5.6 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.15 * sc, z, ry, 1.30 * sc, 0.30 * sc, 1.30 * sc), C.trunkD, 0.05);
      b.add(TPL.cyl5, mat(x, y + h * 0.34, z, ry, 0.74 * sc, h * 0.68, 0.74 * sc), C.trunk, 0.05);
      for (let i = 0; i < 6; i++){
        const a = ry + i * 1.047 + rr2(-0.26, 0.26);
        const dd = (0.60 + (i % 3) * 0.72) * sc;
        const rad = (1.80 - (i % 3) * 0.30) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + h * (0.72 + (i % 3) * 0.10), z + Math.sin(a) * dd,
              a, rad, rad * 0.82, rad),
          i % 2 ? C.leaf2 : C.leaf, 0.10);
      }
      b.add(TPL.ico, mat(x, y + h * 0.98, z, ry, 1.45 * sc, 1.10 * sc, 1.45 * sc), C.leaf2, 0.10);
    }
  };

  const addRock = (x, y, z) => {
    const sc = 0.7 + rng() * 2.2;
    const bp = biomeAt(-z);
    const snowAmt = lerp(bp.a.snow, bp.b.snow, bp.f);
    const isRed = rng() < 0.5;
    const custom = (bp.f < 0.5 ? bp.a.rockC : bp.b.rockC);
    if (custom) tint.setHex(custom).lerp(C.rockD, rng() * 0.3);
    else tint.copy(isRed ? C.rockR : C.rock).lerp(C.rockD, rng() * 0.5);
    const base = tint.clone();
    const baseH = tint.getHSL({}).h;
    // 主石
    b.add(TPL.ico, mat(x, y + sc * 0.40, z, rng() * 6.28,
        sc * (1.0 + rng() * 0.42), sc * (0.60 + rng() * 0.42), sc * (1.0 + rng() * 0.42),
        rng() * 0.32, rng() * 0.32), tint, 0.09);
    // 伴生石块
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++){
      const a = rng() * 6.28, dd = sc * (0.78 + rng() * 0.62);
      const s2 = sc * (0.26 + rng() * 0.36);
      const t2 = base.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.07);
      b.add(TPL.ico,
        mat(x + Math.cos(a) * dd, y + s2 * 0.36, z + Math.sin(a) * dd, rng() * 6.28,
            s2, s2 * 0.74, s2, rng() * 0.40, rng() * 0.40), t2, 0.09);
    }
    // 雪盖
    if (snowAmt > 0.45){
      b.add(TPL.ico, mat(x, y + sc * 0.72, z, rng() * 6.28,
          sc * (1.02 + rng() * 0.3), sc * (0.30 + rng() * 0.2), sc * (1.02 + rng() * 0.3),
          rng() * 0.2, rng() * 0.2), C.snowC, 0.04);
    }
    // 底部碎石堆
    for (let i = 0; i < 3; i++){
      const a = rng() * 6.28, dd = sc * (0.9 + rng() * 0.5);
      const s3 = sc * (0.12 + rng() * 0.14);
      b.add(TPL.ico,
        mat(x + Math.cos(a) * dd, y + s3 * 0.5, z + Math.sin(a) * dd, rng() * 6.28,
            s3, s3 * 0.8, s3, rng() * 0.5, rng() * 0.5),
        base.clone().offsetHSL(0, 0, -0.05), 0.10);
    }
  };

  // 植被循环
  const STEPS = Math.ceil(CHUNK_LEN / 3.4);
  for (let i = 0; i < STEPS; i++){
    const s = s0 + i * 3.4 + rng() * 3.4;
    const z = -s;
    const bp = biomeAt(s);
    const f = bp.f;
    const dens = lerp(bp.a.tree, bp.b.tree, f);
    const rockD = lerp(bp.a.rock, bp.b.rock, f);
    const grassD = lerp(bp.a.grass, bp.b.grass, f);
    const flowerD = lerp(bp.a.flower, bp.b.flower, f);
    const kind = rng() < f ? bp.b.kind : bp.a.kind;
    const amp = lerp(bp.a.amp, bp.b.amp, f);
    const water = lerp(bp.a.water, bp.b.water, f);

    for (const side of [-1, 1]){
      // 树
      if (rng() < dens * 0.76){
        const lat = side * (11.5 + Math.pow(rng(), 1.5) * 195);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y < roadY(s) - 0.7) continue;
        addTree(kind, x, y, z, s, bp);
      }
      // 雪丘
      const snowD = lerp(bp.a.snow, bp.b.snow, f);
      if (snowD > 0.4 && rng() < 0.75){
        const lat = side * (8.5 + Math.pow(rng(), 1.4) * 90);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y >= roadY(s) - 0.5){
          const w2 = 1.5 + rng() * 2.3, h2 = 0.50 + rng() * 0.55;
          const ry2 = rng() * 6.28;
          b.add(TPL.ico, mat(x, y + h2 * 0.26, z, ry2, w2, h2, w2 * (0.72 + rng() * 0.45),
              rng() * 0.14, rng() * 0.14), C.snowD, 0.04);
          b.add(TPL.ico, mat(x + (rng() - 0.5) * w2 * 0.55, y + h2 * 0.62, z + (rng() - 0.5) * w2 * 0.5,
              ry2 + 0.9, w2 * (0.48 + rng() * 0.22), h2 * 0.62, w2 * (0.42 + rng() * 0.22),
              rng() * 0.2, rng() * 0.2), C.snowC, 0.04);
        }
      }
      // 石
      if (rng() < rockD * 0.42){
        const lat = side * (12 + Math.pow(rng(), 1.3) * 190);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y < roadY(s) - 0.7) continue;
        addRock(x, y, z);
      }
      // 草簇：外圈深色长叶向外披散 + 内圈浅色短叶 + 偶尔抽穗（草叶用开口 5 面锥，密度更高）
      const addTuft = (lat) => {
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y < roadY(s) - 0.4) return;
        const n = 7 + Math.floor(rng() * 3);
        for (let k = 0; k < n; k++){
          const ang = rng() * 6.28;
          const outer = k < 3;
          const rad = outer ? 0.24 + rng() * 0.42 : rng() * 0.22;
          const ox = Math.cos(ang) * rad, oz = Math.sin(ang) * rad * 0.85;
          const gh = (outer ? 0.38 : 0.22) + rng() * 0.30;
          const lean = (outer ? 0.48 : 0.20) + rng() * 0.30;
          const dir = ang + (rng() - 0.5) * 0.8;
          const bw = 0.115 + rng() * 0.055;
          b.add(TPL.blade,
            mat(x + ox + Math.cos(dir) * lean * gh * 0.5, y + gh * 0.48, z + oz + Math.sin(dir) * lean * gh * 0.5,
                rng() * 6.28, bw, gh, bw * 0.72,
                Math.sin(dir) * lean, -Math.cos(dir) * lean),
            outer ? C.grassD : (k % 3 === 0 ? C.grassHi : C.grass), 0.12);
        }
        if (rng() < 0.45){
          for (let k = 0; k < 2; k++){
            const ox = (rng() - 0.5) * 0.7, oz = (rng() - 0.5) * 0.7;
            const sh = 0.48 + rng() * 0.26;
            b.add(TPL.stem, mat(x + ox, y + sh * 0.5, z + oz, 0, 0.055, sh, 0.055), C.grassD, 0.06);
            b.add(TPL.ico, mat(x + ox, y + sh + 0.05, z + oz, rng() * 6.28, 0.085, 0.18, 0.085), C.seed, 0.08);
          }
        }
        // 野花：2~3 朵，茎 + 叶 + 四/五片花瓣 + 花心
        if (rng() < flowerD){
          const nf = 2 + (rng() < 0.5 ? 1 : 0);
          for (let k = 0; k < nf; k++){
            const ox = (rng() - 0.5) * 2.6, oz = (rng() - 0.5) * 2.6;
            const fc = rng();
            tint.setHex(fc < 0.22 ? 0xf5d648 : fc < 0.56 ? 0xf6f2e6 : fc < 0.80 ? 0xe880aa : 0xb994e8);
            const fh = 0.46 + rng() * 0.32;
            const fx = x + ox, fz = z + oz, ry = rng() * 6.28;
            b.add(TPL.stem, mat(fx, y + fh * 0.5, fz, 0, 0.06, fh, 0.06), C.grassD, 0.08);
            b.add(TPL.leaf, mat(fx + Math.cos(ry) * 0.10, y + fh * 0.36, fz + Math.sin(ry) * 0.10, -ry, 0.09, 0.26, 0.05, 0, -1.15), C.grass, 0.08);
            const np = 5;
            for (let q = 0; q < np; q++){
              const pa = ry + q * 6.2832 / np;
              b.add(TPL.leaf,
                mat(fx + Math.cos(pa) * 0.058, y + fh + 0.05, fz + Math.sin(pa) * 0.058,
                    -pa, 0.10, 0.17, 0.045, 0, -1.30),
                tint, 0.05);
            }
            b.add(TPL.ico, mat(fx, y + fh + 0.075, fz, ry, 0.075, 0.045, 0.075), C.petalCore, 0.05);
          }
        }
      };
      if (rng() < grassD * 0.72){
        addTuft(side * (7.2 + Math.pow(rng(), 1.5) * 58));
      }
      // 近路肩加密：贴着路边的草花带，开车时最容易看到
      if (rng() < grassD * 0.62){
        addTuft(side * (6.4 + rng() * 16));
      }
    }
  }

  // 路边反光柱
  for (let s = Math.ceil(s0 / 24) * 24; s < s0 + CHUNK_LEN; s += 24){
    for (const side of [-1, 1]){
      const lat = side * (ROAD_HALF + 1.15);
      const x = roadX(s) + lat;
      const ry0 = roadY(s);
      b.add(TPL.box, mat(x, ry0 + 0.06, -s, 0, 0.32, 0.12, 0.32), C.rockD, 0.04);
      b.add(TPL.box, mat(x, ry0 + 0.52, -s, 0, 0.125, 0.90, 0.125), C.post, 0.04);
      b.add(TPL.box, mat(x, ry0 + 0.90, -s, 0, 0.145, 0.13, 0.145), C.post, 0.03);
      b.add(TPL.box, mat(x, ry0 + 1.00, -s, 0, 0.155, 0.11, 0.155),
            side > 0 ? C.white : new THREE.Color(0xe35a46), 0.02);
    }
  }

  // 波形护栏（部分路段，单侧）
  if (rng() < 0.5){
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (ROAD_HALF + 1.9);
    const start = s0 + rng() * 24;
    const len = 45 + rng() * 70;
    for (let s = start; s < Math.min(s0 + CHUNK_LEN, start + len); s += 3){
      const x = roadX(s) + lat, ry = roadY(s);
      const yawL = -Math.atan(roadDX(s));
      const sx2 = x - side * 0.06;
      b.add(TPL.box, mat(x, ry + 0.42, -s, yawL, 0.10, 0.90, 0.10), C.metal, 0.05);
      b.add(TPL.box, mat(x, ry + 0.93, -s, yawL, 0.15, 0.06, 0.15), C.metal, 0.04);
      // 波形梁：上下两片错开，模拟 W 形断面
      b.add(TPL.box, mat(sx2, ry + 0.76, -s - 1.5, yawL, 0.055, 0.10, 3.02), C.metal, 0.06);
      b.add(TPL.box, mat(sx2 - side * 0.035, ry + 0.63, -s - 1.5, yawL, 0.05, 0.13, 3.02), C.metal, 0.07);
      b.add(TPL.box, mat(sx2, ry + 0.50, -s - 1.5, yawL, 0.055, 0.10, 3.02), C.metal, 0.06);
    }
  }

  // 小镇元素
  const townF = lerp(biomeAt(s0).a.town, biomeAt(s0).b.town, biomeAt(s0).f);
  if (townF > 0.35){
    for (let i = 0; i < 5; i++){
      if (rng() > townF * 0.95) continue;
      const s = s0 + rng() * CHUNK_LEN;
      const side = rng() < 0.5 ? -1 : 1;
      const lat = side * (26 + rng() * 34);
      const x = roadX(s) + lat;
      const y = groundY(s, lat, 1.0, 0);
      const z = -s;
      const w = 5 + rng() * 4, h = 3 + rng() * 2.4, d = 5 + rng() * 4;
      const ry = rng() * 0.4 - 0.2;
      const wc = rng();
      tint.setHex(wc < 0.4 ? 0xe4d8c0 : wc < 0.7 ? 0xd8cfc0 : 0xc9d3d8);
      const roofC = rng() < 0.5 ? C.roof : C.roof2;
      // 勒脚 + 墙体
      b.add(TPL.box, mat(x, y + 0.14, z, ry, w * 1.02, 0.28, d * 1.02), C.rockD, 0.04);
      b.add(TPL.box, mat(x, y + h / 2 + 0.20, z, ry, w, h, d), tint, 0.04);
      // 屋顶（挑檐 + 坡面）
      b.add(TPL.box, mat(x, y + h + 0.26, z, ry, w * 1.12, 0.18, d * 1.12), C.wood, 0.04);
      b.add(TPL.pyr, mat(x, y + h + 1.16, z, ry + Math.PI / 4, w * 0.82, 2.0, d * 0.82), roofC, 0.05);
      b.add(TPL.box, mat(x, y + h + 2.16, z, ry, 0.22, 0.34, 0.22), C.rockD, 0.03);
      // 屋顶烟囱
      b.add(TPL.box, mat(x + Math.cos(ry) * (w * 0.28), y + h + 1.55, z + Math.sin(ry) * (w * 0.28), ry, 0.62, 1.6, 0.62), C.roof2, 0.04);
      b.add(TPL.box, mat(x + Math.cos(ry) * (w * 0.28), y + h + 2.38, z + Math.sin(ry) * (w * 0.28), ry, 0.76, 0.14, 0.76), C.rockD, 0.03);
      // 门廊
      for (const px of [-w * 0.34, w * 0.34])
        b.add(TPL.box, mat(x + px, y + h * 0.30, z - d / 2 - 1.5, ry, 0.22, h * 0.60, 0.22), C.wood, 0.04);
      b.add(TPL.box, mat(x, y + h * 0.60, z - d / 2 - 1.6, ry, w * 0.90, 0.20, 2.3), C.wood, 0.04);
      b.add(TPL.box, mat(x, y + h * 0.62, z - d / 2 - 1.6, ry, w * 0.94, 0.10, 2.5), roofC, 0.04);
      // 门
      b.add(TPL.box, mat(x, y + 1.02, z - d / 2 - 0.06, ry, 1.02, 2.02, 0.10), C.wood, 0.03);
      b.add(TPL.box, mat(x + 0.34, y + 1.00, z - d / 2 - 0.13, ry, 0.09, 0.09, 0.05), C.metal, 0.02);
      // 台阶
      b.add(TPL.box, mat(x, y + 0.10, z - d / 2 - 0.72, ry, 1.5, 0.20, 0.70), C.rock, 0.03);
      b.add(TPL.box, mat(x, y + 0.28, z - d / 2 - 0.36, ry, 1.5, 0.18, 0.42), C.rock, 0.03);
      // 窗（窗框 + 玻璃）
      for (let k = -1; k <= 1; k++){
        if (k === 0) continue;
        const wx = x + Math.cos(ry) * (k * w * 0.29);
        const wz = z + Math.sin(ry) * (k * w * 0.29) - d / 2 - 0.05;
        b.add(TPL.box, mat(wx, y + h * 0.60, wz, ry, 1.26, 1.02, 0.10), C.wood, 0.03);
        b.add(TPL.box, mat(wx, y + h * 0.60, wz - 0.07, ry, 1.06, 0.84, 0.05), C.glassY, 0.03);
      }
    }
    // 加油站
    if (rng() < 0.55){
      const s = s0 + 26 + rng() * (CHUNK_LEN - 60);
      const side = rng() < 0.5 ? -1 : 1;
      const lat = side * 27;
      const x = roadX(s) + lat, z = -s;
      const y = groundY(s, lat, 1.0, 0);
      b.add(TPL.box, mat(x, y + 4.2, z, 0, 12.5, 0.45, 9.0), C.wall, 0.03);
      b.add(TPL.box, mat(x, y + 3.90, z, 0, 12.9, 0.22, 9.4), C.roof, 0.03);
      b.add(TPL.box, mat(x, y + 3.78, z, 0, 12.1, 0.10, 8.7), C.glassY, 0.02);
      for (const ox of [-5, 5]) for (const oz of [-3.2, 3.2]){
        b.add(TPL.box, mat(x + ox, y + 1.95, z + oz, 0, 0.42, 3.9, 0.42), C.metal, 0.04);
        b.add(TPL.box, mat(x + ox, y + 0.10, z + oz, 0, 0.68, 0.22, 0.68), C.rockD, 0.03);
      }
      // 便利店
      b.add(TPL.box, mat(x + 10.5, y + 1.6, z - 1.5, 0, 6.4, 3.2, 5.4), C.wall2, 0.03);
      b.add(TPL.box, mat(x + 10.5, y + 3.30, z - 1.5, 0, 6.9, 0.20, 5.9), C.roof, 0.03);
      b.add(TPL.pyr, mat(x + 10.5, y + 3.95, z - 1.5, Math.PI / 4, 5.0, 1.2, 4.2), C.roof, 0.03);
      b.add(TPL.box, mat(x + 10.5, y + 1.7, z + 1.3, 0, 5.4, 1.3, 0.10), C.glassY, 0.03);
      b.add(TPL.box, mat(x + 10.5, y + 1.05, z + 1.42, 0, 1.0, 2.1, 0.10), C.wood, 0.03);
      // 加油机
      for (const ox of [-1.6, 1.6]){
        b.add(TPL.box, mat(x + ox, y + 0.18, z + 1.6, 0, 1.05, 0.36, 0.85), C.rockD, 0.03);
        b.add(TPL.box, mat(x + ox, y + 0.92, z + 1.6, 0, 0.86, 1.30, 0.66), C.white, 0.03);
        b.add(TPL.box, mat(x + ox, y + 1.42, z + 1.96, 0, 0.62, 0.34, 0.06), C.signG, 0.03);
        b.add(TPL.box, mat(x + ox + 0.40, y + 0.85, z + 1.24, 0, 0.16, 0.60, 0.16), C.metal, 0.03);
      }
      // 价格牌
      b.add(TPL.box, mat(x - 9, y + 1.9, z + 4.6, 0, 0.28, 3.8, 0.28), C.metal, 0.03);
      b.add(TPL.box, mat(x - 9, y + 3.9, z + 4.6, 0, 3.0, 1.9, 0.24), C.signB, 0.03);
      b.add(TPL.box, mat(x - 9, y + 3.9, z + 4.46, 0, 2.5, 1.5, 0.06), C.white, 0.02);
    }

    // 路灯
    for (let ls = Math.ceil(s0 / 54) * 54; ls < s0 + CHUNK_LEN; ls += 54){
      const side = ls % 108 < 54 ? 1 : -1;
      const lat = side * (ROAD_HALF + 2.6);
      const x = roadX(ls) + lat, ry3 = roadY(ls);
      b.add(TPL.cyl, mat(x, ry3 + 0.16, -ls, 0, 0.44, 0.32, 0.44), C.rockD, 0.04);
      b.add(TPL.cyl, mat(x, ry3 + 3.05, -ls, 0, 0.155, 6.0, 0.155), C.lamp, 0.03);
      b.add(TPL.cyl, mat(x, ry3 + 6.10, -ls, 0, 0.20, 0.34, 0.20), C.lamp, 0.03);
      // 弯臂：两段折线
      b.add(TPL.box, mat(x - side * 0.62, ry3 + 6.30, -ls, 0, 1.30, 0.13, 0.13, 0, side * 0.22), C.lamp, 0.03);
      b.add(TPL.box, mat(x - side * 1.72, ry3 + 6.52, -ls, 0, 1.10, 0.12, 0.12), C.lamp, 0.03);
      // 灯罩（梯形罩 + 发光片）
      b.add(TPL.box, mat(x - side * 2.30, ry3 + 6.46, -ls, 0, 1.00, 0.14, 0.60), C.lamp, 0.03);
      b.add(TPL.box, mat(x - side * 2.30, ry3 + 6.34, -ls, 0, 0.86, 0.10, 0.48), C.glassY, 0.02);
    }

    // 电线杆
    for (let s = Math.ceil(s0 / 46) * 46; s < s0 + CHUNK_LEN; s += 46){
      const side = -1;
      const lat = side * (ROAD_HALF + 3.2);
      const x = roadX(s) + lat;
      const ry1 = roadY(s);
      b.add(TPL.cyl, mat(x, ry1 + 4.2, -s, 0, 0.28, 8.4, 0.28), C.wood, 0.04);
      b.add(TPL.box, mat(x, ry1 + 7.9, -s, 0, 2.6, 0.16, 0.16), C.wood, 0.04);
    }
  }

  // 广告牌 / 路牌（稀疏）
  if (rng() < 0.45){
    const s = s0 + rng() * CHUNK_LEN;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (ROAD_HALF + 4.5);
    const x = roadX(s) + lat;
    const ry2 = roadY(s);
    b.add(TPL.cyl, mat(x, ry2 + 1.6, -s, 0, 0.22, 3.2, 0.22), C.metal, 0.03);
    b.add(TPL.box, mat(x, ry2 + 3.6, -s, 0, 0.24, 1.5, 2.6), rng() < 0.5 ? C.signG : C.signB, 0.03);
  }

  /* ---------- 巨型地标 ---------- */
  addLandmarks(b, s0, ci, rng, group);
  /* ---------- 路边留言牌（写给你的话） ---------- */
  addNoteSign(b, s0, ci, rng, group);

  const pg = b.build();
  if (pg){
    const pm = new THREE.Mesh(pg, M.props);
    pm.castShadow = true;
    pm.receiveShadow = true;
    group.add(pm);
  }

  scene.add(group);
  chunks.set(ci, { group, s0 });
}

export const RAINBOW_M = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });

export function addLandmarks(b, s0, ci, rng, group){
  const kind = ((ci % 4) + 4) % 4;
  const cm = new THREE.Color();

  if (kind === 0){
    // 悬浮岛：倒锥岩体 + 草皮 + 树 + 垂下的瀑布
    const s = s0 + 52 + rng() * 12;
    const side = rng() < 0.5 ? -1 : 1;
    const lx = roadX(s) + side * (330 + rng() * 210);
    const ly = roadY(s) + 84 + rng() * 60;
    const lz = -s;
    cm.setHex(0x7c766d);
    b.add(TPL.cone, mat(lx, ly - 18, lz, rng() * 6, 50, 46, 48, Math.PI, 0), cm, 0.14);
    cm.setHex(0x6d9a52);
    b.add(TPL.cyl, mat(lx, ly + 1.5, lz, 0, 49, 9, 47), cm, 0.10);
    cm.setHex(0x7a756b);
    b.add(TPL.ico, mat(lx - 26, ly + 6, lz + 14, rng() * 6, 12, 9, 11), cm, 0.12);
    for (let i = 0; i < 7; i++){
      const a = rng() * 6.283, r = 8 + rng() * 32;
      cm.setHex(i % 2 ? 0x396a44 : 0x447a4c);
      b.add(TPL.cone, mat(lx + Math.cos(a) * r, ly + 10, lz + Math.sin(a) * r,
        rng() * 6, 3.6 + rng() * 2, 13 + rng() * 8, 3.6 + rng() * 2), cm, 0.10);
    }
    cm.setHex(0xd2e9f6);
    b.add(TPL.box, mat(lx + 26, ly - 30, lz + 8, 0.25, 5.2, 56, 1.8), cm, 0.05);
    b.add(TPL.box, mat(lx - 16, ly - 40, lz - 16, 0.60, 3.6, 72, 1.6), cm, 0.05);
  } else if (kind === 1){
    // 彩虹拱门：七道半环横跨公路
    const s = s0 + 60;
    const cx = roadX(s), cy = roadY(s), cz = -s;
    const RA = [0xe8443a, 0xf2913c, 0xf0d24a, 0x54b95c, 0x3f86d6, 0x4048ae, 0x8d4bb2];
    const rb = new Builder();
    for (let i = 0; i < 7; i++){
      cm.setHex(RA[i]);
      const R = 54 - i * 2.3;
      rb.add(TPL.arc, mat(cx, cy + 2, cz, 0, R, R, R), cm, 0.02);
    }
    const rm = new THREE.Mesh(rb.build(), RAINBOW_M);
    rm.userData.rainbow = true;
    if (group) group.add(rm);
  } else if (kind === 2){
    // 守望巨像：靠坐在台基上的摩艾风石像，远看剪影清晰（侧脸 + 石杖 + 头冠）
    const s = s0 + 62;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (92 + rng() * 38);
    const lx = roadX(s) + lat;
    const lz = -s;
    const gy = groundY(s, lat, 1, 0) - 8;
    const fx = -side;                       // 朝向公路的方向（x 轴）
    (window.__statues = window.__statues || []).push([lx, gy, lz, fx, side]);
    const S = (dx, y, sl, w, h, d, col, jit = 0.08) => {
      cm.setHex(col);
      b.add(TPL.box, mat(lx + fx * dx, gy + y, lz + sl, 0, w, h, d), cm, jit);
    };
    const TT = (tpl, dx, y, sl, sx, sy, sz, col, ry = 0, rx = 0, rz = 0, jit = 0.08) => {
      cm.setHex(col);
      b.add(tpl, mat(lx + fx * dx, gy + y, lz + sl, ry, sx, sy, sz, rx, rz), cm, jit);
    };
    const STONE = 0x9c9182, STONE_L = 0xb2a593, STONE_D = 0x7a6f63, STONE_DD = 0x5f564d;
    const MOSS = 0x6f7d5c, GOLD = 0xc9a34a;

    /* 台基：三级石阶 */
    S(0, 4, 0, 46, 8, 40, 0x8d8478, 0.10);
    S(0, 9.5, 0, 38, 4, 32, STONE, 0.08);
    S(20.5, 1.4, 0, 7, 2.8, 24, 0x857c70, 0.08);
    S(17.6, 3.4, 0, 7, 2.6, 28, 0x948a7d, 0.08);
    /* 石缝 + 青苔 */
    S(23.05, 4.2, 8, 0.5, 7.6, 1.0, STONE_DD, 0.04);
    TT(TPL.ico, 22.6, 7.8, -9, 2.2, 0.7, 3.4, MOSS, 0.6, 0, 0, 0.08);
    TT(TPL.ico, 19.4, 9.0, 6, 3.0, 0.9, 2.6, MOSS, 1.9, 0, 0, 0.08);

    /* 长袍下身：五棱放样收腰 + 袍褶 */
    TT(TPL.cyl5, 0, 24, 0, 30, 30, 27, STONE, fx > 0 ? 0.32 : -0.32, 0, 0, 0.10);
    S(14.2, 24, 0, 2.2, 22, 2.2, STONE_DD, 0.05);
    S(13.9, 22, 7.5, 2.0, 19, 2.0, STONE_D, 0.05);
    S(13.9, 22, -7.5, 2.0, 19, 2.0, STONE_D, 0.05);
    TT(TPL.ico, 13.6, 34.5, 10.5, 3.6, 1.0, 2.8, MOSS, 0.9, 0, 0, 0.08);
    /* 腰带 */
    S(0, 39.5, 0, 27.5, 3.6, 25, STONE_D, 0.06);
    S(13.8, 39.5, 0, 1.6, 3.6, 5.0, GOLD, 0.04);

    /* 躯干：胸膛 + 腹肌 + 领甲 */
    S(0, 52, 0, 24, 23, 26, STONE, 0.08);
    S(12.5, 55.5, 6.2, 3.6, 11.5, 10.5, STONE_L, 0.07);
    S(12.5, 55.5, -6.2, 3.6, 11.5, 10.5, STONE_L, 0.07);
    S(12.4, 47.2, 4.6, 2.2, 3.0, 8.2, STONE_L, 0.06);
    S(12.4, 47.2, -4.6, 2.2, 3.0, 8.2, STONE_L, 0.06);
    S(12.4, 42.6, 4.6, 2.2, 3.0, 8.2, STONE_L, 0.06);
    S(12.4, 42.6, -4.6, 2.2, 3.0, 8.2, STONE_L, 0.06);
    S(0, 64.2, 0, 23, 5.0, 31, 0x968a7a, 0.07);           // 披肩领
    /* 肩甲 */
    S(0, 61.5, 16, 17, 9, 12, STONE_L, 0.08);
    S(0, 61.5, -16, 17, 9, 12, STONE_L, 0.08);
    TT(TPL.ico, 0, 66.2, 16, 8.5, 2.2, 5.4, MOSS, 1.1, 0, 0, 0.08);
    /* 裂纹 */
    S(12.3, 59.5, 3.0, 0.7, 8.5, 0.9, STONE_DD, 0.03);
    S(4.0, 30.0, 14.2, 7.5, 0.9, 0.7, STONE_DD, 0.03);

    /* 左臂（画面近侧）垂放膝上；右臂（远侧）扶着石杖 */
    S(1.5, 50.5, 21.5, 9, 19, 8, STONE, 0.08);
    S(8.0, 38.5, 20.0, 17, 8, 7, 0x9a8f80, 0.08);
    TT(TPL.ico, 15.5, 38.5, 19.0, 4.2, 3.6, 4.4, STONE_L, 0.4, 0, 0, 0.07);
    S(1.5, 52.0, -21.5, 9, 18, 8, STONE, 0.08);
    S(6.5, 43.5, -21.0, 12, 7.5, 7, 0x9a8f80, 0.08);
    TT(TPL.ico, 11.5, 44.5, -20.5, 4.0, 3.5, 4.2, STONE_L, 0.9, 0, 0, 0.07);

    /* 石杖：从台基一直顶到头顶以上，杖头嵌宝珠 */
    TT(TPL.cyl, 13.0, 45, -23.5, 3.2, 86, 3.2, STONE_D, 0, 0, 0.03, 0.07);
    TT(TPL.cyl, 13.0, 4.5, -23.5, 6.5, 2.2, 6.5, STONE_D, 0, 0, 0, 0.06);
    TT(TPL.ico, 13.0, 91.5, -23.5, 5.2, 5.2, 5.2, GOLD, 0.5, 0, 0, 0.05);
    TT(TPL.pyr, 13.0, 99.0, -23.5, 4.4, 9.0, 4.4, STONE_L, 0.78, 0, 0, 0.07);

    /* 头：长脸 + 重眉 + 长鼻 + 耳朵 + 头冠 */
    S(0, 67.5, 0, 14, 4.5, 12, STONE_D, 0.06);            // 颈
    S(0, 78.5, 0, 15, 19, 14, STONE_L, 0.08);             // 头主体
    S(1.2, 69.2, 0, 12, 6.0, 12.5, STONE, 0.07);          // 下颌
    S(7.6, 84.0, 0, 4.8, 3.4, 15.6, STONE_L, 0.07);       // 重眉骨
    S(7.8, 80.8, 3.8, 2.0, 2.6, 4.2, 0x39342e, 0.03);     // 眼窝
    S(7.8, 80.8, -3.8, 2.0, 2.6, 4.2, 0x39342e, 0.03);
    TT(TPL.ico, 8.6, 80.9, 3.8, 1.0, 0.8, 1.0, 0xe9e2cf, 0, 0, 0, 0.02);   // 石眼
    TT(TPL.ico, 8.6, 80.9, -3.8, 1.0, 0.8, 1.0, 0xe9e2cf, 0, 0, 0, 0.02);
    S(8.8, 77.4, 0, 4.8, 9.2, 4.0, 0xb7a997, 0.07);       // 长鼻
    S(9.2, 73.6, 2.1, 3.2, 2.2, 2.2, 0xa5988a, 0.06);     // 鼻翼
    S(9.2, 73.6, -2.1, 3.2, 2.2, 2.2, 0xa5988a, 0.06);
    S(7.3, 71.3, 0, 2.0, 1.6, 8.0, STONE_DD, 0.04);       // 唇缝
    S(7.5, 68.7, 0, 3.6, 3.2, 7.0, 0xb0a392, 0.06);       // 下巴
    S(0, 78.5, 7.8, 5, 7.2, 3, STONE, 0.06);              // 耳朵
    S(0, 78.5, -7.8, 5, 7.2, 3, STONE, 0.06);
    S(7.7, 86.6, 0, 2.4, 2.4, 5.2, GOLD, 0.04);           // 额饰
    TT(TPL.cyl5, 0, 90.5, 0, 13, 6.5, 13, STONE_D, 0.3, 0, 0, 0.07);   // 发髻/头冠
    TT(TPL.cyl5, 0, 95.5, 0, 7.5, 5.0, 7.5, STONE_L, 0.3, 0, 0, 0.07);
    TT(TPL.ico, 0, 99.2, 0, 4.0, 3.2, 4.0, MOSS, 1.4, 0, 0, 0.08);
    TT(TPL.ico, 4.6, 90.8, 3.2, 3.0, 0.9, 2.6, MOSS, 0.4, 0, 0, 0.08);
  }
}

/* =========================================================
   路边留言牌：每 2 个 chunk（≈240m）一块，左右交替
   木牌 + 一张手写便签，内容来自 src/core/notes.ts
   ========================================================= */
const NOTE_MATS = new Map();
function noteMaterial(text){
  let m = NOTE_MATS.get(text);
  if (m) return m;
  const cw = 640, ch = 280;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  // 米色纸面
  g.fillStyle = '#f7efe0';
  g.fillRect(0, 0, cw, ch);
  // 细边框
  g.strokeStyle = '#c9b89b'; g.lineWidth = 6;
  g.strokeRect(12, 12, cw - 24, ch - 24);
  // 正文：按宽度自动断行
  const fontMain = '600 52px "Kaiti SC","STKaiti","KaiTi","PingFang SC","Microsoft YaHei",serif';
  g.font = fontMain; g.fillStyle = '#4a4038';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const maxW = cw - 84;
  const lines = [];
  let cur = '';
  for (const ch2 of text){
    if (g.measureText(cur + ch2).width > maxW && cur.length){ lines.push(cur); cur = ch2; }
    else cur += ch2;
  }
  if (cur) lines.push(cur);
  while (lines.length > 2){
    const last = lines.pop();
    lines[lines.length - 1] += last;
  }
  const lh = 66;
  const y0 = (ch - 54) / 2 - (lines.length - 1) * lh / 2 + 4;
  lines.forEach((ln, i) => g.fillText(ln, cw / 2, y0 + i * lh));
  // 落款
  g.font = '500 26px "Kaiti SC","STKaiti","KaiTi","PingFang SC","Microsoft YaHei",serif';
  g.fillStyle = '#9b8a73';
  g.textAlign = 'right';
  g.fillText(NOTE_SIGN, cw - 34, ch - 34);
  // 左上角一颗小图钉
  g.fillStyle = '#d9643f';
  g.beginPath(); g.arc(34, 34, 9, 0, 6.283); g.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  m = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
  NOTE_MATS.set(text, m);
  return m;
}

export function addNoteSign(b, s0, ci, rng, group){
  if (((ci % 2) + 2) % 2 !== 0) return;
  const s = s0 + 44 + rng() * 34;
  const side = ((ci / 2) % 2 === 0) ? 1 : -1;
  const lat = side * (ROAD_HALF + 3.5);
  const x = roadX(s) + lat * 0.985;
  const z = -s;
  const y0 = roadY(s) - 0.1;
  // 木牌：两根立柱 + 背板（并入静态合批）
  b.add(TPL.cyl, mat(x - 1.7, y0 + 1.6, z - 0.14, 0, 0.09, 3.4, 0.09), C.wood, 0.05);
  b.add(TPL.cyl, mat(x + 1.7, y0 + 1.6, z - 0.14, 0, 0.09, 3.4, 0.09), C.wood, 0.05);
  b.add(TPL.box, mat(x, y0 + 3.42, z - 0.12, 0, 4.5, 2.04, 0.12), C.wood, 0.04);
  // 便签纸（独立贴图，正面朝向来车方向 +z）
  const geo = new THREE.PlaneGeometry(4.24, 1.86);
  const pm = new THREE.Mesh(geo, noteMaterial(noteFor(Math.floor(s / BIOME_LEN))));
  pm.position.set(x, y0 + 3.42, z - 0.05);
  if (group) group.add(pm);
}

export function disposeChunk(ci){
  const rec = chunks.get(ci);
  if (!rec) return;
  rec.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  scene.remove(rec.group);
  chunks.delete(ci);
}

export function ensureChunks(force){
  const d = state.dist;
  const iMin = Math.floor((d - CHUNKS_BEHIND * CHUNK_LEN) / CHUNK_LEN);
  const iMax = Math.floor((d + CHUNKS_AHEAD * CHUNK_LEN) / CHUNK_LEN);

  // 回收
  for (const ci of [...chunks.keys()]){
    if (ci < iMin - 1 || ci > iMax + 1) disposeChunk(ci);
  }
  // 生成（分帧）
  let made = 0;
  const limit = force ? 99 : 1;
  for (let ci = iMin; ci <= iMax && made < limit; ci++){
    if (!chunks.has(ci)){ buildChunk(ci); made++; }
  }
}

