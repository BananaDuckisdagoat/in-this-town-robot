// Kokoro TTS for Node (same model and voices as the website).
import fs from 'fs';
import ort from 'onnxruntime-node';
import { phonemize } from 'phonemizer';
import npyz from './npz.js';

let session = null, vocab = null, voices = null;
export async function loadTTS(modelPath, voicesPath) {
  session = await ort.InferenceSession.create(modelPath);
  vocab = JSON.parse(fs.readFileSync(new URL('./vocab.json', import.meta.url), 'utf8'));
  voices = npyz(fs.readFileSync(voicesPath));
}
const PUNCT = /(\s*[.,!?;:…—]+\s*)/;
async function phonemes(text) {
  let out = '';
  for (const p of text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").split(PUNCT)) {
    if (!p) continue;
    if (/^[\s.,!?;:…—]+$/.test(p)) out += p.trim() + ' ';
    else if (p.trim()) out += (await phonemize(p, 'en-us')).join(' ');
  }
  return out.trim();
}
export async function speak(text, voiceName, speed = 1) {
  const ph = await phonemes(text);
  let toks = [...ph].map(c => vocab[c]).filter(x => x !== undefined).slice(0, 500);
  const V = voices[voiceName]; const i = Math.min(toks.length, 510) - 1;
  const ids = BigInt64Array.from([0, ...toks, 0].map(BigInt));
  const r = await session.run({ tokens: new ort.Tensor('int64', ids, [1, ids.length]), style: new ort.Tensor('float32', V.slice(i * 256, i * 256 + 256), [1, 256]), speed: new ort.Tensor('float32', new Float32Array([speed]), [1]) });
  const a = r.audio.data; let s = 0, e = a.length - 1;
  while (s < a.length && Math.abs(a[s]) < .01) s++; while (e > s && Math.abs(a[e]) < .01) e--;
  return a.slice(Math.max(0, s - 480), Math.min(a.length, e + 1200));
}
