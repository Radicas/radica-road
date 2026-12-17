import { water } from './sky';
export interface Biome {
  name: string; tag: string;
  skyT: number; skyB: number; g1: number; g2: number;
  tree: number; kind: string; rock: number; grass: number; flower: number;
  water: number; amp: number; snow: number; town: number;
  [extra: string]: any;
}

/** 12 种地貌。加一个新场景 = 往这个数组里加一项。 */
export const BIOMES: Biome[] = [
  { name:'青草原野', tag:'平原 · 野花 · 农舍',
    skyT:0x6fb4f0, skyB:0xd2e9fb, g1:0x8cb257, g2:0x6c9042,
    tree:0.50, kind:'broad', rock:0.10, grass:0.75, flower:0.55, water:0, amp:1.00, snow:0.00, town:0.20 },
  { name:'针叶森林', tag:'密林 · 苔藓 · 雾气',
    skyT:0x87b1d8, skyB:0xcadfe9, g1:0x53703f, g2:0x3b5530,
    tree:0.98, kind:'pine',  rock:0.18, grass:0.35, flower:0.06, water:0, amp:1.30, snow:0.10, town:0.00 },
  { name:'金色花田', tag:'丘陵 · 花海 · 蜂鸣',
    skyT:0x8ec8f7, skyB:0xeef7ff, g1:0xb4bd5c, g2:0xe7d169,
    tree:0.28, kind:'broad', rock:0.04, grass:0.95, flower:1.00, water:0, amp:0.85, snow:0.00, town:0.10 },
  { name:'樱花山谷', tag:'粉樱 · 落瓣 · 春雾',
    skyT:0xa9c8ea, skyB:0xfbe6ee, g1:0x9dba63, g2:0x81a04c,
    tree:0.88, kind:'sakura', rock:0.05, grass:0.45, flower:0.30, water:0, amp:1.05, snow:0.00, town:0.04 },
  { name:'公路小镇', tag:'加油站 · 电线杆 · 广告牌',
    skyT:0x9cc8e6, skyB:0xdfeaee, g1:0x8d9a6e, g2:0x7b8660,
    tree:0.30, kind:'broad', rock:0.05, grass:0.30, flower:0.10, water:0, amp:0.60, snow:0.00, town:1.00 },
  { name:'海岸椰林', tag:'白沙 · 棕榈 · 海平线',
    skyT:0x63bff5, skyB:0xdff2ff, g1:0xe3d6ab, g2:0xc2ae7d,
    tree:0.40, kind:'palm',  rock:0.06, grass:0.15, flower:0.05, water:1, amp:0.70, snow:0.00, town:0.05 },
  { name:'盐 沼 地', tag:'盐壳 · 镜面 · 无风',
    skyT:0xb6d6ee, skyB:0xf6fcfe, g1:0xe9eff0, g2:0xd3dfe1,
    tree:0.05, kind:'broad', rock:0.12, grass:0.06, flower:0.00, water:1, amp:0.32, snow:0.30, town:0.00 },
  { name:'赤色荒漠', tag:'砂岩 · 仙人掌 · 热浪',
    skyT:0xe8b677, skyB:0xf2cf9f, g1:0xcb9d66, g2:0xb07f4f,
    tree:0.14, kind:'cactus', rock:0.62, grass:0.04, flower:0.00, water:0, amp:0.85, snow:0.00, town:0.02 },
  { name:'熔岩荒原', tag:'黑曜 · 裂谷 · 余烬',
    skyT:0x5a3a3c, skyB:0xc48055, g1:0x4b3b39, g2:0x2d2523,
    tree:0.04, kind:'spike', rock:0.85, grass:0.00, flower:0.00, water:0, amp:1.20, snow:0.00, town:0.00, rockC:0x241e1d },
  { name:'雪线群山', tag:'雪原 · 冷杉 · 高海拔',
    skyT:0x9dbde6, skyB:0xeff6ff, g1:0xe8eff6, g2:0xc4d2df,
    tree:0.34, kind:'pine',  rock:0.45, grass:0.02, flower:0.00, water:0, amp:2.10, snow:1.00, town:0.00 },
  { name:'秋日白桦', tag:'白干 · 金叶 · 枯草',
    skyT:0x9cbad8, skyB:0xf6ead2, g1:0xaba25c, g2:0x8d8b46,
    tree:0.82, kind:'birch', rock:0.07, grass:0.55, flower:0.08, water:0, amp:1.10, snow:0.00, town:0.03 },
  { name:'荧光苔原', tag:'夜菌 · 苔毯 · 微光',
    skyT:0x2c2a58, skyB:0x4e4d8c, g1:0x3e4b66, g2:0x2a3547,
    tree:0.44, kind:'glow', rock:0.18, grass:0.62, flower:0.28, water:0, amp:0.95, snow:0.00, town:0.00 },
];
