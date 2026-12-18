// @ts-nocheck
import { Builder, TPL, makeTpl, mat } from '../core/geom';
import { bx, traffic } from './traffic';
import { headLights, lampGlow } from './headlights';
import * as THREE from 'three';

/* =========================================================
   6. 车辆
   ========================================================= */
export const car = new THREE.Group();
car.add(lampGlow);
/* 真实聚光：窄强照路面 + 宽弱过渡到远景，纯光照不出贴图痕迹 */
for (const sx of [-1, 1]){
  const near = new THREE.SpotLight(0xfff6e2, 0, 90, 0.30, 0.42, 0.0);
  near.position.set(sx * 0.72, 0.78, -2.2);
  const tn = new THREE.Object3D();
  tn.position.set(sx * 0.72, -1.9, -34);
  car.add(tn); near.target = tn; car.add(near);
  near.userData.k = 2.6;
  headLights.push(near);

  const far = new THREE.SpotLight(0xfff0d2, 0, 130, 0.78, 0.90, 0.0);
  far.position.set(sx * 0.72, 0.78, -2.2);
  const tf = new THREE.Object3D();
  tf.position.set(sx * 0.72, -7.5, -60);
  car.add(tf); far.target = tf; car.add(far);
  far.userData.k = 0.55;
  headLights.push(far);
}
export const wheels = [];
window.__wheels = wheels;
(() => {
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true,
    flatShading: true, side: THREE.DoubleSide });
  const COL = {
    body:   new THREE.Color(0xc23a2c),
    bodyD:  new THREE.Color(0x9c2b21),
    glass:  new THREE.Color(0x1b2530),
    dark:   new THREE.Color(0x22262b),
    black:  new THREE.Color(0x14161a),
    chrome: new THREE.Color(0xc9d0d4),
    tire:   new THREE.Color(0x17191c),
    rim:    new THREE.Color(0xc2c9cd),
    rimD:   new THREE.Color(0x7b8388)
  };

  /* ---------- 通用：超椭圆截面放样 ---------- */
  const NSEG = 16, EXP = 0.62;
  const ringPts = (hw, yb, yt) => {
    const cy = (yb + yt) / 2, hy = (yt - yb) / 2, out = [];
    for (let i = 0; i < NSEG; i++){
      const t = (i / NSEG) * Math.PI * 2;
      const c = Math.cos(t), sn = Math.sin(t);
      out.push([
        hw * Math.sign(c) * Math.pow(Math.abs(c), EXP),
        cy + hy * Math.sign(sn) * Math.pow(Math.abs(sn), EXP)
      ]);
    }
    return out;
  };

  const b = new Builder();
  const tri = (p1, p2, p3, col, jit) => {
    const ax = p2[0]-p1[0], ay = p2[1]-p1[1], az = p2[2]-p1[2];
    const bx = p3[0]-p1[0], by = p3[1]-p1[1], bz = p3[2]-p1[2];
    let nx = ay*bz-az*by, ny = az*bx-ax*bz, nz = ax*by-ay*bx;
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    b.p.push(p1[0],p1[1],p1[2], p2[0],p2[1],p2[2], p3[0],p3[1],p3[2]);
    for (let k = 0; k < 3; k++){ b.n.push(nx, ny, nz); b.c.push(col.r, col.g, col.b); }
  };

  const shell = (secs, col) => {
    const rings = secs.map(o => ringPts(o.hw, o.yb, o.yt));
    for (let i = 0; i < secs.length - 1; i++){
      const z0 = secs[i].z, z1 = secs[i+1].z, r0 = rings[i], r1 = rings[i+1];
      for (let k = 0; k < NSEG; k++){
        const k2 = (k + 1) % NSEG;
        const A = [r0[k][0], r0[k][1], z0], Bq = [r0[k2][0], r0[k2][1], z0];
        const Cq = [r1[k2][0], r1[k2][1], z1], D = [r1[k][0], r1[k][1], z1];
        tri(A, Bq, Cq, col); tri(A, Cq, D, col);
      }
    }
    // 两端封盖
    for (const [idx, zz] of [[0, secs[0].z], [secs.length - 1, secs[secs.length-1].z]]){
      const r = rings[idx];
      const cy = (secs[idx].yb + secs[idx].yt) / 2;
      const cen = [0, cy, zz];
      for (let k = 0; k < NSEG; k++){
        const k2 = (k + 1) % NSEG;
        tri(cen, [r[k][0], r[k][1], zz], [r[k2][0], r[k2][1], zz], col);
      }
    }
  };

  /* ---------- 主车身 ---------- */
  const SEC_BODY = [
    { z:-2.15, hw:0.72, yb:0.385, yt:0.645 },
    { z:-2.02, hw:0.85, yb:0.31, yt:0.70 },
    { z:-1.80, hw:0.92, yb:0.26, yt:0.76 },
    { z:-1.35, hw:0.96, yb:0.23, yt:0.80 },
    { z:-0.80, hw:0.975, yb:0.21, yt:0.82 },
    { z: 0.00, hw:0.98, yb:0.21, yt:0.83 },
    { z: 0.70, hw:0.97, yb:0.22, yt:0.82 },
    { z: 1.35, hw:0.95, yb:0.24, yt:0.80 },
    { z: 1.85, hw:0.90, yb:0.28, yt:0.76 },
    { z: 2.05, hw:0.82, yb:0.34, yt:0.70 },
    { z: 2.15, hw:0.72, yb:0.40, yt:0.64 }
  ];
  shell(SEC_BODY, COL.body);

  /* ---------- 座舱玻璃 ---------- */
  const SEC_CAB = [
    { z:-0.90, hw:0.795, yb:0.755, yt:0.84 },
    { z:-0.70, hw:0.812, yb:0.755, yt:1.06 },
    { z:-0.40, hw:0.812, yb:0.755, yt:1.22 },
    { z:-0.06, hw:0.805, yb:0.755, yt:1.295 },
    { z: 0.42, hw:0.795, yb:0.755, yt:1.315 },
    { z: 0.86, hw:0.775, yb:0.755, yt:1.275 },
    { z: 1.16, hw:0.725, yb:0.755, yt:1.13 },
    { z: 1.40, hw:0.645, yb:0.755, yt:0.90 }
  ];
  shell(SEC_CAB, COL.glass);

  /* ---------- 底盘 / 侧裙 ---------- */
  b.add(TPL.box, mat(0, 0.245, 0.0, 0, 1.70, 0.08, 3.50), COL.dark, 0.02);
  for (const sx of [-1, 1])
    b.add(TPL.box, mat(sx * 0.928, 0.290, 0.05, 0, 0.09, 0.14, 2.70), COL.black, 0.02);

  /* ---------- 腰线 / 门缝 / 把手 ---------- */
  for (const sx of [-1, 1]){
    for (const [z0, z1, xx] of [[-1.34, -0.55, 0.778], [-0.55, 0.52, 0.792], [0.52, 1.42, 0.770]])
      b.add(TPL.box, mat(sx * xx, 0.742, (z0 + z1) / 2, 0, 0.020, 0.028, z1 - z0), COL.chrome, 0.012);
    b.add(TPL.box, mat(sx * 0.885, 0.55, -0.42, 0, 0.012, 0.30, 0.012), COL.bodyD, 0.01);
    b.add(TPL.box, mat(sx * 0.880, 0.56, 0.86, 0, 0.012, 0.30, 0.012), COL.bodyD, 0.01);
    b.add(TPL.box, mat(sx * 0.845, 0.700, 0.20, 0, 0.024, 0.036, 0.15), COL.chrome, 0.01);

    // 后视镜
    b.add(TPL.box, mat(sx * 0.885, 0.955, -0.62, 0, 0.20, 0.024, 0.042), COL.dark, 0.02);
    b.add(TPL.box, mat(sx * 0.995, 0.975, -0.665, 0, 0.078, 0.075, 0.145), COL.body, 0.02);
    b.add(TPL.box, mat(sx * 1.036, 0.975, -0.712, 0, 0.009, 0.062, 0.118), COL.glass, 0.01);
    // 大灯 / 尾灯（外观用深色框）
    b.add(TPL.box, mat(sx * 0.48, 0.545, -2.155, 0, 0.34, 0.15, 0.05), COL.dark, 0.01);
    b.add(TPL.box, mat(sx * 0.56, 0.60, 2.155, 0, 0.30, 0.11, 0.05), COL.dark, 0.01);
  }

  /* ---------- 前脸 ---------- */
  b.add(TPL.box, mat(0, 0.475, -2.145, 0, 0.60, 0.17, 0.05), COL.black, 0.02);
  for (let i = -1; i <= 1; i++)
    b.add(TPL.box, mat(0, 0.475 + i * 0.045, -2.165, 0, 0.56, 0.012, 0.02), COL.chrome, 0.01);
  b.add(TPL.box, mat(0, 0.335, -2.135, 0, 1.34, 0.14, 0.10), COL.bodyD, 0.02);
  b.add(TPL.box, mat(0, 0.275, -2.10, 0, 1.10, 0.08, 0.10), COL.black, 0.02);

  /* ---------- 车尾 ---------- */
  b.add(TPL.box, mat(0, 0.335, 2.135, 0, 1.36, 0.14, 0.10), COL.bodyD, 0.02);
  b.add(TPL.box, mat(0, 0.44, 2.10, 0, 0.46, 0.11, 0.03), COL.chrome, 0.01);
  for (const sx of [-1, 1])
    b.add(TPL.box, mat(sx * 0.44, 0.26, 2.10, 0, 0.11, 0.09, 0.13), COL.chrome, 0.02);
  // 尾翼
  b.add(TPL.box, mat(0, 0.705, 2.06, 0, 1.08, 0.038, 0.14, -0.07, 0), COL.bodyD, 0.02);

  const g = b.build();
  const bodyMesh = new THREE.Mesh(g, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = false;
  car.add(bodyMesh);

  /* ---------- 灯（自发光） ---------- */
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6da });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3a20 });
  for (const sx of [-1, 1]){
    const lp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.115, 0.035), lampMat);
    lp.position.set(sx * 0.48, 0.545, -2.168);
    car.add(lp);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.055, 0.030), tailMat);
    tl.position.set(sx * 0.45, 0.585, 2.168);
    car.add(tl);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.048, 0.022),
    new THREE.MeshBasicMaterial({ color: 0x5a1510 }));
  bar.position.set(0, 0.585, 2.163);
  car.add(bar);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.105, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xe8eef2 }));
  plate.position.set(0, 0.435, 2.172);
  car.add(plate);

  /* ---------- 车轮 ---------- */
  const tplCyl14 = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 14), 0xffffff);
  const tplCyl10 = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), 0xffffff);
  const wb = new Builder();
  wb.add(tplCyl14, mat(0, 0, 0, 0, 0.76, 0.245, 0.76, 0, Math.PI / 2), COL.tire, 0.03);
  wb.add(tplCyl10, mat(0, 0, 0, 0, 0.475, 0.256, 0.475, 0, Math.PI / 2), COL.rimD, 0.02);
  wb.add(tplCyl10, mat(0, 0, 0, 0, 0.175, 0.264, 0.175, 0, Math.PI / 2), COL.rim, 0.02);
  for (let i = 0; i < 5; i++){
    const a = (i / 5) * Math.PI * 2;
    wb.add(TPL.box, mat(0, Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0, 0.268, 0.235, 0.050, a, 0), COL.rim, 0.02);
  }
  const wg = wb.build();
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true,
    flatShading: true, side: THREE.DoubleSide });
  const calMat = new THREE.MeshLambertMaterial({ color: 0xb8442e, flatShading: true });
  const markMat = new THREE.MeshLambertMaterial({ color: 0xd6dde2, flatShading: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    const steer = new THREE.Group();   // 外层：只做转向
    const roll = new THREE.Group();    // 内层：只做滚动
    const tire = new THREE.Mesh(wg, wheelMat);
    tire.castShadow = true;
    roll.add(tire);
    // 胎侧标记（随轮滚动，打破 5 重对称造成的“看起来没转”）
    for (let k = 0; k < 3; k++){
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.055), markMat);
      const a = k * 2.09;
      mk.position.set(sx * 0.124, Math.cos(a) * 0.315, Math.sin(a) * 0.315);
      mk.rotation.x = a;
      roll.add(mk);
    }
    steer.add(roll);
    // 刹车卡钳（固定在转向组上，不随轮滚动 —— 视觉参照物）
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.15, 0.10), calMat);
    cal.position.set(sx * 0.128, 0.065, -0.185);
    steer.add(cal);
    steer.position.set(sx * 0.88, 0.38, sz * 1.30);
    car.add(steer);
    wheels.push({ steer, roll, front: sz < 0 });
  }
})();
