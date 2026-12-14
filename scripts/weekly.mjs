// Builds the Sunday compilation: every Short from the past week, side by side on a 16:9 frame with a
// blurred background, an intro card, and YouTube chapters. Input: one folder per Short in IN_DIR
// (each holding episode.mp4 + meta.json, oldest first). Output: out/weekly/weekly.mp4 + meta.json.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const IN = path.resolve(process.env.IN_DIR || path.join(ROOT, 'weekly-in'));
const OUT = path.join(ROOT, 'out/weekly'); fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
const dur = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim();
GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/Anton-Regular.ttf'), 'Anton');

const pubFile = path.join(ROOT, 'episodes/published.json');
const published = fs.existsSync(pubFile) ? JSON.parse(fs.readFileSync(pubFile, 'utf8')) : [];
const eps = fs.readdirSync(IN).sort().map(d => path.join(IN, d))
  .map(d => { const mp4 = path.join(d, 'episode.mp4'), m = path.join(d, 'meta.json');
    return fs.existsSync(mp4) && fs.existsSync(m) ? { mp4, meta: JSON.parse(fs.readFileSync(m, 'utf8')) } : null; })
  .filter(Boolean)
  // only Shorts that really went to YouTube, each once
  .filter(e => e.meta.source !== 'bank' || published.some(p => p.file === e.meta.file && p.videoId))
  .filter((e, i, a) => a.findIndex(x => x.meta.epTitle === e.meta.epTitle) === i);
if (eps.length < 2) { log(`Only ${eps.length} episode(s) found: no compilation this week.`); process.exit(0); }
log(`${eps.length} episodes this week`);

const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
const end = new Date(), start = new Date(Date.now() - 6 * 864e5);
const range = `${fmt(start)}–${fmt(end)}`;

// Intro card (3 s)
const W = 1920, H = 1080, c = createCanvas(W, H), g = c.getContext('2d');
const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#3aa0ff'); grad.addColorStop(1, '#ff8a3d');
g.fillStyle = grad; g.fillRect(0, 0, W, H);
g.textAlign = 'center'; g.lineJoin = 'round';
const big = (t, y, size, fill) => { g.font = `${size}px Anton`; g.lineWidth = size / 7; g.strokeStyle = '#111';
  g.strokeText(t, W / 2, y); g.fillStyle = fill; g.fillText(t, W / 2, y); };
big('THIS WEEK', 360, 150, '#ffffff');
big('IN THIS TOWN', 560, 210, '#ffd23f');
big(`${eps.length} STORIES · ${range.toUpperCase()}`, 740, 90, '#ffffff');
big('WATCH TILL THE END OF EACH ONE!', 900, 60, '#3ef7ff');
fs.writeFileSync(path.join(OUT, 'intro.png'), c.toBuffer('image/png'));

const ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'];
const parts = [];
ff(['-loop', '1', '-t', '3', '-i', path.join(OUT, 'intro.png'), '-f', 'lavfi', '-t', '3', '-i', 'anullsrc=r=48000:cl=stereo',
  ...ENC, '-shortest', path.join(OUT, 'p000.mp4')]);
parts.push(path.join(OUT, 'p000.mp4'));

const chapters = [{ t: 0, name: 'Intro' }]; let t = dur(parts[0]);
eps.forEach((e, i) => {
  const p = path.join(OUT, `p${String(i + 1).padStart(3, '0')}.mp4`);
  log(`Widescreen ${i + 1}/${eps.length}: ${e.meta.epTitle}`);
  const keep = e.meta.branded ? ['-t', String(dur(e.mp4) - e.meta.branded)] : [];   // drop each Short's end card
  ff([...keep, '-i', e.mp4, '-filter_complex',
    '[0:v]split[a][b];[a]scale=1920:-2,crop=1920:1080,boxblur=30:3,eq=brightness=-0.12[bg];' +
    '[b]scale=-2:1080[fg];[bg][fg]overlay=(W-w)/2:0,fade=t=in:st=0:d=0.3[v];[0:a]afade=t=in:st=0:d=0.2[a2]',
    '-map', '[v]', '-map', '[a2]', ...ENC, p]);
  chapters.push({ t, name: e.meta.epTitle || `Episode ${i + 1}` }); t += dur(p); parts.push(p);
});

fs.writeFileSync(path.join(OUT, 'list.txt'), parts.map(p => `file '${p}'`).join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', path.join(OUT, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', path.join(OUT, 'weekly.mp4')]);

const ts = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const kw = [...new Set(eps.flatMap(e => (e.meta.tags || []).slice(0, 6)))].filter(x => !/short/.test(x));
const tags = [];
for (const x of ['in this town', 'in this town compilation', 'animated stories', 'animation compilation', 'cartoon compilation',
  'funny animation', 'story time', 'milo and kai', 'plot twist', 'twist ending', 'animated story', 'cartoon', 'comedy', ...kw])
  if (!tags.includes(x) && [...tags, x].join(',').length <= 450) tags.push(x);
const meta = {
  title: `In This Town: All ${eps.length} Stories This Week (${range}) | Funny Animated Stories with Twist Endings`.slice(0, 100),
  description: [
    `Every "In this town" story from this week in one video! Milo and Kai face ${eps.length} strange new rules, and every one ends with a twist.`,
    '', 'Chapters:', ...chapters.map(c => `${ts(c.t)} ${c.name}`), '',
    'A new Short every day, and a full compilation every Sunday. Subscribe so you never miss what happens next. 🏘️', '',
    '#inthistown #animation #storytime',
  ].join('\n').slice(0, 4900),
  tags, epTitle: `Weekly compilation ${range}`, rule: `Compilation of ${eps.length} episodes`, source: 'weekly', file: null,
  seconds: +t.toFixed(1),
};
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
for (const p of parts) fs.rmSync(p);
log(`Done: ${path.join(OUT, 'weekly.mp4')} (${ts(t)})`);
