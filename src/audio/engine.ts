// @ts-nocheck
import { state } from '../core/state';
import { el } from '../ui/hud';
import { curTune } from './radio';

/* ---------- 引擎声：WebAudio 实时合成，无外部音频素材 ---------- */
export let audio = null;
export function initAudio(){
  if (audio) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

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

    if (ctx.state === 'suspended') ctx.resume();
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.8);
    audio = { ctx, o1, o2, lp, eGain, nGain, bp, master };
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
  const rev = Math.min(1.15, 0.16 + Math.abs(state.speed) / state.maxSpeed);
  const f = 44 + rev * 118;
  audio.o1.frequency.setTargetAtTime(f, t, 0.07);
  audio.o2.frequency.setTargetAtTime(f * 0.5, t, 0.07);
  audio.lp.frequency.setTargetAtTime(460 + rev * 2300, t, 0.1);
  audio.eGain.gain.setTargetAtTime(0.012 + rev * 0.026, t, 0.12);
  audio.nGain.gain.setTargetAtTime(0.003 + rev * 0.006, t, 0.18);
  audio.bp.frequency.setTargetAtTime(360 + rev * 1500, t, 0.2);
  audio.master.gain.setTargetAtTime(0.9, t, 0.3);
}

