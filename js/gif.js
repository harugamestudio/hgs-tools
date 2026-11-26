// HGS Tools — tiny animated GIF encoder.
// makeGif(frames: ImageData[] (all the same size), { delay: 1/100 s, loop: 0 = forever }) → Blob
// Global palette: exact if ≤ 255 colors, median cut otherwise. Alpha < 128 → transparent.
function makeGif(frames, opt = {}) {
  const W = frames[0].width, H = frames[0].height, delay = opt.delay ?? 10, loop = opt.loop ?? 0;

  // ---- palette ----
  const counts = new Map();
  for (const f of frames) {
    const d = f.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) {
      const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  const palette = counts.size <= 255 ? [...counts.keys()] : gifMedianCut(counts, 255);
  const index = new Map();
  if (counts.size <= 255) palette.forEach((c, i) => index.set(c, i + 1));
  const lookup = (k) => {
    let v = index.get(k);
    if (v === undefined) {
      const r = k >> 16, g = (k >> 8) & 255, b = k & 255;
      let bd = Infinity;
      palette.forEach((c, i) => {
        const d = (r - (c >> 16)) ** 2 + (g - ((c >> 8) & 255)) ** 2 + (b - (c & 255)) ** 2;
        if (d < bd) { bd = d; v = i + 1; }
      });
      index.set(k, v);
    }
    return v;
  };
  let bits = 1;
  while (1 << bits < palette.length + 1) bits++;

  // ---- bytes ----
  const out = [];
  const u8 = (...v) => out.push(...v);
  const u16 = (v) => out.push(v & 255, (v >> 8) & 255);
  const str = (s) => { for (const ch of s) out.push(ch.charCodeAt(0)); };

  str("GIF89a"); u16(W); u16(H);
  u8(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  u8(0, 0, 0); // index 0 = transparent
  for (let i = 1; i < 1 << bits; i++) { const c = palette[i - 1] || 0; u8(c >> 16, (c >> 8) & 255, c & 255); }
  u8(0x21, 0xff, 0x0b); str("NETSCAPE2.0"); u8(3, 1); u16(loop); u8(0);

  const minCode = Math.max(2, bits);
  for (const f of frames) {
    u8(0x21, 0xf9, 4, (2 << 2) | 1); u16(delay); u8(0, 0); // disposal: restore to background, transparent index 0
    u8(0x2c); u16(0); u16(0); u16(W); u16(H); u8(0);
    const d = f.data, px = new Uint8Array(W * H);
    for (let i = 0, p = 0; p < px.length; i += 4, p++) px[p] = d[i + 3] < 128 ? 0 : lookup((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    const data = gifLzw(px, minCode);
    u8(minCode);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); u8(n); for (let j = 0; j < n; j++) out.push(data[i + j]); }
    u8(0);
  }
  u8(0x3b);
  return new Blob([new Uint8Array(out)], { type: "image/gif" });
}

function gifLzw(px, minCode) {
  const clear = 1 << minCode, eoi = clear + 1, out = [];
  let size = minCode + 1, next = eoi + 1, cur = 0, nbits = 0, clearFlag = false;
  const dict = new Map();
  const emit = (code) => {
    cur |= code << nbits; nbits += size;
    while (nbits >= 8) { out.push(cur & 255); cur >>>= 8; nbits -= 8; }
    if (clearFlag) { size = minCode + 1; clearFlag = false; }
    else if (next > (1 << size) - 1 && size < 12) size++;
  };
  emit(clear);
  let ent = px[0];
  for (let i = 1; i < px.length; i++) {
    const c = px[i], key = ent * 256 + c, hit = dict.get(key);
    if (hit !== undefined) { ent = hit; continue; }
    emit(ent);
    ent = c;
    if (next < 4096) dict.set(key, next++);
    else { dict.clear(); next = eoi + 1; clearFlag = true; emit(clear); }
  }
  emit(ent);
  emit(eoi);
  if (nbits > 0) out.push(cur & 255);
  return out;
}

function gifMedianCut(counts, n) {
  const stat = (cols) => {
    let lo = [255, 255, 255], hi = [0, 0, 0];
    for (const [k] of cols) {
      const c = [k >> 16, (k >> 8) & 255, k & 255];
      for (let j = 0; j < 3; j++) { if (c[j] < lo[j]) lo[j] = c[j]; if (c[j] > hi[j]) hi[j] = c[j]; }
    }
    const r = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], ch = r.indexOf(Math.max(...r));
    return { cols, range: r[ch], ch };
  };
  const boxes = [stat([...counts.entries()])];
  while (boxes.length < n) {
    let bi = -1, best = 0;
    boxes.forEach((b, i) => { if (b.cols.length > 1 && b.range > best) { best = b.range; bi = i; } });
    if (bi < 0) break;
    const b = boxes[bi], sh = 16 - b.ch * 8;
    b.cols.sort((x, y) => ((x[0] >> sh) & 255) - ((y[0] >> sh) & 255));
    const total = b.cols.reduce((s, c) => s + c[1], 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < b.cols.length - 1; i++) { acc += b.cols[i][1]; if (acc >= total / 2) { cut = i + 1; break; } }
    boxes.splice(bi, 1, stat(b.cols.slice(0, cut)), stat(b.cols.slice(cut)));
  }
  return boxes.map((b) => {
    let r = 0, g = 0, bl = 0, t = 0;
    for (const [k, c] of b.cols) { r += (k >> 16) * c; g += ((k >> 8) & 255) * c; bl += (k & 255) * c; t += c; }
    return (Math.round(r / t) << 16) | (Math.round(g / t) << 8) | Math.round(bl / t);
  });
}
