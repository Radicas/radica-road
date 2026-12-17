// @ts-nocheck
import { state } from '../core/state';
import { transparent } from '../world/sky';
import { transparent } from '../fx/wonders';
import { audio, initAudio } from './engine';
import { el, showToast } from '../ui/hud';
import { sky } from '../world/sky';

/* ---------- 车载音乐：内置在线电台 + 你自己的歌 ---------- */
export const RADIO = [
  { name: 'Apple Cider', by: '乡村木吉他 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/Ks6Ibc0phoN7epx3cCfclHx4ntb' },
  { name: 'Snowland Town', by: '雪国小镇 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/P1xzbKkeoo59Y5xnoi2c7KPWnMb' },
  { name: 'Pleasant Creek', by: '小溪 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/GEiUb3UD5omflQxc8u6chYcrnxf' },
  { name: 'Autumn Forest', by: '秋日森林 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/Eozsb48YSoBkx8xA8t2c7oUinzh' },
  { name: 'Sunset Plains', by: '日落平原 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/JMPEb3LsMo8H9PxCrN6crvZingh' },
  { name: 'Little Town', by: '小镇 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/JNRWbnxkXoUaBLxEeyzczz64ngc' },
  { name: 'Peaceful Place', by: '宁静之地 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/S5Nub8ounoK2Mex5CArcUZ7BnQe' },
  { name: 'November Snow', by: '十一月雪 · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/TiXcbazZ1osDkjx19ayc6Lq0nff' },
  { name: 'The Road We Used to Travel', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/ExfjbfcUHorgf5xOBfLcocuWnof' },
  { name: 'Time', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/VurAbdqXxoq8PLxsfZAcH0LMn0d' },
  { name: 'Dreaming of You', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/FXTDb81MVoxl59xM5VDcV2rxndc' },
  { name: 'Down the River', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/Qa42bFRLCokj5Vxg3JMcvGY6nRg' },
  { name: 'The Wind', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/C7oTbFDzroDDhYxlNYwcc5dXnfy' },
  { name: 'Field of Dreams', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/TK9ybQqMFo3GYIxDlqYcJG1mnoc' },
  { name: 'First Snow', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/IJ8gbNNHToRpS3xYNw8cTC8DnZf' },
  { name: 'Calm Piano', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/N218b6WXaolYTKx2otpcMDNKnvg' },
  { name: 'Remember This Shadow', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/OiUcbT6Cuo0rcQxVIJ3cNh9bnWg' },
  { name: 'End of the Trip', by: 'Komiku · CC0', url: 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/Ivfdb8gjfo3wCgx2DwjcgY1vn1J' }
];
export let tunes = [], tuneIdx = -1, curTune = null, tuneStartAt = 0, tuneAuto = true, tuneUI = false;

export function initMusic(){
  if (tuneUI) return;
  tuneUI = true;
  const st = document.createElement('style');
  st.textContent = '#musBar{position:fixed;left:14px;top:132px;display:flex;flex-direction:column;gap:8px;z-index:24}' +
    '#musBar button{width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.26);' +
    'background:rgba(12,16,24,.42);color:#dbe6f4;font:600 12px/1 ui-sans-serif,system-ui;cursor:pointer;' +
    'display:flex;align-items:center;justify-content:center;backdrop-filter:blur(7px);' +
    '-webkit-tap-highlight-color:transparent;transition:.18s}' +
    '#musBar button:hover{background:rgba(34,46,64,.72);border-color:rgba(255,255,255,.52)}' +
    '#musBar button.off{opacity:.35}' +
    '@media (pointer:coarse){#musBar{top:auto;bottom:calc(150px + env(safe-area-inset-bottom));left:12px}' +
    '#musBar button{width:40px;height:40px}}';
  document.head.appendChild(st);

  const bar = document.createElement('div');
  bar.id = 'musBar';
  const bAdd = document.createElement('button'); bAdd.textContent = '+'; bAdd.title = '添加本地歌曲';
  const bPlay = document.createElement('button'); bPlay.innerHTML = '&#9654;'; bPlay.title = '播放 / 暂停';
  const bNext = document.createElement('button'); bNext.innerHTML = '&#9654;&#9654;'; bNext.title = '下一首';
  const bAuto = document.createElement('button'); bAuto.textContent = 'A'; bAuto.title = '随风景自动切歌';
  bar.appendChild(bAdd); bar.appendChild(bPlay); bar.appendChild(bNext); bar.appendChild(bAuto);
  document.body.appendChild(bar);

  const picker = document.createElement('input');
  picker.type = 'file'; picker.accept = 'audio/*'; picker.multiple = true;
  picker.style.display = 'none';
  document.body.appendChild(picker);

  bAdd.addEventListener('click', (e) => { e.stopPropagation(); picker.click(); });
  bPlay.addEventListener('click', (e) => {
    e.stopPropagation();
    if (audio && audio.ctx.state === 'suspended') audio.ctx.resume();
    if (!curTune) { playTune(0); return; }
    if (curTune.el.paused){ const pr = curTune.el.play(); if (pr && pr.catch) pr.catch(() => {}); fadeVol(curTune.el, state.muted ? 0 : TUNE_VOL, 300); showToast(curTune.name, 'PLAYING'); }
    else { curTune.el.pause(); showToast('已暂停', 'MUSIC'); }
  });
  bNext.addEventListener('click', (e) => { e.stopPropagation(); if (tunes.length) playTune(tuneIdx + 1); });
  bAuto.addEventListener('click', (e) => {
    e.stopPropagation();
    tuneAuto = !tuneAuto;
    bAuto.classList.toggle('off', !tuneAuto);
    showToast(tuneAuto ? '随风景自动切歌' : '手动切歌', 'MUSIC');
  });
  picker.addEventListener('change', () => { addTunes(picker.files); picker.value = ''; });

  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) addTunes(e.dataTransfer.files);
  });

  if (!tunes.length) for (const r of RADIO) tunes.push({ name: r.name, by: r.by, url: r.url, el: null, g: null, ok: true });
  bNext.classList.add('off');
  setInterval(() => {
    bNext.classList.toggle('off', !tunes.length);
    bAdd.classList.toggle('off', false);
  }, 900);
  window.__musBar = { bAdd, bPlay, bNext, bAuto, picker };
}

export function addTunes(files){
  if (!files || !files.length) return;
  let added = 0;
  for (const f of files){
    if (!f.type || f.type.indexOf('audio') !== 0) continue;
    tunes.push({ name: (f.name || 'track').replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f), el: null, g: null, ok: true });
    added++;
  }
  if (!added) return;
  if (tuneIdx < 0) playTune(0);
  else showToast('已加入歌单', added + ' 首 · 共 ' + tunes.length + ' 首');
}

export const TUNE_VOL = 0.55;
export function fadeVol(el, to, ms){
  if (!el) return;
  cancelAnimationFrame(el._fr || 0);
  const t0 = performance.now(), from = el.volume;
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) el._fr = requestAnimationFrame(step);
  };
  step();
}

export function playTune(i){
  if (!audio) initAudio();
  if (!tunes.length) return;
  const n = tunes.length;
  i = ((i % n) + n) % n;
  tuneIdx = i;
  const t = tunes[i];

  if (!t.el){
    const el2 = new Audio();
    /* 不再接 WebAudio：元素直连输出，绕开跨域媒体接入 WebAudio 会静音的问题 */
    el2.preload = 'auto';
    el2.src = t.url;
    el2.volume = 0;
    el2.setAttribute('playsinline', '');
    el2.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9px;top:-9px';
    document.body.appendChild(el2);
    el2.addEventListener('ended', () => { playTune(tuneIdx + 1); });
    t.el = el2;
    t.ok = true;
  }

  if (curTune && curTune !== t){
    const ct = curTune;
    fadeVol(ct.el, 0, 420);
    setTimeout(() => { try { ct.el.pause(); } catch (e) {} }, 460);
  }

  curTune = t;
  try { t.el.currentTime = 0; } catch (e) {}
  const p = t.el.play();
  if (p && p.catch) p.catch(() => {
    showToast('点一下屏幕就有音乐了', 'MUSIC');
    const un = () => {
      document.removeEventListener('pointerdown', un, true);
      document.removeEventListener('touchstart', un, true);
      const q = t.el.play(); if (q && q.catch) q.catch(() => {});
    };
    document.addEventListener('pointerdown', un, true);
    document.addEventListener('touchstart', un, true);
  });
  tuneStartAt = performance.now() / 1000;
  fadeVol(t.el, state.muted ? 0 : TUNE_VOL, 800);
  showToast(t.name, t.by || 'NOW PLAYING');
  clearTimeout(playTune._chk);
  playTune._chk = setTimeout(() => {
    if (curTune !== t) return;
    if (t.el.paused || t.el.currentTime < 0.35){
      const pr = t.el.play(); if (pr && pr.catch) pr.catch(() => {});
      setTimeout(() => {
        if (curTune === t && (t.el.paused || t.el.currentTime < 0.35)){
          const why = t.el.error ? ('code ' + t.el.error.code) : ('rs ' + t.el.readyState + ' ' + (t.el.paused ? 'paused' : 'stalled'));
          showToast('音乐没加载出来 · ' + why, 'MUSIC');
        }
      }, 2500);
    }
  }, 4200);
  prefetchNext();
}

/* 播放 8 秒后悄悄预取下一首，切歌不用等 */
export let pfTimer = null;
export function prefetchNext(){
  clearTimeout(pfTimer);
  pfTimer = setTimeout(() => {
    if (!tunes.length) return;
    const nx = tunes[(tuneIdx + 1) % tunes.length];
    if (!nx || nx.warm) return;
    const a = new Audio();
    a.crossOrigin = 'anonymous';
    a.preload = 'auto';
    a.src = nx.url;
    nx.warm = a;
  }, 8000);
}

/* 进入新地貌：电台换台 */
export function onBiome(){
  if (!tuneAuto || !tunes.length || !curTune) return;
  if (performance.now() / 1000 - tuneStartAt < 40) return;
  playTune(tuneIdx + 1, true);
}

