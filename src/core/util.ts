/* 纯函数工具：无状态、无副作用 */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp  = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

export function mulberry32(a){
  return function(){
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function h1(n){ const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, y){
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h1(xi * 0.721 + yi * 13.13), b = h1((xi + 1) * 0.721 + yi * 13.13);
  const c = h1(xi * 0.721 + (yi + 1) * 13.13), d = h1((xi + 1) * 0.721 + (yi + 1) * 13.13);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
