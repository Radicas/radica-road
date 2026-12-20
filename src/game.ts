// @ts-nocheck
import { clamp, h1, lerp, mulberry32, smooth, vnoise } from './core/util';
import { BIOMES } from './world/biomes';
import { CHUNKS_AHEAD, CHUNKS_BEHIND, CHUNK_LEN, FOG_FAR, ROAD_HALF, ROAD_W } from './core/config';
import { camera, canvas, renderer, scene } from './core/refs';
import { state } from './core/state';
import { BIOME_LEN, BIOME_OFFSET, biomeAt, roadDX, roadDY, roadX, roadY, terrainY } from './world/path';
import { mat } from './core/geom';
import { SUN_DIR, hemi, sun } from './world/lights';
import { CLOUD_M, cloudGroup, sky, skyMat, starMat, water, waterMat, whales } from './world/sky';
import { audio, setEnv, updateAudio } from './audio/engine';
import { traffic, updateTraffic } from './vehicle/traffic';
import { moteMat, motePos, motes } from './fx/particles';
import { headLights, lampGlow, lampPool, moonLight } from './vehicle/headlights';
import { DUSK_B, DUSK_T, GROUND_D, GROUND_N, MOTE_N, NIGHT_B, NIGHT_T, SUN_COL_D, SUN_COL_S, WHITE_C, updatePlay } from './fx/wonders';
import { car, rvVisual, wheels } from './vehicle/hero';
import { cockpit, gaugeL, gaugeR } from './vehicle/cockpit';
import { RAINBOW_M, buildChunk, chunks, ensureChunks } from './world/chunk';
import { keys, updateEggs, startEgg, eggGroup, egg } from './vehicle/eggs';
import { onBiome } from './audio/radio';
import { sfx } from './audio/sfx';
import { el, showToast } from './ui/hud';
import { awardBiome, initPostcards, noteDist, save as cardSave } from './ui/postcards';
import * as THREE from 'three';
import './style.css';
import { gainHeart, resetRunHearts, updateHearts } from './fx/hearts';
import * as rvStore from './rv/store';
import { initRVVisuals, updateRVVisuals } from './rv/visuals';
import { initRVPickups, updateRVPickups, rvPickupInfo } from './rv/pickups';
import { initGarage } from './ui/garage';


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
let camReady = false;

function tick(){
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  /* ---------- 暂停（明信片 / 明信片册）：世界静止，只保留渲染 ---------- */
  if (state.paused){
    updateAudio();
    renderer.render(scene, camera);
    return;
  }

  /* ---------- 物理 ---------- */
  // 抛锚休整（生命归零）：车慢慢停下，2.6 秒后回满 3 颗心重新出发，里程保留
  const stalled = (state.stalled || 0) > 0;
  if (stalled){
    state.stalled -= dt;
    if (state.stalled <= 0){
      state.stalled = 0;
      resetRunHearts();
      state.hitCd = Math.max(state.hitCd || 0, 2.4);
      sfx('ignite');
      showToast('重新出发！', '生命值已回满 ♥♥♥');
    }
  }
  // 巡航：车会自己往前走，不用踩油门；冲刺槽攒满后自动来一段小冲刺
  const boostOn = !stalled && (keys.boost || state.boost >= 0.999) && state.boost > 0.02 && state.started;
  if (boostOn && !state._boostPrev) sfx('boost');
  state._boostPrev = boostOn;
  state.boosting = boostOn;
  if (boostOn) state.boost = Math.max(0, state.boost - dt * 0.52);
  const boost = boostOn ? 1.46 : 1.0;
  const targetMax = state.maxSpeed * boost;
  if (state.started && !stalled){
    if (!keys.brake) state.speed += (31 * boost) * dt * (1 - state.speed / (targetMax + 8));
    else state.speed -= 42 * dt;
  } else if (stalled){
    state.speed *= Math.max(0, 1 - dt * 2.4);   // 抛锚：缓缓滑停
  }
  // 阻力
  state.speed -= state.speed * 0.42 * dt;
  if (state.speed < 0) state.speed = Math.min(0, state.speed + 30 * dt);
  state.speed = clamp(state.speed, -8, targetMax);
  if (!state.started) state.speed *= 0.9;

  // 转向：键盘（A/D、←/→）或手机 ◀ ▶ 按钮
  const keySteer = stalled ? 0 : ((keys.left ? -1 : 0) + (keys.right ? 1 : 0));
  const steerIn = stalled ? 0 : (keySteer !== 0 ? keySteer : (state.steerX || 0));
  const steerAgility = 4.6 + Math.min(state.speed, 45) * 0.13;
  const targetLatVel = steerIn * steerAgility * (0.6 + Math.min(Math.abs(state.speed) / 30, 1) * 0.9);
  state.latVel += (targetLatVel - state.latVel) * Math.min(1, dt * 7);
  state.lat += state.latVel * dt;
  const latLimit = ROAD_HALF - 0.1;   // 留在护栏以内（滑到底也只是贴着边，不会开到草地里穿护栏）
  if (Math.abs(state.lat) > latLimit){
    state.lat = clamp(state.lat, -latLimit, latLimit);
    state.latVel *= 0.3;
  }

  // 出路面：只是轻轻压一下速度 + 一点颠簸（不罚停）
  const offRoad = Math.max(0, Math.abs(state.lat) - ROAD_HALF);
  if (offRoad > 0 && state.speed > 0){
    state.speed -= Math.min(offRoad, 3.2) * 4.6 * dt;
    state.shake = Math.min(0.45, (state.shake || 0) + dt * 1.6);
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
  updateHearts(dt, performance.now() * 0.001, traffic);
  updateRVPickups(dt);
  car.rotateZ(-state.latVel * 0.012);

  for (const w of wheels){
    w.roll.rotation.x -= state.speed * dt / 0.38;
    if (w.front) w.steer.rotation.y = state.latVel / 12;
  }

  carPos.set(x, ry + 0.7, z);

  /* ---------- 相机 ---------- */
  camDir.set(dx * inv, 0, -inv).normalize();

  const sideV = new THREE.Vector3(nxv, 0, nzv);
  const narrow = camera.aspect < 0.8;
  if (state.camMode === 0){
    // 追尾（手机竖屏：相机抬高、拉远，并跟随车速收一点，停着和开起来车的大小差不多）
    const pBack = 10.2 - Math.min(Math.abs(state.speed), 36) * 0.075;
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, narrow ? -pBack : -5.4)
      .add(new THREE.Vector3(0, narrow ? 2.95 : 2.15, 0))
      .addScaledVector(sideV, state.latVel * 0.09);
    camLookTarget.copy(carPos).addScaledVector(camDir, narrow ? 17 : 13).add(new THREE.Vector3(0, narrow ? 1.15 : 0.92, 0));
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

  const damp = 1 - Math.pow(narrow ? 6e-7 : 0.0016, dt);   // 竖屏跟得更紧，车速变化时镜头不拖
  camera.position.lerp(camPosTarget, !camReady ? 1 : (state.camMode === 0 ? damp : 1));
  camReady = true;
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
  const cyc = state.nightForce != null ? state.nightForce : ((state.dist / 4400 + 0.17) % 1);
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
  hemi.intensity = (0.85 + (1 - f) * 0.15) * (0.12 + 1.10 * dayAmt);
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
  updateRVVisuals(tsec, nightW);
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

  CLOUD_M.color.setRGB(0.88, 0.92, 1.0).multiplyScalar(1 - nightW * 0.94);
  const rbOn = nightW < 0.34;
  for (const c of chunks.values()) for (const o of c.group.children) if (o.userData.rainbow) o.visible = rbOn;

  const hasLights = rvStore.hasPart('lights');
  lampPool.visible = nightW > 0.02 && hasLights;
  for (const p of lampPool.userData.segs) p.material.opacity = nightW * 0.30;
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
  beams.visible = nightW > 0.05 && hasLights;
  if (beams.visible){
    const bk = state.camMode === 1 ? 0.18 : 1;
    for (const bm of beams.children) bm.material.opacity = nightW * bm.userData.op * bk;
  }
  lampGlow.userData.mat.opacity = nightW * 0.42;
  lampGlow.visible = nightW > 0.05 && hasLights;
  for (const hl of headLights) hl.intensity = nightW * 100 * (hl.userData.k || 1) * (hasLights ? 1 : 0);

  const waterAmt = lerp(bp.a.water, bp.b.water, f);
  waterMat.opacity = waterAmt * 0.92;
  water.visible = waterAmt > 0.01;

  /* ---------- 地貌环境声目标（engine.ts 平滑混合） ---------- */
  {
    const cb = f > 0.5 ? bp.b : bp.a;
    const nm = cb.name || '';
    const greenNames = ['青草原野', '针叶森林', '金色花田', '樱花山谷', '公路小镇', '海岸椰林', '秋日白桦', '荧光苔原'];
    setEnv({
      ocean: nm === '海岸椰林' ? 1 : 0,
      snow: clamp(lerp(bp.a.snow || 0, bp.b.snow || 0, f), 0, 1),
      desert: (nm === '赤色荒漠' || nm === '熔岩荒原') ? 1 : 0,
      flower: clamp(lerp(bp.a.flower || 0, bp.b.flower || 0, f), 0, 1),
      day: dayAmt,
      night: nightW,
      green: greenNames.indexOf(nm) >= 0 ? 1 : 0
    });
  }

  // 地貌提示
  const biomeIdx = Math.floor(s / BIOME_LEN) + (f > 0.5 ? 1 : 0);
  if (biomeIdx !== state.lastBiome){
    const prev = state.lastBiome;
    state.lastBiome = biomeIdx;
    const cur = BIOMES[((biomeIdx + BIOME_OFFSET) % BIOMES.length + BIOMES.length) % BIOMES.length];
    el.bioName.textContent = cur.name;
    el.bioTag.textContent = cur.tag;
    if (state.started){
      showToast(cur.name, cur.tag);
      onBiome();
      sfx('biome');
      // 穿过一片风景 → 收到刚离开那一片的明信片（已收过就不打扰）
      if (prev >= 0 && biomeIdx > prev && awardBiome(prev + BIOME_OFFSET)) gainHeart(1, '新明信片');
    }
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
  noteDist(state.dist);

  fpsFrames++;
  const nowMs = performance.now();
  if (nowMs - fpsAcc > 500){
    state.fps = fpsFrames * 1000 / (nowMs - fpsAcc);
    el.fps.textContent = Math.round(state.fps);
    fpsAcc = nowMs; fpsFrames = 0;
  }

  if (state.rvPhase === 'garage') state.orbit = 2.42 + Math.sin(performance.now() * 0.00028) * 0.75;
  if (state.orbit != null){
    const ang = state.orbit;
    const orbR = camera.aspect < 0.8 ? 10.2 : 7.2;
    camera.position.set(car.position.x + Math.sin(ang) * orbR, car.position.y + 2.05, car.position.z + Math.cos(ang) * orbR);
    camera.lookAt(car.position.x, car.position.y + 0.80, car.position.z);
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

// 明信片（存档 / 收集册）
initPostcards();
// 房车（改件状态 / 可视化 / 路上掉落 / 修车开场）
rvStore.initRVStore();
initRVVisuals();
initRVPickups();
initGarage();

// 预生成前几块
for (let i = 0; i < 3; i++) buildChunk(i);
tick();

// 暴露调试接口
window.__road = { state, chunks, buildChunk, roadX, roadY, roadDX, roadDY, terrainY, renderer, scene, camera, car, traffic, cloudGroup, CLOUD_M, RAINBOW_M, save: cardSave, startEgg, eggGroup, getEgg: () => egg };
window.__perf = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures });
window.__rv = { store: rvStore, pickups: rvPickupInfo, state, car, rvVisual };
