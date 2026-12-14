// Make today's episode: pick or write a script, record voices, mix audio, film frames, encode MP4.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { render, W, H } from '../src/engine.js';
import { renderBeat } from '../src/shots.js';
import { normalize, timeline, voiceFor } from '../src/episode.js';
import { mix, envelope, SR } from '../src/audio.js';
import { buildCaptions, drawCaptions } from '../src/captions.js';
import { loadTTS, speak } from '../src/tts-node.js';
import { buildPrompt, WORLDS } from '../src/prompt.js';
import { brainWrite, studio, worldOf } from '../src/brain.js';
import { runQC } from './qc.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'out'); fs.mkdirSync(OUT, { recursive: true });
const MODEL = process.env.KOKORO_MODEL || path.join(ROOT, 'models/kokoro-v1.0.int8.onnx');
const VOICES = process.env.KOKORO_VOICES || path.join(ROOT, 'models/voices-v1.0.bin');
const pubFile = path.join(ROOT, 'episodes/published.json');
const published = fs.existsSync(pubFile) ? JSON.parse(fs.readFileSync(pubFile, 'utf8')) : [];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function writeWithGemini() {
  const key = process.env.GEMINI_API_KEY; if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const prompt = buildPrompt(published.map(p => p.rule || p.title), process.env.EPISODE_IDEA || '');
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 1 } }) });
      const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300));
      const text = j.candidates[0].content.parts.map(p => p.text || '').join('');
      const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); normalize(raw);
      log('Gemini wrote:', raw.title); return { raw, source: 'gemini' };
    } catch (e) { log('Gemini attempt', attempt, 'failed:', e.message); }
  }
  return null;
}
function fromBank(only) {
  const dir = path.join(ROOT, 'episodes/bank'); const used = new Set(published.map(p => p.file));
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort();
  const want = process.env.EPISODE_FILE;
  const f = want ? files.find(x => x === want || x.startsWith(want))
    : only ? only.map(q => files.find(x => x.startsWith(q) && !used.has(x))).find(Boolean) : files.find(x => !used.has(x));
  if (!f) return null;
  return { raw: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), source: 'bank', file: f };
}
async function fromBrain() {
  if (!process.env.GEMINI_API_KEY || process.env.BRAIN === '0') return null;
  try { return await brainWrite(process.env.EPISODE_IDEA || ''); } catch (e) { log('Brain failed:', e.message); return null; }
}

// Order: a bank file you asked for → the studio queue (studio.json) → the 3.0 brain → any unused bank file → plain Gemini.
const st = studio();
const pick = (process.env.EPISODE_FILE && fromBank()) || (process.env.FORCE_BRAIN !== '1' && fromBank(st.queue || [])) || (process.env.USE_BANK_FIRST === '1' && fromBank())
  || await fromBrain() || fromBank() || await writeWithGemini();
if (!pick) { log('No episode left in the bank and no GEMINI_API_KEY. Add episodes to episodes/bank.'); process.exit(2); }
const ep = normalize(pick.raw);
ep.world = worldOf(pick.raw); if (!ep.genre && pick.raw.genre) ep.genre = pick.raw.genre;
log('Episode:', ep.title, `(${pick.source})`);

await loadTTS(MODEL, VOICES);
const voices = {}; const lines = []; ep.beats.forEach((b, bi) => b.lines.forEach((l, li) => lines.push([bi + '_' + li, l])));
for (const [k, l] of lines) { const [v, sp] = voiceFor(l.who, ep); voices[k] = await speak(l.text, v, sp); }
timeline(ep, k => voices[k].length / 24000);
log(`Voices: ${lines.length} lines, ${ep.total.toFixed(1)} s`);
const envs = {}; for (const k in voices) envs[k] = envelope(voices[k]);
const [L, R] = mix(ep, voices);
const wav = path.join(OUT, 'mix.wav'); writeWav(wav, L, R);
log('Audio mixed');

GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/Anton-Regular.ttf'), 'Anton');
const spans = buildCaptions(ep, ep.keywords);
const mouth = (who, tg) => { for (const b of ep.beats) for (const l of b.lines) { if (l.who !== who) continue; const a = b.start + l.st; if (tg >= a && tg < a + l.dur) { const e = envs[l.key]; return e[Math.min(e.length - 1, Math.floor((tg - a) * 30))] || 0; } } return 0; };
const mp4 = path.join(OUT, 'episode.mp4'), rawMp4 = path.join(OUT, 'raw.mp4');
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '30', '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-af', 'alimiter=limit=0.75:level=false', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', rawMp4], { stdio: ['pipe', 'inherit', 'inherit'] });
const canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
const frames = Math.ceil(ep.total * 30); let bi = 0;
for (let f = 0; f < frames; f++) {
  const tg = f / 30; while (bi < ep.beats.length - 1 && tg >= ep.beats[bi].start + ep.beats[bi].dur) bi++;
  const b = ep.beats[bi], t = tg - b.start;
  renderBeat(ctx, b, t, { tg, ep, mouth }, render);
  if (!(b.shot === 'twist' && t > b.dur - .75)) drawCaptions(ctx, spans, tg);
  const px = ctx.getImageData(0, 0, W, H).data;
  if (!ff.stdin.write(Buffer.from(px.buffer, px.byteOffset, px.length))) await new Promise(r => ff.stdin.once('drain', r));
  if (f % 300 === 0) log(`Filming ${f}/${frames}`);
}
ff.stdin.end(); await new Promise((r, j) => ff.on('close', c => c === 0 ? r() : j(new Error('ffmpeg failed ' + c))));
// Channel branding: corner badge from 0.8 s, then a 3-second Subscribe end card (brand/*.png; BRAND=0 turns it off).
const badge = path.join(ROOT, 'brand/badge.png'), endcard = path.join(ROOT, 'brand/endcard.png');
let brandSec = 0;
if (process.env.BRAND !== '0' && fs.existsSync(badge) && fs.existsSync(endcard)) {
  log('Adding channel badge and end card');
  const fb = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', rawMp4, '-i', badge, '-loop', '1', '-t', '3', '-i', endcard, '-f', 'lavfi', '-t', '3', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', "[0:v][1:v]overlay=40:40:enable='gte(t,0.8)'[v0];[2:v]fps=30,format=yuv420p,zoompan=z='min(1.0+0.0015*on,1.12)':d=1:s=1080x1920:fps=30,fade=t=in:st=0:d=0.25[v1];[v0][0:a][v1][3:a]concat=n=2:v=1:a=1[v][a0];[a0]alimiter=limit=0.75:level=false[a]",
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
  await new Promise((r, j) => fb.on('close', c => c === 0 ? r() : j(new Error('ffmpeg branding failed ' + c))));
  brandSec = 3;
} else fs.renameSync(rawMp4, mp4);
const yt = ep.youtube;
const WORLD_TAGS = { town: ['weird town', 'town rules'], storm_island: ['battle royale animation', 'storm island', 'gaming animation', 'island story', 'last one standing'], blocklands: ['blocky survival', 'blocklands', 'block world', 'gaming animation', 'cave story'] }[ep.world] || [];
const BASE_TAGS = [...WORLD_TAGS, 'in this town', 'in this town shorts', 'in this town meme', 'animation', 'animated story', 'animated shorts',
  'cartoon', 'funny animation', 'funny shorts', 'story time', 'storytime', 'shorts', 'milo and kai', 'twist ending', 'plot twist',
  'what if', '3d animation', 'blocky animation', 'comedy', 'meme', 'viral shorts', 'weird town', 'superpower'];
const kw = (ep.keywords || []).map(k => String(k).toLowerCase()).filter(k => k.length > 2);
// YouTube counts a tag with a space as if it had quotes around it, and allows 500 characters in all.
const tagChars = (a) => a.reduce((n, t) => n + t.length + (t.includes(' ') ? 2 : 0), 0) + Math.max(0, a.length - 1);
const tags = [];
for (const t of [...yt.tags, ...kw.slice(0, 4).map(k => `${{ storm_island: 'storm island', blocklands: 'blocklands' }[ep.world] || 'in this town'} ${k}`), ...BASE_TAGS, ...kw]) {
  const x = t.toLowerCase().replace(/[<>",#]/g, '').trim();
  if (x && x.length <= 30 && !tags.includes(x) && tagChars([...tags, x]) <= 470) tags.push(x);
}
const hashtags = ['shorts', { storm_island: 'stormisland', blocklands: 'blocklands' }[ep.world] || 'inthistown', 'animation', 'funny', 'plottwist', 'storytime', ...kw.slice(0, 2)].map(t => '#' + t.replace(/\s+/g, ''));
const FOOTER = { storm_island: 'A new story every day! On Storm Island, every match has a strange new rule, and Milo and Kai always find out the hard way. Subscribe so you never miss what happens next. ⛈️',
  blocklands: 'A new story every day! In Blocklands, every day has a strange new rule, and Milo and Kai always find out the hard way. Subscribe so you never miss what happens next. ⛏️' }[ep.world]
  || 'A new episode every day! In this town, every day has a strange new rule, and Milo and Kai always find out the hard way. Subscribe so you never miss what happens next. 🏘️';
const meta = { title: (yt.title || ep.title).slice(0, 100), description: ((yt.description || ep.rule).replace(/\s*#\S+/g, '').trim() + '\n\n' + FOOTER + '\n\n' + hashtags.join(' ')).slice(0, 4900), tags, rule: ep.rule, epTitle: ep.title, source: pick.source, file: pick.file || null, raw: pick.raw, world: ep.world, genre: ep.genre, brain: pick.brain || null, seconds: +(ep.total + brandSec).toFixed(1), branded: brandSec };
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
// Quality control before anything is uploaded: length, loudness, black screens, frozen picture, banned names.
const qc = await runQC(mp4, meta, st.qc || {}, st.bannedWords || []);
fs.writeFileSync(path.join(OUT, 'qc.json'), JSON.stringify(qc, null, 2));
for (const c of qc.checks) log(`QC ${c.ok ? 'pass' : 'FAIL'}: ${c.name}: ${c.detail}`);
if (!qc.ok) { log('Quality check failed, so this video will NOT be uploaded.'); process.exit(3); }
log('Done:', mp4, fs.statSync(mp4).size, 'bytes');

function writeWav(p, L, R) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4); buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4); }
  fs.writeFileSync(p, buf);
}
