// Minimal reader for the voices .npz (zip of float32 .npy arrays, stored or deflated).
import zlib from 'zlib';
export default function npyz(buf) {
  const out = {}; let eocd = buf.length - 22; while (buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  let p = buf.readUInt32LE(eocd + 16); const n = buf.readUInt16LE(eocd + 10);
  for (let k = 0; k < n; k++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + xl + cl;
    const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28); const data = buf.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    const raw = method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data);
    const hl = raw.readUInt16LE(8); const body = raw.subarray(10 + hl);
    out[name.replace(/\.npy$/, '')] = new Float32Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.length));
  }
  return out;
}
