// Pixel Upscaler — HGS Tools
// Algorithms: Nearest, Scale2x/3x, Super-xBR (Hyllian, MIT) run in a Web Worker;
// AI (ESRGAN models from UpscalerJS, MIT) run with TensorFlow.js, loaded only when picked.

// Everything inside algorithms() runs in the worker (or on the main thread as a fallback).
function algorithms() {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------- Nearest ----------
  function nearest(src, w, h, k) {
    const W = w * k, H = h * k, out = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) {
      const sy = (y / k) | 0;
      for (let x = 0; x < W; x++) out[y * W + x] = src[sy * w + ((x / k) | 0)];
    }
    return [out, W, H];
  }

  // ---------- Scale2x / Scale3x (exact colors only) ----------
  function scale2x(src, w, h) {
    const W = w * 2, out = new Uint32Array(W * h * 2);
    const at = (x, y) => src[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const B = at(x, y - 1), D = at(x - 1, y), E = at(x, y), F = at(x + 1, y), H = at(x, y + 1);
      let e0 = E, e1 = E, e2 = E, e3 = E;
      if (B !== H && D !== F) {
        if (D === B) e0 = D;
        if (B === F) e1 = F;
        if (D === H) e2 = D;
        if (H === F) e3 = F;
      }
      const o = y * 2 * W + x * 2;
      out[o] = e0; out[o + 1] = e1; out[o + W] = e2; out[o + W + 1] = e3;
    }
    return [out, W, h * 2];
  }

  function scale3x(src, w, h) {
    const W = w * 3, out = new Uint32Array(W * h * 3);
    const at = (x, y) => src[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const A = at(x - 1, y - 1), B = at(x, y - 1), C = at(x + 1, y - 1),
            D = at(x - 1, y),     E = at(x, y),     F = at(x + 1, y),
            G = at(x - 1, y + 1), H = at(x, y + 1), I = at(x + 1, y + 1);
      const r = [E, E, E, E, E, E, E, E, E];
      if (B !== H && D !== F) {
        r[0] = D === B ? D : E;
        r[1] = (D === B && E !== C) || (B === F && E !== A) ? B : E;
        r[2] = B === F ? F : E;
        r[3] = (D === B && E !== G) || (D === H && E !== A) ? D : E;
        r[5] = (B === F && E !== I) || (H === F && E !== C) ? F : E;
        r[6] = D === H ? D : E;
        r[7] = (D === H && E !== I) || (H === F && E !== G) ? H : E;
        r[8] = H === F ? F : E;
      }
      const o = y * 3 * W + x * 3;
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) out[o + j * W + i] = r[j * 3 + i];
    }
    return [out, W, h * 3];
  }

  // ---------- Super-xBR 2x (after Hyllian's reference, 3 passes) ----------
  const W1 = -0.129633, W2 = 0.129633 + 0.5, W3 = -0.175068, W4 = 0.175068 + 0.5;
  const WP1 = [2, 1, -1, 4, -1, 1], WP2 = [2, 0, 0, 0, 0, 0];
  // 4×4 sample matrices, index = i * 4 + j (mat[i][j])
  const R = new Float32Array(16), G = new Float32Array(16), B = new Float32Array(16), A = new Float32Array(16), Y = new Float32Array(16);
  function load(i, c) {
    const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
    R[i] = r; G[i] = g; B[i] = b; A[i] = c >>> 24;
    Y[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const df = (i, j) => Math.abs(Y[i] - Y[j]);
  function diag(wp) {
    const dw1 = wp[0] * (df(2, 5) + df(5, 8) + df(7, 10) + df(10, 13)) +
                wp[1] * (df(3, 6) + df(9, 12)) +
                wp[2] * (df(3, 9) + df(6, 12)) +
                wp[3] * df(6, 9) +
                wp[4] * (df(2, 8) + df(7, 13)) +
                wp[5] * (df(1, 4) + df(11, 14));
    const dw2 = wp[0] * (df(1, 6) + df(6, 11) + df(4, 9) + df(9, 14)) +
                wp[1] * (df(0, 5) + df(10, 15)) +
                wp[2] * (df(0, 10) + df(5, 15)) +
                wp[3] * df(5, 10) +
                wp[4] * (df(4, 14) + df(1, 11)) +
                wp[5] * (df(2, 7) + df(8, 13));
    return dw1 - dw2;
  }
  function ch(C, d, a, b) {
    const v = d <= 0 ? a * (C[3] + C[12]) + b * (C[6] + C[9]) : a * (C[0] + C[15]) + b * (C[5] + C[10]);
    const lo = Math.min(C[5], C[9], C[6], C[10]), hi = Math.max(C[5], C[9], C[6], C[10]); // anti-ringing
    return clamp(Math.ceil(clamp(v, lo, hi)), 0, 255);
  }
  function interp(wp, a, b) {
    const d = diag(wp);
    return ((ch(A, d, a, b) << 24) | (ch(B, d, a, b) << 16) | (ch(G, d, a, b) << 8) | ch(R, d, a, b)) >>> 0;
  }

  function sxbr(data, w, h) {
    const ow = w * 2, oh = h * 2, out = new Uint32Array(ow * oh);
    // pass 1: diagonal pixel of every 2×2 block, from the source
    for (let y = 0; y < oh; y += 2) for (let x = 0; x < ow; x += 2) {
      const cx = x >> 1, cy = y >> 1;
      for (let sx = -1; sx <= 2; sx++) for (let sy = -1; sy <= 2; sy++)
        load((sx + 1) * 4 + sy + 1, data[clamp(sy + cy, 0, h - 1) * w + clamp(sx + cx, 0, w - 1)]);
      const c = data[cy * w + cx];
      out[y * ow + x] = out[y * ow + x + 1] = out[(y + 1) * ow + x] = c;
      out[(y + 1) * ow + x + 1] = interp(WP1, W1, W2);
    }
    // pass 2: the two remaining pixels, sampled on a rotated grid
    for (let y = 0; y < oh; y += 2) for (let x = 0; x < ow; x += 2) {
      for (let sx = -1; sx <= 2; sx++) for (let sy = -1; sy <= 2; sy++)
        load((sx + 1) * 4 + sy + 1, out[clamp(sx - sy + y, 0, oh - 1) * ow + clamp(sx + sy + x, 0, ow - 1)]);
      out[y * ow + x + 1] = interp(WP2, W3, W4);
      for (let sx = -1; sx <= 2; sx++) for (let sy = -1; sy <= 2; sy++)
        load((sx + 1) * 4 + sy + 1, out[clamp(sx - sy + 1 + y, 0, oh - 1) * ow + clamp(sx + sy - 1 + x, 0, ow - 1)]);
      out[(y + 1) * ow + x] = interp(WP2, W3, W4);
    }
    // pass 3: refine everything, in reverse order
    for (let y = oh - 1; y >= 0; y--) for (let x = ow - 1; x >= 0; x--) {
      for (let sx = -2; sx <= 1; sx++) for (let sy = -2; sy <= 1; sy++)
        load((sx + 2) * 4 + sy + 2, out[clamp(sy + y, 0, oh - 1) * ow + clamp(sx + x, 0, ow - 1)]);
      out[y * ow + x] = interp(WP1, W1, W2);
    }
    return out;
  }

  // ---------- premultiplied alpha (no dark halos around transparent edges) ----------
  function premul(px) {
    const o = new Uint32Array(px.length);
    for (let i = 0; i < px.length; i++) {
      const c = px[i], a = c >>> 24;
      if (a === 255) o[i] = c;
      else if (a) {
        const f = a / 255;
        o[i] = ((a << 24) | ((((c >>> 16) & 255) * f + 0.5) << 16) | ((((c >>> 8) & 255) * f + 0.5) << 8) | (((c & 255) * f + 0.5) | 0)) >>> 0;
      }
    }
    return o;
  }
  function unpremul(px) {
    for (let i = 0; i < px.length; i++) {
      const c = px[i], a = c >>> 24;
      if (a === 255) continue;
      if (!a) { px[i] = 0; continue; }
      const f = 255 / a, u = (v) => Math.min(255, (v * f + 0.5) | 0);
      px[i] = ((a << 24) | (u((c >>> 16) & 255) << 16) | (u((c >>> 8) & 255) << 8) | u(c & 255)) >>> 0;
    }
    return px;
  }

  // ---------- area (box) downscale, for ×3 / ×6 after Super-xBR ×4 / ×8 ----------
  function areaResize(px, w, h, W, H) {
    const tmp = new Float32Array(W * h * 4), sx = w / W;
    for (let x = 0; x < W; x++) {
      const a = x * sx, b = a + sx;
      for (let i = Math.floor(a); i < Math.ceil(b) && i < w; i++) {
        const wt = (Math.min(b, i + 1) - Math.max(a, i)) / sx;
        for (let y = 0; y < h; y++) {
          const c = px[y * w + i], t = (y * W + x) * 4;
          tmp[t] += (c & 255) * wt; tmp[t + 1] += ((c >>> 8) & 255) * wt;
          tmp[t + 2] += ((c >>> 16) & 255) * wt; tmp[t + 3] += (c >>> 24) * wt;
        }
      }
    }
    const out = new Uint32Array(W * H), sy = h / H, acc = new Float32Array(4);
    for (let y = 0; y < H; y++) {
      const a = y * sy, b = a + sy;
      for (let x = 0; x < W; x++) {
        acc.fill(0);
        for (let j = Math.floor(a); j < Math.ceil(b) && j < h; j++) {
          const wt = (Math.min(b, j + 1) - Math.max(a, j)) / sy, t = (j * W + x) * 4;
          acc[0] += tmp[t] * wt; acc[1] += tmp[t + 1] * wt; acc[2] += tmp[t + 2] * wt; acc[3] += tmp[t + 3] * wt;
        }
        const q = (v) => clamp((v + 0.5) | 0, 0, 255);
        out[y * W + x] = ((q(acc[3]) << 24) | (q(acc[2]) << 16) | (q(acc[1]) << 8) | q(acc[0])) >>> 0;
      }
    }
    return out;
  }

  // ---------- palette snap: every new pixel takes the closest color among its 3×3 source neighbours ----------
  function snap(out, W, H, src, w, h) {
    const sq = (v) => v * v;
    for (let y = 0; y < H; y++) {
      const cy = Math.min(h - 1, ((y * h) / H) | 0);
      for (let x = 0; x < W; x++) {
        const cx = Math.min(w - 1, ((x * w) / W) | 0), c = out[y * W + x];
        const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255, a = c >>> 24;
        let best = c, bd = Infinity;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const s = src[clamp(cy + dy, 0, h - 1) * w + clamp(cx + dx, 0, w - 1)], sa = s >>> 24;
          const d = sq(a - sa) * 3 + ((a && sa) ? sq(r - (s & 255)) + sq(g - ((s >>> 8) & 255)) + sq(b - ((s >>> 16) & 255)) : 0);
          if (d < bd) { bd = d; best = s; }
        }
        out[y * W + x] = best;
      }
    }
    return out;
  }

  const PLAN = { 2: [2], 3: [3], 4: [2, 2], 6: [3, 2], 8: [2, 2, 2] };

  function upscale(src, w, h, k, algo) {
    if (algo === "Nearest") return nearest(src, w, h, k);
    if (algo === "Scale2x") {
      let px = src, cw = w, chh = h;
      for (const s of PLAN[k]) [px, cw, chh] = s === 2 ? scale2x(px, cw, chh) : scale3x(px, cw, chh);
      return [px, cw, chh];
    }
    // Super-xBR: ×2 steps up to the next power of two, then area-downscale if needed (×3, ×6)
    let px = premul(src), cw = w, chh = h, f = 1;
    while (f < k) { px = sxbr(px, cw, chh); cw *= 2; chh *= 2; f *= 2; }
    if (f !== k) { px = areaResize(px, cw, chh, w * k, h * k); cw = w * k; chh = h * k; }
    unpremul(px);
    if (algo === "XBRCrisp") snap(px, cw, chh, src, w, h);
    return [px, cw, chh];
  }

  return { upscale };
}

(() => {
  const $ = (s) => document.querySelector(s);
  const SCALES = [2, 3, 4, 6, 8];
  const ALGOS = ["Nearest", "Scale2x", "XBRCrisp", "SuperXBR", "AIFast", "AIMax"];
  const ALGO_NAME = { Nearest: "Nearest", Scale2x: "Scale2x / 3x", XBRCrisp: "xBR · Crisp", SuperXBR: "Super-xBR", AIFast: "AI · Fast", AIMax: "AI · Max" };
  const BGS = { Checker: "checker", Dark: "#070507", Light: "#e8dcc4", Magenta: "#ff00ff" };
  const MAX_Z = 4096; // "unlimited" zoom in (×4096 screen px per image px)
  const MAX_SIDE = 8192;
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const state = { scale: 4, algo: "SuperXBR", bg: "Checker", sync: true, grid: false, items: [], current: -1, token: 0, busy: false };
  // item: { name, src: ImageData, outs: Map<key, ImageData>, jobs: Map<key, Promise> }

  // ---------- CPU algorithms in a worker ----------
  let worker = null, jobId = 0;
  const waiting = new Map();
  try {
    const code = `const A = (${algorithms.toString()})();
      self.onmessage = (e) => {
        const { id, buf, w, h, k, algo } = e.data;
        try {
          const [px, W, H] = A.upscale(new Uint32Array(buf), w, h, k, algo);
          self.postMessage({ id, buf: px.buffer, w: W, h: H }, [px.buffer]);
        } catch (err) { self.postMessage({ id, error: String(err) }); }
      };`;
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
    worker.onmessage = (e) => {
      const p = waiting.get(e.data.id); waiting.delete(e.data.id);
      if (e.data.error) p.rej(new Error(e.data.error));
      else p.res(new ImageData(new Uint8ClampedArray(e.data.buf), e.data.w, e.data.h));
    };
  } catch (e) { worker = null; }
  let inline = null;

  function cpuUpscale(img, k, algo) {
    if (worker) return new Promise((res, rej) => {
      const id = ++jobId, buf = img.data.buffer.slice(0);
      waiting.set(id, { res, rej });
      worker.postMessage({ id, buf, w: img.width, h: img.height, k, algo }, [buf]);
    });
    inline = inline || algorithms();
    return new Promise((res) => setTimeout(() => {
      const [px, W, H] = inline.upscale(new Uint32Array(img.data.buffer.slice(0)), img.width, img.height, k, algo);
      res(new ImageData(new Uint8ClampedArray(px.buffer), W, H));
    }, 0));
  }

  // ---------- AI: ESRGAN via TensorFlow.js (loaded on demand) ----------
  const TF_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
  const AI_PKG = { AIFast: { pkg: "esrgan-medium", mb: 3 }, AIMax: { pkg: "esrgan-thick", mb: 29 } };
  const modelUrl = (pkg, k) => `https://cdn.jsdelivr.net/npm/@upscalerjs/${pkg}@1.0.0/models/x${k}/model.json`;
  let tfReady = null;
  const models = new Map();
  class Cancelled extends Error {}

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res;
      s.onerror = () => rej(new Error("Cannot load TensorFlow.js — check the internet connection"));
      document.head.appendChild(s);
    });
  }

  function getTf() {
    if (!tfReady) tfReady = (async () => {
      await loadScript(TF_URL);
      const tf = window.tf;
      const one = (x) => (Array.isArray(x) ? x[0] : x);
      class MultiplyBeta extends tf.layers.Layer {
        constructor() { super({}); this.beta = 0.2; }
        call(x) { return tf.mul(one(x), this.beta); }
        static get className() { return "MultiplyBeta"; }
      }
      tf.serialization.registerClass(MultiplyBeta);
      for (const s of [2, 3, 4, 8]) {
        class PixelShuffle extends tf.layers.Layer {
          constructor() { super({}); this.scale = s; }
          computeOutputShape(i) { return [i[0], i[1] == null ? null : i[1] * s, i[2] == null ? null : i[2] * s, 3]; }
          call(x) { return tf.depthToSpace(one(x), s, "NHWC"); }
          static get className() { return `PixelShuffle${s}x`; }
        }
        tf.serialization.registerClass(PixelShuffle);
      }
      await tf.ready();
      if (tf.getBackend() === "cpu") toast("No GPU in this browser — AI will be very slow");
      return tf;
    })().catch((e) => { tfReady = null; throw e; });
    return tfReady;
  }

  async function getModel(pkg, k) {
    const key = pkg + k;
    if (!models.has(key)) models.set(key, getTf().then((tf) => tf.loadLayersModel(modelUrl(pkg, k))).catch((e) => { models.delete(key); throw e; }));
    return models.get(key);
  }

  // one model pass: tiles with overlap, so big images fit in GPU memory and progress can be shown
  async function aiPass(img, k, pkg, onP, alive, p0, p1) {
    const tf = await getTf();
    const model = await getModel(pkg, k);
    if (!alive()) throw new Cancelled();
    const w = img.width, h = img.height, W = w * k, out = new ImageData(W, h * k);
    const T = 64, P = 8, src = img.data, dst = out.data;
    const tiles = Math.ceil(w / T) * Math.ceil(h / T);
    let done = 0;
    for (let ty = 0; ty < h; ty += T) for (let tx = 0; tx < w; tx += T) {
      const x0 = Math.max(0, tx - P), y0 = Math.max(0, ty - P);
      const x1 = Math.min(w, tx + T + P), y1 = Math.min(h, ty + T + P), tw = x1 - x0, th = y1 - y0;
      const buf = new Float32Array(tw * th * 3);
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
        const s = ((y0 + y) * w + x0 + x) * 4, d = (y * tw + x) * 3;
        buf[d] = src[s] / 255; buf[d + 1] = src[s + 1] / 255; buf[d + 2] = src[s + 2] / 255;
      }
      const t = tf.tidy(() => model.predict(tf.tensor4d(buf, [1, th, tw, 3])));
      const res = await t.data();
      t.dispose();
      // copy the tile's inner part (without overlap)
      const ix0 = (tx - x0) * k, iy0 = (ty - y0) * k, iw = Math.min(T, w - tx) * k, ih = Math.min(T, h - ty) * k, rw = tw * k;
      for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) {
        const s = ((iy0 + y) * rw + ix0 + x) * 3, d = ((ty * k + y) * W + tx * k + x) * 4;
        dst[d] = res[s] * 255; dst[d + 1] = res[s + 1] * 255; dst[d + 2] = res[s + 2] * 255; dst[d + 3] = 255;
      }
      done++;
      onP(p0 + ((p1 - p0) * done) / tiles);
      if (!alive()) throw new Cancelled();
      await tf.nextFrame();
    }
    return out;
  }

  const hasAlpha = (img) => { const d = img.data; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true; return false; };

  async function aiUpscale(img, k, algo, onP, alive) {
    const { pkg, mb } = AI_PKG[algo];
    if (!models.has(pkg + (k === 6 ? 3 : k))) onP(0, `Loading AI model (~${mb} MB, once)…`);
    let out = k === 6
      ? await aiPass(await aiPass(img, 3, pkg, onP, alive, 0, 0.3), 2, pkg, onP, alive, 0.3, 1)
      : await aiPass(img, k, pkg, onP, alive, 0, 1);
    if (hasAlpha(img)) { // ESRGAN is RGB only: take the alpha from Super-xBR
      const a = (await cpuUpscale(img, k, "SuperXBR")).data, d = out.data;
      for (let i = 3; i < d.length; i += 4) d[i] = a[i];
    }
    return out;
  }

  // ---------- jobs & cache ----------
  const keyOf = () => state.algo + "|" + state.scale;
  const isAI = (a) => a.startsWith("AI");
  const tooBig = (it) => Math.max(it.src.width, it.src.height) * state.scale > MAX_SIDE;

  function ensure(it, onP = () => {}, alive = () => true) {
    const key = keyOf(), algo = state.algo, k = state.scale;
    if (it.outs.has(key)) return Promise.resolve(it.outs.get(key));
    if (it.jobs.has(key)) return it.jobs.get(key);
    const job = (isAI(algo) ? aiUpscale(it.src, k, algo, onP, alive) : cpuUpscale(it.src, k, algo))
      .then((out) => { it.outs.set(key, out); return out; })
      .finally(() => it.jobs.delete(key));
    it.jobs.set(key, job);
    return job;
  }

  // ---------- viewer: wheel / pinch zoom, drag pan ----------
  let checkerTile = null;
  function getChecker() {
    if (!checkerTile) {
      checkerTile = document.createElement("canvas");
      checkerTile.width = checkerTile.height = 16;
      const x = checkerTile.getContext("2d");
      x.fillStyle = "#0d090b"; x.fillRect(0, 0, 16, 16);
      x.fillStyle = "#1a1316"; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
    }
    return checkerTile;
  }
  const fmtZ = (z) => (z >= 10 ? "×" + (z < 100 ? z.toFixed(1) : Math.round(z)) : Math.round(z * 100) + "%");

  class Viewer {
    constructor(box, zl, pos) {
      this.box = box; this.zl = zl; this.pos = pos;
      this.cv = box.querySelector("canvas"); this.g = this.cv.getContext("2d");
      this.src = null; this.w = this.h = 0; this.z = 1; this.ox = this.oy = 0;
      this.pts = new Map(); this.peer = null; this.pattern = null;

      box.addEventListener("wheel", (e) => {
        if (!this.src) return;
        e.preventDefault();
        const r = box.getBoundingClientRect();
        const k = e.deltaMode === 1 ? 0.05 : e.deltaMode === 2 ? 1 : 0.0015;
        this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * k));
      }, { passive: false });

      box.addEventListener("pointerdown", (e) => {
        if (!this.src) return;
        box.setPointerCapture(e.pointerId);
        this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        box.classList.add("drag");
      });
      box.addEventListener("pointermove", (e) => {
        this.hover(e);
        const p = this.pts.get(e.pointerId);
        if (!p) return;
        if (this.pts.size === 1) {
          this.ox += e.clientX - p.x; this.oy += e.clientY - p.y;
          p.x = e.clientX; p.y = e.clientY;
          this.update();
        } else if (this.pts.size === 2) {
          const [a, b] = [...this.pts.values()];
          const d0 = Math.hypot(a.x - b.x, a.y - b.y), m0x = (a.x + b.x) / 2, m0y = (a.y + b.y) / 2;
          p.x = e.clientX; p.y = e.clientY;
          const d1 = Math.hypot(a.x - b.x, a.y - b.y), m1x = (a.x + b.x) / 2, m1y = (a.y + b.y) / 2;
          const r = box.getBoundingClientRect();
          this.ox += m1x - m0x; this.oy += m1y - m0y;
          this.zoomAt(m1x - r.left, m1y - r.top, d0 ? d1 / d0 : 1);
        }
      });
      const up = (e) => { this.pts.delete(e.pointerId); if (!this.pts.size) box.classList.remove("drag"); };
      box.addEventListener("pointerup", up);
      box.addEventListener("pointercancel", up);
      box.addEventListener("pointerleave", () => { this.pos.textContent = ""; });
      box.addEventListener("dblclick", () => this.src && this.fit());
      new ResizeObserver(() => { this.clamp(true); this.draw(); }).observe(box);
    }

    get vw() { return this.box.clientWidth; }
    get vh() { return this.box.clientHeight; }
    fitZ() { return Math.max(1e-4, Math.min((this.vw - 16) / this.w, (this.vh - 16) / this.h)); }
    minZ() { return Math.min(this.fitZ(), 1); } // zoom out until the whole image fits (or 100% for small ones)

    setImage(img, keep) {
      let u = 0.5, v = 0.5, dw = 0;
      if (keep && this.src) {
        u = (this.vw / 2 - this.ox) / (this.w * this.z);
        v = (this.vh / 2 - this.oy) / (this.h * this.z);
        dw = this.w * this.z;
      }
      if (!img) { this.src = null; this.w = this.h = 0; this.draw(); return; }
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      c.getContext("2d").putImageData(img, 0, 0);
      this.src = c; this.w = img.width; this.h = img.height;
      if (dw) {
        this.z = dw / this.w;
        this.ox = this.vw / 2 - u * this.w * this.z;
        this.oy = this.vh / 2 - v * this.h * this.z;
        this.clamp(); this.draw();
      } else this.fit();
    }

    fit() {
      const f = this.fitZ();
      this.z = f >= 1 ? Math.floor(f) : f; // whole steps keep pixels even
      this.update();
    }
    zoomBy(f) { this.zoomAt(this.vw / 2, this.vh / 2, f); }
    zoomAt(mx, my, f) {
      if (!this.src) return;
      const nz = Math.min(MAX_Z, Math.max(this.minZ(), this.z * f));
      this.ox = mx - ((mx - this.ox) * nz) / this.z;
      this.oy = my - ((my - this.oy) * nz) / this.z;
      this.z = nz;
      this.update();
    }

    clamp(follower = false) {
      if (!this.src) return;
      this.z = Math.max(this.minZ(), follower ? this.z : Math.min(MAX_Z, this.z)); // a synced view may go past MAX_Z
      const sw = this.w * this.z, sh = this.h * this.z, vw = this.vw, vh = this.vh;
      this.ox = sw <= vw ? (vw - sw) / 2 : Math.min(0, Math.max(vw - sw, this.ox));
      this.oy = sh <= vh ? (vh - sh) / 2 : Math.min(0, Math.max(vh - sh, this.oy));
    }

    update() { this.clamp(); this.draw(); if (state.sync && this.peer) this.peer.follow(this); }

    // show the same part of the image as viewer o, at the same on-screen size
    follow(o) {
      if (!this.src || !o.src) return;
      const u = (o.vw / 2 - o.ox) / (o.w * o.z), v = (o.vh / 2 - o.oy) / (o.h * o.z);
      this.z = (o.z * o.w) / this.w;
      this.ox = this.vw / 2 - u * this.w * this.z;
      this.oy = this.vh / 2 - v * this.h * this.z;
      this.clamp(true); this.draw();
    }

    hover(e) {
      if (!this.src) return;
      const r = this.box.getBoundingClientRect();
      const x = Math.floor((e.clientX - r.left - this.ox) / this.z), y = Math.floor((e.clientY - r.top - this.oy) / this.z);
      this.pos.textContent = x >= 0 && y >= 0 && x < this.w && y < this.h ? `${x}, ${y} · ` : "";
    }

    draw() {
      const dpr = window.devicePixelRatio || 1, vw = this.vw, vh = this.vh;
      const W = Math.max(1, Math.round(vw * dpr)), H = Math.max(1, Math.round(vh * dpr));
      if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.pattern = null; }
      const g = this.g, bg = BGS[state.bg];
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingEnabled = false;
      if (bg === "checker") g.fillStyle = this.pattern || (this.pattern = g.createPattern(getChecker(), "repeat"));
      else g.fillStyle = bg;
      g.fillRect(0, 0, vw, vh);
      this.zl.textContent = this.src ? fmtZ(this.z) : "—";
      if (!this.src) return;

      // draw only the visible part — works at any zoom
      const z = this.z;
      const x0 = Math.max(0, Math.floor(-this.ox / z)), y0 = Math.max(0, Math.floor(-this.oy / z));
      const x1 = Math.min(this.w, Math.ceil((vw - this.ox) / z)), y1 = Math.min(this.h, Math.ceil((vh - this.oy) / z));
      if (x1 <= x0 || y1 <= y0) return;
      g.drawImage(this.src, x0, y0, x1 - x0, y1 - y0, this.ox + x0 * z, this.oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);

      if (state.grid && z >= 8) {
        const snap = (v) => (Math.round(v * dpr) + 0.5) / dpr;
        g.beginPath();
        for (let x = x0; x <= x1; x++) { const X = snap(this.ox + x * z); g.moveTo(X, this.oy + y0 * z); g.lineTo(X, this.oy + y1 * z); }
        for (let y = y0; y <= y1; y++) { const Y = snap(this.oy + y * z); g.moveTo(this.ox + x0 * z, Y); g.lineTo(this.ox + x1 * z, Y); }
        g.strokeStyle = "rgba(128,128,128,.45)";
        g.lineWidth = 1 / dpr;
        g.stroke();
      }
      g.strokeStyle = "rgba(201,164,92,.35)";
      g.lineWidth = 1 / dpr;
      g.strokeRect(this.ox, this.oy, this.w * z, this.h * z);
    }
  }

  const inBox = $("#inView"), outBox = $("#outView");
  const inV = new Viewer(inBox, $("#inZoom"), $("#inPos"));
  const outV = new Viewer(outBox, $("#outZoom"), $("#outPos"));
  inV.peer = outV; outV.peer = inV;
  const redraw = () => { inV.draw(); outV.draw(); };

  // ---------- loading ----------
  function readImage(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        URL.revokeObjectURL(img.src);
        res(g.getImageData(0, 0, c.width, c.height));
      };
      img.onerror = () => rej(new Error("Cannot read " + file.name));
      img.src = URL.createObjectURL(file);
    });
  }

  const newItem = (name, src) => ({ name, src, outs: new Map(), jobs: new Map() });

  async function addFiles(list) {
    const files = [...list].filter((f) => /^image\/(png|gif|webp|bmp|jpeg)$/.test(f.type));
    if (!files.length) return toast("No images found");
    const wasEmpty = state.current < 0;
    for (const f of files) {
      try { state.items.push(newItem((f.webkitRelativePath || f.name).replace(/\.[^.]+$/, ""), await readImage(f))); }
      catch (e) { toast(e.message); }
    }
    if (wasEmpty && state.items.length) state.current = 0;
    renderQueue();
    showCurrent(!wasEmpty);
    toast(files.length + (files.length === 1 ? " image" : " images") + " added");
  }

  // ---------- render ----------
  function renderQueue() {
    const key = keyOf();
    $("#qCount").textContent = state.items.length;
    $("#queue").innerHTML = state.items.length ? state.items.map((x, i) => {
      const [txt, col] = tooBig(x) ? ["Too big", "#ff8a9a"] : x.outs.has(key) ? ["×" + state.scale, "var(--gold)"] : x.jobs.has(key) ? ["…", "var(--ash)"] : ["—", "var(--dim)"];
      return `<button class="q-item ${i === state.current ? "on" : ""}" data-i="${i}">
        <span class="mono q-name">${esc(x.name)}</span>
        <span class="lbl" style="font-size:9px;color:${col}">${txt}</span>
      </button>`;
    }).join("") : `<p class="muted" style="font-size:16px">Nothing here yet.</p>`;
    $("#outLbl").textContent = "Result · " + ALGO_NAME[state.algo];
  }

  function setHint(text, p) {
    $("#outHint").textContent = text || "";
    const bar = $("#outBar");
    bar.style.display = p == null ? "none" : "";
    if (p != null) bar.firstElementChild.style.width = Math.round(p * 100) + "%";
  }

  function showCurrent(keepView) {
    const it = state.items[state.current];
    $("#dropHint").style.display = it ? "none" : "";
    inBox.classList.toggle("empty", !it);
    const tok = ++state.token;
    if (!it) {
      inV.setImage(null); outV.setImage(null); setHint("");
      $("#inSize").textContent = $("#outSize").textContent = "—";
      return;
    }
    inV.setImage(it.src, keepView);
    $("#inSize").textContent = `${it.src.width}×${it.src.height}`;
    if (tooBig(it)) {
      outV.setImage(null); $("#outSize").textContent = "—";
      return setHint(`Over ${MAX_SIDE}px — lower the scale`);
    }
    const ready = it.outs.get(keyOf());
    if (ready) {
      outV.setImage(ready, keepView); setHint("");
      $("#outSize").textContent = `${ready.width}×${ready.height}`;
      return;
    }
    if (!keepView) outV.setImage(null); // a different image: don't show the old result
    outBox.classList.add("busy");
    setHint("Forging…", isAI(state.algo) ? 0 : null);
    const alive = () => tok === state.token;
    ensure(it, (p, msg) => alive() && setHint(msg || `Forging… ${Math.round(p * 100)}%`, p), alive)
      .then(() => { if (alive()) { outBox.classList.remove("busy"); renderQueue(); showCurrent(true); } })
      .catch((e) => {
        if (!alive()) return;
        outBox.classList.remove("busy");
        if (!(e instanceof Cancelled)) { setHint(e.message || "Failed"); console.error(e); }
      });
    renderQueue();
  }

  // ---------- saving ----------
  function toBlob(img) {
    return new Promise((res) => {
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      c.getContext("2d").putImageData(img, 0, 0);
      c.toBlob(res, "image/png");
    });
  }
  const outName = (it) => `${it.name}@${state.scale}x.png`;

  async function saveOne() {
    const it = state.items[state.current];
    if (!it || tooBig(it)) return toast("Nothing to save");
    try { download(outName(it).split("/").pop(), await toBlob(await ensure(it))); }
    catch (e) { toast(e.message || "Failed"); }
  }

  async function saveAll() {
    const list = state.items.filter((x) => !tooBig(x));
    if (!list.length) return toast("Queue is empty");
    if (state.busy) return toast("Already working…");
    state.busy = true;
    try {
      const files = [];
      for (let i = 0; i < list.length; i++) {
        toast(`Upscaling ${i + 1} / ${list.length}…`);
        files.push({ name: outName(list[i]), data: await toBlob(await ensure(list[i])) });
        renderQueue();
      }
      if (files.length === 1) download(files[0].name.split("/").pop(), files[0].data);
      else { toast("Packing ZIP…"); download(`hgs-upscaled-x${state.scale}.zip`, await makeZip(files)); }
    } catch (e) { toast(e.message || "Failed"); }
    state.busy = false;
  }

  // ---------- demo sprite ----------
  function demo() {
    const rows = ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", ".X..XX..X.", ".X..XX..X.", ".XXX..XXX.", "..XXXXXX..", "..X.XX.X..", "....RR....", "...R..R..."];
    const col = { X: [232, 220, 196, 255], R: [194, 20, 46, 255], ".": [0, 0, 0, 0] };
    const w = rows[0].length, h = rows.length, img = new ImageData(w, h);
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      const c = r === rows[3] || r === rows[4] ? (ch === "." && x > 1 && x < 8 ? [139, 10, 26, 255] : col[ch]) : col[ch];
      img.data.set(c, (y * w + x) * 4);
    }));
    state.items.push(newItem("demo_skull", img));
    state.current = 0;
  }

  // ---------- controls ----------
  function chipGroup(el, items, key, label = (v) => v) {
    el.innerHTML = items.map((v) => `<button class="chip ${v == state[key] ? "on" : ""}" data-v="${v}">${label(v)}</button>`).join("");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      state[key] = typeof state[key] === "number" ? +b.dataset.v : b.dataset.v;
      el.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      if (key === "bg") return redraw();
      renderQueue(); showCurrent(true);
    });
  }
  chipGroup($("#scales"), SCALES, "scale", (v) => "×" + v);
  chipGroup($("#algos"), ALGOS, "algo", (v) => ALGO_NAME[v]);
  chipGroup($("#bgs"), Object.keys(BGS), "bg");

  $("#syncBtn").addEventListener("click", (e) => {
    state.sync = !state.sync;
    e.currentTarget.classList.toggle("on", state.sync);
    if (state.sync) outV.follow(inV);
  });
  $("#gridBtn").addEventListener("click", (e) => {
    state.grid = !state.grid;
    e.currentTarget.classList.toggle("on", state.grid);
    redraw();
  });

  for (const [panel, v] of [[$("#inPanel"), inV], [$("#outPanel"), outV]]) {
    panel.querySelector(".view-bar").addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const act = b.dataset.act;
      if (act === "in") v.zoomBy(1.5);
      else if (act === "out") v.zoomBy(1 / 1.5);
      else if (act === "fit") v.src && v.fit();
      else if (act === "one") v.src && v.zoomBy(1 / v.z);
      else if (act === "full") {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (panel.requestFullscreen) panel.requestFullscreen();
      }
    });
  }

  $("#addFiles").addEventListener("click", () => $("#fileIn").click());
  $("#addFolder").addEventListener("click", () => $("#folderIn").click());
  $("#fileIn").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
  $("#folderIn").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
  $("#saveOne").addEventListener("click", saveOne);
  $("#saveAll").addEventListener("click", saveAll);
  $("#clearQ").addEventListener("click", () => {
    state.items = []; state.current = -1;
    renderQueue(); showCurrent(false);
  });
  $("#queue").addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]"); if (!b) return;
    state.current = +b.dataset.i;
    renderQueue(); showCurrent(false);
  });

  // drop files on either view; click the empty original view to browse
  for (const box of [inBox, outBox]) {
    ["dragenter", "dragover"].forEach((t) => box.addEventListener(t, (e) => { e.preventDefault(); box.classList.add("over"); }));
    ["dragleave", "drop"].forEach((t) => box.addEventListener(t, () => box.classList.remove("over")));
    box.addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
  }
  inBox.addEventListener("click", () => { if (!state.items.length) $("#fileIn").click(); });

  demo();
  renderQueue();
  showCurrent(false);
})();
