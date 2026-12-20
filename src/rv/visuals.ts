// @ts-nocheck
/* =========================================================
   房车可视化：已安装改件 → 车上的真实模型
   订阅 store 变化，自动开关对应部件
   ========================================================= */
import { car, rvVisual, wheels } from '../vehicle/hero';
import { PART_MAP } from './parts';
import { hasPart, onRVChange } from './store';
import { buildAttachment } from './models';

const groups = {};
let inited = false;

export function initRVVisuals(){
  if (inited) return;
  inited = true;
  for (const id of ['roofRack', 'awning', 'solar', 'fairyLights', 'flowerBox', 'speaker', 'battery', 'steering']){
    const g = buildAttachment(id);
    g.visible = false;
    g.name = 'rv_' + id;
    car.add(g);
    groups[id] = g;
  }
  onRVChange(() => applyRVVisuals());
  applyRVVisuals();
}

export function applyRVVisuals(){
  const old = !hasPart('engine');
  if (rvVisual.oldBody) rvVisual.oldBody.visible = old;
  if (rvVisual.newBody) rvVisual.newBody.visible = !old;
  if (rvVisual.lampGroup) rvVisual.lampGroup.visible = hasPart('lights');
  if (rvVisual.tailGroup) rvVisual.tailGroup.visible = hasPart('lights');
  if (rvVisual.jacks) rvVisual.jacks.visible = !hasPart('tires');
  for (const w of wheels) w.steer.visible = hasPart('tires');
  for (const id in groups) groups[id].visible = hasPart(id);
  try { window.dispatchEvent(new CustomEvent('rr-rv-visual', { detail: { built: hasPart('engine') } })); } catch (e) {}
}

/** 每帧动画：彩灯呼吸闪烁、彩灯夜里亮白天暗 */
export function updateRVVisuals(t: number, nightW: number){
  const fg = groups.fairyLights;
  if (!fg) return;
  if (!fg.visible || !fg.userData.mats) return;
  const base = fg.userData.base;
  for (let i = 0; i < fg.userData.mats.length; i++){
    const m = fg.userData.mats[i];
    const pulse = 0.78 + 0.22 * Math.sin(t * 2.2 + i * 1.7);
    // 夜里更亮，白天只是彩色小灯珠
    const k = (0.72 + 0.36 * nightW) * pulse;
    const c = base[i];
    m.color.setRGB(c.r * k, c.g * k, c.b * k);
  }
}

export function getRVAttachment(id: string){ return groups[id]; }
export function rvVisualPartName(id: string){ return PART_MAP[id] ? PART_MAP[id].name : id; }
