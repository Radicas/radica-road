// @ts-nocheck
import { h1 } from './util';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* =========================================================
   3. 模板几何 & 合并器
   ========================================================= */
export function makeTpl(geo, hex){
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
export const TPL = {
  box:  makeTpl(new THREE.BoxGeometry(1, 1, 1), 0xffffff),
  cyl:  makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), 0xffffff),
  cyl5: makeTpl(new THREE.CylinderGeometry(0.42, 0.56, 1, 5), 0xffffff),
  cone: makeTpl(new THREE.ConeGeometry(1, 1, 6), 0xffffff),
  pyr:  makeTpl(new THREE.ConeGeometry(1, 1, 4), 0xffffff),
  ico:  makeTpl(new THREE.IcosahedronGeometry(1, 0), 0xffffff),
  ico1: makeTpl(new THREE.IcosahedronGeometry(1, 1), 0xffffff),
  sph:  makeTpl(new THREE.SphereGeometry(1, 9, 7), 0xffffff),
  arc:  makeTpl(new THREE.TorusGeometry(1, 0.042, 4, 22, Math.PI), 0xffffff),
  blade: makeTpl(new THREE.ConeGeometry(1, 1, 5, 1, true), 0xffffff),   // 草叶（开口圆锥，5 三角面）
  leaf:  makeTpl(new THREE.ConeGeometry(1, 1, 4, 1, true), 0xffffff),   // 花瓣/叶片（4 三角面）
  stem:  makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true), 0xffffff), // 细茎（开口，8 三角面）
};

export const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _sc = new THREE.Vector3(), _m = new THREE.Matrix4();
export function mat(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0){
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  return _m.compose(_v.set(x, y, z), _q, _sc.set(sx, sy, sz));
}

export class Builder {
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

export const C = {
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
  grassHi: new THREE.Color(0x9dc468),
  seed:    new THREE.Color(0xd6c084),
  petalCore: new THREE.Color(0xf7c948),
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
   静态子树合并：把一个 group 里不动的 mesh 压成 1-2 个
   —— 带贴图 / 透明的、被 keep 指定的，一律跳过
   ========================================================= */
const _BODY_V = new THREE.MeshLambertMaterial({ vertexColors: true });
const _GLOW_V = new THREE.MeshBasicMaterial({ vertexColors: true });

export function compactStatic(root, keep = []){
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const keepSet = new Set();
  for (const k of keep) if (k) k.traverse(o => keepSet.add(o));

  const targets = [];
  root.traverse(o => {
    if (!o.isMesh || keepSet.has(o)) return;
    const m = o.material;
    if (m.map || m.transparent) return;
    targets.push(o);
  });
  if (targets.length < 2) return 0;

  const lit = [], glow = [];
  for (const mesh of targets){
    let g = mesh.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const col = mesh.material.color || new THREE.Color(0xffffff);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++){ arr[i*3] = col.r; arr[i*3+1] = col.g; arr[i*3+2] = col.b; }
    g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    (mesh.material.type === 'MeshBasicMaterial' ? glow : lit).push(g);
  }

  for (const mesh of targets) if (mesh.parent) mesh.parent.remove(mesh);

  const add = (geos, material) => {
    if (!geos.length) return;
    const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    if (merged) root.add(new THREE.Mesh(merged, material));
  };
  add(lit, _BODY_V);
  add(glow, _GLOW_V);
  return targets.length;
}
