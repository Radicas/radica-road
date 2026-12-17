// @ts-nocheck
import * as THREE from 'three';
import { roadDX, roadX, roadY } from '../world/path';
import { transparent } from '../world/sky';
import { transparent } from '../fx/wonders';
import { BOXG, LAMP_WH, bx, flatShading, vmat, wheelAt } from './traffic';
import { showToast } from '../ui/hud';
import { scene } from '../core/refs';
import { state } from '../core/state';
import { lerp } from '../core/util';
import { traffic } from './traffic';
import { sky } from '../world/sky';

/* ---------- 彩蛋：超人 / 假面骑士 ---------- */
export const eggGroup = new THREE.Group();
scene.add(eggGroup);
export let egg = null;

export function makeSuperman(){
  const g = new THREE.Group();
  const blue = vmat(0x1f3d8c), red = vmat(0xcc2b28), skin = vmat(0xe8bb96), hair = vmat(0x14161a);
  bx(g, 0.46, 0.62, 0.3, 0, 0, 0, blue);            /* 躯干 */
  bx(g, 0.3, 0.3, 0.3, 0, 0.46, 0, skin);           /* 头 */
  bx(g, 0.32, 0.1, 0.32, 0, 0.58, -0.02, hair);     /* 头发 */
  bx(g, 0.5, 0.14, 0.14, 0, 0.16, 0.02, red);       /* 腰带 */
  const armL = bx(g, 0.13, 0.13, 0.62, 0.24, 0.24, -0.3, blue);
  const armR = bx(g, 0.13, 0.13, 0.62, -0.24, 0.24, -0.3, blue);
  bx(g, 0.15, 0.15, 0.1, 0.24, 0.24, -0.62, skin);
  bx(g, 0.15, 0.15, 0.1, -0.24, 0.24, -0.62, skin);
  bx(g, 0.15, 0.15, 0.66, 0.12, -0.06, 0.42, blue);
  bx(g, 0.15, 0.15, 0.66, -0.12, -0.06, 0.42, blue);
  bx(g, 0.16, 0.16, 0.14, 0.12, -0.06, 0.78, red);
  bx(g, 0.16, 0.16, 0.14, -0.12, -0.06, 0.78, red);
  const cape = [];
  for (let i = 0; i < 5; i++){
    const c = bx(g, 0.62 + i * 0.06, 0.04, 0.32, 0, 0.28 - i * 0.03, 0.22 + i * 0.3, red);
    cape.push(c);
  }
  g.userData.cape = cape;
  g.userData.arms = [armL, armR];
  g.rotation.x = -1.15;
  g.scale.setScalar(2.6);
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
  const suit = vmat(0x1d2320), green = vmat(0x2f7a48), red = vmat(0xc22a26), metal = vmat(0x8f9aa2);
  /* 摩托 */
  bx(g, 0.36, 0.34, 1.7, 0, 0.62, 0, vmat(0x23262b));
  bx(g, 0.44, 0.2, 0.8, 0, 0.9, -0.55, vmat(0x15181c));
  wheelAt(g, 0.36, 0.14, 0, 0.8); wheelAt(g, 0.36, 0.14, 0, -0.8);
  bx(g, 0.2, 0.18, 0.1, 0, 0.84, 0.86, LAMP_WH);
  /* 骑手 */
  bx(g, 0.5, 0.6, 0.44, 0, 1.24, 0.12, suit);
  bx(g, 0.52, 0.16, 0.46, 0, 1.0, 0.12, green);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 9, 7), suit);
  head.position.set(0, 1.72, 0.16); g.add(head);
  bx(g, 0.34, 0.1, 0.1, 0, 1.74, 0.32, green);
  for (const sx of [-0.17, 0.17]){
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), new THREE.MeshBasicMaterial({ color: 0x9dffcf }));
    e.position.set(sx, 1.74, 0.32); g.add(e);
  }
  bx(g, 0.14, 0.14, 0.7, 0.28, 1.46, 0.5, suit);
  bx(g, 0.14, 0.14, 0.7, -0.28, 1.46, 0.5, suit);
  bx(g, 0.16, 0.5, 0.16, 0.2, 0.95, 0.05, suit);
  bx(g, 0.16, 0.5, 0.16, -0.2, 0.95, 0.05, suit);
  /* 红色围巾：一串薄片，逐帧摆动 */
  const scarf = [];
  for (let i = 0; i < 7; i++){
    const c = bx(g, 0.17 - i * 0.012, 0.03, 0.2, 0, 1.62 - i * 0.015, 0.34 - i * 0.22, red);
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
  const robe = vmat(0x2c2350), robe2 = vmat(0x3c2f6b), hatM = vmat(0x1d1838), skin = vmat(0xe6c3a4);
  /* 扫帚 */
  bx(g, 0.07, 0.07, 2.6, 0, 0.34, 0.15, vmat(0x9a7448));
  for (let i = 0; i < 4; i++){
    bx(g, 0.16, 0.06, 0.9, (i - 1.5) * 0.07, 0.34 + (i % 2) * 0.05, 1.75, vmat(0xc9a45e));
  }
  bx(g, 0.3, 0.1, 0.14, 0, 0.34, -1.05, vmat(0x6b4c33));
  /* 人 */
  bx(g, 0.42, 0.6, 0.34, 0, 0.78, -0.1, robe);
  bx(g, 0.46, 0.22, 0.4, 0, 0.5, -0.16, robe2);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), skin);
  hd.position.set(0, 1.2, -0.08); g.add(hd);
  /* 尖帽 */
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.92, 9), hatM);
  hat.position.set(0, 1.62, -0.1); hat.rotation.x = -0.22;
  g.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 10), hatM);
  brim.position.set(0, 1.24, -0.08); g.add(brim);
  /* 手 */
  bx(g, 0.1, 0.1, 0.3, 0.2, 0.9, 0.1, skin);
  bx(g, 0.1, 0.1, 0.3, -0.2, 0.9, 0.1, skin);
  /* 斗篷 */
  const cape = [];
  for (let i = 0; i < 4; i++){
    cape.push(bx(g, 0.4 + i * 0.05, 0.03, 0.24, 0, 0.9 - i * 0.06, 0.12 + i * 0.22, robe2));
  }
  /* 帽尖飘带 */
  const tip = [];
  for (let i = 0; i < 3; i++){
    tip.push(bx(g, 0.1 - i * 0.02, 0.04, 0.16, 0, 2.0 + i * 0.03, 0.05 + i * 0.16, hatM));
  }
  g.userData.cape = cape;
  g.userData.tip = tip;
  g.scale.setScalar(1.5);
  return g;
}

export function makeRunner(){
  const g = new THREE.Group();
  const shirt = vmat(0xf2f4f6), shorts = vmat(0x22262b), skin = vmat(0xd9a882), shoe = vmat(0xd8433a);
  bx(g, 0.36, 0.5, 0.24, 0, 1.42, 0, shirt);
  bx(g, 0.3, 0.14, 0.2, 0, 1.13, 0, shorts);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), skin);
  hd.position.set(0, 1.79, 0.02); g.add(hd);
  bx(g, 0.34, 0.1, 0.34, 0, 1.86, 0.01, vmat(0x2a2118));
  bx(g, 0.24, 0.28, 0.02, 0, 1.42, 0.13, vmat(0xffd84a));
  const legs = [];
  for (const sx of [-0.11, 0.11]){
    const hip = new THREE.Group();
    hip.position.set(sx, 1.1, 0);
    const thigh = new THREE.Mesh(BOXG, skin);
    thigh.scale.set(0.15, 0.46, 0.15); thigh.position.y = -0.23;
    hip.add(thigh);
    const shin = new THREE.Group();
    shin.position.y = -0.46;
    const sn = new THREE.Mesh(BOXG, skin);
    sn.scale.set(0.13, 0.44, 0.13); sn.position.y = -0.22;
    shin.add(sn);
    const ft = new THREE.Mesh(BOXG, shoe);
    ft.scale.set(0.14, 0.1, 0.26); ft.position.set(0, -0.46, 0.07);
    shin.add(ft);
    hip.add(shin);
    g.add(hip);
    legs.push({ hip, shin });
  }
  const arms = [];
  for (const sx of [-0.24, 0.24]){
    const sh = new THREE.Group();
    sh.position.set(sx, 1.62, 0);
    const up = new THREE.Mesh(BOXG, shirt);
    up.scale.set(0.13, 0.4, 0.13); up.position.y = -0.2;
    sh.add(up);
    const low = new THREE.Mesh(BOXG, skin);
    low.scale.set(0.11, 0.34, 0.11); low.position.y = -0.55;
    sh.add(low);
    g.add(sh);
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

