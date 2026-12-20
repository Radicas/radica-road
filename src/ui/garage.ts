// @ts-nocheck
/* =========================================================
   修车开场（车库）
   - 点零件 → installPart → 车上真实长出来
   - 装齐 CORE_PARTS → 点火 → 交给 hud.startGame() 正式上路
   只依赖 store/parts/sfx/hud，不反向被 hud import（用事件接线）
   ========================================================= */
import { CORE_PARTS, stageOf } from '../rv/parts';
import { hasPart, installPart, isBuilt, onRVChange, coreCount, ownedList } from '../rv/store';
import { state } from '../core/state';
import { sfx } from '../audio/sfx';
import { initAudio } from '../audio/engine';
import { initMusic, curTune, tunes, playTune } from '../audio/radio';
import { startGame } from './hud';

let opened = false, finishing = false, wired = false;
const $ = (id) => document.getElementById(id);

function render(){
  const list = $('garList');
  if (!list) return;
  // 首次渲染生成按钮；之后只更新状态（避免闪烁）
  if (!list.children.length){
    for (const p of CORE_PARTS){
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gar-item';
      b.dataset.part = p.id;
      b.innerHTML = '<span class="gi">' + p.icon + '</span><span class="gn">' + p.name + '</span><span class="gt">' + p.tag + '</span><span class="gk">✓</span>';
      list.appendChild(b);
    }
  }
  for (const p of CORE_PARTS){
    const b = list.querySelector('button[data-part="' + p.id + '"]');
    if (!b) continue;
    const has = hasPart(p.id);
    b.classList.toggle('on', has);
    b.disabled = has || finishing;
  }
  const prog = $('garProg'); if (prog) prog.textContent = String(coreCount());
  const hint = $('garHint');
  if (hint){
    hint.textContent = finishing ? '拧钥匙，发动！'
      : isBuilt() ? '都装好了，准备出发'
      : '装齐 5 个零件，就能发动上路 · 还差 ' + (CORE_PARTS.length - coreCount()) + ' 件';
  }
}

function tap(id){
  if (finishing || hasPart(id)) return;
  if (installPart(id)){
    sfx('click');
    render();
    if (isBuilt()){
      finishing = true;
      render();
      setTimeout(finish, 700);
    }
  }
}

function finish(){
  const g = $('garage');
  if (g){ g.classList.remove('on'); g.setAttribute('aria-hidden', 'true'); }
  document.documentElement.classList.remove('garage-open');
  state.rvPhase = 'driving';
  state.orbit = null;
  sfx('ignite');
  startGame();
}

export function openGarage(){
  if (opened) return;
  opened = true; finishing = false;
  state.rvPhase = 'garage';
  state.paused = false;
  try {
    initAudio();
    initMusic();
    if (!curTune && tunes.length) playTune(0);
  } catch (e) {}
  const st = $('start'); if (st) st.classList.add('gone');
  document.documentElement.classList.add('garage-open');
  const g = $('garage');
  if (g){ g.classList.add('on'); g.setAttribute('aria-hidden', 'false'); }
  render();
}

export function initGarage(){
  if (wired) return;
  wired = true;
  window.addEventListener('rr-open-garage', openGarage);
  const list = $('garList');
  if (list) list.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button[data-part]') : null;
    if (b) tap(b.dataset.part);
  });
  onRVChange(() => { if (opened) render(); });
  render();
}

export function garageOpened(){ return opened; }
export function garageFinishing(){ return finishing; }
