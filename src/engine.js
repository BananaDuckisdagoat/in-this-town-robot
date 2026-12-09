// Tiny software 3D engine for blocky cinematic Shorts (port of the Python/cairo engine).
// World: x right, y forward, z up. Boxes / prisms / quads, sorted back-to-front, drawn with Canvas 2D.
export const W = 1080, H = 1920;
export const PI = Math.PI;

export function hex(c) {
  if (Array.isArray(c)) return c;
  c = c.replace('#', '');
  return [parseInt(c.slice(0, 2), 16) / 255, parseInt(c.slice(2, 4), 16) / 255, parseInt(c.slice(4, 6), 16) / 255];
}
const hcache = new Map();
export function col(c) { if (Array.isArray(c)) return c; let v = hcache.get(c); if (!v) { v = hex(c); hcache.set(c, v); } return v; }

// ---------------------------------------------------------------- affine transforms (R row-major 3x3, t)
export class Xf {
  constructor(R, t) { this.R = R || [1, 0, 0, 0, 1, 0, 0, 0, 1]; this.t = t || [0, 0, 0]; }
  mul(o) {
    const a = this.R, b = o.R, R = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    const t = this.ap(o.t);
    return new Xf(R, t);
  }
  ap(p) { const R = this.R; return [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + this.t[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + this.t[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + this.t[2]]; }
}
export const T = (x, y, z) => new Xf(null, [x, y, z]);
export const S = (s) => new Xf([s, 0, 0, 0, s, 0, 0, 0, s]);
export const RZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Xf([c, -s, 0, s, c, 0, 0, 0, 1]); };
export const RX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Xf([1, 0, 0, 0, c, -s, 0, s, c]); };
export const RY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Xf([c, 0, s, 0, 1, 0, -s, 0, c]); };
export const chain = (...xs) => xs.reduce((a, b) => a.mul(b));

const CUBE = []; for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of [-.5, .5]) CUBE.push([x, y, z]);
const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const mean = (pts) => { let x = 0, y = 0, z = 0; for (const p of pts) { x += p[0]; y += p[1]; z += p[2]; } const n = pts.length; return [x / n, y / n, z / n]; };

// ---------------------------------------------------------------- scene
export class Scene {
  constructor() { this.polys = []; this.decals = []; this.shadows = []; this.glows = []; this.water = null; this.ground = '#5cbf4a'; this.floorClip = null; }
  box(xf, size, color, o = {}) {
    const c = col(color), sx = size[0], sy = size[1], sz = size[2];
    const pts = CUBE.map(p => xf.ap([p[0] * sx, p[1] * sy, p[2] * sz]));
    const ctr = xf.t.slice();
    const kind = o.emissive ? 'e' : 's', alpha = o.alpha ?? 1, bias = o.bias || 0, layer = o.layer ?? 2;
    for (const f of FACES) this.polys.push({ pts: [pts[f[0]], pts[f[1]], pts[f[2]], pts[f[3]]], c, kind, alpha, bias, ctr, layer });
  }
  prism(xf, radius, height, n, color, o = {}) {
    const c = col(color); const B = [], Tt = [];
    for (let i = 0; i < n; i++) { const a = 2 * PI * (i + .5) / n; B.push(xf.ap([radius * Math.cos(a), radius * Math.sin(a), 0])); Tt.push(xf.ap([radius * Math.cos(a), radius * Math.sin(a), height])); }
    const ctr = xf.ap([0, 0, height / 2]); const bias = o.bias || 0, layer = o.layer ?? 2;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.polys.push({ pts: [B[i], B[j], Tt[j], Tt[i]], c, kind: o.emissive ? 'e' : 's', alpha: 1, bias, ctr, layer }); }
    this.polys.push({ pts: Tt.slice(), c, kind: o.emissive ? 'e' : 's', alpha: 1, bias: bias + .001, ctr, layer });
    this.polys.push({ pts: B.slice().reverse(), c, kind: 's', alpha: 1, bias, ctr, layer });
  }
  quad(pts, color, o = {}) { this.polys.push({ pts, c: col(color), kind: o.kind || 's', alpha: o.alpha ?? 1, bias: o.bias || 0, ctr: o.center || mean(pts), layer: o.layer ?? 2 }); }
  decal(x0, y0, x1, y1, color, z = .005, alpha = 1) { this.decals.push({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], c: col(color), alpha }); }
  shadow(x, y, rx, ry, alpha = .35, z = .01) { this.shadows.push([x, y, rx, ry, alpha, z]); }
  glow(pos, r, color, alpha = .8) { this.glows.push([pos, r, col(color), alpha]); }
}

// ---------------------------------------------------------------- camera
export class Camera {
  constructor(pos, target, fov = 50, roll = 0) {
    this.pos = pos; let f = sub(target, pos); const n = norm(f) || 1; f = [f[0] / n, f[1] / n, f[2] / n];
    let r = cross(f, [0, 0, 1]); const rn = norm(r) || 1; r = [r[0] / rn, r[1] / rn, r[2] / rn];
    let u = cross(r, f);
    if (roll) { const c = Math.cos(roll), s = Math.sin(roll); const r2 = [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s]; u = [-r[0] * s + u[0] * c, -r[1] * s + u[1] * c, -r[2] * s + u[2] * c]; r = r2; }
    this.f = f; this.r = r; this.u = u; this.focal = (H / 2) / Math.tan(fov * PI / 360);
  }
  toCam(p) { const d = sub(p, this.pos); return [dot(d, this.r), dot(d, this.u), dot(d, this.f)]; }
  project(c) { const z = Math.max(c[2], 1e-4); return [W / 2 + c[0] / z * this.focal, H / 2 - c[1] / z * this.focal]; }
  proj(p) { return this.project(this.toCam(p)); }
  horizonY() { const pitch = Math.asin(Math.max(-1, Math.min(1, this.f[2]))); return H / 2 + Math.tan(pitch) * this.focal; }
  yaw() { return Math.atan2(this.f[1], this.f[0]); }
}

function clipNear(c, v = .05) {
  const out = [], n = c.length;
  for (let i = 0; i < n; i++) {
    const a = c[i], b = c[(i + 1) % n]; const ia = a[2] >= v, ib = b[2] >= v;
    if (ia) out.push(a);
    if (ia !== ib) { const t = (v - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, v]); }
  }
  return out.length >= 3 ? out : null;
}
function clipZ(p, level, keepAbove) {
  const out = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n]; const ia = (a[2] >= level) === keepAbove, ib = (b[2] >= level) === keepAbove;
    if (ia) out.push(a);
    if (ia !== ib) { const t = (level - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, level]); }
  }
  return out.length >= 3 ? out : null;
}

// ---------------------------------------------------------------- lighting
export class Light {
  constructor(o = {}) {
    const d = o.sun || [-.5, -.8, .9]; const n = norm(d); this.L = [d[0] / n, d[1] / n, d[2] / n];
    this.ambient = o.ambient ?? .45; this.diffuse = o.diffuse ?? .65; this.tint = col(o.tint || '#ffffff');
    this.fog = col(o.fog || '#cfe8ff'); this.fogDensity = o.fogDensity ?? .012; this.flash = o.flash || 0;
  }
}
export function lightMix(a, b, k) {
  const l = new Light(); const m = (x, y) => x + (y - x) * k; const mv = (x, y) => [m(x[0], y[0]), m(x[1], y[1]), m(x[2], y[2])];
  l.ambient = m(a.ambient, b.ambient); l.diffuse = m(a.diffuse, b.diffuse); l.fogDensity = m(a.fogDensity, b.fogDensity); l.flash = m(a.flash, b.flash);
  l.L = mv(a.L, b.L); l.tint = mv(a.tint, b.tint); l.fog = mv(a.fog, b.fog); return l;
}
function shade(light, n) {
  if (!n) return light.ambient + light.diffuse * .6;
  const d = Math.max(0, dot(n, light.L)); const side = Math.abs(n[2]) < .5 ? .08 * (n[0] - n[1]) : 0;
  return light.ambient + light.diffuse * d + side + light.flash * .5;
}
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
export const rgb = (c, a = 1) => a >= 1 ? `rgb(${(cl(c[0]) * 255) | 0},${(cl(c[1]) * 255) | 0},${(cl(c[2]) * 255) | 0})` : `rgba(${(cl(c[0]) * 255) | 0},${(cl(c[1]) * 255) | 0},${(cl(c[2]) * 255) | 0},${a})`;

// ---------------------------------------------------------------- renderer
export function render(ctx, scene, cam, light, sky, overlay, shake = [0, 0]) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, shake[0], shake[1]);
  ctx.lineJoin = 'round';
  const hy = cam.horizonY();
  sky(ctx, cam, hy);
  const g = col(scene.ground), F = light.fog, up = shade(light, [0, 0, 1]);
  const grad = ctx.createLinearGradient(0, hy, 0, H);
  grad.addColorStop(0, rgb([g[0] * .35 + F[0] * .65, g[1] * .35 + F[1] * .65, g[2] * .35 + F[2] * .65]));
  grad.addColorStop(.25, rgb([(g[0] * .7 + F[0] * .3) * up, (g[1] * .7 + F[1] * .3) * up, (g[2] * .7 + F[2] * .3) * up]));
  grad.addColorStop(1, rgb([g[0] * up, g[1] * up, g[2] * up]));
  ctx.fillStyle = grad; ctx.fillRect(-50, hy, W + 100, H - hy + 100);

  const draw = (pts3, c, alpha = 1, stroke = true, emissive = false, n = null, unshaded = false) => {
    let cs = pts3.map(p => cam.toCam(p));
    let zmax = -1e9, zmin = 1e9; for (const q of cs) { if (q[2] > zmax) zmax = q[2]; if (q[2] < zmin) zmin = q[2]; }
    if (zmax < .05) return;
    if (zmin < .05) { cs = clipNear(cs); if (!cs) return; }
    const p = cs.map(q => cam.project(q));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    if (x1 < -50 || x0 > W + 50 || y1 < -50 || y0 > H + 50) return;
    const m = mean(pts3); const dist = Math.hypot(m[0] - cam.pos[0], m[1] - cam.pos[1], m[2] - cam.pos[2]);
    let r = c[0], gg = c[1], b = c[2];
    if (!emissive && !unshaded) { const s = shade(light, n); r = r * light.tint[0] * s + light.flash * .35; gg = gg * light.tint[1] * s + light.flash * .35; b = b * light.tint[2] * s + light.flash * .35; }
    if (!emissive) { const fk = 1 - Math.exp(-dist * light.fogDensity); r = r * (1 - fk) + F[0] * fk; gg = gg * (1 - fk) + F[1] * fk; b = b * (1 - fk) + F[2] * fk; }
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath();
    const st = rgb([r, gg, b], alpha); ctx.fillStyle = st; ctx.fill();
    if (stroke && alpha >= 1) { ctx.strokeStyle = st; ctx.lineWidth = 1; ctx.stroke(); }
  };
  for (const d of scene.decals) draw(d.pts, d.c, d.alpha, true, false, [0, 0, 1]);
  for (const [x, y, rx, ry, a, z] of scene.shadows) {
    const pts = []; for (let i = 0; i < 16; i++) { const an = i / 16 * 2 * PI; pts.push([x + rx * Math.cos(an), y + ry * Math.sin(an), z]); }
    draw(pts, [0, 0, 0], a * (1 - light.flash * .5), false, false, null, true);
  }
  const items = []; const wl = scene.water ? scene.water.level : null;
  for (const P of scene.polys) {
    let pts = P.pts; const n0 = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])); const nn = norm(n0); if (nn < 1e-9) continue;
    const n = [n0[0] / nn, n0[1] / nn, n0[2] / nn];
    const c0 = mean(pts);
    if (dot(n, sub(c0, cam.pos)) >= 0 && P.alpha >= 1) continue;
    const dkey = -Math.hypot(P.ctr[0] - cam.pos[0], P.ctr[1] - cam.pos[1], P.ctr[2] - cam.pos[2]) + P.bias;
    let zmin = 1e9; for (const q of pts) if (q[2] < zmin) zmin = q[2];
    if (scene.floorClip !== null && zmin < scene.floorClip) { pts = clipZ(pts, scene.floorClip, true); if (!pts) continue; }
    if (wl !== null && zmin < wl) {
      const below = clipZ(pts, wl, false), above = clipZ(pts, wl, true);
      if (below) items.push([0, dkey, below, [P.c[0] * .55, P.c[1] * .55 + .08, P.c[2] * .55 + .18], P.kind, P.alpha, n]);
      if (above) items.push([P.layer, dkey, above, P.c, P.kind, P.alpha, n]);
    } else items.push([P.layer, dkey, pts, P.c, P.kind, P.alpha, n]);
  }
  items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let waterDrawn = false;
  for (const it of items) {
    if (it[0] >= 1 && !waterDrawn && scene.water) { drawWater(scene.water, light, draw); waterDrawn = true; }
    draw(it[2], it[3], it[5], it[4] !== 'f', it[4] === 'e', it[6]);
  }
  if (scene.water && !waterDrawn) drawWater(scene.water, light, draw);
  ctx.globalCompositeOperation = 'lighter';
  for (const [pos, r, c, a] of scene.glows) {
    const q = cam.toCam(pos); if (q[2] < .1) continue; const p = cam.project(q); const rp = r / q[2] * cam.focal;
    if (rp < .5 || rp > 6000) continue;
    const gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rp); gr.addColorStop(0, rgb(c, a)); gr.addColorStop(1, rgb(c, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p[0], p[1], rp, 0, 2 * PI); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  if (overlay) overlay(ctx, cam);
  ctx.restore();
}

function drawWater(w, light, draw) {
  const lvl = w.level, t = w.t, base = col(w.color || '#2f6fb0'); const [x0, x1, y0, y1] = w.extent || [-60, 60, -10, 90]; const st = w.step || 3;
  const hg = (x, y) => lvl + .12 * Math.sin(x * .7 + t * 2.3) + .1 * Math.sin(y * .9 - t * 1.7);
  for (let x = x0; x < x1; x += st) for (let y = y0; y < y1; y += st) {
    const pts = [[x, y, hg(x, y)], [x + st, y, hg(x + st, y)], [x + st, y + st, hg(x + st, y + st)], [x, y + st, hg(x, y + st)]];
    const n0 = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])); const nn = norm(n0); const n = [n0[0] / nn, n0[1] / nn, n0[2] / nn];
    const sh = .85 + .6 * Math.max(0, dot(n, light.L)) ** 8 + .25 * Math.sin(x * 1.3 + y * .8 + t * 3);
    draw(pts, [base[0] * (.8 + .25 * sh) + light.flash * .3, base[1] * (.8 + .25 * sh) + light.flash * .3, base[2] * (.8 + .25 * sh) + light.flash * .3], .86, false, false, null, true);
  }
}

// ---------------------------------------------------------------- seeded random
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
