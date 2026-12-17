// @ts-nocheck
import * as THREE from 'three';
import './style.css';

import { clamp, lerp, smooth, mulberry32, h1, vnoise } from './core/util';
import { BIOMES } from './world/biomes';
import { ROAD_W, ROAD_HALF, CHUNK_LEN, CHUNKS_AHEAD, CHUNKS_BEHIND, FOG_FAR } from './core/config';
/* =========================================================
   0. 工具
   ========================================================= */

/* =========================================================
   1. 世界参数：道路曲线 / 地形
   ========================================================= */

// 前进方向为 -Z，s 为行驶里程（米）
function roadX(s){
  return 24.0 * Math.sin(s * 0.0027 + 1.3)
       + 10.5 * Math.sin(s * 0.0071 + 4.1)
       +  5.0 * Math.sin(s * 0.0153 + 2.2);
}
function waterAt(s){
  const bp = biomeAt(s);
  return lerp(bp.a.water, bp.b.water, bp.f);
}
// 路面纵向起伏：海岸段自动压平，避免"路被海淹没"
function roadY(s){
  const k = 1 - 0.9 * waterAt(s);
  return k * (
      13.0 * Math.sin(s * 0.0021 + 0.7)
    +  5.5 * Math.sin(s * 0.0063 + 3.1)
    +  2.2 * Math.sin(s * 0.0140 + 1.9)
  );
}
function roadDY(s){
  return (roadY(s + 1.2) - roadY(s - 1.2)) / 2.4;
}
function roadDX(s){
  return 24.0 * 0.0027 * Math.cos(s * 0.0027 + 1.3)
       + 10.5 * 0.0071 * Math.cos(s * 0.0071 + 4.1)
       +  5.0 * 0.0153 * Math.cos(s * 0.0153 + 2.2);
}

// 地形高度：以「相对路中心的横向偏移 lat」为输入，路面附近压平
function groundY(s, lat, amp, water){
  const follow = 1 - smooth(70, 300, Math.abs(lat));
  return roadY(s) * follow + terrainY(s, lat, amp, water);
}
function terrainY(s, lat, amp, water){
  const d = Math.abs(lat);
  const flat = smooth(10, 78, d);
  const n = vnoise(s * 0.0042 + 31.7, lat * 0.0042 + 5.5) * 14
          + vnoise(s * 0.0136 + 7.3,  lat * 0.0136 + 19.1) * 4.5;
  const far = smooth(210, 720, d);
  const ridge = far * far * Math.pow(vnoise(s * 0.0017 + 91.3, lat * 0.0017 + 3.7), 1.7) * 165;
  let y = ((n - 11) * flat + ridge) * amp;
  if (water) y = lerp(y, -12, smooth(55, 150, d) * water);
  return y;
}

/* =========================================================
   2. 地貌（Biome）
   ========================================================= */
const BIOME_LEN = 1250, BIOME_BLEND = 320;
const BIOME_OFFSET = 0;

function biomeAt(s){
  const idx = Math.floor(s / BIOME_LEN);
  const local = s - idx * BIOME_LEN;
  const n = BIOMES.length;
  const a = BIOMES[((idx + BIOME_OFFSET) % n + n) % n];
  const b = BIOMES[((idx + 1 + BIOME_OFFSET) % n + n) % n];
  const f = smooth(BIOME_LEN - BIOME_BLEND, BIOME_LEN, local);
  return { a, b, f };
}

/* =========================================================
   3. 模板几何 & 合并器
   ========================================================= */
function makeTpl(geo, hex){
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const t = {
    pos: Float32Array.from(g.attributes.position.array),
    nor: Float32Array.from(g.attributes.normal.array),
    count: g.attributes.position.count,
    color: new THREE.Color(hex)
  };
  if (g !== geo) geo.dispose();
  g.dispose();
  return t;
}
const TPL = {
  box:  makeTpl(new THREE.BoxGeometry(1, 1, 1), 0xffffff),
  cyl:  makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), 0xffffff),
  cyl5: makeTpl(new THREE.CylinderGeometry(0.42, 0.56, 1, 5), 0xffffff),
  cone: makeTpl(new THREE.ConeGeometry(1, 1, 6), 0xffffff),
  pyr:  makeTpl(new THREE.ConeGeometry(1, 1, 4), 0xffffff),
  ico:  makeTpl(new THREE.IcosahedronGeometry(1, 0), 0xffffff),
  arc:  makeTpl(new THREE.TorusGeometry(1, 0.042, 4, 22, Math.PI), 0xffffff),
};

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _sc = new THREE.Vector3(), _m = new THREE.Matrix4();
function mat(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0){
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  return _m.compose(_v.set(x, y, z), _q, _sc.set(sx, sy, sz));
}

class Builder {
  constructor(){ this.p = []; this.n = []; this.c = []; }
  add(t, m, col, jitter = 0.07){
    const e = m.elements, p = t.pos, nn = t.nor, cnt = t.count;
    const cr = col.r, cg = col.g, cb = col.b;
    for (let i = 0; i < cnt; i += 3){
      const jf = 1 + (h1(i * 1.37 + cr * 91.7) - 0.5) * 2 * jitter;
      const r = cr * jf, g = cg * jf, b = cb * jf;
      for (let k = 0; k < 3; k++){
        const ix = (i + k) * 3;
        const x = p[ix], y = p[ix + 1], z = p[ix + 2];
        this.p.push(
          e[0] * x + e[4] * y + e[8]  * z + e[12],
          e[1] * x + e[5] * y + e[9]  * z + e[13],
          e[2] * x + e[6] * y + e[10] * z + e[14]
        );
        const nx = nn[ix], ny = nn[ix + 1], nz = nn[ix + 2];
        let ox = e[0] * nx + e[4] * ny + e[8]  * nz;
        let oy = e[1] * nx + e[5] * ny + e[9]  * nz;
        let oz = e[2] * nx + e[6] * ny + e[10] * nz;
        const len = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
        this.n.push(ox / len, oy / len, oz / len);
        this.c.push(r, g, b);
      }
    }
  }
  build(){
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal',   new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const C = {
  trunk:   new THREE.Color(0x6b4c33),
  trunkD:  new THREE.Color(0x513a27),
  pine:    new THREE.Color(0x2f5a3c),
  pine2:   new THREE.Color(0x376847),
  leaf:    new THREE.Color(0x4e7d3d),
  leaf2:   new THREE.Color(0x5f9147),
  palmL:   new THREE.Color(0x3f7c42),
  sand:    new THREE.Color(0xd9c89b),
  rock:    new THREE.Color(0x8b8b86),
  rockD:   new THREE.Color(0x6f6f6a),
  rockR:   new THREE.Color(0xa8674a),
  cactus:  new THREE.Color(0x4c7d4e),
  sakura:  new THREE.Color(0xffc8dd),
  sakura2: new THREE.Color(0xf3a6c4),
  birch:   new THREE.Color(0xe8e8e0),
  amber:   new THREE.Color(0xd99a3c),
  amber2:  new THREE.Color(0xe9bd5f),
  obsidian: new THREE.Color(0x272120),
  obsidian2:new THREE.Color(0x3a302c),
  mushStem:new THREE.Color(0xd6cec0),
  glowC:   new THREE.Color(0x6ff0cf),
  glowC2:  new THREE.Color(0xa8ffe9),
  grass:   new THREE.Color(0x84b154),
  grassD:  new THREE.Color(0x628c45),
  white:   new THREE.Color(0xe8eef2),
  post:    new THREE.Color(0xcfd6d8),
  signG:   new THREE.Color(0x2b7a4b),
  signB:   new THREE.Color(0x2f5f9e),
  lamp:    new THREE.Color(0x9aa3a8),
  wall:    new THREE.Color(0xd8d2c4),
  wall2:   new THREE.Color(0xb9b2a4),
  roof:    new THREE.Color(0x9a4a3a),
  roof2:   new THREE.Color(0x6a5550),
  wood:    new THREE.Color(0x8a6a4a),
  metal:   new THREE.Color(0x9fa6aa),
  glassY:  new THREE.Color(0xf2e2a0),
  snowC:   new THREE.Color(0xdfe9f0),
  snowD:   new THREE.Color(0xc3d2dd),
};

/* =========================================================
   4. 场景
   ========================================================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd2e9fb, 180, FOG_FAR);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.6, 2600);
camera.position.set(0, 8, 20);

/* ---------- 灯光 ---------- */
const hemi = new THREE.HemisphereLight(0xcfe4f5, 0x4a5540, 1.05);
scene.add(hemi);

const SUN_DIR = new THREE.Vector3(0.42, 0.62, -0.66).normalize();
const sun = new THREE.DirectionalLight(0xfff2da, 2.0);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -78;
sun.shadow.camera.right = 78;
sun.shadow.camera.top = 78;
sun.shadow.camera.bottom = -78;
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0016;
sun.shadow.normalBias = 0.4;
scene.add(sun);
scene.add(sun.target);

/* ---------- 天空 ---------- */
const skyMat = new THREE.ShaderMaterial({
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
const sky = new THREE.Mesh(new THREE.SphereGeometry(1900, 24, 16), skyMat);
sky.frustumCulled = false;
scene.add(sky);

/* ---------- 海水 ---------- */
const waterMat = new THREE.MeshLambertMaterial({ color: 0x3f8fb8, transparent: true, opacity: 0 });
const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.y = -1.2;
water.frustumCulled = false;
scene.add(water);

/* =========================================================
   5. 共享材质
   ========================================================= */
const roadTex = (() => {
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

const M = {
  road:  new THREE.MeshLambertMaterial({ map: roadTex }),
  terra: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  props: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
};

/* ---------- 云 ---------- */
const cloudGroup = new THREE.Group();
cloudGroup.frustumCulled = false;
(() => {
  const b = new Builder();
  const cc = new THREE.Color(0xffffff), cd = new THREE.Color(0xe3eefa);
  const rng = mulberry32(99173);
  for (let i = 0; i < 16; i++){
    const a = rng() * Math.PI * 2, r = 460 + rng() * 900;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const cy = 150 + rng() * 190;
    const n = 5 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k++){
      const sc = 22 + rng() * 30;
      b.add(TPL.ico,
        mat(cx + (rng() - 0.5) * 120, cy + (rng() - 0.5) * 16, cz + (rng() - 0.5) * 90,
            rng() * 6.28, sc, sc * 0.26, sc * 0.75),
        k % 2 ? cc : cd, 0.03);
    }
  }
  const g = b.build();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.93 }));
  m.renderOrder = -1;
  cloudGroup.add(m);
  scene.add(cloudGroup);
})();

/* ---------- 星空 ---------- */
let starMat, stars;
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
const whales = [];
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

/* ---------- 空气中的浮尘 / 雪 / 萤火 ---------- */
let motes, moteMat, motePos;
(() => {
  const N = 620;
  motePos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++){
    motePos[i * 3]     = (Math.random() - 0.5) * 155;
    motePos[i * 3 + 1] = Math.random() * 48;
    motePos[i * 3 + 2] = -Math.random() * 195 + 15;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const cx2 = cv.getContext('2d');
  const rg = cx2.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  cx2.fillStyle = rg; cx2.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  moteMat = new THREE.PointsMaterial({ size: 0.62, map: tex, transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending });
  motes = new THREE.Points(g, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);
})();

/* ---------- 夜间车灯：路面光斑 + 光锥 + 真实聚光 ---------- */
let lampPool, headLights = [], lampGlow = null;
(() => {
  /* 光斑贴图：一条连续的投光带，近亮远淡，两端收口 */
  const W = 192, H = 384;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c2 = cv.getContext('2d');
  const img = c2.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++){
    const u = 1 - y / (H - 1);          // 1 = 近端
    const halfW = 48 + (1 - u) * 84;
    const dist = 4 + (1 - u) * 78;
    const along = Math.exp(-(dist - 4) / 52) * Math.min(1, (dist - 3.0) / 2.0) * Math.min(1, (1 - u) / 0.10);
    for (let x = 0; x < W; x++){
      const dx = Math.abs(x - W / 2 + 0.5) / halfW;
      if (dx > 1.35) continue;
      const side = Math.max(0, 1 - dx * dx);
      const core = Math.exp(-dx * dx * 7) * 0.12;
      let a = (Math.pow(side, 1.6) * 0.46 + core) * along;
      if (a <= 0.003) continue;
      const k = (y * W + x) * 4;
      d[k] = 255; d[k + 1] = 231; d[k + 2] = 176; d[k + 3] = Math.min(1, a) * 255;
    }
  }
  c2.putImageData(img, 0, 0);
  const baseTex = new THREE.CanvasTexture(cv);
  baseTex.minFilter = THREE.LinearFilter;
  baseTex.wrapS = THREE.ClampToEdgeWrapping;
  baseTex.wrapT = THREE.ClampToEdgeWrapping;

  lampPool = new THREE.Group();
  lampPool.userData.segs = [];
  const SEGS = [[17.5, 2 / 3], [43.5, 1 / 3], [69.5, 0.0]];
  for (const sx of [-1, 1]){
    for (const [off, vy] of SEGS){
      const tx = baseTex.clone();
      tx.needsUpdate = true;
      tx.offset.set(0, vy);
      tx.repeat.set(1, 1 / 3);
      const mt = new THREE.MeshBasicMaterial({ map: tx, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(16, 26), mt);
      p.rotation.x = -Math.PI / 2;
      p.userData.off = off; p.userData.sx = sx;
      lampPool.add(p);
      lampPool.userData.segs.push(p);
    }
  }
  lampPool.frustumCulled = false;
  scene.add(lampPool);

  /* 光锥贴图：纵向橄榄形，中段最实 */
  const bw = 64, bh = 256;
  const bc = document.createElement('canvas'); bc.width = bw; bc.height = bh;
  const b2 = bc.getContext('2d');
  const bimg = b2.createImageData(bw, bh);
  const bd = bimg.data;
  for (let y = 0; y < bh; y++){
    const v = y / (bh - 1);
    const along = Math.pow(Math.sin(Math.PI * v), 0.85);
    for (let x = 0; x < bw; x++){
      const dx = Math.abs(x - bw / 2) / (bw * 0.5);
      const side = Math.max(0, 1 - dx * dx);
      const a = along * Math.pow(side, 1.4);
      const k = (y * bw + x) * 4;
      bd[k] = 255; bd[k + 1] = 238; bd[k + 2] = 205; bd[k + 3] = a * 255;
    }
  }
  b2.putImageData(bimg, 0, 0);
  const btex = new THREE.CanvasTexture(bc);
  btex.minFilter = THREE.LinearFilter;

  const beamMat = new THREE.MeshBasicMaterial({ map: btex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beams = new THREE.Group();
  const LAYER = [[2.6, 0.050], [3.7, 0.030], [4.9, 0.016]];
  for (const sx of [-1, 1]){
    for (const [rad, op] of LAYER){
      const bm = new THREE.Mesh(new THREE.ConeGeometry(rad, 30, 10, 1, true), beamMat.clone());
      bm.material.opacity = 0;
      bm.userData.op = op;
      bm.rotation.x = Math.PI / 2;
      bm.position.set(sx * 0.66, 0, -16.4);
      beams.add(bm);
    }
  }
  beams.frustumCulled = false;
  lampPool.userData.beams = beams;
  scene.add(beams);

  /* 灯口光晕 */
  const gw = 96;
  const gc = document.createElement('canvas'); gc.width = gw; gc.height = gw;
  const g2 = gc.getContext('2d');
  const gg = g2.createRadialGradient(gw/2, gw/2, 1, gw/2, gw/2, gw/2);
  gg.addColorStop(0, 'rgba(255,250,235,1)');
  gg.addColorStop(0.25, 'rgba(255,238,200,0.55)');
  gg.addColorStop(1, 'rgba(255,225,170,0)');
  g2.fillStyle = gg; g2.fillRect(0, 0, gw, gw);
  const gtex = new THREE.CanvasTexture(gc);
  const gmat = new THREE.SpriteMaterial({ map: gtex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  lampGlow = new THREE.Group();
  for (const sx of [-1, 1]){
    const sp = new THREE.Sprite(gmat);
    sp.scale.set(0.52, 0.34, 1);
    sp.position.set(sx * 0.74, 0.66, -2.06);
    lampGlow.add(sp);
  }
  lampGlow.userData.mat = gmat;
})();

const moonLight = new THREE.DirectionalLight(0x9ec8ff, 0);
scene.add(moonLight);
scene.add(moonLight.target);

/* =========================================================
   8.5 冲刺槽 / 奇观事件
   ========================================================= */
/* ---------- 奇观事件 ---------- */
const EVENT_GAP = 1400;
const evGroup = new THREE.Group();
evGroup.frustumCulled = false;
scene.add(evGroup);

/* 流星雨 */
const METEOR_N = 30;
const meteorPos = new Float32Array(METEOR_N * 6);
const meteorGeo = new THREE.BufferGeometry();
meteorGeo.setAttribute('position', new THREE.BufferAttribute(meteorPos, 3));
const meteorMat = new THREE.LineBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const meteors = new THREE.LineSegments(meteorGeo, meteorMat);
meteors.frustumCulled = false;
evGroup.add(meteors);
const meteorData = [];
for (let i = 0; i < METEOR_N; i++){
  meteorData.push({ x: (Math.random() - 0.5) * 1100, y: 260 + Math.random() * 420,
    z: -(260 + Math.random() * 1000), v: 420 + Math.random() * 320 });
}

/* 极光 */
const auroras = [];
for (let i = 0; i < 3; i++){
  const m = new THREE.MeshBasicMaterial({
    color: [0x46ffc8, 0x5ad8ff, 0xb07cff][i], transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1700, 180 - i * 30), m);
  p.rotation.x = 0.34;
  p.position.set((i - 1) * 160, 250 + i * 70, -1500);
  evGroup.add(p);
  auroras.push(p);
}

/* 巨月 */
const moonMat = new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const bigMoon = new THREE.Mesh(new THREE.CircleGeometry(1, 48), moonMat);
bigMoon.scale.setScalar(210);
bigMoon.position.set(0, -220, -2000);
bigMoon.frustumCulled = false;
evGroup.add(bigMoon);

/* 蜂群 */
const SWARM_N = 70;
const swarmPos = new Float32Array(SWARM_N * 3);
const swarmBaseY = new Float32Array(SWARM_N);
for (let i = 0; i < SWARM_N; i++){
  const row = Math.floor(i / 2), side = (i % 2) ? 1 : -1;
  swarmPos[i * 3] = side * (row * 1.35 + Math.random() * 2.2);
  swarmPos[i * 3 + 1] = 25 + (row % 6) * 1.0 + Math.random() * 1.8;
  swarmPos[i * 3 + 2] = -(45 + row * 2.6 + Math.random() * 2.6);
  swarmBaseY[i] = swarmPos[i * 3 + 1];
}
const swarmGeo = new THREE.BufferGeometry();
swarmGeo.setAttribute('position', new THREE.BufferAttribute(swarmPos, 3));
const swarmMat = new THREE.PointsMaterial({ color: 0xfff6e2, size: 1.15, transparent: true,
  opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, sizeAttenuation: true });
const swarm = new THREE.Points(swarmGeo, swarmMat);
swarm.frustumCulled = false;
evGroup.add(swarm);

const EV_NAMES = [['流 星 雨', '天穹坠落'], ['极 光', '磁层低语'], ['巨 月', '潮汐失衡'], ['鸟 群', '迁徙的影']];
let evIdx = -1, evT = 0, evKind = -1;

function startEvent(kind){
  evKind = kind; evT = 17;
  evGroup.visible = true;
  const nm = EV_NAMES[kind];
  showToast(nm[0], nm[1]);
}

function endEvent(){
  evKind = -1; evT = 0;
  meteorMat.opacity = 0; moonMat.opacity = 0;
  for (const a of auroras) a.material.opacity = 0;
  swarmMat.opacity = 0;
}

function updateEvent(dt, tsec){
  if (evKind === 0){
    meteorMat.opacity = Math.min(1, evT * 2) * 0.9;
    for (let i = 0; i < METEOR_N; i++){
      const m = meteorData[i];
      m.y -= m.v * dt; m.x -= m.v * 0.42 * dt;
      if (m.y < 20 || m.x < -900){ m.y = 340 + Math.random() * 420; m.x = (Math.random() - 0.3) * 1100; m.z = -(260 + Math.random() * 1000); }
      const j = i * 6;
      meteorPos[j] = m.x; meteorPos[j + 1] = m.y; meteorPos[j + 2] = m.z;
      meteorPos[j + 3] = m.x + m.v * 0.42 * 0.10; meteorPos[j + 4] = m.y + m.v * 0.10; meteorPos[j + 5] = m.z;
    }
    meteorGeo.attributes.position.needsUpdate = true;
    meteors.position.set(camera.position.x * 0.5, 0, camera.position.z * 0.5);
  } else if (evKind === 1){
    for (let i = 0; i < 3; i++){
      const a = auroras[i];
      a.material.opacity = Math.min(1, evT * 2) * (0.16 - i * 0.03) * (0.65 + 0.35 * Math.sin(tsec * 0.7 + i * 1.3));
      a.position.x = (i - 1) * 160 + Math.sin(tsec * 0.22 + i) * 220;
      a.rotation.z = Math.sin(tsec * 0.3 + i * 0.9) * 0.09;
      a.position.z = -1500;
    }
    auroras.forEach(a => { a.position.x += camera.position.x * 0.55; a.position.z += camera.position.z * 0.55; });
  } else if (evKind === 2){
    const k = clamp(1 - evT / 17, 0, 1);
    moonMat.opacity = Math.min(1, evT * 2) * 0.95;
    bigMoon.position.y = -230 + k * 420;
    bigMoon.position.x = camera.position.x * 0.6 + 240;
    bigMoon.position.z = camera.position.z * 0.6 - 1900;
  } else if (evKind === 3){
    swarmMat.opacity = Math.min(1, evT * 2) * 0.9;
    for (let i = 0; i < SWARM_N; i++){
      swarmPos[i * 3 + 2] += dt * 62;
      swarmPos[i * 3] += dt * Math.sin(tsec * 2 + i) * 6;
      swarmPos[i * 3 + 1] = swarmBaseY[i] + Math.sin(tsec * 7.5 + i * 1.7) * 1.5;
      if (swarmPos[i * 3 + 2] > 80){
        swarmPos[i * 3 + 2] = -330 - Math.random() * 120;
        swarmPos[i * 3] = (Math.random() - 0.5) * 30;
      }
    }
    swarmGeo.attributes.position.needsUpdate = true;
    swarm.position.set(camera.position.x, roadY(state.dist), camera.position.z);
  }
}

function updatePlay(dt, tsec){
  const s = state.dist;

  /* --- 冲刺槽 --- */
  const onEdge = Math.abs(state.lat) > ROAD_HALF - 1.8 && state.speed > 30;
  if (onEdge) state.boost = Math.min(1, state.boost + dt * 0.52);
  else state.boost = Math.max(0, state.boost - dt * 0.035);

  /* --- 奇观事件 --- */
  const ei = Math.floor((s - 500) / EVENT_GAP);
  if (ei > evIdx && s > 520){
    evIdx = ei;
    startEvent(((ei % 4) + 4) % 4);
  }
  if (evT > 0){
    evT -= dt;
    updateEvent(dt, tsec);
    if (evT <= 0) endEvent();
  }

  /* --- 闪烁 --- */
  state.flashA = Math.max(0, (state.flashA || 0) - dt * 2.2);
  if (el.flash){
    el.flash.style.opacity = state.flashA.toFixed(3);
    if (state.flashHex) el.flash.style.background = '#' + state.flashHex.toString(16).padStart(6, '0');
  }

  /* --- HUD --- */
  if (el.boostFill){
    el.boostFill.style.width = (state.boost * 100).toFixed(1) + '%';
    el.boostWrap.classList.toggle('act', keys.boost && state.boost > 0.02);
  }
}


const NIGHT_T = new THREE.Color(0x060a18), NIGHT_B = new THREE.Color(0x131d31);
const DUSK_T  = new THREE.Color(0x3b3f6d), DUSK_B  = new THREE.Color(0xe8895c);
const SUN_COL_D = new THREE.Color(0xfff2da), SUN_COL_S = new THREE.Color(0xff9a5a);
const GROUND_D = new THREE.Color(0x4a5540), GROUND_N = new THREE.Color(0x141a28);
const WHITE_C = new THREE.Color(0xffffff);
const MOTE_N = new THREE.Color(0xffd18a);
let nightAmt = 0;



/* =========================================================
   6. 车辆
   ========================================================= */
const car = new THREE.Group();
car.add(lampGlow);
/* 真实聚光：夜间照亮路面与两侧景物 */
for (const sx of [-1, 1]){
  const sl = new THREE.SpotLight(0xfff0d2, 0, 110, 0.52, 0.86, 1.0);
  sl.position.set(sx * 0.72, 0.74, -2.2);
  const tg = new THREE.Object3D();
  tg.position.set(sx * 0.72, -5.2, -42);
  car.add(tg);
  sl.target = tg;
  car.add(sl);
  headLights.push(sl);
}
const wheels = [];
window.__wheels = wheels;
(() => {
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true,
    flatShading: true, side: THREE.DoubleSide });
  const COL = {
    body:   new THREE.Color(0xc23a2c),
    bodyD:  new THREE.Color(0x9c2b21),
    glass:  new THREE.Color(0x1b2530),
    dark:   new THREE.Color(0x22262b),
    black:  new THREE.Color(0x14161a),
    chrome: new THREE.Color(0xc9d0d4),
    tire:   new THREE.Color(0x17191c),
    rim:    new THREE.Color(0xc2c9cd),
    rimD:   new THREE.Color(0x7b8388)
  };

  /* ---------- 通用：超椭圆截面放样 ---------- */
  const NSEG = 16, EXP = 0.62;
  const ringPts = (hw, yb, yt) => {
    const cy = (yb + yt) / 2, hy = (yt - yb) / 2, out = [];
    for (let i = 0; i < NSEG; i++){
      const t = (i / NSEG) * Math.PI * 2;
      const c = Math.cos(t), sn = Math.sin(t);
      out.push([
        hw * Math.sign(c) * Math.pow(Math.abs(c), EXP),
        cy + hy * Math.sign(sn) * Math.pow(Math.abs(sn), EXP)
      ]);
    }
    return out;
  };

  const b = new Builder();
  const tri = (p1, p2, p3, col, jit) => {
    const ax = p2[0]-p1[0], ay = p2[1]-p1[1], az = p2[2]-p1[2];
    const bx = p3[0]-p1[0], by = p3[1]-p1[1], bz = p3[2]-p1[2];
    let nx = ay*bz-az*by, ny = az*bx-ax*bz, nz = ax*by-ay*bx;
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    b.p.push(p1[0],p1[1],p1[2], p2[0],p2[1],p2[2], p3[0],p3[1],p3[2]);
    for (let k = 0; k < 3; k++){ b.n.push(nx, ny, nz); b.c.push(col.r, col.g, col.b); }
  };

  const shell = (secs, col) => {
    const rings = secs.map(o => ringPts(o.hw, o.yb, o.yt));
    for (let i = 0; i < secs.length - 1; i++){
      const z0 = secs[i].z, z1 = secs[i+1].z, r0 = rings[i], r1 = rings[i+1];
      for (let k = 0; k < NSEG; k++){
        const k2 = (k + 1) % NSEG;
        const A = [r0[k][0], r0[k][1], z0], Bq = [r0[k2][0], r0[k2][1], z0];
        const Cq = [r1[k2][0], r1[k2][1], z1], D = [r1[k][0], r1[k][1], z1];
        tri(A, Bq, Cq, col); tri(A, Cq, D, col);
      }
    }
    // 两端封盖
    for (const [idx, zz] of [[0, secs[0].z], [secs.length - 1, secs[secs.length-1].z]]){
      const r = rings[idx];
      const cy = (secs[idx].yb + secs[idx].yt) / 2;
      const cen = [0, cy, zz];
      for (let k = 0; k < NSEG; k++){
        const k2 = (k + 1) % NSEG;
        tri(cen, [r[k][0], r[k][1], zz], [r[k2][0], r[k2][1], zz], col);
      }
    }
  };

  /* ---------- 主车身 ---------- */
  const SEC_BODY = [
    { z:-2.15, hw:0.72, yb:0.385, yt:0.645 },
    { z:-2.02, hw:0.85, yb:0.31, yt:0.70 },
    { z:-1.80, hw:0.92, yb:0.26, yt:0.76 },
    { z:-1.35, hw:0.96, yb:0.23, yt:0.80 },
    { z:-0.80, hw:0.975, yb:0.21, yt:0.82 },
    { z: 0.00, hw:0.98, yb:0.21, yt:0.83 },
    { z: 0.70, hw:0.97, yb:0.22, yt:0.82 },
    { z: 1.35, hw:0.95, yb:0.24, yt:0.80 },
    { z: 1.85, hw:0.90, yb:0.28, yt:0.76 },
    { z: 2.05, hw:0.82, yb:0.34, yt:0.70 },
    { z: 2.15, hw:0.72, yb:0.40, yt:0.64 }
  ];
  shell(SEC_BODY, COL.body);

  /* ---------- 座舱玻璃 ---------- */
  const SEC_CAB = [
    { z:-0.90, hw:0.795, yb:0.755, yt:0.84 },
    { z:-0.70, hw:0.812, yb:0.755, yt:1.06 },
    { z:-0.40, hw:0.812, yb:0.755, yt:1.22 },
    { z:-0.06, hw:0.805, yb:0.755, yt:1.295 },
    { z: 0.42, hw:0.795, yb:0.755, yt:1.315 },
    { z: 0.86, hw:0.775, yb:0.755, yt:1.275 },
    { z: 1.16, hw:0.725, yb:0.755, yt:1.13 },
    { z: 1.40, hw:0.645, yb:0.755, yt:0.90 }
  ];
  shell(SEC_CAB, COL.glass);

  /* ---------- 底盘 / 侧裙 ---------- */
  b.add(TPL.box, mat(0, 0.245, 0.0, 0, 1.70, 0.08, 3.50), COL.dark, 0.02);
  for (const sx of [-1, 1])
    b.add(TPL.box, mat(sx * 0.928, 0.290, 0.05, 0, 0.09, 0.14, 2.70), COL.black, 0.02);

  /* ---------- 腰线 / 门缝 / 把手 ---------- */
  for (const sx of [-1, 1]){
    for (const [z0, z1, xx] of [[-1.34, -0.55, 0.778], [-0.55, 0.52, 0.792], [0.52, 1.42, 0.770]])
      b.add(TPL.box, mat(sx * xx, 0.742, (z0 + z1) / 2, 0, 0.020, 0.028, z1 - z0), COL.chrome, 0.012);
    b.add(TPL.box, mat(sx * 0.885, 0.55, -0.42, 0, 0.012, 0.30, 0.012), COL.bodyD, 0.01);
    b.add(TPL.box, mat(sx * 0.880, 0.56, 0.86, 0, 0.012, 0.30, 0.012), COL.bodyD, 0.01);
    b.add(TPL.box, mat(sx * 0.845, 0.700, 0.20, 0, 0.024, 0.036, 0.15), COL.chrome, 0.01);

    // 后视镜
    b.add(TPL.box, mat(sx * 0.885, 0.955, -0.62, 0, 0.20, 0.024, 0.042), COL.dark, 0.02);
    b.add(TPL.box, mat(sx * 0.995, 0.975, -0.665, 0, 0.078, 0.075, 0.145), COL.body, 0.02);
    b.add(TPL.box, mat(sx * 1.036, 0.975, -0.712, 0, 0.009, 0.062, 0.118), COL.glass, 0.01);
    // 大灯 / 尾灯（外观用深色框）
    b.add(TPL.box, mat(sx * 0.48, 0.545, -2.155, 0, 0.34, 0.15, 0.05), COL.dark, 0.01);
    b.add(TPL.box, mat(sx * 0.56, 0.60, 2.155, 0, 0.30, 0.11, 0.05), COL.dark, 0.01);
  }

  /* ---------- 前脸 ---------- */
  b.add(TPL.box, mat(0, 0.475, -2.145, 0, 0.60, 0.17, 0.05), COL.black, 0.02);
  for (let i = -1; i <= 1; i++)
    b.add(TPL.box, mat(0, 0.475 + i * 0.045, -2.165, 0, 0.56, 0.012, 0.02), COL.chrome, 0.01);
  b.add(TPL.box, mat(0, 0.335, -2.135, 0, 1.34, 0.14, 0.10), COL.bodyD, 0.02);
  b.add(TPL.box, mat(0, 0.275, -2.10, 0, 1.10, 0.08, 0.10), COL.black, 0.02);

  /* ---------- 车尾 ---------- */
  b.add(TPL.box, mat(0, 0.335, 2.135, 0, 1.36, 0.14, 0.10), COL.bodyD, 0.02);
  b.add(TPL.box, mat(0, 0.44, 2.10, 0, 0.46, 0.11, 0.03), COL.chrome, 0.01);
  for (const sx of [-1, 1])
    b.add(TPL.box, mat(sx * 0.44, 0.26, 2.10, 0, 0.11, 0.09, 0.13), COL.chrome, 0.02);
  // 尾翼
  b.add(TPL.box, mat(0, 0.705, 2.06, 0, 1.08, 0.038, 0.14, -0.07, 0), COL.bodyD, 0.02);

  const g = b.build();
  const bodyMesh = new THREE.Mesh(g, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = false;
  car.add(bodyMesh);

  /* ---------- 灯（自发光） ---------- */
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6da });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3a20 });
  for (const sx of [-1, 1]){
    const lp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.115, 0.035), lampMat);
    lp.position.set(sx * 0.48, 0.545, -2.168);
    car.add(lp);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.055, 0.030), tailMat);
    tl.position.set(sx * 0.45, 0.585, 2.168);
    car.add(tl);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.048, 0.022),
    new THREE.MeshBasicMaterial({ color: 0x5a1510 }));
  bar.position.set(0, 0.585, 2.163);
  car.add(bar);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.105, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xe8eef2 }));
  plate.position.set(0, 0.435, 2.172);
  car.add(plate);

  /* ---------- 车轮 ---------- */
  const tplCyl14 = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 14), 0xffffff);
  const tplCyl10 = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), 0xffffff);
  const wb = new Builder();
  wb.add(tplCyl14, mat(0, 0, 0, 0, 0.76, 0.245, 0.76, 0, Math.PI / 2), COL.tire, 0.03);
  wb.add(tplCyl10, mat(0, 0, 0, 0, 0.475, 0.256, 0.475, 0, Math.PI / 2), COL.rimD, 0.02);
  wb.add(tplCyl10, mat(0, 0, 0, 0, 0.175, 0.264, 0.175, 0, Math.PI / 2), COL.rim, 0.02);
  for (let i = 0; i < 5; i++){
    const a = (i / 5) * Math.PI * 2;
    wb.add(TPL.box, mat(0, Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0, 0.268, 0.235, 0.050, a, 0), COL.rim, 0.02);
  }
  const wg = wb.build();
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true,
    flatShading: true, side: THREE.DoubleSide });
  const calMat = new THREE.MeshLambertMaterial({ color: 0xb8442e, flatShading: true });
  const markMat = new THREE.MeshLambertMaterial({ color: 0xd6dde2, flatShading: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    const steer = new THREE.Group();   // 外层：只做转向
    const roll = new THREE.Group();    // 内层：只做滚动
    const tire = new THREE.Mesh(wg, wheelMat);
    tire.castShadow = true;
    roll.add(tire);
    // 胎侧标记（随轮滚动，打破 5 重对称造成的“看起来没转”）
    for (let k = 0; k < 3; k++){
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.055), markMat);
      const a = k * 2.09;
      mk.position.set(sx * 0.124, Math.cos(a) * 0.315, Math.sin(a) * 0.315);
      mk.rotation.x = a;
      roll.add(mk);
    }
    steer.add(roll);
    // 刹车卡钳（固定在转向组上，不随轮滚动 —— 视觉参照物）
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.15, 0.10), calMat);
    cal.position.set(sx * 0.128, 0.065, -0.185);
    steer.add(cal);
    steer.position.set(sx * 0.88, 0.38, sz * 1.30);
    car.add(steer);
    wheels.push({ steer, roll, front: sz < 0 });
  }
})();
/* ---------- 车内座舱（独立对象，座舱视角时单独渲染） ---------- */
const cockpit = new THREE.Group();
let gaugeL = null, gaugeR = null;
(() => {
  const L = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c, side: THREE.DoubleSide, flatShading: true }, o || {}));
  const B = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c, side: THREE.DoubleSide }, o || {}));
  const BOX = (w, h, d, m, x, y, z) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); cockpit.add(o); return o;
  };
  const makeTex = (w, h, draw) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  // 内饰：深色为主，靠少量亮面拉出层次
  const dk      = B(0x171b20);   // 深塑料
  const dk2     = B(0x21272e);   // 次深
  const dk3     = B(0x2c333b);   // 灰件
  const soft    = B(0x252b32);   // 台面
  const softHi  = B(0x38414a);   // 台面棱
  const trim    = B(0x9aa3ac);   // 铝饰条
  const trimD   = B(0x5c666f);
  const head    = B(0x2b3138);   // 顶棚
  const leather = B(0x1b2025);   // 皮革
  const seam    = B(0x8c3524);   // 红色缝线
  const paint   = L(0xb8442c);
  const paintD  = B(0x6f2718);
  const black   = B(0x0d1014);
  const white   = B(0xeeeade);
  const cyan    = B(0x35e2cf);

  /* ===== 引擎盖（弧面：中高侧低 + 棱线高光） ===== */
  BOX(1.18, 0.048, 1.30, paint, 0, 0.918, -1.56);
  for (const sx of [-1, 1]){
    BOX(0.34, 0.044, 1.30, paint, sx * 0.755, 0.898, -1.56);
    BOX(0.010, 0.010, 1.28, B(0xffb9a4), sx * 0.578, 0.938, -1.56);  // 棱线高光
  }
  for (const sx of [-0.24, 0.24]) BOX(0.118, 0.008, 1.26, white, sx, 0.944, -1.56);
  BOX(1.70, 0.010, 0.016, paintD, 0, 0.940, -0.94);        // 机盖缝
  for (const sx of [-0.42, 0.30]){
    const w = BOX(0.60, 0.015, 0.024, black, sx, 0.952, -1.05);
    w.rotation.y = sx * 0.16;
  }

  /* ===== 车顶 / 风挡框 / 后视镜 ===== */
  BOX(1.94, 0.070, 0.10, dk, 0, 1.572, -0.80);             // 上横梁
  BOX(1.92, 0.026, 0.58, head, 0, 1.558, -0.46);           // 顶棚
    BOX(1.94, 0.018, 0.040, black, 0, 1.562, -0.802);        // 风挡上沿胶条
  for (const sx of [-1, 1]){
    BOX(0.40, 0.014, 0.14, B(0x39414a), sx * 0.50, 1.540, -0.76);   // 遮阳板
    BOX(0.40, 0.005, 0.012, B(0x525a63), sx * 0.50, 1.532, -0.822); // 遮阳板边
  }
  for (let i = 0; i < 2; i++) BOX(1.5, 0.006, 0.012, B(0x353c44), 0, 1.545, -0.30 - i * 0.30);
  for (const sx of [-1, 1]){
    const a = BOX(0.086, 0.58, 0.10, leather, sx * 0.862, 1.275, -0.83);
    a.rotation.x = -0.13;
    BOX(0.024, 0.56, 0.020, B(0x3a424a), sx * 0.862, 1.275, -0.782).rotation.x = -0.13;
  }
  const mg = new THREE.Group();
  mg.add(new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.062, 0.032), dk2));
  const mf = new THREE.Mesh(new THREE.PlaneGeometry(0.160, 0.047), B(0x46545f));
  mf.position.z = 0.0175; mg.add(mf);
  const mk = new THREE.Mesh(new THREE.PlaneGeometry(0.150, 0.010), B(0x6f7d89));
  mk.position.set(0, 0.012, 0.0176); mg.add(mk);
  mg.position.set(0.27, 1.458, -0.66);
  cockpit.add(mg);
  BOX(0.022, 0.060, 0.022, dk, 0.27, 1.516, -0.66);
  BOX(0.16, 0.012, 0.10, B(0x3d444c), -0.02, 1.548, -0.70);
  BOX(0.13, 0.006, 0.075, B(0xffe9c8), -0.02, 1.541, -0.70);

  /* ===== 仪表台（三层 + 铝条 + 红缝线） ===== */
  BOX(1.50, 0.20, 0.46, dk, 0, 0.865, -0.84);              // 下本体
  BOX(1.52, 0.010, 0.48, seam, 0, 0.968, -0.85);           // 红色缝线
  BOX(1.52, 0.034, 0.48, trim, 0, 0.948, -0.85);           // 铝饰条
  BOX(1.53, 0.006, 0.48, trimD, 0, 0.928, -0.85);
  BOX(1.54, 0.058, 0.56, soft, 0, 1.000, -0.58);           // 台面
  BOX(1.54, 0.016, 0.06, softHi, 0, 1.030, -0.833);        // 台面前缘棱
  BOX(1.55, 0.028, 0.05, black, 0, 1.038, -0.874);         // 风挡下沿胶条
  BOX(1.52, 0.11, 0.26, dk2, 0, 0.945, -0.22);             // 靠身体一段
  for (const ex of [[0.70, 0.20], [0.49, 0.15]]){
    BOX(ex[1], 0.070, 0.032, black, ex[0], 1.002, -0.255);
    for (let i = 0; i < 3; i++)
      BOX(ex[1] * 0.90, 0.007, 0.030, dk3, ex[0], 0.984 + i * 0.016, -0.253);
  }

  /* ===== 组合仪表（Canvas 表盘 + 3D 指针） ===== */
  const gaugeTex = makeTex(512, 256, (g, W, H) => {
    g.fillStyle = '#080b0f'; g.fillRect(0, 0, W, H);
    const dial = (cx, maxV, unit, step) => {
      const r = 100;
      g.beginPath(); g.arc(cx, 128, r + 8, 0, 7); g.fillStyle = '#151a20'; g.fill();
      g.beginPath(); g.arc(cx, 128, r + 6, 0, 7); g.strokeStyle = '#4a535d'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.arc(cx, 128, r - 2, 0, 7); g.strokeStyle = '#242b33'; g.lineWidth = 2; g.stroke();
      for (let i = 0; i <= 10; i++){
        const a = (135 + 27 * i) * Math.PI / 180;
        const big = i % 5 === 0;
        const r1 = r - (big ? 18 : 10);
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
        g.lineTo(cx + Math.cos(a) * (r - 6), 128 + Math.sin(a) * (r - 6));
        g.strokeStyle = big ? '#d8f4ef' : '#5f7f84';
        g.lineWidth = big ? 4 : 2;
        g.stroke();
        if (big){
          g.fillStyle = '#cfe6e3';
          g.font = 'bold 20px system-ui, sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(Math.round(maxV * i / 10)),
            cx + Math.cos(a) * (r - 34), 128 + Math.sin(a) * (r - 34));
        }
      }
      g.fillStyle = '#5b7c81';
      g.font = '13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(unit, cx, 128 + 46);
    };
    dial(136, 8, 'x1000 r/min', 1);
    dial(376, 180, 'km/h', 20);
    // 中间指示灯
    g.fillStyle = '#123a3c'; g.fillRect(232, 108, 48, 40);
    g.fillStyle = '#35e2cf'; g.fillRect(236, 112, 40, 4);
    g.fillStyle = '#1e4a4d'; g.fillRect(240, 132, 32, 8);
  });
  const cl = new THREE.Group();
  cl.position.set(0.34, 1.148, -0.85);
  cl.rotation.x = -0.13;
  cockpit.add(cl);
  cl.add(new THREE.Mesh(new THREE.BoxGeometry(0.316, 0.164, 0.046), black));
  const gplane = new THREE.Mesh(new THREE.PlaneGeometry(0.292, 0.146),
    new THREE.MeshBasicMaterial({ map: gaugeTex }));
  gplane.position.z = 0.025; cl.add(gplane);
  for (const g of [[-0.0684, 'L', 0xff4a2a], [0.0683, 'R', 0xff4a2a]]){
    const piv = new THREE.Group();
    piv.position.set(g[0], 0, 0.028);
    const ndl = new THREE.Mesh(new THREE.BoxGeometry(0.0034, 0.056, 0.0015), B(g[2]));
    ndl.position.y = 0.022;
    piv.add(ndl);
    piv.rotation.z = 2.36;
    cl.add(piv);
    if (g[1] === 'L') gaugeL = piv; else gaugeR = piv;
  }

  /* ===== 方向盘（弧面轮圈 + 辐条 + 按键） ===== */
  const wg = new THREE.Group();
  wg.position.set(0.34, 0.930, -0.66);
  wg.rotation.x = -0.48;
  cockpit.add(wg);
  wg.add(new THREE.Mesh(new THREE.TorusGeometry(0.207, 0.027, 8, 30), leather));
  wg.add(new THREE.Mesh(new THREE.TorusGeometry(0.207, 0.0275, 4, 30), B(0x2a3138)));
  for (const sx of [-1, 1]){
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.095, 0.056), B(0x22282f));
    g.position.set(sx * 0.205, 0, 0); wg.add(g);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.150, 0.036, 0.030), dk3);
    s.position.set(sx * 0.100, -0.062, -0.010); s.rotation.z = sx * 0.55; wg.add(s);
    for (let i = 0; i < 3; i++){
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.008), B(0x4e5862));
      k.position.set(sx * 0.093, -0.032 + i * 0.020, 0.024); wg.add(k);
    }
  }
  wg.add(new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.150, 0.028), dk3));
  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.100, 0.046), B(0x1b2026));
  wg.add(hub);
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.005, 6, 14), B(0xc6d0d9));
  badge.position.z = 0.026; wg.add(badge);

  /* ===== 中控屏（Canvas 界面） ===== */
  const navTex = makeTex(256, 176, (g, W, H) => {
    g.fillStyle = '#08161b'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0f2d35'; g.fillRect(0, 0, W, 26);
    g.fillStyle = '#35e2cf'; g.font = 'bold 13px system-ui, sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('NAV  2.0 km', 10, 14);
    g.fillStyle = '#1b4550';
    g.fillRect(14, 44, 42, 30); g.fillRect(74, 44, 30, 46); g.fillRect(120, 44, 50, 26);
    g.fillRect(30, 92, 36, 34); g.fillRect(96, 104, 44, 26); g.fillRect(160, 92, 40, 40);
    g.beginPath();
    g.moveTo(96, 200); g.lineTo(96, 120); g.lineTo(140, 86); g.lineTo(200, 62);
    g.strokeStyle = '#35e2cf'; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
    g.beginPath(); g.arc(96, 150, 6, 0, 7); g.fillStyle = '#ffe066'; g.fill();
    g.fillStyle = '#0e353d'; g.fillRect(0, H - 26, W, 26);
    g.fillStyle = '#2a6a70'; g.font = '11px system-ui, sans-serif';
    g.fillText('MAP', 12, H - 13); g.fillText('MEDIA', 68, H - 13); g.fillText('CAR', 130, H - 13);
  });
  const sc = new THREE.Group();
  sc.position.set(0.575, 1.140, -0.80);
  sc.rotation.y = -0.20;
  cockpit.add(sc);
  sc.add(new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.138, 0.014), black));
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.184, 0.124), new THREE.MeshBasicMaterial({ map: navTex }));
  sp.position.z = 0.0085; sc.add(sp);

  /* ===== 中央出风 / 中控台 ===== */
  BOX(0.26, 0.16, 0.38, dk2, 0.22, 0.830, -0.42);
  for (let i = 0; i < 2; i++){
    const cu = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.006, 4, 12), dk3);
    cu.position.set(0.155 + i * 0.075, 0.912, -0.46); cu.rotation.x = Math.PI / 2;
    cockpit.add(cu);
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), dk3);
  knob.position.set(0.23, 0.912, -0.30); cockpit.add(knob);

  /* ===== 玻璃反光 / 暗角 ===== */
  const glareTex = makeTex(512, 256, (g, W, H) => {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(200,216,232,0.62)');
    grad.addColorStop(0.22, 'rgba(188,206,224,0.10)');
    grad.addColorStop(1, 'rgba(170,190,210,0.0)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.20;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(60, H); g.lineTo(240, 0); g.lineTo(330, 0); g.lineTo(150, H); g.fill();
    g.beginPath(); g.moveTo(300, H); g.lineTo(470, 0); g.lineTo(505, 0); g.lineTo(335, H); g.fill();
  });
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.56),
    new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide }));
  glare.position.set(0.18, 1.24, -0.90);
  cockpit.add(glare);

  const vig = document.createElement('div');
  vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .4s;'
    + 'background:radial-gradient(ellipse 78% 72% at 50% 44%,rgba(0,0,0,0) 40%,rgba(0,0,0,0.42) 100%)';
  document.body.appendChild(vig);
  cockpit.userData.vig = vig;

  cockpit.visible = false;
  scene.add(cockpit);
})();

scene.add(car);

/* =========================================================
   7. 分块生成
   ========================================================= */
const chunks = new Map();
const chunkQueue = [];

function buildChunk(ci){
  const s0 = ci * CHUNK_LEN;
  const rng = mulberry32(ci * 7919 + 104729);
  const group = new THREE.Group();
  group.position.z = 0;

  /* ---------- 地形 ---------- */
  const ROWS = CHUNK_LEN / 4 + 1;
  const COLS = 48;
  const LAT_MAX = 760;
  const posArr = new Float32Array(ROWS * COLS * 3);
  const colArr = new Float32Array(ROWS * COLS * 3);
  const idxArr = [];
  const rowAmp = new Float32Array(ROWS);
  const rowG  = new Float32Array(ROWS * 6);
  const rowSnow = new Float32Array(ROWS);
  const rowWater = new Float32Array(ROWS);

  const cA = new THREE.Color(), cB = new THREE.Color();
  const g1 = new THREE.Color(), g2 = new THREE.Color();

  for (let r = 0; r < ROWS; r++){
    const s = s0 + r * 4;
    const bp = biomeAt(s);
    rowAmp[r] = lerp(bp.a.amp, bp.b.amp, bp.f);
    rowSnow[r] = lerp(bp.a.snow, bp.b.snow, bp.f);
    rowWater[r] = lerp(bp.a.water, bp.b.water, bp.f);
    cA.setHex(bp.a.g1); cB.setHex(bp.b.g1); g1.copy(cA).lerp(cB, bp.f);
    cA.setHex(bp.a.g2); cB.setHex(bp.b.g2); g2.copy(cA).lerp(cB, bp.f);
    rowG[r * 6 + 0] = g1.r; rowG[r * 6 + 1] = g1.g; rowG[r * 6 + 2] = g1.b;
    rowG[r * 6 + 3] = g2.r; rowG[r * 6 + 4] = g2.g; rowG[r * 6 + 5] = g2.b;
  }

  for (let r = 0; r < ROWS; r++){
    const s = s0 + r * 4;
    const cx = roadX(s), amp = rowAmp[r], ry = roadY(s);
    for (let c = 0; c < COLS; c++){
      const t = (c / (COLS - 1)) * 2 - 1;
      const lat = Math.sign(t || 1) * Math.pow(Math.abs(t), 2.0) * LAT_MAX;
      const y = ry * (1 - smooth(70, 300, Math.abs(lat))) + terrainY(s, lat, amp, rowWater[r]);
      const i3 = (r * COLS + c) * 3;
      posArr[i3]     = cx + lat;
      posArr[i3 + 1] = y;
      posArr[i3 + 2] = -s;

      // 顶点色：低处 g1 → 高处 g2，加噪声，雪线以上转白
      const up = clamp((y + 6) / 34, 0, 1);
      const nz = vnoise(s * 0.08 + 3.1, lat * 0.08 + 7.7);
      let mix = clamp(up * 0.85 + nz * 0.28 - 0.12, 0, 1);
      const r1 = rowG[r * 6], g_1 = rowG[r * 6 + 1], b1 = rowG[r * 6 + 2];
      const r2 = rowG[r * 6 + 3], g_2 = rowG[r * 6 + 4], b2 = rowG[r * 6 + 5];
      let cr = lerp(r1, r2, mix), cg = lerp(g_1, g_2, mix), cb = lerp(b1, b2, mix);
      const sn = rowSnow[r];
      if (sn > 0){
        const snowMix = clamp((y - 12) / 26, 0, 1) * sn * (0.65 + nz * 0.5);
        cr = lerp(cr, 0.94, snowMix); cg = lerp(cg, 0.96, snowMix); cb = lerp(cb, 0.99, snowMix);
      }
      let shade = 0.92 + nz * 0.16;
      if (y < -1.0) shade *= lerp(1, 0.62, clamp((-y) / 9, 0, 1));
      colArr[i3] = cr * shade; colArr[i3 + 1] = cg * shade; colArr[i3 + 2] = cb * shade;
    }
  }
  for (let r = 0; r < ROWS - 1; r++){
    for (let c = 0; c < COLS - 1; c++){
      const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
      idxArr.push(a, b, d, b, e, d);
    }
  }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  tGeo.setIndex(idxArr);
  tGeo.computeVertexNormals();
  tGeo.computeBoundingSphere();
  const tMesh = new THREE.Mesh(tGeo, M.terra);
  tMesh.receiveShadow = true;
  group.add(tMesh);

  /* ---------- 路面 ---------- */
  const RC = 5;
  const rPos = new Float32Array(ROWS * RC * 3);
  const rUv  = new Float32Array(ROWS * RC * 2);
  const rIdx = [];
  for (let r = 0; r < ROWS; r++){
    const s = s0 + r * 4;
    const cx = roadX(s), ry = roadY(s);
    const dx = roadDX(s);
    // 沿法线方向偏移，使路面宽度在弯道处保持一致
    const nx = 1 / Math.sqrt(1 + dx * dx), nz = dx / Math.sqrt(1 + dx * dx);
    for (let c = 0; c < RC; c++){
      const t = c / (RC - 1);
      const lat = (t * 2 - 1) * ROAD_HALF;
      const i3 = (r * RC + c) * 3, i2 = (r * RC + c) * 2;
      rPos[i3]     = cx + nx * lat;
      rPos[i3 + 1] = ry + 0.06;
      rPos[i3 + 2] = -s + nz * lat;
      rUv[i2] = t;
      rUv[i2 + 1] = s / 8;
    }
  }
  for (let r = 0; r < ROWS - 1; r++){
    for (let c = 0; c < RC - 1; c++){
      const a = r * RC + c, b = a + 1, d = a + RC, e = d + 1;
      rIdx.push(a, b, d, b, e, d);
    }
  }
  const rdGeo = new THREE.BufferGeometry();
  rdGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  rdGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
  rdGeo.setIndex(rIdx);
  rdGeo.computeVertexNormals();
  const rdMesh = new THREE.Mesh(rdGeo, M.road);
  rdMesh.receiveShadow = true;
  group.add(rdMesh);

  /* ---------- 道具 ---------- */
  const b = new Builder();
  const tint = new THREE.Color();

  const addTree = (kind, x, y, z, s, bp) => {
    const sc = 0.8 + rng() * 0.75;
    const ry = rng() * Math.PI * 2;
    const rr2 = (a, bb) => a + rng() * (bb - a);

    if (kind === 'pine'){
      const h = 8.2 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.16 * sc, z, ry, 1.75 * sc, 0.36 * sc, 1.75 * sc), C.trunkD, 0.05);
      b.add(TPL.cyl5, mat(x, y + h * 0.30, z, ry, 0.66 * sc, h * 0.62, 0.66 * sc), C.trunk, 0.05);
      const snw = bp ? lerp(bp.a.snow, bp.b.snow, bp.f) : 0;
      for (let i = 0; i < 6; i++){
        const t = i / 5;
        const rad = (2.55 - 1.95 * t) * sc;
        const hh = (2.30 - 0.98 * t) * sc;
        const cy = y + h * (0.20 + 0.132 * i);
        b.add(TPL.cone,
          mat(x + rr2(-0.11, 0.11) * sc, cy + hh * 0.5, z + rr2(-0.11, 0.11) * sc,
              ry + i * 0.92, rad, hh, rad),
          i % 2 ? C.pine2 : C.pine, 0.09);
        // 高处积雪
        if (snw > 0.4 && i >= 2){
          b.add(TPL.cone,
            mat(x, cy + hh * 0.735, z, ry + i * 0.92 + 0.3,
                rad * 1.00, hh * 0.44, rad * 1.00), C.snowC, 0.03);
        }
      }
    } else if (kind === 'palm'){
      const h = 8.8 * sc;
      const lean = 0.10 + rng() * 0.16;
      for (let i = 0; i < 4; i++){
        const t0 = i / 4, t1 = (i + 1) / 4, seg = h / 4;
        const b0 = lean * h * t0 * t0 * 1.6, b1 = lean * h * t1 * t1 * 1.6;
        b.add(TPL.cyl5,
          mat(x + (b0 + b1) * 0.5, y + h * (t0 + t1) * 0.5, z, ry,
              (0.40 - 0.07 * i) * sc, seg * 1.04, (0.40 - 0.07 * i) * sc, 0, -(b1 - b0) / seg),
          C.wood, 0.05);
      }
      const tx = x + lean * h * 1.6, ty = y + h, tz = z;
      for (let i = 0; i < 10; i++){
        const a = (i / 10) * Math.PI * 2 + rng() * 0.35;
        b.add(TPL.cone,
          mat(tx + Math.cos(a) * 1.75, ty + 0.02, tz + Math.sin(a) * 1.75,
              -a + Math.PI / 2, 3.1, 0.26, 0.95, 0.55 + rng() * 0.35, 0.0),
          i % 2 ? C.palmL : C.leaf, 0.10);
      }
      for (let i = 0; i < 3; i++){
        const a = ry + i * 2.09;
        b.add(TPL.ico, mat(tx + Math.cos(a) * 0.42, ty - 0.24, tz + Math.sin(a) * 0.42, a,
            0.26, 0.24, 0.26), C.trunkD, 0.08);
      }
    } else if (kind === 'cactus'){
      const h = 3.6 * sc;
      b.add(TPL.cyl, mat(x, y + h * 0.5, z, ry, 1.05 * sc, h, 1.05 * sc), C.cactus, 0.09);
      b.add(TPL.ico, mat(x, y + h * 0.98, z, ry, 0.55 * sc, 0.40 * sc, 0.55 * sc), C.cactus, 0.08);
      b.add(TPL.cyl, mat(x + 0.82 * sc, y + h * 0.62, z, 0, 0.60 * sc, 1.50 * sc, 0.60 * sc), C.cactus, 0.09);
      b.add(TPL.cyl, mat(x + 0.82 * sc, y + h * 0.92, z, 0, 0.40 * sc, 0.88 * sc, 0.40 * sc), C.cactus, 0.09);
      b.add(TPL.cyl, mat(x - 0.72 * sc, y + h * 0.50, z + 0.1 * sc, 0, 0.50 * sc, 1.15 * sc, 0.50 * sc), C.cactus, 0.09);
      for (let i = 0; i < 4; i++){
        const a = ry + i * 1.57;
        b.add(TPL.cone,
          mat(x + Math.cos(a) * 0.50 * sc, y + h * (0.30 + i * 0.16), z + Math.sin(a) * 0.50 * sc,
              a, 0.15 * sc, 0.50 * sc, 0.15 * sc, 0, 1.57), C.grassD, 0.06);
      }
    } else if (kind === 'sakura'){
      const h = 4.8 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.15 * sc, z, ry, 1.15 * sc, 0.30 * sc, 1.15 * sc), C.trunkD, 0.05);
      b.add(TPL.cyl5, mat(x, y + h * 0.30, z, ry, 0.60 * sc, h * 0.62, 0.60 * sc), C.trunk, 0.05);
      for (let i = 0; i < 3; i++){
        const a = ry + i * 2.09 + rng() * 0.5;
        b.add(TPL.cyl5,
          mat(x + Math.cos(a) * 0.72 * sc, y + h * 0.68, z + Math.sin(a) * 0.72 * sc,
              a, 0.19 * sc, 1.70 * sc, 0.19 * sc, 0, 1.0), C.trunk, 0.05);
      }
      for (let i = 0; i < 7; i++){
        const a = ry + i * 0.898 + rr2(-0.28, 0.28);
        const dd = (0.55 + (i % 3) * 0.62) * sc;
        const rad = (1.55 - (i % 4) * 0.19) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + h * (0.74 + (i % 3) * 0.075), z + Math.sin(a) * dd,
              a, rad, rad * 0.78, rad),
          i % 2 ? C.sakura : C.sakura2, 0.10);
      }
      for (let k = 0; k < 6; k++){
        const a = rng() * Math.PI * 2, dd = (0.9 + rng() * 2.8) * sc;
        b.add(TPL.ico, mat(x + Math.cos(a) * dd, y + 0.09, z + Math.sin(a) * dd, 0,
            0.17, 0.05, 0.17), C.sakura2, 0.05);
      }
    } else if (kind === 'birch'){
      const h = 8.0 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.11 * sc, z, ry, 0.64 * sc, 0.22 * sc, 0.64 * sc), C.trunkD, 0.04);
      b.add(TPL.cyl5, mat(x, y + h * 0.46, z, ry, 0.34 * sc, h * 0.92, 0.34 * sc), C.birch, 0.03);
      for (let i = 0; i < 2; i++){
        const a = ry + i * 2.6 + 0.6;
        b.add(TPL.cyl5,
          mat(x + Math.cos(a) * 0.36 * sc, y + h * 0.74, z + Math.sin(a) * 0.36 * sc,
              a, 0.14 * sc, h * 0.38, 0.14 * sc, 0, 0.62), C.birch, 0.03);
      }
      for (let i = 0; i < 4; i++){
        const a = ry + i * 1.571 + rr2(-0.3, 0.3);
        const dd = (0.50 + (i % 2) * 0.70) * sc;
        const rad = (1.42 - (i % 3) * 0.18) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + h * (0.82 + (i % 2) * 0.10), z + Math.sin(a) * dd,
              a, rad, rad * 0.95, rad),
          i % 2 ? C.amber2 : C.amber, 0.11);
      }
      b.add(TPL.ico, mat(x, y + h * 1.00, z, ry, 1.10 * sc, 0.95 * sc, 1.10 * sc), C.amber2, 0.10);
    } else if (kind === 'spike'){
      const h = 3.2 * sc;
      b.add(TPL.pyr, mat(x, y + h * 0.5, z, ry, 1.05 * sc, h, 1.05 * sc), C.obsidian, 0.10);
      for (let i = 0; i < 3; i++){
        const a = ry + i * 2.09;
        const dd = (0.72 + i * 0.16) * sc;
        const hh = h * (0.52 - i * 0.10);
        b.add(TPL.pyr,
          mat(x + Math.cos(a) * dd, y + hh * 0.5, z + Math.sin(a) * dd, ry + i,
              0.44 * sc, hh, 0.44 * sc),
          i % 2 ? C.obsidian2 : C.obsidian, 0.10);
      }
      for (let i = 0; i < 3; i++){
        const a = rng() * 6.28, dd = (1.1 + rng() * 0.9) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + 0.06 * sc, z + Math.sin(a) * dd, 0,
              0.34 * sc, 0.12 * sc, 0.34 * sc), C.obsidian2, 0.08);
      }
    } else if (kind === 'glow'){
      const h = 2.6 * sc;
      b.add(TPL.cyl5, mat(x, y + h * 0.34, z, ry, 0.26 * sc, h * 0.68, 0.26 * sc), C.mushStem, 0.05);
      b.add(TPL.ico, mat(x, y + h * 0.72, z, ry, 1.05 * sc, 0.42 * sc, 1.05 * sc), C.glowC, 0.12);
      b.add(TPL.ico, mat(x, y + h * 0.75, z, ry + 0.6, 0.70 * sc, 0.28 * sc, 0.70 * sc), C.glowC2, 0.10);
      for (let k = 0; k < 4; k++){
        const a = rng() * Math.PI * 2, dd = (0.6 + rng() * 1.5) * sc;
        const s2 = 0.5 + rng() * 0.6;
        const mx = x + Math.cos(a) * dd, mz = z + Math.sin(a) * dd;
        b.add(TPL.cyl5, mat(mx, y + 0.20 * s2 * sc, mz, a, 0.13 * sc, 0.40 * s2 * sc, 0.13 * sc), C.mushStem, 0.05);
        b.add(TPL.ico, mat(mx, y + 0.42 * s2 * sc, mz, a, 0.44 * s2 * sc, 0.19 * s2 * sc, 0.44 * s2 * sc), C.glowC, 0.10);
      }
    } else {
      const h = 5.6 * sc;
      b.add(TPL.cyl5, mat(x, y + 0.15 * sc, z, ry, 1.30 * sc, 0.30 * sc, 1.30 * sc), C.trunkD, 0.05);
      b.add(TPL.cyl5, mat(x, y + h * 0.34, z, ry, 0.74 * sc, h * 0.68, 0.74 * sc), C.trunk, 0.05);
      for (let i = 0; i < 6; i++){
        const a = ry + i * 1.047 + rr2(-0.26, 0.26);
        const dd = (0.60 + (i % 3) * 0.72) * sc;
        const rad = (1.80 - (i % 3) * 0.30) * sc;
        b.add(TPL.ico,
          mat(x + Math.cos(a) * dd, y + h * (0.72 + (i % 3) * 0.10), z + Math.sin(a) * dd,
              a, rad, rad * 0.82, rad),
          i % 2 ? C.leaf2 : C.leaf, 0.10);
      }
      b.add(TPL.ico, mat(x, y + h * 0.98, z, ry, 1.45 * sc, 1.10 * sc, 1.45 * sc), C.leaf2, 0.10);
    }
  };

  const addRock = (x, y, z) => {
    const sc = 0.7 + rng() * 2.2;
    const bp = biomeAt(-z);
    const snowAmt = lerp(bp.a.snow, bp.b.snow, bp.f);
    const isRed = rng() < 0.5;
    const custom = (bp.f < 0.5 ? bp.a.rockC : bp.b.rockC);
    if (custom) tint.setHex(custom).lerp(C.rockD, rng() * 0.3);
    else tint.copy(isRed ? C.rockR : C.rock).lerp(C.rockD, rng() * 0.5);
    const base = tint.clone();
    const baseH = tint.getHSL({}).h;
    // 主石
    b.add(TPL.ico, mat(x, y + sc * 0.40, z, rng() * 6.28,
        sc * (1.0 + rng() * 0.42), sc * (0.60 + rng() * 0.42), sc * (1.0 + rng() * 0.42),
        rng() * 0.32, rng() * 0.32), tint, 0.09);
    // 伴生石块
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++){
      const a = rng() * 6.28, dd = sc * (0.78 + rng() * 0.62);
      const s2 = sc * (0.26 + rng() * 0.36);
      const t2 = base.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.07);
      b.add(TPL.ico,
        mat(x + Math.cos(a) * dd, y + s2 * 0.36, z + Math.sin(a) * dd, rng() * 6.28,
            s2, s2 * 0.74, s2, rng() * 0.40, rng() * 0.40), t2, 0.09);
    }
    // 雪盖
    if (snowAmt > 0.45){
      b.add(TPL.ico, mat(x, y + sc * 0.72, z, rng() * 6.28,
          sc * (1.02 + rng() * 0.3), sc * (0.30 + rng() * 0.2), sc * (1.02 + rng() * 0.3),
          rng() * 0.2, rng() * 0.2), C.snowC, 0.04);
    }
    // 底部碎石堆
    for (let i = 0; i < 3; i++){
      const a = rng() * 6.28, dd = sc * (0.9 + rng() * 0.5);
      const s3 = sc * (0.12 + rng() * 0.14);
      b.add(TPL.ico,
        mat(x + Math.cos(a) * dd, y + s3 * 0.5, z + Math.sin(a) * dd, rng() * 6.28,
            s3, s3 * 0.8, s3, rng() * 0.5, rng() * 0.5),
        base.clone().offsetHSL(0, 0, -0.05), 0.10);
    }
  };

  // 植被循环
  const STEPS = Math.ceil(CHUNK_LEN / 3.4);
  for (let i = 0; i < STEPS; i++){
    const s = s0 + i * 3.4 + rng() * 3.4;
    const z = -s;
    const bp = biomeAt(s);
    const f = bp.f;
    const dens = lerp(bp.a.tree, bp.b.tree, f);
    const rockD = lerp(bp.a.rock, bp.b.rock, f);
    const grassD = lerp(bp.a.grass, bp.b.grass, f);
    const flowerD = lerp(bp.a.flower, bp.b.flower, f);
    const kind = rng() < f ? bp.b.kind : bp.a.kind;
    const amp = lerp(bp.a.amp, bp.b.amp, f);
    const water = lerp(bp.a.water, bp.b.water, f);

    for (const side of [-1, 1]){
      // 树
      if (rng() < dens * 0.76){
        const lat = side * (11.5 + Math.pow(rng(), 1.5) * 195);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y < roadY(s) - 0.7) continue;
        addTree(kind, x, y, z, s, bp);
      }
      // 雪丘
      const snowD = lerp(bp.a.snow, bp.b.snow, f);
      if (snowD > 0.4 && rng() < 0.75){
        const lat = side * (8.5 + Math.pow(rng(), 1.4) * 90);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y >= roadY(s) - 0.5){
          const w2 = 1.5 + rng() * 2.3, h2 = 0.50 + rng() * 0.55;
          const ry2 = rng() * 6.28;
          b.add(TPL.ico, mat(x, y + h2 * 0.26, z, ry2, w2, h2, w2 * (0.72 + rng() * 0.45),
              rng() * 0.14, rng() * 0.14), C.snowD, 0.04);
          b.add(TPL.ico, mat(x + (rng() - 0.5) * w2 * 0.55, y + h2 * 0.62, z + (rng() - 0.5) * w2 * 0.5,
              ry2 + 0.9, w2 * (0.48 + rng() * 0.22), h2 * 0.62, w2 * (0.42 + rng() * 0.22),
              rng() * 0.2, rng() * 0.2), C.snowC, 0.04);
        }
      }
      // 石
      if (rng() < rockD * 0.42){
        const lat = side * (12 + Math.pow(rng(), 1.3) * 190);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y < roadY(s) - 0.7) continue;
        addRock(x, y, z);
      }
      // 草簇 / 花
      if (rng() < grassD * 0.55){
        const lat = side * (7.5 + Math.pow(rng(), 1.2) * 60);
        const x = roadX(s) + lat;
        const y = groundY(s, lat, amp, water);
        if (y < roadY(s) - 0.4) continue;
        const n = 3 + Math.floor(rng() * 3);
        for (let k = 0; k < n; k++){
          const ox = (rng() - 0.5) * 1.9, oz = (rng() - 0.5) * 1.9;
          const gh = 0.22 + rng() * 0.26;
          const ln = (rng() - 0.5) * 0.40;
          b.add(TPL.cone,
            mat(x + ox, y + gh * 0.46, z + oz, rng() * 6.28,
                0.26 + rng() * 0.12, gh, 0.26 + rng() * 0.12, ln, ln * 0.7),
            rng() < 0.5 ? C.grass : C.grassD, 0.13);
        }
        if (rng() < flowerD){
          for (let k = 0; k < 4; k++){
            const ox = (rng() - 0.5) * 3.0, oz = (rng() - 0.5) * 3.0;
            const fc = rng();
            tint.setHex(fc < 0.35 ? 0xf0d34c : fc < 0.65 ? 0xe9e7dd : fc < 0.85 ? 0xd97ba8 : 0xa87fd0);
            const fh = 0.34 + rng() * 0.30;
            const fx = x + ox, fz = z + oz;
            b.add(TPL.cyl, mat(fx, y + fh * 0.5, fz, 0, 0.05, fh, 0.05), C.grassD, 0.08);
            b.add(TPL.ico, mat(fx, y + fh, fz, rng() * 6.28, 0.115, 0.085, 0.115), tint, 0.06);
          }
        }
      }
    }
  }

  // 路边反光柱
  for (let s = Math.ceil(s0 / 24) * 24; s < s0 + CHUNK_LEN; s += 24){
    for (const side of [-1, 1]){
      const lat = side * (ROAD_HALF + 1.15);
      const x = roadX(s) + lat;
      const ry0 = roadY(s);
      b.add(TPL.box, mat(x, ry0 + 0.06, -s, 0, 0.32, 0.12, 0.32), C.rockD, 0.04);
      b.add(TPL.box, mat(x, ry0 + 0.52, -s, 0, 0.125, 0.90, 0.125), C.post, 0.04);
      b.add(TPL.box, mat(x, ry0 + 0.90, -s, 0, 0.145, 0.13, 0.145), C.post, 0.03);
      b.add(TPL.box, mat(x, ry0 + 1.00, -s, 0, 0.155, 0.11, 0.155),
            side > 0 ? C.white : new THREE.Color(0xe35a46), 0.02);
    }
  }

  // 波形护栏（部分路段，单侧）
  if (rng() < 0.5){
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (ROAD_HALF + 1.9);
    const start = s0 + rng() * 24;
    const len = 45 + rng() * 70;
    for (let s = start; s < Math.min(s0 + CHUNK_LEN, start + len); s += 3){
      const x = roadX(s) + lat, ry = roadY(s);
      const yawL = -Math.atan(roadDX(s));
      const sx2 = x - side * 0.06;
      b.add(TPL.box, mat(x, ry + 0.42, -s, yawL, 0.10, 0.90, 0.10), C.metal, 0.05);
      b.add(TPL.box, mat(x, ry + 0.93, -s, yawL, 0.15, 0.06, 0.15), C.metal, 0.04);
      // 波形梁：上下两片错开，模拟 W 形断面
      b.add(TPL.box, mat(sx2, ry + 0.76, -s - 1.5, yawL, 0.055, 0.10, 3.02), C.metal, 0.06);
      b.add(TPL.box, mat(sx2 - side * 0.035, ry + 0.63, -s - 1.5, yawL, 0.05, 0.13, 3.02), C.metal, 0.07);
      b.add(TPL.box, mat(sx2, ry + 0.50, -s - 1.5, yawL, 0.055, 0.10, 3.02), C.metal, 0.06);
    }
  }

  // 小镇元素
  const townF = lerp(biomeAt(s0).a.town, biomeAt(s0).b.town, biomeAt(s0).f);
  if (townF > 0.35){
    for (let i = 0; i < 5; i++){
      if (rng() > townF * 0.95) continue;
      const s = s0 + rng() * CHUNK_LEN;
      const side = rng() < 0.5 ? -1 : 1;
      const lat = side * (26 + rng() * 34);
      const x = roadX(s) + lat;
      const y = groundY(s, lat, 1.0, 0);
      const z = -s;
      const w = 5 + rng() * 4, h = 3 + rng() * 2.4, d = 5 + rng() * 4;
      const ry = rng() * 0.4 - 0.2;
      const wc = rng();
      tint.setHex(wc < 0.4 ? 0xe4d8c0 : wc < 0.7 ? 0xd8cfc0 : 0xc9d3d8);
      const roofC = rng() < 0.5 ? C.roof : C.roof2;
      // 勒脚 + 墙体
      b.add(TPL.box, mat(x, y + 0.14, z, ry, w * 1.02, 0.28, d * 1.02), C.rockD, 0.04);
      b.add(TPL.box, mat(x, y + h / 2 + 0.20, z, ry, w, h, d), tint, 0.04);
      // 屋顶（挑檐 + 坡面）
      b.add(TPL.box, mat(x, y + h + 0.26, z, ry, w * 1.12, 0.18, d * 1.12), C.wood, 0.04);
      b.add(TPL.pyr, mat(x, y + h + 1.16, z, ry + Math.PI / 4, w * 0.82, 2.0, d * 0.82), roofC, 0.05);
      b.add(TPL.box, mat(x, y + h + 2.16, z, ry, 0.22, 0.34, 0.22), C.rockD, 0.03);
      // 屋顶烟囱
      b.add(TPL.box, mat(x + Math.cos(ry) * (w * 0.28), y + h + 1.55, z + Math.sin(ry) * (w * 0.28), ry, 0.62, 1.6, 0.62), C.roof2, 0.04);
      b.add(TPL.box, mat(x + Math.cos(ry) * (w * 0.28), y + h + 2.38, z + Math.sin(ry) * (w * 0.28), ry, 0.76, 0.14, 0.76), C.rockD, 0.03);
      // 门廊
      for (const px of [-w * 0.34, w * 0.34])
        b.add(TPL.box, mat(x + px, y + h * 0.30, z - d / 2 - 1.5, ry, 0.22, h * 0.60, 0.22), C.wood, 0.04);
      b.add(TPL.box, mat(x, y + h * 0.60, z - d / 2 - 1.6, ry, w * 0.90, 0.20, 2.3), C.wood, 0.04);
      b.add(TPL.box, mat(x, y + h * 0.62, z - d / 2 - 1.6, ry, w * 0.94, 0.10, 2.5), roofC, 0.04);
      // 门
      b.add(TPL.box, mat(x, y + 1.02, z - d / 2 - 0.06, ry, 1.02, 2.02, 0.10), C.wood, 0.03);
      b.add(TPL.box, mat(x + 0.34, y + 1.00, z - d / 2 - 0.13, ry, 0.09, 0.09, 0.05), C.metal, 0.02);
      // 台阶
      b.add(TPL.box, mat(x, y + 0.10, z - d / 2 - 0.72, ry, 1.5, 0.20, 0.70), C.rock, 0.03);
      b.add(TPL.box, mat(x, y + 0.28, z - d / 2 - 0.36, ry, 1.5, 0.18, 0.42), C.rock, 0.03);
      // 窗（窗框 + 玻璃）
      for (let k = -1; k <= 1; k++){
        if (k === 0) continue;
        const wx = x + Math.cos(ry) * (k * w * 0.29);
        const wz = z + Math.sin(ry) * (k * w * 0.29) - d / 2 - 0.05;
        b.add(TPL.box, mat(wx, y + h * 0.60, wz, ry, 1.26, 1.02, 0.10), C.wood, 0.03);
        b.add(TPL.box, mat(wx, y + h * 0.60, wz - 0.07, ry, 1.06, 0.84, 0.05), C.glassY, 0.03);
      }
    }
    // 加油站
    if (rng() < 0.55){
      const s = s0 + 26 + rng() * (CHUNK_LEN - 60);
      const side = rng() < 0.5 ? -1 : 1;
      const lat = side * 27;
      const x = roadX(s) + lat, z = -s;
      const y = groundY(s, lat, 1.0, 0);
      b.add(TPL.box, mat(x, y + 4.2, z, 0, 12.5, 0.45, 9.0), C.wall, 0.03);
      b.add(TPL.box, mat(x, y + 3.90, z, 0, 12.9, 0.22, 9.4), C.roof, 0.03);
      b.add(TPL.box, mat(x, y + 3.78, z, 0, 12.1, 0.10, 8.7), C.glassY, 0.02);
      for (const ox of [-5, 5]) for (const oz of [-3.2, 3.2]){
        b.add(TPL.box, mat(x + ox, y + 1.95, z + oz, 0, 0.42, 3.9, 0.42), C.metal, 0.04);
        b.add(TPL.box, mat(x + ox, y + 0.10, z + oz, 0, 0.68, 0.22, 0.68), C.rockD, 0.03);
      }
      // 便利店
      b.add(TPL.box, mat(x + 10.5, y + 1.6, z - 1.5, 0, 6.4, 3.2, 5.4), C.wall2, 0.03);
      b.add(TPL.box, mat(x + 10.5, y + 3.30, z - 1.5, 0, 6.9, 0.20, 5.9), C.roof, 0.03);
      b.add(TPL.pyr, mat(x + 10.5, y + 3.95, z - 1.5, Math.PI / 4, 5.0, 1.2, 4.2), C.roof, 0.03);
      b.add(TPL.box, mat(x + 10.5, y + 1.7, z + 1.3, 0, 5.4, 1.3, 0.10), C.glassY, 0.03);
      b.add(TPL.box, mat(x + 10.5, y + 1.05, z + 1.42, 0, 1.0, 2.1, 0.10), C.wood, 0.03);
      // 加油机
      for (const ox of [-1.6, 1.6]){
        b.add(TPL.box, mat(x + ox, y + 0.18, z + 1.6, 0, 1.05, 0.36, 0.85), C.rockD, 0.03);
        b.add(TPL.box, mat(x + ox, y + 0.92, z + 1.6, 0, 0.86, 1.30, 0.66), C.white, 0.03);
        b.add(TPL.box, mat(x + ox, y + 1.42, z + 1.96, 0, 0.62, 0.34, 0.06), C.signG, 0.03);
        b.add(TPL.box, mat(x + ox + 0.40, y + 0.85, z + 1.24, 0, 0.16, 0.60, 0.16), C.metal, 0.03);
      }
      // 价格牌
      b.add(TPL.box, mat(x - 9, y + 1.9, z + 4.6, 0, 0.28, 3.8, 0.28), C.metal, 0.03);
      b.add(TPL.box, mat(x - 9, y + 3.9, z + 4.6, 0, 3.0, 1.9, 0.24), C.signB, 0.03);
      b.add(TPL.box, mat(x - 9, y + 3.9, z + 4.46, 0, 2.5, 1.5, 0.06), C.white, 0.02);
    }

    // 路灯
    for (let ls = Math.ceil(s0 / 54) * 54; ls < s0 + CHUNK_LEN; ls += 54){
      const side = ls % 108 < 54 ? 1 : -1;
      const lat = side * (ROAD_HALF + 2.6);
      const x = roadX(ls) + lat, ry3 = roadY(ls);
      b.add(TPL.cyl, mat(x, ry3 + 0.16, -ls, 0, 0.44, 0.32, 0.44), C.rockD, 0.04);
      b.add(TPL.cyl, mat(x, ry3 + 3.05, -ls, 0, 0.155, 6.0, 0.155), C.lamp, 0.03);
      b.add(TPL.cyl, mat(x, ry3 + 6.10, -ls, 0, 0.20, 0.34, 0.20), C.lamp, 0.03);
      // 弯臂：两段折线
      b.add(TPL.box, mat(x - side * 0.62, ry3 + 6.30, -ls, 0, 1.30, 0.13, 0.13, 0, side * 0.22), C.lamp, 0.03);
      b.add(TPL.box, mat(x - side * 1.72, ry3 + 6.52, -ls, 0, 1.10, 0.12, 0.12), C.lamp, 0.03);
      // 灯罩（梯形罩 + 发光片）
      b.add(TPL.box, mat(x - side * 2.30, ry3 + 6.46, -ls, 0, 1.00, 0.14, 0.60), C.lamp, 0.03);
      b.add(TPL.box, mat(x - side * 2.30, ry3 + 6.34, -ls, 0, 0.86, 0.10, 0.48), C.glassY, 0.02);
    }

    // 电线杆
    for (let s = Math.ceil(s0 / 46) * 46; s < s0 + CHUNK_LEN; s += 46){
      const side = -1;
      const lat = side * (ROAD_HALF + 3.2);
      const x = roadX(s) + lat;
      const ry1 = roadY(s);
      b.add(TPL.cyl, mat(x, ry1 + 4.2, -s, 0, 0.28, 8.4, 0.28), C.wood, 0.04);
      b.add(TPL.box, mat(x, ry1 + 7.9, -s, 0, 2.6, 0.16, 0.16), C.wood, 0.04);
    }
  }

  // 广告牌 / 路牌（稀疏）
  if (rng() < 0.45){
    const s = s0 + rng() * CHUNK_LEN;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (ROAD_HALF + 4.5);
    const x = roadX(s) + lat;
    const ry2 = roadY(s);
    b.add(TPL.cyl, mat(x, ry2 + 1.6, -s, 0, 0.22, 3.2, 0.22), C.metal, 0.03);
    b.add(TPL.box, mat(x, ry2 + 3.6, -s, 0, 0.24, 1.5, 2.6), rng() < 0.5 ? C.signG : C.signB, 0.03);
  }

  /* ---------- 巨型地标 ---------- */
  addLandmarks(b, s0, ci, rng);

  const pg = b.build();
  if (pg){
    const pm = new THREE.Mesh(pg, M.props);
    pm.castShadow = true;
    pm.receiveShadow = true;
    group.add(pm);
  }

  scene.add(group);
  chunks.set(ci, { group, s0 });
}

function addLandmarks(b, s0, ci, rng){
  const kind = ((ci % 4) + 4) % 4;
  const cm = new THREE.Color();

  if (kind === 0){
    // 悬浮岛：倒锥岩体 + 草皮 + 树 + 垂下的瀑布
    const s = s0 + 52 + rng() * 12;
    const side = rng() < 0.5 ? -1 : 1;
    const lx = roadX(s) + side * (330 + rng() * 210);
    const ly = roadY(s) + 84 + rng() * 60;
    const lz = -s;
    cm.setHex(0x7c766d);
    b.add(TPL.cone, mat(lx, ly - 18, lz, rng() * 6, 50, 46, 48, Math.PI, 0), cm, 0.14);
    cm.setHex(0x6d9a52);
    b.add(TPL.cyl, mat(lx, ly + 1.5, lz, 0, 49, 9, 47), cm, 0.10);
    cm.setHex(0x7a756b);
    b.add(TPL.ico, mat(lx - 26, ly + 6, lz + 14, rng() * 6, 12, 9, 11), cm, 0.12);
    for (let i = 0; i < 7; i++){
      const a = rng() * 6.283, r = 8 + rng() * 32;
      cm.setHex(i % 2 ? 0x396a44 : 0x447a4c);
      b.add(TPL.cone, mat(lx + Math.cos(a) * r, ly + 10, lz + Math.sin(a) * r,
        rng() * 6, 3.6 + rng() * 2, 13 + rng() * 8, 3.6 + rng() * 2), cm, 0.10);
    }
    cm.setHex(0xd2e9f6);
    b.add(TPL.box, mat(lx + 26, ly - 30, lz + 8, 0.25, 5.2, 56, 1.8), cm, 0.05);
    b.add(TPL.box, mat(lx - 16, ly - 40, lz - 16, 0.60, 3.6, 72, 1.6), cm, 0.05);
  } else if (kind === 1){
    // 彩虹拱门：七道半环横跨公路
    const s = s0 + 60;
    const cx = roadX(s), cy = roadY(s), cz = -s;
    const RA = [0xe8443a, 0xf2913c, 0xf0d24a, 0x54b95c, 0x3f86d6, 0x4048ae, 0x8d4bb2];
    for (let i = 0; i < 7; i++){
      cm.setHex(RA[i]);
      const R = 54 - i * 2.3;
      b.add(TPL.arc, mat(cx, cy + 2, cz, 0, R, R, R), cm, 0.02);
    }
  } else if (kind === 2){
    // 巨型石像
    const s = s0 + 62;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (92 + rng() * 38);
    const lx = roadX(s) + lat;
    const lz = -s;
    const gy = groundY(s, lat, 1, 0) - 8;
    const fx = -side;
    cm.setHex(0x9c9182);
    b.add(TPL.box, mat(lx, gy + 8, lz, 0, 36, 16, 30), cm, 0.10);
    cm.setHex(0xa89a88);
    b.add(TPL.box, mat(lx, gy + 34, lz, 0, 27, 36, 21), cm, 0.09);
    b.add(TPL.box, mat(lx, gy + 42, lz, 0, 34, 6, 24), cm, 0.08);
    b.add(TPL.box, mat(lx, gy + 64, lz, 0, 19, 22, 18), cm, 0.08);
    b.add(TPL.box, mat(lx + fx * 9.8, gy + 63, lz, 0, 5.5, 9, 7), cm, 0.06);
    cm.setHex(0x6d6357);
    b.add(TPL.box, mat(lx + fx * 9.4, gy + 69, lz - 4.6, 0, 4.4, 3.2, 3), cm, 0.04);
    b.add(TPL.box, mat(lx + fx * 9.4, gy + 69, lz + 4.6, 0, 4.4, 3.2, 3), cm, 0.04);
    cm.setHex(0xc0b49f);
    b.add(TPL.box, mat(lx, gy + 77, lz, 0, 23, 5, 20), cm, 0.07);
  }
}

function disposeChunk(ci){
  const rec = chunks.get(ci);
  if (!rec) return;
  rec.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  scene.remove(rec.group);
  chunks.delete(ci);
}

function ensureChunks(force){
  const d = state.dist;
  const iMin = Math.floor((d - CHUNKS_BEHIND * CHUNK_LEN) / CHUNK_LEN);
  const iMax = Math.floor((d + CHUNKS_AHEAD * CHUNK_LEN) / CHUNK_LEN);

  // 回收
  for (const ci of [...chunks.keys()]){
    if (ci < iMin - 1 || ci > iMax + 1) disposeChunk(ci);
  }
  // 生成（分帧）
  let made = 0;
  const limit = force ? 99 : 1;
  for (let ci = iMin; ci <= iMax && made < limit; ci++){
    if (!chunks.has(ci)){ buildChunk(ci); made++; }
  }
}

/* =========================================================
   8. 状态 & 控制
   ========================================================= */
const state = {
  fovBase: 58,
  dist: 0,
  speed: 0,
  lat: 0,
  latVel: 0,
  maxSpeed: 62,
  camMode: 0,
  started: false,
  lastBiome: -1,
  toastTimer: 0,
  fps: 60,
  shake: 0,
  combo: 0, bestCombo: 0, score: 0, boost: 0.4, warpCd: 0, prevDist: 0, flashA: 0, hitCd: 0, eggT: 55
};


/* =========================================================
   10.5 路上其他车辆 + 彩蛋
   ========================================================= */
const VEH_MAT = new Map();
const vmat = (hex) => {
  if (!VEH_MAT.has(hex)) VEH_MAT.set(hex, new THREE.MeshLambertMaterial({ color: hex, flatShading: true }));
  return VEH_MAT.get(hex);
};
const GLASS_M = new THREE.MeshLambertMaterial({ color: 0x1d2733, flatShading: true });
const TIRE_M  = new THREE.MeshLambertMaterial({ color: 0x17191c, flatShading: true });
const RIM_M   = new THREE.MeshLambertMaterial({ color: 0xa9b2b8, flatShading: true });
const LAMP_RD = new THREE.MeshBasicMaterial({ color: 0xff3b26 });
const LAMP_WH = new THREE.MeshBasicMaterial({ color: 0xfff3d0 });
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const CYLG = new THREE.CylinderGeometry(1, 1, 1, 9);

function bx(g, w, h, d, x, y, z, m){
  const o = new THREE.Mesh(BOXG, m);
  o.scale.set(w, h, d); o.position.set(x, y, z);
  g.add(o); return o;
}
function wheelAt(g, r, w, x, z){
  const o = new THREE.Mesh(CYLG, TIRE_M);
  o.scale.set(r, w, r); o.rotation.z = Math.PI / 2;
  o.position.set(x, r, z); g.add(o);
  const h = new THREE.Mesh(CYLG, RIM_M);
  h.scale.set(r * 0.55, w * 1.06, r * 0.55); h.rotation.z = Math.PI / 2;
  h.position.set(x, r, z); g.add(h);
  return o;
}
const PAINT = [0xd6472f, 0x2f6fb0, 0xe6e0d2, 0x34393e, 0x8aa04e, 0xd9a13c, 0x6a5acd, 0xb9c1c8, 0x2f8f7a];

function loft(g, secs, mat, N, EXP){
  N = N || 12; EXP = EXP || 0.66;
  const pos = [];
  const ring = (hw, yb, yt) => {
    const cy = (yb + yt) / 2, hy = (yt - yb) / 2, o = [];
    for (let i = 0; i < N; i++){
      const t = (i / N) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
      o.push([hw * Math.sign(c) * Math.pow(Math.abs(c), EXP), cy + hy * Math.sign(sn) * Math.pow(Math.abs(sn), EXP)]);
    }
    return o;
  };
  const rings = secs.map(o => ring(o.hw, o.yb, o.yt));
  const push = (a, b, c) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
  for (let i = 0; i < secs.length - 1; i++){
    const z0 = secs[i].z, z1 = secs[i + 1].z, r0 = rings[i], r1 = rings[i + 1];
    for (let k = 0; k < N; k++){
      const k2 = (k + 1) % N;
      const A = [r0[k][0], r0[k][1], z0], B = [r0[k2][0], r0[k2][1], z0];
      const Cq = [r1[k2][0], r1[k2][1], z1], D = [r1[k][0], r1[k][1], z1];
      push(A, B, Cq); push(A, Cq, D);
    }
  }
  for (const [idx, zz] of [[0, secs[0].z], [secs.length - 1, secs[secs.length - 1].z]]){
    const r = rings[idx], cy = (secs[idx].yb + secs[idx].yt) / 2;
    for (let k = 0; k < N; k++){ const k2 = (k + 1) % N; push([0, cy, zz], [r[k][0], r[k][1], zz], [r[k2][0], r[k2][1], zz]); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  g.add(m);
  return m;
}

function makeVehicle(type, hex){
  const g = new THREE.Group();
  const body = vmat(hex);
  const dark = vmat(0x23282e);
  const trimM = vmat(0xb9c1c6);

  if (type === 'sedan'){
    loft(g, [
      { z:-2.16, hw:0.70, yb:0.40, yt:0.60 },
      { z:-1.96, hw:0.86, yb:0.28, yt:0.72 },
      { z:-1.60, hw:0.90, yb:0.24, yt:0.78 },
      { z:-0.80, hw:0.925, yb:0.22, yt:0.80 },
      { z: 0.30, hw:0.93, yb:0.22, yt:0.80 },
      { z: 1.35, hw:0.915, yb:0.24, yt:0.79 },
      { z: 1.90, hw:0.87, yb:0.28, yt:0.75 },
      { z: 2.08, hw:0.76, yb:0.34, yt:0.66 }
    ], body);
    loft(g, [
      { z:-0.98, hw:0.775, yb:0.74, yt:0.80 },
      { z:-0.72, hw:0.795, yb:0.74, yt:1.04 },
      { z:-0.28, hw:0.805, yb:0.74, yt:1.185 },
      { z: 0.30, hw:0.795, yb:0.74, yt:1.20 },
      { z: 0.88, hw:0.775, yb:0.74, yt:1.08 },
      { z: 1.22, hw:0.70, yb:0.74, yt:0.84 }
    ], GLASS_M);
    loft(g, [
      { z:-0.34, hw:0.715, yb:1.175, yt:1.255 },
      { z: 0.30, hw:0.72, yb:1.19, yt:1.27 },
      { z: 0.74, hw:0.655, yb:1.05, yt:1.13 }
    ], body);
    wheelAt(g, 0.32, 0.24, 0.945, -1.36); wheelAt(g, 0.32, 0.24, -0.945, -1.36);
    wheelAt(g, 0.32, 0.24, 0.945, 1.33); wheelAt(g, 0.32, 0.24, -0.945, 1.33);
    bx(g, 1.5, 0.09, 0.09, 0, 0.40, -2.17, trimM);
    bx(g, 1.52, 0.1, 0.1, 0, 0.40, 2.1, dark);
    bx(g, 0.44, 0.13, 0.05, 0.58, 0.60, -2.17, LAMP_WH);
    bx(g, 0.44, 0.13, 0.05, -0.58, 0.60, -2.17, LAMP_WH);
    bx(g, 0.38, 0.14, 0.05, 0.60, 0.62, 2.09, LAMP_RD);
    bx(g, 0.38, 0.14, 0.05, -0.60, 0.62, 2.09, LAMP_RD);
    bx(g, 0.12, 0.09, 0.16, 0.92, 0.86, -0.92, dark);
    bx(g, 0.12, 0.09, 0.16, -0.92, 0.86, -0.92, dark);
  } else if (type === 'suv'){
    loft(g, [
      { z:-2.28, hw:0.78, yb:0.50, yt:0.80 },
      { z:-2.10, hw:0.94, yb:0.38, yt:0.92 },
      { z:-1.70, hw:0.97, yb:0.34, yt:1.00 },
      { z:-0.80, hw:0.985, yb:0.32, yt:1.02 },
      { z: 0.40, hw:0.99, yb:0.32, yt:1.02 },
      { z: 1.60, hw:0.98, yb:0.34, yt:1.00 },
      { z: 2.10, hw:0.93, yb:0.38, yt:0.94 },
      { z: 2.28, hw:0.80, yb:0.44, yt:0.82 }
    ], body);
    loft(g, [
      { z:-1.10, hw:0.845, yb:0.98, yt:1.04 },
      { z:-0.80, hw:0.865, yb:0.98, yt:1.46 },
      { z:-0.20, hw:0.875, yb:0.98, yt:1.60 },
      { z: 0.60, hw:0.87, yb:0.98, yt:1.60 },
      { z: 1.40, hw:0.845, yb:0.98, yt:1.50 },
      { z: 1.86, hw:0.78, yb:0.98, yt:1.16 }
    ], GLASS_M);
    loft(g, [
      { z:-0.24, hw:0.80, yb:1.575, yt:1.66 },
      { z: 0.62, hw:0.795, yb:1.585, yt:1.67 },
      { z: 1.44, hw:0.735, yb:1.47, yt:1.55 }
    ], body);
    bx(g, 1.7, 0.1, 0.5, 0, 1.72, 0.5, dark);
    wheelAt(g, 0.42, 0.3, 1.0, -1.42); wheelAt(g, 0.42, 0.3, -1.0, -1.42);
    wheelAt(g, 0.42, 0.3, 1.0, 1.40); wheelAt(g, 0.42, 0.3, -1.0, 1.40);
    bx(g, 1.54, 0.1, 0.1, 0, 0.52, -2.3, trimM);
    bx(g, 0.46, 0.16, 0.05, 0.6, 0.86, -2.29, LAMP_WH);
    bx(g, 0.46, 0.16, 0.05, -0.6, 0.86, -2.29, LAMP_WH);
    bx(g, 0.3, 0.22, 0.05, 0.76, 0.92, 2.22, LAMP_RD);
    bx(g, 0.3, 0.22, 0.05, -0.76, 0.92, 2.22, LAMP_RD);
  } else if (type === 'truck'){
    loft(g, [
      { z:-4.30, hw:0.90, yb:0.62, yt:1.36 },
      { z:-4.10, hw:1.00, yb:0.52, yt:1.52 },
      { z:-3.30, hw:1.02, yb:0.48, yt:1.62 },
      { z:-2.30, hw:1.02, yb:0.48, yt:1.64 },
      { z:-1.62, hw:1.00, yb:0.50, yt:1.60 }
    ], body);
    bx(g, 1.86, 0.62, 0.1, 0, 1.18, -4.26, GLASS_M);
    bx(g, 0.1, 0.55, 1.0, 1.0, 1.12, -3.1, GLASS_M);
    bx(g, 0.1, 0.55, 1.0, -1.0, 1.12, -3.1, GLASS_M);
    bx(g, 2.1, 0.32, 0.24, 0, 0.62, -4.32, dark);
    /* 货箱 */
    bx(g, 2.16, 2.05, 5.4, 0, 1.60, 1.15, vmat(0xe9e7e0));
    bx(g, 2.18, 0.12, 5.42, 0, 0.62, 1.15, vmat(0x8d8578));
    bx(g, 2.14, 0.14, 0.16, 0, 2.62, 1.15, vmat(0x9a948a));
    bx(g, 0.14, 2.0, 5.3, 1.08, 1.62, 1.15, vmat(0xd6d3c9));
    bx(g, 0.14, 2.0, 5.3, -1.08, 1.62, 1.15, vmat(0xd6d3c9));
    bx(g, 2.12, 0.5, 0.1, 0, 1.9, -1.52, dark);
    wheelAt(g, 0.5, 0.32, 0.96, -3.0); wheelAt(g, 0.5, 0.32, -0.96, -3.0);
    wheelAt(g, 0.5, 0.32, 0.96, 0.5); wheelAt(g, 0.5, 0.32, -0.96, 0.5);
    wheelAt(g, 0.5, 0.32, 0.96, 2.1); wheelAt(g, 0.5, 0.32, -0.96, 2.1);
    wheelAt(g, 0.5, 0.32, 0.96, 3.1); wheelAt(g, 0.5, 0.32, -0.96, 3.1);
    bx(g, 0.5, 0.2, 0.05, 0.62, 0.86, -4.31, LAMP_WH);
    bx(g, 0.5, 0.2, 0.05, -0.62, 0.86, -4.31, LAMP_WH);
    bx(g, 0.3, 0.18, 0.05, 0.88, 0.74, 3.86, LAMP_RD);
    bx(g, 0.3, 0.18, 0.05, -0.88, 0.74, 3.86, LAMP_RD);
  } else if (type === 'van'){
    loft(g, [
      { z:-2.50, hw:0.80, yb:0.46, yt:1.00 },
      { z:-2.28, hw:0.94, yb:0.36, yt:1.42 },
      { z:-1.60, hw:0.96, yb:0.32, yt:1.72 },
      { z:-0.60, hw:0.97, yb:0.32, yt:1.82 },
      { z: 0.60, hw:0.97, yb:0.32, yt:1.82 },
      { z: 1.70, hw:0.96, yb:0.32, yt:1.80 },
      { z: 2.26, hw:0.92, yb:0.36, yt:1.72 },
      { z: 2.42, hw:0.82, yb:0.42, yt:1.50 }
    ], body);
    loft(g, [
      { z:-2.20, hw:0.86, yb:1.28, yt:1.66 },
      { z:-1.82, hw:0.90, yb:1.30, yt:1.76 },
      { z:-0.50, hw:0.925, yb:1.30, yt:1.80 },
      { z: 1.40, hw:0.92, yb:1.30, yt:1.78 },
      { z: 2.10, hw:0.86, yb:1.30, yt:1.66 }
    ], GLASS_M);
    loft(g, [
      { z:-0.60, hw:0.90, yb:1.775, yt:1.885 },
      { z: 0.60, hw:0.90, yb:1.775, yt:1.885 },
      { z: 1.66, hw:0.88, yb:1.755, yt:1.855 }
    ], body);
    wheelAt(g, 0.36, 0.26, 0.985, -1.55); wheelAt(g, 0.36, 0.26, -0.985, -1.55);
    wheelAt(g, 0.36, 0.26, 0.985, 1.50); wheelAt(g, 0.36, 0.26, -0.985, 1.50);
    bx(g, 1.55, 0.1, 0.1, 0, 0.48, -2.5, trimM);
    bx(g, 0.44, 0.18, 0.05, 0.64, 0.84, -2.5, LAMP_WH);
    bx(g, 0.44, 0.18, 0.05, -0.64, 0.84, -2.5, LAMP_WH);
    bx(g, 0.24, 0.46, 0.05, 0.80, 1.16, 2.42, LAMP_RD);
    bx(g, 0.24, 0.46, 0.05, -0.80, 1.16, 2.42, LAMP_RD);
  } else if (type === 'ev'){
    loft(g, [
      { z:-1.55, hw:0.62, yb:0.44, yt:0.66 },
      { z:-1.35, hw:0.74, yb:0.34, yt:0.82 },
      { z:-0.60, hw:0.78, yb:0.30, yt:0.88 },
      { z: 0.40, hw:0.78, yb:0.30, yt:0.88 },
      { z: 1.10, hw:0.75, yb:0.33, yt:0.84 },
      { z: 1.45, hw:0.66, yb:0.40, yt:0.70 }
    ], body);
    loft(g, [
      { z:-0.72, hw:0.64, yb:0.84, yt:0.90 },
      { z:-0.52, hw:0.66, yb:0.84, yt:1.30 },
      { z: 0.10, hw:0.67, yb:0.84, yt:1.42 },
      { z: 0.66, hw:0.65, yb:0.84, yt:1.28 },
      { z: 0.92, hw:0.58, yb:0.84, yt:0.98 }
    ], GLASS_M);
    loft(g, [
      { z:-0.50, hw:0.60, yb:1.40, yt:1.47 },
      { z: 0.12, hw:0.60, yb:1.41, yt:1.48 },
      { z: 0.62, hw:0.56, yb:1.27, yt:1.34 }
    ], body);
    bx(g, 0.045, 0.18, 0.62, 0.79, 0.66, 0.1, vmat(0x6ff0cf));
    bx(g, 0.045, 0.18, 0.62, -0.79, 0.66, 0.1, vmat(0x6ff0cf));
    wheelAt(g, 0.28, 0.22, 0.80, -0.98); wheelAt(g, 0.28, 0.22, -0.80, -0.98);
    wheelAt(g, 0.28, 0.22, 0.80, 0.94); wheelAt(g, 0.28, 0.22, -0.80, 0.94);
    bx(g, 0.34, 0.12, 0.05, 0.44, 0.62, -1.56, LAMP_WH);
    bx(g, 0.34, 0.12, 0.05, -0.44, 0.62, -1.56, LAMP_WH);
    bx(g, 0.5, 0.07, 0.05, 0, 0.72, 1.46, LAMP_RD);
  } else if (type === 'moto'){
    bx(g, 0.3, 0.3, 1.4, 0, 0.62, 0, body);
    bx(g, 0.42, 0.16, 0.66, 0, 0.9, -0.34, vmat(0x22252a));
    bx(g, 0.26, 0.3, 0.34, 0, 0.86, 0.42, body);
    wheelAt(g, 0.33, 0.12, 0, -0.72); wheelAt(g, 0.33, 0.12, 0, 0.72);
    bx(g, 0.48, 0.56, 0.34, 0, 1.14, 0.28, vmat(0x2b3a55));
    bx(g, 0.44, 0.16, 0.3, 0, 1.0, 0.28, vmat(0x1b2436));
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), vmat(0xd6c9b4));
    hd.position.set(0, 1.60, 0.3); g.add(hd);
    bx(g, 0.4, 0.16, 0.36, 0, 1.70, 0.3, vmat(0x1c2026));
    bx(g, 0.13, 0.4, 0.13, 0.26, 1.22, 0.6, vmat(0x2b3a55));
    bx(g, 0.13, 0.4, 0.13, -0.26, 1.22, 0.6, vmat(0x2b3a55));
    bx(g, 0.14, 0.1, 0.05, 0, 0.72, -0.76, LAMP_WH);
    bx(g, 0.16, 0.07, 0.05, 0, 0.82, 0.72, LAMP_RD);
  }
  g.userData.wheels = [];
  for (const c of g.children) if (c.material === TIRE_M) g.userData.wheels.push(c);
  return g;
}

/* ---------- 交通池 ---------- */
const trafficGroup = new THREE.Group();
scene.add(trafficGroup);
const TRAFFIC_N = 7;
const traffic = [];
const LANES_SAME = [-4.5, -1.7];
const LANES_OPP  = [1.7, 4.5];
const TYPES = ['sedan', 'sedan', 'suv', 'van', 'truck', 'ev', 'moto'];

function resetVehicle(v, distAhead){
  const isOpp = Math.random() < 0.42;
  v.type = TYPES[(Math.random() * TYPES.length) | 0];
  v.dir = isOpp ? -1 : 1;
  const lanes = isOpp ? LANES_OPP : LANES_SAME;
  v.lat = lanes[(Math.random() * lanes.length) | 0] + (Math.random() - 0.5) * 0.5;
  v.s = state.dist + distAhead;
  v.spd = isOpp ? (24 + Math.random() * 16) : (16 + Math.random() * 26);
  v.hit = 0;
  if (v.mesh){ trafficGroup.remove(v.mesh); }
  v.mesh = makeVehicle(v.type, PAINT[(Math.random() * PAINT.length) | 0]);
  if (isOpp) v.mesh.rotation.y = Math.PI;
  trafficGroup.add(v.mesh);
}

function initTraffic(){
  for (let i = 0; i < TRAFFIC_N; i++){
    const v = { s: 0, lat: 0, spd: 0, dir: 1, type: 'sedan', mesh: null, hit: false, lastS: 0 };
    traffic.push(v);
    resetVehicle(v, 90 + i * 62 + Math.random() * 40);
  }
}

function updateTraffic(dt){
  const ps = state.dist, plat = state.lat;
  for (const v of traffic){
    v.s += v.spd * v.dir * dt;
    if (v.hit > 0){
      v.hit -= dt;
      v.s += 26 * dt;
      if (v.hit <= 0){ resetVehicle(v, 380 + Math.random() * 170); continue; }
    }
    const rel = v.s - ps;
    if (rel < -80 || rel > 600){
      resetVehicle(v, 360 + Math.random() * 190);
      continue;
    }
    const m = v.mesh;
    const cx = roadX(v.s), dx = roadDX(v.s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    m.position.set(cx + inv * v.lat, roadY(v.s) + 0.02, -v.s + dx * inv * v.lat);
    m.rotation.y = Math.atan2(-dx, 1) + (v.dir < 0 ? Math.PI : 0) + (v.hit > 0 ? (v.hit - 1.1) * 0.7 : 0);
    for (const w of m.userData.wheels) w.rotation.x += v.spd * dt * (v.dir < 0 ? 1 : -1) * 0.9;

    /* 碰撞 */
    if (Math.abs(rel) < 3.0 && Math.abs(v.lat - plat) < 1.55 && state.speed > 2 && state.hitCd <= 0){
      state.hitCd = 1.1;
      state.speed *= 0.42;
      state.latVel += (plat < v.lat ? -1 : 1) * 6;
      state.shake = 1;
      if (typeof sfx === 'function') sfx('bump');
      v.hit = 1.1;
      showToast('撞车了', '慢一点');
    }
  }
}


/* ---------- 彩蛋：超人 / 假面骑士 ---------- */
const eggGroup = new THREE.Group();
scene.add(eggGroup);
let egg = null;

function makeSuperman(){
  const g = new THREE.Group();
  const blue = vmat(0x1f3d8c), red = vmat(0xcc2b28), skin = vmat(0xe8bb96), hair = vmat(0x14161a);
  bx(g, 0.46, 0.62, 0.3, 0, 0, 0, blue);            /* 躯干 */
  bx(g, 0.3, 0.3, 0.3, 0, 0.46, 0, skin);           /* 头 */
  bx(g, 0.32, 0.1, 0.32, 0, 0.58, -0.02, hair);     /* 头发 */
  bx(g, 0.5, 0.14, 0.14, 0, 0.16, 0.02, red);       /* 腰带 */
  const armL = bx(g, 0.13, 0.13, 0.62, 0.24, 0.24, -0.3, blue);
  const armR = bx(g, 0.13, 0.13, 0.62, -0.24, 0.24, -0.3, blue);
  bx(g, 0.15, 0.15, 0.1, 0.24, 0.24, -0.62, skin);
  bx(g, 0.15, 0.15, 0.1, -0.24, 0.24, -0.62, skin);
  bx(g, 0.15, 0.15, 0.66, 0.12, -0.06, 0.42, blue);
  bx(g, 0.15, 0.15, 0.66, -0.12, -0.06, 0.42, blue);
  bx(g, 0.16, 0.16, 0.14, 0.12, -0.06, 0.78, red);
  bx(g, 0.16, 0.16, 0.14, -0.12, -0.06, 0.78, red);
  const cape = [];
  for (let i = 0; i < 5; i++){
    const c = bx(g, 0.62 + i * 0.06, 0.04, 0.32, 0, 0.28 - i * 0.03, 0.22 + i * 0.3, red);
    cape.push(c);
  }
  g.userData.cape = cape;
  g.userData.arms = [armL, armR];
  g.rotation.x = -1.15;
  g.scale.setScalar(2.6);
  /* 拖尾：几条渐隐的薄片，跟着人走 */
  const trail = [];
  for (let i = 0; i < 5; i++){
    const tm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 - i * 0.04 });
    const t2 = new THREE.Mesh(BOXG, tm);
    t2.scale.set(0.1 + i * 0.05, 0.02, 2.4 + i * 1.1);
    t2.position.set(0, 0.1, 1.6 + i * 1.4);
    g.add(t2); trail.push(t2);
  }
  g.userData.trail = trail;
  return g;
}

function makeRider(){
  const g = new THREE.Group();
  const suit = vmat(0x1d2320), green = vmat(0x2f7a48), red = vmat(0xc22a26), metal = vmat(0x8f9aa2);
  /* 摩托 */
  bx(g, 0.36, 0.34, 1.7, 0, 0.62, 0, vmat(0x23262b));
  bx(g, 0.44, 0.2, 0.8, 0, 0.9, -0.55, vmat(0x15181c));
  wheelAt(g, 0.36, 0.14, 0, 0.8); wheelAt(g, 0.36, 0.14, 0, -0.8);
  bx(g, 0.2, 0.18, 0.1, 0, 0.84, 0.86, LAMP_WH);
  /* 骑手 */
  bx(g, 0.5, 0.6, 0.44, 0, 1.24, 0.12, suit);
  bx(g, 0.52, 0.16, 0.46, 0, 1.0, 0.12, green);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 9, 7), suit);
  head.position.set(0, 1.72, 0.16); g.add(head);
  bx(g, 0.34, 0.1, 0.1, 0, 1.74, 0.32, green);
  for (const sx of [-0.17, 0.17]){
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), new THREE.MeshBasicMaterial({ color: 0x9dffcf }));
    e.position.set(sx, 1.74, 0.32); g.add(e);
  }
  bx(g, 0.14, 0.14, 0.7, 0.28, 1.46, 0.5, suit);
  bx(g, 0.14, 0.14, 0.7, -0.28, 1.46, 0.5, suit);
  bx(g, 0.16, 0.5, 0.16, 0.2, 0.95, 0.05, suit);
  bx(g, 0.16, 0.5, 0.16, -0.2, 0.95, 0.05, suit);
  /* 红色围巾：一串薄片，逐帧摆动 */
  const scarf = [];
  for (let i = 0; i < 7; i++){
    const c = bx(g, 0.17 - i * 0.012, 0.03, 0.2, 0, 1.62 - i * 0.015, 0.34 - i * 0.22, red);
    scarf.push(c);
  }
  g.userData.scarf = scarf;
  return g;
}

function makeSaucer(){
  const g = new THREE.Group();
  const hullM = vmat(0x8d949c), hullD = vmat(0x5a616a);
  const glass = new THREE.MeshLambertMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.75, flatShading: true });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.95, 0.38, 14), hullM);
  g.add(disc);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.05, 0.14, 14), hullD);
  rim.position.y = -0.2; g.add(rim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  dome.position.y = 0.17; g.add(dome);
  const lights = [];
  const lg = new THREE.SphereGeometry(0.13, 8, 6);
  for (let i = 0; i < 10; i++){
    const a = (i / 10) * Math.PI * 2;
    const lm = new THREE.MeshBasicMaterial({ color: 0x9dffe0 });
    const o = new THREE.Mesh(lg, lm);
    o.position.set(Math.cos(a) * 1.86, -0.05, Math.sin(a) * 1.86);
    g.add(o); lights.push(lm);
  }
  const beamM = new THREE.MeshBasicMaterial({ color: 0x9fffe8, transparent: true, opacity: 0.14,
    side: THREE.DoubleSide, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.75, 7.5, 14, 1, true), beamM);
  beam.position.y = -3.9; beam.rotation.x = Math.PI;
  g.add(beam);
  g.userData.lights = lights;
  g.userData.beam = beamM;
  return g;
}

function makeWitch(){
  const g = new THREE.Group();
  const robe = vmat(0x2c2350), robe2 = vmat(0x3c2f6b), hatM = vmat(0x1d1838), skin = vmat(0xe6c3a4);
  /* 扫帚 */
  bx(g, 0.07, 0.07, 2.6, 0, 0.34, 0.15, vmat(0x9a7448));
  for (let i = 0; i < 4; i++){
    bx(g, 0.16, 0.06, 0.9, (i - 1.5) * 0.07, 0.34 + (i % 2) * 0.05, 1.75, vmat(0xc9a45e));
  }
  bx(g, 0.3, 0.1, 0.14, 0, 0.34, -1.05, vmat(0x6b4c33));
  /* 人 */
  bx(g, 0.42, 0.6, 0.34, 0, 0.78, -0.1, robe);
  bx(g, 0.46, 0.22, 0.4, 0, 0.5, -0.16, robe2);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), skin);
  hd.position.set(0, 1.2, -0.08); g.add(hd);
  /* 尖帽 */
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.92, 9), hatM);
  hat.position.set(0, 1.62, -0.1); hat.rotation.x = -0.22;
  g.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 10), hatM);
  brim.position.set(0, 1.24, -0.08); g.add(brim);
  /* 手 */
  bx(g, 0.1, 0.1, 0.3, 0.2, 0.9, 0.1, skin);
  bx(g, 0.1, 0.1, 0.3, -0.2, 0.9, 0.1, skin);
  /* 斗篷 */
  const cape = [];
  for (let i = 0; i < 4; i++){
    cape.push(bx(g, 0.4 + i * 0.05, 0.03, 0.24, 0, 0.9 - i * 0.06, 0.12 + i * 0.22, robe2));
  }
  /* 帽尖飘带 */
  const tip = [];
  for (let i = 0; i < 3; i++){
    tip.push(bx(g, 0.1 - i * 0.02, 0.04, 0.16, 0, 2.0 + i * 0.03, 0.05 + i * 0.16, hatM));
  }
  g.userData.cape = cape;
  g.userData.tip = tip;
  g.scale.setScalar(1.5);
  return g;
}

function makeRunner(){
  const g = new THREE.Group();
  const shirt = vmat(0xf2f4f6), shorts = vmat(0x22262b), skin = vmat(0xd9a882), shoe = vmat(0xd8433a);
  bx(g, 0.36, 0.5, 0.24, 0, 1.42, 0, shirt);
  bx(g, 0.3, 0.14, 0.2, 0, 1.13, 0, shorts);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), skin);
  hd.position.set(0, 1.79, 0.02); g.add(hd);
  bx(g, 0.34, 0.1, 0.34, 0, 1.86, 0.01, vmat(0x2a2118));
  bx(g, 0.24, 0.28, 0.02, 0, 1.42, 0.13, vmat(0xffd84a));
  const legs = [];
  for (const sx of [-0.11, 0.11]){
    const hip = new THREE.Group();
    hip.position.set(sx, 1.1, 0);
    const thigh = new THREE.Mesh(BOXG, skin);
    thigh.scale.set(0.15, 0.46, 0.15); thigh.position.y = -0.23;
    hip.add(thigh);
    const shin = new THREE.Group();
    shin.position.y = -0.46;
    const sn = new THREE.Mesh(BOXG, skin);
    sn.scale.set(0.13, 0.44, 0.13); sn.position.y = -0.22;
    shin.add(sn);
    const ft = new THREE.Mesh(BOXG, shoe);
    ft.scale.set(0.14, 0.1, 0.26); ft.position.set(0, -0.46, 0.07);
    shin.add(ft);
    hip.add(shin);
    g.add(hip);
    legs.push({ hip, shin });
  }
  const arms = [];
  for (const sx of [-0.24, 0.24]){
    const sh = new THREE.Group();
    sh.position.set(sx, 1.62, 0);
    const up = new THREE.Mesh(BOXG, shirt);
    up.scale.set(0.13, 0.4, 0.13); up.position.y = -0.2;
    sh.add(up);
    const low = new THREE.Mesh(BOXG, skin);
    low.scale.set(0.11, 0.34, 0.11); low.position.y = -0.55;
    sh.add(low);
    g.add(sh);
    arms.push(sh);
  }
  g.userData.legs = legs;
  g.userData.arms = arms;
  g.scale.setScalar(1.45);
  return g;
}

const EGG_KINDS = ['super', 'rider', 'saucer', 'witch', 'runner'];
function startEgg(force){
  const kind = force || EGG_KINDS[(Math.random() * EGG_KINDS.length) | 0];
  const m = kind === 'super' ? makeSuperman()
          : kind === 'rider' ? makeRider()
          : kind === 'saucer' ? makeSaucer()
          : kind === 'witch' ? makeWitch()
          : makeRunner();
  eggGroup.add(m);
  if (kind === 'super'){
    egg = { kind, mesh: m, t: 0, dur: 4.6, s: state.dist - 72, x0: 24, x1: -30, y0: 8, y1: 3.5 };
    showToast('一个人从头顶飞过去了', '???');
  } else if (kind === 'rider'){
    egg = { kind, mesh: m, t: 0, dur: 8.0, s: state.dist - 72, lat: 4.3, spd: 0 };
    showToast('有人从右边飙过去了', '???');
  } else if (kind === 'saucer'){
    egg = { kind, mesh: m, t: 0, dur: 9.5, s: state.dist - 90, lat: -1.2, y: 11, spd: 88 };
    showToast('天上有个东西跟着你', '???');
  } else if (kind === 'witch'){
    egg = { kind, mesh: m, t: 0, dur: 9.0, s: state.dist - 58, lat: 2.6, y: 2.9, spd: 84 };
    showToast('扫帚从旁边擦过去了', '???');
  } else {
    egg = { kind, mesh: m, t: 0, dur: 8.5, s: state.dist - 64, lat: 6.7, spd: 80 };
    showToast('有人在路边跟你较劲', '???');
  }
}

function updateEggs(dt){
  if (!state.started) return;
  if (!egg){
    state.eggT -= dt;
    if (state.eggT <= 0){
      state.eggT = 105 + Math.random() * 115;
      startEgg();
    }
    return;
  }
  egg.t += dt;
  const k = egg.t / egg.dur;
  if (k >= 1){
    eggGroup.remove(egg.mesh);
    egg = null;
    return;
  }
  const ps = state.dist, py = roadY(ps), px = roadX(ps);
  if (egg.kind === 'super'){
    egg.s += 96 * dt;
    const x = lerp(egg.x0, egg.x1, k);
    const y = lerp(egg.y0, egg.y1, k) + Math.sin(k * 8) * 1.3;
    egg.mesh.position.set(roadX(egg.s) + x, roadY(egg.s) + y, -egg.s);
    egg.mesh.rotation.z = Math.sin(k * 5) * 0.22;
    const trl = egg.mesh.userData.trail;
    if (trl) for (let i = 0; i < trl.length; i++) trl[i].position.x = Math.sin(performance.now() * 0.004 + i * 0.8) * 0.12;
    const cp = egg.mesh.userData.cape;
    for (let i = 0; i < cp.length; i++) cp[i].position.y = 0.28 - i * 0.03 + Math.sin(performance.now() * 0.008 + i * 0.7) * 0.05;
  } else if (egg.kind === 'saucer'){
    egg.s += egg.spd * dt;
    const wob = Math.sin(egg.t * 1.6) * 1.4;
    const cx3 = roadX(egg.s), dx3 = roadDX(egg.s);
    const inv3 = 1 / Math.sqrt(1 + dx3 * dx3);
    egg.mesh.position.set(cx3 + inv3 * (egg.lat + wob), roadY(egg.s) + egg.y + Math.sin(egg.t * 2.2) * 0.9,
      -egg.s + dx3 * inv3 * egg.lat);
    egg.mesh.rotation.y += dt * 1.1;
    egg.mesh.rotation.z = Math.sin(egg.t * 1.9) * 0.13;
    const lm = egg.mesh.userData.lights;
    if (lm) for (let i = 0; i < lm.length; i++){
      const on = Math.sin(egg.t * 7 - i * 0.9) > 0.1;
      lm[i].color.setHex(on ? 0x9dffe0 : 0x2c5450);
    }
    if (egg.mesh.userData.beam) egg.mesh.userData.beam.opacity = 0.1 + Math.sin(egg.t * 3) * 0.045;
  } else if (egg.kind === 'witch'){
    egg.s += egg.spd * dt;
    const cx4 = roadX(egg.s), dx4 = roadDX(egg.s);
    const inv4 = 1 / Math.sqrt(1 + dx4 * dx4);
    const lat4 = egg.lat + Math.sin(egg.t * 1.1) * 0.9;
    egg.mesh.position.set(cx4 + inv4 * lat4, roadY(egg.s) + egg.y + Math.sin(egg.t * 2.6) * 0.32,
      -egg.s + dx4 * inv4 * lat4);
    egg.mesh.rotation.y = Math.atan2(-dx4, 1);
    egg.mesh.rotation.z = Math.sin(egg.t * 2.0) * 0.1;
    egg.mesh.rotation.x = -0.06 + Math.sin(egg.t * 1.7) * 0.05;
    const cp2 = egg.mesh.userData.cape;
    for (let i = 0; i < cp2.length; i++){
      cp2[i].position.y = 0.9 - i * 0.06 + Math.sin(performance.now() * 0.006 + i) * 0.035;
      cp2[i].position.x = Math.sin(performance.now() * 0.005 + i * 1.1) * 0.05;
    }
    const tp = egg.mesh.userData.tip;
    for (let i = 0; i < tp.length; i++) tp[i].position.x = Math.sin(performance.now() * 0.007 + i * 1.4) * 0.05;
  } else if (egg.kind === 'runner'){
    egg.s += egg.spd * dt;
    const cx5 = roadX(egg.s), dx5 = roadDX(egg.s);
    const inv5 = 1 / Math.sqrt(1 + dx5 * dx5);
    egg.mesh.position.set(cx5 + inv5 * egg.lat, roadY(egg.s) + 0.06 + Math.abs(Math.sin(egg.t * 6)) * 0.09,
      -egg.s + dx5 * inv5 * egg.lat);
    egg.mesh.rotation.y = Math.atan2(-dx5, 1);
    egg.mesh.rotation.x = 0.12;
    const ph = egg.t * 9.5;
    const L = egg.mesh.userData.legs, A = egg.mesh.userData.arms;
    if (L){
      L[0].hip.rotation.x = Math.sin(ph) * 0.95;
      L[1].hip.rotation.x = Math.sin(ph + Math.PI) * 0.95;
      L[0].shin.rotation.x = -Math.max(0, Math.sin(ph - 0.9)) * 1.15;
      L[1].shin.rotation.x = -Math.max(0, Math.sin(ph + Math.PI - 0.9)) * 1.15;
    }
    if (A){
      A[0].rotation.x = Math.sin(ph + Math.PI) * 0.85;
      A[1].rotation.x = Math.sin(ph) * 0.85;
    }
  } else {
    egg.s += (Math.max(state.speed, 26) * 0.55 + 58) * dt;
    const cx2 = roadX(egg.s), dx2 = roadDX(egg.s);
    const inv2 = 1 / Math.sqrt(1 + dx2 * dx2);
    egg.mesh.position.set(cx2 + inv2 * egg.lat, roadY(egg.s) + 0.02, -egg.s + dx2 * inv2 * egg.lat);
    egg.mesh.rotation.y = Math.atan2(-dx2, 1) + Math.PI * 0.02;
    egg.mesh.rotation.z = Math.sin(egg.t * 6) * 0.03;
    const sf = egg.mesh.userData.scarf;
    const now = performance.now() * 0.001;
    for (let i = 0; i < sf.length; i++){
      sf[i].position.x = Math.sin(now * 9 + i * 0.9) * 0.09 * (i / sf.length + 0.35);
      sf[i].position.y = 1.62 - i * 0.015 + Math.sin(now * 11 + i * 0.6) * 0.05;
    }
    const wm = egg.mesh.userData;
  }
}

const keys = { gas: false, brake: false, left: false, right: false, boost: false };

/* ---------- 引擎声：WebAudio 实时合成，无外部音频素材 ---------- */
let audio = null, muted = false;
function initAudio(){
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
function updateAudio(){
  if (!audio) return;
  const t = audio.ctx.currentTime;
  if (muted){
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

/* ---------- 车载音乐：内置在线电台 + 你自己的歌 ---------- */
const RADIO = [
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
let tunes = [], tuneIdx = -1, curTune = null, tuneStartAt = 0, tuneAuto = true, tuneUI = false;

function initMusic(){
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
    if (curTune.el.paused){ const pr = curTune.el.play(); if (pr && pr.catch) pr.catch(() => {}); fadeVol(curTune.el, muted ? 0 : TUNE_VOL, 300); showToast(curTune.name, 'PLAYING'); }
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

function addTunes(files){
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

const TUNE_VOL = 0.55;
function fadeVol(el, to, ms){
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

function playTune(i){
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
  fadeVol(t.el, muted ? 0 : TUNE_VOL, 800);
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
let pfTimer = null;
function prefetchNext(){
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
function onBiome(){
  if (!tuneAuto || !tunes.length || !curTune) return;
  if (performance.now() / 1000 - tuneStartAt < 40) return;
  playTune(tuneIdx + 1, true);
}

/* ---------- 一次性音效 ---------- */
let lastSfx = 0;
function sfx(kind){
  if (!audio || muted) return;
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
    muted = !muted;
    if (curTune && curTune.el) fadeVol(curTune.el, muted ? 0 : TUNE_VOL, 220);
    showToast(muted ? '静音' : '声音开启', 'M 切换');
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

/* ---------- UI ---------- */
const el = {
  km: document.getElementById('km'),
  fps: document.getElementById('fps'),
  spd: document.getElementById('spd'),
  ring: document.getElementById('ring'),
  bioName: document.getElementById('bioName'),
  bioTag: document.getElementById('bioTag'),
  start: document.getElementById('start'),
  goBtn: document.getElementById('goBtn'),
  toast: document.getElementById('toast'),
  toastT: document.getElementById('toastT'),
  toastS: document.getElementById('toastS'),
  hint: document.getElementById('hint'),
  boostFill: document.getElementById('boostFill'),
  boostWrap: document.getElementById('boostWrap'),
  flash: document.getElementById('flash')
};

function startGame(){
  if (state.started) return;
  state.started = true;
  initAudio();
  initMusic();
  if (!traffic.length) initTraffic();
  if (!curTune && tunes.length) playTune(0);
  el.start.classList.add('gone');
  setTimeout(() => { el.start.style.display = 'none'; }, 1200);
  setTimeout(() => { el.hint.style.opacity = '0.25'; }, 7000);
  setTimeout(() => { if (tunes.length && tunes[0].by && tunes[0].by.indexOf('CC0') >= 0) showToast('点 + 可以放你自己的歌', 'MUSIC'); }, 5200);
}
el.goBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });

function showToast(name, tag){
  el.toastT.textContent = name;
  el.toastS.textContent = tag;
  el.toast.classList.add('on');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.remove('on'), 2600);
}

/* =========================================================
   9. 帧循环
   ========================================================= */
const clock = new THREE.Clock();
const camPosTarget = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();
const carPos = new THREE.Vector3();
const camDir = new THREE.Vector3();
const tmpC1 = new THREE.Color(), tmpC2 = new THREE.Color(), tmpC3 = new THREE.Color();

let fpsAcc = performance.now(), fpsFrames = 0;

function tick(){
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  /* ---------- 物理 ---------- */
  const boostOn = keys.boost && state.boost > 0.02 && state.started;
  if (boostOn && !state._boostPrev) sfx('boost');
  state._boostPrev = boostOn;
  if (boostOn) state.boost = Math.max(0, state.boost - dt * 0.52);
  const boost = boostOn ? 1.46 : 1.0;
  const targetMax = state.maxSpeed * boost;
  if (state.started){
    if (keys.gas) state.speed += (31 * boost) * dt * (1 - state.speed / (targetMax + 8));
    if (keys.brake) state.speed -= 42 * dt;
  }
  // 阻力
  state.speed -= state.speed * 0.42 * dt;
  if (state.speed < 0) state.speed = Math.min(0, state.speed + 30 * dt);
  state.speed = clamp(state.speed, -8, targetMax);
  if (!state.started) state.speed *= 0.9;

  // 转向
  const steerIn = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  const steerAgility = 4.6 + Math.min(state.speed, 45) * 0.13;
  const targetLatVel = steerIn * steerAgility * (0.6 + Math.min(Math.abs(state.speed) / 30, 1) * 0.9);
  state.latVel += (targetLatVel - state.latVel) * Math.min(1, dt * 7);
  state.lat += state.latVel * dt;
  const latLimit = ROAD_HALF + 3.2;
  if (Math.abs(state.lat) > latLimit){
    state.lat = clamp(state.lat, -latLimit, latLimit);
    state.latVel *= 0.3;
  }

  // 出路面减速 + 颠簸
  const offRoad = Math.max(0, Math.abs(state.lat) - ROAD_HALF);
  if (offRoad > 0 && state.speed > 0){
    state.speed -= offRoad * 9 * dt;
    state.shake = Math.min(1, (state.shake || 0) + dt * 3);
    if (state.speed > 6) sfx('bump');
  } else {
    state.shake = Math.max(0, (state.shake || 0) - dt * 3);
  }

  state.dist += state.speed * dt;
  if (state.dist < 0) state.dist = 0;

  /* ---------- 车辆位姿 ---------- */
  const s = state.dist;
  const cx = roadX(s), dx = roadDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const nxv = inv, nzv = dx * inv;
  const x = cx + nxv * state.lat;
  const z = -s + nzv * state.lat;
  const yaw = Math.atan2(-dx, 1);

  const bob = state.speed > 1 ? Math.sin(s * 0.55) * 0.012 * Math.min(1, state.speed / 30) : 0;
  const shakeY = (state.shake || 0) * Math.sin(performance.now() * 0.05) * 0.06;
  const ry = roadY(s);
  const pitch = Math.atan(roadDY(s)) * 0.92 - Math.min(state.speed, 60) * 0.0008;
  car.position.set(x, ry + 0.06 + bob + shakeY, z);
  car.rotation.set(pitch, yaw, 0, 'YXZ');

  if (state.hitCd > 0) state.hitCd -= dt;
  updateTraffic(dt);
  updateEggs(dt);
  car.rotateZ(-state.latVel * 0.012);

  for (const w of wheels){
    w.roll.rotation.x -= state.speed * dt / 0.38;
    if (w.front) w.steer.rotation.y = state.latVel / 12;
  }

  carPos.set(x, ry + 0.7, z);

  /* ---------- 相机 ---------- */
  camDir.set(dx * inv, 0, -inv).normalize();

  const sideV = new THREE.Vector3(nxv, 0, nzv);
  if (state.camMode === 0){
    // 追尾
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, -5.4)
      .add(new THREE.Vector3(0, 2.15, 0))
      .addScaledVector(sideV, state.latVel * 0.09);
    camLookTarget.copy(carPos).addScaledVector(camDir, 13).add(new THREE.Vector3(0, 0.92, 0));
  } else if (state.camMode === 1){
    // 座舱（驾驶座眼位，含方向盘与仪表台）
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, 0.12)
      .addScaledVector(sideV, 0.34)
      .add(new THREE.Vector3(0, 0.64, 0));
    camLookTarget.copy(carPos)
      .addScaledVector(camDir, 30)
      .addScaledVector(sideV, 0.34)
      .add(new THREE.Vector3(0, 0.42, 0));
  } else {
    // 车头（贴保险杠）
    camPosTarget.copy(carPos)
      .addScaledVector(camDir, 2.30)
      .add(new THREE.Vector3(0, 0.16, 0));
    camLookTarget.copy(carPos)
      .addScaledVector(camDir, 34)
      .add(new THREE.Vector3(0, -0.10, 0));
  }

  const damp = 1 - Math.pow(0.0016, dt);
  camera.position.lerp(camPosTarget, state.camMode === 0 ? damp : 1);
  camera.lookAt(camLookTarget);
  if (state.camMode === 0) camera.rotateZ(-state.latVel * 0.006);

  cockpit.visible = state.camMode === 1;
  if (cockpit.userData.vig) cockpit.userData.vig.style.opacity = state.camMode === 1 ? '1' : '0';
  car.visible = state.camMode !== 1;
  if (cockpit.visible){
    cockpit.position.copy(car.position);
    cockpit.quaternion.copy(car.quaternion);
    const rv = Math.min(1, Math.abs(state.speed) / state.maxSpeed);
    const na = 2.36 - rv * 4.72;
    if (gaugeL) gaugeL.rotation.z = na;
    if (gaugeR) gaugeR.rotation.z = na;
    if (state.speed < 1){
      if (gaugeL) gaugeL.rotation.z = 2.36 + Math.sin(performance.now() * 0.006) * 0.03;
      if (gaugeR) gaugeR.rotation.z = 2.36;
    }
  }

  const fovBase = state.camMode === 0 ? state.fovBase
                : state.camMode === 1 ? state.fovBase * 0.86 + Math.min(state.speed, 80) * 0.10
                : state.fovBase + 8;
  const fovTarget = state.camMode === 1 ? fovBase : fovBase + Math.min(state.speed, 80) * 0.22;
  camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 3.2);
  camera.updateProjectionMatrix();

  sky.position.copy(camera.position);
  cloudGroup.position.set(camera.position.x * 0.86, 0, camera.position.z * 0.86);
  water.position.x = camera.position.x;
  water.position.z = camera.position.z - 120;
  water.position.y = roadY(s) - 1.2;

  /* ---------- 光照跟随 ---------- */
  sun.position.copy(car.position).addScaledVector(SUN_DIR, 160);
  sun.target.position.copy(car.position);
  sun.target.updateMatrixWorld();

  /* ---------- 环境色随地貌变化 ---------- */
  const bp = biomeAt(Math.max(0, s) + 60);
  const f = bp.f;
  tmpC1.setHex(bp.a.skyT); tmpC2.setHex(bp.b.skyT);
  const skyTop = skyMat.uniforms.uTop.value.copy(tmpC1).lerp(tmpC2, f);
  tmpC1.setHex(bp.a.skyB); tmpC2.setHex(bp.b.skyB);
  const skyBot = skyMat.uniforms.uBot.value.copy(tmpC1).lerp(tmpC2, f);

  /* ---------- 昼夜循环 ---------- */
  const cyc = (state.dist / 4400 + 0.17) % 1;
  const ang = cyc * Math.PI * 2;
  const sunEl = Math.sin(ang);
  SUN_DIR.set(Math.cos(ang) * 0.92, sunEl * 0.95 + 0.04, -0.55).normalize();
  const dayAmt = clamp(sunEl * 1.9 + 0.32, 0, 1);
  const duskW  = Math.exp(-Math.pow((sunEl - 0.03) / 0.17, 2));
  const nightW = 1 - clamp((sunEl + 0.14) * 2.7, 0, 1);
  nightAmt = nightW;

  skyTop.lerp(DUSK_T, duskW * 0.72).lerp(NIGHT_T, nightW * 0.93);
  skyBot.lerp(DUSK_B, duskW * 0.58).lerp(NIGHT_B, nightW * 0.92);

  scene.fog.color.copy(skyBot).multiplyScalar(0.945);
  renderer.setClearColor(skyBot, 1);
  scene.fog.near = lerp(180, 135, nightW);
  scene.fog.far  = lerp(650, 530, nightW);

  hemi.color.copy(skyTop).lerp(WHITE_C, 0.45);
  hemi.intensity = (0.85 + (1 - f) * 0.15) * (0.36 + 0.86 * dayAmt);
  hemi.groundColor.copy(GROUND_D).lerp(GROUND_N, nightW);

  sun.intensity = 2.15 * dayAmt;
  moonLight.intensity = nightW * 0.62;
  moonLight.position.copy(car.position).addScaledVector(new THREE.Vector3(-0.55, 0.78, -0.30).normalize(), 140);
  moonLight.target.position.copy(car.position);
  moonLight.target.updateMatrixWorld();
  sun.color.copy(SUN_COL_D).lerp(SUN_COL_S, duskW * 0.8);
  skyMat.uniforms.uSun.value.copy(SUN_DIR);
  skyMat.uniforms.uSunCol.value.copy(SUN_COL_D).lerp(SUN_COL_S, duskW);
  starMat.opacity = nightW * 0.92;

  /* ---------- 鲸鱼 / 浮尘 / 车灯 ---------- */
  const tsec = performance.now() * 0.001;
  for (const w of whales){
    const ph = w.userData.phase, rad = w.userData.rad;
    const ta = tsec * 0.042 + ph;
    w.position.set(
      camera.position.x + Math.cos(ta) * rad,
      w.userData.h + Math.sin(ta * 1.6) * 15 + roadY(s) * 0.5,
      camera.position.z - w.userData.zoff - Math.sin(ta * 0.8) * 110
    );
    w.rotation.y = -Math.PI / 2 + Math.sin(ta * 0.8) * 0.35;
    w.rotation.z = Math.sin(ta * 1.2) * 0.08;
    if (w.userData.tail) w.userData.tail.rotation.z = Math.sin(tsec * 1.7 + ph) * 0.38;
  }

  const dtc = Math.min(dt, 0.05);
  const pn = motePos.length / 3;
  for (let i = 0; i < pn; i++){
    motePos[i * 3 + 1] -= dtc * (1.7 + (i % 7) * 0.34);
    motePos[i * 3]     += Math.sin(tsec * 0.8 + i * 1.7) * dtc * 0.9;
    if (motePos[i * 3 + 1] < -1){
      motePos[i * 3 + 1] = 46;
      motePos[i * 3]     = (Math.random() - 0.5) * 155;
    }
  }
  motes.geometry.attributes.position.needsUpdate = true;
  motes.position.set(camera.position.x, roadY(s), camera.position.z);
  tmpC1.setHex(bp.a.g2); tmpC2.setHex(bp.b.g2);
  moteMat.color.copy(tmpC1).lerp(tmpC2, f).lerp(WHITE_C, 0.6).lerp(MOTE_N, nightW * 0.85);
  moteMat.opacity = 0.10 + nightW * 0.42;
  moteMat.size = 0.42 + nightW * 0.18;

  lampPool.visible = nightW > 0.02;
  for (const p of lampPool.userData.segs) p.material.opacity = nightW * 0.6;
  lampPool.position.set(car.position.x, roadY(s), -s);
  for (const p of lampPool.userData.segs){
    const L = p.userData.off;
    p.position.set(p.userData.sx * 1.55 + (roadX(s + L) - roadX(s)) * 0.5,
                   roadY(s + L) - roadY(s) + 0.05,
                   -L);
  }
  const beams = lampPool.userData.beams;
  beams.position.set(car.position.x, roadY(s) + 0.74, -s - 1.6);
  beams.rotation.y = -Math.atan2(roadX(s + 40) - roadX(s), 40);
  beams.visible = nightW > 0.05;
  if (beams.visible){
    for (const bm of beams.children) bm.material.opacity = nightW * bm.userData.op;
  }
  lampGlow.userData.mat.opacity = nightW * 0.42;
  lampGlow.visible = nightW > 0.05;
  for (const hl of headLights) hl.intensity = nightW * 260;

  const waterAmt = lerp(bp.a.water, bp.b.water, f);
  waterMat.opacity = waterAmt * 0.92;
  water.visible = waterAmt > 0.01;

  // 地貌提示
  const biomeIdx = Math.floor(s / BIOME_LEN) + (f > 0.5 ? 1 : 0);
  if (biomeIdx !== state.lastBiome){
    state.lastBiome = biomeIdx;
    const cur = BIOMES[((biomeIdx + BIOME_OFFSET) % BIOMES.length + BIOMES.length) % BIOMES.length];
    el.bioName.textContent = cur.name;
    el.bioTag.textContent = cur.tag;
    if (state.started) showToast(cur.name, cur.tag);
    onBiome();
  }

  /* ---------- 分块 ---------- */
  ensureChunks(false);

  /* ---------- 玩法 ---------- */
  updatePlay(dt, tsec);
  state.prevDist = state.dist;

  /* ---------- HUD ---------- */
  const kmh = Math.abs(state.speed) * 3.6;
  el.spd.textContent = Math.round(kmh);
  el.km.textContent = (state.dist / 1000).toFixed(2);
  el.ring.style.setProperty('--p', (Math.min(kmh / 260, 1) * 270).toFixed(1) + 'deg');

  fpsFrames++;
  const nowMs = performance.now();
  if (nowMs - fpsAcc > 500){
    state.fps = fpsFrames * 1000 / (nowMs - fpsAcc);
    el.fps.textContent = Math.round(state.fps);
    fpsAcc = nowMs; fpsFrames = 0;
  }

  if (state.orbit != null){
    const ang = state.orbit;
    camera.position.set(car.position.x + Math.sin(ang) * 5.4, car.position.y + 1.35, car.position.z + Math.cos(ang) * 5.4);
    camera.lookAt(car.position.x, car.position.y + 0.60, car.position.z);
    camera.fov = 40; camera.updateProjectionMatrix();
  }
  updateAudio();
  renderer.render(scene, camera);
}

/* =========================================================
   10. 启动
   ========================================================= */
function applyViewport(){
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  state.fovBase = aspect < 0.8 ? 80 : aspect < 1.25 ? 68 : 58;
  camera.aspect = aspect;
  camera.fov = state.fovBase;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
applyViewport();
window.addEventListener('resize', applyViewport);

// 触摸设备显示虚拟按键
if ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0){
  const t = document.getElementById('touch');
  t.style.display = 'flex';
}

// 预生成前几块
for (let i = 0; i < 3; i++) buildChunk(i);
tick();

// 暴露调试接口
window.__road = { state, chunks, buildChunk, roadX, terrainY };