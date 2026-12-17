// @ts-nocheck
import * as THREE from 'three';
import './style.css';
import { clamp, lerp, smooth, mulberry32, h1, vnoise } from './core/util';
import { BIOMES } from './world/biomes';
import { ROAD_W, ROAD_HALF, CHUNK_LEN, CHUNKS_AHEAD, CHUNKS_BEHIND, FOG_FAR } from './core/config';
import { canvas, renderer, scene, camera } from './core/refs';
import { state } from './core/state';
import { BIOME_LEN, BIOME_OFFSET, biomeAt, roadDX, roadDY, roadX, roadY, terrainY } from './world/path';
import { mat } from './core/geom';
import { SUN_DIR, hemi, sun } from './world/lights';
import { cloudGroup, sky, skyMat, starMat, water, waterMat, whales } from './world/sky';
import { audio } from './audio/engine';
import { traffic } from './vehicle/traffic';
import { moteMat, motePos, motes } from './fx/particles';
import { headLights, lampGlow, lampPool, moonLight } from './vehicle/headlights';
import { DUSK_B, DUSK_T, GROUND_D, GROUND_N, MOTE_N, NIGHT_B, NIGHT_T, SUN_COL_D, SUN_COL_S, WHITE_C, size, updatePlay } from './fx/wonders';
import { car, wheels } from './vehicle/hero';
import { cockpit, gaugeL, gaugeR } from './vehicle/cockpit';
import { buildChunk, chunks, ensureChunks } from './world/chunk';
import { updateTraffic, traffic } from './vehicle/traffic';
import { brake, keys, updateEggs } from './vehicle/eggs';
import { updateAudio } from './audio/engine';
import { onBiome } from './audio/radio';
import { sfx } from './audio/sfx';
import { el, showToast } from './ui/hud';


/* =========================================================
   0. 工具
   ========================================================= */

/* =========================================================
   8. 状态 & 控制
   ========================================================= */


/* =========================================================
   9. 帧循环
   ========================================================= */
const clock = new THREE.Clock();
const camPosTarget = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();
const carPos = new THREE.Vector3();
const camDir = new THREE.Vector3();
const tmpC1 = new THREE.Color(), tmpC2 = new THREE.Color(), tmpC3 = new THREE.Color();

let fpsAcc = performance.now(), fpsFrames = 0;

function tick(){
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  /* ---------- 物理 ---------- */
  const boostOn = keys.boost && state.boost > 0.02 && state.started;
  if (boostOn && !state._boostPrev) sfx('boost');
  state._boostPrev = boostOn;
  if (boostOn) state.boost = Math.max(0, state.boost - dt * 0.52);
  const boost = boostOn ? 1.46 : 1.0;
  const targetMax = state.maxSpeed * boost;
  if (state.started){
    if (keys.gas) state.speed += (31 * boost) * dt * (1 - state.speed / (targetMax + 8));
    if (keys.brake) state.speed -= 42 * dt;
  }
  // 阻力
  state.speed -= state.speed * 0.42 * dt;
  if (state.speed < 0) state.speed = Math.min(0, state.speed + 30 * dt);
  state.speed = clamp(state.speed, -8, targetMax);
  if (!state.started) state.speed *= 0.9;

  // 转向
  const steerIn = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  const steerAgility = 4.6 + Math.min(state.speed, 45) * 0.13;
  const targetLatVel = steerIn * steerAgility * (0.6 + Math.min(Math.abs(state.speed) / 30, 1) * 0.9);
  state.latVel += (targetLatVel - state.latVel) * Math.min(1, dt * 7);
  state.lat += state.latVel * dt;
  const latLimit = ROAD_HALF + 3.2;
  if (Math.abs(state.lat) > latLimit){
    state.lat = clamp(state.lat, -latLimit, latLimit);
    state.latVel *= 0.3;
  }

  // 出路面减速 + 颠簸
  const offRoad = Math.max(0, Math.abs(state.lat) - ROAD_HALF);
  if (offRoad > 0 && state.speed > 0){
    state.speed -= offRoad * 9 * dt;
    state.shake = Math.min(1, (state.shake || 0) + dt * 3);
    if (state.speed > 6) sfx('bump');
  } else {
    state.shake = Math.max(0, (state.shake || 0) - dt * 3);
  }

  state.dist += state.speed * dt;
  if (state.dist < 0) state.dist = 0;

  /* ---------- 车辆位姿 ---------- */
  const s = state.dist;
  const cx = roadX(s), dx = roadDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const nxv = inv, nzv = dx * inv;
  const x = cx + nxv * state.lat;
  const z = -s + nzv * state.lat;
  const yaw = Math.atan2(-dx, 1);

  const bob = state.speed > 1 ? Math.sin(s * 0.55) * 0.012 * Math.min(1, state.speed / 30) : 0;
  const shakeY = (state.shake || 0) * Math.sin(performance.now() * 0.05) * 0.06;
  const ry = roadY(s);
  const pitch = Math.atan(roadDY(s)) * 0.92 - Math.min(state.speed, 60) * 0.0008;
  car.position.set(x, ry + 0.06 + bob + shakeY, z);
  car.rotation.set(pitch, yaw, 0, 'YXZ');

  if (state.hitCd > 0) state.hitCd -= dt;
  updateTraffic(dt);
  updateEggs(dt);
  car.rotateZ(-state.latVel * 0.012);

  for (const w of wheels){
    w.roll.rotation.x -= state.speed * dt / 0.38;
    if (w.front) w.steer.rotation.y = state.latVel / 12;
  }

  carPos.set(x, ry + 0.7, z);

  /* ---------- 相机 ---------- */
  camDir.set(dx * inv, 0, -inv).normalize();

  const sideV = new THREE.Vector3(nxv, 0, nzv);
  if (state.camMode === 0){
    // 追尾
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, -5.4)
      .add(new THREE.Vector3(0, 2.15, 0))
      .addScaledVector(sideV, state.latVel * 0.09);
    camLookTarget.copy(carPos).addScaledVector(camDir, 13).add(new THREE.Vector3(0, 0.92, 0));
  } else if (state.camMode === 1){
    // 座舱（驾驶座眼位，含方向盘与仪表台）
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, 0.12)
      .addScaledVector(sideV, 0.34)
      .add(new THREE.Vector3(0, 0.64, 0));
    camLookTarget.copy(carPos)
      .addScaledVector(camDir, 30)
      .addScaledVector(sideV, 0.34)
      .add(new THREE.Vector3(0, 0.42, 0));
  } else {
    // 车头（贴保险杠）
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, 2.30)
      .add(new THREE.Vector3(0, 0.16, 0));
    camLookTarget.copy(carPos)
      .addScaledVector(camDir, 34)
      .add(new THREE.Vector3(0, -0.10, 0));
  }

  const damp = 1 - Math.pow(0.0016, dt);
  camera.position.lerp(camPosTarget, state.camMode === 0 ? damp : 1);
  camera.lookAt(camLookTarget);
  if (state.camMode === 0) camera.rotateZ(-state.latVel * 0.006);

  cockpit.visible = state.camMode === 1;
  if (cockpit.userData.vig) cockpit.userData.vig.style.opacity = state.camMode === 1 ? '1' : '0';
  car.visible = state.camMode !== 1;
  if (cockpit.visible){
    cockpit.position.copy(car.position);
    cockpit.quaternion.copy(car.quaternion);
    const rv = Math.min(1, Math.abs(state.speed) / state.maxSpeed);
    const na = 2.36 - rv * 4.72;
    if (gaugeL) gaugeL.rotation.z = na;
    if (gaugeR) gaugeR.rotation.z = na;
    if (state.speed < 1){
      if (gaugeL) gaugeL.rotation.z = 2.36 + Math.sin(performance.now() * 0.006) * 0.03;
      if (gaugeR) gaugeR.rotation.z = 2.36;
    }
  }

  const fovBase = state.camMode === 0 ? state.fovBase
                : state.camMode === 1 ? state.fovBase * 0.86 + Math.min(state.speed, 80) * 0.10
                : state.fovBase + 8;
  const fovTarget = state.camMode === 1 ? fovBase : fovBase + Math.min(state.speed, 80) * 0.22;
  camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 3.2);
  camera.updateProjectionMatrix();

  sky.position.copy(camera.position);
  cloudGroup.position.set(camera.position.x * 0.86, 0, camera.position.z * 0.86);
  water.position.x = camera.position.x;
  water.position.z = camera.position.z - 120;
  water.position.y = roadY(s) - 1.2;

  /* ---------- 光照跟随 ---------- */
  sun.position.copy(car.position).addScaledVector(SUN_DIR, 160);
  sun.target.position.copy(car.position);
  sun.target.updateMatrixWorld();

  /* ---------- 环境色随地貌变化 ---------- */
  const bp = biomeAt(Math.max(0, s) + 60);
  const f = bp.f;
  tmpC1.setHex(bp.a.skyT); tmpC2.setHex(bp.b.skyT);
  const skyTop = skyMat.uniforms.uTop.value.copy(tmpC1).lerp(tmpC2, f);
  tmpC1.setHex(bp.a.skyB); tmpC2.setHex(bp.b.skyB);
  const skyBot = skyMat.uniforms.uBot.value.copy(tmpC1).lerp(tmpC2, f);

  /* ---------- 昼夜循环 ---------- */
  const cyc = (state.dist / 4400 + 0.17) % 1;
  const ang = cyc * Math.PI * 2;
  const sunEl = Math.sin(ang);
  SUN_DIR.set(Math.cos(ang) * 0.92, sunEl * 0.95 + 0.04, -0.55).normalize();
  const dayAmt = clamp(sunEl * 1.9 + 0.32, 0, 1);
  const duskW  = Math.exp(-Math.pow((sunEl - 0.03) / 0.17, 2));
  const nightW = 1 - clamp((sunEl + 0.14) * 2.7, 0, 1);
  state.nightAmt = nightW;

  skyTop.lerp(DUSK_T, duskW * 0.72).lerp(NIGHT_T, nightW * 0.93);
  skyBot.lerp(DUSK_B, duskW * 0.58).lerp(NIGHT_B, nightW * 0.92);

  scene.fog.color.copy(skyBot).multiplyScalar(0.945);
  renderer.setClearColor(skyBot, 1);
  scene.fog.near = lerp(180, 135, nightW);
  scene.fog.far  = lerp(650, 530, nightW);

  hemi.color.copy(skyTop).lerp(WHITE_C, 0.45);
  hemi.intensity = (0.85 + (1 - f) * 0.15) * (0.36 + 0.86 * dayAmt);
  hemi.groundColor.copy(GROUND_D).lerp(GROUND_N, nightW);

  sun.intensity = 2.15 * dayAmt;
  moonLight.intensity = nightW * 0.62;
  moonLight.position.copy(car.position).addScaledVector(new THREE.Vector3(-0.55, 0.78, -0.30).normalize(), 140);
  moonLight.target.position.copy(car.position);
  moonLight.target.updateMatrixWorld();
  sun.color.copy(SUN_COL_D).lerp(SUN_COL_S, duskW * 0.8);
  skyMat.uniforms.uSun.value.copy(SUN_DIR);
  skyMat.uniforms.uSunCol.value.copy(SUN_COL_D).lerp(SUN_COL_S, duskW);
  starMat.opacity = nightW * 0.92;

  /* ---------- 鲸鱼 / 浮尘 / 车灯 ---------- */
  const tsec = performance.now() * 0.001;
  for (const w of whales){
    const ph = w.userData.phase, rad = w.userData.rad;
    const ta = tsec * 0.042 + ph;
    w.position.set(
      camera.position.x + Math.cos(ta) * rad,
      w.userData.h + Math.sin(ta * 1.6) * 15 + roadY(s) * 0.5,
      camera.position.z - w.userData.zoff - Math.sin(ta * 0.8) * 110
    );
    w.rotation.y = -Math.PI / 2 + Math.sin(ta * 0.8) * 0.35;
    w.rotation.z = Math.sin(ta * 1.2) * 0.08;
    if (w.userData.tail) w.userData.tail.rotation.z = Math.sin(tsec * 1.7 + ph) * 0.38;
  }

  const dtc = Math.min(dt, 0.05);
  const pn = motePos.length / 3;
  for (let i = 0; i < pn; i++){
    motePos[i * 3 + 1] -= dtc * (1.7 + (i % 7) * 0.34);
    motePos[i * 3]     += Math.sin(tsec * 0.8 + i * 1.7) * dtc * 0.9;
    if (motePos[i * 3 + 1] < -1){
      motePos[i * 3 + 1] = 46;
      motePos[i * 3]     = (Math.random() - 0.5) * 155;
    }
  }
  motes.geometry.attributes.position.needsUpdate = true;
  motes.position.set(camera.position.x, roadY(s), camera.position.z);
  tmpC1.setHex(bp.a.g2); tmpC2.setHex(bp.b.g2);
  moteMat.color.copy(tmpC1).lerp(tmpC2, f).lerp(WHITE_C, 0.6).lerp(MOTE_N, nightW * 0.85);
  moteMat.opacity = 0.10 + nightW * 0.42;
  moteMat.size = 0.42 + nightW * 0.18;

  lampPool.visible = nightW > 0.02;
  for (const p of lampPool.userData.segs) p.material.opacity = nightW * 0.6;
  lampPool.position.set(car.position.x, roadY(s), -s);
  for (const p of lampPool.userData.segs){
    const L = p.userData.off;
    p.position.set(p.userData.sx * 1.55 + (roadX(s + L) - roadX(s)) * 0.5,
                   roadY(s + L) - roadY(s) + 0.05,
                   -L);
  }
  const beams = lampPool.userData.beams;
  beams.position.set(car.position.x, roadY(s) + 0.74, -s - 1.6);
  beams.rotation.y = -Math.atan2(roadX(s + 40) - roadX(s), 40);
  beams.visible = nightW > 0.05;
  if (beams.visible){
    for (const bm of beams.children) bm.material.opacity = nightW * bm.userData.op;
  }
  lampGlow.userData.mat.opacity = nightW * 0.42;
  lampGlow.visible = nightW > 0.05;
  for (const hl of headLights) hl.intensity = nightW * 260;

  const waterAmt = lerp(bp.a.water, bp.b.water, f);
  waterMat.opacity = waterAmt * 0.92;
  water.visible = waterAmt > 0.01;

  // 地貌提示
  const biomeIdx = Math.floor(s / BIOME_LEN) + (f > 0.5 ? 1 : 0);
  if (biomeIdx !== state.lastBiome){
    state.lastBiome = biomeIdx;
    const cur = BIOMES[((biomeIdx + BIOME_OFFSET) % BIOMES.length + BIOMES.length) % BIOMES.length];
    el.bioName.textContent = cur.name;
    el.bioTag.textContent = cur.tag;
    if (state.started) showToast(cur.name, cur.tag);
    onBiome();
  }

  /* ---------- 分块 ---------- */
  ensureChunks(false);

  /* ---------- 玩法 ---------- */
  updatePlay(dt, tsec);
  state.prevDist = state.dist;

  /* ---------- HUD ---------- */
  const kmh = Math.abs(state.speed) * 3.6;
  el.spd.textContent = Math.round(kmh);
  el.km.textContent = (state.dist / 1000).toFixed(2);
  el.ring.style.setProperty('--p', (Math.min(kmh / 260, 1) * 270).toFixed(1) + 'deg');

  fpsFrames++;
  const nowMs = performance.now();
  if (nowMs - fpsAcc > 500){
    state.fps = fpsFrames * 1000 / (nowMs - fpsAcc);
    el.fps.textContent = Math.round(state.fps);
    fpsAcc = nowMs; fpsFrames = 0;
  }

  if (state.orbit != null){
    const ang = state.orbit;
    camera.position.set(car.position.x + Math.sin(ang) * 5.4, car.position.y + 1.35, car.position.z + Math.cos(ang) * 5.4);
    camera.lookAt(car.position.x, car.position.y + 0.60, car.position.z);
    camera.fov = 40; camera.updateProjectionMatrix();
  }
  updateAudio();
  renderer.render(scene, camera);
}

/* =========================================================
   10. 启动
   ========================================================= */
function applyViewport(){
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  state.fovBase = aspect < 0.8 ? 80 : aspect < 1.25 ? 68 : 58;
  camera.aspect = aspect;
  camera.fov = state.fovBase;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
applyViewport();
window.addEventListener('resize', applyViewport);

// 触摸设备显示虚拟按键
if ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0){
  const t = document.getElementById('touch');
  t.style.display = 'flex';
}

// 预生成前几块
for (let i = 0; i < 3; i++) buildChunk(i);
tick();

// 暴露调试接口
window.__road = { state, chunks, buildChunk, roadX, terrainY, renderer, scene, traffic };
window.__perf = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures });
