// @ts-nocheck
import { water } from './sky';
import { lerp, smooth, vnoise } from '../core/util';
import { BIOMES, Biome } from './biomes';
import { sky } from './sky';

/* =========================================================
   1. 世界参数：道路曲线 / 地形
   ========================================================= */

// 前进方向为 -Z，s 为行驶里程（米）
export function roadX(s){
  return 24.0 * Math.sin(s * 0.0027 + 1.3)
       + 10.5 * Math.sin(s * 0.0071 + 4.1)
       +  5.0 * Math.sin(s * 0.0153 + 2.2);
}
export function waterAt(s){
  const bp = biomeAt(s);
  return lerp(bp.a.water, bp.b.water, bp.f);
}
// 路面纵向起伏：海岸段自动压平，避免"路被海淹没"
export function roadY(s){
  const k = 1 - 0.9 * waterAt(s);
  return k * (
      13.0 * Math.sin(s * 0.0021 + 0.7)
    +  5.5 * Math.sin(s * 0.0063 + 3.1)
    +  2.2 * Math.sin(s * 0.0140 + 1.9)
  );
}
export function roadDY(s){
  return (roadY(s + 1.2) - roadY(s - 1.2)) / 2.4;
}
export function roadDX(s){
  return 24.0 * 0.0027 * Math.cos(s * 0.0027 + 1.3)
       + 10.5 * 0.0071 * Math.cos(s * 0.0071 + 4.1)
       +  5.0 * 0.0153 * Math.cos(s * 0.0153 + 2.2);
}

// 地形高度：以「相对路中心的横向偏移 lat」为输入，路面附近压平
export function groundY(s, lat, amp, water){
  const follow = 1 - smooth(70, 300, Math.abs(lat));
  return roadY(s) * follow + terrainY(s, lat, amp, water);
}
export function terrainY(s, lat, amp, water){
  const d = Math.abs(lat);
  const flat = smooth(10, 78, d);
  const n = vnoise(s * 0.0042 + 31.7, lat * 0.0042 + 5.5) * 14
          + vnoise(s * 0.0136 + 7.3,  lat * 0.0136 + 19.1) * 4.5;
  const far = smooth(210, 720, d);
  const ridge = far * far * Math.pow(vnoise(s * 0.0017 + 91.3, lat * 0.0017 + 3.7), 1.7) * 165;
  let y = ((n - 11) * flat + ridge) * amp;
  if (water) y = lerp(y, -12, smooth(55, 150, d) * water);
  return y;
}

/* =========================================================
   2. 地貌（Biome）
   ========================================================= */
export const BIOME_LEN = 1250, BIOME_BLEND = 320;
export const BIOME_OFFSET = 0;

export function biomeAt(s){
  const idx = Math.floor(s / BIOME_LEN);
  const local = s - idx * BIOME_LEN;
  const n = BIOMES.length;
  const a = BIOMES[((idx + BIOME_OFFSET) % n + n) % n];
  const b = BIOMES[((idx + 1 + BIOME_OFFSET) % n + n) % n];
  const f = smooth(BIOME_LEN - BIOME_BLEND, BIOME_LEN, local);
  return { a, b, f };
}

