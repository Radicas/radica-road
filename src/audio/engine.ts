// @ts-nocheck
import { state } from '../core/state';
import { curTune } from './radio';

/* =========================================================
   音频底层：引擎声 + 地貌环境声（海浪 / 雪原风 / 荒漠风 /
   花田蜂鸣 / 白天鸟鸣 / 夜晚虫鸣），全部 WebAudio 实时合成
   ========================================================= */
export let audio = null;

/* 环境层目标值（由 game.ts 每帧写入，引擎平滑过渡到目标） */
export const env = { ocean: 0, snow: 0, desert: 0, flower: 0, day: 1, night: 0, green: 1 };
export function setEnv(o){
  if (!o) return;
  for (const k in o) if (k in env && typeof o[k] === 'number' && isFinite(o[k])) env[k] = o[k];
}

/* 白天鸟鸣：几声清亮的小啁啾 */
function chirp(ctx, t){
  const n = 2 + ((Math.random() * 2) | 0);
  for (let i = 0; i < n; i++){
    const t0 = t + i * 0.085 + Math.random() * 0.025;
    const base = 2150 + Math.random() * 900;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(base, t0);
    o.frequency.exponentialRampToValueAtTime(base * (1.28 + Math.random() * 0.2), t0 + 0.045);
    o.frequency.exponentialRampToValueAtTime(base * 0.94, t0 + 0.085);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.026 + Math.random() * 0.012, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);
    o.connect(g); g.connect(audio.master);
    o.start(t0); o.stop(t0 + 0.11);
  }
}

export function initAudio(){
  if (audio) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    /* ---------- 引擎 ---------- */
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.detune.value = -1200;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 4;
    const eGain = ctx.createGain(); eGain.gain.value = 0.03;
    o1.connect(lp); o2.connect(lp); lp.connect(eGain); eGain.connect(master);
    o1.start(); o2.start();

    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    const nGain = ctx.createGain(); nGain.gain.value = 0.006;
    noise.connect(bp); bp.connect(nGain); nGain.connect(master); noise.start();

    /* ---------- 环境声：海浪（海岸椰林） ---------- */
    const oceanSrc = ctx.createBufferSource(); oceanSrc.buffer = buf; oceanSrc.loop = true;
    const oceanLp = ctx.createBiquadFilter(); oceanLp.type = 'lowpass'; oceanLp.frequency.value = 420;
    const oceanVol = ctx.createGain(); oceanVol.gain.value = 0;
    oceanSrc.connect(oceanLp); oceanLp.connect(oceanVol); oceanVol.connect(master); oceanSrc.start();

    /* ---------- 环境声：风（荒漠热风 / 雪原寒风） ---------- */
    const windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
    const windBp = ctx.createBiquadFilter(); windBp.type = 'bandpass'; windBp.frequency.value = 620; windBp.Q.value = 0.7;
    const windVol = ctx.createGain(); windVol.gain.value = 0;
    windSrc.connect(windBp); windBp.connect(windVol); windVol.connect(master); windSrc.start();

    /* ---------- 环境声：雪地沙沙（高频细碎） ---------- */
    const snowSrc = ctx.createBufferSource(); snowSrc.buffer = buf; snowSrc.loop = true;
    const snowHp = ctx.createBiquadFilter(); snowHp.type = 'highpass'; snowHp.frequency.value = 1800;
    const snowLp = ctx.createBiquadFilter(); snowLp.type = 'lowpass'; snowLp.frequency.value = 5200;
    const snowVol = ctx.createGain(); snowVol.gain.value = 0;
    snowSrc.connect(snowHp); snowHp.connect(snowLp); snowLp.connect(snowVol); snowVol.connect(master); snowSrc.start();

    /* ---------- 环境声：花田蜂鸣（低频振翅 + 带通） ---------- */
    const beeOsc = ctx.createOscillator(); beeOsc.type = 'sawtooth'; beeOsc.frequency.value = 186;
    const beeBp = ctx.createBiquadFilter(); beeBp.type = 'bandpass'; beeBp.frequency.value = 430; beeBp.Q.value = 2.2;
    const beeVol = ctx.createGain(); beeVol.gain.value = 0;
    beeOsc.connect(beeBp); beeBp.connect(beeVol); beeVol.connect(master); beeOsc.start();

    /* ---------- 环境声：夜晚虫鸣（4.2kHz 正弦 × 26Hz 方波调幅） ---------- */
    const criOsc = ctx.createOscillator(); criOsc.type = 'sine'; criOsc.frequency.value = 4200;
    const criAm = ctx.createGain(); criAm.gain.value = 0.5;
    const criLfo = ctx.createOscillator(); criLfo.type = 'square'; criLfo.frequency.value = 26;
    const criLfoG = ctx.createGain(); criLfoG.gain.value = 0.5;
    const criVol = ctx.createGain(); criVol.gain.value = 0;
    criLfo.connect(criLfoG); criLfoG.connect(criAm.gain);
    criOsc.connect(criAm); criAm.connect(criVol); criVol.connect(master);
    criOsc.start(); criLfo.start();

    if (ctx.state === 'suspended') ctx.resume();
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.8);
    audio = { ctx, o1, o2, lp, eGain, nGain, bp, master, _nb: buf,
      oceanVol, oceanLp, windVol, windBp, snowVol, beeOsc, beeVol, criVol, criLfo, _nextBird: 0 };
    const wake = () => { if (audio && audio.ctx.state === 'suspended') audio.ctx.resume(); };
    document.addEventListener('pointerdown', wake, { passive: true });
    document.addEventListener('touchstart', wake, { passive: true });
    document.addEventListener('WeixinJSBridgeReady', () => { if (audio) { audio.ctx.resume(); if (curTune) { const pr = curTune.el.play(); if (pr && pr.catch) pr.catch(() => {}); } } }, false);
  } catch (e) { audio = null; }
}

export function updateAudio(){
  if (!audio) return;
  const t = audio.ctx.currentTime;
  if (state.muted){
    audio.master.gain.setTargetAtTime(0.0001, t, 0.15);
    if (curTune && curTune.el && curTune.el.volume > 0.01) curTune.el.volume = 0;
    return;
  }
  const stalled = (state.stalled || 0) > 0;
  const rev = stalled ? 0.06 : Math.min(1.15, 0.16 + Math.abs(state.speed) / state.maxSpeed);
  const f = 44 + rev * 118;
  audio.o1.frequency.setTargetAtTime(f, t, 0.07);
  audio.o2.frequency.setTargetAtTime(f * 0.5, t, 0.07);
  audio.lp.frequency.setTargetAtTime(stalled ? 260 : 460 + rev * 2300, t, 0.1);
  audio.eGain.gain.setTargetAtTime(stalled ? 0.004 : 0.012 + rev * 0.026, t, 0.12);
  audio.nGain.gain.setTargetAtTime(stalled ? 0.001 : 0.003 + rev * 0.006, t, 0.18);
  audio.bp.frequency.setTargetAtTime(stalled ? 200 : 360 + rev * 1500, t, 0.2);
  audio.master.gain.setTargetAtTime(0.9, t, 0.3);

  /* ---------- 环境层平滑混合 ---------- */
  // 海浪：低频噪声 + 约 10 秒一次的涨落
  const wave = 0.55 + 0.45 * Math.sin(t * 0.62) * (0.7 + 0.3 * Math.sin(t * 0.21 + 1.3));
  audio.oceanVol.gain.setTargetAtTime(env.ocean * 0.105 * Math.max(0.05, wave), t, 0.3);
  audio.oceanLp.frequency.setTargetAtTime(300 + 280 * (0.5 + 0.5 * Math.sin(t * 0.62 + 0.8)), t, 0.35);
  // 风：雪原/荒漠；阵风起伏
  const gust = 0.55 + 0.35 * Math.sin(t * 0.37 + 1.1) + 0.16 * Math.sin(t * 1.31);
  audio.windVol.gain.setTargetAtTime((env.snow * 0.042 + env.desert * 0.062) * Math.max(0.1, gust), t, 0.4);
  audio.windBp.frequency.setTargetAtTime(480 + 260 * Math.sin(t * 0.23), t, 0.4);
  // 雪地沙沙
  audio.snowVol.gain.setTargetAtTime(env.snow * Math.max(0, 0.028 + 0.012 * Math.sin(t * 0.9)), t, 0.3);
  // 花田蜂鸣（只在白天、花多时）
  audio.beeOsc.frequency.setTargetAtTime(186 + 14 * Math.sin(t * 11.5), t, 0.03);
  audio.beeVol.gain.setTargetAtTime(env.flower * Math.max(0, Math.min(1, env.day * 1.4 - 0.3)) * 0.021 * (0.6 + 0.4 * Math.sin(t * 1.7)), t, 0.4);
  // 夜晚虫鸣
  audio.criVol.gain.setTargetAtTime(env.night * env.green * 0.012, t, 0.6);
  audio.criLfo.frequency.setTargetAtTime(25 + 2 * Math.sin(t * 0.5), t, 0.3);
  // 白天鸟鸣：随机间隔来几声
  if (env.day > 0.5 && env.green > 0.5 && !state.paused && t > audio._nextBird){
    chirp(audio.ctx, t + 0.05);
    audio._nextBird = t + 0.9 + Math.random() * 2.6;
  }
  if (audio._nextBird < t) audio._nextBird = t + 1.5;
}
