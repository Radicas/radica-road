// @ts-nocheck
import { roadDX, roadX, roadY } from '../world/path';
import { BOXG, LAMP_RD, LAMP_WH, bx, traffic, vmat, wheelAt } from './traffic';
import { showToast } from '../ui/hud';
import { scene } from '../core/refs';
import { state } from '../core/state';
import { lerp } from '../core/util';
import { sky } from '../world/sky';
import * as THREE from 'three';


/* ---------- 建模小工具：圆柱肢段 / 球体 / 胶囊 / 挡泥板弧 ---------- */
const _up = new THREE.Vector3(0, 1, 0);
function rod(g, x1, y1, z1, x2, y2, z2, r, m, r2){
  const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, 8), m);
  o.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  o.quaternion.setFromUnitVectors(_up, new THREE.Vector3(dx / len, dy / len, dz / len));
  g.add(o); return o;
}
function ball(g, r, m, x, y, z, sx = 1, sy = 1, sz = 1, ws = 10, hs = 8){
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), m);
  o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o;
}
function cap(g, r, len, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1){
  const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 9), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); g.add(o); return o;
}
function fenderArc(g, R, tube, arc, start, m, x, y, z){
  const geo = new THREE.TorusGeometry(R, tube, 5, 10, arc);
  geo.rotateZ(start);
  geo.rotateY(-Math.PI / 2);
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o;
}

/* ---------- 彩蛋：超人 / 假面骑士 ---------- */
export const eggGroup = new THREE.Group();
scene.add(eggGroup);
export let egg = null;

export function makeSuperman(){
  const g = new THREE.Group();
  const blue = vmat(0x1f47a8), blueD = vmat(0x173a86), red = vmat(0xcc2b28), redD = vmat(0xa61f1d);
  const skin = vmat(0xe9bd98), hair = vmat(0x14161a), gold = vmat(0xf2c53d), white = vmat(0xf5f3ea);
  /* 躯干：胶囊胸腔 + 腰胯 + 腰带 */
  cap(g, 0.20, 0.30, blue, 0, 0.06, 0, 0, 0, 0, 1.12, 1, 0.76);
  ball(g, 0.17, blueD, 0, -0.16, 0, 1.08, 0.86, 0.78);
  bx(g, 0.42, 0.055, 0.27, 0, -0.075, 0, gold);
  bx(g, 0.085, 0.09, 0.03, 0, -0.075, -0.15, red);
  /* 胸前 S 盾：黄色菱形 + 红心 + 金 S */
  const sh = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.155, 0.03), gold);
  sh.position.set(0, 0.115, -0.158); sh.rotation.z = Math.PI / 4; g.add(sh);
  const sh2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.03), red);
  sh2.position.set(0, 0.115, -0.176); sh2.rotation.z = Math.PI / 4; g.add(sh2);
  bx(g, 0.05, 0.03, 0.02, 0, 0.125, -0.192, gold);
  bx(g, 0.03, 0.03, 0.02, 0.025, 0.095, -0.192, gold);
  /* 肩 + 前伸的双臂（超人飞行姿） */
  for (const s of [1, -1]){
    ball(g, 0.115, blue, s * 0.265, 0.23, 0, 1.05, 1, 1, 9, 7);
    rod(g, s * 0.27, 0.23, -0.02, s * 0.27, 0.24, -0.30, 0.078, blue);
    ball(g, 0.080, blueD, s * 0.27, 0.24, -0.30, 1, 1, 1, 8, 6);
    rod(g, s * 0.27, 0.24, -0.30, s * 0.26, 0.24, -0.58, 0.068, blue);
    ball(g, 0.084, skin, s * 0.26, 0.24, -0.65, 1, 0.95, 1.15, 8, 6);
  }
  /* 颈 + 头 + 脸 */
  rod(g, 0, 0.25, 0, 0, 0.34, 0, 0.072, skin);
  ball(g, 0.15, skin, 0, 0.44, 0, 0.95, 1.08, 0.98, 12, 10);
  ball(g, 0.156, hair, 0, 0.492, 0.058, 1.0, 0.84, 0.90, 12, 8);
  bx(g, 0.075, 0.045, 0.06, 0, 0.505, -0.132, hair);
  bx(g, 0.035, 0.035, 0.02, 0.045, 0.535, -0.098, hair);
  for (const s of [1, -1]){
    ball(g, 0.023, white, s * 0.055, 0.452, -0.130, 1, 0.9, 0.6, 6, 5);
    ball(g, 0.013, hair, s * 0.050, 0.452, -0.146, 1, 1, 0.6, 6, 5);
    bx(g, 0.066, 0.015, 0.02, s * 0.058, 0.494, -0.134, hair);
    ball(g, 0.028, skin, s * 0.148, 0.438, 0, 0.5, 0.9, 0.7, 6, 5);
  }
  bx(g, 0.032, 0.055, 0.04, 0, 0.432, -0.150, skin);
  bx(g, 0.07, 0.016, 0.02, 0, 0.383, -0.137, redD);
  /* 并拢后伸的双腿 + 红靴 */
  for (const s of [1, -1]){
    ball(g, 0.096, blue, s * 0.105, -0.245, 0, 1, 1, 1, 8, 6);
    rod(g, s * 0.105, -0.26, 0.0, s * 0.112, -0.54, 0.02, 0.092, blue);
    ball(g, 0.088, blueD, s * 0.112, -0.55, 0.02, 1, 1, 1, 8, 6);
    rod(g, s * 0.112, -0.56, 0.02, s * 0.118, -0.80, 0.03, 0.082, blue);
    rod(g, s * 0.118, -0.80, 0.03, s * 0.120, -0.96, 0.03, 0.092, red, 0.106);
    ball(g, 0.086, red, s * 0.120, -0.985, 0.03, 0.86, 1.05, 1.45, 8, 6);
  }
  /* 披风：6 段飘带，逐段加宽（updateEggs 逐帧摆动 y） */
  const cape = [];
  for (let i = 0; i < 6; i++){
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.42 + i * 0.075, 0.035, 0.26), red);
    c.position.set(0, 0.28 - i * 0.03, 0.16 + i * 0.25);
    g.add(c); cape.push(c);
  }
  g.userData.cape = cape;
  g.rotation.x = -1.15;
  g.scale.setScalar(2.05);
  /* 拖尾：几条渐隐的薄片，跟着人走 */
  const trail = [];
  for (let i = 0; i < 5; i++){
    const tm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 - i * 0.04 });
    const t2 = new THREE.Mesh(BOXG, tm);
    t2.scale.set(0.1 + i * 0.05, 0.02, 2.4 + i * 1.1);
    t2.position.set(0, 0.1, 1.6 + i * 1.4);
    g.add(t2); trail.push(t2);
  }
  g.userData.trail = trail;
  return g;
}

export function makeRider(){
  const g = new THREE.Group();
  const suit = vmat(0x1d2320), green = vmat(0x2f9a58), greenD = vmat(0x1f6b3e);
  const red = vmat(0xd42a26), metal = vmat(0xb8c0c6), darkM = vmat(0x20242a), tire = vmat(0x141619);
  const glowG = new THREE.MeshBasicMaterial({ color: 0x9dffcf });
  /* 摩托（车头朝 -z，和路上其他车同向） */
  wheelAt(g, 0.35, 0.13, 0, -0.80); wheelAt(g, 0.35, 0.15, 0, 0.78);
  fenderArc(g, 0.40, 0.05, 1.85, 0.62, green, 0, 0.35, -0.80);
  fenderArc(g, 0.40, 0.05, 1.90, 0.55, greenD, 0, 0.35, 0.78);
  /* 前叉 + 车把 + 后视镜 */
  for (const s of [1, -1]){
    rod(g, s * 0.10, 0.35, -0.80, s * 0.10, 1.00, -0.50, 0.032, metal);
    rod(g, s * 0.10, 0.62, -0.63, s * 0.10, 1.00, -0.50, 0.041, darkM);
    bx(g, 0.11, 0.055, 0.06, s * 0.30, 1.03, -0.50, tire);
    rod(g, s * 0.24, 1.05, -0.50, s * 0.34, 1.16, -0.55, 0.014, darkM);
    ball(g, 0.055, metal, s * 0.35, 1.18, -0.56, 1.2, 0.8, 0.5, 8, 6);
  }
  bx(g, 0.62, 0.045, 0.05, 0, 1.03, -0.50, darkM);
  /* 车头整流罩 + 圆灯 */
  ball(g, 0.21, green, 0, 0.86, -0.55, 0.95, 1.0, 1.1, 10, 8);
  rod(g, 0, 0.86, -0.60, 0, 0.86, -0.74, 0.115, metal, 0.125);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.03, 12), LAMP_WH);
  lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.86, -0.76); g.add(lamp);
  /* 油箱 + 白条 + 引擎散热片 + 车架 + 摇臂 */
  ball(g, 0.21, green, 0, 0.86, -0.20, 1.05, 0.80, 1.55, 12, 9);
  bx(g, 0.07, 0.04, 0.54, 0, 1.02, -0.20, vmat(0xf2f4f2));
  bx(g, 0.30, 0.30, 0.44, 0, 0.55, 0.02, darkM);
  for (let i = 0; i < 4; i++) bx(g, 0.36, 0.026, 0.24, 0, 0.50 + i * 0.055, -0.04, metal);
  ball(g, 0.115, metal, 0.02, 0.56, 0.0, 0.5, 1.0, 1.0, 10, 7);
  for (const s of [1, -1]){
    rod(g, s * 0.12, 0.60, -0.40, s * 0.12, 0.72, 0.10, 0.028, metal);
    rod(g, s * 0.14, 0.44, 0.25, s * 0.14, 0.35, 0.78, 0.032, metal);
  }
  /* 排气：前段 + 消音器 + 尾口 */
  rod(g, 0.15, 0.46, -0.18, 0.19, 0.36, 0.42, 0.036, metal);
  rod(g, 0.19, 0.36, 0.42, 0.21, 0.40, 0.92, 0.062, metal, 0.076);
  rod(g, 0.21, 0.40, 0.92, 0.21, 0.41, 1.00, 0.050, darkM);
  /* 坐垫 + 尾壳 + 尾灯 */
  bx(g, 0.28, 0.085, 0.46, 0, 0.90, 0.34, tire);
  bx(g, 0.22, 0.04, 0.46, 0, 0.955, 0.34, vmat(0x2c3036));
  ball(g, 0.15, greenD, 0, 0.88, 0.66, 1.0, 0.62, 1.25, 9, 7);
  bx(g, 0.16, 0.07, 0.04, 0, 0.88, 0.90, LAMP_RD);
  /* 骑手：黑色皮衣 + 绿装甲 + 红围巾；躯干前倾 */
  const torso = new THREE.Group();
  torso.position.set(0, 1.14, 0.24); torso.rotation.x = 0.34; g.add(torso);
  const tb = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.26, 4, 9), suit);
  tb.scale.set(1.12, 1, 0.84); tb.position.y = 0.26; torso.add(tb);
  bx(torso, 0.34, 0.20, 0.08, 0, 0.33, -0.145, green);          // 胸甲
  bx(torso, 0.14, 0.05, 0.04, 0, 0.37, -0.188, red);            // 胸甲红灯
  bx(torso, 0.37, 0.055, 0.24, 0, 0.05, 0, vmat(0x2a2f36));     // 腰带
  bx(torso, 0.10, 0.095, 0.035, 0, 0.05, -0.125, green);        // 变身器
  ball(torso, 0.118, green, 0.255, 0.44, 0, 1, 0.85, 1.0, 9, 7);
  ball(torso, 0.118, green, -0.255, 0.44, 0, 1, 0.85, 1.0, 9, 7);
  /* 头（随躯干前倾）：头盔 + 复眼 + 格栅 + 天线 + 冠饰 */
  const hd = new THREE.Group(); hd.position.set(0, 0.67, -0.04); torso.add(hd);
  ball(hd, 0.185, suit, 0, 0, 0, 1.0, 1.08, 1.05, 12, 10);
  bx(hd, 0.31, 0.075, 0.06, 0, 0.035, -0.155, greenD);
  for (const s of [1, -1]){
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 7), glowG);
    eye.position.set(s * 0.085, 0.03, -0.135); eye.scale.set(1.15, 0.85, 0.55); hd.add(eye);
  }
  bx(hd, 0.13, 0.075, 0.06, 0, -0.085, -0.16, metal);
  for (let i = 0; i < 3; i++) bx(hd, 0.11, 0.012, 0.02, 0, -0.108 + i * 0.024, -0.186, darkM);
  rod(hd, 0, 0.15, 0.03, 0.035, 0.30, 0.10, 0.016, green, 0.006);
  rod(hd, 0, 0.15, -0.02, 0.05, 0.29, -0.06, 0.016, green, 0.006);
  bx(hd, 0.035, 0.085, 0.14, 0, 0.185, 0.01, green);
  /* 手臂：肩 → 肘 → 握把 */
  for (const s of [1, -1]){
    rod(g, s * 0.26, 1.53, 0.36, s * 0.31, 1.29, -0.08, 0.062, suit);
    ball(g, 0.068, green, s * 0.31, 1.29, -0.09, 1, 1, 1, 8, 6);
    rod(g, s * 0.31, 1.29, -0.09, s * 0.29, 1.07, -0.45, 0.055, suit);
    bx(g, 0.075, 0.095, 0.06, s * 0.29, 1.06, -0.47, green);
    ball(g, 0.065, vmat(0x22262b), s * 0.29, 1.03, -0.50, 1, 0.9, 1.1, 8, 6);
  }
  /* 腿：跨坐，膝甲 + 长靴 */
  for (const s of [1, -1]){
    ball(g, 0.098, suit, s * 0.15, 1.04, 0.30, 1, 1, 1, 8, 6);
    rod(g, s * 0.16, 1.03, 0.30, s * 0.23, 0.74, -0.10, 0.082, suit);
    ball(g, 0.08, green, s * 0.23, 0.73, -0.11, 1, 1, 1, 8, 6);
    rod(g, s * 0.23, 0.72, -0.11, s * 0.23, 0.48, 0.12, 0.068, suit);
    bx(g, 0.12, 0.14, 0.30, s * 0.23, 0.44, 0.07, tire);
    bx(g, 0.125, 0.045, 0.31, s * 0.23, 0.505, 0.07, green);
  }
  /* 红色围巾：从颈部向后飘（updateEggs 逐帧摆 x/y） */
  const scarf = [];
  for (let i = 0; i < 8; i++){
    const c = bx(g, 0.18 - i * 0.012, 0.035, 0.21, 0, 1.62 - i * 0.015, 0.42 + i * 0.20, red);
    scarf.push(c);
  }
  g.userData.scarf = scarf;
  return g;
}

export function makeSaucer(){
  const g = new THREE.Group();
  const hullM = vmat(0x8d949c), hullD = vmat(0x5a616a);
  const glass = new THREE.MeshLambertMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.75, flatShading: true });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.95, 0.38, 14), hullM);
  g.add(disc);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.05, 0.14, 14), hullD);
  rim.position.y = -0.2; g.add(rim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  dome.position.y = 0.17; g.add(dome);
  const lights = [];
  const lg = new THREE.SphereGeometry(0.13, 8, 6);
  for (let i = 0; i < 10; i++){
    const a = (i / 10) * Math.PI * 2;
    const lm = new THREE.MeshBasicMaterial({ color: 0x9dffe0 });
    const o = new THREE.Mesh(lg, lm);
    o.position.set(Math.cos(a) * 1.86, -0.05, Math.sin(a) * 1.86);
    g.add(o); lights.push(lm);
  }
  const beamM = new THREE.MeshBasicMaterial({ color: 0x9fffe8, transparent: true, opacity: 0.14,
    side: THREE.DoubleSide, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.75, 7.5, 14, 1, true), beamM);
  beam.position.y = -3.9; beam.rotation.x = Math.PI;
  g.add(beam);
  g.userData.lights = lights;
  g.userData.beam = beamM;
  return g;
}

export function makeWitch(){
  const g = new THREE.Group();
  const robe = vmat(0x2c2350), robe2 = vmat(0x43327a), robeL = vmat(0x5a4699), hatM = vmat(0x1d1838);
  const skin = vmat(0xecc8a8), wood = vmat(0x9a7448), straw = vmat(0xd8b56a), strawD = vmat(0xb8934e);
  const hairM = vmat(0xd9772e), goldM = vmat(0xe7c15a), black = vmat(0x16151c), bootM = vmat(0x2a2320);
  /* 扫帚：长柄 + 绑带 + 散开的帚枝 */
  rod(g, 0, 0.34, -1.25, 0, 0.34, 1.30, 0.038, wood);
  rod(g, 0, 0.34, 1.24, 0, 0.34, 1.40, 0.072, vmat(0x5a3a24));
  for (let i = 0; i < 9; i++){
    const a = (i / 9) * Math.PI * 2 + 0.35;
    const r0 = 0.025, r1 = 0.17 + (i % 3) * 0.045;
    rod(g, Math.cos(a) * r0, 0.34 + Math.sin(a) * r0, 1.38,
        Math.cos(a) * r1, 0.34 + Math.sin(a) * r1 * 0.9, 2.02 + (i % 2) * 0.12,
        0.048, i % 2 ? straw : strawD, 0.015);
  }
  for (let i = 0; i < 4; i++){
    const a = i * 1.57 + 0.6;
    rod(g, Math.cos(a) * 0.10, 0.34 + Math.sin(a) * 0.09, 1.95,
        Math.cos(a) * 0.24, 0.34 + Math.sin(a) * 0.20, 2.22, 0.035, strawD, 0.008);
  }
  /* 帚头下挂着的小灯笼 */
  rod(g, 0.03, 0.30, -0.78, 0.03, -0.04, -0.78, 0.012, wood);
  ball(g, 0.085, vmat(0x3a2a1c), 0.03, -0.08, -0.78, 1.15, 0.45, 1.15, 8, 5);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  lantern.position.set(0.03, -0.20, -0.78); g.add(lantern);
  ball(g, 0.06, vmat(0x3a2a1c), 0.03, -0.31, -0.78, 1.1, 0.4, 1.1, 8, 5);
  /* 女巫：长袍（喇叭裙 + 上身 + 披肩领 + 腰带） */
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.40, 0.74, 10), robe);
  skirt.position.set(0, 0.78, -0.10); g.add(skirt);
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.415, 0.06, 10), robe2);
  hem.position.set(0, 0.44, -0.10); g.add(hem);
  ball(g, 0.17, robe2, 0, 1.06, -0.10, 1.05, 1.12, 0.86);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.19, 0.11, 10), robeL);
  collar.position.set(0, 1.17, -0.10); collar.scale.set(1, 1, 0.9); g.add(collar);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 10), goldM);
  belt.position.set(0, 0.95, -0.10); belt.scale.set(1.05, 1, 0.86); g.add(belt);
  bx(g, 0.075, 0.075, 0.03, 0, 0.95, -0.255, goldM);
  /* 灯笼裤脚 + 尖头靴 */
  for (const s of [1, -1]){
    bx(g, 0.115, 0.16, 0.13, s * 0.11, 0.30, -0.10, black);
    ball(g, 0.062, bootM, s * 0.11, 0.25, -0.21, 0.9, 0.72, 1.7, 8, 6);
    rod(g, s * 0.11, 0.26, -0.27, s * 0.11, 0.33, -0.36, 0.030, bootM, 0.008);
  }
  /* 头 + 脸 + 鼻子 + 眼睛 + 腮红 + 头发 + 辫子 */
  rod(g, 0, 1.15, -0.10, 0, 1.24, -0.09, 0.065, skin);
  ball(g, 0.165, skin, 0, 1.34, -0.09, 0.95, 1.05, 0.98, 12, 10);
  ball(g, 0.05, skin, 0, 1.31, -0.245, 0.78, 0.85, 1.35, 8, 6);
  for (const s of [1, -1]){
    ball(g, 0.019, black, s * 0.058, 1.35, -0.232, 1, 1.1, 0.7, 6, 5);
    ball(g, 0.026, vmat(0xe89a8f), s * 0.097, 1.295, -0.196, 1, 0.75, 0.5, 6, 5);
    ball(g, 0.030, skin, s * 0.156, 1.335, -0.085, 0.5, 0.9, 0.75, 6, 5);
  }
  bx(g, 0.055, 0.016, 0.02, 0, 1.265, -0.228, vmat(0xb85555));
  ball(g, 0.172, hairM, 0, 1.355, -0.02, 1.02, 1.0, 0.98, 12, 8);
  for (const s of [1, -1]){
    rod(g, s * 0.125, 1.26, -0.03, s * 0.165, 0.96, 0.02, 0.045, hairM);
    ball(g, 0.05, hairM, s * 0.168, 0.93, 0.03, 1, 1.15, 1, 7, 6);
    ball(g, 0.032, goldM, s * 0.168, 0.99, 0.03, 1, 0.6, 1, 6, 5);
  }
  /* 尖顶帽：宽帽檐 + 弯折帽筒 + 帽带 + 飘起的帽尖 */
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.43, 0.04, 14), hatM);
  brim.position.set(0, 1.475, -0.085); brim.rotation.x = -0.14; brim.rotation.z = 0.05; g.add(brim);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.245, 0.78, 12), hatM);
  crown.position.set(0, 1.86, -0.10); crown.rotation.x = 0.24; g.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.255, 0.09, 12), robeL);
  band.position.set(0, 1.555, -0.09); band.rotation.x = 0.24; g.add(band);
  bx(g, 0.085, 0.085, 0.03, 0, 1.555, -0.305, goldM);
  const tip = [];
  for (let i = 0; i < 3; i++){
    tip.push(bx(g, 0.10 - i * 0.022, 0.038, 0.17, 0, 2.16 - i * 0.035, 0.08 + i * 0.16, hatM));
  }
  /* 手臂：袖子 + 手握扫帚 */
  for (const s of [1, -1]){
    rod(g, s * 0.20, 1.12, -0.12, s * 0.14, 0.66, 0.02, 0.078, robe, 0.062);
    ball(g, 0.072, robeL, s * 0.14, 0.66, 0.02, 1, 0.7, 1, 8, 6);
    ball(g, 0.055, skin, s * 0.13, 0.58, 0.07, 1, 1, 1.1, 8, 6);
  }
  /* 斗篷：4 段飘片（updateEggs 逐帧摆动 x/y） */
  const cape = [];
  for (let i = 0; i < 7; i++){
    const c = bx(g, 0.44 + i * 0.022, 0.026, 0.20, 0, 0.90 - i * 0.06, 0.12 + i * 0.115, robe2);
    c.rotation.x = 0.48;               // 与逐段下降的位置匹配，拼成一条连续向后飘的披风
    cape.push(c);
  }
  g.userData.cape = cape;
  g.userData.tip = tip;
  g.scale.setScalar(1.5);
  return g;
}

export function makeRunner(){
  const g = new THREE.Group();
  const shirt = vmat(0xf4f6f8), shirtS = vmat(0x2f6fb0), shorts = vmat(0x23262d), shortsL = vmat(0x3a3f49);
  const skin = vmat(0xdba983), skinD = vmat(0xc08e6a), shoe = vmat(0xd8433a), sole = vmat(0xf2f2ee);
  const hairM = vmat(0x2a2018), band = vmat(0xffd84a), black = vmat(0x1b1d21);
  /* 躯干：背心 + 侧条 + 号码布 + 短裤 */
  const tb = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.26, 4, 10), shirt);
  tb.position.set(0, 1.42, 0); tb.scale.set(1.02, 1, 0.72); g.add(tb);
  for (const s of [1, -1]) bx(g, 0.045, 0.34, 0.26, s * 0.185, 1.42, 0, shirtS);
  bx(g, 0.23, 0.27, 0.03, 0, 1.43, -0.145, band);                // 号码布（正面 -z）
  bx(g, 0.14, 0.045, 0.02, 0, 1.475, -0.163, black);
  bx(g, 0.09, 0.045, 0.02, 0, 1.415, -0.163, black);
  bx(g, 0.06, 0.045, 0.02, 0, 1.355, -0.163, black);
  for (const s of [1, -1]) ball(g, 0.088, shirt, s * 0.225, 1.62, 0, 1, 0.92, 0.95, 8, 6);
  ball(g, 0.19, shorts, 0, 1.15, 0, 1.0, 0.62, 0.78, 10, 8);
  bx(g, 0.36, 0.05, 0.25, 0, 1.255, 0, shortsL);                 // 裤腰
  /* 颈 + 头 + 头发 + 发带 + 五官 */
  rod(g, 0, 1.62, 0, 0, 1.72, 0, 0.058, skin);
  ball(g, 0.155, skin, 0, 1.80, -0.01, 0.95, 1.08, 0.98, 12, 10);
  ball(g, 0.158, hairM, 0, 1.835, 0.022, 1.0, 0.94, 1.0, 12, 8);
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.045, 14), band);
  hb.position.set(0, 1.845, -0.005); g.add(hb);
  for (const s of [1, -1]){
    ball(g, 0.023, sole, s * 0.055, 1.815, -0.148, 1, 0.95, 0.6, 6, 5);
    ball(g, 0.013, black, s * 0.050, 1.815, -0.163, 1, 1.1, 0.6, 6, 5);
    bx(g, 0.062, 0.014, 0.02, s * 0.058, 1.852, -0.152, hairM);
    ball(g, 0.030, skin, s * 0.150, 1.80, -0.01, 0.5, 0.9, 0.72, 6, 5);
  }
  bx(g, 0.032, 0.05, 0.04, 0, 1.79, -0.168, skin);
  bx(g, 0.07, 0.018, 0.02, 0, 1.745, -0.152, vmat(0xa04a42));
  /* 腿：保留原骨架（hip → shin 两层 Groups，updateEggs 摆动 rotation.x） */
  const legs = [];
  for (const sx of [-0.11, 0.11]){
    const hip = new THREE.Group(); hip.position.set(sx, 1.10, 0); g.add(hip);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.118, 0.22, 9), shorts);
    cuff.position.y = -0.09; hip.add(cuff);
    const cuffB = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.120, 0.035, 9), shortsL);
    cuffB.position.y = -0.195; hip.add(cuffB);
    rod(hip, 0, -0.16, 0, 0, -0.42, 0, 0.082, skin, 0.070);
    ball(hip, 0.078, skin, 0, -0.45, 0, 1, 1, 1, 8, 6);
    const shin = new THREE.Group(); shin.position.y = -0.46; hip.add(shin);
    rod(shin, 0, -0.02, 0, 0, -0.30, 0, 0.066, skin, 0.052);
    ball(shin, 0.070, skinD, 0, -0.085, 0.028, 1, 1.25, 0.9, 8, 6);         // 小腿肚
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.057, 0.12, 9), sole);
    sock.position.set(0, -0.37, 0); shin.add(sock);
    ball(shin, 0.085, shoe, 0, -0.44, -0.075, 0.82, 0.72, 1.85, 9, 7);       // 跑鞋
    bx(shin, 0.125, 0.035, 0.31, 0, -0.497, -0.065, sole);                  // 鞋底
    bx(shin, 0.085, 0.022, 0.15, 0, -0.405, -0.095, sole);                  // 鞋舌
    bx(shin, 0.05, 0.05, 0.06, 0, -0.405, 0.015, shoe);                     // 鞋跟提环
    legs.push({ hip, shin });
  }
  /* 臂：肩膀 Group（绕肩摆动）→ 上臂 → 肘 → 前臂 → 手 + 手环 */
  const arms = [];
  for (const sx of [-0.24, 0.24]){
    const sh = new THREE.Group(); sh.position.set(sx, 1.62, 0); g.add(sh);
    rod(sh, 0, -0.02, 0, 0, -0.26, 0, 0.058, skin, 0.052);
    ball(sh, 0.062, skin, 0, -0.28, 0, 1, 1, 1, 8, 6);
    rod(sh, 0, -0.28, 0, 0, -0.52, -0.03, 0.052, skin, 0.044);
    const wr = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.035, 9), band);
    wr.position.set(0, -0.465, -0.02); sh.add(wr);
    ball(sh, 0.063, skin, 0, -0.585, -0.045, 0.9, 1.0, 1.15, 8, 6);
    arms.push(sh);
  }
  g.userData.legs = legs;
  g.userData.arms = arms;
  g.scale.setScalar(1.45);
  return g;
}

export const EGG_KINDS = ['super', 'rider', 'saucer', 'witch', 'runner'];
export function startEgg(force){
  const kind = force || EGG_KINDS[(Math.random() * EGG_KINDS.length) | 0];
  const m = kind === 'super' ? makeSuperman()
          : kind === 'rider' ? makeRider()
          : kind === 'saucer' ? makeSaucer()
          : kind === 'witch' ? makeWitch()
          : makeRunner();
  eggGroup.add(m);
  try {
    const snd = kind === 'saucer' ? 'ufo' : kind === 'super' ? 'superman' : kind === 'rider' ? 'rider' : kind === 'witch' ? 'witch' : 'runner';
    window.dispatchEvent(new CustomEvent('rr-sfx', { detail: snd }));
  } catch (e) {}
  if (kind === 'super'){
    egg = { kind, mesh: m, t: 0, dur: 4.6, s: state.dist - 72, x0: 24, x1: -30, y0: 8, y1: 3.5 };
    showToast('一个人从头顶飞过去了', '???');
  } else if (kind === 'rider'){
    egg = { kind, mesh: m, t: 0, dur: 8.0, s: state.dist - 72, lat: 4.3, spd: 0 };
    showToast('有人从右边飙过去了', '???');
  } else if (kind === 'saucer'){
    egg = { kind, mesh: m, t: 0, dur: 9.5, s: state.dist - 90, lat: -1.2, y: 11, spd: 88 };
    showToast('天上有个东西跟着你', '???');
  } else if (kind === 'witch'){
    egg = { kind, mesh: m, t: 0, dur: 9.0, s: state.dist - 58, lat: 2.6, y: 2.9, spd: 84 };
    showToast('扫帚从旁边擦过去了', '???');
  } else {
    egg = { kind, mesh: m, t: 0, dur: 8.5, s: state.dist - 64, lat: 6.7, spd: 80 };
    showToast('有人在路边跟你较劲', '???');
  }
}

export function updateEggs(dt){
  if (!state.started) return;
  if (!egg){
    state.eggT -= dt;
    if (state.eggT <= 0){
      state.eggT = 105 + Math.random() * 115;
      startEgg();
    }
    return;
  }
  egg.t += dt;
  const k = egg.t / egg.dur;
  if (k >= 1){
    eggGroup.remove(egg.mesh);
    egg = null;
    return;
  }
  const ps = state.dist, py = roadY(ps), px = roadX(ps);
  if (egg.kind === 'super'){
    egg.s += 96 * dt;
    const x = lerp(egg.x0, egg.x1, k);
    const y = lerp(egg.y0, egg.y1, k) + Math.sin(k * 8) * 1.3;
    egg.mesh.position.set(roadX(egg.s) + x, roadY(egg.s) + y, -egg.s);
    egg.mesh.rotation.z = Math.sin(k * 5) * 0.22;
    const trl = egg.mesh.userData.trail;
    if (trl) for (let i = 0; i < trl.length; i++) trl[i].position.x = Math.sin(performance.now() * 0.004 + i * 0.8) * 0.12;
    const cp = egg.mesh.userData.cape;
    for (let i = 0; i < cp.length; i++) cp[i].position.y = 0.28 - i * 0.03 + Math.sin(performance.now() * 0.008 + i * 0.7) * 0.05;
  } else if (egg.kind === 'saucer'){
    egg.s += egg.spd * dt;
    const wob = Math.sin(egg.t * 1.6) * 1.4;
    const cx3 = roadX(egg.s), dx3 = roadDX(egg.s);
    const inv3 = 1 / Math.sqrt(1 + dx3 * dx3);
    egg.mesh.position.set(cx3 + inv3 * (egg.lat + wob), roadY(egg.s) + egg.y + Math.sin(egg.t * 2.2) * 0.9,
      -egg.s + dx3 * inv3 * egg.lat);
    egg.mesh.rotation.y += dt * 1.1;
    egg.mesh.rotation.z = Math.sin(egg.t * 1.9) * 0.13;
    const lm = egg.mesh.userData.lights;
    if (lm) for (let i = 0; i < lm.length; i++){
      const on = Math.sin(egg.t * 7 - i * 0.9) > 0.1;
      lm[i].color.setHex(on ? 0x9dffe0 : 0x2c5450);
    }
    if (egg.mesh.userData.beam) egg.mesh.userData.beam.opacity = 0.1 + Math.sin(egg.t * 3) * 0.045;
  } else if (egg.kind === 'witch'){
    egg.s += egg.spd * dt;
    const cx4 = roadX(egg.s), dx4 = roadDX(egg.s);
    const inv4 = 1 / Math.sqrt(1 + dx4 * dx4);
    const lat4 = egg.lat + Math.sin(egg.t * 1.1) * 0.9;
    egg.mesh.position.set(cx4 + inv4 * lat4, roadY(egg.s) + egg.y + Math.sin(egg.t * 2.6) * 0.32,
      -egg.s + dx4 * inv4 * lat4);
    egg.mesh.rotation.y = Math.atan2(-dx4, 1);
    egg.mesh.rotation.z = Math.sin(egg.t * 2.0) * 0.1;
    egg.mesh.rotation.x = -0.06 + Math.sin(egg.t * 1.7) * 0.05;
    const cp2 = egg.mesh.userData.cape;
    for (let i = 0; i < cp2.length; i++){
      cp2[i].position.y = 0.9 - i * 0.06 + Math.sin(performance.now() * 0.006 + i) * 0.035;
      cp2[i].position.x = Math.sin(performance.now() * 0.005 + i * 1.1) * 0.05;
    }
    const tp = egg.mesh.userData.tip;
    for (let i = 0; i < tp.length; i++) tp[i].position.x = Math.sin(performance.now() * 0.007 + i * 1.4) * 0.05;
  } else if (egg.kind === 'runner'){
    egg.s += egg.spd * dt;
    const cx5 = roadX(egg.s), dx5 = roadDX(egg.s);
    const inv5 = 1 / Math.sqrt(1 + dx5 * dx5);
    egg.mesh.position.set(cx5 + inv5 * egg.lat, roadY(egg.s) + 0.06 + Math.abs(Math.sin(egg.t * 6)) * 0.09,
      -egg.s + dx5 * inv5 * egg.lat);
    egg.mesh.rotation.y = Math.atan2(-dx5, 1);
    egg.mesh.rotation.x = 0.12;
    const ph = egg.t * 9.5;
    const L = egg.mesh.userData.legs, A = egg.mesh.userData.arms;
    if (L){
      L[0].hip.rotation.x = Math.sin(ph) * 0.95;
      L[1].hip.rotation.x = Math.sin(ph + Math.PI) * 0.95;
      L[0].shin.rotation.x = -Math.max(0, Math.sin(ph - 0.9)) * 1.15;
      L[1].shin.rotation.x = -Math.max(0, Math.sin(ph + Math.PI - 0.9)) * 1.15;
    }
    if (A){
      A[0].rotation.x = Math.sin(ph + Math.PI) * 0.85;
      A[1].rotation.x = Math.sin(ph) * 0.85;
    }
  } else {
    egg.s += (Math.max(state.speed, 26) * 0.55 + 58) * dt;
    const cx2 = roadX(egg.s), dx2 = roadDX(egg.s);
    const inv2 = 1 / Math.sqrt(1 + dx2 * dx2);
    egg.mesh.position.set(cx2 + inv2 * egg.lat, roadY(egg.s) + 0.02, -egg.s + dx2 * inv2 * egg.lat);
    egg.mesh.rotation.y = Math.atan2(-dx2, 1) + Math.PI * 0.02;
    egg.mesh.rotation.z = Math.sin(egg.t * 6) * 0.03;
    const sf = egg.mesh.userData.scarf;
    const now = performance.now() * 0.001;
    for (let i = 0; i < sf.length; i++){
      sf[i].position.x = Math.sin(now * 9 + i * 0.9) * 0.09 * (i / sf.length + 0.35);
      sf[i].position.y = 1.62 - i * 0.015 + Math.sin(now * 11 + i * 0.6) * 0.05;
    }
    const wm = egg.mesh.userData;
  }
}

export const keys = { gas: false, brake: false, left: false, right: false, boost: false };

