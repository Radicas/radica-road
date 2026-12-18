// @ts-nocheck
import { state } from '../core/state';
import { C } from '../core/geom';
import { M } from '../core/materials';
import { keys } from '../vehicle/eggs';
import { audio } from './engine';
import { TUNE_VOL, curTune, fadeVol } from './radio';
import { el, showToast, startGame } from '../ui/hud';
import { canvas } from '../core/refs';

/* ---------- 一次性音效 ---------- */
export let lastSfx = 0;
export function sfx(kind){
  if (!audio || state.muted) return;
  const ctx = audio.ctx, t = ctx.currentTime;
  if (ctx.state === 'suspended') ctx.resume();
  if (kind === 'boost'){
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.42);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(bp); bp.connect(g); g.connect(audio.master);
    o.start(t); o.stop(t + 0.55);
  } else if (kind === 'bump' && t - lastSfx > 0.12){
    lastSfx = t;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(audio.master);
    o.start(t); o.stop(t + 0.26);
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') keys.gas = true;
  if (k === 'KeyS' || k === 'ArrowDown') keys.brake = true;
  if (k === 'KeyA' || k === 'ArrowLeft') keys.left = true;
  if (k === 'KeyD' || k === 'ArrowRight') keys.right = true;
  if (k === 'ShiftLeft' || k === 'ShiftRight') keys.boost = true;
  if (k === 'KeyC'){
    state.camMode = (state.camMode + 1) % 3;
    const names = ['追尾', '座舱', '车头'];
    showToast('视角 · ' + names[state.camMode], '按 C 切换');
  }
  if (k === 'KeyM'){
    state.muted = !state.muted;
    if (curTune && curTune.el) fadeVol(curTune.el, state.muted ? 0 : TUNE_VOL, 220);
    showToast(state.muted ? '静音' : '声音开启', 'M 切换');
  }
  if (k === 'Space' && !state.started){ startGame(); e.preventDefault(); }
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(k)) e.preventDefault();
});
window.addEventListener('keyup', (e) => {
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') keys.gas = false;
  if (k === 'KeyS' || k === 'ArrowDown') keys.brake = false;
  if (k === 'KeyA' || k === 'ArrowLeft') keys.left = false;
  if (k === 'KeyD' || k === 'ArrowRight') keys.right = false;
  if (k === 'ShiftLeft' || k === 'ShiftRight') keys.boost = false;
});

// 触屏：按住屏幕左右滑动来转向（相对按下位置的横向位移），一根手指就够
(() => {
  const dead = () => Math.max(12, window.innerWidth * 0.028);   // 死区
  const full = () => Math.max(54, window.innerWidth * 0.13);    // 打满方向所需的滑动距离
  const apply = (x) => {
    const dx = x - sx0;
    const d = dead(), f = Math.max(full(), d + 12);
    let v = 0;
    if (dx > d) v = Math.min(1, (dx - d) / (f - d));
    else if (dx < -d) v = -Math.min(1, (-dx - d) / (f - d));
    state.steerX = v;
  };
  let pid = null, sx0 = 0;
  const down = (id, x) => {
    if (pid !== null) return;
    pid = id; sx0 = x; state.steerX = 0;
    if (!state.started) startGame();
  };
  const move = (id, x) => { if (id === pid) apply(x); };
  const up = (id) => { if (id === pid){ pid = null; state.steerX = 0; } };

  if (window.PointerEvent){
    canvas.addEventListener('pointerdown', (e) => {
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      down(e.pointerId, e.clientX);
    });
    canvas.addEventListener('pointermove', (e) => move(e.pointerId, e.clientX));
    canvas.addEventListener('pointerup', (e) => up(e.pointerId));
    canvas.addEventListener('pointercancel', (e) => up(e.pointerId));
    canvas.addEventListener('lostpointercapture', (e) => up(e.pointerId));
    // 手指在弹层上抬起 / 被系统打断时，也要松掉方向（否则车会一直偏着开）
    window.addEventListener('pointerup', (e) => up(e.pointerId));
    window.addEventListener('pointercancel', (e) => up(e.pointerId));
  } else {
    // 老内核兜底
    canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (t) down(t.identifier, t.clientX); }, { passive: true });
    canvas.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) move(t.identifier, t.clientX); }, { passive: true });
    canvas.addEventListener('touchend', (e) => { for (const t of e.changedTouches) up(t.identifier); }, { passive: true });
    canvas.addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) up(t.identifier); }, { passive: true });
  }
  window.addEventListener('blur', () => { pid = null; state.steerX = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden){ pid = null; state.steerX = 0; } });
})();

// 手机端长按不弹菜单 / 不选中文字
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => e.preventDefault());
document.addEventListener('dragstart', (e) => e.preventDefault());
