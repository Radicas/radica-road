/* =========================================================
   房车改件状态：唯一数据源（加载 / 安装 / 存档 / 订阅）
   零 UI 依赖，可被任何模块安全引用
   ========================================================= */
import { CORE_PARTS, DECOR_PARTS, PART_MAP } from './parts';

const KEY = 'radica_road_rv_v1';
const owned = new Set<string>();
const listeners: Array<(id?: string) => void> = [];
let inited = false;

function load(){
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    const arr = d && Array.isArray(d.parts) ? d.parts : [];
    for (const id of arr) if (PART_MAP[id]) owned.add(id);
  } catch (e) {}
}
function persist(){
  try { localStorage.setItem(KEY, JSON.stringify({ parts: [...owned], v: 1 })); } catch (e) {}
}
function emit(id?: string){
  for (const fn of listeners){ try { fn(id); } catch (e) {} }
}

export function initRVStore(){
  if (inited) return;
  inited = true;
  load();
}
export function hasPart(id: string){ return owned.has(id); }
export function ownedList(){ return [...owned]; }
export function ownedCount(){ return owned.size; }
export function coreCount(){ let n = 0; for (const p of CORE_PARTS) if (owned.has(p.id)) n++; return n; }
export function isBuilt(){ for (const p of CORE_PARTS) if (!owned.has(p.id)) return false; return true; }
export function remainingDecor(){ return DECOR_PARTS.filter(p => !owned.has(p.id)); }

/** 安装一个改件。返回 true 表示这次真的装上了（重复安装返回 false） */
export function installPart(id: string, save = true): boolean {
  const p = PART_MAP[id];
  if (!p || owned.has(id)) return false;
  owned.add(id);
  if (save) persist();
  emit(id);
  return true;
}
export function onRVChange(fn: (id?: string) => void){
  listeners.push(fn);
  return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
}
/** 仅测试用：清空全部改件 */
export function resetRVForTest(){ owned.clear(); try { localStorage.removeItem(KEY); } catch (e) {} emit(); }
