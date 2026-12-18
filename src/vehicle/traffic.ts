// @ts-nocheck
import { roadDX, roadDY, roadX, roadY } from '../world/path';
import { mat } from '../core/geom';
import { wheels } from './hero';
import { sfx } from '../audio/sfx';
import { showToast } from '../ui/hud';
import { audio } from '../audio/engine';
import { scene } from '../core/refs';
import { state } from '../core/state';
import * as THREE from 'three';

/* =========================================================
   10.5 路上其他车辆 + 彩蛋
   ========================================================= */
export const VEH_MAT = new Map();
export const vmat = (hex) => {
  if (!VEH_MAT.has(hex)) VEH_MAT.set(hex, new THREE.MeshLambertMaterial({ color: hex, flatShading: true }));
  return VEH_MAT.get(hex);
};
export const GLASS_M = new THREE.MeshLambertMaterial({ color: 0x1d2733, flatShading: true });
export const TIRE_M  = new THREE.MeshLambertMaterial({ color: 0x17191c, flatShading: true });
export const RIM_M   = new THREE.MeshLambertMaterial({ color: 0xa9b2b8, flatShading: true });
export const LAMP_RD = new THREE.MeshBasicMaterial({ color: 0xff3b26 });
export const LAMP_WH = new THREE.MeshBasicMaterial({ color: 0xfff3d0 });
export const BOXG = new THREE.BoxGeometry(1, 1, 1);
export const CYLG = new THREE.CylinderGeometry(1, 1, 1, 9);

export function bx(g, w, h, d, x, y, z, m){
  const o = new THREE.Mesh(BOXG, m);
  o.scale.set(w, h, d); o.position.set(x, y, z);
  g.add(o); return o;
}
export function wheelAt(g, r, w, x, z){
  const o = new THREE.Mesh(CYLG, TIRE_M);
  o.scale.set(r, w, r); o.rotation.z = Math.PI / 2;
  o.position.set(x, r, z); g.add(o);
  const h = new THREE.Mesh(CYLG, RIM_M);
  h.scale.set(r * 0.55, w * 1.06, r * 0.55); h.rotation.z = Math.PI / 2;
  h.position.set(x, r, z); g.add(h);
  return o;
}
const _upV = new THREE.Vector3(0, 1, 0);
function rodV(g, x1, y1, z1, x2, y2, z2, r, m, r2){
  const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, 8), m);
  o.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  o.quaternion.setFromUnitVectors(_upV, new THREE.Vector3(dx / len, dy / len, dz / len));
  g.add(o); return o;
}
function fenderV(g, R, tube, arc, start, m, x, y, z){
  const geo = new THREE.TorusGeometry(R, tube, 5, 10, arc);
  geo.rotateZ(start); geo.rotateY(-Math.PI / 2);
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o;
}
function ballV(g, r, m, x, y, z, sx = 1, sy = 1, sz = 1, ws = 10, hs = 8){
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), m);
  o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o;
}
export const PAINT = [0xd6472f, 0x2f6fb0, 0xe6e0d2, 0x34393e, 0x8aa04e, 0xd9a13c, 0x6a5acd, 0xb9c1c8, 0x2f8f7a];

export function loft(g, secs, mat, N, EXP){
  N = N || 12; EXP = EXP || 0.66;
  const pos = [];
  const ring = (hw, yb, yt) => {
    const cy = (yb + yt) / 2, hy = (yt - yb) / 2, o = [];
    for (let i = 0; i < N; i++){
      const t = (i / N) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
      o.push([hw * Math.sign(c) * Math.pow(Math.abs(c), EXP), cy + hy * Math.sign(sn) * Math.pow(Math.abs(sn), EXP)]);
    }
    return o;
  };
  const rings = secs.map(o => ring(o.hw, o.yb, o.yt));
  const push = (a, b, c) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
  for (let i = 0; i < secs.length - 1; i++){
    const z0 = secs[i].z, z1 = secs[i + 1].z, r0 = rings[i], r1 = rings[i + 1];
    for (let k = 0; k < N; k++){
      const k2 = (k + 1) % N;
      const A = [r0[k][0], r0[k][1], z0], B = [r0[k2][0], r0[k2][1], z0];
      const Cq = [r1[k2][0], r1[k2][1], z1], D = [r1[k][0], r1[k][1], z1];
      push(A, B, Cq); push(A, Cq, D);
    }
  }
  for (const [idx, zz] of [[0, secs[0].z], [secs.length - 1, secs[secs.length - 1].z]]){
    const r = rings[idx], cy = (secs[idx].yb + secs[idx].yt) / 2;
    for (let k = 0; k < N; k++){ const k2 = (k + 1) % N; push([0, cy, zz], [r[k][0], r[k][1], zz], [r[k2][0], r[k2][1], zz]); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  g.add(m);
  return m;
}

export function makeVehicle(type, hex){
  const g = new THREE.Group();
  const body = vmat(hex);
  const dark = vmat(0x23282e);
  const trimM = vmat(0xb9c1c6);

  if (type === 'sedan'){
    loft(g, [
      { z:-2.16, hw:0.70, yb:0.40, yt:0.60 },
      { z:-1.96, hw:0.86, yb:0.28, yt:0.72 },
      { z:-1.60, hw:0.90, yb:0.24, yt:0.78 },
      { z:-0.80, hw:0.925, yb:0.22, yt:0.80 },
      { z: 0.30, hw:0.93, yb:0.22, yt:0.80 },
      { z: 1.35, hw:0.915, yb:0.24, yt:0.79 },
      { z: 1.90, hw:0.87, yb:0.28, yt:0.75 },
      { z: 2.08, hw:0.76, yb:0.34, yt:0.66 }
    ], body);
    loft(g, [
      { z:-0.98, hw:0.775, yb:0.74, yt:0.80 },
      { z:-0.72, hw:0.795, yb:0.74, yt:1.04 },
      { z:-0.28, hw:0.805, yb:0.74, yt:1.185 },
      { z: 0.30, hw:0.795, yb:0.74, yt:1.20 },
      { z: 0.88, hw:0.775, yb:0.74, yt:1.08 },
      { z: 1.22, hw:0.70, yb:0.74, yt:0.84 }
    ], GLASS_M);
    loft(g, [
      { z:-0.34, hw:0.715, yb:1.175, yt:1.255 },
      { z: 0.30, hw:0.72, yb:1.19, yt:1.27 },
      { z: 0.74, hw:0.655, yb:1.05, yt:1.13 }
    ], body);
    wheelAt(g, 0.32, 0.24, 0.945, -1.36); wheelAt(g, 0.32, 0.24, -0.945, -1.36);
    wheelAt(g, 0.32, 0.24, 0.945, 1.33); wheelAt(g, 0.32, 0.24, -0.945, 1.33);
    bx(g, 1.5, 0.09, 0.09, 0, 0.40, -2.17, trimM);
    bx(g, 1.52, 0.1, 0.1, 0, 0.40, 2.1, dark);
    bx(g, 0.44, 0.13, 0.05, 0.58, 0.60, -2.17, LAMP_WH);
    bx(g, 0.44, 0.13, 0.05, -0.58, 0.60, -2.17, LAMP_WH);
    bx(g, 0.38, 0.14, 0.05, 0.60, 0.62, 2.09, LAMP_RD);
    bx(g, 0.38, 0.14, 0.05, -0.60, 0.62, 2.09, LAMP_RD);
    bx(g, 0.12, 0.09, 0.16, 0.92, 0.86, -0.92, dark);
    bx(g, 0.12, 0.09, 0.16, -0.92, 0.86, -0.92, dark);
  } else if (type === 'suv'){
    loft(g, [
      { z:-2.28, hw:0.78, yb:0.50, yt:0.80 },
      { z:-2.10, hw:0.94, yb:0.38, yt:0.92 },
      { z:-1.70, hw:0.97, yb:0.34, yt:1.00 },
      { z:-0.80, hw:0.985, yb:0.32, yt:1.02 },
      { z: 0.40, hw:0.99, yb:0.32, yt:1.02 },
      { z: 1.60, hw:0.98, yb:0.34, yt:1.00 },
      { z: 2.10, hw:0.93, yb:0.38, yt:0.94 },
      { z: 2.28, hw:0.80, yb:0.44, yt:0.82 }
    ], body);
    loft(g, [
      { z:-1.10, hw:0.845, yb:0.98, yt:1.04 },
      { z:-0.80, hw:0.865, yb:0.98, yt:1.46 },
      { z:-0.20, hw:0.875, yb:0.98, yt:1.60 },
      { z: 0.60, hw:0.87, yb:0.98, yt:1.60 },
      { z: 1.40, hw:0.845, yb:0.98, yt:1.50 },
      { z: 1.86, hw:0.78, yb:0.98, yt:1.16 }
    ], GLASS_M);
    loft(g, [
      { z:-0.24, hw:0.80, yb:1.575, yt:1.66 },
      { z: 0.62, hw:0.795, yb:1.585, yt:1.67 },
      { z: 1.44, hw:0.735, yb:1.47, yt:1.55 }
    ], body);
    bx(g, 1.7, 0.1, 0.5, 0, 1.72, 0.5, dark);
    wheelAt(g, 0.42, 0.3, 1.0, -1.42); wheelAt(g, 0.42, 0.3, -1.0, -1.42);
    wheelAt(g, 0.42, 0.3, 1.0, 1.40); wheelAt(g, 0.42, 0.3, -1.0, 1.40);
    bx(g, 1.54, 0.1, 0.1, 0, 0.52, -2.3, trimM);
    bx(g, 0.46, 0.16, 0.05, 0.6, 0.86, -2.29, LAMP_WH);
    bx(g, 0.46, 0.16, 0.05, -0.6, 0.86, -2.29, LAMP_WH);
    bx(g, 0.3, 0.22, 0.05, 0.76, 0.92, 2.22, LAMP_RD);
    bx(g, 0.3, 0.22, 0.05, -0.76, 0.92, 2.22, LAMP_RD);
  } else if (type === 'truck'){
    loft(g, [
      { z:-4.30, hw:0.90, yb:0.62, yt:1.36 },
      { z:-4.10, hw:1.00, yb:0.52, yt:1.52 },
      { z:-3.30, hw:1.02, yb:0.48, yt:1.62 },
      { z:-2.30, hw:1.02, yb:0.48, yt:1.64 },
      { z:-1.62, hw:1.00, yb:0.50, yt:1.60 }
    ], body);
    bx(g, 1.86, 0.62, 0.1, 0, 1.18, -4.26, GLASS_M);
    bx(g, 0.1, 0.55, 1.0, 1.0, 1.12, -3.1, GLASS_M);
    bx(g, 0.1, 0.55, 1.0, -1.0, 1.12, -3.1, GLASS_M);
    bx(g, 2.1, 0.32, 0.24, 0, 0.62, -4.32, dark);
    /* 货箱 */
    bx(g, 2.16, 2.05, 5.4, 0, 1.60, 1.15, vmat(0xe9e7e0));
    bx(g, 2.18, 0.12, 5.42, 0, 0.62, 1.15, vmat(0x8d8578));
    bx(g, 2.14, 0.14, 0.16, 0, 2.62, 1.15, vmat(0x9a948a));
    bx(g, 0.14, 2.0, 5.3, 1.08, 1.62, 1.15, vmat(0xd6d3c9));
    bx(g, 0.14, 2.0, 5.3, -1.08, 1.62, 1.15, vmat(0xd6d3c9));
    bx(g, 2.12, 0.5, 0.1, 0, 1.9, -1.52, dark);
    wheelAt(g, 0.5, 0.32, 0.96, -3.0); wheelAt(g, 0.5, 0.32, -0.96, -3.0);
    wheelAt(g, 0.5, 0.32, 0.96, 0.5); wheelAt(g, 0.5, 0.32, -0.96, 0.5);
    wheelAt(g, 0.5, 0.32, 0.96, 2.1); wheelAt(g, 0.5, 0.32, -0.96, 2.1);
    wheelAt(g, 0.5, 0.32, 0.96, 3.1); wheelAt(g, 0.5, 0.32, -0.96, 3.1);
    bx(g, 0.5, 0.2, 0.05, 0.62, 0.86, -4.31, LAMP_WH);
    bx(g, 0.5, 0.2, 0.05, -0.62, 0.86, -4.31, LAMP_WH);
    bx(g, 0.3, 0.18, 0.05, 0.88, 0.74, 3.86, LAMP_RD);
    bx(g, 0.3, 0.18, 0.05, -0.88, 0.74, 3.86, LAMP_RD);
  } else if (type === 'van'){
    loft(g, [
      { z:-2.50, hw:0.80, yb:0.46, yt:1.00 },
      { z:-2.28, hw:0.94, yb:0.36, yt:1.42 },
      { z:-1.60, hw:0.96, yb:0.32, yt:1.72 },
      { z:-0.60, hw:0.97, yb:0.32, yt:1.82 },
      { z: 0.60, hw:0.97, yb:0.32, yt:1.82 },
      { z: 1.70, hw:0.96, yb:0.32, yt:1.80 },
      { z: 2.26, hw:0.92, yb:0.36, yt:1.72 },
      { z: 2.42, hw:0.82, yb:0.42, yt:1.50 }
    ], body);
    loft(g, [
      { z:-2.20, hw:0.86, yb:1.28, yt:1.66 },
      { z:-1.82, hw:0.90, yb:1.30, yt:1.76 },
      { z:-0.50, hw:0.925, yb:1.30, yt:1.80 },
      { z: 1.40, hw:0.92, yb:1.30, yt:1.78 },
      { z: 2.10, hw:0.86, yb:1.30, yt:1.66 }
    ], GLASS_M);
    loft(g, [
      { z:-0.60, hw:0.90, yb:1.775, yt:1.885 },
      { z: 0.60, hw:0.90, yb:1.775, yt:1.885 },
      { z: 1.66, hw:0.88, yb:1.755, yt:1.855 }
    ], body);
    wheelAt(g, 0.36, 0.26, 0.985, -1.55); wheelAt(g, 0.36, 0.26, -0.985, -1.55);
    wheelAt(g, 0.36, 0.26, 0.985, 1.50); wheelAt(g, 0.36, 0.26, -0.985, 1.50);
    bx(g, 1.55, 0.1, 0.1, 0, 0.48, -2.5, trimM);
    bx(g, 0.44, 0.18, 0.05, 0.64, 0.84, -2.5, LAMP_WH);
    bx(g, 0.44, 0.18, 0.05, -0.64, 0.84, -2.5, LAMP_WH);
    bx(g, 0.24, 0.46, 0.05, 0.80, 1.16, 2.42, LAMP_RD);
    bx(g, 0.24, 0.46, 0.05, -0.80, 1.16, 2.42, LAMP_RD);
  } else if (type === 'ev'){
    loft(g, [
      { z:-1.55, hw:0.62, yb:0.44, yt:0.66 },
      { z:-1.35, hw:0.74, yb:0.34, yt:0.82 },
      { z:-0.60, hw:0.78, yb:0.30, yt:0.88 },
      { z: 0.40, hw:0.78, yb:0.30, yt:0.88 },
      { z: 1.10, hw:0.75, yb:0.33, yt:0.84 },
      { z: 1.45, hw:0.66, yb:0.40, yt:0.70 }
    ], body);
    loft(g, [
      { z:-0.72, hw:0.64, yb:0.84, yt:0.90 },
      { z:-0.52, hw:0.66, yb:0.84, yt:1.30 },
      { z: 0.10, hw:0.67, yb:0.84, yt:1.42 },
      { z: 0.66, hw:0.65, yb:0.84, yt:1.28 },
      { z: 0.92, hw:0.58, yb:0.84, yt:0.98 }
    ], GLASS_M);
    loft(g, [
      { z:-0.50, hw:0.60, yb:1.40, yt:1.47 },
      { z: 0.12, hw:0.60, yb:1.41, yt:1.48 },
      { z: 0.62, hw:0.56, yb:1.27, yt:1.34 }
    ], body);
    bx(g, 0.045, 0.18, 0.62, 0.79, 0.66, 0.1, vmat(0x6ff0cf));
    bx(g, 0.045, 0.18, 0.62, -0.79, 0.66, 0.1, vmat(0x6ff0cf));
    wheelAt(g, 0.28, 0.22, 0.80, -0.98); wheelAt(g, 0.28, 0.22, -0.80, -0.98);
    wheelAt(g, 0.28, 0.22, 0.80, 0.94); wheelAt(g, 0.28, 0.22, -0.80, 0.94);
    bx(g, 0.34, 0.12, 0.05, 0.44, 0.62, -1.56, LAMP_WH);
    bx(g, 0.34, 0.12, 0.05, -0.44, 0.62, -1.56, LAMP_WH);
    bx(g, 0.5, 0.07, 0.05, 0, 0.72, 1.46, LAMP_RD);
  } else if (type === 'moto'){
    /* 摩托车 + 骑手（车头朝 -z，与其它车同向）：油箱/车架/排气/挡泥板/后视镜/外卖箱 */
    const metal = vmat(0xb8c0c6), darkM = vmat(0x20242a), tireM = vmat(0x141619), leather = vmat(0x2a2f36);
    const jacket = vmat(0x2b3a55), pants = vmat(0x1b2436), helmet = vmat(0xe6e0d2), boxM = vmat(0xd9a13c);
    wheelAt(g, 0.33, 0.11, 0, -0.72); wheelAt(g, 0.33, 0.11, 0, 0.72);
    fenderV(g, 0.385, 0.046, 1.8, 0.66, body, 0, 0.33, -0.72);        // 前挡泥板
    fenderV(g, 0.385, 0.046, 1.85, 0.55, darkM, 0, 0.33, 0.72);       // 后挡泥板
    /* 前叉 + 车把 + 握把 + 后视镜 */
    for (const s of [1, -1]){
      rodV(g, s * 0.085, 0.33, -0.72, s * 0.085, 0.95, -0.46, 0.028, metal);
      rodV(g, s * 0.085, 0.56, -0.59, s * 0.085, 0.95, -0.46, 0.036, darkM);
      bx(g, 0.10, 0.05, 0.055, s * 0.29, 0.97, -0.46, tireM);
      rodV(g, s * 0.24, 0.99, -0.46, s * 0.33, 1.10, -0.51, 0.012, darkM);
      ballV(g, 0.05, metal, s * 0.34, 1.12, -0.52, 1.25, 0.8, 0.5, 8, 6);
    }
    bx(g, 0.60, 0.04, 0.045, 0, 0.97, -0.46, darkM);
    /* 车头整流罩 + 圆灯 */
    ballV(g, 0.17, body, 0, 0.84, -0.50, 0.95, 1.0, 1.0, 10, 8);
    rodV(g, 0, 0.83, -0.55, 0, 0.83, -0.68, 0.105, metal, 0.115);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), LAMP_WH);
    lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.83, -0.695); g.add(lamp);
    /* 水滴油箱 + 白条 + 引擎 + 散热片 + 车架 + 摇臂 */
    ballV(g, 0.20, body, 0, 0.83, -0.16, 1.02, 0.80, 1.5, 12, 9);
    bx(g, 0.10, 0.035, 0.46, 0, 0.985, -0.16, vmat(0xf2f2ee));
    bx(g, 0.28, 0.28, 0.42, 0, 0.52, 0.04, darkM);
    for (let i = 0; i < 4; i++) bx(g, 0.34, 0.024, 0.23, 0, 0.475 + i * 0.052, -0.02, metal);
    ballV(g, 0.11, metal, 0.02, 0.53, 0.02, 0.5, 1, 1, 10, 7);
    for (const s of [1, -1]){
      rodV(g, s * 0.11, 0.57, -0.36, s * 0.11, 0.68, 0.12, 0.026, metal);
      rodV(g, s * 0.13, 0.42, 0.26, s * 0.13, 0.33, 0.72, 0.030, metal);
    }
    /* 排气：前段 + 消音器 + 尾口 */
    rodV(g, 0.14, 0.44, -0.16, 0.18, 0.35, 0.40, 0.032, metal);
    rodV(g, 0.18, 0.35, 0.40, 0.20, 0.385, 0.86, 0.056, metal, 0.068);
    rodV(g, 0.20, 0.385, 0.86, 0.20, 0.39, 0.93, 0.045, darkM);
    /* 坐垫 + 尾壳 + 尾灯 */
    bx(g, 0.26, 0.08, 0.44, 0, 0.86, 0.30, tireM);
    bx(g, 0.20, 0.035, 0.44, 0, 0.905, 0.30, leather);
    ballV(g, 0.14, body, 0, 0.84, 0.60, 1.0, 0.6, 1.2, 9, 7);
    bx(g, 0.15, 0.065, 0.04, 0, 0.84, 0.80, LAMP_RD);
    /* 骑手：前倾躯干 + 头盔/护目镜 + 握把的手臂 + 跨坐的腿 + 外卖箱 */
    const torso = new THREE.Group(); torso.position.set(0, 1.02, 0.30); torso.rotation.x = 0.28; g.add(torso);
    const tb = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.24, 4, 9), jacket);
    tb.position.y = 0.25; tb.scale.set(1.08, 1, 0.82); torso.add(tb);
    bx(torso, 0.31, 0.05, 0.23, 0, 0.03, 0, pants);
    bx(torso, 0.16, 0.03, 0.02, 0, 0.24, -0.135, vmat(0xf2c53d));
    // 颈 + 全盔：盔壳 + 嵌入式护目镜 + 下巴护杠 + 盔顶条纹
    rodV(g, 0, 1.34, 0.20, 0, 1.46, 0.115, 0.070, jacket);
    ballV(g, 0.190, helmet, 0, 1.585, 0.115, 1.0, 1.06, 1.10, 12, 10);
    ballV(g, 0.132, vmat(0x1a2028), 0, 1.600, -0.012, 1.06, 0.48, 0.92, 10, 8);
    ballV(g, 0.105, vmat(0x39424e), 0, 1.470, 0.010, 1.26, 0.58, 1.16, 10, 8);
    bx(g, 0.055, 0.030, 0.30, 0, 1.742, 0.10, vmat(0xf2c53d));
    bx(g, 0.30, 0.026, 0.05, 0, 1.560, 0.238, vmat(0xf2c53d));
    for (const s of [1, -1]){
      rodV(g, s * 0.19, 1.44, 0.30, s * 0.27, 1.21, -0.06, 0.052, jacket);
      ballV(g, 0.060, vmat(0x22304a), s * 0.27, 1.20, -0.07, 1, 1, 1, 8, 6);
      rodV(g, s * 0.27, 1.20, -0.07, s * 0.29, 0.99, -0.44, 0.046, jacket);
      ballV(g, 0.058, vmat(0x22262b), s * 0.29, 0.97, -0.46, 1, 0.9, 1.1, 8, 6);
      ballV(g, 0.085, pants, s * 0.13, 0.95, 0.34, 1, 1, 1, 8, 6);
      rodV(g, s * 0.14, 0.94, 0.34, s * 0.20, 0.67, -0.05, 0.072, pants);
      ballV(g, 0.068, vmat(0x2d3648), s * 0.20, 0.66, -0.06, 1, 1, 1, 8, 6);
      rodV(g, s * 0.20, 0.65, -0.06, s * 0.21, 0.40, 0.16, 0.060, pants);
      bx(g, 0.10, 0.12, 0.26, s * 0.21, 0.36, 0.09, tireM);
      bx(g, 0.105, 0.035, 0.27, s * 0.21, 0.425, 0.09, vmat(0x3a424c));
      rodV(g, s * 0.14, 0.36, 0.08, s * 0.21, 0.34, 0.08, 0.020, metal);
    }
    bx(g, 0.36, 0.34, 0.30, 0, 1.26, 0.56, boxM);
    bx(g, 0.37, 0.055, 0.31, 0, 1.40, 0.56, vmat(0x6a5acd));
    bx(g, 0.05, 0.20, 0.02, 0.12, 1.24, 0.72, vmat(0xf2f2ee));
  }
  compactVehicle(g);
  return g;
}


/* ---------- 几何压缩：把一辆车的几十个零件合并成几个 draw call ---------- */
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const WHEEL_M = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
// 整车共用：颜色全部走顶点色，车身/玻璃/饰条/车灯各自只用 1 个 draw call
const BODY_M = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const LAMP_M = new THREE.MeshBasicMaterial({ vertexColors: true });

function normGeo(mesh, color){
  let g = mesh.geometry.clone();
  if (g.index) g = g.toNonIndexed();
  mesh.updateMatrixWorld(true);
  g.applyMatrix4(mesh.matrix);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const cr = color.r, cg = color.g, cb = color.b;
  for (let i = 0; i < n; i++){ arr[i*3] = cr; arr[i*3+1] = cg; arr[i*3+2] = cb; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

/** 轮子：几何只烘旋转+缩放，平移留给 mesh.position，保证还能绕轮心转 */
function normWheel(mesh, color){
  let g = mesh.geometry.clone();
  if (g.index) g = g.toNonIndexed();
  const sc = mesh.scale;
  g.applyMatrix4(new THREE.Matrix4().makeScale(sc.x, sc.y, sc.z));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const cr = color.r, cg = color.g, cb = color.b;
  for (let i = 0; i < n; i++){ arr[i*3] = cr; arr[i*3+1] = cg; arr[i*3+2] = cb; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

const _wd = new THREE.Object3D();
export function syncWheels(im){
  const { wheelPos, wheelRot, spin } = im.userData;
  for (let i = 0; i < wheelPos.length; i++){
    _wd.position.copy(wheelPos[i]);
    _wd.rotation.set(spin, wheelRot[i].y, wheelRot[i].z);
    _wd.scale.set(1, 1, 1);
    _wd.updateMatrix();
    im.setMatrixAt(i, _wd.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
}

export function compactVehicle(g){
  const kids = g.children.slice();
  const wheelKids = [], rest = [];
  for (const c of kids){
    if (c.isMesh && (c.material === TIRE_M || c.material === RIM_M)) wheelKids.push(c);
    else rest.push(c);
  }

  // 轮子按轮心配对（胎 + 毂）
  const pairs = new Map();
  for (const w of wheelKids){
    const k = w.position.x.toFixed(3) + '|' + w.position.z.toFixed(3);
    if (!pairs.has(k)) pairs.set(k, []);
    pairs.get(k).push(w);
  }
  const newWheels = [];
  for (const arr of pairs.values()){
    const geos = arr.map(m => normWheel(m, m.material.color));
    const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, WHEEL_M);
    mesh.position.copy(arr[0].position);
    mesh.rotation.copy(arr[0].rotation);
    newWheels.push(mesh);
  }
  // 四个轮几何相同 → 合成一个 InstancedMesh，1 个 draw call
  let wheelOut = newWheels;
  if (newWheels.length > 1){
    const c0 = newWheels[0].geometry.attributes.position.count;
    if (newWheels.every(w => w.geometry.attributes.position.count === c0)){
      const im = new THREE.InstancedMesh(newWheels[0].geometry, WHEEL_M, newWheels.length);
      im.userData.wheelPos = newWheels.map(w => w.position.clone());
      im.userData.wheelRot = newWheels.map(w => w.rotation.clone());
      im.userData.spin = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;      // 实例位置在车轮处，几何原点在车身中心：不做视锥剔除，免得贴近镜头时整组轮子被剔掉
      im.castShadow = true;
      syncWheels(im);
      g.add(im);                     // ← 关键：把合并后的轮子挂进车身（之前漏了这句，所有交通车都光着身子在地上滑）
      wheelOut = im;
      for (let i = 1; i < newWheels.length; i++) newWheels[i].geometry.dispose();
      for (const w of newWheels) g.remove(w);
    }
  }
  if (wheelOut === newWheels){
    // 兜底：轮子数量/几何不一致，没走 InstancedMesh 时也要把轮子挂回去
    for (const w of newWheels) g.add(w);
  }

  // 车身其余：按受光 / 自发光两类合并，颜色走顶点色
  const lit = [], glow = [];
  for (const m of rest){
    if (!m.isMesh) { g.remove(m); continue; }
    const col = m.material.color || new THREE.Color(0xffffff);
    const geo = normGeo(m, col);
    if (m.material.type === 'MeshBasicMaterial') glow.push(geo); else lit.push(geo);
  }
  if (lit.length){
    const merged = lit.length > 1 ? mergeGeometries(lit, false) : lit[0];
    if (merged){
      const bm = new THREE.Mesh(merged, BODY_M);
      bm.castShadow = true;
      g.add(bm);
    }
  }
  if (glow.length){
    const merged = glow.length > 1 ? mergeGeometries(glow, false) : glow[0];
    if (merged) g.add(new THREE.Mesh(merged, LAMP_M));
  }
  for (const k of kids) g.remove(k);
  g.userData.wheels = wheelOut;
  return g;
}

/* ---------- 交通池 ---------- */
export const trafficGroup = new THREE.Group();
scene.add(trafficGroup);
export const TRAFFIC_N = 7;
export const traffic = [];
export const LANES_SAME = [-4.5, -1.7];
export const LANES_OPP  = [1.7, 4.5];
export const TYPES = ['sedan', 'sedan', 'suv', 'van', 'truck', 'ev', 'moto'];

export function resetVehicle(v, distAhead){
  const isOpp = Math.random() < 0.42;
  v.type = TYPES[(Math.random() * TYPES.length) | 0];
  v.dir = isOpp ? -1 : 1;
  const lanes = isOpp ? LANES_OPP : LANES_SAME;
  v.lat = lanes[(Math.random() * lanes.length) | 0] + (Math.random() - 0.5) * 0.5;
  v.s = state.dist + distAhead;
  v.spd = isOpp ? (24 + Math.random() * 16) : (16 + Math.random() * 26);
  v.hit = 0;
  if (v.mesh){ trafficGroup.remove(v.mesh); }
  v.mesh = makeVehicle(v.type, PAINT[(Math.random() * PAINT.length) | 0]);
  if (isOpp) v.mesh.rotation.y = Math.PI;
  trafficGroup.add(v.mesh);
}

export function initTraffic(){
  for (let i = 0; i < TRAFFIC_N; i++){
    const v = { s: 0, lat: 0, spd: 0, dir: 1, type: 'sedan', mesh: null, hit: false, lastS: 0 };
    traffic.push(v);
    resetVehicle(v, 90 + i * 62 + Math.random() * 40);
  }
}

export function updateTraffic(dt){
  const ps = state.dist, plat = state.lat;
  for (const v of traffic){
    v.s += v.spd * v.dir * dt;
    if (v.hit > 0){
      v.hit -= dt;
      v.s += 26 * dt;
      if (v.hit <= 0){ resetVehicle(v, 380 + Math.random() * 170); continue; }
    }
    const rel = v.s - ps;
    if (rel < -80 || rel > 600){
      resetVehicle(v, 360 + Math.random() * 190);
      continue;
    }
    const m = v.mesh;
    const cx = roadX(v.s), dx = roadDX(v.s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    /* 贴合路面：高度对齐路面上表面，并按坡度俯仰（逆向车取反），避免车头悬空/车尾陷地 */
    const slope = roadDY(v.s) * v.dir;
    m.position.set(cx + inv * v.lat, roadY(v.s) + 0.06, -v.s + dx * inv * v.lat);
    m.rotation.set(Math.atan(slope) * 0.96, Math.atan2(-dx, 1) + (v.dir < 0 ? Math.PI : 0) + (v.hit > 0 ? (v.hit - 1.1) * 0.7 : 0), 0, 'YXZ');
    const wh = m.userData.wheels;
    const spin = v.spd * dt * (v.dir < 0 ? 1 : -1) * 0.9;
    if (wh && wh.isInstancedMesh){ wh.userData.spin += spin; syncWheels(wh); }
    else if (wh) for (const w of wh) w.rotation.x += spin;

    /* 碰一下：只轻轻顿一顿、不会被罚停，也没有失败 */
    if (Math.abs(rel) < 3.0 && Math.abs(v.lat - plat) < 1.55 && state.speed > 2 && state.hitCd <= 0){
      state.hitCd = 1.3;
      state.speed *= 0.86;
      state.latVel += (plat < v.lat ? -1 : 1) * 3.2;
      state.shake = Math.min(0.5, (state.shake || 0) + 0.32);
      if (typeof sfx === 'function') sfx('bump');
      v.hit = 1.1;
      showToast('哎呀，蹭到车啦～', '没关系，接着开');
    }
  }
}


