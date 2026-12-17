// @ts-nocheck
import { state } from '../core/state';
import { C } from '../core/geom';
import { M } from '../core/materials';
import { brake, keys } from '../vehicle/eggs';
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

// 触屏
document.querySelectorAll('#touch b').forEach(el => {
  const k = el.dataset.k;
  const map = { left: 'left', right: 'right', gas: 'gas', brake: 'brake' };
  const set = (v) => { keys[map[k]] = v; };
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    el.classList.add('on');
    set(true);
    if (!state.started) startGame();
  });
  const off = () => { el.classList.remove('on'); set(false); };
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('lostpointercapture', off);
});
canvas.addEventListener('pointerdown', () => { if (!state.started) startGame(); });
// 手机端长按不弹菜单 / 不选中文字
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => e.preventDefault());
document.addEventListener('dragstart', (e) => e.preventDefault());

