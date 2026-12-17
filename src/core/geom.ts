// @ts-nocheck
import * as THREE from 'three';
import { h1 } from './util';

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
  arc:  makeTpl(new THREE.TorusGeometry(1, 0.042, 4, 22, Math.PI), 0xffffff),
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

