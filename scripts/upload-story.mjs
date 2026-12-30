// Uploads one part of a story episode (story/<episode>/upload.json) to YouTube as PRIVATE.
// The video must match the sha256 in the list, so only the checked file can go up.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const { LIST, PART, YT_CLIENT_ID: id, YT_CLIENT_SECRET: secret, YT_REFRESH_TOKEN: refresh } = process.env;
const die = (...a) => { console.error(...a); process.exit(1); };
const v = JSON.parse(fs.readFileSync(LIST, 'utf8')).parts.find(p => p.part === Number(PART));
if (!v) die('No part', PART, 'in', LIST);
if (v.videoId) { console.log('Already on YouTube:', v.videoId); process.exit(0); }
if (!id || !secret || !refresh) die('The YouTube secrets are not set.');

const video = fs.readFileSync(path.join(path.dirname(LIST), v.file));
const sha = crypto.createHash('sha256').update(video).digest('hex');
if (sha !== v.sha256) die('The video file is not the checked one:', sha);
if (process.env.CHECK_ONLY) { console.log('File OK', v.title, video.length); process.exit(0); }

const tok = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' }) });
const tj = await tok.json();
if (!tok.ok) die('Google sign-in failed:', tj.error, tj.error_description);
const auth = { authorization: `Bearer ${tj.access_token}` };

const body = { snippet: { title: v.title, description: v.description, tags: v.tags, categoryId: '1' },
  status: { privacyStatus: 'private', selfDeclaredMadeForKids: process.env.MADE_FOR_KIDS === 'true', containsSyntheticMedia: true } };
const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST',
  headers: { ...auth, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(video.length) }, body: JSON.stringify(body) });
if (!init.ok) die('Upload start failed', init.status, await init.text());
const url = init.headers.get('location');
for (let tries = 1; ; tries++) {
  let err;
  try {
    const r = await fetch(url, { method: 'PUT', headers: { ...auth, 'content-type': 'video/mp4' }, body: video });
    if (r.ok) { const j = await r.json(); console.log(`::notice title=Part ${PART}::videoId=${j.id} status=${j.status?.privacyStatus}`); break; }
    err = `${r.status} ${await r.text()}`; if (r.status < 500) die('Upload failed:', err);
  } catch (e) { err = e.message; }
  if (tries >= 5) die('Upload failed after 5 tries:', err);
  console.log('Retrying upload...', err); await new Promise(r => setTimeout(r, 5000 * tries));
}
