// Quality control for a finished video: everything here must pass before it is uploaded.
import { spawn } from 'node:child_process';

const run = (args) => new Promise((res) => { const p = spawn('ffmpeg', args); let err = ''; p.stderr.on('data', d => err += d); p.on('close', () => res(err)); });
const probe = (file) => new Promise((res) => { const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', file]); let o = ''; p.stdout.on('data', d => o += d); p.on('close', () => { try { res(JSON.parse(o)); } catch { res(null); } }); });

export async function runQC(file, meta, q = {}, bannedWords = []) {
  const checks = [], add = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });
  const info = await probe(file);
  const dur = +(info?.format?.duration || 0), v = info?.streams?.find(s => s.codec_type === 'video'), a = info?.streams?.find(s => s.codec_type === 'audio');
  add('length', dur >= (q.minSeconds ?? 20) && dur <= (q.maxSeconds ?? 80), `${dur.toFixed(1)} s (allowed ${q.minSeconds ?? 20} to ${q.maxSeconds ?? 80})`);
  add('picture and sound', v && a && v.width === 1080 && v.height === 1920, v ? `${v.width}x${v.height}, ${a ? 'has sound' : 'NO SOUND'}` : 'no video stream');
  // one pass: loudness, black frames, frozen picture
  const log = await run(['-hide_banner', '-nostats', '-i', file, '-filter_complex', `[0:a]ebur128=peak=true[aout];[0:v]blackdetect=d=0.5:pic_th=0.97,freezedetect=n=0.0008:d=${q.maxFrozenSeconds ?? 5}[vout]`, '-map', '[vout]', '-map', '[aout]', '-f', 'null', '-']);
  const lufs = +(log.match(/Integrated loudness:\s*I:\s*(-?[\d.]+)/) || [])[1];
  add('loudness', isFinite(lufs) && lufs >= (q.minLufs ?? -26) && lufs <= (q.maxLufs ?? -9), `${isFinite(lufs) ? lufs.toFixed(1) : '?'} LUFS (allowed ${q.minLufs ?? -26} to ${q.maxLufs ?? -9})`);
  const peak = +(log.match(/True peak:\s*Peak:\s*(-?[\d.]+)/) || [])[1];
  add('no clipping', !isFinite(peak) || peak <= 0.5, `true peak ${isFinite(peak) ? peak.toFixed(1) : '?'} dBFS`);
  const blacks = [...log.matchAll(/black_duration:([\d.]+)/g)].map(m => +m[1]);
  const longBlack = Math.max(0, ...blacks);
  add('no black screen', longBlack <= (q.maxBlackSeconds ?? 1.5), longBlack ? `longest black part ${longBlack.toFixed(1)} s` : 'none');
  const frozen = [...log.matchAll(/freeze_duration:\s*([\d.]+)/g)].map(m => +m[1]);
  const stillAtEnd = (log.match(/freeze_start:\s*([\d.]+)/g) || []).length > frozen.length;   // a freeze still running at the end
  add('no frozen picture', !frozen.length && !stillAtEnd, frozen.length ? `frozen for ${Math.max(...frozen).toFixed(1)} s` : stillAtEnd ? 'picture froze before the end' : 'none');
  const text = JSON.stringify({ t: meta.title, d: meta.description, g: meta.tags, r: meta.raw?.beats?.map(b => b.lines) }).toLowerCase();
  const hits = bannedWords.filter(w => new RegExp(`\\b${w.replace(/[-]/g, '[- ]?')}\\b`).test(text));
  add('no game or brand names', !hits.length, hits.length ? `found: ${hits.join(', ')}` : 'clean');
  add('title and description', meta.title && meta.title.length <= 100 && meta.description.length <= 5000, `${meta.title.length} character title`);
  return { ok: checks.every(c => c.ok), seconds: +dur.toFixed(1), lufs: isFinite(lufs) ? +lufs.toFixed(1) : null, checks };
}
