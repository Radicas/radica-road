// @ts-nocheck
import { initTraffic, traffic } from '../vehicle/traffic';
import { audio, initAudio } from '../audio/engine';
import { curTune, initMusic, playTune, tunes } from '../audio/radio';
import { state } from '../core/state';

/* ---------- UI ---------- */
export const el = {
  km: document.getElementById('km'),
  fps: document.getElementById('fps'),
  spd: document.getElementById('spd'),
  ring: document.getElementById('ring'),
  bioName: document.getElementById('bioName'),
  bioTag: document.getElementById('bioTag'),
  start: document.getElementById('start'),
  goBtn: document.getElementById('goBtn'),
  toast: document.getElementById('toast'),
  toastT: document.getElementById('toastT'),
  toastS: document.getElementById('toastS'),
  hint: document.getElementById('hint'),
  boostFill: document.getElementById('boostFill'),
  boostWrap: document.getElementById('boostWrap'),
  flash: document.getElementById('flash')
};

export const TOUCH = (() => {
  try { return window.matchMedia('(pointer:coarse)').matches || ('ontouchstart' in window); } catch (e) { return false; }
})();

// 触屏设备：页面根部打标记，CSS 据此显示左右转向按钮、隐藏滑动提示
if (TOUCH){ try { document.documentElement.classList.add('touch'); } catch (e) {} }

export function startGame(){
  if (state.started) return;
  state.started = true;
  initAudio();
  initMusic();
  if (!traffic.length) initTraffic();
  if (!curTune && tunes.length) playTune(0);
  el.start.classList.add('gone');
  try { window.dispatchEvent(new Event('rr-start')); } catch (e) {}
  setTimeout(() => { el.start.style.display = 'none'; }, 1200);
  if (el.hint) setTimeout(() => { el.hint.style.opacity = '0.25'; }, 7000);
  setTimeout(() => { showToast(TOUCH ? '按住 ◀ ▶ 按钮转向' : '← → 或 A D 转向', '车会自己往前开'); }, 1400);
}
el.goBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });
// 整块开场层点哪都能开始
el.start.addEventListener('click', () => startGame());

export function showToast(name, tag){
  el.toastT.textContent = name;
  el.toastS.textContent = tag;
  el.toast.classList.add('on');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.remove('on'), 2600);
}

