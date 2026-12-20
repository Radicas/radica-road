// @ts-nocheck
/* =========================================================
   沿途改件箱：路上随机出现的发光礼物箱
   开过去就自动捡起、装到房车上（不打断驾驶）
   ========================================================= */
import * as THREE from 'three';
import { scene } from '../core/refs';
import { state } from '../core/state';
import { ROAD_HALF } from '../core/config';
import { roadX, roadY } from '../world/path';
import { PART_MAP } from './parts';
import { installPart, remainingDecor, onRVChange } from './store';
import { buildCrate } from './models';
import { showToast } from '../ui/hud';
import { sfx } from '../audio/sfx';

const active: Array<{ id: string; s: number; lat: number; obj: THREE.Group }> = [];
let nextS = 0;
let started = false;

export function initRVPickups(){
  if (started) return;
  started = true;
  nextS = 280;
  // 已经全部收集完就不再生成
  onRVChange(() => {
    // 如果某个改件已经被其它方式装上（测试/存档），清掉路上的同名箱子
    for (let i = active.length - 1; i >= 0; i--){
      if (remainingDecor().every(p => p.id !== active[i].id)){
        scene.remove(active[i].obj); active.splice(i, 1);
      }
    }
  });
}

function spawnNext(){
  const remain = remainingDecor();
  // 先保证 nextS 落在前方合理的距离
  if (nextS < state.dist + 160) nextS = state.dist + 240 + Math.random() * 140;
  if (!remain.length || active.length >= 3 || nextS > state.dist + 560) return;
  const pool = remain.filter(x => active.every(a => a.id !== x.id));
  if (!pool.length) return;
  const p = pool[(Math.random() * pool.length) | 0];
  const lat = (Math.random() * 2 - 1) * (ROAD_HALF - 2.4);
  const obj = buildCrate(p);
  obj.position.set(roadX(nextS) + lat, roadY(nextS), -nextS);
  scene.add(obj);
  active.push({ id: p.id, s: nextS, lat, obj });
  nextS += 300 + Math.random() * 160;
}

export function updateRVPickups(dt: number){
  if (!state.started || (state.stalled || 0) > 0) return;
  spawnNext();
  const t = performance.now() * 0.001;
  for (let i = active.length - 1; i >= 0; i--){
    const p = active[i];
    const ds = p.s - state.dist;
    if (ds < -30){
      scene.remove(p.obj); active.splice(i, 1); continue;
    }
    p.obj.position.set(roadX(p.s) + p.lat, roadY(p.s) + 0.42 + Math.sin(t * 2.1 + p.s) * 0.10, -p.s);
    p.obj.rotation.y = t * 1.15 + p.s * 0.01;
    if (p.obj.userData.crystal){
      p.obj.userData.crystal.rotation.y = t * 2.4;
      if (p.obj.userData.ring){
        const k = 1 + 0.16 * Math.sin(t * 3.2);
        p.obj.userData.ring.scale.set(k, k, k);
      }
    }
    // 捡取判定：纵向 4.2m、横向 2.6m（对轻度玩家友好）
    if (Math.abs(ds) < 4.2 && Math.abs(state.lat - p.lat) < 2.6){
      scene.remove(p.obj); active.splice(i, 1);
      const part = PART_MAP[p.id];
      if (installPart(p.id)){
        sfx('part');
        showToast(part.name + ' 已装到车上', part.tag);
      }
    }
  }
}

/** 是否还有可收集的改件（测试 / 调试） */
export function rvPickupInfo(){
  return { active: active.length, nextS, list: active.map(p => ({ id: p.id, s: p.s, lat: p.lat })), remain: remainingDecor().map(p => p.id) };
}
