// @ts-nocheck
import * as THREE from 'three';
import { flatShading } from '../vehicle/traffic';
import { canvas, renderer } from './refs';
import { traffic } from '../vehicle/traffic';

/* =========================================================
   5. 共享材质
   ========================================================= */
export const roadTex = (() => {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = '#3a3e44'; g.fillRect(0, 0, 256, 512);
  // 沥青颗粒
  for (let i = 0; i < 5200; i++){
    const v = 40 + Math.random() * 40;
    g.fillStyle = `rgba(${v},${v + 3},${v + 6},${0.05 + Math.random() * 0.12})`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }
  // 两侧白实线
  g.fillStyle = 'rgba(226,232,236,.88)';
  g.fillRect(9, 0, 5, 512);
  g.fillRect(242, 0, 5, 512);
  // 中间黄虚线（虚线 4m，间隔 4m；整图 8m）
  g.fillStyle = 'rgba(232,190,72,.92)';
  g.fillRect(125, 0, 6, 236);
  // 路面中间轻微磨损
  g.fillStyle = 'rgba(255,255,255,.045)';
  g.fillRect(40, 0, 176, 512);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

export const M = {
  road:  new THREE.MeshLambertMaterial({ map: roadTex }),
  terra: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  props: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
};

