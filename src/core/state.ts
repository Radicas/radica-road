/** 全局可变状态：所有跨模块共享的运行期数据都放这里，只此一份。 */
export interface GameState {
  fovBase: number;
  dist: number;
  speed: number;
  lat: number;
  latVel: number;
  maxSpeed: number;
  camMode: number;
  started: boolean;
  lastBiome: number;
  toastTimer: number;
  fps: number;
  shake: number;
  combo: number;
  bestCombo: number;
  score: number;
  boost: number;
  warpCd: number;
  prevDist: number;
  flashA: number;
  hitCd: number;
  eggT: number;
  muted: boolean;
  nightAmt: number;
  /** 明信片弹出 / 明信片册打开时暂停世界 */
  paused: boolean;
  /** 触屏滑动转向量：-1（左）~ 0（回正）~ 1（右） */
  steerX: number;
  /** 本帧是否正在冲刺（HUD 高亮用） */
  boosting: boolean;
  /** 房车阶段：lobby（未开始）/ garage（修车开场）/ driving（上路） */
  rvPhase: string;
  [extra: string]: any;
}

export const state: GameState = {
  fovBase: 58,
  dist: 0,
  speed: 0,
  lat: 0,
  latVel: 0,
  maxSpeed: 62,
  camMode: 0,
  started: false,
  lastBiome: -1,
  toastTimer: 0,
  fps: 60,
  shake: 0,
  combo: 0, bestCombo: 0, score: 0, boost: 0.4, warpCd: 0, prevDist: 0, flashA: 0, hitCd: 0, eggT: 55, muted: false, nightAmt: 0,
  paused: false, steerX: 0, boosting: false, rvPhase: 'lobby'
};
