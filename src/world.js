// Environment: endless town street, houses, props, places, skies.
import { T, RZ, RX, RY, S, PI, W, H, col, rgb, rng } from './engine.js';

export const ROOFS = ['#c0392b', '#2c6fbb', '#d4a017', '#7f8c8d', '#16a085', '#8e44ad'];
export const WALLS = ['#e8d9b5', '#f4f4f0', '#d9c3a0', '#cfe3f5', '#f6e1e1', '#e2f0d9'];

export function house(sc, x, y, w = 4, d = 4, h = 3, wall = '#e8d9b5', roof = '#c0392b', facing = -1, lit = false) {
  sc.box(T(x, y, h / 2), [w, d, h], wall);
  const rh = 1.4;
  for (const s of [-1, 1]) { const a = -Math.atan2(rh, d / 2) * s; sc.box(T(x, y + s * d / 4, h + rh / 2).mul(RX(a)), [w + .4, Math.hypot(d / 2, rh) + .3, .18], roof); }
  for (const side of [-1, 1]) {
    const xs = x + side * (w / 2 - .01); let tri = [[xs, y - d / 2, h], [xs, y + d / 2, h], [xs, y, h + rh]];
    if (side < 0) tri = tri.reverse();
    sc.quad([...tri, tri[2]], wall, { center: [x, y, h / 2] });
  }
  sc.box(T(x, y, h + rh + .05), [w + .5, .25, .12], roof);
  const fy = y + facing * d / 2, win = lit ? '#ffe9a8' : '#7fd3ff';
  sc.box(T(x - w * .18, fy + facing * .03, .75), [.8, .06, 1.5], '#6b3e1f');
  sc.box(T(x + w * .2, fy + facing * .03, 1.8), [.9, .06, .8], win, { emissive: lit });
  sc.box(T(x + w * .2, fy + facing * .04, 1.8), [.06, .06, .8], '#ffffff');
  if (h > 3.5) sc.box(T(x - w * .18, fy + facing * .03, 2.7), [.7, .06, .6], win, { emissive: lit });
}
export function tree(sc, x, y, t = 0, s = 1) {
  const sw = .06 * Math.sin(t * 1.6 + x * .7);
  sc.box(T(x, y, .9 * s), [.35 * s, .35 * s, 1.8 * s], '#7b4a22');
  const top = T(x, y, 1.8 * s).mul(RX(sw)).mul(RY(sw * .7));
  sc.box(top.mul(T(0, 0, .6 * s)), [1.6 * s, 1.6 * s, 1.1 * s], '#2e8b3a');
  sc.box(top.mul(T(0, 0, 1.35 * s)), [1 * s, 1 * s, .6 * s], '#38a447');
}
export function lamp(sc, x, y, on = false) {
  sc.box(T(x, y, 1.6), [.14, .14, 3.2], '#3a3a3a'); sc.box(T(x, y - .3, 3.2), [.14, .7, .12], '#3a3a3a');
  sc.box(T(x, y - .6, 3.08), [.3, .3, .14], '#fff3a0', { emissive: true });
  if (on) sc.glow([x, y - .6, 3], 1.6, '#fff3a0', .45);
}
export function car(sc, x, y, color, yaw = 0) {
  const b = T(x, y, 0).mul(RZ(yaw));
  for (const dx of [-.9, .9]) for (const dy of [-.55, .55]) sc.box(b.mul(T(dx, dy, .25)), [.5, .2, .5], '#222222');
  sc.box(b.mul(T(0, 0, .6)), [2.8, 1.3, .6], color); sc.box(b.mul(T(-.1, 0, 1.15)), [1.5, 1.2, .5], '#9fd8ff'); sc.box(b.mul(T(-.1, 0, 1.42)), [1.5, 1.22, .08], color);
}
export function fence(sc, x0, x1, y) {
  for (let x = x0; x < x1; x += .6) sc.box(T(x, y, .4), [.14, .1, .8], '#f2e6cf');
  sc.box(T((x0 + x1) / 2, y, .55), [x1 - x0, .08, .1], '#f2e6cf');
}
export function bench(sc, x, y, yaw = 0) {
  const b = T(x, y, 0).mul(RZ(yaw));
  sc.box(b.mul(T(0, 0, .5)), [1.8, .5, .1], '#a0522d'); sc.box(b.mul(T(0, .25, .85)), [1.8, .08, .45], '#a0522d');
  for (const dx of [-.75, .75]) sc.box(b.mul(T(dx, 0, .25)), [.1, .45, .5], '#333333');
}

export function street(sc, t = 0, o = {}) {
  const x0 = o.x0 ?? -70, x1 = o.x1 ?? 70, lights = !!o.lights;
  sc.ground = '#57b947';
  sc.decal(x0, -3, x1, 3, '#5a6066');
  for (let x = x0; x < x1; x += 4) sc.decal(x, -.12, x + 2, .12, '#f1c40f', .008);
  sc.decal(x0, -4.6, x1, -3, '#cfcfcf'); sc.decal(x0, 3, x1, 4.6, '#cfcfcf');
  sc.decal(x0, -4.7, x1, -4.6, '#9a9a9a', .009); sc.decal(x0, 4.6, x1, 4.7, '#9a9a9a', .009);
  const r = rng(11); let i = 0;
  for (let x = x0 + 2; x < x1; x += 7, i++) {
    const hh = [3, 3, 4.2][(r() * 3) | 0];
    house(sc, x, 9.5, 4.6, 4.2, hh, WALLS[i % 6], ROOFS[(i * 2) % 6], -1, lights);
    sc.decal(x - .7, 4.7, x + .3, 7.4, '#cfcfcf'); fence(sc, x - 3.2, x - 1.2, 6.6);
    if (i % 2 === 0) tree(sc, x + 3.5, 7.2, t);
  }
  for (let x = x0 + 5; x < x1; x += 12) lamp(sc, x, 4, lights);
  if (o.nearTrees !== false) for (let x = x0 + 9; x < x1; x += 14) tree(sc, x, -6, t, .9);
  i = 0; for (let x = x0 + 5; x < x1; x += 9, i++) house(sc, x, 21, 6, 5, [4.2, 5.5][(r() * 2) | 0], WALLS[(i + 2) % 6], ROOFS[(i + 4) % 6], -1, lights);
}

export function park(sc, t = 0) {
  sc.ground = '#5cbf4a';
  sc.decal(-40, -2, 40, 2, '#d9c08a');
  const r = rng(4);
  for (let i = 0; i < 26; i++) { const x = -30 + r() * 60, y = 4 + r() * 18; tree(sc, x, y, t, .9 + r() * .5); }
  for (let i = 0; i < 10; i++) { const x = -30 + r() * 60, y = -6 - r() * 10; tree(sc, x, y, t, .8 + r() * .4); }
  bench(sc, -3, 3.2, 0); bench(sc, 6, 3.2, 0);
  // fountain
  sc.prism(T(12, 6, 0), 2, .6, 12, '#bdc3c7'); sc.prism(T(12, 6, .55), 1.7, .06, 12, '#5dade2');
  sc.prism(T(12, 6, 0), .3, 1.6, 8, '#bdc3c7'); sc.glow([12, 6, 1.9 + .1 * Math.sin(t * 6)], .7, '#d6f0ff', .5);
  for (let x = -40; x < 40; x += 9) lamp(sc, x, 2.4, false);
  let i = 0; for (let x = -45; x < 45; x += 9, i++) house(sc, x, 30, 6, 5, 4.2, WALLS[i % 6], ROOFS[(i + 1) % 6]);
}

export function school(sc, t = 0) {
  street(sc, t, { x0: -70, x1: 70 });
  // big school building across the road (in front of the house row)
  sc.box(T(0, 9.2, 3), [16, 5, 6], '#d35400', { layer: 2 });
  sc.box(T(0, 9.2, 6.2), [16.6, 5.6, .4], '#7f8c8d');
  for (let i = -3; i <= 3; i++) { if (i === 0) continue; sc.box(T(i * 2.1, 6.67, 2), [1.2, .06, 1.1], '#7fd3ff'); sc.box(T(i * 2.1, 6.67, 4.3), [1.2, .06, 1.1], '#7fd3ff'); }
  sc.box(T(0, 6.67, 1.1), [2.2, .08, 2.2], '#6b3e1f');
  sc.box(T(0, 6.66, 5.2), [5, .08, .8], '#ffffff');
  sc.box(T(-9.5, 7, 3), [.12, .12, 6], '#cccccc');
  const wv = Math.sin(t * 5) * .15; sc.box(T(-8.8, 7, 5.5).mul(RZ(wv)), [1.4, .05, .8], '#3ef7ff', { emissive: true });
}

export function indoor(sc, t = 0, wallColor = '#f6efe2') {
  sc.ground = '#c89b68';
  for (let i = -6; i < 7; i++) sc.decal(i, -6, i + .04, 8, '#a87d4e', .004);
  sc.box(T(0, 3.2, 2.5), [14, .3, 5], wallColor, { layer: 1 });
  for (let i = -6; i < 7; i++) for (let j = 0; j < 3; j++) sc.box(T(i * .9, 3.04, .9 + j * .7), [.8, .04, .6], ['#dff1f7', '#cde8f2'][(i + j + 12) % 2], { layer: 1, bias: .5 });
  sc.box(T(2.6, 3, 3.2), [2, .1, 1.4], '#9fd8ff', { emissive: true, layer: 1, bias: .5 }); sc.glow([2.6, 2.6, 3.2], 2.5, '#fff6d0', .35);
  // table + mug
  sc.box(T(-1.6, 1.4, .45), [2.2, 1.2, .1], '#8e5a2b'); for (const dx of [-.95, .95]) for (const dy of [-.45, .45]) sc.box(T(-1.6 + dx, 1.4 + dy, .2), [.1, .1, .4], '#6b3e1f');
}

export function hill(sc, t = 0) {
  sc.ground = '#57b947';
  for (let i = 0; i < 5; i++) { const r = 9 - i * 1.7; sc.box(T(0, 0, .25 + i * .5), [r * 2, r * 2, .5], ['#4caf50', '#5cbf4a'][i % 2], { layer: 1, bias: i * .01 }); }
  for (const [x, y] of [[-8, 6], [7, 7], [-10, -3], [10, -2]]) tree(sc, x, y, t, 1.1);
  return 2.5;
}

// ---------------------------------------------------------------- Storm Island (original battle-royale-style world)
export function palm(sc, x, y, t = 0, s = 1) {
  const sw = .08 * Math.sin(t * 1.3 + x);
  for (let i = 0; i < 5; i++) sc.box(T(x + i * .12 * s, y, (.45 + i * .9) * s).mul(RY(.12)), [.38 * s, .38 * s, .95 * s], i % 2 ? '#a0703a' : '#8a5e2e');
  const top = T(x + .6 * s, y, 4.6 * s).mul(RX(sw));
  for (let k = 0; k < 6; k++) sc.box(top.mul(RZ(k * PI / 3)).mul(T(1.1 * s, 0, -.25 * s)).mul(RY(.35)), [2.2 * s, .7 * s, .12 * s], k % 2 ? '#2fa84f' : '#3cc45e');
  sc.box(top, [.5 * s, .5 * s, .4 * s], '#6b4a20');
}
export function hut(sc, x, y, color = '#c98a4b', roof = '#3b7dd8', yaw = 0) {
  const b = T(x, y, 0).mul(RZ(yaw));
  sc.box(b.mul(T(0, 0, 1.4)), [4, 3.4, 2.8], color);
  sc.box(b.mul(T(0, 0, 3.05)), [4.6, 4, .5], roof); sc.box(b.mul(T(0, 0, 3.5)), [3.2, 2.6, .4], roof);
  sc.box(b.mul(T(-.8, -1.71, .9)), [.9, .05, 1.8], '#5a3a1c'); sc.box(b.mul(T(1, -1.71, 1.8)), [.9, .05, .7], '#7fd3ff');
}
export function rock(sc, x, y, s = 1, c = '#8d8f94') { sc.box(T(x, y, .35 * s).mul(RZ(x * 1.3)), [1.4 * s, 1.1 * s, .7 * s], c); sc.box(T(x + .2 * s, y, .8 * s).mul(RZ(x)), [.8 * s, .7 * s, .4 * s], '#a3a5aa'); }
export function stormWall(sc, cx, cy, r, t = 0, h = 40) {
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * 2 * PI, a1 = (i + 1) / n * 2 * PI, p = (a, z) => [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
    const fl = .5 + .1 * Math.sin(t * 3 + i);
    sc.quad([p(a0, 0), p(a1, 0), p(a1, h), p(a0, h)], i % 2 ? '#a24bff' : '#c46bff', { kind: 'e', alpha: fl, layer: 2 });
  }
}
export function island(sc, t = 0, o = {}) {
  sc.ground = '#2b8fd6';
  sc.decal(-70, -70, 70, 70, '#2b8fd6', .002);
  sc.decal(-46, -40, 46, 46, '#f1dca0', .004); sc.decal(-42, -36, 42, 42, '#57b947', .006);
  sc.decal(-14, -3, 14, 3, '#d9c08a', .008); sc.decal(-3, -30, 3, 30, '#d9c08a', .008);
  const r = rng(5);
  for (let i = 0; i < 26; i++) { const x = (r() - .5) * 80, y = 6 + r() * 34; if (Math.abs(x) < 4) continue; palm(sc, x, y, t, .8 + r() * .5); }
  for (const [x, y] of [[-30, -12], [32, -16], [-40, -2], [40, 4]]) palm(sc, x, y, t, 1);
  hut(sc, -9, 11, '#c98a4b', '#3b7dd8'); hut(sc, 9, 13, '#e3c07a', '#e85d3a', .3); hut(sc, 22, 9, '#b9d6e8', '#7a52c7', -.2); hut(sc, -24, 12, '#efd1a6', '#2fa84f', .2);
  for (const [x, y, s] of [[-6, 6, 1], [14, 5, .8], [-18, 4, 1.2], [26, 18, 1.4], [-30, 20, 1]]) rock(sc, x, y, s);
  sc.box(T(-17, 22, 4), [.3, .3, 8], '#7b4a22'); sc.box(T(-17, 22, 8.2), [3, 3, .4], '#a0703a'); sc.box(T(-17, 22, 9.4), [3.2, 3.2, .3], '#e85d3a');
  if (o.storm != null) stormWall(sc, o.cx ?? 0, o.cy ?? 14, o.storm, t);
}

// ---------------------------------------------------------------- Blocklands (original blocky survival world)
const GRASS = '#5cb83c', DIRT = '#8a5a34', STONE = '#7d7f86', LEAF = ['#2f9a3a', '#3aae46'], LOG = '#6e4a2a';
export function cubeTree(sc, x, y, s = 1) {
  sc.box(T(x, y, 1.5 * s), [.9 * s, .9 * s, 3 * s], LOG);
  sc.box(T(x, y, 3.4 * s), [3 * s, 3 * s, 1.6 * s], LEAF[0]); sc.box(T(x, y, 4.6 * s), [1.8 * s, 1.8 * s, 1 * s], LEAF[1]);
}
function column(sc, x, y, w, h, top = GRASS) {
  if (h > .6) sc.box(T(x, y, (h - .5) / 2), [w, w, h - .5], h > 3 ? STONE : DIRT);
  sc.box(T(x, y, h - .25), [w, w, .5], top);
}
export function blockland(sc, t = 0, o = {}) {
  sc.ground = GRASS;
  sc.decal(-70, -2.2, 70, 2.2, '#b08a57', .006);                                     // dirt path
  for (let x = -70; x < 70; x += 2) if ((x / 2) % 3 === 0) sc.decal(x, -2.2, x + 2, -1.2, '#9c7748', .008);
  const r = rng(21), hgt = (x, y) => Math.max(0, Math.round(1.5 + 1.6 * Math.sin(x * .09 + 1) + 1.4 * Math.cos(y * .13 + x * .05) + (y - 10) * .09));
  for (let x = -48; x <= 48; x += 4) for (let y = 10; y <= 42; y += 4) { const h = hgt(x, y); if (h > 0) column(sc, x, y, 4, h * 1.1, h > 4 ? '#eef3f5' : GRASS); }
  for (let x = -48; x <= 48; x += 4) for (const y of [-14, -18]) { const h = Math.round(1 + r() * 2); column(sc, x, y, 4, h); }
  for (let i = 0; i < 14; i++) { const x = -44 + i * 6.5 + r() * 2, y = 6 + r() * 3; if (Math.abs(x) > 3) cubeTree(sc, x, y, .8 + r() * .4); }
  for (const [x, y] of [[-26, -9], [24, -8]]) cubeTree(sc, x, y, 1);
  sc.box(T(16, 9.5, 1.5), [3, .4, 3], '#1a1410');                                    // mine entrance
  for (const dx of [-1.7, 1.7]) sc.box(T(16 + dx, 9.6, 1.6), [.4, .5, 3.2], LOG); sc.box(T(16, 9.6, 3.2), [3.8, .5, .4], LOG);
  sc.box(T(-12, 9, 1.25), [5, 4, 2.5], '#9b9ea6'); sc.box(T(-12, 9, 2.75), [5.4, 4.4, .5], LOG);  // cobble hut
  sc.box(T(-13, 6.99, .9), [1, .05, 1.8], '#6b3e1f'); sc.box(T(-10.6, 6.99, 1.5), [.9, .05, .8], '#bfe6ff');
  for (let i = 0; i < 10; i++) { const x = (r() - .5) * 40, y = 3 + r() * 3; sc.box(T(x, y, .2), [.15, .15, .4], '#3a8a2a'); sc.box(T(x, y, .45), [.3, .3, .2], ['#ff5d5d', '#ffd23f', '#7fd3ff'][i % 3]); }
  if (o.night) { for (const [x, y] of [[-9, 5], [7, 6], [12, 4.5], [-15, 6.5]]) PROPS.gloomer(sc, x, y, 1, t + x); }
}
export function mine(sc, t = 0) {
  sc.ground = '#55565c';
  sc.decal(-30, -.9, 30, -.6, '#6e4a2a', .008); sc.decal(-30, .6, 30, .9, '#6e4a2a', .008);
  for (let x = -30; x < 30; x += 1.5) sc.decal(x, -1, x + .35, 1, '#4a3420', .007);
  const r = rng(9);
  for (let x = -24; x <= 24; x += 2) for (let z = 1; z <= 9; z += 2) {
    const k = r(), c = k < .06 ? 'crystal' : k < .11 ? 'gold' : null;
    sc.box(T(x, 7, z), [2, 2, 2], [STONE, '#6f7178', '#868891'][(x + z) & 1 ? 1 : (k * 3) | 0]);
    if (c === 'crystal') { sc.box(T(x, 5.98, z), [.8, .05, .8], '#3ef7ff', { emissive: true, bias: .03 }); sc.glow([x, 5.7, z], 1.2, '#3ef7ff', .4); }
    if (c === 'gold') { sc.box(T(x + .3, 5.98, z - .2), [.5, .05, .5], '#ffd23f', { emissive: true, bias: .03 }); sc.box(T(x - .4, 5.98, z + .3), [.4, .05, .4], '#ffd23f', { emissive: true, bias: .03 }); }
  }
  for (const sx of [-1, 1]) for (let y = -6; y <= 6; y += 2) for (let z = 1; z <= 9; z += 2) sc.box(T(sx * 26, y, z), [2, 2, 2], STONE);
  for (const x of [-12, -4, 4, 12]) { sc.box(T(x, 5.9, 3.2), [.2, .2, .8], LOG); sc.box(T(x, 5.9, 3.7), [.25, .25, .25], '#ffb347', { emissive: true }); sc.glow([x, 5.6, 3.8], 2.4 + .2 * Math.sin(t * 9 + x), '#ffb347', .45); }
  for (const x of [-18, 18]) { sc.box(T(x, 4, 2.5), [.6, .6, 5], LOG); sc.box(T(x, 0, 5.2), [.6, 8.6, .6], LOG); }
}

// ---------------------------------------------------------------- props Claude can put in a scene
export const PROPS = {
  gloomer(sc, x, y, s = 1, t = 0) {
    const hop = Math.abs(Math.sin(t * 3)) * .4, b = T(x, y, hop).mul(S(s)).mul(RZ(Math.sin(t) * .3));
    sc.box(b.mul(T(0, 0, .55)), [1, 1, 1.1], '#2b2440'); sc.box(b.mul(T(0, 0, 1.15)), [1.1, 1.1, .12], '#3d3360');
    for (const dx of [-.22, .22]) { sc.box(b.mul(T(dx, -.51, .7)), [.2, .02, .14], '#b6ff3b', { emissive: true, bias: .03 }); }
    sc.box(b.mul(T(0, -.51, .42)), [.4, .02, .06], '#141414', { bias: .03 }); sc.glow(b.ap([0, -.6, .7]), .7, '#b6ff3b', .35);
  },
  pickaxe(sc, x, y, s = 1, t = 0) {
    const b = T(x, y, 1).mul(S(s)).mul(RY(.4 + .3 * Math.sin(t * 2)));
    sc.box(b, [.12, .12, 1.6], LOG); sc.box(b.mul(T(0, 0, .8)).mul(RY(PI / 2)), [.18, .14, 1.2], '#3ef7ff', { emissive: true }); sc.glow(b.ap([0, 0, .8]), .7, '#3ef7ff', .3);
  },
  crystal(sc, x, y, s = 1, t = 0) {
    const b = T(x, y, 0).mul(S(s));
    sc.box(b.mul(T(0, 0, .5)), [1, 1, 1], STONE);
    for (const [dx, dz, h] of [[0, .9, .9], [.25, .8, .6], [-.25, .75, .5]]) sc.box(b.mul(T(dx, 0, dz + h / 2)).mul(RY(dx)), [.22, .22, h], '#3ef7ff', { emissive: true });
    sc.glow(b.ap([0, 0, 1.3]), 1.4 * s, '#3ef7ff', .45 + .15 * Math.sin(t * 4));
  },
  workbench(sc, x, y, s = 1) {
    const b = T(x, y, 0).mul(S(s));
    sc.box(b.mul(T(0, 0, .5)), [1.2, 1.2, 1], '#a0703a'); sc.box(b.mul(T(0, 0, 1.03)), [1.24, 1.24, .08], '#c98a4b');
    for (const [dx, dy] of [[-.3, -.3], [.3, .3], [.3, -.3]]) sc.box(b.mul(T(dx, dy, 1.1)), [.18, .18, .08], '#6e4a2a');
    sc.box(b.mul(T(0, -.61, .5)), [.5, .02, .4], '#6e4a2a', { bias: .02 });
  },

  chest(sc, x, y, s = 1, t = 0) {
    const b = T(x, y, 0).mul(S(s)); const open = .5 + .5 * Math.sin(Math.min(t, 1.2) * 1.3);
    sc.box(b.mul(T(0, 0, .35)), [1.2, .7, .7], '#8a5a24'); sc.box(b.mul(T(0, 0, .35)), [1.24, .74, .12], '#f1c40f'); sc.box(b.mul(T(0, -.37, .45)), [.18, .04, .22], '#f1c40f');
    sc.box(b.mul(T(0, .35, .7)).mul(RX(-open * 1.1)).mul(T(0, -.35, .12)), [1.2, .7, .24], '#9c6a2c');
    sc.glow(b.ap([0, 0, 1.1]), 1.3 * s, '#ffd84a', .55 + .2 * Math.sin(t * 8));
    for (let i = 0; i < 6; i++) sc.glow(b.ap([.5 * Math.cos(i + t * 2), .3 * Math.sin(i + t * 2), 1 + ((t * .8 + i / 6) % 1) * 1.4]), .12, '#fff3a0', .9);
  },
  blimp(sc, x, y, s = 1, t = 0) {
    const b = T(x + 2 - t * 1.2, y + 50, 19).mul(S(s * 2.6));
    sc.box(b, [7, 2.4, 2.4], '#f2f2f2'); sc.box(b, [7.2, 2.5, .5], '#3b7dd8'); sc.box(b.mul(T(-3.8, 0, 0)), [.8, 1.6, 1.6], '#e85d3a'); sc.box(b.mul(T(3.7, 0, .4)), [.4, .2, 2.6], '#e85d3a');
    sc.box(b.mul(T(0, 0, -1.8)), [2.4, 1.2, .9], '#5a3a1c'); sc.box(b.mul(T(0, -.61, -1.8)), [1.8, .02, .4], '#7fd3ff', { emissive: true });
  },

  dog(sc, x, y, s = 1, t = 0) {
    const b = T(x, y, 0).mul(S(s)); const wag = Math.sin(t * 14) * .5;
    sc.box(b.mul(T(0, 0, .45)), [.9, .4, .4], '#c68642'); for (const dx of [-.3, .3]) for (const dy of [-.12, .12]) sc.box(b.mul(T(dx, dy, .15)), [.12, .12, .3], '#c68642');
    sc.box(b.mul(T(.55, 0, .7)), [.4, .38, .36], '#c68642'); sc.box(b.mul(T(.8, 0, .64)), [.16, .2, .14], '#8d5524');
    sc.box(b.mul(T(.6, -.191, .76)), [.06, .01, .06], '#141414', { bias: .05 }); sc.box(b.mul(T(.6, .191, .76)), [.06, .01, .06], '#141414', { bias: .05 });
    sc.box(b.mul(T(.5, -.16, .95)), [.1, .08, .14], '#8d5524'); sc.box(b.mul(T(.5, .16, .95)), [.1, .08, .14], '#8d5524');
    sc.box(b.mul(T(-.5, 0, .6)).mul(RZ(wag)).mul(T(-.15, 0, 0)), [.3, .08, .08], '#8d5524');
  },
  cat(sc, x, y, s = 1, t = 0) {
    const b = T(x, y, 0).mul(S(s * .8));
    sc.box(b.mul(T(0, 0, .4)), [.8, .36, .36], '#7f8c8d'); for (const dx of [-.28, .28]) for (const dy of [-.1, .1]) sc.box(b.mul(T(dx, dy, .12)), [.1, .1, .24], '#7f8c8d');
    sc.box(b.mul(T(.5, 0, .68)), [.36, .36, .32], '#7f8c8d'); sc.box(b.mul(T(.5, -.12, .9)), [.1, .08, .14], '#7f8c8d'); sc.box(b.mul(T(.5, .12, .9)), [.1, .08, .14], '#7f8c8d');
    sc.box(b.mul(T(-.45, 0, .7)).mul(RY(-.4 + .2 * Math.sin(t * 3))), [.08, .08, .6], '#7f8c8d');
  },
  cake(sc, x, y, s = 1, t = 0) {
    const b = T(x, y, 0).mul(S(s));
    sc.prism(b, .7, .5, 14, '#f8c8dc'); sc.prism(b.mul(T(0, 0, .5)), .5, .4, 14, '#ffffff'); sc.box(b.mul(T(0, 0, 1.05)), [.06, .06, .3], '#f1c40f');
    sc.glow(b.ap([0, 0, 1.3]), .25 * s, '#ffb347', .7 + .2 * Math.sin(t * 20));
  },
  pizza(sc, x, y, s = 1) { const b = T(x, y, .05).mul(S(s)); sc.prism(b, 1, .1, 16, '#f0c27b'); sc.prism(b.mul(T(0, 0, .1)), .85, .03, 16, '#e74c3c'); for (let i = 0; i < 6; i++) sc.box(b.mul(T(.5 * Math.cos(i), .5 * Math.sin(i), .15)), [.18, .18, .03], '#c0392b'); },
  phone(sc, x, y, s = 1, t = 0) { const b = T(x, y, 0).mul(S(s)); sc.box(b.mul(T(0, 0, .8)), [.5, .08, .9], '#222222'); sc.box(b.mul(T(0, -.045, .8)), [.44, .01, .8], '#3ef7ff', { emissive: true, bias: .02 }); sc.glow(b.ap([0, -.2, .8]), .6 * s, '#3ef7ff', .3); },
  trophy(sc, x, y, s = 1) { const b = T(x, y, 0).mul(S(s)); sc.box(b.mul(T(0, 0, .15)), [.6, .6, .3], '#5d4037'); sc.box(b.mul(T(0, 0, .5)), [.15, .15, .4], '#f1c40f'); sc.prism(b.mul(T(0, 0, .7)), .4, .6, 10, '#f1c40f'); sc.glow(b.ap([0, 0, 1]), .8 * s, '#fff3a0', .3); },
  crown(sc, x, y, s = 1) { const b = T(x, y, 0).mul(S(s)); sc.prism(b, .5, .3, 10, '#f1c40f'); for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; sc.box(b.mul(T(.42 * Math.cos(a), .42 * Math.sin(a), .4)), [.12, .12, .2], '#f1c40f'); } sc.box(b.mul(T(0, -.45, .15)), [.14, .05, .14], '#e74c3c', { emissive: true }); },
  ball(sc, x, y, s = 1, t = 0) { const b = T(x, y, .4 * s + Math.abs(Math.sin(t * 5)) * .6 * s).mul(S(s)).mul(RZ(t * 3)); sc.box(b, [.7, .7, .7], '#e74c3c'); sc.box(b, [.72, .2, .72], '#ffffff'); },
  ufo(sc, x, y, s = 1, t = 0) { const b = T(x, y, 6 + Math.sin(t * 2) * .4).mul(S(s * 1.5)).mul(RZ(t)); sc.prism(b, 2, .35, 16, '#bdc3c7', { emissive: false }); sc.prism(b.mul(T(0, 0, .35)), .9, .5, 12, '#7fffd4', { emissive: true }); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; sc.glow(b.ap([1.8 * Math.cos(a), 1.8 * Math.sin(a), .15]), .3, ['#ff4d6d', '#3ef7ff'][i % 2], .9); } sc.glow([x, y, 3], 3 * s, '#7fffd4', .18); },
  robot(sc, x, y, s = 1, t = 0) { const b = T(x, y, 0).mul(S(s)); for (const dx of [-.2, .2]) sc.box(b.mul(T(dx, 0, .4)), [.25, .3, .8], '#95a5a6'); sc.box(b.mul(T(0, 0, 1.2)), [.8, .5, .8], '#bdc3c7'); sc.box(b.mul(T(0, 0, 1.85)), [.55, .45, .45], '#95a5a6'); for (const dx of [-.12, .12]) sc.box(b.mul(T(dx, -.23, 1.9)), [.1, .02, .08], '#ff4d6d', { emissive: true }); sc.box(b.mul(T(0, 0, 2.2)), [.04, .04, .3], '#333'); sc.glow(b.ap([0, 0, 2.38]), .2, '#ff4d6d', .6 + .3 * Math.sin(t * 9)); },
  rocket(sc, x, y, s = 1, t = 0) { const b = T(x, y, 0).mul(S(s)); sc.prism(b.mul(T(0, 0, .5)), .5, 2.4, 10, '#ecf0f1'); sc.prism(b.mul(T(0, 0, 2.9)), .3, .5, 10, '#e74c3c'); for (let i = 0; i < 3; i++) sc.box(b.mul(RZ(i * 2.09)).mul(T(.55, 0, .6)), [.4, .06, .7], '#e74c3c'); sc.box(b.mul(T(0, -.48, 2)), [.3, .05, .3], '#7fd3ff'); },
  gift(sc, x, y, s = 1) { const b = T(x, y, 0).mul(S(s)); sc.box(b.mul(T(0, 0, .4)), [.8, .8, .8], '#e74c3c'); sc.box(b.mul(T(0, 0, .4)), [.82, .16, .82], '#f1c40f'); sc.box(b.mul(T(0, 0, .4)), [.16, .82, .82], '#f1c40f'); },
  tv(sc, x, y, s = 1, t = 0) { const b = T(x, y, 0).mul(S(s)); sc.box(b.mul(T(0, 0, .3)), [.3, .3, .6], '#333'); sc.box(b.mul(T(0, 0, 1.3)), [2.2, .15, 1.3], '#222'); sc.box(b.mul(T(0, -.08, 1.3)), [2, .01, 1.1], ['#3ef7ff', '#ff6fa8', '#b6ff3b'][((t * 3) | 0) % 3], { emissive: true, bias: .02 }); },
};
export const PROP_NAMES = Object.keys(PROPS);

// ---------------------------------------------------------------- skies
const SKIES = {
  blocky: [['#5aa9ff', '#cfeaff'], [1, 1, 1, .95], 'square', '#cfeaff'],
  cave: [['#120d0a', '#2a1f18'], null, null, '#2a1f18'],
  island: [['#38a8ff', '#c4ecff'], [1, 1, 1, .95], 'sun', '#9fdcff'],
  storm_purple: [['#24104a', '#9a4be0'], [.55, .4, .75, .8], null, '#9a4be0'],
  day: [['#4aa8ff', '#bfe6ff'], [1, 1, 1, .95], 'sun', '#bfe6ff'],
  storm: [['#1c2330', '#4a5566'], [.22, .25, .3, .95], null, '#4a5566'],
  sunset: [['#ff7e5f', '#ffd194'], [1, .85, .75, .9], 'low', '#ffd194'],
  night: [['#0b1030', '#2a2f5a'], [.3, .32, .5, .55], 'moon', '#2a2f5a'],
  dusk: [['#2a1f4a', '#c86b8b'], [.6, .45, .6, .7], null, '#c86b8b'],
  indoor: [['#f3e3c3', '#e3cba0'], null, null, '#e3cba0'],
  black: [['#000000', '#000000'], null, null, '#000000'],
};
export const SKY_NAMES = Object.keys(SKIES);
const SKYLINE = (() => { const r = rng(5); const a = []; let x = -400; while (x < 2400) { const w = 60 + r() * 60, h = 40 + r() * 60; a.push([x, w, h, (r() * 6) | 0, (r() * 6) | 0]); x += w + 8 + r() * 22; } return a; })();
const CLOUDS = (() => { const r = rng(6); return Array.from({ length: 9 }, () => [-200 + r() * 1500, 120 + r() * 580, 150 + r() * 150]); })();
const STARS = (() => { const r = rng(8); return Array.from({ length: 120 }, () => [r() * W, r() * 1.0, .5 + r() * 2]); })();

export function skyPainter(kind, t = 0) {
  const [[top, bot], cloud, sun, horizon] = SKIES[kind] || SKIES.day;
  return (ctx, cam, hy) => {
    const g = ctx.createLinearGradient(0, hy - 1400, 0, hy); g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(-100, -100, W + 200, H + 200);
    const pan = -cam.yaw() * 900;
    if (kind === 'night') for (const [sx, sy, r] of STARS) { ctx.fillStyle = `rgba(255,255,240,${.4 + .4 * Math.sin(t * 3 + sx)})`; ctx.fillRect(((sx + pan * .1) % W + W) % W, hy - 1300 + sy * 1250, r, r); }
    if (sun) {
      const sx = (((W * .72 + pan * .2) % (W + 600)) + W + 600) % (W + 600) - 100;
      const sy = sun === 'sun' || sun === 'square' ? hy - 700 : sun === 'moon' ? hy - 900 : hy - 230;
      const c = sun === 'sun' || sun === 'square' ? [1, .93, .5] : sun === 'moon' ? [.95, .95, 1] : [1, .75, .4];
      for (const [r, a] of [[330, .12], [220, .2], [150, .35]]) { const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r); gr.addColorStop(0, rgb(c, a)); gr.addColorStop(1, rgb(c, 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 2 * PI); ctx.fill(); }
      ctx.fillStyle = rgb(c); ctx.beginPath(); if (sun === 'square') ctx.rect(sx - 85, sy - 85, 170, 170); else ctx.arc(sx, sy, sun === 'moon' ? 70 : 95, 0, 2 * PI); ctx.fill();
    }
    if (cloud) {
      ctx.fillStyle = rgb(cloud, cloud[3]);
      for (const [cx, cy, w] of CLOUDS) {
        const xx = (((cx + t * 25 + pan * .3) % (W + 600)) + W + 600) % (W + 600) - 300, yy = hy - 1200 + cy;
        ctx.beginPath(); for (const [dx, hh] of [[0, 55], [w * .3, 90], [w * .62, 60]]) ctx.rect(xx + dx, yy - hh, w * .42, hh); ctx.fill();
      }
    }
    if (['day', 'storm', 'sunset', 'dusk', 'night'].includes(kind)) {
      ctx.fillStyle = ['day', 'sunset'].includes(kind) ? rgb([.36, .62, .33]) : rgb([.2, .3, .25]);
      for (let i = -2; i < 8; i++) { const cx = ((((i * 230 + pan * .5) % (W + 690)) + W + 690) % (W + 690)) - 300; ctx.save(); ctx.translate(cx, hy + 20); ctx.scale(1, .45); ctx.beginPath(); ctx.arc(0, 0, 230, PI, 2 * PI); ctx.restore(); ctx.fill(); }
      const hz = col(horizon), dark = ['storm', 'dusk', 'night'].includes(kind) ? .55 : 1;
      for (const [x, w, h, wi, ri] of SKYLINE) {
        const xx = (((x + pan * .7) % 2800) + 2800) % 2800 - 400; if (xx > W + 100 || xx + w < -100) continue;
        const wa = col(WALLS[wi]), ro = col(ROOFS[ri]);
        ctx.fillStyle = rgb([(wa[0] * .5 + hz[0] * .5) * dark, (wa[1] * .5 + hz[1] * .5) * dark, (wa[2] * .5 + hz[2] * .5) * dark]); ctx.fillRect(xx, hy - h, w, h + 8);
        ctx.fillStyle = rgb([(ro[0] * .5 + hz[0] * .5) * dark, (ro[1] * .5 + hz[1] * .5) * dark, (ro[2] * .5 + hz[2] * .5) * dark]);
        ctx.beginPath(); ctx.moveTo(xx - 6, hy - h); ctx.lineTo(xx + w / 2, hy - h - 32); ctx.lineTo(xx + w + 6, hy - h); ctx.closePath(); ctx.fill();
        if (kind === 'dusk' || kind === 'night') { ctx.fillStyle = 'rgb(255,217,115)'; ctx.fillRect(xx + w * .3, hy - h * .6, 12, 12); }
      }
    }
  };
}
