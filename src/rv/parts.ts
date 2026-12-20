/* =========================================================
   房车改件目录（纯数据表）
   - 想加新改件：在 RV_PARTS 里加一条 + models.ts 加一个 builder
   - 想加新类别：kind 扩展，UI / 存档 / 掉落自动适配
   ========================================================= */
export type RVKind = 'core' | 'decor';
export interface RVPart {
  id: string;
  name: string;
  tag: string;        // 一句话说明（提示 / toast 用）
  icon: string;       // UI 图标
  kind: RVKind;
  order: number;
  color: number;      // 图标 / 掉落物配色
  effect: string;     // 装车后的效果说明
}

/* 开局修车必需件：装齐才能发动 */
export const CORE_PARTS: RVPart[] = [
  { id: 'tires',    name: '轮胎',   tag: '四条胎，让它能落地滚起来', icon: '🛞', kind: 'core', order: 1, color: 0x3a3f45, effect: '车辆可以行驶' },
  { id: 'engine',   name: '引擎',   tag: '心脏装回去，老房车翻新出发', icon: '⚙️', kind: 'core', order: 2, color: 0xe8734a, effect: '动力 + 车身翻新' },
  { id: 'battery',  name: '蓄电池', tag: '接上电，灯和音乐都靠它', icon: '🔋', kind: 'core', order: 3, color: 0x4f8fd6, effect: '全车通电' },
  { id: 'steering', name: '方向盘', tag: '握住它，路就在手里', icon: '🎡', kind: 'core', order: 4, color: 0xb98b5e, effect: '可以转向' },
  { id: 'lights',   name: '车灯',   tag: '天黑也不怕，把前路照亮', icon: '💡', kind: 'core', order: 5, color: 0xffd66b, effect: '夜间自动开大灯' }
];

/* 沿途捡到的房车改件：越装越像一个家 */
export const DECOR_PARTS: RVPart[] = [
  { id: 'roofRack',   name: '车顶行李架', tag: '把旅途的行李都带上', icon: '🧳', kind: 'decor', order: 10, color: 0xa8794e, effect: '车顶多一圈行李架 + 行李箱' },
  { id: 'awning',     name: '遮阳棚',     tag: '到哪儿一停就是小院子', icon: '⛱️', kind: 'decor', order: 11, color: 0xe8734a, effect: '车身右侧撑起条纹遮阳棚' },
  { id: 'solar',      name: '太阳能板',   tag: '晒晒太阳，就有电了', icon: '🔆', kind: 'decor', order: 12, color: 0x3f5f9e, effect: '车顶铺一块蓝色太阳能板' },
  { id: 'fairyLights',name: '车顶彩灯',   tag: '夜里亮起来，像一颗移动的小星星', icon: '✨', kind: 'decor', order: 13, color: 0xffd36b, effect: '夜晚车顶彩灯串闪烁' },
  { id: 'flowerBox',  name: '花箱',       tag: '把春天种在车屁股上', icon: '🌷', kind: 'decor', order: 14, color: 0xef7aa0, effect: '车尾挂上两只小花箱' },
  { id: 'speaker',    name: '车载喇叭',   tag: '好风景要配好音乐', icon: '🎵', kind: 'decor', order: 15, color: 0x7fd0c4, effect: '车顶多一台复古音箱' }
];

export const RV_PARTS: RVPart[] = [...CORE_PARTS, ...DECOR_PARTS];
export const PART_MAP: Record<string, RVPart> = {};
for (const p of RV_PARTS) PART_MAP[p.id] = p;

/* 房车成长阶段（按已装改件数量） */
export interface RVStage { min: number; name: string; tag: string; }
export const RV_STAGES: RVStage[] = [
  { min: 0,  name: '一副旧车架', tag: '落满灰，等着重新上路' },
  { min: 1,  name: '开始有样子了', tag: '零件一件件装回去' },
  { min: 3,  name: '快能发动了', tag: '再装最后一个就能出发' },
  { min: 5,  name: '老房车复活', tag: '能跑啦，出发去看看世界' },
  { min: 7,  name: '移动的小家', tag: '遮阳棚撑起来，旅行的味道有了' },
  { min: 9,  name: '温馨房车', tag: '彩灯亮起，一路都是家的样子' },
  { min: 11, name: '满分小窝', tag: '这就是路上最暖的小屋' }
];

export function stageOf(owned: Set<string> | string[]): RVStage {
  const s = owned instanceof Set ? owned : new Set(owned);
  let n = 0;
  for (const p of RV_PARTS) if (s.has(p.id)) n++;
  let cur = RV_STAGES[0];
  for (const st of RV_STAGES) if (n >= st.min) cur = st;
  return cur;
}
