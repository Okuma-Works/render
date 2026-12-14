// Minimal PNG decoder (8-bit RGB/RGBA, non-interlaced, as Playwright writes them),
// used by the stillness lint to compare two frames. Returns a grayscale plane.
const zlib = require('zlib');

function decodeGray(buf) {
  let pos = 8, w = 0, h = 0, ch = 4; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('latin1', pos + 4, pos + 8), body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); const ct = body[9]; ch = ct === 2 ? 3 : ct === 6 ? 4 : 0; if (!ch || body[8] !== 8 || body[12]) throw new Error('png: unsupported format'); }
    else if (type === 'IDAT') idat.push(body);
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * ch, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? out[dst + x - ch] : 0, b = y ? out[dst - stride + x] : 0, c = (x >= ch && y) ? out[dst - stride + x - ch] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      out[dst + x] = v & 255;
    }
  }
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (out[i * ch] * 3 + out[i * ch + 1] * 6 + out[i * ch + 2]) / 10;
  return { w, h, gray };
}

// fraction of pixels in rows [y0, y1) whose brightness changed by more than `thr`
function changedFraction(a, b, y0, y1, thr = 14) {
  if (a.w !== b.w || a.h !== b.h) return 1;
  let n = 0;
  for (let i = y0 * a.w; i < y1 * a.w; i++) if (Math.abs(a.gray[i] - b.gray[i]) > thr) n++;
  return n / ((y1 - y0) * a.w);
}
module.exports = { decodeGray, changedFraction };
