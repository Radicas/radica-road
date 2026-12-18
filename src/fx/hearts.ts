// @ts-nocheck
/* =========================================================
   生命值（爱心）系统 —— 塞尔达式左上角 ♥ + 轻量紧张感
   - 初始 3 颗心，上限 10 颗；实打实撞到车 −1 颗，1.6s 无敌防连扣
   - 回心三途径：① 安全驾驶每 1400m +1；② 每张新明信片 +1；
                 ③ 路上的小红心拾取物 +1（血少时刷得更勤）
   - 擦肩而过（贴近车身超车）攒连击，每 5 连击 +1 颗心并补冲刺能量
   - 心归零 → 抛锚休整 2.6 秒（里程保留），随后 3 颗心重新出发
   ========================================================= */
import { state } from '../core/state';
import { scene } from '../core/refs';
import { roadDX, roadX, roadY } from '../world/path';
import { showToast } from '../ui/hud';
import { sfx } from '../audio/sfx';
import * as THREE from 'three';

export const MAX_HEARTS = 10;
export const START_HEARTS = 3;
export const SAFE_NEED = 1400;       // 安全驾驶多少米回一颗心
export const COMBO_NEED = 5;         // 多少次擦肩回一颗心

const HEART_PATH = 'M12 21.2C12 21.2 3.8 16.2 1.6 11.1 0 7.4 2.3 3.6 6.3 3.6c2.3 0 4.2 1.3 5.7 3.2 1.5-1.9 3.4-3.2 5.7-3.2 4 0 6.3 3.8 4.7 7.5C20.2 16.2 12 21.2 12 21.2z';
const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + HEART_PATH + '"/></svg>';

const $ = (id) => document.getElementById(id);
const heartsEl = $('hearts');
const safeFill = $('safeFill');
const pingEl = $('ping'), pingT = $('pingT'), pingS = $('pingS');
const comboEl = $('combo'), comboN = $('comboN');
const lowEl = $('lowhp');

/* ---------- 初始化状态与 DOM ---------- */
state.hearts = START_HEARTS;
state.safeDist = 0;
state.stalled = 0;
state.nextPickup = 210;
state._nmCd = 0;

const slots = [];
if (heartsEl){
  for (let i = 0; i < MAX_HEARTS; i++){
    const sp = document.createElement('span');
    sp.className = 'hrt';
    sp.innerHTML = HEART_SVG;
    heartsEl.appendChild(sp);
    slots.push(sp);
  }
}
function refreshHearts(){
  for (let i = 0; i < slots.length; i++) slots[i].classList.toggle('on', i < state.hearts);
  if (lowEl) document.documentElement.classList.toggle('lowhp', state.started && state.hearts <= 1 && !(state.stalled > 0));
}

let pingTimer = 0;
function ping(t, s = '', kind = 'good'){
  if (!pingEl) return;
  pingT.textContent = t;
  pingS.textContent = s;
  pingEl.classList.remove('bad', 'good');
  pingEl.classList.add(kind);
  pingEl.classList.add('show');
  clearTimeout(pingTimer);
  pingTimer = setTimeout(() => pingEl.classList.remove('show'), 1500);
}

let safeShown = -1;
function refreshSafe(){
  const p = Math.max(0, Math.min(1, (state.safeDist || 0) / SAFE_NEED));
  const q = Math.round(p * 200);
  if (q !== safeShown && safeFill){
    safeShown = q;
    safeFill.style.width = (p * 100).toFixed(1) + '%';
  }
}

let comboShown = -1;
function refreshCombo(){
  if (comboShown === state.combo) return;
  comboShown = state.combo;
  if (!comboEl) return;
  const on = state.combo >= 1;
  comboEl.classList.toggle('on', on);
  comboN.textContent = '×' + state.combo;
  if (on){
    comboEl.classList.remove('pop');
    void comboEl.offsetWidth;
    comboEl.classList.add('pop');
  }
}

/* ---------- 加心 / 掉心 ---------- */
export function gainHeart(n = 1, why = '', silent = false){
  if (!state.started || state.stalled > 0) return;
  if (state.hearts >= MAX_HEARTS){
    state.boost = Math.min(1, (state.boost || 0) + 0.55);
    if (!silent){ ping('生命已满 · 冲刺充能', why, 'good'); sfx('heart'); }
    return;
  }
  const before = state.hearts;
  state.hearts = Math.min(MAX_HEARTS, state.hearts + n);
  for (let i = before; i < state.hearts && i < slots.length; i++){
    const sp = slots[i];
    sp.classList.remove('pop');
    void sp.offsetWidth;
    sp.classList.add('pop');
  }
  refreshHearts();
  if (!silent){
    ping(state.hearts >= MAX_HEARTS ? '♥ 生命回满！' : `+${state.hearts - before} ♥`, why, 'good');
    sfx('heart');
  }
}

export function hitHeart(){
  if (!state.started || state.hitCd > 0 || state.stalled > 0 || state.hearts <= 0) return;
  applyHit();
}

function applyHit(){
  const before = state.hearts;
  state.hearts = Math.max(0, state.hearts - 1);
  state.hitCd = 1.6;
  state.combo = 0;
  state.safeDist = 0;
  state.flashHex = 0xff3b3b;
  state.flashA = Math.max(state.flashA || 0, 0.36);
  state.shake = Math.min(0.6, (state.shake || 0) + 0.42);
  // 被打掉的是第 before-1 颗心：抖一下再熄灭
  if (slots[before - 1]){
    const sp = slots[before - 1];
    sp.classList.remove('break');
    void sp.offsetWidth;
    sp.classList.add('break');
  }
  if (heartsEl){
    heartsEl.classList.remove('wobble');
    void heartsEl.offsetWidth;
    heartsEl.classList.add('wobble');
  }
  sfx('hurt');
  refreshHearts();
  refreshCombo();
  refreshSafe();
  if (state.hearts <= 0){
    state.stalled = 2.6;
    state.latVel = 0;
    document.documentElement.classList.remove('lowhp');
    sfx('stall');
    showToast('车子抛锚了…', '歇两秒钟，马上重新出发');
  } else {
    ping('撞车啦 −1 ♥', `还剩 ${state.hearts} 颗心`, 'bad');
  }
}

/* ---------- 3D 路上的小红心拾取物 ---------- */
function makeHeartMesh(){
  const g = new THREE.Group();
  // 饱满的爱心轮廓，挤成有厚度的立体心
  const sh = new THREE.Shape();
  const k = 0.62;
  sh.moveTo(0, -0.55 * k);
  sh.bezierCurveTo(-0.95 * k, 0.02 * k, -0.68 * k, 0.92 * k, 0, 0.38 * k);
  sh.bezierCurveTo(0.68 * k, 0.92 * k, 0.95 * k, 0.02 * k, 0, -0.55 * k);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.13);
  const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff4f6d }));
  g.add(core);
  // 高光小爱心，往镜头方向凸一点
  const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffb3c2 }));
  glow.scale.setScalar(0.44); glow.position.set(-0.12, 0.10, 0.22);
  g.add(glow);
  // 外圈光环 + 地面光斑，远处也一眼看得见
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.035, 5, 28), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9 }));
  g.add(ring);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), new THREE.MeshBasicMaterial({ color: 0xff7d92, transparent: true, opacity: 0.16, depthWrite: false }));
  halo.position.z = -0.2;
  g.add(halo);
  g.scale.setScalar(1.15);
  g.visible = false;
  scene.add(g);
  return { g, ring, core };
}

export const pickups = [];
for (let i = 0; i < 3; i++){
  const { g, ring, core } = makeHeartMesh();
  pickups.push({ g, ring, core, s: 0, lat: 0, active: false });
}

function spawnPickup(p, s, lat){
  p.s = s; p.lat = lat; p.active = true; p.g.visible = true;
  p.g.scale.setScalar(0.01);
}

function placePickup(p, dt, t){
  const cx = roadX(p.s), dx = roadDX(p.s), inv = 1 / Math.sqrt(1 + dx * dx);
  const target = 1.15;
  const sc = p.g.scale.x + (target - p.g.scale.x) * Math.min(1, dt * 6 || 0.2);
  p.g.scale.setScalar(sc);
  p.g.position.set(cx + inv * p.lat, roadY(p.s) + 1.15 + Math.sin(t * 2.4 + p.s * 0.11) * 0.16, -p.s + dx * inv * p.lat);
  p.g.rotation.y = Math.sin(t * 2.1 + p.s * 0.2) * 0.55;
  p.ring.rotation.z = t * 1.4;
  p.ring.rotation.x = Math.PI / 2;
}

/* ---------- 每帧更新 ---------- */
export function updateHearts(dt, tsec, vehicles){
  if (!state.started) return;
  // traffic 撞到车后留的标记：在这里统一结算掉心（红屏 / 抖屏 / 音效 / 抛锚）
  if (state.crashPending){
    state.crashPending = 0;
    applyHit();
    if (state.stalled > 0) return;
  }

  /* 无敌闪烁计时由 game.ts 的 hitCd 管；这里只管连击与安全里程 */
  if (state.stalled > 0){
    for (const p of pickups) if (p.active) { p.active = false; p.g.visible = false; }
    refreshSafe();
    return;
  }

  /* ① 安全驾驶进度条 */
  const prevSafe = state.safeDist || 0;
  state.safeDist = prevSafe + state.speed * dt;
  while (state.safeDist >= SAFE_NEED){
    state.safeDist -= SAFE_NEED;
    gainHeart(1, '安全驾驶奖励');
  }
  refreshSafe();

  /* ② 小红心刷新与拾取 */
  const gapMin = state.hearts <= 2 ? 230 : 380;
  const gapMax = state.hearts <= 2 ? 380 : 620;
  if (state.nextPickup == null) state.nextPickup = 210;
  if (state.nextPickup < state.dist + 430){
    const free = pickups.find(p => !p.active);
    if (free){
      const sAt = Math.max(state.dist + 360, state.nextPickup);
      const lat = (Math.random() * 2 - 1) * 3.6;
      spawnPickup(free, sAt, lat);
      state.nextPickup = sAt + gapMin + Math.random() * (gapMax - gapMin);
    } else {
      state.nextPickup = state.dist + 120;
    }
  }
  for (const p of pickups){
    if (!p.active) continue;
    placePickup(p, dt, tsec);
    const rel = p.s - state.dist;
    if (rel < -9){ p.active = false; p.g.visible = false; continue; }
    if (Math.abs(rel) < 1.9 && Math.abs(p.lat - state.lat) < 1.5 && state.speed > 3){
      p.active = false; p.g.visible = false;
      state.flashHex = 0xff7d92;
      state.flashA = Math.max(state.flashA || 0, 0.16);
      gainHeart(1, '捡到小红心');
    }
  }

  /* ③ 擦肩而过 → 连击 */
  state._nmCd = Math.max(0, (state._nmCd || 0) - dt);
  for (const v of (vehicles || [])){
    const rel = v.s - state.dist;
    const prev = v._prevRel;
    v._prevRel = rel;
    if (prev == null || v.hit > 0 || state.speed < 8) continue;
    // 这一帧刚被我们超过（或对向车刚擦过）
    if (prev > 0 && rel <= 0){
      const gap = Math.abs(v.lat - state.lat);
      if (gap > 1.62 && gap < 3.15){
        state.combo = (state.combo || 0) + 1;
        state.bestCombo = Math.max(state.bestCombo || 0, state.combo);
        state.boost = Math.min(1, (state.boost || 0) + 0.045);
        state.score = (state.score || 0) + 10 * state.combo;
        if (state._nmCd <= 0){
          state._nmCd = 0.28;
          sfx('near');
          if (state.combo >= 2) ping(`擦肩 ×${state.combo}`, '好险！连击加分', 'good');
        }
        refreshCombo();
        if (state.combo % COMBO_NEED === 0){
          gainHeart(1, `擦肩 ×${COMBO_NEED} 连击`);
          ping(`连击 ×${state.combo}`, '奖励一颗 ♥', 'good');
        }
      }
    }
  }
}

/* 重新出发 / 重置时调用 */
export function resetRunHearts(){
  state.hearts = START_HEARTS;
  state.safeDist = 0;
  state.stalled = 0;
  state.combo = 0;
  refreshHearts();
  refreshSafe();
  comboShown = -1;
  refreshCombo();
}

refreshHearts();
refreshSafe();

// 供自动化测试/调试观察
try {
  window.__hearts = {
    get pickups(){ return pickups; },
    gainHeart, hitHeart, resetRunHearts,
    get combo(){ return state.combo; },
    get count(){ return state.hearts; }
  };
} catch (e) {}