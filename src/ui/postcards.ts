// @ts-nocheck
/* =========================================================
   明信片：每穿过一片风景（1250m）→ 收到一张风景明信片
   - 12 张集齐；localStorage 存档（明信片 + 最远里程）
   - 明信片册（右上角 ✉ 按钮）可回看已收集的每一张
   ========================================================= */
import { BIOMES } from '../world/biomes';
import { POSTCARD_NOTES } from '../core/notes';
import { state } from '../core/state';
import { showToast } from './hud';
import { sfx } from '../audio/sfx';

const KEY = 'radica_road_save_v1';
export const save = { cards: {}, bestDist: 0 };
let lastWrite = 0;
let allDoneShown = false;

function $(id){ return document.getElementById(id); }
function hex(n){ return '#' + ('000000' + (n >>> 0).toString(16)).slice(-6); }
function fmtDate(ts){
  const d = new Date(ts || Date.now());
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

export function loadSave(){
  try {
    const raw = localStorage.getItem(KEY);
    if (raw){
      const d = JSON.parse(raw);
      if (d && typeof d === 'object'){
        if (d.cards && typeof d.cards === 'object') save.cards = d.cards;
        if (typeof d.bestDist === 'number' && isFinite(d.bestDist)) save.bestDist = d.bestDist;
      }
    }
  } catch (e) {}
}

export function writeSave(){
  try { localStorage.setItem(KEY, JSON.stringify({ cards: save.cards, bestDist: save.bestDist })); } catch (e) {}
}

export function cardCount(){
  let n = 0;
  for (let i = 0; i < BIOMES.length; i++) if (save.cards[i]) n++;
  return n;
}

function refreshHud(){
  const n = cardCount();
  const pc = $('pcCount'); if (pc) pc.textContent = String(n);
  const ac = $('alCount'); if (ac) ac.textContent = String(n);
  const ab = $('alBest'); if (ab) ab.textContent = (save.bestDist / 1000).toFixed(2);
  const ss = $('startSaved');
  if (ss){
    ss.textContent = n > 0
      ? ('已经收集了 ' + n + ' 张明信片 · 最远开到 ' + (save.bestDist / 1000).toFixed(2) + ' km')
      : '';
  }
}

/* ---------- 单张明信片 ---------- */
export function showPostcard(idx, isNew){
  const b = BIOMES[idx];
  if (!b) return;
  sfx('postcard');
  const art = $('pcArt');
  if (art){
    art.style.setProperty('--st', hex(b.skyT));
    art.style.setProperty('--sb', hex(b.skyB));
    art.style.setProperty('--g1', hex(b.g1));
    art.style.setProperty('--g2', hex(b.g2));
  }
  $('pcStamp').textContent = 'NO.' + ('0' + (idx + 1)).slice(-2);
  $('pcName').textContent = b.name;
  $('pcTag').textContent = b.tag;
  $('pcNote').textContent = '「' + (POSTCARD_NOTES[idx] || '') + '」';
  const n = cardCount();
  $('pcMeta').textContent = (isNew ? '新收到一张 · ' : '') +
    '共 ' + BIOMES.length + ' 张 · 已集 ' + n + ' · ' + fmtDate(save.cards[idx]);
  state.paused = true;
  const m = $('postcard');
  m.classList.add('on');
  m.setAttribute('aria-hidden', 'false');
}

export function closePostcard(){
  sfx('page');
  const m = $('postcard');
  m.classList.remove('on');
  m.setAttribute('aria-hidden', 'true');
  if (!$('album').classList.contains('on')) state.paused = false;
  if (!allDoneShown && cardCount() === BIOMES.length){
    allDoneShown = true;
    showToast('十二张明信片，全部集齐啦', '你真棒');
  }
}

/* ---------- 明信片册 ---------- */
export function buildAlbum(){
  const grid = $('alGrid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 0; i < BIOMES.length; i++){
    const b = BIOMES[i];
    const has = !!save.cards[i];
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'mini' + (has ? '' : ' lock');
    cell.dataset.idx = String(i);
    if (has){
      cell.style.background = 'linear-gradient(180deg,' + hex(b.skyT) + ' 0%,' +
        hex(b.skyB) + ' 52%,' + hex(b.g1) + ' 53%,' + hex(b.g2) + ' 100%)';
      const nm = document.createElement('b'); nm.textContent = b.name;
      const tg = document.createElement('span'); tg.textContent = b.tag;
      cell.appendChild(nm); cell.appendChild(tg);
      cell.addEventListener('click', (e) => { e.stopPropagation(); showPostcard(i, false); });
    } else {
      cell.textContent = '？';
      cell.setAttribute('aria-label', '还没收集到');
    }
    grid.appendChild(cell);
  }
}

export function openAlbum(){
  sfx('page');
  refreshHud();
  buildAlbum();
  state.paused = true;
  const m = $('album');
  m.classList.add('on');
  m.setAttribute('aria-hidden', 'false');
}

export function closeAlbum(){
  sfx('page');
  const m = $('album');
  m.classList.remove('on');
  m.setAttribute('aria-hidden', 'true');
  if (!$('postcard').classList.contains('on')) state.paused = false;
}

/* ---------- 收集 ---------- */
export function awardBiome(biomeIdx){
  const n = BIOMES.length;
  const idx = ((biomeIdx % n) + n) % n;
  if (save.cards[idx]) return false;
  save.cards[idx] = Date.now();
  writeSave();
  refreshHud();
  showPostcard(idx, true);
  return true;
}

/* 最远里程：每帧调用，节流写盘 */
export function noteDist(d){
  if (d > save.bestDist) save.bestDist = d;
  const now = performance.now();
  if (now - lastWrite > 8000){ lastWrite = now; writeSave(); }
}

export function initPostcards(){
  loadSave();
  refreshHud();
  const albBtn = $('albumBtn');
  if (albBtn) albBtn.addEventListener('click', (e) => { e.stopPropagation(); openAlbum(); });
  const pcClose = $('pcClose');
  if (pcClose) pcClose.addEventListener('click', (e) => { e.stopPropagation(); closePostcard(); });
  const alClose = $('alClose');
  if (alClose) alClose.addEventListener('click', (e) => { e.stopPropagation(); closeAlbum(); });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'Enter'){
      const pcOn = $('postcard').classList.contains('on');
      const alOn = $('album').classList.contains('on');
      if (pcOn){ closePostcard(); e.preventDefault(); }
      else if (alOn){ closeAlbum(); e.preventDefault(); }
    }
  });
  window.addEventListener('pagehide', writeSave);
  window.addEventListener('beforeunload', writeSave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); });
}