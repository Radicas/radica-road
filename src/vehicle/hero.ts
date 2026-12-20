// @ts-nocheck
import { Builder, TPL, makeTpl, mat } from '../core/geom';
import { headLights, lampGlow } from './headlights';
import * as THREE from 'three';

/* =========================================================
   6. 主角车 —— 房车（可"破旧 / 翻新"两套车壳 + 可挂载改件）
   ========================================================= */
export const car = new THREE.Group();
car.add(lampGlow);

/* 房车可视化挂点：由 rv/visuals.ts 根据已安装零件开关 */
export const rvVisual = {
  oldBody: null,
  newBody: null,
  jacks: null,
  lamps: [],      // 前大灯（自发光）
  tails: [],      // 尾灯（自发光）
  lampGroup: null,
  tailGroup: null
};

/* 真实聚光：窄强照路面 + 宽弱过渡到远景 */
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

  /* 房车下盘 + 高顶车厢截面（车头短、车尾方，典型露营房车轮廓） */
  const SEC_LOWER = [
    { z:-2.20, hw:0.72, yb:0.46, yt:0.68 },
    { z:-2.10, hw:0.86, yb:0.36, yt:0.82 },
    { z:-1.92, hw:0.95, yb:0.30, yt:0.92 },
    { z:-1.60, hw:0.99, yb:0.27, yt:0.97 },
    { z:-1.26, hw:1.00, yb:0.25, yt:1.00 },
    { z:-0.30, hw:1.00, yb:0.24, yt:1.02 },
    { z: 1.00, hw:1.00, yb:0.25, yt:1.02 },
    { z: 1.95, hw:0.98, yb:0.28, yt:1.01 },
    { z: 2.14, hw:0.94, yb:0.32, yt:0.97 },
    { z: 2.20, hw:0.84, yb:0.40, yt:0.88 }
  ];
  const SEC_UPPER = [
    { z:-1.10, hw:0.86, yb:0.95, yt:1.04 },
    { z:-0.88, hw:0.925, yb:0.95, yt:1.52 },
    { z:-0.72, hw:0.935, yb:0.95, yt:1.76 },
    { z:-0.40, hw:0.94, yb:0.95, yt:1.85 },
    { z: 0.60, hw:0.94, yb:0.95, yt:1.87 },
    { z: 1.55, hw:0.935, yb:0.95, yt:1.85 },
    { z: 2.06, hw:0.92, yb:0.95, yt:1.80 },
    { z: 2.16, hw:0.86, yb:0.98, yt:1.68 }
  ];

  const PAL_NEW = {
    body:   new THREE.Color(0xf0e6cf),
    bodyD:  new THREE.Color(0xd8c8a6),
    glass:  new THREE.Color(0x1b2632),
    dark:   new THREE.Color(0x262b30),
    black:  new THREE.Color(0x14171a),
    chrome: new THREE.Color(0xcdd5d9),
    stripe: new THREE.Color(0x3f9a94),
    accent: new THREE.Color(0xe8734a),
    rust:   new THREE.Color(0x9a5433)
  };
  const PAL_OLD = {
    body:   new THREE.Color(0x8b8072),
    bodyD:  new THREE.Color(0x6b6154),
    glass:  new THREE.Color(0x262d33),
    dark:   new THREE.Color(0x2a2a2a),
    black:  new THREE.Color(0x181818),
    chrome: new THREE.Color(0x8f9598),
    stripe: new THREE.Color(0x6e6452),
    accent: new THREE.Color(0x8a4a2e),
    rust:   new THREE.Color(0x8f4a2c)
  };

  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true,
    flatShading: true, side: THREE.DoubleSide });

  function makeBody(P, old){
    const b = new Builder();
    const tri = (p1, p2, p3, col) => {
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

    /* 下半车身 + 高顶车厢 */
    shell(SEC_LOWER, P.body);
    shell(SEC_UPPER, P.body);

    /* 玻璃：前风挡（斜）/ 侧窗带 / 后窗 */
    b.add(TPL.box, mat(0, 1.39, -0.905, 0, 1.56, 0.78, 0.03, 0.37), P.glass, 0.01);
    for (const sx of [-1, 1]){
      b.add(TPL.box, mat(sx * 0.946, 1.33, 0.52, 0, 0.022, 0.46, 2.34), P.glass, 0.01);
      // 窗柱
      for (const zz of [-0.34, 0.32, 1.12, 1.74])
        b.add(TPL.box, mat(sx * 0.952, 1.33, zz, 0, 0.028, 0.50, 0.085), P.body, 0.02);
      // 驾驶侧后视镜
      b.add(TPL.box, mat(sx * 1.005, 1.13, -1.02, 0, 0.15, 0.028, 0.05), P.dark, 0.02);
      b.add(TPL.box, mat(sx * 1.085, 1.14, -1.06, 0, 0.085, 0.13, 0.10), P.dark, 0.02);
      b.add(TPL.box, mat(sx * 1.132, 1.14, -1.06, 0, 0.01, 0.10, 0.075), P.glass, 0.01);
      // 腰线：房车双色拉花
      b.add(TPL.box, mat(sx * 1.006, 0.86, 0.05, 0, 0.018, 0.12, 3.98), P.stripe, 0.02);
      b.add(TPL.box, mat(sx * 1.008, 0.955, 0.05, 0, 0.016, 0.035, 3.98), P.accent, 0.02);
      // 车门缝 + 把手
      b.add(TPL.box, mat(sx * 1.008, 0.66, -0.42, 0, 0.014, 0.52, 0.018), P.bodyD, 0.01);
      b.add(TPL.box, mat(sx * 1.008, 0.66, 0.46, 0, 0.014, 0.52, 0.018), P.bodyD, 0.01);
      b.add(TPL.box, mat(sx * 1.016, 0.90, -0.08, 0, 0.026, 0.04, 0.16), P.chrome, 0.01);
      // 灯框
      b.add(TPL.box, mat(sx * 0.50, 0.655, -2.185, 0, 0.32, 0.17, 0.045), P.dark, 0.01);
      b.add(TPL.box, mat(sx * 0.66, 0.73, 2.175, 0, 0.25, 0.21, 0.045), P.dark, 0.01);
      // 轮拱（深色衬边）
      for (const zz of [-1.30, 1.30])
        b.add(TPL.box, mat(sx * 1.002, 0.55, zz, 0, 0.02, 0.22, 0.98), P.black, 0.02);
    }
    b.add(TPL.box, mat(0, 1.41, 2.165, 0, 1.46, 0.46, 0.035), P.glass, 0.01);

    /* 前脸：格栅 + 保险杠 + 牌照 */
    b.add(TPL.box, mat(0, 0.585, -2.205, 0, 0.92, 0.15, 0.05), P.black, 0.02);
    for (let i = -1; i <= 1; i++)
      b.add(TPL.box, mat(0, 0.585 + i * 0.042, -2.224, 0, 0.84, 0.012, 0.02), P.chrome, 0.01);
    b.add(TPL.box, mat(0, 0.38, -2.14, 0, 1.58, 0.17, 0.16), P.bodyD, 0.02);
    b.add(TPL.box, mat(0, 0.30, -2.10, 0, 1.20, 0.09, 0.10), P.black, 0.02);
    /* 车尾：保险杠 + 门缝 */
    b.add(TPL.box, mat(0, 0.38, 2.14, 0, 1.58, 0.17, 0.16), P.bodyD, 0.02);
    b.add(TPL.box, mat(0, 0.86, 2.196, 0, 0.022, 0.86, 0.02), P.bodyD, 0.01);
    b.add(TPL.box, mat(0, 0.90, 2.202, 0, 0.16, 0.05, 0.03), P.chrome, 0.01);
    /* 车顶通风口 */
    b.add(TPL.box, mat(0, 1.895, 1.35, 0, 0.44, 0.07, 0.52), P.bodyD, 0.02);

    if (old){
      /* 破旧感：锈斑 + 补丁 + 歪斜的旧车牌 */
      for (const sx of [-1, 1]){
        b.add(TPL.box, mat(sx * 1.007, 0.52, 0.62, 0, 0.014, 0.24, 0.72), P.rust, 0.06);
        b.add(TPL.box, mat(sx * 1.007, 0.44, -1.55, 0, 0.014, 0.16, 0.46), P.rust, 0.06);
        b.add(TPL.box, mat(sx * 0.92, 1.42, 1.52, 0, 0.03, 0.22, 0.4), P.bodyD, 0.05);
      }
      b.add(TPL.box, mat(0.36, 0.70, -2.222, 0, 0.34, 0.18, 0.02), P.rust, 0.05);
      b.add(TPL.box, mat(-0.25, 1.58, 2.18, 0, 0.5, 0.28, 0.02), P.rust, 0.05);
    }
    const g = b.build();
    const mesh = new THREE.Mesh(g, bodyMat);
    mesh.castShadow = true;
    return mesh;
  }

  rvVisual.oldBody = makeBody(PAL_OLD, true);
  rvVisual.newBody = makeBody(PAL_NEW, false);
  rvVisual.newBody.visible = false;
  car.add(rvVisual.oldBody, rvVisual.newBody);

  /* ---------- 灯（自发光，装上车灯后才显示） ---------- */
  rvVisual.lampGroup = new THREE.Group();
  rvVisual.tailGroup = new THREE.Group();
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6da });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3a20 });
  for (const sx of [-1, 1]){
    const lp = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.115, 0.035), lampMat);
    lp.position.set(sx * 0.50, 0.655, -2.214);
    rvVisual.lampGroup.add(lp); rvVisual.lamps.push(lp);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.030), tailMat);
    tl.position.set(sx * 0.66, 0.73, 2.20);
    rvVisual.tailGroup.add(tl); rvVisual.tails.push(tl);
  }
  rvVisual.lampGroup.visible = false;
  rvVisual.tailGroup.visible = false;
  car.add(rvVisual.lampGroup, rvVisual.tailGroup);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xe8eef2 }));
  plate.position.set(0, 0.38, -2.225);
  car.add(plate);

  /* ---------- 支车砖（没装轮胎时垫在车底，四个） ---------- */
  const jackG = new THREE.Group();
  const jackMat = new THREE.MeshLambertMaterial({ color: 0x5c4a3a, flatShading: true });
  const jackMat2 = new THREE.MeshLambertMaterial({ color: 0x8a8f92, flatShading: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    const blk = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.34), jackMat);
    blk.position.set(sx * 0.72, 0.05, sz * 1.12); jackG.add(blk);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.12), jackMat2);
    post.position.set(sx * 0.72, 0.20, sz * 1.12); jackG.add(post);
  }
  rvVisual.jacks = jackG;
  car.add(jackG);

  /* ---------- 车轮（装轮胎后才显示） ---------- */
  const tplCyl14 = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 14), 0xffffff);
  const tplCyl10 = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), 0xffffff);
  const COL = {
    tire: new THREE.Color(0x17191c), rim: new THREE.Color(0xc2c9cd), rimD: new THREE.Color(0x7b8388)
  };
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
    const steer = new THREE.Group();
    const roll = new THREE.Group();
    const tire = new THREE.Mesh(wg, wheelMat);
    tire.castShadow = true;
    roll.add(tire);
    for (let k = 0; k < 3; k++){
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.055), markMat);
      const a = k * 2.09;
      mk.position.set(sx * 0.124, Math.cos(a) * 0.315, Math.sin(a) * 0.315);
      mk.rotation.x = a;
      roll.add(mk);
    }
    steer.add(roll);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.15, 0.10), calMat);
    cal.position.set(sx * 0.128, 0.065, -0.185);
    steer.add(cal);
    steer.position.set(sx * 0.90, 0.38, sz * 1.30);
    steer.visible = false;   // 装好轮胎后由 visuals 打开
    car.add(steer);
    wheels.push({ steer, roll, front: sz < 0 });
  }
})();
