// Original soundtrack + sound design + dialogue mix, synthesized from scratch (port of the Python version).
export const SR = 48000;
let BPM = 120, BEAT = 60 / BPM, TRANS = 0;
let seed = 7;
const rand = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const uni = (a, b) => a + (b - a) * rand();
const gauss = () => { const u = rand() || 1e-9, v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const note = (n) => 440 * 2 ** ((n + TRANS - 69) / 12);
const N = (d) => Math.max(1, Math.round(d * SR));
const z = (d) => new Float32Array(N(d));

// ---------------------------------------------------------------- filters (RBJ biquads)
function biquad(x, type, f, q = .7071) {
  f = Math.min(f, SR / 2 - 100); const w = 2 * Math.PI * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
  a0 = 1 + al; a1 = -2 * c; a2 = 1 - al;
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
const lp = (x, f, o = 2) => { let y = biquad(x, 'lp', f); for (let k = 2; k < o; k += 2) y = biquad(y, 'lp', f); return y; };
const hp = (x, f) => biquad(x, 'hp', f);
const bp = (x, f1, f2) => { const fc = Math.sqrt(f1 * Math.min(f2, SR / 2 - 200)); return biquad(x, 'bp', fc, fc / Math.max(10, Math.min(f2, SR / 2 - 200) - f1)); };

// ---------------------------------------------------------------- oscillators & helpers
const map = (n, f) => { const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = f(i / SR, i); return y; };
const saw = (f, d, det = 0) => map(N(d), t => 2 * ((t * f * (1 + det)) % 1) - 1);
const sq = (f, d) => map(N(d), t => Math.sin(2 * Math.PI * f * t) >= 0 ? 1 : -1);
const sine = (f, d, ph = 0) => map(N(d), t => Math.sin(2 * Math.PI * f * t + ph));
const noise = (d) => map(N(d), () => gauss());
function pink(d) { const n = N(d), y = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = gauss(); b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; y[i] = (b0 + b1 + b2 + w * .1848) * .25; } return y; }
const supersaw = (f, d, n = 5, sp = .012) => { const y = z(d); for (let k = 0; k < n; k++) { const s = saw(f, d, (k - (n >> 1)) * sp / n); for (let i = 0; i < y.length; i++) y[i] += s[i] / n; } return y; };
const sweep = (d, ff) => { const n = N(d), y = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * ff(i / SR) / SR; y[i] = Math.sin(ph); } return y; };
function adsr(n, a = .005, dd = .1, s = .6, r = .1) {
  const e = new Float32Array(n).fill(s); const A = Math.min(Math.round(a * SR), n), D = Math.min(Math.round(dd * SR), n - A), R = Math.round(r * SR);
  for (let i = 0; i < A; i++) e[i] = i / A; for (let i = 0; i < D; i++) e[A + i] = 1 + (s - 1) * i / D;
  if (R && n > R) for (let i = 0; i < R; i++) e[n - R + i] *= 1 - i / R; return e;
}
const mul = (x, f) => { for (let i = 0; i < x.length; i++) x[i] *= typeof f === 'number' ? f : f(i / SR, i); return x; };
const envMul = (x, e) => { for (let i = 0; i < x.length; i++) x[i] *= e[i]; return x; };
const add = (...xs) => { const n = Math.max(...xs.map(x => x.length)); const y = new Float32Array(n); for (const x of xs) for (let i = 0; i < x.length; i++) y[i] += x[i]; return y; };
function place(buf, x, t, g = 1) { let i = Math.round(t * SR), o = 0; if (i >= buf.length) return; if (i < 0) { o = -i; i = 0; } const n = Math.min(x.length - o, buf.length - i); for (let k = 0; k < n; k++) buf[i + k] += x[o + k] * g; }
const tanh = (x, d = 1) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * d); return x; };
const peak = (x) => { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; };
function reverb(x, t60 = 1.2, wet = .25) { // small Schroeder reverb: 4 combs + 2 allpasses
  const n = x.length + N(t60), y = new Float32Array(n), dry = new Float32Array(n); dry.set(x);
  const combs = [1557, 1617, 1491, 1422].map(d => Math.round(d * SR / 44100));
  for (const d of combs) { const g = 10 ** (-3 * d / SR / t60); const buf = new Float32Array(n); for (let i = 0; i < n; i++) { const v = dry[i] + (i >= d ? buf[i - d] * g : 0); buf[i] = v; y[i] += v * .25; } }
  for (const d of [225, 556].map(d => Math.round(d * SR / 44100))) { const g = .5, ap = new Float32Array(n); for (let i = 0; i < n; i++) { const xd = i >= d ? y[i - d] : 0, yd = i >= d ? ap[i - d] : 0; ap[i] = -g * y[i] + xd + g * yd; } y.set(ap); }
  const out = lp(y, 5000); for (let i = 0; i < n; i++) out[i] = dry[i] * (1 - wet) + out[i] * wet; return out;
}

// ---------------------------------------------------------------- drums & instruments
const kick = (d = .4, f0 = 150, f1 = 45) => mul(sweep(d, t => f1 + (f0 - f1) * Math.exp(-t * 30)), t => Math.exp(-t * 7));
const clap = (d = .2) => mul(bp(noise(d), 900, 3000), t => Math.exp(-t * 25));
const hat = (d = .06, open = false) => { const dd = open ? .25 : d; return mul(hp(noise(dd), 7000), t => Math.exp(-t * (open ? 14 : 60))); };
const tom = (f = 90, d = .6) => add(mul(sweep(d, t => f * (1 + .5 * Math.exp(-t * 20))), t => Math.exp(-t * 5)), mul(lp(noise(d), 400), t => Math.exp(-t * 20) * .3));
const pluck = (n, d = .25, br = 3000) => { const x = add(saw(note(n), d), mul(sq(note(n) * 2, d), .5)); return envMul(lp(x, br), adsr(x.length, .002, .12, 0, .02)); };
const bass = (n, d, cut = 600, drive = 1) => { const x = add(mul(saw(note(n), d), .6), mul(sine(note(n) / 2, d), .6)); return tanh(envMul(lp(x, cut), adsr(x.length, .004, .08, .7, .03)), drive); };
const pad = (notes, d, cut = 2200, att = .4) => { const x = z(d); for (const n of notes) { const s = supersaw(note(n), d); for (let i = 0; i < x.length; i++) x[i] += s[i] / notes.length; } return envMul(lp(x, cut), adsr(x.length, att, .3, .85, Math.min(.5, d * .3))); };
const brass = (notes, d, att = .08) => { const x = z(d); for (const n of notes) { const a = saw(note(n), d), b = saw(note(n), d, .004); for (let i = 0; i < x.length; i++) x[i] += (a[i] + b[i]) / (2 * notes.length); } const e = adsr(x.length, att, .2, .8, .15), l1 = lp(x, 600), l2 = lp(x, 3200); for (let i = 0; i < x.length; i++) x[i] = (l1[i] * (1 - e[i]) + l2[i] * e[i]) * e[i]; return x; };
const riser = (d, f0 = 200, f1 = 4000) => { const s = sweep(d, t => f0 * (f1 / f0) ** (t / d)), nz = bp(noise(d), 300, 9000); return map(N(d), (t, i) => (nz[i] * .4 + s[i] * .3) * (t / d) ** 2); };
const impact = (d = 1.6) => add(mul(kick(d, 120, 32), 1.2), mul(lp(noise(d), 300), t => Math.exp(-t * 4) * .6), mul(hp(noise(d), 3000), t => Math.exp(-t * 9) * .25));
const drone = (n, d, cut = 300) => mul(lp(add(supersaw(note(n), d, 7, .02), sine(note(n) / 2, d)), cut), t => .8 + .2 * Math.sin(2 * Math.PI * .3 * t));

function drums(out, d, k = .9, h = .25, c = .45) { for (let b = 0; b <= d / BEAT; b++) { const t0 = b * BEAT; place(out, kick(), t0, k); if (b % 2) place(out, clap(), t0, c); place(out, hat(), t0 + BEAT / 2, h); place(out, hat(), t0, h * .5); } }

// ---------------------------------------------------------------- music cues
const CUES = {
  intro(d) { const o = z(d); place(o, drone(33, d, 250), 0, .55); const seq = [69, 72, 76, 79, 81, 79, 76, 72], st = BEAT / 4; for (let i = 0; i < d / st; i++) { const nn = seq[i % 8] + (i % 16 >= 12 ? 12 : 0); const x = envMul(lp(sq(note(nn), st * .9), 1200 + 2500 * (i * st / d)), adsr(N(st * .9), .002, .05, .2, .02)); place(o, x, i * st, .13); } for (let i = 0; i < d / (BEAT / 2); i++) place(o, mul(hp(noise(.02), 6000), t => Math.exp(-t * 200)), i * BEAT / 2 + .01, .15); place(o, riser(d * .7), d * .3, .35); return o; },
  town(d) { const o = z(d); const prog = [[45, [57, 60, 64]], [41, [57, 60, 65]], [48, [55, 60, 64]], [43, [55, 59, 62]]], bar = BEAT * 4; for (let k = 0; k <= d / bar; k++) { const [r, ch] = prog[k % 4]; place(o, pad(ch, bar, 1800, .05), k * bar, .16); for (let i = 0; i < 8; i++) place(o, bass(r, BEAT / 2 * .9, 700), k * bar + i * BEAT / 2, .35); const arp = [...ch, ch[1] + 12, ch[2] + 12]; for (let i = 0; i < 16; i++) place(o, pluck(arp[(i * 3) % 5] + 12, .2, 3500), k * bar + i * BEAT / 4, .09); } drums(o, d, .75, .2, .35); return o; },
  storm_in(d) { const o = z(d); place(o, impact(2), .3, .8); place(o, drone(33, d, 180), 0, .6); place(o, pad([45, 48, 52], d, 900, .6), 0, .25); place(o, riser(Math.max(.5, d - .4), 80, 1500), .4, .3); return o; },
  storm(d) { const o = z(d); const st = BEAT / 4; for (let i = 0; i <= d / st; i++) place(o, bass([33, 33, 45, 33, 36, 33, 45, 34][i % 8], st * .95, 500, 2.5), i * st, .32); for (let b = 0; b <= d / BEAT; b++) { place(o, tom(b % 2 ? 95 : 70, .6), b * BEAT, .55); place(o, kick(.5, 120, 40), b * BEAT, .7); place(o, hat(.05), b * BEAT + BEAT / 2, .18); } place(o, pad([45, 52, 57, 60], d, 1400, .3), 0, .22); place(o, riser(d, 120, 3000), 0, .25); return o; },
  scary(d) { const o = z(d); place(o, drone(28, d, 140), 0, .5); const x = map(N(d), (t, i) => (Math.sin(2 * Math.PI * note(81) * t) + Math.sin(2 * Math.PI * note(82) * t)) * .5 * (t / d) ** 1.5); place(o, x, 0, .08); place(o, riser(d, 60, 800), 0, .12); return o; },
  hero(d) { const o = z(d); const prog = [[48, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]]], bar = BEAT * 2; place(o, impact(1.5), 0, .85); for (let k = 0; k <= d / bar; k++) { const [r, ch] = prog[k % 4]; place(o, pad([...ch.map(n => n + 12), ...ch], bar, 3500, .05), k * bar, .2); place(o, brass(ch, bar * .95, .03), k * bar, .22); place(o, tom(65, 1), k * bar, .6); for (let i = 0; i < 8; i++) place(o, bass(r - 12, BEAT / 4 * .9, 900, 1.5), k * bar + i * BEAT / 4, .28); const arp = [...ch, ch[0] + 12]; for (let i = 0; i < 8; i++) place(o, pluck(arp[i % 4] + 12, .18, 5000), k * bar + i * BEAT / 4, .08); } drums(o, d, .85, .22, .5); return o; },
  resolve(d) { const o = z(d); place(o, pad([53, 57, 60, 65], d * .5, 3000, .2), 0, .22); place(o, pad([48, 55, 60, 64, 67], d * .6, 3500, .2), d * .45, .25); place(o, brass([60, 64, 67], d * .5, .2), d * .45, .2); for (let b = 0; b < d / BEAT; b++) place(o, hat(.05), b * BEAT, .12); return o; },
  magic(d) { const o = z(d); [81, 79, 76, 72, 69, 67, 64, 60].forEach((n, i) => place(o, mul(lp(add(sine(note(n), .3), mul(sq(note(n), .3), .3)), 3000), t => Math.exp(-t * 9)), .15 + i * .16, .18)); if (d > 1.7) { place(o, pad([57, 60, 64], d - 1.6, 1500, .4), 1.6, .14); for (let i = 0; i < (d - 1.6) / (BEAT / 2); i++) place(o, pluck([57, 64, 60, 67][i % 4], .2, 2500), 1.6 + i * BEAT / 2, .1); } return o; },
  warm(d) { const o = z(d); const prog = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]], bar = d / 4; prog.forEach((ch, k) => { place(o, pad([...ch, ch[2] + 12], bar + .3, 1600, .3), k * bar, .16); for (let i = 0; i < 4; i++) place(o, pluck(ch[2] + 12 + [0, 3, 7, 12][i], .5, 2500), k * bar + i * bar / 4, .06); }); return o; },
  twist(d) { const o = z(d); const gd = Math.min(3.6, d * .6); const x = sweep(gd, t => 40 * 2 ** (t / gd * 2)); tanh(x, 2); const nz = lp(noise(gd), 300); for (let i = 0; i < x.length; i++) x[i] = (x[i] * .5 + nz[i] * .2) * (i / x.length) ** .7; place(o, x, .4, .45); const bt = Math.max(1, d - 1.6), bd = d - bt; const br = z(bd); for (const n of [28, 35, 40, 43]) { const a = saw(note(n), bd), b = saw(note(n), bd, .006); for (let i = 0; i < br.length; i++) br[i] += (a[i] + b[i]) / 8; } const brr = envMul(tanh(lp(br, 700), 3), adsr(br.length, .04, .4, .7, .5)); place(o, brr, bt, .75); place(o, impact(2), bt, 1); return o; },
};
// Genre score sets: extra cues, plus how each genre re-maps the everyday cues.
Object.assign(CUES, {
  compete(d) { const o = z(d); const prog = [[45, [57, 60, 64]], [41, [53, 57, 60]], [48, [55, 60, 64]], [43, [55, 59, 62]]], bar = BEAT * 4;
    for (let k = 0; k <= d / bar; k++) { const [r, ch] = prog[k % 4];
      for (let i = 0; i < 4; i++) { place(o, kick(.35, 160, 45), k * bar + i * BEAT, .95); place(o, hat(.05, i % 2 === 1), k * bar + i * BEAT + BEAT / 2, .22); }
      for (let i = 0; i < 8; i++) { const st = envMul(lp(supersaw(note(ch[i % 3] + 12), BEAT / 2 * .6), 3500), adsr(N(BEAT / 2 * .6), .002, .08, .3, .05)); place(o, st, k * bar + i * BEAT / 2 + BEAT / 4, .12); place(o, bass(r, BEAT / 2 * .8, 800, 2), k * bar + i * BEAT / 2 + BEAT / 4, .3); }
      if (k % 2) place(o, clap(), k * bar + BEAT * 3, .5); }
    place(o, riser(Math.min(d, 2.5), 300, 6000), Math.max(0, d - 2.5), .25); return o; },
  mystery(d) { const o = z(d); const seq = [45, 52, 48, 52, 45, 53, 48, 51], st = BEAT / 2;
    place(o, pad([45, 48, 52, 55], d, 900, .8), 0, .18); place(o, drone(33, d, 160), 0, .3);
    for (let i = 0; i < d / st; i++) { place(o, pluck(seq[i % 8] + 12, .15, 1800), i * st, .14); if (i % 2 === 0) place(o, mul(hp(noise(.015), 5000), t => Math.exp(-t * 300)), i * st, .2); }
    for (let i = 0; i < d / (BEAT * 4); i++) place(o, mul(lp(add(sine(note(76), 1.4), sine(note(83), 1.4)), 3000), t => Math.exp(-t * 2.5)), i * BEAT * 4 + BEAT * 3, .06);
    return o; },
  comedy(d) { const o = z(d); const prog = [[48, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [43, [59, 62, 65]]], bar = BEAT * 4;
    for (let k = 0; k <= d / bar; k++) { const [r, ch] = prog[k % 4];
      for (let i = 0; i < 4; i++) { place(o, bass(i % 2 ? r + 7 : r, BEAT * .35, 900, 1.2), k * bar + i * BEAT, .38); place(o, pluck(ch[(i + k) % 3] + 12, .12, 4000), k * bar + i * BEAT + BEAT / 2, .12); }
      const mel = [ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 19]; mel.forEach((n, i) => place(o, envMul(lp(add(sq(note(n), .14), mul(sine(note(n) * 2, .14), .5)), 3000), adsr(N(.14), .003, .05, .4, .03)), k * bar + i * BEAT * .75 + BEAT * .25, .09));
      place(o, clap(.12), k * bar + BEAT * 1.5, .25); place(o, clap(.12), k * bar + BEAT * 3.5, .25); }
    return o; },
  adventure(d) { const o = z(d); const prog = [[45, [57, 60, 64]], [41, [57, 60, 65]], [43, [55, 59, 62]], [40, [55, 59, 64]]], bar = BEAT * 4;
    for (let k = 0; k <= d / bar; k++) { const [r, ch] = prog[k % 4];
      place(o, pad([...ch, ch[0] + 12], bar, 2500, .2), k * bar, .2); place(o, brass(ch.map(n => n + 12), bar * .5, .06), k * bar, .14);
      for (let i = 0; i < 4; i++) { place(o, tom(i % 2 ? 80 : 60, .5), k * bar + i * BEAT, .5); place(o, bass(r - 12, BEAT * .9, 600, 1.4), k * bar + i * BEAT, .3); }
      for (let i = 0; i < 8; i++) place(o, pluck([ch[0], ch[1], ch[2], ch[1]][i % 4] + 24, .12, 5000), k * bar + i * BEAT / 2, .05); }
    return o; },
});
export const GENRE_SOUND = {
  competition: { bpm: 128, map: { town: 'compete', resolve: 'compete' } },
  mystery: { bpm: 96, map: { town: 'mystery', intro: 'mystery', magic: 'mystery' } },
  comedy: { bpm: 124, map: { town: 'comedy', resolve: 'comedy' } },
  horror: { bpm: 84, map: { town: 'scary', intro: 'scary', warm: 'mystery', resolve: 'mystery' } },
  survival: { bpm: 112, map: { town: 'adventure', storm_in: 'storm' } },
  adventure: { bpm: 116, map: { town: 'adventure', resolve: 'adventure' } },
  social: { bpm: 110, map: { town: 'mystery', resolve: 'comedy' } },
};
const hashStr = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const CUE_NAMES = Object.keys(CUES);
const CUE_GAIN = { intro: .9, town: .75, storm_in: 1, storm: .95, scary: .9, hero: .95, resolve: .9, magic: .9, warm: .8, twist: 1 };

// ---------------------------------------------------------------- sound effects
function footstep(heavy = false) {
  const d = heavy ? .5 : .18; const heel = mul(lp(noise(d), heavy ? 250 : 900), t => Math.exp(-t * (heavy ? 9 : 40)) * (heavy ? 1.4 : .8));
  const toe = z(d); place(toe, mul(bp(noise(.05), 1500, 6000), t => Math.exp(-t * 70) * .4), heavy ? .12 : .05);
  let x = add(heel, toe, mul(kick(d, heavy ? 70 : 90, heavy ? 28 : 40), heavy ? 1.1 : .4));
  if (heavy) { tanh(x, 1.5); place(x, mul(lp(noise(.4), 120), t => Math.exp(-t * 5) * .8), 0); }
  return x;
}
function splash(d = .9, size = 1) {
  const x = add(mul(bp(pink(d), 250, 3500), t => Math.exp(-t * 5 / size) * .6 * 3), mul(hp(noise(d), 3500), t => Math.exp(-t * 9) * .25 * (1 - Math.exp(-t * 60))));
  for (let i = 0; i < 10 * size; i++) { const dl = uni(.02, .05), f0 = uni(600, 1800); place(x, mul(sweep(dl, t => f0 + 9000 * t), t => Math.exp(-t * 60) * uni(.05, .15)), uni(.05, d * .8)); }
  return x;
}
function whoosh(d = .5, f0 = 250, f1 = 3500, rising = false) {
  const x = pink(d), y = new Float32Array(x.length), seg = 1024;
  for (let i = 0; i < x.length; i += seg) { const k = i / x.length, fc = rising ? f0 * (f1 / f0) ** k : f0 + (f1 - f0) * Math.sin(Math.PI * k); const lo = Math.max(0, i - 4096); const ch = bp(x.subarray(lo, i + seg), fc * .6, fc * 1.6); y.set(ch.subarray(i - lo), i); }
  return mul(y, t => Math.sin(Math.PI * t / d) ** 1.5 * 3);
}
function cheer() {
  const o = z(3.6);
  for (let i = 0; i < 16; i++) { // synthetic "yaaay" voices: vowel formants on a gliding buzz
    const d = uni(.5, 1.1), f0 = uni(180, 340), st = uni(0, 1.6);
    const buzz = map(N(d), t => { const f = f0 * (1 + .25 * t / d) * (1 + .02 * Math.sin(t * 40)); return ((t * f) % 1) * 2 - 1; });
    const v = add(mul(bp(buzz, 600, 1000), 1), mul(bp(buzz, 1100, 1700), .6), mul(bp(buzz, 2400, 3000), .2));
    place(o, mul(v, t => Math.sin(Math.PI * t / d) * .5), st, uni(.25, .5));
  }
  place(o, mul(hp(noise(3.6), 800), t => .04 * (1 - t / 3.6)), 0);
  for (let i = 0; i < 40; i++) place(o, mul(bp(noise(.03), 1000, 4000), t => Math.exp(-t * 80) * .35), uni(0, 3.2));
  return o;
}
const SFX = {
  stomp: () => { const x = footstep(true); place(x, mul(hp(noise(.3), 2500), t => Math.exp(-t * 12) * .15), .03); return x; },
  whoosh: () => whoosh(.45), zoom: () => whoosh(.28, 600, 6000, true), whoosh_up: () => whoosh(.8, 150, 5000, true), jump: () => whoosh(.4, 300, 4000, true),
  steps_fast: () => { const o = z(1.6); for (let i = 0; i < 12; i++) place(o, footstep(), i * .13 + uni(-.01, .01), uni(.45, .6)); return o; },
  skid: () => add(mul(bp(noise(.45), 1800, 5000), t => Math.exp(-t * 4) * (1 - Math.exp(-t * 40)) * .5), mul(sine(1400, .45), t => .06 * Math.exp(-t * 6))),
  land: () => add(mul(footstep(), 1.3), mul(kick(.3, 110, 45), .5)),
  pop_shrink: () => { const x = mul(sweep(.45, t => 1500 * Math.exp(-t * 8) + 160), t => Math.exp(-t * 5) * .55); place(x, mul(hp(noise(.015), 1500), .6), 0); place(x, mul(sine(2600, .25), t => Math.exp(-t * 12) * .12), .05); return x; },
  boing: () => mul(sweep(.7, t => 180 + 260 * t + 70 * Math.sin(2 * Math.PI * 16 * t) * Math.exp(-t * 3)), t => Math.exp(-t * 4) * .5),
  thunder: () => { const d = 3.5, x = z(d); for (let c = 0; c < 3; c++) place(x, mul(hp(noise(.25), 1200), t => Math.exp(-t * 22) * (.9 - c * .2)), c * uni(.04, .12)); const ph = uni(0, 6); const r = mul(lp(pink(d), 140, 4), t => 3 * (1 + .7 * Math.abs(Math.sin(2 * Math.PI * 1.7 * t + ph))) * Math.exp(-t * .9) * .9); return tanh(reverb(add(x, r), 2, .35).subarray(0, N(d)), 1.3); },
  wind: () => mul(bp(pink(2.6), 200, 1200), t => (.5 + .5 * Math.sin(2 * Math.PI * .6 * t) ** 2) * 1.2 * Math.min(1, t * 2)),
  heartbeat: () => { const o = z(2.6); for (let b = 0; b < 3; b++) { place(o, mul(lp(kick(.22, 65, 38), 180), 1.2), b * .78); place(o, mul(lp(kick(.2, 60, 36), 160), .8), b * .78 + .24); } return o; },
  splash: () => mul(splash(1, 1.2), 1.2), wade: () => { const x = splash(.9, 1.5); place(x, mul(lp(pink(.7), 300), t => Math.exp(-t * 4) * 1.5), 0); return x; },
  slide: () => add(mul(sweep(.8, t => 1300 * Math.exp(-t * 2) + 300), t => Math.sin(Math.PI * t / .8) * .18), mul(bp(noise(.8), 800, 3000), t => Math.sin(Math.PI * t / .8) * .15)),
  hit: () => mul(impact(.8), .6), cheer,
  shrink: () => { const d = 1.5, f = t => 900 * .18 ** (t / d); const x = mul(sweep(d, f), t => .6 + .4 * Math.sin(2 * Math.PI * 7 * t)); const a = sweep(d, t => f(t) * 1.5), b = sweep(d, t => f(t) * 2.01); for (let i = 0; i < x.length; i++) x[i] = (x[i] + .2 * a[i] + .2 * b[i]) * .3 * Math.min(1, (d - i / SR) * 4); return reverb(x, 1, .3); },
  grow: () => { const d = 1.5; const x = tanh(sweep(d, t => 80 * 8 ** (t / d)), 3); const cr = mul(bp(noise(d), 200, 900), t => (.5 + .5 * Math.sin(2 * Math.PI * 9 * t)) * .25); for (let i = 0; i < x.length; i++) x[i] = (x[i] * .3 + cr[i]) * Math.min(1, (d - i / SR) * 4); return reverb(x, 1.5, .3); },
  glitch: () => { const o = z(.7); for (let i = 0; i < 14; i++) place(o, mul(i % 2 ? sq(uni(200, 2000), .03) : hp(noise(.03), 3000), (i % 2 ? .25 : .3) * (1 - i / 14)), i * .045); return o; },
  vine_boom: () => { const d = 1.4; const x = mul(sweep(d, t => 38 + 60 * Math.exp(-t * 18)), t => Math.exp(-t * 2.2)); tanh(x, 3); const nz = mul(lp(noise(d), 200), t => Math.exp(-t * 10) * .3); for (let i = 0; i < x.length; i++) x[i] = x[i] * .8 + nz[i]; return reverb(x, 1.6, .35); },
  dun_dun: () => { const o = z(1.6); [[40, .18], [40, .18], [39, .9]].forEach(([n, d], i) => place(o, add(mul(brass([n, n + 12, n + 7], d, .01), 1.4), mul(kick(d, 90, 40), .4)), [0, .2, .4][i])); return reverb(o, 1.2, .3); },
  laugh_sting: () => { const o = z(.8); [72, 76, 79, 84].forEach((n, i) => place(o, pluck(n, .15, 6000), i * .07, .4)); return o; },
  tiptoe: () => { const o = z(3); for (let i = 0; i < 2.8 / .26; i++) place(o, mul(lp(sine(note([76, 79][i % 2]), .12), 3000), t => Math.exp(-t * 30) * .25), i * .26); return o; },
  car_pass: () => { const d = 2.5; const e = lp(sq(85, d), 600); const ty = bp(pink(d), 300, 2000); return map(N(d), (t, i) => (e[i] * .15 + ty[i] * .6) * Math.exp(-(((t - d / 2) / (d / 3)) ** 2))); },
  birds: () => { const o = z(4.5); for (let i = 0; i < 9; i++) { const st = uni(0, 4), k = 2 + ((rand() * 3) | 0); for (let j = 0; j < k; j++) { const f0 = uni(2500, 4200); place(o, mul(sweep(.07, t => f0 + 2500 * Math.sin(Math.PI * t / .07)), t => Math.sin(Math.PI * t / .07) * .06), st + j * .1); } } return o; },
  scream_tiny: () => { const o = z(2); for (let i = 0; i < 4; i++) { const f0 = uni(900, 1300); const v = mul(add(sweep(.5, t => f0 * (1 + .1 * Math.sin(2 * Math.PI * 9 * t))), mul(sweep(.5, t => 2 * f0 * (1 + .1 * Math.sin(2 * Math.PI * 9 * t))), .4)), t => Math.sin(Math.PI * t / .5) * .06); place(o, bp(v, 600, 5000), uni(0, 1.2)); } return o; },
  ding: () => add(mul(sine(1760, 1), t => Math.exp(-t * 4) * .4), mul(sine(2640, 1), t => Math.exp(-t * 6) * .2)),
  magic: () => { const o = z(1.4); for (let i = 0; i < 10; i++) place(o, mul(sine(note(84 + [0, 4, 7, 11, 12, 16, 19, 23, 24, 28][i]), .3), t => Math.exp(-t * 10) * .2), i * .07); return reverb(o, 1.4, .35); },
  bump: () => mul(footstep(), .6),
};
export const SFX_NAMES = Object.keys(SFX);
const SFX_GAIN = { thunder: .9, stomp: .95, heartbeat: .8, cheer: .85, vine_boom: 1, dun_dun: .8, birds: .25, wade: .8, tiptoe: .3, car_pass: .35, scream_tiny: .35, wind: .5, magic: .5, ding: .5 };

// automatic sound design for each shot type
export function beatSfx(b) {
  const L = [], f = b.cast[0] || {}, big = (f.size || 1) >= 1.8, d = b.dur;
  switch (b.shot) {
    case 'hook': if (big) { for (let k = 1; k < 6; k++) { const st = k * Math.PI / 4.2; if (st < d * .55) L.push(['stomp', st]); } L.push(['scream_tiny', .4], ['whoosh_up', d * .35]); } else L.push(['whoosh_up', .1]); break;
    case 'wide': L.push(['whoosh', 0]); if (b.place === 'street') L.push(['car_pass', .3]); if ((b.fx || []).includes('circle')) L.push(['tiptoe', .1]); break;
    case 'run_in': L.push(['steps_fast', 0], ['skid', Math.min(1.45, d * .45)], ['land', Math.min(2.2, d * .7)]); break;
    case 'react': L.push(['vine_boom', b.boomAt]); break;
    case 'zoom3': L.push(['dun_dun', b.zoomAt], ['heartbeat', 0]); break;
    case 'disaster': L.push(['thunder', .35], ['thunder', d * .7], ['wind', 0]); break;
    case 'crowd': if (['grin', 'laugh'].includes(f.mood)) L.push(['cheer', .1]); else L.push(['scream_tiny', .2]); break;
    case 'hero': L.push(['jump', .3], ['land', 1.9]); if (b.place === 'flood') L.push(['wade', .2], ['splash', 1.9]); break;
    case 'sunset': L.push(['birds', 0]); break;
    case 'reveal': L.push(['zoom', 0]); break;
    case 'twist': L.push(['glitch', d - 1]); break;
    case 'prop': L.push(['ding', .2]); break;
    default: break;
  }
  for (const c of b.cast) { const at = c.at ?? d * .45; const m = { grow: 'grow', shrink: 'shrink', pop: 'pop_shrink', glow: 'magic', appear: 'magic', vanish: 'magic', float: 'whoosh_up', spin: 'whoosh', tint: 'magic', freeze: 'magic' }[c.effect]; if (m) L.push([m, at]); }
  for (const s of b.sfx || []) L.push([s.name, Math.min(d - .1, s.at || 0)]);
  return L;
}

// ---------------------------------------------------------------- full mix → stereo Float32 at 48 kHz
export function mix(ep, voices, progress) {
  // every episode gets its own key, tempo and random seed; the genre picks the score set
  const h = hashStr(ep.title), gs = GENRE_SOUND[ep.genre] || null;
  seed = (h % 100000) + 7; TRANS = ep.genre ? (h % 7) - 3 : 0;
  BPM = ep.genre ? (gs ? gs.bpm : 120) + ((h >> 8) % 9) - 4 : 120; BEAT = 60 / BPM;
  const n = N(ep.total + .5); const music = new Float32Array(n), fx = new Float32Array(n), dia = new Float32Array(n), amb = new Float32Array(n);
  const groups = []; for (const b of ep.beats) { const g = groups[groups.length - 1]; if (g && g[0] === b.music) g[2] = b.start + b.dur; else groups.push([b.music, b.start, b.start + b.dur]); }
  groups.forEach(([cue, a, bb], i) => {
    cue = (gs && gs.map[cue]) || cue;
    const x = CUES[cue](bb - a + .3); const g = CUE_GAIN[cue] || .8; const fade = N(.25);
    for (let k = 0; k < x.length; k++) { let e = g; if (k < fade && !['storm_in', 'hero', 'scary', 'twist'].includes(cue)) e *= k / fade; if (k > x.length - fade) e *= (x.length - k) / fade; x[k] *= e; }
    place(music, x, a); progress && progress(.1 + .5 * (i + 1) / groups.length);
  });
  for (const b of ep.beats) {
    const amt = b.weather === 'storm' ? 1 : b.weather === 'rain' ? .7 : 0;
    if (amt) { const d = b.dur + .2; const x = add(mul(hp(lp(pink(d), 7000), 500), .3), mul(bp(pink(d), 80, 300), .2)); for (let i = 0; i < d * 180; i++) place(x, mul(hp(noise(200 / SR), 2500), t => Math.exp(-t * SR / 30) * uni(.02, .08)), uni(0, d - .01)); const f = N(.1); for (let i = 0; i < f; i++) { x[i] *= i / f; x[x.length - 1 - i] *= i / f; } place(amb, x, b.start, amt); }
    for (const [name, t] of beatSfx(b)) { if (!SFX[name] || t == null) continue; const x = SFX[name](); const p = peak(x) + 1e-9; place(fx, x, b.start + t, .9 / p * (SFX_GAIN[name] ?? .65)); }
  }
  progress && progress(.75);
  for (const b of ep.beats) for (const l of b.lines) {
    const v = voices[l.key]; if (!v) continue; const up = new Float32Array(v.length * 2); for (let i = 0; i < v.length; i++) { const a = v[i], c = i + 1 < v.length ? v[i + 1] : a; up[2 * i] = a; up[2 * i + 1] = (a + c) / 2; }
    let x = hp(lp(up, 11000), 90); const p = peak(x) + 1e-9; place(dia, x, b.start + l.st, (l.who === 'TOWN' ? .45 : .7) / p);
  }
  // sidechain duck
  const env = new Float32Array(n); let e = 0; const a = Math.exp(-2 * Math.PI * 8 / SR); let mx = 0;
  for (let i = 0; i < n; i++) { e = a * e + (1 - a) * Math.abs(dia[i]); env[i] = e; if (e > mx) mx = e; }
  const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i += 7) s += x[i] * x[i]; return Math.sqrt(s / (x.length / 7)); };
  const L = new Float32Array(n), R = new Float32Array(n); const dl = N(.012);
  for (let i = 0; i < n; i++) {
    const duck = 1 - .7 * Math.min(1, env[i] / (mx + 1e-9) * 3);
    const bed = (music[i] * .45 + amb[i] * .9) * duck; const bedD = i >= dl ? (music[i - dl] * .45 + amb[i - dl] * .9) * duck : 0;
    const m = bed + fx[i] * .75 + dia[i];
    L[i] = m; R[i] = m - bed * .35 + bedD * .35;
  }
  // loudness: aim for about -15 LUFS-ish RMS, then soft-limit peaks
  const lg = .17 / (rms(L) + 1e-9);
  let pk = 0; for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * lg * 1.2) / 1.2; R[i] = Math.tanh(R[i] * lg * 1.2) / 1.2; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
  const g = pk > .84 ? .84 / pk : 1; for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  progress && progress(1);
  return [L, R];
}

// lip-sync: RMS per video frame
export function envelope(v, fps = 30, sr = 24000) {
  const hop = sr / fps, n = Math.ceil(v.length / hop), out = new Float32Array(n); let mx = 1e-9;
  for (let f = 0; f < n; f++) { let s = 0, c = 0; for (let i = f * hop | 0; i < Math.min(v.length, (f + 1) * hop); i++) { s += v[i] * v[i]; c++; } out[f] = Math.sqrt(s / Math.max(1, c)); mx = Math.max(mx, out[f]); }
  for (let f = 0; f < n; f++) out[f] = Math.min(1, out[f] / mx * 1.3);
  return out;
}
