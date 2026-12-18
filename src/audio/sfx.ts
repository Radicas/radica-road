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
let lastNear = 0;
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
  } else if (kind === 'heart' && t - lastSfx > 0.06){
    lastSfx = t;
    // 回心：温柔的三连上行铃音 C6-E6-G6
    [1046.5, 1318.5, 1568].forEach((hz, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(hz, t + i * 0.075);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.075, t + i * 0.075 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.075 + 0.42);
      o.connect(g); g.connect(audio.master);
      o.start(t + i * 0.075); o.stop(t + i * 0.075 + 0.45);
    });
  } else if (kind === 'hurt'){
    // 掉心：短促下坠 + 闷响
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(82, t + 0.28);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g); g.connect(audio.master);
    o.start(t); o.stop(t + 0.36);
  } else if (kind === 'near' && t - (lastNear || 0) > 0.12){
    lastNear = t;
    // 擦肩：轻巧的破风“嗖”一下
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(980, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(audio.master);
    o.start(t); o.stop(t + 0.24);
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

// 触屏：手机版只用屏幕右下角的 ◀ ▶ 按钮转向（按住即转，松开即回正，支持双指同时按）
(() => {
  const padL = document.getElementById('padL');
  const padR = document.getElementById('padR');
  if (!padL || !padR) return;
  state.steerX = 0;
  const bind = (btn, key) => {
    let active = null;
    const press = (e) => {
      active = e.pointerId;
      keys[key] = true;
      btn.classList.add('down');
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      if (!state.started) startGame();
      e.preventDefault();
    };
    const release = (e) => {
      if (active !== null && e && e.pointerId !== undefined && e.pointerId !== active) return;
      active = null;
      keys[key] = false;
      btn.classList.remove('down');
    };
    if (window.PointerEvent){
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    } else {
      // 老内核兜底
      btn.addEventListener('touchstart', (e) => { keys[key] = true; btn.classList.add('down'); if (!state.started) startGame(); e.preventDefault(); }, { passive: false });
      const off = () => { keys[key] = false; btn.classList.remove('down'); };
      btn.addEventListener('touchend', off, { passive: true });
      btn.addEventListener('touchcancel', off, { passive: true });
      btn.addEventListener('mousedown', () => { keys[key] = true; btn.classList.add('down'); });
      btn.addEventListener('mouseup', off);
      btn.addEventListener('mouseleave', off);
    }
  };
  bind(padL, 'left');
  bind(padR, 'right');
  // 切后台 / 来电 / 弹层打断时松掉方向，避免车一直偏着开
  const reset = () => {
    keys.left = false; keys.right = false;
    padL.classList.remove('down'); padR.classList.remove('down');
  };
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
})();

// 手机端长按不弹菜单 / 不选中文字
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => e.preventDefault());
document.addEventListener('dragstart', (e) => e.preventDefault());
