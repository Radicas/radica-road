// @ts-nocheck
/* =========================================================
   房车改件建模：每个改件一个 builder（纯程序化几何，无外部素材）
   - buildAttachment(id) → THREE.Group，挂在 car 局部坐标
   - buildCrate(part)    → 路上的改件箱
   想加新改件：在 parts.ts 加数据 → 这里加一个 case
   ========================================================= */
import * as THREE from 'three';
import { Builder, TPL, mat } from '../core/geom';
import type { RVPart } from './parts';

const MAT_L = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
const MAT_B = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });

const col = (h) => new THREE.Color(h);
const C = {
  steel: col(0x3a4046), steelD: col(0x23272b), chrome: col(0xcdd5d9), black: col(0x15181b),
  wood: col(0x9a6b42), woodD: col(0x6e4a2c), cream: col(0xf0e6cf), coral: col(0xe8734a),
  teal: col(0x3f9a94), blue: col(0x2f5590), blueL: col(0x4f7fc4), green: col(0x5b8f4a), greenD: col(0x3f6e38),
  yellow: col(0xf7c948), pink: col(0xef7aa0), white: col(0xf4f1e8), purple: col(0x9a7ad6)
};

function meshOf(b, basic = false){
  const m = new THREE.Mesh(b.build(), basic ? MAT_B : MAT_L);
  m.castShadow = !basic;
  return m;
}

function buildRoofRack(){
  const b = new Builder();
  // 两条纵轨 + 五根横杆
  for (const sx of [-1, 1]) b.add(TPL.box, mat(sx * 0.78, 1.985, 0.55, 0, 0.055, 0.055, 2.75), C.steel, 0.03);
  for (const zz of [-0.78, -0.36, 0.1, 0.56, 1.02, 1.5, 1.92])
    b.add(TPL.box, mat(0, 1.995, zz, 0, 1.58, 0.04, 0.06), C.steelD, 0.03);
  for (const sx of [-1, 1]) for (const zz of [-0.78, 1.92])
    b.add(TPL.box, mat(sx * 0.78, 1.90, zz, 0, 0.06, 0.12, 0.08), C.steelD, 0.02);
  // 行李箱 + 帆布包 + 卷起来的垫子
  b.add(TPL.box, mat(0.28, 2.13, 0.42, 0, 0.62, 0.24, 0.82), C.teal, 0.04);
  b.add(TPL.box, mat(0.28, 2.25, 0.42, 0, 0.64, 0.022, 0.06), C.cream, 0.02);
  b.add(TPL.box, mat(0.28, 2.25, 0.42, 0, 0.06, 0.022, 0.84), C.cream, 0.02);
  b.add(TPL.box, mat(-0.34, 2.10, 0.18, 0.12, 0.46, 0.20, 0.58), C.coral, 0.04);
  b.add(TPL.box, mat(-0.34, 2.20, 0.18, 0.12, 0.48, 0.02, 0.10), C.cream, 0.02);
  b.add(TPL.cyl, mat(0, 2.04, -0.52, 0, 0.23, 1.3, 0.23, 0, Math.PI / 2), C.cream, 0.03);
  b.add(TPL.cyl, mat(0.68, 2.04, -0.52, 0, 0.235, 0.06, 0.235, 0, Math.PI / 2), C.coral, 0.02);
  b.add(TPL.cyl, mat(-0.68, 2.04, -0.52, 0, 0.235, 0.06, 0.235, 0, Math.PI / 2), C.coral, 0.02);
  return meshOf(b);
}

function buildAwning(){
  const g = new THREE.Group();
  const b = new Builder();
  // 收起状态的布卷壳（车顶右侧）
  b.add(TPL.box, mat(1.0, 1.85, 0.7, 0, 0.14, 0.14, 2.35), C.cream, 0.03);
  b.add(TPL.box, mat(1.0, 1.85, -0.5, 0, 0.155, 0.155, 0.06), C.coral, 0.02);
  b.add(TPL.box, mat(1.0, 1.85, 1.9, 0, 0.155, 0.155, 0.06), C.coral, 0.02);
  // 撑开的条纹布面：5 条斜向下伸出
  for (let i = 0; i < 5; i++){
    const x = 1.13 + i * 0.27;
    const y = 1.83 - i * 0.068;
    b.add(TPL.box, mat(x, y, 0.7, 0, 0.285, 0.026, 2.15, 0, -0.245), i % 2 ? C.cream : C.coral, 0.03);
  }
  // 外沿垂边
  b.add(TPL.box, mat(2.48, 1.49, 0.7, 0, 0.04, 0.14, 2.15), C.coral, 0.03);
  // 两根支杆
  for (const zz of [-0.28, 1.68]){
    b.add(TPL.cyl, mat(2.44, 0.74, zz, 0, 0.05, 1.48, 0.05), C.chrome, 0.02);
    b.add(TPL.box, mat(2.44, 0.03, zz, 0, 0.2, 0.05, 0.2), C.steel, 0.02);
  }
  g.add(meshOf(b));
  return g;
}

function buildSolar(){
  const b = new Builder();
  b.add(TPL.box, mat(0, 1.955, 1.38, 0, 1.16, 0.05, 1.35, 0.06), C.blue, 0.03);
  // 边框
  for (const sx of [-1, 1]) b.add(TPL.box, mat(sx * 0.60, 1.955, 1.38, 0, 0.04, 0.07, 1.39, 0.06), C.chrome, 0.02);
  for (const zz of [0.71, 2.05]) b.add(TPL.box, mat(0, 1.913 + (zz - 1.38) * -0.06, zz, 0, 1.22, 0.07, 0.04, 0.06), C.chrome, 0.02);
  // 栅格线
  for (let i = -1; i <= 1; i++)
    b.add(TPL.box, mat(i * 0.28, 1.988 + 0.0, 1.38, 0, 0.022, 0.015, 1.24, 0.06), C.blueL, 0.02);
  for (let j = -2; j <= 2; j++)
    b.add(TPL.box, mat(0, 1.986 - j * 0.06 * 0.0, 1.38 + j * 0.24, 0, 1.10, 0.015, 0.022, 0.06), C.blueL, 0.02);
  return meshOf(b);
}

function buildFairyLights(){
  const g = new THREE.Group();
  const palette = [0xffd36b, 0xff8a6a, 0x7fd0c4, 0xf28fc0];
  const mats = [];
  // 沿车顶左右边缘 + 车尾各挂一串灯泡，按颜色各合并成 1 个 mesh
  const spots = [];
  for (let i = 0; i < 9; i++){
    const z = -0.34 + i * 0.29;
    spots.push([-0.955, 1.80, z], [0.955, 1.80, z]);
  }
  for (let i = 0; i < 7; i++) spots.push([-0.78 + i * 0.26, 1.82, 2.155]);
  // 电线
  const wb = new Builder();
  for (const sx of [-1, 1]) wb.add(TPL.box, mat(sx * 0.955, 1.815, 0.84, 0, 0.022, 0.022, 2.42), C.steelD, 0.02);
  wb.add(TPL.box, mat(0, 1.835, 2.155, 0, 1.64, 0.022, 0.022), C.steelD, 0.02);
  g.add(meshOf(wb, true));

  for (let ci = 0; ci < palette.length; ci++){
    const b = new Builder();
    for (let i = ci; i < spots.length; i += palette.length){
      const [x, y, z] = spots[i];
      b.add(TPL.box, mat(x, y, z, 0, 0.062, 0.085, 0.062), col(0xffffff), 0.02);
    }
    const m = new THREE.MeshBasicMaterial({ color: palette[ci], vertexColors: true });
    const mesh = new THREE.Mesh(b.build(), m);
    g.add(mesh); mats.push(m);
  }
  g.userData.mats = mats;
  g.userData.base = palette.map(h => new THREE.Color(h));
  return g;
}

function buildFlowerBox(){
  const b = new Builder();
  const boxes = [[-0.58, 1.09, 2.225], [0.58, 1.09, 2.225]];
  for (const [x, y, z] of boxes){
    b.add(TPL.box, mat(x, y, z, 0, 0.56, 0.22, 0.26), C.wood, 0.05);
    b.add(TPL.box, mat(x, y + 0.115, z, 0, 0.595, 0.035, 0.29), C.woodD, 0.04);
    // 叶子 + 小花
    const petals = [C.pink, C.yellow, C.white, C.coral, C.pink, C.yellow];
    for (let i = 0; i < 7; i++){
      const fx = x - 0.24 + i * 0.08, fz = z + ((i % 2) ? 0.05 : -0.04);
      b.add(TPL.ico, mat(fx, y + 0.16 + (i % 3) * 0.025, fz, 0, 0.075, 0.06, 0.075), i % 2 ? C.green : C.greenD, 0.08);
      if (i % 2 === 0) b.add(TPL.box, mat(fx, y + 0.235, fz, 0.6, 0.075, 0.075, 0.075, 0.5, 0.3), petals[i % petals.length], 0.05);
    }
  }
  return meshOf(b);
}

function buildSpeaker(){
  const b = new Builder();
  b.add(TPL.box, mat(0, 1.95, -0.30, 0, 0.68, 0.34, 0.26), C.coral, 0.04);
  b.add(TPL.box, mat(0, 1.95, -0.438, 0, 0.60, 0.26, 0.02), C.cream, 0.02);
  for (const sx of [-0.17, 0.17]){
    b.add(TPL.cyl, mat(sx, 1.95, -0.452, 0, 0.165, 0.025, 0.165, Math.PI / 2), C.steelD, 0.03);
    b.add(TPL.cyl, mat(sx, 1.95, -0.462, 0, 0.07, 0.025, 0.07, Math.PI / 2), C.chrome, 0.03);
  }
  b.add(TPL.box, mat(0, 1.95, -0.455, 0, 0.12, 0.05, 0.015), C.steelD, 0.02);
  // 提手
  b.add(TPL.box, mat(-0.22, 2.15, -0.30, 0, 0.03, 0.06, 0.03), C.chrome, 0.02);
  b.add(TPL.box, mat(0.22, 2.15, -0.30, 0, 0.03, 0.06, 0.03), C.chrome, 0.02);
  b.add(TPL.box, mat(0, 2.185, -0.30, 0, 0.50, 0.03, 0.03), C.chrome, 0.02);
  return meshOf(b);
}

function buildBattery(){
  const b = new Builder();
  b.add(TPL.box, mat(-0.60, 0.60, 2.235, 0, 0.32, 0.26, 0.18), C.steelD, 0.04);
  b.add(TPL.box, mat(-0.60, 0.735, 2.235, 0, 0.34, 0.03, 0.20), C.blue, 0.03);
  b.add(TPL.cyl, mat(-0.69, 0.77, 2.235, 0, 0.075, 0.05, 0.075), C.coral, 0.02);
  b.add(TPL.cyl, mat(-0.51, 0.77, 2.235, 0, 0.075, 0.05, 0.075), C.black, 0.02);
  return meshOf(b);
}

function buildSteeringWheel(){
  const b = new Builder();
  for (let i = 0; i < 10; i++){
    const a = (i / 10) * Math.PI * 2;
    b.add(TPL.box, mat(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0, 0, 0.17, 0.045, 0.04, 0, a + Math.PI / 2), C.black, 0.02);
  }
  for (const a of [0, 2.1, 4.2]) b.add(TPL.box, mat(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0, 0, 0.17, 0.035, 0.03, 0, a), C.steel, 0.02);
  const m = meshOf(b);
  m.position.set(0.32, 1.25, -0.62);
  m.rotation.x = 0.5;
  return m;
}

/* 改件 → 3D 挂件（未安装时由 visuals.ts 隐藏） */
export function buildAttachment(id: string): THREE.Object3D {
  switch (id){
    case 'roofRack': return buildRoofRack();
    case 'awning': return buildAwning();
    case 'solar': return buildSolar();
    case 'fairyLights': return buildFairyLights();
    case 'flowerBox': return buildFlowerBox();
    case 'speaker': return buildSpeaker();
    case 'battery': return buildBattery();
    case 'steering': return buildSteeringWheel();
    default: return new THREE.Group();
  }
}

/* ---------- 路上的改件箱 ---------- */
export function buildCrate(part: RVPart): THREE.Group {
  const g = new THREE.Group();
  const b = new Builder();
  // 木箱本体（带木条边框）
  b.add(TPL.box, mat(0, 0, 0, 0, 0.72, 0.72, 0.72), C.wood, 0.06);
  for (const sy of [-1, 1]){
    b.add(TPL.box, mat(0, sy * 0.33, 0, 0, 0.78, 0.09, 0.78), C.woodD, 0.04);
    for (const sx of [-1, 1]) b.add(TPL.box, mat(sx * 0.33, sy * 0.33, 0, 0, 0.09, 0.10, 0.78), C.woodD, 0.04);
  }
  const pc = col(part.color);
  // 彩带十字 + 蝴蝶结
  b.add(TPL.box, mat(0, 0, 0, 0, 0.76, 0.76, 0.14), pc, 0.03);
  b.add(TPL.box, mat(0, 0, 0, 0, 0.14, 0.76, 0.76), pc, 0.03);
  b.add(TPL.box, mat(0, 0.40, 0, 0, 0.22, 0.10, 0.18), pc, 0.03);
  // 顶部小星牌
  const cube = meshOf(b);
  g.add(cube);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshBasicMaterial({ color: part.color }));
  crystal.position.set(0, 0.95, 0);
  g.add(crystal);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 20),
    new THREE.MeshBasicMaterial({ color: part.color, transparent: true, opacity: 0.55 }));
  ring.position.set(0, 0.95, 0); ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.userData.crystal = crystal;
  g.userData.ring = ring;
  return g;
}
