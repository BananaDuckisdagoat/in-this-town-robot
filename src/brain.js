// Video Generator 3.0 "brain": plans each slot against the 14-day targets, asks Gemini for several ideas,
// drops ideas too close to anything already made, picks one with a reason, writes the script, reviews it,
// and remembers every uploaded video (creative memory, series, recurring characters).
import fs from 'node:fs';
import path from 'node:path';
import { buildPrompt, WORLDS } from './prompt.js';
import { normalize } from './episode.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'data');
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), '[brain]', ...a);

export const studio = () => readJSON(path.join(ROOT, 'studio.json'), {});
export function loadMemory() {
  return {
    videos: readJSON(path.join(DATA, 'videos.json'), []),
    vectors: readJSON(path.join(DATA, 'vectors.json'), {}),
    series: readJSON(path.join(DATA, 'series.json'), []),
    chars: readJSON(path.join(DATA, 'characters.json'), { main: {}, extras: {} }),
  };
}

// ---------------------------------------------------------------- small helpers
export const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const days = (a, b) => (new Date(b) - new Date(a)) / 864e5;
const STOP = new Set('the a an and or of in on to is it you your if when every this that town island blocklands with for be are gets get makes make whoever someone anyone their they them his her who what'.split(' '));
const words = (s) => new Set(String(s).toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));
export function overlap(a, b) { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); }
export const cosine = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / (Math.sqrt(x * y) || 1); };
export function worldOf(raw) {
  if (raw.world && WORLDS[raw.world]) return raw.world;
  const places = (raw.beats || []).map(b => b.place);
  for (const [w, def] of Object.entries(WORLDS)) if (w !== 'town' && places.some(p => def.places.includes(p))) return w;
  return 'town';
}
// What a script uses, for memory and cooldowns.
export function describe(raw) {
  const beats = raw.beats || [];
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  return {
    world: worldOf(raw),
    places: uniq(beats.map(b => b.place)),
    effects: uniq(beats.flatMap(b => (b.cast || []).map(c => c.effect)).filter(e => e && e !== 'none')),
    characters: uniq(beats.flatMap(b => [...(b.cast || []).map(c => String(c.id || c).toUpperCase()), ...(b.lines || []).map(l => String(l.who).toUpperCase())])),
    extras: (raw.extras || []).map(e => String(e.id).toUpperCase()),
  };
}

// ---------------------------------------------------------------- 1. plan the slot against the cycle targets
// Picks the tier (proven/fresh/experiment), story format (series/standalone/experimental), world and genre
// that are furthest behind their share of the current 14-day cycle.
export function planSlot(mem, st, now = new Date()) {
  const start = new Date(st.cycleStart || '2026-12-14'), len = st.cycleDays || 14;
  const cycle = Math.max(0, Math.floor(days(start, now) / len));
  const from = new Date(+start + cycle * len * 864e5);
  const inCycle = mem.videos.filter(v => new Date(v.date) >= from && v.reason !== 'Made before Video Generator 3.0');
  const seed = hash(now.toISOString().slice(0, 13));
  const behind = (targets, key, avoid = []) => {
    const keys = Object.keys(targets); const total = keys.reduce((s, k) => s + targets[k], 0) || 1; const n = inCycle.length + 1;
    let best = null, bestGap = -Infinity;
    keys.forEach((k, i) => {
      const have = inCycle.filter(v => v[key] === k).length;
      let gap = targets[k] / total * n - have + ((seed >> i) % 7) / 100;   // tiny tie-breaker
      if (avoid.includes(k)) gap -= 1;
      if (gap > bestGap) { bestGap = gap; best = k; }
    });
    return best;
  };
  const last = mem.videos.slice(-2);
  const plan = { cycle: cycle + 1, cycleFrom: from.toISOString().slice(0, 10), madeThisCycle: inCycle.length };
  plan.tier = behind(st.mix || { proven: 50, fresh: 30, experiment: 20 }, 'tier');
  plan.format = behind(st.formats || { series: 40, standalone: 40, experimental: 20 }, 'format');
  // a running series decides its own world
  const active = mem.series.filter(s => s.status === 'active');
  if (plan.format === 'series') {
    const due = active.sort((a, b) => (a.lastDate || '').localeCompare(b.lastDate || ''))[0];
    if (due) plan.series = { id: due.id, name: due.name, part: due.made.length + 1, of: due.parts, world: due.world, genre: due.genre, recap: due.made.map((m, i) => `Part ${i + 1}: ${m.summary}`).join(' '), premise: due.premise };
    else if (active.length < (st.maxActiveSeries ?? 2)) { const [a, b] = st.seriesLength || [3, 5]; plan.series = { new: true, part: 1, of: a + (seed % (b - a + 1)) }; }
    else plan.format = 'standalone';
  }
  plan.world = plan.series?.world || behind(st.worlds || { town: 100 }, 'world', last.length === 2 && last[0].world === last[1].world ? [last[1].world] : []);
  const cool = mem.videos.slice(-(st.cooldownDays?.genreRepeat ?? 1)).map(v => v.genre);
  plan.genre = plan.series?.genre || (plan.tier === 'proven' && !plan.series ? (cool.includes('comedy') ? behind(st.genres, 'genre', cool) : 'comedy') : behind(st.genres || { comedy: 1 }, 'genre', cool));
  plan.ending = plan.format === 'series' ? (plan.series && plan.series.part >= plan.series.of ? 'end' : 'continued') : plan.format === 'standalone' ? 'end' : (seed % 2 ? 'end' : 'continued');
  // cooldowns: effects and guest characters used too recently
  const recent = (d) => mem.videos.filter(v => days(v.date, now) <= d);
  plan.avoidEffects = [...new Set(recent(st.cooldownDays?.effect ?? 2).flatMap(v => v.effects || []))];
  plan.avoidExtras = [...new Set(recent(st.cooldownDays?.extra ?? 3).flatMap(v => v.extras || []))];
  return plan;
}

const TIER_TEXT = {
  proven: 'PROVEN: use the formula that already works on this channel: one simple, very visual rule; everyday chaos; a clever rescue that uses the rule; a twist that flips it.',
  fresh: 'FRESH: a new kind of rule or situation the channel has not tried, still easy to understand in the first 2 seconds.',
  experiment: 'EXPERIMENT: try something bold: an unusual structure, a POV, a mini-game, a social experiment, a fake documentary, or a rule that affects the whole world at once.',
};
const FORMAT_TEXT = {
  series: 'SERIES episode: a story that continues across parts. Each part still works alone, with a clear mini-ending.',
  standalone: 'STANDALONE: a complete story with a punchline twist. Nothing left hanging.',
  experimental: 'EXPERIMENTAL format: break the usual shape a little (a competition bracket, a mystery to solve, a challenge, a vote) but keep a twist.',
};
const GENRE_TEXT = { comedy: 'comedy', mystery: 'mystery (clues, a culprit, a reveal)', competition: 'competition (a contest, a winner, stakes)', adventure: 'adventure (a quest, a discovery)', survival: 'survival (danger, limited time, teamwork)', social: 'social experiment (how people react to the rule)', horror: 'spooky but kid-friendly (no gore, more funny than scary)' };

// ---------------------------------------------------------------- Gemini
let thinkLow = process.env.GEMINI_THINKING !== 'default';   // low thinking = much faster; dropped if the model refuses it
// Which model does which job: studio.json "models" (ideas / script / review); GEMINI_MODEL overrides all of them.
const modelFor = task => process.env.GEMINI_MODEL || studio().models?.[task] || 'gemini-flash-latest';
async function gemini(prompt, { json = true, temperature = 1, task = 'script' } = {}) {
  const key = process.env.GEMINI_API_KEY; if (!key) throw new Error('no GEMINI_API_KEY');
  const model = modelFor(task);
  let err;
  for (let tries = 1; tries <= 3; tries++) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { ...(json ? { responseMimeType: 'application/json' } : {}), temperature, ...(thinkLow ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) } }) });
      const j = await r.json();
      if (r.status === 400 && thinkLow && /think/i.test(JSON.stringify(j))) { thinkLow = false; log('Model does not take thinkingLevel; using its default'); tries--; continue; }
      if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 300)}`);
      const text = j.candidates[0].content.parts.map(p => p.text || '').join('');
      if (!json) return text;
      const a = text.search(/[[{]/), b = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
      return JSON.parse(text.slice(a, b + 1));
    } catch (e) { err = e; log('Gemini try', tries, 'failed:', e.message); await new Promise(r => setTimeout(r, 3000 * tries)); }
  }
  throw err;
}
export async function embed(texts) {
  const key = process.env.GEMINI_API_KEY; if (!key || !texts.length) return null;
  try {
    const model = process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ requests: texts.map(t => ({ model: `models/${model}`, content: { parts: [{ text: t }] }, taskType: 'SEMANTIC_SIMILARITY', outputDimensionality: 256 })) }) });
    const j = await r.json(); if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 200)}`);
    return j.embeddings.map(e => e.values.map(v => +v.toFixed(5)));
  } catch (e) { log('Embeddings unavailable, using word overlap only:', e.message); return null; }
}
const ideaText = (i) => `${i.rule}. ${i.premise || ''} ${i.twist || ''}`.trim();

// ---------------------------------------------------------------- 2. five ideas → duplicate check → pick
function ideasPrompt(plan, mem, st, hint) {
  const W = WORLDS[plan.world];
  const past = mem.videos.slice(-60).map(v => v.rule);
  const extras = Object.entries(mem.chars.extras || {}).filter(([id]) => !plan.avoidExtras.includes(id)).slice(-12).map(([id, e]) => `${id} (${e.name}: ${e.personality || e.look})`);
  return `You are the head writer of a YouTube Shorts channel of 30 to 55 second blocky 3D cartoon stories. Every story has ONE strange rule and a twist.
Main characters: Milo (narrator; ${mem.chars.main?.MILO?.look || 'a crowned shiba dog in sunglasses'}) and Kai (his best friend; ${mem.chars.main?.KAI?.look || 'purple hoodie, glasses'}).
World for this video: ${W.label}. ${W.about} The hook must start with "${W.hook}".
Plan for this slot:
- ${TIER_TEXT[plan.tier]}
- ${FORMAT_TEXT[plan.format]}${plan.series ? (plan.series.new ? ` This is PART 1 of a NEW ${plan.series.of}-part series: give it a short series name.` : ` This is PART ${plan.series.part} of ${plan.series.of} of the series "${plan.series.name}" (premise: ${plan.series.premise}). Story so far: ${plan.series.recap}`) : ''}
- Genre: ${GENRE_TEXT[plan.genre] || plan.genre}.
- Ending: ${plan.ending === 'end' ? 'a complete ending with a punchline twist' : 'a cliffhanger twist (To be continued)'}.
${plan.avoidEffects.length ? `- Avoid stories built mainly on these visual effects (used in the last days): ${plan.avoidEffects.join(', ')}.` : ''}
${extras.length ? `- Recurring guest characters you MAY bring back by id: ${extras.join('; ')}.` : ''}
${hint ? `- The channel owner suggested: ${JSON.stringify(hint)}` : ''}
Rules already used (never repeat or closely copy these): ${JSON.stringify(past)}
Never name real games, brands, or real people.
Give ${st.ideasPerVideo || 5} DIFFERENT ideas. Reply with ONLY a JSON array of objects:
[{"title": "${W.hook} <rule as a hook>", "rule": "<one sentence>", "premise": "<2 sentences: what happens>", "twist": "<1 sentence>", "seriesName": "<only for a new series>", "visual": "<how the rule LOOKS on screen>", "scores": {"hook": 1-10, "visual": 1-10, "funny": 1-10, "fresh": 1-10}}]`;
}

export async function pickIdea(plan, mem, st, hint) {
  let ideas = await gemini(ideasPrompt(plan, mem, st, hint), { task: 'ideas' });
  if (!Array.isArray(ideas)) ideas = ideas.ideas || [];
  ideas = ideas.filter(i => i && i.rule && i.title).slice(0, 8);
  if (!ideas.length) throw new Error('Gemini gave no ideas');
  const vecs = await embed(ideas.map(ideaText));
  const pastVecs = Object.values(mem.vectors);
  const recent = mem.videos.slice(-80);
  const scored = ideas.map((idea, k) => {
    const words = Math.max(0, ...recent.map(v => overlap(ideaText(idea), `${v.rule}. ${v.premise || ''}`)), ...recent.map(v => overlap(idea.rule, v.rule)));
    const sem = vecs && pastVecs.length ? Math.max(...pastVecs.map(p => cosine(vecs[k], p))) : 0;
    const s = idea.scores || {};
    const quality = ['hook', 'visual', 'funny', 'fresh'].reduce((a, key) => a + Math.max(0, Math.min(10, +s[key] || 5)), 0) / 4;
    const blocked = sem >= (st.similarityBlock ?? .86) || words >= (st.wordOverlapBlock ?? .6) || banned(JSON.stringify(idea), st).length > 0;
    return { idea, vec: vecs?.[k] || null, sem: +sem.toFixed(3), words: +words.toFixed(2), quality: +quality.toFixed(2), score: +(quality - 4 * Math.max(0, sem - .7) - 3 * words).toFixed(2), blocked };
  });
  for (const c of scored) log(`idea ${c.blocked ? 'BLOCKED' : 'ok     '} score ${c.score} (quality ${c.quality}, similar ${c.sem}, words ${c.words}): ${c.idea.title}`);
  const ok = scored.filter(c => !c.blocked).sort((a, b) => b.score - a.score);
  if (!ok.length) throw new Error('every idea was too close to an old video');
  const best = ok[0];
  best.reason = `Picked "${best.idea.title}" out of ${ideas.length} ideas: highest score ${best.score} (hook ${best.idea.scores?.hook ?? '?'}, visual ${best.idea.scores?.visual ?? '?'}, funny ${best.idea.scores?.funny ?? '?'}, fresh ${best.idea.scores?.fresh ?? '?'}); closest old video similarity ${best.sem || best.words}. Slot plan: ${plan.tier} / ${plan.format} / ${plan.world} / ${plan.genre}.`;
  best.others = scored.filter(c => c !== best).map(c => ({ title: c.idea.title, score: c.score, blocked: c.blocked }));
  return best;
}

// ---------------------------------------------------------------- 3. write → review → (rewrite once)
export function banned(text, st) { const t = String(text).toLowerCase(); return (st.bannedWords || []).filter(w => new RegExp(`\\b${w.replace(/[-]/g, '[- ]?')}\\b`).test(t)); }
export function checkScript(raw, plan, st) {
  const ep = normalize(raw), problems = [];
  const spoken = ep.beats.flatMap(b => b.lines.map(l => l.text)).join(' ');
  const n = spoken.split(/\s+/).filter(Boolean).length;
  if (ep.beats.length < 10) problems.push(`only ${ep.beats.length} beats (need 12 to 18)`);
  if (n < 60 || n > 140) problems.push(`${n} spoken words (need 80 to 120)`);
  if (ep.beats[0]?.shot !== 'hook') problems.push('beat 1 must be the "hook" shot');
  if (ep.beats.at(-1)?.shot !== 'twist') problems.push('the last beat must be the "twist" shot');
  const hook = WORLDS[plan.world]?.hook; if (hook && !ep.title.toLowerCase().startsWith(hook.toLowerCase())) problems.push(`the title must start with "${hook}"`);
  const bad = banned(JSON.stringify(raw), st); if (bad.length) problems.push(`remove these names: ${bad.join(', ')}`);
  const wrongPlace = ep.beats.filter(b => !WORLDS[plan.world].places.includes(b.place)).map(b => b.place);
  if (wrongPlace.length) problems.push(`use only these places: ${WORLDS[plan.world].places.join(', ')} (not ${[...new Set(wrongPlace)].join(', ')})`);
  if (!ep.beats.some(b => b.cast.some(c => c.effect !== 'none') || b.prop || b.weather !== 'none')) problems.push('the rule is never shown on screen (use an effect, prop or weather)');
  const unpunct = ep.beats.flatMap(b => b.lines).filter(l => !/[.!?…"')]$/.test(l.text)).map(l => l.text);
  if (unpunct.length) problems.push(`end every line with punctuation: ${unpunct.slice(0, 3).map(t => JSON.stringify(t)).join(', ')}`);
  return problems;
}
const reviewPrompt = (raw) => `You are a strict script editor for a kids' animated YouTube Short. Review this script JSON.
These are INTENTIONAL channel trademarks, never ask to change them: Kai's "Huss... huss... huss..." entrance, the vine-boom reaction, the dramatic zoom, walking around and around someone, Milo being a dog with paws, playful made-up words.
Only list real problems. Check: perfect grammar and punctuation in every line; the first line explains the rule clearly; the rule is shown visually; the problem is solved using the rule; the twist is surprising and uses the rule; every line is short and natural; nothing mean, scary-gory or unsafe; no real games, brands or people.
Reply ONLY with JSON: {"pass": true|false, "score": 1-10, "problems": ["<specific fix>", ...]}
Script: ${JSON.stringify(raw)}`;

export function scrub(raw, st) {
  const bad = (t) => banned(t, st).length > 0;
  if (raw.youtube?.tags) raw.youtube.tags = raw.youtube.tags.filter(t => !bad(t));
  if (raw.keywords) raw.keywords = raw.keywords.filter(t => !bad(t));
  if (raw.youtube?.description) raw.youtube.description = raw.youtube.description.split(/\s+/).filter(w => !(w.startsWith('#') && bad(w.slice(1)))).join(' ');
  return raw;
}
export async function writeEpisode(plan, pick, mem, st) {
  const idea = pick.idea;
  const brief = { ...idea, world: plan.world, genre: plan.genre, ending: plan.ending, series: plan.series ? { ...plan.series, name: plan.series.name || idea.seriesName } : null };
  let raw, problems = [], review = null, reviewed = false;
  for (let round = 1; round <= 3; round++) {
    raw = await gemini(buildPrompt(mem.videos.map(v => v.rule), brief, { world: plan.world, fix: problems, castDb: mem.chars, avoidExtras: plan.avoidExtras }));
    raw.world = plan.world; raw.genre = plan.genre; raw.ending = plan.ending; raw.format = plan.format;
    applyCharacterDb(raw, mem.chars); scrub(raw, st);
    problems = checkScript(raw, plan, st);                 // hard rules: must pass
    if (!problems.length) {
      if (reviewed) break;                                 // the editor gets one rewrite, not endless ones
      try { review = await gemini(reviewPrompt(raw), { temperature: .2, task: 'review' }); } catch (e) { review = { pass: true, score: null, problems: [], note: 'review unavailable: ' + e.message }; }
      reviewed = true;
      if (review.pass !== false || (review.score ?? 10) >= 7) break;
      problems = (review.problems || []).slice(0, 5);
    }
    log(`script round ${round} needs fixes:`, problems.join(' | '));
    if (round === 3) throw new Error('script still failed checks after 3 tries: ' + problems.join('; '));
  }
  if (plan.series) raw.youtube = { ...(raw.youtube || {}), title: `${String(raw.youtube?.title || raw.title).replace(/\s*#shorts\s*$/i, '').slice(0, 70)} (Part ${plan.series.part}) #shorts` };
  return { raw, review };
}
// Recurring extras keep the look, colours and voice they had last time.
export function applyCharacterDb(raw, chars) {
  for (const e of raw.extras || []) {
    const id = String(e.id || '').toUpperCase(), saved = chars.extras?.[id];
    if (saved) Object.assign(e, { name: saved.name, look: saved.look, shirt: saved.shirt, voice: saved.voice, mustache: saved.mustache, glasses: saved.glasses });
  }
  return raw;
}

// ---------------------------------------------------------------- the whole thing
export async function brainWrite(hint) {
  const st = studio(), mem = loadMemory();
  const plan = planSlot(mem, st);
  log('Slot plan:', JSON.stringify(plan));
  const pick = await pickIdea(plan, mem, st, hint);
  log(pick.reason);
  const { raw, review } = await writeEpisode(plan, pick, mem, st);
  log('Script passed checks', review?.score != null ? `(editor score ${review.score}/10)` : '');
  return { raw, source: 'brain', brain: { plan, reason: pick.reason, idea: pick.idea, vector: pick.vec, others: pick.others, review } };
}

// ---------------------------------------------------------------- 4. remember an uploaded video
export function remember(meta, videoId, slot) {
  const st = studio(), mem = loadMemory(), raw = meta.raw || {}, b = meta.brain || {};
  const d = describe(raw), plan = b.plan || {};
  const entry = {
    date: new Date().toISOString().slice(0, 10), videoId, slot: slot || null, title: meta.epTitle, rule: meta.rule,
    premise: b.idea?.premise || meta.rule, world: d.world, genre: raw.genre || plan.genre || 'comedy',
    format: raw.format || plan.format || 'standalone', tier: plan.tier || (meta.source === 'bank' ? 'proven' : 'fresh'),
    series: null, part: null, characters: d.characters, extras: d.extras, places: d.places, effects: d.effects,
    ending: raw.ending || 'continued', source: meta.source, file: meta.file || null, reason: b.reason || `From the ${meta.source}`, stats: null,
  };
  if (plan.series) {
    let s = plan.series.new ? null : mem.series.find(x => x.id === plan.series.id);
    if (!s) { s = { id: 'S' + String(mem.series.length + 1).padStart(2, '0'), name: b.idea?.seriesName || entry.title, world: d.world, genre: entry.genre, premise: b.idea?.premise || entry.rule, parts: plan.series.of, made: [], status: 'active' }; mem.series.push(s); }
    s.made.push({ videoId, title: entry.title, summary: `${b.idea?.premise || entry.rule} ${b.idea?.twist || ''}`.trim() });
    s.lastDate = entry.date; if (s.made.length >= s.parts) s.status = 'done';
    entry.series = s.id; entry.part = s.made.length;
  }
  mem.videos.push(entry);
  if (b.vector) mem.vectors[videoId] = b.vector;
  for (const e of raw.extras || []) {
    const id = String(e.id).toUpperCase(); const prev = mem.chars.extras[id];
    mem.chars.extras[id] = { name: e.name, look: e.look, shirt: e.shirt, voice: e.voice, mustache: !!e.mustache, glasses: !!e.glasses, personality: prev?.personality || e.personality || '', world: d.world, appearances: (prev?.appearances || 0) + 1, lastSeen: entry.date };
  }
  writeJSON(path.join(DATA, 'videos.json'), mem.videos);
  writeJSON(path.join(DATA, 'vectors.json'), mem.vectors);
  writeJSON(path.join(DATA, 'series.json'), mem.series);
  writeJSON(path.join(DATA, 'characters.json'), mem.chars);
  return entry;
}
