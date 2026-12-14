// Rigged blocky characters: Milo, Kai, townsfolk, mayor, mom, extras.
import { T, S, RZ, RX, RY, PI } from './engine.js';
const INK = '#141414';

// Milo is the channel mascot: a crowned shiba-style dog in pixel shades and a glowing black hoodie.
export const MILO = { name: 'Milo', skin: '#f4e2c4', fur: '#e39a45', cream: '#f6e6c8', hair: '#e39a45', hairStyle: 'crown', torso: '#17171f', sleeve: '#17171f', trim: '#7fd8ff', gold: '#f5c242', collar: '#24242e', pants: '#1f1f28', shoe: '#f4f4f4', sole: '#f5c242', wrist: '#7fd8ff', style: 'doge' };
export const MILO_HUMAN = { name: 'Milo', skin: '#f1c9a0', hair: '#ff6a2b', hairStyle: 'quiff', torso: '#1d5bd8', sleeve: '#1d5bd8', trim: '#3ef7ff', collar: '#123c94', pants: '#2d3142', shoe: '#f4f4f4', sole: '#3ef7ff', wrist: '#3ef7ff', style: 'milo' };
export const KAI = { name: 'Kai', skin: '#9c6b43', hair: '#1b1b1b', hairStyle: 'flattop', torso: '#7b3fe4', sleeve: '#7b3fe4', trim: '#c9a7ff', collar: '#5a2bb0', pants: '#5b7db1', shoe: '#b6ff3b', sole: '#ffffff', glasses: true, hood: '#6a32cf', headphones: '#b6ff3b', style: 'kai' };
const SHIRTS = ['#e67e22', '#ff6fa8', '#27ae60', '#f1c40f', '#e74c3c', '#16a085', '#d35400', '#8e44ad'];
const SKINS = ['#f1c27d', '#8d5524', '#e0ac69', '#c68642', '#ffdbac'];
const HAIRS = ['#3b2414', '#111111', '#a0522d', '#d4a76a', '#5a3a1a'];
export function townsperson(i) {
  i = Math.abs(i | 0);
  return { name: 't', skin: SKINS[i % 5], hair: HAIRS[(i * 3) % 5], hairStyle: ['cap', 'flattop', 'bun'][i % 3], torso: SHIRTS[i % 8], sleeve: SHIRTS[i % 8], pants: ['#2b3a67', '#4a4a4a', '#6b4f3a'][i % 3], shoe: '#333333', sole: '#222222' };
}
export const MAYOR = { ...townsperson(0), torso: '#222222', sleeve: '#222222', pants: '#222222', hair: '#bbbbbb', hairStyle: 'tophat', collar: '#ffffff', trim: '#c0392b', mustache: true, style: 'mayor' };
export const MOM = { ...townsperson(4), torso: '#ff6fa8', sleeve: '#ff6fa8', hair: '#6b3a1a', hairStyle: 'bun', trim: '#ffffff', style: 'apron' };

// a named side character Claude can invent: {look: cap|flattop|bun|tophat|long, shirt: '#hex', skin: 0..4}
export function extra(def, i = 0) {
  const base = townsperson(i + 3);
  const hs = ['cap', 'flattop', 'bun', 'tophat', 'long', 'bald'].includes(def.look) ? def.look : base.hairStyle;
  const shirt = /^#[0-9a-f]{6}$/i.test(def.shirt || '') ? def.shirt : base.torso;
  return { ...base, name: def.name || 'x', hairStyle: hs, torso: shirt, sleeve: shirt, skin: SKINS[(def.skin ?? i) % 5 | 0] || base.skin, mustache: !!def.mustache, glasses: !!def.glasses };
}

export function poseDefault() {
  return { walk: 0, phase: 0, armL: null, armR: null, armLside: 0, armRside: 0, headYaw: 0, headPitch: 0, lean: 0, jump: 0, expr: 'smile', mouth: 0, gaze: [0, 0], blink: 0, brow: 0, run: false, tint: null, alpha: 1, glow: null };
}

export function character(sc, spec, x, y, z = 0, yaw = 0, scale = 1, pose = {}, shadow = true) {
  const p = { ...poseDefault(), ...pose };
  const amp = p.walk * (p.run ? .9 : .55), ph = p.phase;
  const bob = Math.abs(Math.sin(ph)) * .06 * p.walk * (p.run ? 2 : 1);
  const root = T(x, y, z + p.jump + bob * scale).mul(RZ(yaw)).mul(S(scale));
  if (shadow) sc.shadow(x, y, .55 * scale, .4 * scale, Math.max(.15, .4 - p.jump * .08 / Math.max(scale, .2)), z + .01);
  const body = root.mul(RX(-p.lean));
  const tint = p.tint; const a = p.alpha;
  const C = (c) => tint ? mixHex(c, tint, .55) : c;
  const box = (xf, s, c, o = {}) => sc.box(xf, s, C(c), a < 1 ? { ...o, alpha: a } : o);
  for (const sgn of [-1, 1]) {
    const sw = Math.sin(ph + (sgn < 0 ? 0 : PI)) * amp;
    const leg = body.mul(T(.17 * sgn, 0, .8)).mul(RX(sw));
    box(leg.mul(T(0, 0, -.36)), [.32, .34, .72], spec.pants);
    box(leg.mul(T(0, -.05, -.74)), [.34, .46, .12], spec.shoe);
    box(leg.mul(T(0, -.05, -.79)), [.35, .47, .04], spec.sole, { emissive: spec.style === 'milo' || spec.style === 'doge' });
  }
  box(body.mul(T(0, 0, 1.14)), [.74, .42, .68], spec.torso);
  if (spec.style === 'milo') {
    box(body.mul(T(0, -.215, 1.14)), [.05, .01, .62], spec.trim, { emissive: true, bias: .02 });
    box(body.mul(T(-.2, -.215, 1.3)), [.14, .01, .04], spec.trim, { emissive: true, bias: .02 });
    box(body.mul(T(.2, -.215, 1.3)), [.14, .01, .04], spec.trim, { emissive: true, bias: .02 });
    box(body.mul(T(0, 0, 1.48)), [.6, .46, .06], spec.collar);
  } else if (spec.style === 'doge') {
    box(body.mul(T(0, 0, 1.5)), [.62, .46, .07], spec.collar);
    for (const sg of [-1, 1]) {
      box(body.mul(T(.33 * sg, -.215, 1.14)), [.04, .01, .6], spec.trim, { emissive: true, bias: .02 });
      for (let k = 0; k < 4; k++) box(body.mul(T(sg * (.2 - k * .05), -.22, 1.44 - k * .07)), [.06, .02, .05], spec.gold, { bias: .03 });
    }
    box(body.mul(T(0, -.225, 1.18)), [.14, .02, .14], spec.gold, { bias: .04 });
    box(body.mul(T(0, -.235, 1.18)), [.06, .02, .06], '#ffe9a0', { emissive: true, bias: .05 });
    box(body.mul(T(0, -.215, .92)), [.4, .01, .12], spec.collar, { bias: .02 });
  } else if (spec.style === 'kai') {
    box(body.mul(T(0, -.215, 1)), [.46, .01, .18], spec.collar, { bias: .02 });
    box(body.mul(T(-.1, -.215, 1.32)), [.03, .01, .2], '#ffffff', { bias: .02 }); box(body.mul(T(.1, -.215, 1.32)), [.03, .01, .2], '#ffffff', { bias: .02 });
  } else if (spec.style === 'mayor') {
    box(body.mul(T(0, -.215, 1.3)), [.2, .01, .3], '#ffffff', { bias: .02 }); box(body.mul(T(0, -.22, 1.35)), [.08, .01, .1], '#c0392b', { bias: .03 });
  } else if (spec.style === 'apron') box(body.mul(T(0, -.215, 1.05)), [.5, .01, .4], spec.trim, { bias: .02 });
  const anchors = {};
  for (const [side, sgn] of [['L', -1], ['R', 1]]) {
    const over = sgn < 0 ? p.armL : p.armR, sideAng = sgn < 0 ? p.armLside : p.armRside;
    const sw = -Math.sin(ph + (sgn < 0 ? 0 : PI)) * amp * .9;
    const arm = body.mul(T(.5 * sgn, 0, 1.42)).mul(RY(sideAng * -sgn)).mul(RX(over ?? sw));
    box(arm.mul(T(0, 0, -.27)), [.24, .28, .56], spec.sleeve);
    box(arm.mul(T(0, 0, -.62)), [.22, .22, .2], spec.style === 'doge' ? spec.cream : spec.skin);
    anchors['hand' + side] = arm.ap([0, 0, -.75]);
    anchors['shoulder' + side] = body.ap([.44 * sgn, 0, 1.49]);
    if (spec.wrist && sgn < 0) { box(arm.mul(T(0, 0, -.5)), [.27, .31, .07], spec.wrist, { emissive: true }); sc.glow(arm.ap([0, 0, -.5]), .35 * scale, spec.wrist, .55); }
    if ((spec.style === 'milo' || spec.style === 'doge') && sgn > 0) box(arm.mul(T(0, 0, -.5)), [.26, .3, .05], spec.trim, { emissive: true });
  }
  const head = body.mul(T(0, 0, 1.5)).mul(RZ(p.headYaw)).mul(RX(p.headPitch));
  if (spec.style === 'doge') dogeHead(box, head, spec);
  else {
  box(head.mul(T(0, 0, .04)), [.26, .24, .08], spec.skin);
  box(head.mul(T(0, 0, .32)), [.6, .52, .5], spec.skin);
  }
  if (spec.headphones) box(head.mul(T(0, .02, .02)), [.7, .5, .08], spec.headphones);
  if (spec.hood) box(head.mul(T(0, .26, .12)), [.62, .16, .3], spec.hood);
  hair(box, head, spec);
  if (a > .3) (spec.style === 'doge' ? dogeFace : face)(sc, head, p, spec);
  anchors.head = head.ap([0, 0, .35]); anchors.root = root;
  if (p.glow) sc.glow(body.ap([0, 0, 1.1]), 1.6 * scale, p.glow, .45);
  return anchors;
}

function hair(box, head, spec) {
  const c = spec.hair;
  switch (spec.hairStyle) {
    case 'quiff':
      box(head.mul(T(0, .02, .6)), [.64, .56, .12], c); box(head.mul(T(0, .25, .4)), [.64, .08, .4], c);
      box(head.mul(T(-.31, .05, .5)), [.06, .46, .24], c); box(head.mul(T(.31, .05, .5)), [.06, .46, .24], c);
      box(head.mul(T(.05, -.12, .72)).mul(RX(.5)).mul(RY(-.2)), [.42, .22, .24], c);
      box(head.mul(T(.12, -.2, .84)).mul(RX(.8)).mul(RY(-.3)), [.26, .16, .2], c);
      box(head.mul(T(-.2, .1, .72)).mul(RY(.5)), [.18, .3, .16], c); break;
    case 'flattop':
      box(head.mul(T(0, .02, .66)), [.64, .56, .24], c); box(head.mul(T(0, .25, .4)), [.64, .08, .4], c);
      box(head.mul(T(-.31, .05, .48)), [.05, .46, .2], c); box(head.mul(T(.31, .05, .48)), [.05, .46, .2], c);
      box(head.mul(T(0, -.25, .55)), [.64, .04, .06], c); break;
    case 'cap': box(head.mul(T(0, 0, .62)), [.64, .56, .16], '#c0392b'); box(head.mul(T(0, -.36, .57)), [.5, .25, .05], '#c0392b'); break;
    case 'bun': box(head.mul(T(0, .02, .62)), [.64, .56, .14], c); box(head.mul(T(0, .15, .78)), [.26, .26, .2], c); box(head.mul(T(0, .27, .35)), [.64, .06, .46], c); break;
    case 'long': box(head.mul(T(0, .02, .62)), [.64, .56, .14], c); box(head.mul(T(0, .2, .2)), [.66, .2, .8], c); box(head.mul(T(-.32, .05, .35)), [.06, .4, .5], c); box(head.mul(T(.32, .05, .35)), [.06, .4, .5], c); break;
    case 'crown':
      box(head.mul(T(0, .02, .62)), [.56, .5, .1], spec.gold);
      for (const [cx, cy] of [[-.24, -.2], [0, -.22], [.24, -.2], [-.24, .2], [.24, .2], [0, .22]]) box(head.mul(T(cx, cy, .75)), [.09, .09, .18], spec.gold);
      box(head.mul(T(0, -.255, .62)), [.08, .02, .07], '#b03adf', { emissive: true, bias: .04 });
      box(head.mul(T(-.18, -.255, .62)), [.05, .02, .05], '#3ef7ff', { emissive: true, bias: .04 }); box(head.mul(T(.18, -.255, .62)), [.05, .02, .05], '#3ef7ff', { emissive: true, bias: .04 }); break;
    case 'tophat': box(head.mul(T(0, 0, .6)), [.8, .72, .05], '#111111'); box(head.mul(T(0, 0, .86)), [.5, .46, .5], '#111111'); box(head.mul(T(0, 0, .68)), [.52, .48, .07], '#c0392b'); break;
    default: break;
  }
}

function dogeHead(box, head, spec) {
  const f = spec.fur, c = spec.cream;
  box(head.mul(T(0, 0, .04)), [.3, .28, .08], c);
  box(head.mul(T(0, 0, .32)), [.6, .52, .5], f);
  box(head.mul(T(0, -.12, .2)), [.5, .3, .22], c);                       // cream cheeks
  box(head.mul(T(0, -.36, .2)), [.32, .22, .2], c);                      // snout
  box(head.mul(T(0, -.465, .27)), [.13, .04, .08], '#1a1a1a', { bias: .03 }); // nose
  for (const sg of [-1, 1]) {
    const ear = head.mul(T(.2 * sg, .04, .62)).mul(RY(-.25 * sg));
    box(ear, [.18, .14, .22], f); box(ear.mul(T(0, .0, .16)), [.1, .1, .12], f);
    box(ear.mul(T(0, -.071, -.01)), [.1, .01, .14], '#f2c9a0', { bias: .02 });
  }
}
function dogeFace(sc, head, p, spec) {
  const center = head.ap([0, 0, .32]);
  const snout = head.ap([0, -.5, .2]);
  const rect = (yF, cx, cz, w, h, color, ang = 0, bias = .06, kind = 'f') => {
    const c = Math.cos(ang), s = Math.sin(ang);
    const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => head.ap([cx + a * c - b * s, yF, cz + a * s + b * c]));
    sc.quad(pts, color, { kind, bias, center: yF < -.4 ? snout : center });
  };
  const yF = -.262, expr = p.expr, big = expr === 'shock' || expr === 'scared';
  const lift = big ? .05 : 0;                                            // shades jump up when shocked
  rect(yF, 0, .41 + lift, .58, .05, '#0d0d0d', 0, .06);                  // bridge bar
  for (const sx of [-.14, .14]) {
    rect(yF, sx, .36 + lift, .24, .12, '#0d0d0d', 0, .06);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) rect(yF, sx - .07 + i * .045, .385 + lift - j * .045, .035, .035, '#ffffff', 0, .08);
  }
  const b = (BROW[expr] || 0) + p.brow;
  rect(yF, -.15, .49 + lift, .13, .035, '#b8722e', b); rect(yF, .15, .49 + lift, .13, .035, '#b8722e', -b);
  const yS = -.471, m = p.mouth;                                         // mouth on the snout's front
  if (m > .08 || big || expr === 'laugh') {
    const h = Math.max(m, big ? .55 : expr === 'laugh' ? .45 : 0) * .09 + .02;
    rect(yS, 0, .15 - h / 2, .16, h, '#5a1a1a', 0, .06); if (expr === 'laugh' || expr === 'grin') rect(yS, 0, .145 - h, .07, .03, '#ff7a8a', 0, .07);
  } else if (['smile', 'grin', 'laugh', 'talk', 'smirk'].includes(expr)) {
    rect(yS, -.045, .155, .09, .025, '#1a1a1a', expr === 'smirk' ? 0 : -.35); rect(yS, .045, .155, .09, .025, '#1a1a1a', expr === 'smirk' ? .6 : .35);
  } else if (expr === 'sad' || expr === 'worried') rect(yS, 0, .14, .12, .025, '#1a1a1a');
  else rect(yS, 0, .15, .12, .025, '#1a1a1a');
  rect(yS, 0, .215, .02, .05, '#1a1a1a', 0, .06);
}

const BROW = { smile: 0, grin: .1, shock: 0, scared: -.35, angry: .35, determined: .3, worried: -.3, sad: -.35, talk: 0, smirk: .15, laugh: 0 };
function face(sc, head, p, spec) {
  const yF = -.262, expr = p.expr, center = head.ap([0, 0, .32]);
  const rect = (cx, cz, w, h, color, ang = 0, bias = .06) => {
    const c = Math.cos(ang), s = Math.sin(ang);
    const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => head.ap([cx + a * c - b * s, yF, cz + a * s + b * c]));
    sc.quad(pts, color, { kind: 'f', bias, center });
  };
  const big = expr === 'shock' || expr === 'scared';
  const ew = big ? .13 : .11, eh = .13 * (1 - .9 * p.blink) * (big ? 1.25 : 1);
  const [gx, gz] = p.gaze;
  for (const sx of [-.13, .13]) {
    if (spec.glasses) { rect(sx, .36, .2, .2, INK, 0, .04); rect(sx, .36, .16, .16, '#fff6c9', 0, .05); }
    rect(sx, .36, ew, eh, '#ffffff', 0, .06);
    if (p.blink < .7) { rect(sx + gx * .03, .35 + gz * .03, .06, Math.min(eh, .08), INK, 0, .08); rect(sx + gx * .03 - .012, .37 + gz * .03, .02, .02, '#ffffff', 0, .1); }
  }
  if (spec.glasses) rect(0, .39, .08, .03, INK, 0, .05);
  const b = (BROW[expr] || 0) + p.brow, rz = big ? .06 : 0, bc = spec.hair === '#bbbbbb' ? '#666666' : spec.hair;
  rect(-.13, .48 + rz, .13, .03, bc, b); rect(.13, .48 + rz, .13, .03, bc, -b);
  const m = p.mouth, mc = '#5a1a1a';
  if (spec.mustache) { rect(-.07, .25, .14, .05, '#dddddd', .2, .09); rect(.07, .25, .14, .05, '#dddddd', -.2, .09); }
  if (m > .08 || big || expr === 'laugh') {
    const h = Math.max(m, big ? .55 : expr === 'laugh' ? .45 : 0) * .13 + .02, w = big ? .1 : .18;
    rect(0, .2, w, h, mc); if (expr !== 'shock') rect(0, .2 + h / 2 - .012, w * .8, .022, '#ffffff', 0, .07);
  } else if (['smile', 'grin', 'laugh', 'talk'].includes(expr)) {
    const w = expr === 'grin' ? .24 : .2;
    rect(0, .17, w * .7, .035, INK); rect(-w / 2 + .02, .195, .05, .035, INK, .6); rect(w / 2 - .02, .195, .05, .035, INK, -.6);
    if (expr === 'grin') rect(0, .19, w * .6, .03, '#ffffff', 0, .07);
  } else if (expr === 'smirk') rect(.02, .18, .16, .03, INK, -.15);
  else if (expr === 'sad' || expr === 'worried') { rect(0, .2, .14, .03, INK); rect(-.08, .18, .05, .03, INK, -.6); rect(.08, .18, .05, .03, INK, .6); }
  else rect(0, .18, .16, .035, INK);
}

function mixHex(a, b, k) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
