// @ts-nocheck
import { Builder, TPL, mat } from '../core/geom';
import { SUN_DIR } from './lights';
import { scene } from '../core/refs';
import { clamp, mulberry32 } from '../core/util';
import { traffic } from '../vehicle/traffic';
import * as THREE from 'three';

/* ---------- 天空 ---------- */
export const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    uTop: { value: new THREE.Color(0x6fb4f0) },
    uBot: { value: new THREE.Color(0xd2e9fb) },
    uSun: { value: SUN_DIR.clone() },
    uSunCol: { value: new THREE.Color(0xfff4d6) }
  },
  vertexShader: `
    varying vec3 vDir;
    void main(){
      vDir = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vDir;
    uniform vec3 uTop; uniform vec3 uBot; uniform vec3 uSun; uniform vec3 uSunCol;
    void main(){
      vec3 d = normalize(vDir);
      float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
      float t = smoothstep(0.495, 0.78, h);
      vec3 c = mix(uBot, uTop, t);
      float s = max(dot(d, normalize(uSun)), 0.0);
      c += uSunCol * (pow(s, 420.0) * 2.2 + pow(s, 14.0) * 0.20);
      gl_FragColor = vec4(c, 1.0);
    }`,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1900, 24, 16), skyMat);
sky.frustumCulled = false;
scene.add(sky);

/* ---------- 海水 ---------- */
export const waterMat = new THREE.MeshLambertMaterial({ color: 0x3f8fb8, transparent: true, opacity: 0 });
export const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.y = -1.2;
water.frustumCulled = false;
scene.add(water);

/* ---------- 云 ---------- */
export const CLOUD_M = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.93 });
export const cloudGroup = new THREE.Group();
cloudGroup.frustumCulled = false;
(() => {
  const b = new Builder();
  const cTop = new THREE.Color(0xffffff), cMid = new THREE.Color(0xf1f7ff), cBot = new THREE.Color(0xd3e3f3);
  const rng = mulberry32(99173);
  for (let i = 0; i < 30; i++){
    const a = rng() * Math.PI * 2, r = 420 + rng() * 900;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const cy = 145 + rng() * 205;
    const W = 105 + rng() * 130;                // 云团总宽
    const A = rng() * Math.PI * 2;
    const ca = Math.cos(A), sa = Math.sin(A);
    const put = (u, y, v, sc, sq, col) => {
      b.add(TPL.ico1,
        mat(cx + u * ca - v * sa, cy + y, cz + u * sa + v * ca,
            rng() * 6.28, sc * 1.22, sc * sq, sc * 0.86),
        col, 0.035);
    };
    // 云底：一排偏平的小云团，蓝灰色，压出水平底边
    const nb = 4 + Math.floor(rng() * 2);
    for (let k = 0; k < nb; k++){
      const t = (k / (nb - 1)) * 2 - 1;
      const sc = W * (0.135 + rng() * 0.05) * (1 - Math.abs(t) * 0.35);
      put(t * W * 0.34, -sc * 0.10 + rng() * 0.02 * W, (rng() - 0.5) * W * 0.09, sc, 0.52, cBot);
    }
    // 云身：中间鼓起的云团，接近纯白
    const nm = 4 + Math.floor(rng() * 3);
    for (let k = 0; k < nm; k++){
      const t = rng() * 2 - 1;
      const sc = W * (0.16 + rng() * 0.08) * (1 - Math.abs(t) * 0.30);
      put(t * W * 0.30, W * (0.05 + rng() * 0.10), (rng() - 0.5) * W * 0.13, sc, 0.66, cMid);
    }
    // 云峰：顶上几团更亮的小云，拉高剪影
    const nt = 2 + Math.floor(rng() * 2);
    for (let k = 0; k < nt; k++){
      const sc = W * (0.13 + rng() * 0.07);
      put((rng() - 0.5) * W * 0.34, W * (0.16 + rng() * 0.10), (rng() - 0.5) * W * 0.09, sc, 0.74, cTop);
    }
  }
  const g = b.build();
  const m = new THREE.Mesh(g, CLOUD_M);
  m.renderOrder = -1;
  cloudGroup.add(m);
  scene.add(cloudGroup);
})();

/* ---------- 星空 ---------- */
export let starMat, stars;
(() => {
  const N = 850, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++){
    const a = Math.random() * Math.PI * 2;
    const y = Math.random() * 0.96;
    const r = Math.sqrt(1 - y * y);
    pos[i * 3]     = Math.cos(a) * r * 1500;
    pos[i * 3 + 1] = y * 1500;
    pos[i * 3 + 2] = Math.sin(a) * r * 1500;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  starMat = new THREE.PointsMaterial({ color: 0xe6efff, size: 2.4, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false, fog: false });
  stars = new THREE.Points(g, starMat);
  stars.frustumCulled = false;
  scene.add(stars);
})();

/* ---------- 天上的鲸鱼 ---------- */
export const whales = [];
(() => {
  const m1 = new THREE.MeshLambertMaterial({ color: 0x55718e, flatShading: true });
  const m2 = new THREE.MeshLambertMaterial({ color: 0x3d5670, flatShading: true });
  const m3 = new THREE.MeshLambertMaterial({ color: 0xd6e2ec, flatShading: true });
  for (let i = 0; i < 3; i++){
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), m1);
    body.scale.set(23, 8.5, 8.5);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), m1);
    head.scale.set(9.5, 7.2, 7.6); head.position.set(16, 0.5, 0);
    g.add(head);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(15, 2.4, 12.5), m3);
    jaw.position.set(14, -5.0, 0);
    g.add(jaw);
    for (const sz of [-1, 1]){
      const fin = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.9, 5), m2);
      fin.position.set(9, -1.8, sz * 7.4);
      fin.rotation.z = -0.32; fin.rotation.x = sz * 0.55;
      g.add(fin);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.75, 6, 5), m2);
      eye.position.set(20.5, 1.4, sz * 6.0);
      g.add(eye);
    }
    const tail = new THREE.Group();
    tail.position.set(-24, 0, 0);
    const ped = new THREE.Mesh(new THREE.ConeGeometry(3.4, 15, 6), m1);
    ped.rotation.z = Math.PI / 2; ped.position.set(-4, 0, 0);
    tail.add(ped);
    const fluke = new THREE.Mesh(new THREE.BoxGeometry(8, 0.9, 17), m2);
    fluke.position.set(-13, 0, 0);
    tail.add(fluke);
    g.add(tail);
    g.userData.tail = tail;
    g.userData.phase = i * 2.4;
    g.userData.rad = 190 + i * 145;
    g.userData.h = 148 + i * 52;
    g.userData.zoff = 430 + i * 210;
    g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    whales.push(g);
    scene.add(g);
  }
})();

