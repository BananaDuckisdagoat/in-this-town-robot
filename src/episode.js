// Episode format, validation and timing.
import { SHOT_TYPES, PLACES, MOODS, EFFECTS } from './shots.js';
import { PROP_NAMES, SKY_NAMES } from './world.js';
import { CUE_NAMES, SFX_NAMES } from './audio.js';

export const MAIN = ['MILO', 'KAI', 'MAYOR', 'MOM', 'TOWN'];
export const VOICES = { MILO: ['am_michael', 1.0], KAI: ['am_puck', 1.06], MAYOR: ['bm_george', 1.0], MOM: ['af_heart', 1.0], TOWN: ['af_bella', 1.05] };
const MALE = ['am_echo', 'am_liam', 'bm_lewis', 'am_adam'], FEMALE = ['af_sky', 'bf_emma', 'af_nicole'];
export function voiceFor(who, ep) {
  if (VOICES[who]) return VOICES[who];
  const i = (ep.extras || []).findIndex(e => e.id === who);
  const e = ep.extras && ep.extras[i];
  if (e) return [(e.voice === 'female' ? FEMALE : MALE)[i % 3], 1.0];
  return ['af_nicole', 1.05];
}
export const NAME_COLORS = { MILO: '#3ef7ff', KAI: '#c9a7ff', MAYOR: '#ffc830', MOM: '#ff6fa8', TOWN: '#d0d0d0' };
export function displayName(who, ep) {
  const e = (ep.extras || []).find(x => x.id === who);
  if (e) return (e.name || who).toUpperCase();
  return who === 'TOWN' ? 'TOWNSPEOPLE' : who;
}

const MIN_DUR = { hook: 3.2, wide: 3, talk: 2, run_in: 3, walk: 2.6, crowd: 2, reveal: 2.4, react: 2, zoom3: 2.4, disaster: 2.6, hero: 2.6, sunset: 3.5, indoor: 2.6, prop: 2.4, twist: 4.6 };
const DEFAULT_CUE = { hook: 'intro', disaster: 'storm', hero: 'hero', sunset: 'warm', twist: 'twist', reveal: 'magic', zoom3: 'scary' };
const pick = (v, list, d) => list.includes(v) ? v : d;
const clean = (s, n = 160) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

// Make whatever came back from Claude (or the editor) safe and complete.
export function normalize(raw) {
  const ep = { title: clean(raw.title, 90) || 'In this town...', rule: clean(raw.rule, 140), extras: [], beats: [], ending: raw.ending === 'end' ? 'end' : 'continued', genre: ['competition', 'mystery', 'comedy', 'horror', 'survival', 'adventure', 'social'].includes(raw.genre) ? raw.genre : null, world: clean(raw.world, 20) || null };
  ep.youtube = { title: clean(raw.youtube?.title || raw.title, 95), description: clean(raw.youtube?.description, 600), tags: (raw.youtube?.tags || []).map(t => clean(t, 30)).filter(Boolean).slice(0, 12) };
  ep.keywords = (raw.keywords || []).map(k => clean(k, 20).toUpperCase()).filter(Boolean).slice(0, 16);
  for (const e of (raw.extras || []).slice(0, 3)) {
    const id = clean(e.id, 12).toUpperCase().replace(/[^A-Z_]/g, ''); if (!id || MAIN.includes(id)) continue;
    ep.extras.push({ id, name: clean(e.name, 20) || id, look: clean(e.look, 10), shirt: clean(e.shirt, 7), voice: e.voice === 'female' ? 'female' : 'male', mustache: !!e.mustache, glasses: !!e.glasses });
  }
  const ids = new Set([...MAIN, ...ep.extras.map(e => e.id)]);
  for (const b of (raw.beats || []).slice(0, 24)) {
    const shot = pick(b.shot, SHOT_TYPES, 'talk');
    const beat = {
      shot, place: pick(b.place, PLACES, 'street'), sky: pick(b.sky, SKY_NAMES, 'day'), weather: pick(b.weather, ['none', 'rain', 'snow', 'storm'], 'none'),
      music: pick(b.music, CUE_NAMES, DEFAULT_CUE[shot] || 'town'), fx: (b.fx || []).filter(f => ['circle', 'whoosh', 'flash'].includes(f)),
      sfx: (b.sfx || []).filter(s => SFX_NAMES.includes(s.name || s)).map(s => ({ name: s.name || s, at: +s.at || 0 })).slice(0, 4),
      prop: b.prop && PROP_NAMES.includes(b.prop.name) ? { name: b.prop.name, size: Math.max(.3, Math.min(4, +b.prop.size || 1)) } : null,
      cast: [], lines: [],
    };
    if (beat.place === 'home') beat.sky = 'indoor';
    if (beat.place === 'mine') beat.sky = 'cave';
    if (beat.sky === 'cave' && beat.place !== 'mine') beat.sky = 'night';
    if (beat.place !== 'home' && beat.sky === 'indoor') beat.sky = 'day';
    for (const c of (b.cast || []).slice(0, 4)) {
      const id = clean(c.id || c, 12).toUpperCase(); if (!ids.has(id) || id === 'TOWN' || beat.cast.some(x => x.id === id)) continue;
      const num = (v, d) => { const n = +v; return isFinite(n) && v !== null && v !== undefined && v !== '' ? Math.max(.2, Math.min(4, n)) : d; };
      beat.cast.push({ id, size: num(c.size, 1), sizeTo: c.sizeTo != null ? num(c.sizeTo, null) : null, mood: pick(c.mood, MOODS, 'smile'), effect: pick(c.effect, EFFECTS, 'none'), color: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : null, at: c.at != null && isFinite(+c.at) ? Math.max(0, +c.at) : null });
    }
    for (const l of (b.lines || []).slice(0, 4)) {
      const who = clean(l.who, 12).toUpperCase(); const text = clean(l.text, 140);
      if (!text || !ids.has(who)) continue; beat.lines.push({ who, text });
    }
    if (!beat.cast.length && shot !== 'crowd' && shot !== 'disaster') beat.cast.push({ id: 'MILO', size: 1, sizeTo: null, mood: 'smile', effect: 'none', color: null, at: null });
    if (!beat.cast.length) beat.cast.push({ id: 'MILO', size: 1, sizeTo: null, mood: 'shock', effect: 'none', color: null, at: null });
    ep.beats.push(beat);
  }
  if (!ep.beats.length) throw new Error('The script had no usable scenes.');
  if (ep.beats[ep.beats.length - 1].shot !== 'twist') ep.beats[ep.beats.length - 1].shot = 'twist';
  return ep;
}

// After voices exist: place lines inside beats, set beat durations, global starts.
export function timeline(ep, voiceDur) {
  let t = 0;
  ep.beats.forEach((b, bi) => {
    let at = b.shot === 'hook' ? .55 : .25;
    for (const [li, l] of b.lines.entries()) { l.key = bi + '_' + li; l.dur = voiceDur(l.key); l.st = at; at += l.dur + .22; }
    const tail = b.shot === 'twist' ? 2.2 : .4;
    b.dur = Math.max(MIN_DUR[b.shot] || 2.2, at - .22 + tail);
    // effect timing defaults: after the first line, or 40% in
    for (const c of b.cast) if (c.at == null) c.at = b.lines.length ? Math.min(b.dur - .8, b.lines[0].st + b.lines[0].dur * .6) : b.dur * .4;
    if (b.shot === 'react') b.boomAt = b.lines.length ? Math.max(.4, b.lines[0].st + b.lines[0].dur + .05) : .8;
    if (b.shot === 'zoom3') b.zoomAt = b.lines.length ? Math.max(.3, b.lines[b.lines.length - 1].st + b.lines[b.lines.length - 1].dur) : .6;
    if (b.shot === 'react' || b.shot === 'zoom3') b.dur = Math.max(b.dur, (b.boomAt || b.zoomAt) + 1.3);
    b.start = t; t += b.dur;
  });
  ep.total = t;
  return t;
}

// ------------------------------------------------------------------ the approved episode, as data
export const PRESETS = [
  {
    title: 'In this town, every lie makes you shrink',
    rule: 'Every lie you tell makes you shrink.',
    youtube: { title: 'In this town, every lie makes you shrink 😳 #shorts', description: 'Milo has never told a lie... so he is HUGE. Then the storm came. Watch till the end! #inthistown #animation #shorts', tags: ['in this town', 'animation', 'shorts', 'story'] },
    extras: [],
    keywords: ['LIE', 'SHRINK', 'HUGE', 'HAIRCUT', 'STORM', 'HELP', 'MAYOR', 'NOTHING', 'LIED', 'GROW', 'NORMAL', 'FRIEND', 'MUG', 'CARPET', 'SMALL', 'HOP'],
    beats: [
      { shot: 'hook', place: 'street', sky: 'day', music: 'intro', cast: [{ id: 'MILO', size: 3 }], lines: [{ who: 'MILO', text: 'In this town, every lie you tell makes you shrink.' }] },
      { shot: 'wide', place: 'street', sky: 'day', music: 'town', fx: ['circle'], cast: [{ id: 'MILO', size: 3, mood: 'grin' }], lines: [{ who: 'MILO', text: "I've never told one. So yeah... I'm kind of huge." }] },
      { shot: 'run_in', place: 'street', sky: 'day', music: 'town', cast: [{ id: 'MILO', size: 3 }, { id: 'KAI', mood: 'determined' }], lines: [{ who: 'KAI', text: 'Huss... huss... huss...' }, { who: 'KAI', text: 'Milo! I love your new haircut!' }] },
      { shot: 'react', place: 'street', sky: 'day', music: 'town', cast: [{ id: 'KAI', size: 1, sizeTo: .8, effect: 'pop', mood: 'shock', at: .3 }], lines: [{ who: 'KAI', text: 'Okay. I hate it.' }] },
      { shot: 'indoor', place: 'home', music: 'town', cast: [{ id: 'MOM', size: .42 }], prop: { name: 'cake', size: .6 }, lines: [{ who: 'MILO', text: 'My mom is the size of a coffee mug.' }, { who: 'MOM', text: 'Hi, sweetie!' }] },
      { shot: 'wide', place: 'street', sky: 'day', music: 'town', cast: [{ id: 'MAYOR', size: .35, mood: 'worried' }], lines: [{ who: 'MILO', text: 'And we lost the mayor in the carpet.' }] },
      { shot: 'disaster', place: 'street', sky: 'storm', weather: 'storm', music: 'storm', cast: [{ id: 'MILO', size: 3, mood: 'worried' }], lines: [{ who: 'MILO', text: 'Then, the storm came.' }] },
      { shot: 'crowd', place: 'flood', sky: 'storm', weather: 'rain', music: 'storm', cast: [{ id: 'MAYOR', size: .4, mood: 'scared' }], lines: [{ who: 'TOWN', text: 'Help!' }, { who: 'TOWN', text: 'Help us!' }] },
      { shot: 'talk', place: 'flood', sky: 'storm', weather: 'rain', music: 'storm', cast: [{ id: 'KAI', mood: 'scared' }], lines: [{ who: 'KAI', text: "They're too small! They'll never make it!" }] },
      { shot: 'zoom3', place: 'flood', sky: 'storm', weather: 'rain', music: 'scary', cast: [{ id: 'MILO', size: 3, mood: 'determined' }], lines: [{ who: 'MILO', text: 'Kai. Hop on.' }] },
      { shot: 'hero', place: 'flood', sky: 'storm', weather: 'rain', music: 'hero', cast: [{ id: 'MILO', size: 3, mood: 'determined' }, { id: 'KAI', mood: 'determined' }], lines: [{ who: 'KAI', text: 'Left! Two on the bakery roof!' }, { who: 'KAI', text: 'Hang on, I got the mayor!' }] },
      { shot: 'talk', place: 'street', sky: 'day', music: 'hero', cast: [{ id: 'MAYOR', mood: 'grin' }, { id: 'MILO', size: 1.4 }], lines: [{ who: 'MAYOR', text: 'How can we ever repay you?' }, { who: 'MILO', text: "Don't worry. It was nothing." }] },
      { shot: 'react', place: 'street', sky: 'day', music: 'magic', cast: [{ id: 'KAI', mood: 'shock' }], lines: [{ who: 'KAI', text: 'Dude, you just lied!' }] },
      { shot: 'reveal', place: 'street', sky: 'day', music: 'magic', cast: [{ id: 'MILO', size: 3, sizeTo: 1, effect: 'shrink', mood: 'smirk', at: .2 }], lines: [{ who: 'MILO', text: 'Worth it.' }] },
      { shot: 'sunset', place: 'hill', sky: 'sunset', music: 'warm', cast: [{ id: 'MILO' }, { id: 'KAI' }], lines: [{ who: 'MILO', text: 'Huh. So this is what normal feels like.' }, { who: 'KAI', text: "Honestly? You're my best friend." }] },
      { shot: 'twist', place: 'hill', sky: 'sunset', music: 'twist', cast: [{ id: 'KAI', size: 1, sizeTo: 2.6, effect: 'grow', mood: 'shock', at: .4 }, { id: 'MILO', mood: 'shock' }], lines: [{ who: 'MILO', text: 'Uh... Kai?' }, { who: 'MILO', text: 'Wait... the truth makes you grow?!' }] },
    ],
  },
  {"title": "In this town, every laugh makes you float", "rule": "Every time you laugh, you float into the sky.", "keywords": ["LAUGH", "FLOAT", "JOKES", "SERIOUS", "SKY", "FUNNY", "STUCK", "CEILING", "WIND", "TICKLE", "GRAVITY"], "youtube": {"title": "In this town, every laugh makes you float 🎈 #shorts", "description": "In Milo's town, one laugh sends you flying. So why is everyone so serious? Watch till the end! #inthistown #animation #shorts", "tags": ["in this town", "animation", "shorts", "story"]}, "extras": [{"id": "CLOWN", "name": "Mr. Giggles", "look": "bald", "shirt": "#e74c3c", "voice": "male"}], "beats": [{"shot": "hook", "place": "street", "sky": "day", "music": "intro", "cast": [{"id": "MILO", "mood": "determined"}], "lines": [{"who": "MILO", "text": "In this town, every time you laugh, you float."}]}, {"shot": "wide", "place": "street", "sky": "day", "music": "town", "fx": ["circle"], "cast": [{"id": "MILO", "mood": "smirk"}], "lines": [{"who": "MILO", "text": "That's why everyone here is so serious."}]}, {"shot": "crowd", "place": "street", "sky": "day", "music": "town", "cast": [{"id": "MILO", "mood": "worried"}], "lines": [{"who": "TOWN", "text": "No jokes. No jokes. No jokes."}]}, {"shot": "run_in", "place": "street", "sky": "day", "music": "town", "cast": [{"id": "MILO"}, {"id": "KAI", "mood": "grin"}], "lines": [{"who": "KAI", "text": "Huss... huss... huss..."}, {"who": "KAI", "text": "Milo! Why did the cookie cry?"}]}, {"shot": "react", "place": "street", "sky": "day", "music": "town", "cast": [{"id": "MILO", "mood": "shock"}], "lines": [{"who": "KAI", "text": "Its mom was a wafer so long!"}]}, {"shot": "reveal", "place": "street", "sky": "day", "music": "magic", "cast": [{"id": "MILO", "mood": "laugh", "effect": "float"}], "lines": [{"who": "MILO", "text": "Kai, no! Not the cookie joke!"}]}, {"shot": "indoor", "place": "home", "music": "town", "cast": [{"id": "MOM", "mood": "laugh", "effect": "float", "at": 1.2}], "prop": {"name": "tv", "size": 1}, "lines": [{"who": "MILO", "text": "Mom watched one funny video."}, {"who": "MOM", "text": "I'm stuck on the ceiling again!"}]}, {"shot": "talk", "place": "street", "sky": "day", "music": "town", "cast": [{"id": "MAYOR", "mood": "angry"}, {"id": "KAI", "mood": "worried"}], "lines": [{"who": "MAYOR", "text": "Laughing is now against the rules!"}]}, {"shot": "disaster", "place": "street", "sky": "storm", "weather": "storm", "music": "storm", "cast": [{"id": "MILO", "mood": "scared"}], "lines": [{"who": "MILO", "text": "Then a giant storm rolled in."}]}, {"shot": "crowd", "place": "flood", "sky": "storm", "weather": "rain", "music": "storm", "cast": [{"id": "MAYOR", "size": 0.8, "mood": "scared"}], "lines": [{"who": "TOWN", "text": "The water is rising! Help!"}]}, {"shot": "zoom3", "place": "flood", "sky": "storm", "weather": "rain", "music": "scary", "cast": [{"id": "MILO", "mood": "determined"}], "lines": [{"who": "MILO", "text": "Everyone, listen. We need jokes."}]}, {"shot": "prop", "place": "flood", "sky": "storm", "weather": "rain", "music": "hero", "prop": {"name": "robot", "size": 1.2}, "cast": [{"id": "KAI", "mood": "grin"}, {"id": "CLOWN", "mood": "laugh", "effect": "float"}], "lines": [{"who": "KAI", "text": "Why did the robot go on vacation?"}, {"who": "CLOWN", "text": "To recharge his batteries!"}]}, {"shot": "hero", "place": "flood", "sky": "storm", "weather": "rain", "music": "hero", "cast": [{"id": "MILO", "mood": "laugh", "effect": "float"}, {"id": "KAI", "mood": "laugh"}], "lines": [{"who": "MILO", "text": "Laugh, everybody! Float above the water!"}]}, {"shot": "crowd", "place": "street", "sky": "day", "music": "resolve", "cast": [{"id": "MILO", "mood": "grin"}], "lines": [{"who": "TOWN", "text": "Hooray! The jokes saved us!"}]}, {"shot": "sunset", "place": "hill", "sky": "sunset", "music": "warm", "cast": [{"id": "MILO"}, {"id": "KAI"}], "lines": [{"who": "KAI", "text": "See? Being funny is a superpower."}, {"who": "MILO", "text": "Okay. That was a good one."}]}, {"shot": "twist", "place": "hill", "sky": "sunset", "music": "twist", "cast": [{"id": "MAYOR", "mood": "shock", "effect": "float", "at": 1.4}, {"id": "MILO", "mood": "shock"}], "lines": [{"who": "MAYOR", "text": "Ha... ha... ha... Oh no."}, {"who": "MILO", "text": "Wait... who's going to catch the mayor?!"}]}]},
];
