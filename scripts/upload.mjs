// Uploads out/episode.mp4 to YouTube as PRIVATE, then records it in episodes/published.json.
// Secrets (GitHub → Settings → Secrets → Actions): YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN.
import fs from 'node:fs';
import path from 'node:path';
import { remember } from '../src/brain.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'out');
const WEEKLY = process.env.UPLOAD_KIND === 'weekly';
const DIR = WEEKLY ? path.join(OUT, 'weekly') : OUT;
const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8'));
const video = path.join(DIR, WEEKLY ? 'weekly.mp4' : 'episode.mp4');
const pubFile = path.join(ROOT, WEEKLY ? 'episodes/weekly.json' : 'episodes/published.json');
const published = fs.existsSync(pubFile) ? JSON.parse(fs.readFileSync(pubFile, 'utf8')) : [];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function record(videoId, status) {
  published.push({ date: new Date().toISOString().slice(0, 10), title: meta.epTitle, rule: meta.rule,
    file: meta.file, source: meta.source, videoId, status, slot: process.env.SLOT || null });
  fs.writeFileSync(pubFile, JSON.stringify(published, null, 1) + '\n');
  if (meta.source !== 'bank' && meta.raw) {   // keep Gemini-written scripts so they can be re-filmed
    const dir = path.join(ROOT, 'episodes/written'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${new Date().toISOString().slice(0, 10)}.json`), JSON.stringify(meta.raw, null, 1));
  }
}

const { YT_CLIENT_ID: id, YT_CLIENT_SECRET: secret, YT_REFRESH_TOKEN: refresh } = process.env;
if (!id || !secret || !refresh) {
  log('No YouTube secrets set: skipping upload. The video is saved as a downloadable file on the run page.');
  process.exit(0);   // not recorded, so the same episode is filmed again once secrets are added
}

const tok = await fetch('https://oauth2.googleapis.com/token', { method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' }) });
const tj = await tok.json();
if (!tok.ok) { console.error('Google sign-in failed:', tj.error, tj.error_description,
  tj.error === 'invalid_grant' ? '\nThe refresh token expired or was revoked. Make a new one (see README, step 4).' : ''); process.exit(1); }
const auth = { authorization: `Bearer ${tj.access_token}` };

// keep tags inside YouTube's 500-character limit (a tag with a space counts 2 extra for its quotes)
{ const keep = []; let n = 0; for (const t of meta.tags || []) { const c = t.length + (t.includes(' ') ? 2 : 0) + (keep.length ? 1 : 0); if (t.length > 30 || n + c > 480) continue; keep.push(t); n += c; } meta.tags = keep; }
const publishAt = process.env.PUBLISH_AT || '';   // optional ISO time: schedule instead of plain private
const body = {
  snippet: { title: meta.title, description: meta.description, tags: meta.tags || [], categoryId: process.env.YT_CATEGORY || '1' },
  status: { privacyStatus: 'private', selfDeclaredMadeForKids: process.env.MADE_FOR_KIDS === 'true',
    containsSyntheticMedia: true, ...(publishAt ? { publishAt } : {}) },
};
const size = fs.statSync(video).size;
const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
  method: 'POST', headers: { ...auth, 'content-type': 'application/json; charset=UTF-8',
    'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(size) }, body: JSON.stringify(body) });
if (!init.ok) { console.error('Upload start failed', init.status, await init.text()); process.exit(1); }
const url = init.headers.get('location');

let res;
for (let tries = 1; ; tries++) {
  let err;
  try {
    res = await fetch(url, { method: 'PUT', headers: { ...auth, 'content-type': 'video/mp4', 'content-length': String(size) },
      body: fs.readFileSync(video) });
    if (res.ok) break;
    err = `${res.status} ${await res.text()}`;
    if (![500, 502, 503, 504].includes(res.status)) { console.error('Upload failed:', err); process.exit(1); }
  } catch (e) { err = e.message; }
  if (tries >= 5) { console.error('Upload failed after 5 tries:', err); process.exit(1); }
  log('Retrying upload...', err); await new Promise(r => setTimeout(r, 5000 * tries));
}
const v = await res.json();
log(`Uploaded as PRIVATE: https://youtu.be/${v.id}  "${meta.title}"`);
fs.writeFileSync(path.join(DIR, 'youtube.txt'), `https://studio.youtube.com/video/${v.id}/edit\n`);
record(v.id, 'private');
if (!WEEKLY) { const m = remember(meta, v.id, process.env.SLOT); log(`Remembered in creative memory: ${m.world} / ${m.genre} / ${m.format}${m.series ? ` (series ${m.series} part ${m.part})` : ''}`); }
