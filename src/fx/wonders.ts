// @ts-nocheck
import { state } from '../core/state';
import { roadY } from '../world/path';
import { keys } from '../vehicle/eggs';
import { el, showToast } from '../ui/hud';
import { ROAD_HALF } from '../core/config';
import { camera, scene } from '../core/refs';
import { clamp } from '../core/util';
import { sky } from '../world/sky';
import * as THREE from 'three';

/* =========================================================
   8.5 冲刺槽 / 奇观事件
   ========================================================= */
/* ---------- 奇观事件 ---------- */
export const EVENT_GAP = 1400;
export const evGroup = new THREE.Group();
evGroup.frustumCulled = false;
scene.add(evGroup);

/* 流星雨 */
export const METEOR_N = 30;
export const meteorPos = new Float32Array(METEOR_N * 6);
export const meteorGeo = new THREE.BufferGeometry();
meteorGeo.setAttribute('position', new THREE.BufferAttribute(meteorPos, 3));
export const meteorMat = new THREE.LineBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
export const meteors = new THREE.LineSegments(meteorGeo, meteorMat);
meteors.frustumCulled = false;
evGroup.add(meteors);
export const meteorData = [];
for (let i = 0; i < METEOR_N; i++){
  meteorData.push({ x: (Math.random() - 0.5) * 1100, y: 260 + Math.random() * 420,
    z: -(260 + Math.random() * 1000), v: 420 + Math.random() * 320 });
}

/* 极光 */
export const auroras = [];
for (let i = 0; i < 3; i++){
  const m = new THREE.MeshBasicMaterial({
    color: [0x46ffc8, 0x5ad8ff, 0xb07cff][i], transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1700, 180 - i * 30), m);
  p.rotation.x = 0.34;
  p.position.set((i - 1) * 160, 250 + i * 70, -1500);
  evGroup.add(p);
  auroras.push(p);
}

/* 巨月 */
export const moonMat = new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
export const bigMoon = new THREE.Mesh(new THREE.CircleGeometry(1, 48), moonMat);
bigMoon.scale.setScalar(210);
bigMoon.position.set(0, -220, -2000);
bigMoon.frustumCulled = false;
evGroup.add(bigMoon);

/* 蜂群 */
export const SWARM_N = 70;
export const swarmPos = new Float32Array(SWARM_N * 3);
export const swarmBaseY = new Float32Array(SWARM_N);
for (let i = 0; i < SWARM_N; i++){
  const row = Math.floor(i / 2), side = (i % 2) ? 1 : -1;
  swarmPos[i * 3] = side * (row * 1.35 + Math.random() * 2.2);
  swarmPos[i * 3 + 1] = 25 + (row % 6) * 1.0 + Math.random() * 1.8;
  swarmPos[i * 3 + 2] = -(45 + row * 2.6 + Math.random() * 2.6);
  swarmBaseY[i] = swarmPos[i * 3 + 1];
}
export const swarmGeo = new THREE.BufferGeometry();
swarmGeo.setAttribute('position', new THREE.BufferAttribute(swarmPos, 3));
export const swarmMat = new THREE.PointsMaterial({ color: 0xfff6e2, size: 1.15, transparent: true,
  opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, sizeAttenuation: true });
export const swarm = new THREE.Points(swarmGeo, swarmMat);
swarm.frustumCulled = false;
evGroup.add(swarm);

export const EV_NAMES = [['流 星 雨', '天穹坠落'], ['极 光', '磁层低语'], ['巨 月', '潮汐失衡'], ['鸟 群', '迁徙的影']];
export let evIdx = -1, evT = 0, evKind = -1;

export function startEvent(kind){
  evKind = kind; evT = 17;
  evGroup.visible = true;
  const nm = EV_NAMES[kind];
  showToast(nm[0], nm[1]);
  try { window.dispatchEvent(new CustomEvent('rr-sfx', { detail: ['meteor', 'aurora', 'moon', 'flock'][kind] || 'aurora' })); } catch (e) {}
}

export function endEvent(){
  evKind = -1; evT = 0;
  meteorMat.opacity = 0; moonMat.opacity = 0;
  for (const a of auroras) a.material.opacity = 0;
  swarmMat.opacity = 0;
}

export function updateEvent(dt, tsec){
  if (evKind === 0){
    meteorMat.opacity = Math.min(1, evT * 2) * 0.9;
    for (let i = 0; i < METEOR_N; i++){
      const m = meteorData[i];
      m.y -= m.v * dt; m.x -= m.v * 0.42 * dt;
      if (m.y < 20 || m.x < -900){ m.y = 340 + Math.random() * 420; m.x = (Math.random() - 0.3) * 1100; m.z = -(260 + Math.random() * 1000); }
      const j = i * 6;
      meteorPos[j] = m.x; meteorPos[j + 1] = m.y; meteorPos[j + 2] = m.z;
      meteorPos[j + 3] = m.x + m.v * 0.42 * 0.10; meteorPos[j + 4] = m.y + m.v * 0.10; meteorPos[j + 5] = m.z;
    }
    meteorGeo.attributes.position.needsUpdate = true;
    meteors.position.set(camera.position.x * 0.5, 0, camera.position.z * 0.5);
  } else if (evKind === 1){
    for (let i = 0; i < 3; i++){
      const a = auroras[i];
      a.material.opacity = Math.min(1, evT * 2) * (0.16 - i * 0.03) * (0.65 + 0.35 * Math.sin(tsec * 0.7 + i * 1.3));
      a.position.x = (i - 1) * 160 + Math.sin(tsec * 0.22 + i) * 220;
      a.rotation.z = Math.sin(tsec * 0.3 + i * 0.9) * 0.09;
      a.position.z = -1500;
    }
    auroras.forEach(a => { a.position.x += camera.position.x * 0.55; a.position.z += camera.position.z * 0.55; });
  } else if (evKind === 2){
    const k = clamp(1 - evT / 17, 0, 1);
    moonMat.opacity = Math.min(1, evT * 2) * 0.95;
    bigMoon.position.y = -230 + k * 420;
    bigMoon.position.x = camera.position.x * 0.6 + 240;
    bigMoon.position.z = camera.position.z * 0.6 - 1900;
  } else if (evKind === 3){
    swarmMat.opacity = Math.min(1, evT * 2) * 0.9;
    for (let i = 0; i < SWARM_N; i++){
      swarmPos[i * 3 + 2] += dt * 62;
      swarmPos[i * 3] += dt * Math.sin(tsec * 2 + i) * 6;
      swarmPos[i * 3 + 1] = swarmBaseY[i] + Math.sin(tsec * 7.5 + i * 1.7) * 1.5;
      if (swarmPos[i * 3 + 2] > 80){
        swarmPos[i * 3 + 2] = -330 - Math.random() * 120;
        swarmPos[i * 3] = (Math.random() - 0.5) * 30;
      }
    }
    swarmGeo.attributes.position.needsUpdate = true;
    swarm.position.set(camera.position.x, roadY(state.dist), camera.position.z);
  }
}

export function updatePlay(dt, tsec){
  const s = state.dist;

  /* --- 冲刺槽 --- */
  const onEdge = Math.abs(state.lat) > ROAD_HALF - 1.8 && state.speed > 30;
  if (onEdge) state.boost = Math.min(1, state.boost + dt * 0.52);
  else state.boost = Math.max(0, state.boost - dt * 0.035);

  /* --- 奇观事件 --- */
  const ei = Math.floor((s - 500) / EVENT_GAP);
  if (ei > evIdx && s > 520){
    evIdx = ei;
    startEvent(((ei % 4) + 4) % 4);
  }
  if (evT > 0){
    evT -= dt;
    updateEvent(dt, tsec);
    if (evT <= 0) endEvent();
  }

  /* --- 闪烁 --- */
  state.flashA = Math.max(0, (state.flashA || 0) - dt * 2.2);
  if (el.flash){
    el.flash.style.opacity = state.flashA.toFixed(3);
    if (state.flashHex) el.flash.style.background = '#' + state.flashHex.toString(16).padStart(6, '0');
  }

  /* --- HUD --- */
  if (el.boostFill){
    el.boostFill.style.width = (state.boost * 100).toFixed(1) + '%';
    el.boostWrap.classList.toggle('act', !!state.boosting);
  }
}


export const NIGHT_T = new THREE.Color(0x060a18), NIGHT_B = new THREE.Color(0x131d31);
export const DUSK_T  = new THREE.Color(0x3b3f6d), DUSK_B  = new THREE.Color(0xe8895c);
export const SUN_COL_D = new THREE.Color(0xfff2da), SUN_COL_S = new THREE.Color(0xff9a5a);
export const GROUND_D = new THREE.Color(0x4a5540), GROUND_N = new THREE.Color(0x141a28);
export const WHITE_C = new THREE.Color(0xffffff);
export const MOTE_N = new THREE.Color(0xffd18a);



