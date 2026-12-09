// Shorts captions: speaker name tag + word-by-word highlight, inside the safe zone.
import { W, H } from './engine.js';
import { NAME_COLORS, displayName } from './episode.js';
const SMALL = new Set(['A', 'AN', 'THE', 'OF', 'TO', 'IN', 'ON', 'AT', 'MY', 'AND', 'SO', 'YOUR', 'IS', 'WHAT', 'WE', 'I', 'YOU']);
const CX = (110 + (W - 190)) / 2, MAXW = W - 300, CAP_Y = H - 560, NAME_Y = H - 690;

function chunks(words, maxw = 4) {
  const clauses = []; let cur = [];
  for (const w of words) { cur.push(w); if (/[.?!,…]$/.test(w)) { clauses.push(cur); cur = []; } }
  if (cur.length) clauses.push(cur);
  const merged = []; for (const c of clauses) { if (merged.length && merged[merged.length - 1].length + c.length <= 3) merged[merged.length - 1] = merged[merged.length - 1].concat(c); else merged.push(c); }
  const out = [];
  for (const c of merged) {
    const k = Math.ceil(c.length / maxw); const groups = []; let i = 0;
    for (let g = 0; g < k; g++) { const n = Math.floor(c.length / k) + (g < c.length % k ? 1 : 0); groups.push(c.slice(i, i + n)); i += n; }
    for (let g = 0; g < groups.length - 1; g++) while (groups[g].length > 1 && SMALL.has(groups[g][groups[g].length - 1].toUpperCase().replace(/[^A-Z]/g, '')) && groups[g + 1].length <= maxw) groups[g + 1].unshift(groups[g].pop());
    out.push(...groups.filter(g => g.length));
  }
  return out;
}

// build caption spans for the whole episode: [{a,b,who,words:[{w,a,b}]}]
export function buildCaptions(ep, keywords) {
  const spans = [];
  for (const b of ep.beats) for (const l of b.lines) {
    const words = l.text.replace(/\.\.\./g, '…').split(/\s+/).filter(Boolean);
    const wts = words.map(w => w.replace(/[^A-Za-z']/g, '').length + 2); const tot = wts.reduce((a, c) => a + c, 0);
    let t = b.start + l.st; const times = wts.map(w => { const a = t; t += l.dur * w / tot; return [a, t]; });
    let i = 0;
    for (const ch of chunks(words)) {
      const a = times[i][0], e = times[i + ch.length - 1][1];
      spans.push({ a: a - .05, b: Math.min(e + .15, b.start + b.dur - .02), who: l.who, name: displayName(l.who, ep), words: ch.map((w, j) => ({ w: w.toUpperCase(), a: times[i + j][0], b: times[i + j][1] })) });
      i += ch.length;
    }
  }
  for (let k = 0; k < spans.length - 1; k++) spans[k].b = Math.min(spans[k].b, spans[k + 1].a);
  spans.keys = new Set((keywords || []).map(k => k.toUpperCase()));
  return spans;
}

export function drawCaptions(ctx, spans, tg) {
  const s = spans.find(x => tg >= x.a && tg < x.b); if (!s) return;
  const pop = Math.min(1, (tg - s.a) / .08);
  ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  // name tag
  const nc = NAME_COLORS[s.who] || '#ffe066';
  ctx.font = '54px Anton, Impact, sans-serif'; const nw = ctx.measureText(s.name).width;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(ctx, CX - nw / 2 - 22, NAME_Y - 58, nw + 44, 74, 16); ctx.fill();
  ctx.fillStyle = nc; ctx.textAlign = 'center'; ctx.fillText(s.name, CX, NAME_Y);
  // words
  let size = 104; ctx.font = `${size}px Anton, Impact, sans-serif`;
  const sp = ctx.measureText(' ').width; const widths = s.words.map(w => ctx.measureText(w.w).width);
  let total = widths.reduce((a, c) => a + c, 0) + sp * (s.words.length - 1);
  if (total > MAXW) { size = Math.floor(size * MAXW / total); ctx.font = `${size}px Anton, Impact, sans-serif`; for (let i = 0; i < widths.length; i++) widths[i] = ctx.measureText(s.words[i].w).width; total = widths.reduce((a, c) => a + c, 0) + ctx.measureText(' ').width * (s.words.length - 1); }
  const sc = .85 + .15 * pop; ctx.translate(CX, CAP_Y); ctx.scale(sc, sc);
  let x = -total / 2; ctx.textAlign = 'left';
  s.words.forEach((w, i) => {
    const on = tg >= w.a; const cur = tg >= w.a && tg < w.b;
    const key = spans.keys && spans.keys.has(w.w.replace(/[^A-Z']/g, ''));
    ctx.lineWidth = size * .16; ctx.strokeStyle = '#000'; ctx.strokeText(w.w, x, 0);
    ctx.fillStyle = cur ? '#ffe600' : key ? '#3ef7ff' : on ? '#ffffff' : 'rgba(255,255,255,.8)';
    ctx.fillText(w.w, x, cur ? -6 : 0);
    x += widths[i] + ctx.measureText(' ').width;
  });
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
