// Generic shot templates. Every beat of an episode names one; each builds scene + camera + light for local time t.
import { Scene, Camera, Light, lightMix, T, RZ, S, PI, W, H, rgb, rng } from './engine.js';
import { character, MILO, KAI, MAYOR, MOM, townsperson, extra } from './chars.js';
import { street, park, school, indoor, hill, island, blockland, mine, skyPainter, car, PROPS, tree } from './world.js';

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ss = (a, b, t) => { const x = b !== a ? clamp((t - a) / (b - a)) : +(t >= a); return x * x * (3 - 2 * x); };
export const lerp = (a, b, k) => a + (b - a) * k;
export const lv = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const blink = (t, seed = 0) => ((t + seed * 1.7) % 3.1) < .12 ? 1 : 0;
const shakeAt = (t, amt, seed = 0) => amt > 0 ? [amt * Math.sin(t * 61 + seed) * Math.sin(t * 13.3), amt * Math.cos(t * 57 + seed * 2) * Math.sin(t * 11.1)] : [0, 0];

export const SHOT_TYPES = ['hook', 'wide', 'talk', 'run_in', 'walk', 'crowd', 'reveal', 'react', 'zoom3', 'disaster', 'hero', 'sunset', 'indoor', 'prop', 'twist'];
export const PLACES = ['street', 'park', 'school', 'home', 'hill', 'flood', 'night_street', 'island', 'storm_edge', 'blockland', 'mine', 'block_night'];
export const MOODS = ['smile', 'grin', 'talk', 'shock', 'scared', 'angry', 'determined', 'worried', 'sad', 'smirk', 'laugh'];
export const EFFECTS = ['none', 'grow', 'shrink', 'glow', 'float', 'vanish', 'appear', 'spin', 'tint', 'freeze', 'pop'];

// ---------------------------------------------------------------- lights
const LIGHTS = {
  day: () => new Light(),
  sunset: () => new Light({ sun: [.6, .9, .5], ambient: .42, diffuse: .7, tint: '#ffc48a', fog: '#ffb98a', fogDensity: .014 }),
  storm: (f = 0) => new Light({ sun: [-.3, -.6, 1], ambient: .32, diffuse: .35, tint: '#9fb2d6', fog: '#3d4757', fogDensity: .03, flash: f }),
  night: () => new Light({ sun: [.3, -.6, .8], ambient: .3, diffuse: .35, tint: '#8fa0ff', fog: '#1a2040', fogDensity: .02 }),
  dusk: () => new Light({ sun: [.5, .8, .4], ambient: .36, diffuse: .5, tint: '#d9a0c0', fog: '#8a6a8a', fogDensity: .018 }),
  indoor: () => new Light({ sun: [-.6, -.8, .9], ambient: .5, diffuse: .55, tint: '#fff0d6', fog: '#e8d2a8', fogDensity: .02 }),
};
LIGHTS.black = LIGHTS.night;
LIGHTS.blocky = () => new Light({ sun: [.55, -.5, .85], ambient: .46, diffuse: .65, tint: '#ffffff', fog: '#cfeaff', fogDensity: .01 });
LIGHTS.cave = () => new Light({ sun: [.2, -.8, .6], ambient: .3, diffuse: .45, tint: '#ffcf9a', fog: '#1a120c', fogDensity: .05 });
LIGHTS.island = () => new Light({ sun: [.5, -.4, .9], ambient: .48, diffuse: .62, tint: '#fff6e6', fog: '#bfe8ff', fogDensity: .008 });
LIGHTS.storm_purple = () => new Light({ sun: [-.3, -.6, 1], ambient: .34, diffuse: .4, tint: '#c9a0ff', fog: '#5a2f8a', fogDensity: .026 });

// ---------------------------------------------------------------- overlays
function rainOv(amount, t, wind = -.25) {
  return (ctx) => {
    if (amount <= 0) return; ctx.lineWidth = 2.2; const r = rng(1); const n = (420 * amount) | 0;
    for (let i = 0; i < n; i++) {
      const x0 = -200 + r() * (W + 400), sp = 1800 + r() * 800, y0 = ((r() * H + t * sp) % (H + 200)) - 100, ln = 40 + r() * 50, a = (.18 + r() * .27) * amount;
      ctx.strokeStyle = `rgba(204,219,242,${a})`; ctx.beginPath(); ctx.moveTo(x0 + y0 * wind * .2, y0); ctx.lineTo(x0 + (y0 + ln) * wind * .2 + ln * wind, y0 + ln); ctx.stroke();
    }
  };
}
function snowOv(amount, t) {
  return (ctx) => { const r = rng(2); ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 260 * amount; i++) { const x = (r() * W + Math.sin(t * 1.5 + i) * 30), y = ((r() * H + t * (120 + r() * 120)) % (H + 40)) - 20, s = 3 + r() * 6; ctx.beginPath(); ctx.arc(x, y, s, 0, 2 * PI); ctx.fill(); } };
}
function lightningOv(k, seed = 3) {
  return (ctx) => {
    if (k <= 0) return; const r = rng(seed); let x = 200 + r() * (W - 400), y = -20; const pts = [[x, y]];
    while (y < 900) { x += -90 + r() * 180; y += 60 + r() * 70; pts.push([x, y]); }
    for (const [w, a] of [[22, .25], [9, .6], [3.5, 1]]) { ctx.lineWidth = w; ctx.strokeStyle = `rgba(217,230,255,${a * k})`; ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke(); }
  };
}
const vignette = (s = .45, c = '0,0,0') => (ctx) => { const g = ctx.createRadialGradient(W / 2, H * .45, H * .28, W / 2, H * .45, H * .75); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(1, `rgba(${c},${s})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
function sparkles(pts, k, t, c = [.6, 1, 1]) {
  return (ctx) => {
    if (k <= 0) return; const r = rng(4); ctx.fillStyle = rgb(c, .9 * Math.min(1, k));
    for (const [px, py] of pts) for (let i = 0; i < 14; i++) {
      const an = r() * 2 * PI, d = (30 + r() * 190) * (.4 + k), x = px + Math.cos(an + t * 2) * d, y = py + Math.sin(an + t * 2) * d, s = (5 + r() * 9) * Math.min(1.4, k);
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * .3, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * .3, y); ctx.closePath(); ctx.fill();
    }
  };
}
const flashFill = (k, c = '255,255,255') => (ctx) => { if (k > 0) { ctx.fillStyle = `rgba(${c},${Math.min(1, k)})`; ctx.fillRect(0, 0, W, H); } };
function glitchOv(k, t) {
  return (ctx) => {
    if (k <= 0) return; const r = rng(((t * 30) | 0) + 1);
    for (let i = 0; i < 9; i++) { const y = r() * H, h = 20 + r() * 90, dx = (r() - .5) * 120 * k; try { ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h); } catch (e) { } ctx.fillStyle = `rgba(${r() < .5 ? '255,0,90' : '0,255,255'},${.25 * k})`; ctx.fillRect(0, y, W, h * .3); }
  };
}
export function endCard(te, ending = 'continued') {
  return (ctx) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); const a = clamp(te / .15);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const lines = ending === 'end' ? [['THE', H * .43, 120, '255,255,255'], ['END', H * .52, 170, '255,210,63']] : [['TO BE', H * .43, 120, '255,255,255'], ['CONTINUED...', H * .52, 150, '64,247,255']];
    for (const [txt, y, size, c] of lines) {
      ctx.font = `${size}px Anton, Impact, sans-serif`; const gl = 10 * (1 - a) * Math.sin(te * 90);
      for (const [dx, cc] of [[gl, '255,0,102'], [-gl, '0,255,255'], [0, c]]) { ctx.fillStyle = `rgba(${cc},${a})`; ctx.fillText(txt, W / 2 + dx, y); }
    }
  };
}
const combine = (...fs) => (ctx, cam) => { for (const f of fs) if (f) f(ctx, cam); };

// ---------------------------------------------------------------- places
function buildPlace(sc, place, t, sky, o = {}) {
  const lights = sky === 'night' || sky === 'dusk';
  switch (place) {
    case 'park': park(sc, t); return 0;
    case 'school': school(sc, t); return 0;
    case 'home': indoor(sc, t); return 0;
    case 'hill': return hill(sc, t);
    case 'flood': street(sc, t, { lights }); sc.ground = '#2f6fb0'; sc.water = { level: .9, t, color: '#2f6fb0' }; return 0;
    case 'night_street': street(sc, t, { lights: true }); return 0;
    case 'island': island(sc, t); return 0;
    case 'blockland': blockland(sc, t); return 0;
    case 'block_night': blockland(sc, t, { night: true }); return 0;
    case 'mine': mine(sc, t); return 0;
    case 'storm_edge': island(sc, t, { storm: 40 + Math.min(t, 6) * 1.4, cx: 0, cy: 60 }); return 0;
    default: street(sc, t, { lights, nearTrees: o.nearTrees }); return 0;
  }
}

// ---------------------------------------------------------------- cast helpers
const BASE = { MILO, KAI, MAYOR, MOM };
export function specOf(id, ep) {
  if (BASE[id]) return BASE[id];
  const ex = (ep.extras || []).findIndex(e => e.id === id);
  if (ex >= 0) return extra(ep.extras[ex], ex);
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return townsperson(h);
}
function sizeAt(c, t, d) {
  const at = c.at ?? d * .45;
  let s = c.size ?? 1;
  if (c.effect === 'grow' || c.effect === 'shrink' || c.effect === 'pop' || (c.sizeTo != null && c.sizeTo !== s)) {
    const to = c.sizeTo ?? (c.effect === 'grow' ? s * 2.2 : c.effect === 'shrink' || c.effect === 'pop' ? s * .45 : s);
    const k = ss(at, at + (c.effect === 'pop' ? .15 : .9), t);
    const wob = 1 + .08 * Math.sin(clamp((t - at) / .5) * PI * 3) * (1 - ss(at + .4, at + 1.2, t)) * (t > at ? 1 : 0);
    s = lerp(s, to, k) * wob;
  }
  return Math.max(.15, s);
}
function liftOf(c, t, d) { if (c.effect !== 'float') return 0; const at = c.at ?? d * .45, k = ss(at, at + 1, t); return 1.6 * k + .15 * Math.sin(t * 3) * k; }
function poseFor(c, t, d, cx, seed) {
  const talkLvl = cx.mouth(c.id, cx.tg);
  const mood = c.mood || 'smile';
  const strong = ['shock', 'scared', 'angry', 'sad', 'laugh', 'worried'].includes(mood);
  const at = c.at ?? d * .45, on = t > at;
  const p = { expr: talkLvl > .05 && !strong ? 'talk' : mood, mouth: talkLvl, blink: blink(t, seed), headYaw: .1 * Math.sin(t * .9 + seed), gaze: [0, -.2] };
  if (c.effect === 'glow' && on) p.glow = c.color || '#3ef7ff';
  if (c.effect === 'tint' && on) p.tint = c.color || '#3ef7ff';
  if (c.effect === 'freeze' && on) { p.tint = '#bfe9ff'; p.headYaw = 0; }
  if (c.effect === 'vanish') p.alpha = 1 - .8 * ss(at, at + .8, t);
  if (c.effect === 'appear') p.alpha = .2 + .8 * ss(at, at + .8, t);
  if (c.effect === 'float') { p.jump = liftOf(c, t, d); p.armL = -2.4; p.armR = -2.4; }
  if (mood === 'laugh') { p.headPitch = -.15 + .08 * Math.sin(t * 25); p.armL = -1.1; p.armR = -1.1; }
  if (mood === 'scared') { p.armL = -2.6; p.armR = -2.6; }
  if (mood === 'angry') { p.armL = -.4; p.armR = -.4; p.armLside = .5; p.armRside = .5; }
  return p;
}
function effectGlows(sc, c, x, y, s, t, d) {
  const at = c.at ?? d * .45;
  if (c.effect === 'pop' || c.effect === 'grow' || c.effect === 'shrink' || c.effect === 'appear' || c.effect === 'spin') {
    const k = 1 - ss(at, at + .9, t); if (t > at && k > 0) sc.glow([x, y, 1.2 * s], 2.2 * s, c.effect === 'grow' ? '#b6ff3b' : '#ffd23f', .6 * k);
  }
}
// lay out cast along the sidewalk, focus first
function layout(cast, baseX, y, t, d) {
  const out = []; let right = baseX, left = baseX;
  cast.forEach((c, i) => {
    const s = sizeAt(c, t, d); const w = .9 * s + .7;
    let x; if (i === 0) { x = baseX; right = baseX + w / 2; left = baseX - w / 2; }
    else if (i % 2 === 1) { x = right + w / 2; right += w; } else { x = left - w / 2; left -= w; }
    out.push({ c, x, y: y + (i ? .25 : 0), s, lift: liftOf(c, t, d) });
  });
  return out;
}
function drawCast(sc, lay, t, d, cx, yawFn) {
  const anchors = {};
  lay.forEach((L, i) => {
    let yaw = yawFn ? yawFn(L, i) : 0; const at = L.c.at ?? d * .45;
    if (L.c.effect === 'spin') yaw += 2 * PI * 2 * ss(at, at + 1, t);
    anchors[L.c.id] = character(sc, specOf(L.c.id, cx.ep), L.x, L.y, L.z || 0, yaw, L.s, { ...poseFor(L.c, t, d, cx, i * 3 + 1), ...(L.pose || {}) });
    effectGlows(sc, L.c, L.x, L.y, L.s, t, d);
  });
  return anchors;
}
function crowd(sc, t, n = 6, y = -3.9, scale = .33, seed = 0, xr = [-14, 14], o = {}) {
  const r = rng(seed + 1);
  for (let i = 0; i < n; i++) {
    const x0 = xr[0] + r() * (xr[1] - xr[0]), sp = (r() < .5 ? -1 : 1) * (.6 + r() * .5) * (o.run ? 3 : 1);
    const x = ((x0 + sp * t - xr[0]) % (xr[1] - xr[0]) + (xr[1] - xr[0])) % (xr[1] - xr[0]) + xr[0];
    character(sc, townsperson(i + seed), x, y + (r() - .5) * .8, 0, sp > 0 ? PI / 2 : -PI / 2, scale, { walk: 1, run: !!o.run, phase: t * (o.run ? 16 : 9) + i, blink: blink(t, i), expr: o.expr || 'smile', armL: o.run ? -2.8 : null, armR: o.run ? -2.8 : null });
  }
}
function propIn(sc, b, x, y, t) { if (!b.prop || !PROPS[b.prop.name]) return; PROPS[b.prop.name](sc, x, y, b.prop.size || 1, t); }
const headZ = (s) => 1.95 * s;

// which cast member is speaking now (for cutting the camera between speakers)
function speakerAt(b, t) {
  let who = null; for (const l of b.lines || []) { if (t >= l.st - .1) who = l.who; }
  return who;
}

// ---------------------------------------------------------------- templates
function camLift(l, pos, target, fov, roll) { l = (l || 0) * .6; return new Camera([pos[0], pos[1], pos[2] + l], [target[0], target[1], target[2] + l], fov, roll); }
const up = (v, l) => l ? [v[0], v[1], v[2] + l] : v;
const SHOTS = {
  hook(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const f = b.cast[0]; const s = sizeAt(f, t, d); const big = s >= 1.8;
    const walkY = lerp(1, -2.2, ss(0, d * .55, t)), walking = 1 - ss(d * .45, d * .6, t);
    const lay = layout(b.cast, 0, walkY, t, d); lay.forEach((L, i) => { if (i) { L.y = walkY + .4; } L.pose = { walk: walking, phase: t * (big ? 4.2 : 7), headPitch: big ? lerp(.1, .35, ss(d * .4, d * .7, t)) : 0, gaze: [0, -.6] }; });
    const anchors = drawCast(sc, lay, t, d, cx);
    if (big) for (let i = 0; i < 5; i++) { const dirx = i % 2 ? 1 : -1, x = (i - 2) * .8 + dirx * t * 2.6; character(sc, townsperson(i), x, -5.2 - i * .25, 0, dirx * PI / 2, .33, { walk: 1, run: true, phase: t * 16 + i, expr: 'scared', armL: -2.8, armR: -2.8 }); }
    propIn(sc, b, 1.8 * s, walkY - 1, t);
    const tilt = ss(d * .3, d * .8, t), hz = headZ(s);
    const cam = new Camera(lv([.4, -3 - 2 * s, .35], [.6, -3.5 - 2.7 * s, Math.min(1.2, hz * .3)], tilt), lv([0, walkY, .9], [0, walkY, hz * .9], tilt), lerp(62, 52, tilt));
    let sh = 0; if (big) for (let k = 1; k < 6; k++) { const st = k * PI / 4.2; if (t - st >= 0 && t - st < .25 && st < d * .55) sh = 18 * (1 - (t - st) / .25); }
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t), ov: vignette(.35), shake: shakeAt(t, sh) };
  },
  wide(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 1.6, -3.4, t, d); lay.forEach(L => L.pose = { headPitch: .1, armR: null });
    drawCast(sc, lay, t, d, cx, () => -.15);
    if (b.place !== 'home' && b.place !== 'hill' && b.place !== 'flood') { crowd(sc, t, 7, -3.9, .33, 2); if (!['island', 'storm_edge', 'blockland', 'block_night', 'mine'].includes(b.place)) { car(sc, -12 + t * 5, -1.5, '#d63031'); car(sc, 14 - t * 4, 1.5, '#0984e3', PI); } }
    const f = lay[0]; if ((b.fx || []).includes('circle')) { const an = t * 2.4; character(sc, townsperson(6), f.x + Math.cos(an) * (1 + f.s * .6), f.y + Math.sin(an) * (.7 + f.s * .3), 0, an + PI, .55 * Math.max(.6, Math.min(1.4, f.s * .5)), { walk: 1, phase: t * 10, expr: 'smile', headPitch: -.5, blink: blink(t, 30) }); }
    propIn(sc, b, f.x + 1.5 * f.s + 1, f.y - 1, t);
    const k = ss(0, d, t), s = Math.max(1, f.s), hz = headZ(f.s);
    const cam = camLift(f.lift, lv([f.x + 4 * s, -9 - 5.5 * s, 1.6], [f.x - 2.5 * s, -8 - 4.5 * s, 1.2 + 1.7 * s], k), lv([f.x, f.y, hz * .8], [f.x, f.y, hz], k), 46);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 3), ov: combine(weatherOv(b, t), vignette(.3)), shake: [0, 0] };
  },
  talk(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, .8, -3.6, t, d);
    const who = speakerAt(b, t) || b.cast[0].id; const sp = lay.find(L => L.c.id === who) || lay[0];
    const other = lay.find(L => L !== sp) || null;
    drawCast(sc, lay, t, d, cx, (L) => { const o = L === sp ? other : sp; return o ? Math.max(-.6, Math.min(.6, (o.x - L.x) * .35)) : 0; });
    propIn(sc, b, (b.cast.length > 1 ? lay[lay.length - 1].x + 1.6 : 2.4), -4.6, t);
    const hz = headZ(sp.s), s = sp.s; const side = other ? Math.sign(sp.x - other.x) || 1 : 1;
    const push = ss(0, d, t) * .3;
    const cam = camLift(sp.lift, [sp.x - side * .8 * s, sp.y - (3.1 - push) * Math.max(.7, s), hz * .92], [sp.x + side * .15 * s, sp.y, hz * .88], 44);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 7), ov: combine(weatherOv(b, t), vignette(.38)), shake: [0, 0] };
  },
  run_in(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky, { nearTrees: false });
    const f = b.cast[0], fs = sizeAt(f, t, d); const fx = 1.6;
    const runner = b.cast[1] || { id: 'KAI', mood: 'determined' };
    const stopT = Math.min(1.65, d * .5); const run = 1 - ss(stopT - .2, stopT + .05, t);
    const kx = lerp(-12, fx - (fs * .6 + 1.2), ss(0, stopT, t)); const turn = ss(stopT - .2, stopT + .1, t);
    const jump = Math.max(0, Math.sin(clamp((t - stopT - .05) / .5) * PI)) * .9;
    const L = [{ c: f, x: fx, y: -3.4 + .3, s: fs, pose: { headPitch: fs > 1.5 ? .45 : 0, headYaw: -.5, gaze: [-.6, -.4] } }, { c: runner, x: kx, y: -3.9, s: sizeAt(runner, t, d), pose: { walk: run, run: true, phase: t * 15, jump, lean: .25 * run, armL: t > stopT ? -2.9 : null, armLside: .3 + .3 * Math.sin(t * 10), headPitch: fs > 1.5 ? -.35 * turn : 0 } }];
    const an = drawCast(sc, L, t, d, cx, (l, i) => i === 1 ? lerp(PI / 2, -.35, turn) : -.5);
    for (const pt of [.1, .42, .74]) { const age = t - pt; if (age >= 0 && age < .5 && an[runner.id]) { const h = an[runner.id].head; sc.glow([h[0] + .45 + age * .6, h[1] - .3, h[2] - .05 + age * .3], .25 + age * .5, '#ffffff', .55 * (1 - age / .5)); } }
    crowd(sc, t, 4, -3.9, .33, 5);
    const cxp = lerp(kx, fx - 1, turn * .6);
    const cam = new Camera([cxp + .4, -10, 1.4], [cxp + .6, -3.5, lerp(1.2, Math.min(2.2, 1.2 + fs * .4), turn)], lerp(44, 50, turn));
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 5), ov: vignette(.3), shake: shakeAt(t, t > stopT + .5 && t < stopT + .65 ? 8 : 0) };
  },
  walk(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place === 'home' ? 'street' : b.place, t, sky, { nearTrees: false });
    const x0 = -6 + t * 1.6; const lay = layout(b.cast, x0, -3.7, t, d);
    lay.forEach((L, i) => { L.x = x0 - i * (1.1 + L.s * .5); L.y = -3.7 - (i % 2) * .5; L.pose = { walk: 1, phase: t * 7 + i, headYaw: i === 0 ? -.5 : .5 }; });
    drawCast(sc, lay, t, d, cx, () => PI / 2 - .25);
    crowd(sc, t, 4, -4.2, .33, 7, [-20, 20]);
    const f = lay[0], hz = headZ(Math.max(...lay.map(l => l.s)));
    const cam = new Camera([x0 + 3.2 + f.s, -7.4 - f.s, hz * .85], [x0 - .8, -3.7, hz * .75], 48);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 9), ov: combine(weatherOv(b, t), vignette(.3)), shake: [0, 0] };
  },
  crowd(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const mood = (b.cast[0] && b.cast[0].mood) || 'shock';
    const r = rng(9);
    for (let i = 0; i < 9; i++) {
      const x = -2.4 + (i % 5) * 1.2 + (r() - .5) * .3, y = -4 + Math.floor(i / 5) * 1.2;
      const talk = cx.mouth('TOWN', cx.tg) * (i % 3 === 0 ? 1 : .4);
      const cheer = mood === 'grin' || mood === 'laugh';
      character(sc, townsperson(i + 2), x, y, 0, (r() - .5) * .4, .95, { expr: talk > .05 && !['shock', 'scared'].includes(mood) ? 'talk' : mood, mouth: talk, blink: blink(t, i), jump: cheer ? Math.abs(Math.sin(t * 7 + i)) * .3 : 0, armL: cheer ? -2.8 : mood === 'scared' ? -2.6 : null, armR: cheer ? -2.8 : mood === 'scared' ? -2.6 : null, headYaw: .15 * Math.sin(t + i) });
    }
    const others = b.cast.slice(1); if (others.length) drawCast(sc, layout(others, 4.6, -3.9, t, d), t, d, cx, () => -.5);
    const k = ss(0, d, t);
    const cam = new Camera(lv([.4, -10.5, 2], [.3, -8.4, 1.9], k), [.2, -4, 1.4], 50);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 11), ov: combine(weatherOv(b, t), vignette(.35)), shake: [0, 0] };
  },
  reveal(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 0, -3.6, t, d); lay.forEach(L => L.pose = { headPitch: -.1, gaze: [0, -.5] });
    drawCast(sc, lay, t, d, cx, () => 0); const f = lay[0];
    propIn(sc, b, f.x + 1.4 + f.s, f.y - .6, t);
    const k = ss(0, d, t), hz = headZ(f.s), s = Math.max(.6, f.s);
    const cam = camLift(f.lift, lv([f.x + 1.2 * s, f.y - 5.2 * s, .4], [f.x + .4 * s, f.y - 3 * s, hz * .45], k), [f.x, f.y, hz * lerp(.7, .9, k)], lerp(50, 40, k));
    const at = f.c.at ?? d * .45; const pts = [cam.proj([f.x, f.y, hz * .6])];
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 13), ov: combine(weatherOv(b, t), sparkles(pts, f.c.effect && f.c.effect !== 'none' ? 1.2 * (ss(at, at + .3, t) - ss(at + 1.2, at + 2, t)) : 0, t), vignette(.45)), shake: [0, 0] };
  },
  react(t, d, cx, b) { // vine-boom snap zoom on a face
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 0, -3.6, t, d); drawCast(sc, lay, t, d, cx, () => -.1); const f = lay[0];
    const at = b.boomAt ?? Math.min(d * .5, 1.2); const snap = ss(at, at + .08, t);
    const hz = headZ(f.s), s = Math.max(.6, f.s);
    const cam = camLift(f.lift, lv([f.x + .5 * s, f.y - 4.2 * s, hz * .8], [f.x + .1 * s, f.y - 2.1 * s, hz * .93], snap), [f.x, f.y, hz * lerp(.75, .86, snap)], lerp(50, 36, snap), .05 * snap);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 15), ov: combine(weatherOv(b, t), vignette(.3 + .35 * snap)), shake: shakeAt(t, t > at && t < at + .3 ? 14 * (1 - (t - at) / .3) : 0) };
  },
  zoom3(t, d, cx, b) { // dramatic triple zoom
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 0, -3.6, t, d); drawCast(sc, lay, t, d, cx, () => 0); const f = lay[0];
    const t0 = b.zoomAt ?? Math.max(.3, d - 1.6); const st = [t0, t0 + .35, t0 + .7];
    const fov = t < st[0] ? 46 : t < st[1] ? 34 : t < st[2] ? 25 : 17; const hz = headZ(f.s), s = Math.max(.6, f.s);
    const cam = camLift(f.lift, [f.x + .6 * s, f.y - 5 * s, hz * .9], [f.x, f.y, hz * .9], fov);
    let sh = 0; for (const z of st) if (t > z && t < z + .12) sh = 10;
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 17), ov: combine(weatherOv(b, t), vignette(t > st[0] ? .55 : .3)), shake: shakeAt(t, sh) };
  },
  disaster(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky === 'day' ? 'storm' : b.sky; buildPlace(sc, b.place, t, sky);
    crowd(sc, t, 8, -3.9, .38, 3, [-14, 14], { run: true, expr: 'scared' });
    const lay = layout(b.cast, 2, -3.4, t, d); lay.forEach(L => L.pose = { headPitch: -.2 }); drawCast(sc, lay, t, d, cx, () => -.3);
    const strikes = [.35, d * .7]; let flash = 0; for (const s of strikes) if (t > s && t < s + .25) flash = 1 - (t - s) / .25;
    const k = ss(0, d, t);
    const cam = new Camera(lv([-3, -15, 4], [2, -13, 2.4], k), [1, 2, 3], 55, -.04 + .03 * Math.sin(t * 2));
    const L = sky === 'storm' ? LIGHTS.storm(flash * .9) : LIGHTS[sky]();
    return { sc, cam, light: L, sky: skyPainter(sky, t), ov: combine(weatherOv({ ...b, weather: b.weather === 'none' ? 'storm' : b.weather }, t), lightningOv(flash, 3 + (t > strikes[1] ? 7 : 0)), vignette(.5)), shake: shakeAt(t, 6 + 10 * flash) };
  },
  hero(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 0, -3.4, t, d); const f = lay[0];
    const at = .3, j = Math.max(0, Math.sin(clamp((t - at) / 1.6) * PI));
    lay.forEach((L, i) => L.pose = i === 0 ? { jump: j * 2.2 * Math.max(.5, f.s * .5), armL: -2.9 * ss(at, at + .3, t), armR: -2.9 * ss(at, at + .3, t), lean: -.1 } : { armL: -2.8 * ((t * 3 | 0) % 2), headPitch: -.3 });
    drawCast(sc, lay, t, d, cx, () => -.2);
    crowd(sc, t, 5, -5.5, .33, 8, [-10, 10], { expr: 'grin' });
    const hz = headZ(f.s), s = Math.max(.6, f.s), k = ss(0, d, t);
    const cam = camLift(f.lift, lv([f.x - 1.6 * s, f.y - 4.4 * s, .3], [f.x - .4 * s, f.y - 3.9 * s, .6], k), [f.x, f.y, hz * .6 + j * 1.6 * Math.max(.5, s * .5)], 52);
    const pts = [cam.proj([f.x, f.y, hz * .5 + j * 2])];
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 19), ov: combine(weatherOv(b, t), sparkles(pts, j * 1.1, t, [1, .9, .4]), vignette(.3)), shake: [0, 0] };
  },
  sunset(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky === 'day' ? 'sunset' : b.sky; const top = b.place === 'hill' || !b.place || b.place === 'street' ? hill(sc, t) : buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 0, 0, t, d); lay.forEach((L, i) => { L.x = (i - (lay.length - 1) / 2) * (1.1 + L.s * .5); L.y = 0; L.z = top; L.pose = { headYaw: .25 * Math.sin(t * .7 + i), gaze: [i ? -.5 : .5, 0] }; });
    drawCast(sc, lay, t, d, cx, (L, i) => (i % 2 ? -.25 : .25));
    const k = ss(0, d, t), hz = top + headZ(Math.max(...lay.map(l => l.s)));
    const cam = new Camera(lv([-4.5, -8.5, hz * .9], [-2.5, -6.2, hz * .95], k), [0, 0, hz * .8], 44);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 21), ov: vignette(.35), shake: [0, 0] };
  },
  indoor(t, d, cx, b) {
    const sc = new Scene(); indoor(sc, t);
    const tiny = sizeAt(b.cast[0], t, d) < .7;
    const lay = tiny ? layout(b.cast, -1.9, 1.3, t, d) : layout(b.cast, 0, .2, t, d);
    if (tiny) lay.forEach((L, i) => { if (L.s < .7) L.z = .5; else { L.x = .8 + i; L.y = .2; } });
    drawCast(sc, lay, t, d, cx, (L) => -L.x * .2);
    if (tiny) { sc.prism(T(-1.1, 1.3, .5), .32, .55, 12, '#ffffff'); sc.prism(T(-1.1, 1.3, 1.02), .27, .04, 12, '#5b3417'); sc.box(T(-.75, 1.3, .8), [.1, .07, .3], '#ffffff'); for (let k = 0; k < 3; k++) sc.glow([-1.1 + .06 * Math.sin(t * 3 + k), 1.3, 1.15 + ((t * .6 + k * .33) % 1) * .6], .14, '#ffffff', .25); }
    else propIn(sc, b, -1.6, 1.4, t);
    const who = speakerAt(b, t) || b.cast[0].id; const sp = lay.find(L => L.c.id === who) || lay[0];
    const hz = headZ(sp.s) + (sp.z || 0), m = tiny ? 1 : Math.max(.45, sp.s), k = ss(0, d, t);
    const cam = camLift(sp.lift, lv([sp.x - 1.4 * m, sp.y - 3.6 * m - .2, hz * .95], [sp.x - .6 * m, sp.y - 2.8 * m - .2, hz], k), [sp.x, sp.y, tiny ? hz * .8 : hz * .9], 46);
    return { sc, cam, light: LIGHTS.indoor(), sky: skyPainter('indoor'), ov: vignette(.4), shake: [0, 0] };
  },
  prop(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const ps = (b.prop && b.prop.size) || 1; const px = 0, py = -2.9;
    if (b.prop && PROPS[b.prop.name]) PROPS[b.prop.name](sc, px, py, ps, t);
    const lay = layout(b.cast, -1 - ps * .35, -4.5, t, d); lay.forEach((L, i) => { if (i % 2 === 1) L.x = 1 + ps * .35 + (i - 1) * .7; L.pose = { gaze: [L.x < 0 ? .6 : -.6, -.4] }; });
    drawCast(sc, lay, t, d, cx, (L) => L.x < 0 ? -.7 : .7);
    const k = ss(0, d, t), z = b.prop && b.prop.name === 'ufo' ? 4 : .8 * ps;
    const cam = new Camera(lv([.8, -9.5 - ps, 1.2 + ps * .4], [.3, -7.4 - ps * .8, .9 + ps * .4], k), [0, py, z], 50);
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 23), ov: combine(weatherOv(b, t), vignette(.35)), shake: [0, 0] };
  },
  twist(t, d, cx, b) {
    const sc = new Scene(); const sky = b.sky; buildPlace(sc, b.place, t, sky);
    const lay = layout(b.cast, 0, -3.6, t, d); drawCast(sc, lay, t, d, cx, (L, i) => i ? -.4 : .1); const f = lay[0];
    const endT = d - .75, z0 = Math.max(.6, endT - 1.6); const st = [z0, z0 + .3, z0 + .6];
    const hz = headZ(f.s), s = Math.max(.6, f.s), k = ss(0, z0, t);
    const fov = t < st[0] ? lerp(50, 44, k) : t < st[1] ? 34 : t < st[2] ? 25 : 18;
    const cam = camLift(f.lift, lv([f.x + 2.4 * s, f.y - 6.5 * s, hz * .7], [f.x + 1 * s, f.y - 5 * s, hz * .85], k), [f.x, f.y, hz * .85], fov);
    const end = ss(endT, endT + .05, t); const gl = t > endT - .25 && t < endT ? 1 : 0;
    let sh = 0; for (const z of st) if (t > z && t < z + .12) sh = 12;
    const pts = [cam.proj([f.x, f.y, hz * .6])]; const at = f.c.at ?? d * .3;
    return { sc, cam, light: LIGHTS[sky](), sky: skyPainter(sky, t + 25), ov: combine(weatherOv(b, t), sparkles(pts, f.c.effect && f.c.effect !== 'none' ? ss(at, at + .3, t) - ss(at + 1.2, at + 1.8, t) : 0, t, [.7, 1, .4]), vignette(t > st[0] ? .6 : .35), glitchOv(gl, t), end >= 1 ? endCard(t - endT, cx && cx.ep && cx.ep.ending) : null), shake: shakeAt(t, sh) };
  },
};

function weatherOv(b, t) {
  if (b.weather === 'rain' || b.weather === 'storm') return rainOv(b.weather === 'storm' ? 1 : .6, t);
  if (b.weather === 'snow') return snowOv(1, t);
  return null;
}

// Genre looks: a colour grade and vignette drawn under the captions, and how hard the camera shakes.
export const GENRE_LOOK = {
  competition: { tint: 'rgba(255,60,200,.10)', mode: 'soft-light', vig: .35, shake: 1.3 },
  mystery: { tint: 'rgba(40,120,170,.22)', mode: 'multiply', vig: .55, shake: .8 },
  comedy: { tint: 'rgba(255,220,120,.12)', mode: 'soft-light', vig: .15, shake: 1 },
  horror: { tint: 'rgba(60,70,140,.30)', mode: 'multiply', vig: .7, shake: 1.2 },
  survival: { tint: 'rgba(255,150,60,.12)', mode: 'soft-light', vig: .45, shake: 1.2 },
  adventure: { tint: 'rgba(255,200,90,.14)', mode: 'soft-light', vig: .3, shake: 1.1 },
  social: { tint: 'rgba(120,255,200,.08)', mode: 'soft-light', vig: .25, shake: 1 },
};
const vigCache = {};
function gradeOv(look) {
  return (ctx) => {
    ctx.save(); ctx.globalCompositeOperation = look.mode; ctx.fillStyle = look.tint; ctx.fillRect(0, 0, W, H); ctx.restore();
    let g = vigCache[look.vig]; if (!g) { g = vigCache[look.vig] = ctx.createRadialGradient(W / 2, H * .45, H * .25, W / 2, H * .45, H * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${look.vig})`); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };
}
export function renderBeat(ctx, b, t, cx, renderFn) {
  const f = SHOTS[b.shot] || SHOTS.talk;
  const r = f(t, b.dur, cx, b);
  let ov = r.ov;
  const look = cx.ep && GENRE_LOOK[cx.ep.genre];
  if (look) { ov = combine(gradeOv(look), ov); if (r.shake) r.shake = r.shake.map(v => v * look.shake); }
  const fade = b.flashAt != null ? 1 - ss(b.flashAt, b.flashAt + .3, t) : 0;
  if (fade > 0 && t >= b.flashAt) ov = combine(ov, flashFill(fade));
  renderFn(ctx, r.sc, r.cam, r.light, r.sky, ov, r.shake);
}
