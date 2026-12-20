// @ts-nocheck
import { state } from '../core/state';
import { keys } from '../vehicle/eggs';
import { audio, env } from './engine';
import { TUNE_VOL, curTune, fadeVol } from './radio';
import { showToast, startGame } from '../ui/hud';
import { canvas } from '../core/refs';

/* =========================================================
   一次性音效（全部 WebAudio 合成，无外部音频素材）
   boost / bump / hurt / crash / heart / near / stall / ignite /
   biome / postcard / page / click / ufo / superman / rider /
   witch / runner / meteor / aurora / moon / flock
   ========================================================= */
export let lastSfx = 0;
let lastNear = 0;
const lastKind = {};

/* 单音：指数滑音包络 */
function atone(ctx, o){
  const t0 = ctx.currentTime + (o.delay || 0);
  const dur = o.dur || 0.25;
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(Math.max(1, o.f0 || 440), t0);
  if (o.f1 != null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + dur);
  const g = ctx.createGain();
  const vol = o.vol == null ? 0.07 : o.vol;
  const atk = Math.min(o.attack || 0.012, dur * 0.5);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + atk);
  if (o.hold) g.gain.setValueAtTime(Math.max(0.0002, vol), t0 + Math.min(dur * 0.7, atk + o.hold));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(audio.master);
  osc.start(t0); osc.stop(t0 + dur + 0.06);
  return { osc, g, t0 };
}
/* 噪声：带通/高通扫频包络 */
function anoise(ctx, o){
  const t0 = ctx.currentTime + (o.delay || 0);
  const dur = o.dur || 0.2;
  const src = ctx.createBufferSource();
  src.buffer = audio._nb; src.loop = true;
  const fl = ctx.createBiquadFilter();
  fl.type = o.type || 'bandpass';
  fl.Q.value = o.q == null ? 1 : o.q;
  fl.frequency.setValueAtTime(Math.max(30, o.f0 || 1200), t0);
  if (o.f1 != null) fl.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + dur);
  const g = ctx.createGain();
  const vol = o.vol == null ? 0.08 : o.vol;
  const atk = Math.min(o.attack || 0.012, dur * 0.45);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(fl); fl.connect(g); g.connect(audio.master);
  src.start(t0); src.stop(t0 + dur + 0.06);
  return { src, fl, g, t0 };
}
/* 同种音效节流：返回 ctx 或 null */
function gate(kind, gap){
  if (!audio) return null;
  const ctx = audio.ctx, t = ctx.currentTime;
  if (lastKind[kind] != null && t - lastKind[kind] < gap) return null;
  lastKind[kind] = t;
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
/* 长包络（渐入-保持-渐出），用于氛围类柔音 */
function pad(ctx, o){
  const t0 = ctx.currentTime + (o.delay || 0);
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 != null) osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + (o.dur || 4));
  if (o.detune) osc.detune.value = o.detune;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(o.vol || 0.03, t0 + (o.rise || 1.5));
  g.gain.setValueAtTime(o.vol || 0.03, t0 + (o.holdAt || (o.dur || 4) * 0.6));
  g.gain.linearRampToValueAtTime(0.0001, t0 + (o.dur || 4));
  osc.connect(g); g.connect(audio.master);
  osc.start(t0); osc.stop(t0 + (o.dur || 4) + 0.1);
}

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
    atone(ctx, { type: 'sine', f0: 90, f1: 38, dur: 0.2, vol: 0.09 });
  } else if (kind === 'hurt'){
    // 掉心：短促下坠
    atone(ctx, { type: 'triangle', f0: 330, f1: 82, dur: 0.33, vol: 0.15 });
  } else if (kind === 'crash'){
    // 撞车金属碰擦：闷响 + 不谐和金属泛音 + 尖锐噪声擦刮
    const c = gate('crash', 0.06); if (!c) return;
    atone(c, { type: 'sine', f0: 130, f1: 42, dur: 0.24, vol: 0.17, attack: 0.006 });
    [560, 830, 1240, 1870, 2590].forEach((hz, i) => {
      atone(c, { type: 'square', f0: hz * 1.03, f1: hz * 0.94, dur: 0.15 + i * 0.045, vol: 0.030 - i * 0.004, delay: i * 0.005, attack: 0.004 });
    });
    anoise(c, { f0: 3200, f1: 1400, dur: 0.16, vol: 0.13, q: 1.1 });
    anoise(c, { type: 'highpass', f0: 1800, dur: 0.07, vol: 0.08 });
  } else if (kind === 'heart' && t - lastSfx > 0.06){
    lastSfx = t;
    // 回心：温柔的三连上行铃音 C6-E6-G6
    [1046.5, 1318.5, 1568].forEach((hz, i) => atone(ctx, { type: 'sine', f0: hz, dur: 0.42, vol: 0.075, delay: i * 0.075, attack: 0.02 }));
  } else if (kind === 'near' && t - lastNear > 0.12){
    lastNear = t;
    // 擦肩：轻巧的破风“嗖”
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(980, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(audio.master);
    o.start(t); o.stop(t + 0.24);
  } else if (kind === 'stall'){
    // 抛锚熄火：引擎走音下坠 + 断续抖动 + 泄气
    const c = gate('stall', 0.8); if (!c) return;
    atone(c, { type: 'sawtooth', f0: 165, f1: 24, dur: 1.2, vol: 0.11, attack: 0.02 });
    atone(c, { type: 'square', f0: 82, f1: 16, dur: 1.2, vol: 0.05, attack: 0.02 });
    anoise(c, { type: 'lowpass', f0: 600, f1: 120, dur: 1.1, vol: 0.07, q: 0.8 });
    for (let i = 0; i < 3; i++) anoise(c, { f0: 300, f1: 160, dur: 0.06, vol: 0.06, delay: 0.22 + i * 0.22 });
  } else if (kind === 'ignite'){
    // 重新出发：打火三次 + 轰的一下启动
    const c = gate('ignite', 0.8); if (!c) return;
    for (let i = 0; i < 3; i++){
      atone(c, { type: 'square', f0: 56 + i * 4, f1: 68 + i * 4, dur: 0.09, vol: 0.085, delay: i * 0.13, attack: 0.008 });
      anoise(c, { f0: 520, dur: 0.07, vol: 0.05, delay: i * 0.13 });
    }
    atone(c, { type: 'sawtooth', f0: 68, f1: 245, dur: 0.55, vol: 0.085, delay: 0.40, attack: 0.05 });
    anoise(c, { f0: 480, f1: 1500, dur: 0.6, vol: 0.06, delay: 0.40, q: 0.8 });
  } else if (kind === 'biome'){
    // 跨入新地貌：两声清透的玻璃风铃
    const c = gate('biome', 0.4); if (!c) return;
    atone(c, { type: 'sine', f0: 880, dur: 1.1, vol: 0.05, attack: 0.015 });
    atone(c, { type: 'sine', f0: 1318.5, dur: 1.25, vol: 0.045, delay: 0.13, attack: 0.015 });
    atone(c, { type: 'sine', f0: 1760, dur: 0.95, vol: 0.022, delay: 0.27, attack: 0.015 });
  } else if (kind === 'postcard'){
    // 收到明信片：翻纸“唰” + 邮戳“叮”
    const c = gate('postcard', 0.15); if (!c) return;
    anoise(c, { f0: 2400, f1: 700, dur: 0.16, vol: 0.08, q: 0.9 });
    atone(c, { type: 'sine', f0: 1318.5, dur: 0.7, vol: 0.06, delay: 0.09, attack: 0.01 });
    atone(c, { type: 'sine', f0: 1760, dur: 0.75, vol: 0.04, delay: 0.16, attack: 0.01 });
  } else if (kind === 'page'){
    // 明信片册翻页 / 开合：轻纸响
    const c = gate('page', 0.06); if (!c) return;
    anoise(c, { f0: 1900, f1: 900, dur: 0.12, vol: 0.05, q: 0.8 });
    anoise(c, { f0: 1300, f1: 700, dur: 0.09, vol: 0.03, delay: 0.045, q: 0.8 });
  } else if (kind === 'click'){
    // 开始上路按钮：清脆确认
    const c = gate('click', 0.1); if (!c) return;
    atone(c, { type: 'sine', f0: 660, f1: 990, dur: 0.12, vol: 0.075, attack: 0.006 });
    anoise(c, { f0: 1600, dur: 0.04, vol: 0.04 });
  } else if (kind === 'ufo'){
    // 飞碟：特雷门琴式电子嗡鸣由远及近
    const c = gate('ufo', 1); if (!c) return;
    const mk = (hz, vol, det) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hz;
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 5.2 + det;
      const lg = c.createGain(); lg.gain.value = 42;
      lfo.connect(lg); lg.connect(o.frequency);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.55);
      g.gain.setValueAtTime(vol, t + 1.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.7);
      o.connect(g); g.connect(audio.master);
      o.start(t); lfo.start(t); o.stop(t + 2.75); lfo.stop(t + 2.75);
    };
    mk(320, 0.05, 0); mk(485, 0.028, 0.5);
    pad(c, { type: 'sine', f0: 88, vol: 0.035, rise: 0.5, dur: 2.6, holdAt: 1.7 });
  } else if (kind === 'superman'){
    // 超人飞过：破空呼啸 + 一记轻声爆
    const c = gate('superman', 1); if (!c) return;
    anoise(c, { f0: 320, f1: 2500, dur: 0.7, vol: 0.10, q: 1.4, attack: 0.18 });
    anoise(c, { f0: 2500, f1: 380, dur: 0.85, vol: 0.13, delay: 0.55, q: 1.2, attack: 0.02 });
    atone(c, { type: 'sine', f0: 98, f1: 36, dur: 0.34, vol: 0.16, delay: 0.55, attack: 0.01 });
  } else if (kind === 'rider'){
    // 假面骑士摩托：由远及近的引擎轰鸣 + 呼啸
    const c = gate('rider', 1); if (!c) return;
    const mk = (det, vol) => {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(62 + det, t);
      o.frequency.exponentialRampToValueAtTime(168 + det * 2, t + 0.75);
      o.frequency.exponentialRampToValueAtTime(92 + det, t + 1.9);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t);
      lp.frequency.exponentialRampToValueAtTime(1100, t + 0.8);
      lp.frequency.exponentialRampToValueAtTime(380, t + 1.9);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.75);
      g.gain.exponentialRampToValueAtTime(vol * 0.55, t + 1.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
      o.connect(lp); lp.connect(g); g.connect(audio.master);
      o.start(t); o.stop(t + 2.05);
    };
    mk(0, 0.065); mk(7, 0.038);
    anoise(c, { f0: 520, f1: 1200, dur: 1.8, vol: 0.055, q: 0.8, attack: 0.7 });
  } else if (kind === 'witch'){
    // 女巫：风声 + 一溜细碎铃铛
    const c = gate('witch', 1); if (!c) return;
    anoise(c, { f0: 500, f1: 1600, dur: 0.9, vol: 0.045, q: 1.2, attack: 0.35 });
    anoise(c, { f0: 1600, f1: 520, dur: 0.8, vol: 0.04, delay: 0.8, q: 1.2, attack: 0.05 });
    const notes = [2637, 3136, 2349, 3520, 2794, 3136];
    notes.forEach((hz, i) => atone(c, { type: 'sine', f0: hz, dur: 0.34, vol: 0.024, delay: 0.12 + i * 0.15 + Math.random() * 0.03, attack: 0.008 }));
  } else if (kind === 'runner'){
    // 马拉松选手：轻快的脚步“哒哒哒”
    const c = gate('runner', 1); if (!c) return;
    for (let i = 0; i < 12; i++) anoise(c, { f0: i % 2 ? 880 : 720, f1: 520, dur: 0.045, vol: 0.036, delay: 0.1 + i * 0.115, q: 1.4, attack: 0.005 });
    anoise(c, { f0: 420, dur: 1.4, vol: 0.022, q: 0.7, attack: 0.4 });
  } else if (kind === 'meteor'){
    // 流星雨：一串由高到低的下坠星屑
    const c = gate('meteor', 1); if (!c) return;
    [2637, 2349, 2093, 1760, 1568, 1318, 1174].forEach((hz, i) => atone(c, { type: 'sine', f0: hz, dur: 0.42, vol: 0.024, delay: i * 0.11, attack: 0.006 }));
    anoise(c, { f0: 4200, f1: 1200, dur: 1.4, vol: 0.035, q: 1.5, attack: 0.5 });
  } else if (kind === 'aurora'){
    // 极光：缓慢漂浮的和声光带
    const c = gate('aurora', 1); if (!c) return;
    [220, 277.2, 329.6, 440, 554.4].forEach((hz, i) => pad(c, { type: 'sine', f0: hz, vol: 0.026 - i * 0.002, rise: 2.2, dur: 5.6, holdAt: 3.4, detune: (i - 2) * 4 }));
    pad(c, { type: 'triangle', f0: 110, vol: 0.018, rise: 2.6, dur: 5.2, holdAt: 3.2 });
  } else if (kind === 'moon'){
    // 巨月：低沉温暖的潮汐长音
    const c = gate('moon', 1); if (!c) return;
    pad(c, { type: 'sine', f0: 55, vol: 0.075, rise: 1.8, dur: 4.6, holdAt: 2.8 });
    pad(c, { type: 'sine', f0: 82.4, vol: 0.048, rise: 2.0, dur: 4.6, holdAt: 2.8 });
    pad(c, { type: 'triangle', f0: 164.8, vol: 0.016, rise: 2.4, dur: 4.2, holdAt: 2.6 });
  } else if (kind === 'part'){
    // 捡到并装上房车改件：温柔的上行三连音 + 一点亮晶晶
    const c = gate('part', 0.12); if (!c) return;
    atone(c, { type: 'sine', f0: 784, dur: 0.30, vol: 0.06, attack: 0.012 });
    atone(c, { type: 'sine', f0: 1046.5, dur: 0.34, vol: 0.055, delay: 0.085, attack: 0.012 });
    atone(c, { type: 'sine', f0: 1568, dur: 0.42, vol: 0.036, delay: 0.17, attack: 0.012 });
    anoise(c, { f0: 3200, f1: 5200, dur: 0.18, vol: 0.028, delay: 0.12, q: 1.6 });
  } else if (kind === 'flock'){
    // 鸟群迁徙：扑翅声 + 此起彼伏的鸟叫
    const c = gate('flock', 1); if (!c) return;
    for (let i = 0; i < 9; i++) anoise(c, { f0: 460 + (i % 2) * 120, dur: 0.09, vol: 0.035, delay: 0.1 + i * 0.13, q: 0.9, attack: 0.02 });
    for (let i = 0; i < 6; i++){
      const b = 2500 + Math.random() * 1000, d = 0.15 + i * 0.22 + Math.random() * 0.08;
      atone(c, { type: 'sine', f0: b, f1: b * 1.25, dur: 0.07, vol: 0.03, delay: d, attack: 0.01 });
      atone(c, { type: 'sine', f0: b * 1.25, f1: b * 0.92, dur: 0.08, vol: 0.026, delay: d + 0.075, attack: 0.01 });
    }
  }
}

/* 其它模块（不便于直接 import sfx 的地方）通过事件触发音效 */
window.addEventListener('rr-sfx', (e) => { try { sfx(e.detail); } catch (err) {} });
window.addEventListener('rr-start', () => { try { sfx('click'); } catch (err) {} });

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

/* 调试导出：window.__audio */
if (typeof window !== 'undefined'){
  window.__audio = { sfx, env, get audio(){ return audio; }, lastKind };
}
