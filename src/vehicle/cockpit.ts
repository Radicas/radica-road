// @ts-nocheck
import * as THREE from 'three';
import { transparent } from '../world/sky';
import { transparent } from '../fx/wonders';
import { car } from './hero';
import { flatShading } from './traffic';
import { canvas, scene } from '../core/refs';
import { traffic } from './traffic';
import { sky } from '../world/sky';

/* ---------- 车内座舱（独立对象，座舱视角时单独渲染） ---------- */
export const cockpit = new THREE.Group();
export let gaugeL = null, gaugeR = null;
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

