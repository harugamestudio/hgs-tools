// Sprite Sheets — HGS Tools
// Slice a sheet into frames · pack frames into a sheet · preview the animation · export PNG / JSON / ZIP / GIF.
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const BGS = { Checker: "checker", Dark: "#070507", Light: "#e8dcc4", Magenta: "#ff00ff", Green: "#00b140" };
  const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  const pad2 = (n) => String(n).padStart(2, "0");
  const MAX_RECTS = 4096, MAX_SHEET = 16384;
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  const ctx = (c) => c.getContext("2d", { willReadFrequently: true });
  const toBlob = (c) => new Promise((res) => c.toBlob(res, "image/png"));
  const int = (v, min, max = 99999) => Math.min(max, Math.max(min, parseInt(v, 10) || 0));

  const S = {
    tab: "slice", bg: "Checker",
    slice: { sheet: null, data: null, name: "sheet", mode: "size", cw: 24, ch: 24, cols: 8, rows: 1, ox: 0, oy: 0, sx: 0, sy: 0, skip: true, rects: [], sel: [], frames: [] },
    pack: { frames: [], layout: "grid", cols: 0, pad: 1, trim: true, pot: false, sheet: null, placed: [] },
    anim: { fps: 10, play: true, ping: false, i: 0, dir: 1, gifScale: 4, last: 0, acc: 0 },
  };

  // ---------- image helpers ----------
  function readImage(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { const c = canvasOf(img.naturalWidth, img.naturalHeight); ctx(c).drawImage(img, 0, 0); URL.revokeObjectURL(img.src); res(c); };
      img.onerror = () => rej(new Error("Cannot read " + file.name));
      img.src = URL.createObjectURL(file);
    });
  }
  const isImage = (f) => /^image\/(png|gif|webp|bmp|jpeg)$/.test(f.type);
  const baseName = (f) => (f.webkitRelativePath || f.name).split("/").pop().replace(/\.[^.]+$/, "");

  function crop(src, r) {
    const c = canvasOf(r.w, r.h);
    ctx(c).drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    return c;
  }

  // bounding box of non-transparent pixels
  function trimRect(c) {
    const { width: w, height: h } = c, d = ctx(c).getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? { x: 0, y: 0, w: 1, h: 1, empty: true } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  // ---------- SLICE ----------
  function sheetInfo() {
    const s = S.slice, d = s.data.data, W = s.sheet.width;
    let opaque = true;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
    const bg = (d[0] << 16) | (d[1] << 8) | d[2];
    const fg = opaque
      ? (i) => ((d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2]) !== bg
      : (i) => d[i * 4 + 3] > 0;
    return { W, H: s.sheet.height, fg };
  }

  function isEmpty(r, info) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (info.fg(y * info.W + x)) return false;
    return true;
  }

  function gridRects() {
    const s = S.slice, W = s.sheet.width, H = s.sheet.height;
    let cw = s.cw, ch = s.ch;
    if (s.mode === "count") {
      cw = Math.floor((W - s.ox - (s.cols - 1) * s.sx) / s.cols);
      ch = Math.floor((H - s.oy - (s.rows - 1) * s.sy) / s.rows);
    }
    const out = [];
    if (cw < 1 || ch < 1) return out;
    for (let y = s.oy; y + ch <= H; y += ch + s.sy)
      for (let x = s.ox; x + cw <= W; x += cw + s.sx) {
        out.push({ x, y, w: cw, h: ch });
        if (out.length >= MAX_RECTS) return out;
      }
    return out;
  }

  // separate sprites = 8-connected regions, merged when 1px apart, sorted in reading order
  function autoRects() {
    const info = sheetInfo(), { W, H, fg } = info, seen = new Uint8Array(W * H), stack = [];
    let boxes = [];
    for (let i = 0; i < W * H; i++) {
      if (seen[i] || !fg(i)) continue;
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      seen[i] = 1; stack.push(i);
      while (stack.length) {
        const p = stack.pop(), x = p % W, y = (p / W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const q = ny * W + nx;
          if (!seen[q] && fg(q)) { seen[q] = 1; stack.push(q); }
        }
      }
      boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
      if (boxes.length > MAX_RECTS * 4) break;
    }
    // merge boxes that touch or are 1px apart (eyes, sparks…)
    let merged = true;
    while (merged && boxes.length < 3000) {
      merged = false;
      outer: for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
        const A = boxes[a], B = boxes[b];
        if (A.x - 2 < B.x + B.w && B.x - 2 < A.x + A.w && A.y - 2 < B.y + B.h && B.y - 2 < A.y + A.h) {
          const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y);
          boxes[a] = { x, y, w: Math.max(A.x + A.w, B.x + B.w) - x, h: Math.max(A.y + A.h, B.y + B.h) - y };
          boxes.splice(b, 1);
          merged = true;
          break outer;
        }
      }
    }
    // reading order: rows by vertical overlap, then left → right
    boxes.sort((a, b) => a.y - b.y);
    const rows = [];
    for (const b of boxes) {
      const row = rows.find((r) => b.y < r.bottom - Math.min(r.h, b.h) / 2);
      if (row) { row.items.push(b); row.bottom = Math.max(row.bottom, b.y + b.h); }
      else rows.push({ items: [b], bottom: b.y + b.h, h: b.h });
    }
    return rows.flatMap((r) => r.items.sort((a, b) => a.x - b.x)).slice(0, MAX_RECTS);
  }

  function guessCell() {
    const s = S.slice, W = s.sheet.width, H = s.sheet.height, boxes = autoRects();
    if (!boxes.length) return toast("No sprites found");
    const mw = Math.max(...boxes.map((b) => b.w)), mh = Math.max(...boxes.map((b) => b.h));
    const fit = (n, total) => { for (let c = n; c <= total; c++) if (total % c === 0) return c; return n; };
    s.mode = "size"; s.ox = s.oy = s.sx = s.sy = 0;
    s.cw = fit(mw, W); s.ch = fit(mh, H);
    syncSliceUI(); recomputeSlice();
    toast(`Cell ${s.cw}×${s.ch}`);
  }

  function recomputeSlice(keepSel = false) {
    const s = S.slice;
    if (!s.sheet) return;
    const old = s.sel;
    s.rects = s.mode === "auto" ? autoRects() : gridRects();
    if (!(keepSel && old.length === s.rects.length)) {
      const info = sheetInfo();
      s.sel = s.rects.map((r) => !(s.skip && s.mode !== "auto" && isEmpty(r, info)));
    }
    buildSliceFrames();
  }

  function buildSliceFrames() {
    const s = S.slice;
    s.frames = [];
    s.rects.forEach((r, i) => { if (s.sel[i]) s.frames.push({ name: `${s.name}_${pad2(s.frames.length)}`, canvas: crop(s.sheet, r), rect: r, ri: i }); });
    resetAnim(); renderAll();
  }

  function setSheet(canvas, name) {
    const s = S.slice;
    s.sheet = canvas; s.name = name || "sheet";
    s.data = ctx(canvas).getImageData(0, 0, canvas.width, canvas.height);
    S.viewTab = null; // new sheet: fit the view
    recomputeSlice();
  }

  // ---------- PACK ----------
  function addPackFrames(list) {
    for (const f of list) S.pack.frames.push({ name: f.name, canvas: f.canvas, trim: trimRect(f.canvas) });
    S.viewTab = null;
    layoutPack(); resetAnim(); renderAll();
  }

  function shelf(items, width, pad) {
    let x = pad, y = pad, rowH = 0, W = 0;
    const pos = [];
    for (const it of items) {
      if (x > pad && x + it.w + pad > width) { x = pad; y += rowH + pad; rowH = 0; }
      pos.push({ x, y });
      x += it.w + pad; rowH = Math.max(rowH, it.h); W = Math.max(W, x);
    }
    return { pos, W, H: y + rowH + pad };
  }

  function layoutPack() {
    const p = S.pack, n = p.frames.length, pad = p.pad;
    p.placed = []; p.sheet = null;
    if (!n) return;
    let W, H;
    if (p.layout === "grid") {
      const cw = Math.max(...p.frames.map((f) => f.canvas.width)), ch = Math.max(...p.frames.map((f) => f.canvas.height));
      const cols = p.cols || Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
      W = pad + cols * (cw + pad); H = pad + rows * (ch + pad);
      p.frames.forEach((f, i) => {
        const x = pad + (i % cols) * (cw + pad), y = pad + Math.floor(i / cols) * (ch + pad);
        // frames of different sizes: centered, standing on the cell bottom
        p.placed.push({ x, y, w: cw, h: ch, dx: Math.floor((cw - f.canvas.width) / 2), dy: ch - f.canvas.height, src: { x: 0, y: 0, w: f.canvas.width, h: f.canvas.height }, trimmed: false });
      });
    } else {
      const items = p.frames.map((f, i) => {
        const r = p.trim ? f.trim : { x: 0, y: 0, w: f.canvas.width, h: f.canvas.height };
        return { i, w: r.w, h: r.h, r };
      });
      const order = [...items].sort((a, b) => b.h - a.h || b.w - a.w);
      const area = items.reduce((s, it) => s + (it.w + pad) * (it.h + pad), 0), maxW = Math.max(...items.map((it) => it.w)) + 2 * pad;
      let best = null;
      for (let k = 0.6; k <= 3; k += 0.1) {
        const width = Math.max(maxW, Math.ceil(Math.sqrt(area) * k));
        const res = shelf(order, width, pad);
        const score = res.W * res.H + Math.abs(res.W - res.H); // smallest, then most square
        if (!best || score < best.score) best = { ...res, score };
      }
      W = best.W; H = best.H;
      order.forEach((it, j) => {
        const f = p.frames[it.i];
        p.placed[it.i] = { x: best.pos[j].x, y: best.pos[j].y, w: it.w, h: it.h, dx: 0, dy: 0, src: it.r, trimmed: it.w !== f.canvas.width || it.h !== f.canvas.height };
      });
    }
    if (p.pot) { W = 2 ** Math.ceil(Math.log2(W)); H = 2 ** Math.ceil(Math.log2(H)); }
    if (W > MAX_SHEET || H > MAX_SHEET) { toast(`Sheet would be ${W}×${H} — too big`); return; }
    const c = canvasOf(W, H), g = ctx(c);
    p.frames.forEach((f, i) => {
      const q = p.placed[i];
      g.drawImage(f.canvas, q.src.x, q.src.y, q.src.w, q.src.h, q.x + q.dx, q.y + q.dy, q.src.w, q.src.h);
    });
    p.sheet = c;
  }

  // ---------- current views ----------
  const currentSheet = () => (S.tab === "slice" ? S.slice.sheet : S.pack.sheet);
  const animFrames = () => (S.tab === "slice" ? S.slice.frames : S.pack.frames);

  const viewer = new PixelViewer($("#view"), {
    zoomLabel: $("#zoom"), posLabel: $("#pos"),
    bg: () => BGS[S.bg],
    overlay: drawOverlay,
    onClick: (x, y) => {
      if (S.tab !== "slice") return;
      const s = S.slice, i = s.rects.findIndex((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
      if (i < 0) return;
      s.sel[i] = !s.sel[i];
      buildSliceFrames();
    },
  });

  function drawOverlay(g, v) {
    const z = v.z, vw = v.vw, vh = v.vh;
    const rects = S.tab === "slice" ? S.slice.rects : S.pack.placed;
    const sel = S.tab === "slice" ? S.slice.sel : null;
    const frames = animFrames(), cur = frames[S.anim.i];
    const curRect = cur ? (S.tab === "slice" ? cur.rect : S.pack.placed[S.anim.i]) : null;
    g.font = "11px 'IBM Plex Mono', monospace";
    let n = 0;
    rects.forEach((r, i) => {
      if (!r) return;
      const on = sel ? sel[i] : true;
      const num = on ? n++ : -1;
      const X = v.ox + r.x * z, Y = v.oy + r.y * z, w = r.w * z, h = r.h * z;
      if (X > vw || Y > vh || X + w < 0 || Y + h < 0) return;
      if (on && sel) { g.fillStyle = "rgba(194,20,46,.13)"; g.fillRect(X, Y, w, h); }
      g.strokeStyle = on ? "rgba(255,75,43,.85)" : "rgba(201,164,92,.3)";
      g.lineWidth = 1;
      g.strokeRect(Math.round(X) + 0.5, Math.round(Y) + 0.5, Math.max(0, Math.round(w) - 1), Math.max(0, Math.round(h) - 1));
      if (on && w >= 26 && h >= 18) { g.fillStyle = "#e8dcc4"; g.fillText(String(num), X + 4, Y + 13); }
    });
    if (curRect) {
      g.strokeStyle = "#c9a45c"; g.lineWidth = 2;
      g.strokeRect(v.ox + curRect.x * z, v.oy + curRect.y * z, curRect.w * z, curRect.h * z);
    }
  }

  // ---------- animation preview ----------
  const anim = $("#anim");
  function resetAnim() { S.anim.i = Math.min(S.anim.i, Math.max(0, animFrames().length - 1)); S.anim.dir = 1; }

  function step(d) {
    const n = animFrames().length, a = S.anim;
    if (n < 2) { a.i = 0; return; }
    if (a.ping) {
      if (a.i + a.dir * d >= n || a.i + a.dir * d < 0) a.dir = -a.dir;
      a.i = Math.min(n - 1, Math.max(0, a.i + a.dir * d));
    } else a.i = (a.i + d + n) % n;
  }

  function drawAnim() {
    const dpr = window.devicePixelRatio || 1, W = anim.clientWidth, H = anim.clientHeight;
    if (anim.width !== Math.round(W * dpr) || anim.height !== Math.round(H * dpr)) { anim.width = Math.round(W * dpr); anim.height = Math.round(H * dpr); anim._pat = null; }
    const g = anim.getContext("2d"), bg = BGS[S.bg], frames = animFrames();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = bg === "checker" ? anim._pat || (anim._pat = g.createPattern(hgsChecker(), "repeat")) : bg;
    g.fillRect(0, 0, W, H);
    const f = frames[S.anim.i];
    $("#fNow").textContent = frames.length ? `${S.anim.i + 1} / ${frames.length}` : "—";
    if (!f) return;
    const fw = Math.max(...frames.map((x) => x.canvas.width)), fh = Math.max(...frames.map((x) => x.canvas.height));
    let z = Math.min((W - 20) / fw, (H - 20) / fh);
    z = z >= 1 ? Math.floor(z) : z;
    const x0 = Math.round((W - fw * z) / 2), y0 = Math.round((H - fh * z) / 2);
    const c = f.canvas;
    g.drawImage(c, x0 + Math.floor((fw - c.width) / 2) * z, y0 + (fh - c.height) * z, c.width * z, c.height * z);
  }

  function tick(t) {
    const a = S.anim;
    if (a.play && animFrames().length > 1) {
      a.acc += Math.min(250, t - (a.last || t));
      const dt = 1000 / a.fps;
      let moved = false;
      while (a.acc >= dt) { a.acc -= dt; step(1); moved = true; }
      if (moved) { drawAnim(); viewer.draw(); markThumb(); }
    }
    a.last = t;
    requestAnimationFrame(tick);
  }

  // ---------- frame strip ----------
  function renderStrip() {
    const frames = animFrames(), strip = $("#strip");
    $("#fCount").textContent = frames.length;
    strip.innerHTML = "";
    if (!frames.length) { strip.innerHTML = `<p class="muted" style="font-size:16px">${S.tab === "slice" ? "No frames selected." : "Add frame images — or send frames from the Slice tab."}</p>`; return; }
    frames.forEach((f, i) => {
      const b = document.createElement("button");
      b.className = "thumb"; b.dataset.i = i; b.title = f.name;
      const c = f.canvas, k = Math.min(56 / c.width, 56 / c.height), t = canvasOf(c.width, c.height);
      t.getContext("2d").drawImage(c, 0, 0);
      t.style.width = Math.max(1, Math.round(c.width * k)) + "px";
      t.style.height = Math.max(1, Math.round(c.height * k)) + "px";
      b.append(t);
      b.insertAdjacentHTML("beforeend", `<span class="n">${i}</span>${S.tab === "pack" ? `<span class="x" data-del="${i}" title="Remove">×</span>` : ""}`);
      strip.append(b);
    });
    markThumb();
  }
  function markThumb() { $$("#strip .thumb").forEach((b) => b.classList.toggle("on", +b.dataset.i === S.anim.i)); }

  // ---------- render everything ----------
  function renderAll() {
    const sheet = currentSheet();
    $("#sheetSize").textContent = sheet ? `${sheet.width}×${sheet.height}` : "—";
    $("#viewLbl").textContent = S.tab === "slice" ? `Sheet · ${S.slice.name}` : "Packed sheet";
    $("#hint").textContent = sheet ? "" : S.tab === "slice" ? "Drop a sprite sheet here" : "Drop frame images or a folder here";
    $("#view").classList.toggle("empty", !sheet);
    if (viewer.src !== sheet) viewer.setImage(sheet, !!viewer.src && S.viewTab === S.tab); else viewer.draw();
    S.viewTab = S.tab;
    renderStrip(); drawAnim();
  }

  function syncSliceUI() {
    const s = S.slice;
    $$("#modes .chip").forEach((c) => c.classList.toggle("on", c.dataset.mode === s.mode));
    $$("#sliceOpts [data-m]").forEach((el) => { el.hidden = s.mode === "auto" ? true : el.dataset.m !== "grid" && el.dataset.m !== s.mode; });
    $("#autoTip").hidden = s.mode !== "auto";
    $$("#sliceOpts [data-k]").forEach((el) => { el.value = s[el.dataset.k]; });
    $("#skipBtn").classList.toggle("on", s.skip);
  }
  function syncPackUI() {
    const p = S.pack;
    $$("#layouts .chip").forEach((c) => c.classList.toggle("on", c.dataset.layout === p.layout));
    $$("#packOpts [data-l]").forEach((el) => { el.hidden = el.dataset.l !== p.layout; });
    $$("#packOpts [data-p]").forEach((el) => { el.value = p[el.dataset.p]; });
    $("#trimBtn").classList.toggle("on", p.trim);
    $("#potBtn").classList.toggle("on", p.pot);
  }

  function setTab(tab) {
    S.tab = tab;
    $$("#tabs .chip").forEach((c) => c.classList.toggle("on", c.dataset.tab === tab));
    $$("[data-for]").forEach((el) => { el.hidden = el.dataset.for !== tab; });
    $("#viewTip").textContent = tab === "slice" ? "Click a cell to include / exclude it" : "Gold frame = current animation frame";
    S.anim.i = 0;
    renderAll();
  }

  // ---------- export ----------
  const exportBase = () => (S.tab === "slice" ? S.slice.name : "sheet");

  function hashJson(entries, W, H, image) {
    const frames = {};
    for (const e of entries) frames[e.name + ".png"] = {
      frame: { x: e.x, y: e.y, w: e.w, h: e.h }, rotated: false, trimmed: !!e.trimmed,
      spriteSourceSize: e.sss || { x: 0, y: 0, w: e.w, h: e.h }, sourceSize: e.ss || { w: e.w, h: e.h },
      duration: Math.round(1000 / S.anim.fps),
    };
    return JSON.stringify({
      frames,
      meta: { app: "HGS Tools · Sprite Sheets", version: "1.0", image, format: "RGBA8888", size: { w: W, h: H }, scale: "1" },
    }, null, 2);
  }

  function currentJson() {
    if (S.tab === "slice") {
      const s = S.slice;
      return hashJson(s.frames.map((f) => ({ name: f.name, ...f.rect })), s.sheet.width, s.sheet.height, s.name + ".png");
    }
    const p = S.pack;
    return hashJson(p.frames.map((f, i) => {
      const q = p.placed[i];
      return q.trimmed || p.layout === "tight"
        ? { name: f.name, x: q.x, y: q.y, w: q.w, h: q.h, trimmed: q.trimmed, sss: { x: q.src.x, y: q.src.y, w: q.src.w, h: q.src.h }, ss: { w: f.canvas.width, h: f.canvas.height } }
        : { name: f.name, x: q.x, y: q.y, w: q.w, h: q.h };
    }), p.sheet.width, p.sheet.height, "sheet.png");
  }

  function uniformFrames(frames, k) {
    const fw = Math.max(...frames.map((f) => f.canvas.width)), fh = Math.max(...frames.map((f) => f.canvas.height));
    return frames.map((f) => {
      const c = canvasOf(fw * k, fh * k), g = ctx(c), s = f.canvas;
      g.imageSmoothingEnabled = false;
      g.drawImage(s, Math.floor((fw - s.width) / 2) * k, (fh - s.height) * k, s.width * k, s.height * k);
      return c;
    });
  }

  const EXPORT = {
    async sheet() { if (!S.pack.sheet) return toast("Nothing packed yet"); download("sheet.png", await toBlob(S.pack.sheet)); },
    json() {
      if (!currentSheet() || !animFrames().length) return toast("No frames");
      download(exportBase() + ".json", currentJson(), "application/json");
    },
    async bundle() {
      if (!S.pack.sheet) return toast("Nothing packed yet");
      download("sheet.zip", await makeZip([{ name: "sheet.png", data: await toBlob(S.pack.sheet) }, { name: "sheet.json", data: currentJson() }]));
    },
    async frames() {
      const frames = animFrames();
      if (!frames.length) return toast("No frames");
      toast("Packing ZIP…");
      const files = [];
      for (const f of frames) files.push({ name: f.name + ".png", data: await toBlob(f.canvas) });
      download(exportBase() + "-frames.zip", await makeZip(files));
    },
    async strip() {
      const frames = S.slice.frames;
      if (!frames.length) return toast("No frames");
      const cells = uniformFrames(frames, 1), w = cells[0].width, c = canvasOf(w * cells.length, cells[0].height);
      cells.forEach((f, i) => ctx(c).drawImage(f, i * w, 0));
      download(exportBase() + "-strip.png", await toBlob(c));
    },
    async gif() {
      const frames = animFrames();
      if (!frames.length) return toast("No frames");
      const k = S.anim.gifScale, cells = uniformFrames(frames, k);
      if (cells[0].width * cells[0].height * cells.length > 60e6) return toast("Too big for GIF — lower the scale");
      const seq = S.anim.ping && cells.length > 2 ? [...cells, ...cells.slice(1, -1).reverse()] : cells;
      toast("Encoding GIF…");
      await new Promise((r) => setTimeout(r, 30));
      const datas = seq.map((c) => ctx(c).getImageData(0, 0, c.width, c.height));
      download(exportBase() + ".gif", makeGif(datas, { delay: Math.max(2, Math.round(100 / S.anim.fps)) }));
    },
    topack() {
      const frames = S.slice.frames;
      if (!frames.length) return toast("No frames");
      S.pack.frames = [];
      setTab("pack");
      addPackFrames(frames.map((f) => ({ name: f.name, canvas: f.canvas })));
      syncPackUI();
      toast(frames.length + " frames sent to Pack");
    },
  };

  // ---------- loading ----------
  async function loadSheet(file) {
    try { setSheet(await readImage(file), baseName(file)); syncSliceUI(); }
    catch (e) { toast(e.message); }
  }
  async function loadFrames(list) {
    const files = [...list].filter(isImage).sort((a, b) => natural(a.webkitRelativePath || a.name, b.webkitRelativePath || b.name));
    if (!files.length) return toast("No images found");
    const out = [];
    for (const f of files) { try { out.push({ name: baseName(f), canvas: await readImage(f) }); } catch (e) { toast(e.message); } }
    addPackFrames(out);
    toast(out.length + (out.length === 1 ? " frame" : " frames") + " added");
  }

  // ---------- demo: 8-frame bobbing skull ----------
  function demoSheet() {
    const sk = ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", ".XEEXXEEX.", ".XEEXXEEX.", ".XXX..XXX.", "..XXXXXX..", "..X.XX.X..", "....RR....", "...R..R..."];
    const N = 8, C = 24, c = canvasOf(N * C, C), g = ctx(c);
    for (let i = 0; i < N; i++) {
      const bob = Math.round(Math.sin((i / N) * Math.PI * 2) * 2), x0 = i * C + 2, y0 = 1 + bob;
      g.fillStyle = "rgba(0,0,0,.5)";
      const sw = 12 - bob * 2;
      g.fillRect(i * C + 12 - sw / 2, 22, sw, 2);
      sk.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === ".") return;
        g.fillStyle = ch === "X" ? "#e8dcc4" : ch === "R" ? "#c2142e" : i % 4 < 2 ? "#8b0a1a" : "#ff4b2b";
        g.fillRect(x0 + x * 2, y0 + y * 2, 2, 2);
      }));
    }
    return c;
  }

  // ---------- controls ----------
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) setTab(b.dataset.tab); });

  $("#modes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]"); if (!b) return;
    S.slice.mode = b.dataset.mode; syncSliceUI(); recomputeSlice();
  });
  $("#sliceOpts").addEventListener("input", (e) => {
    const k = e.target.dataset.k; if (!k) return;
    S.slice[k] = int(e.target.value, ["cw", "ch", "cols", "rows"].includes(k) ? 1 : 0, 4096);
    recomputeSlice();
  });
  $("#skipBtn").addEventListener("click", () => { S.slice.skip = !S.slice.skip; syncSliceUI(); recomputeSlice(); });
  $("#guessBtn").addEventListener("click", guessCell);

  $("#layouts").addEventListener("click", (e) => {
    const b = e.target.closest("[data-layout]"); if (!b) return;
    S.pack.layout = b.dataset.layout; syncPackUI(); layoutPack(); renderAll();
  });
  $("#packOpts").addEventListener("input", (e) => {
    const k = e.target.dataset.p; if (!k) return;
    S.pack[k] = int(e.target.value, 0, k === "pad" ? 64 : 256);
    layoutPack(); renderAll();
  });
  $("#trimBtn").addEventListener("click", () => { S.pack.trim = !S.pack.trim; syncPackUI(); layoutPack(); renderAll(); });
  $("#potBtn").addEventListener("click", () => { S.pack.pot = !S.pack.pot; syncPackUI(); layoutPack(); renderAll(); });

  $(".ss-frames").addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      S.pack.frames.splice(+del.dataset.del, 1);
      layoutPack(); resetAnim(); renderAll(); return;
    }
    const th = e.target.closest(".thumb");
    if (th) { S.anim.i = +th.dataset.i; setPlay(false); drawAnim(); viewer.draw(); markThumb(); return; }
    const b = e.target.closest("[data-strip]"); if (!b) return;
    const act = b.dataset.strip, s = S.slice, p = S.pack;
    if (S.tab === "slice") {
      if (act === "all") s.sel = s.rects.map(() => true);
      if (act === "none") s.sel = s.rects.map(() => false);
      if (act === "reverse") { s.rects.reverse(); s.sel.reverse(); }
      buildSliceFrames();
    } else {
      if (act === "sort") p.frames.sort((a, b) => natural(a.name, b.name));
      if (act === "reverse") p.frames.reverse();
      if (act === "clear") p.frames = [];
      layoutPack(); resetAnim(); renderAll();
    }
  });

  function setPlay(on) {
    S.anim.play = on;
    const b = $("#playBtn");
    b.classList.toggle("on", on);
    b.textContent = on ? "❚❚ Pause" : "▶ Play";
  }
  $("#playBtn").addEventListener("click", () => setPlay(!S.anim.play));
  $("#pingBtn").addEventListener("click", (e) => { S.anim.ping = !S.anim.ping; e.currentTarget.classList.toggle("on", S.anim.ping); });
  $("#prevBtn").addEventListener("click", () => { setPlay(false); step(-1); drawAnim(); viewer.draw(); markThumb(); });
  $("#nextBtn").addEventListener("click", () => { setPlay(false); step(1); drawAnim(); viewer.draw(); markThumb(); });
  $("#fps").addEventListener("input", (e) => {
    S.anim.fps = +e.target.value;
    $("#fpsVal").textContent = S.anim.fps + " fps";
    e.target.style.setProperty("--p", ((S.anim.fps - 1) / 59) * 100 + "%");
  });
  $("#fps").style.setProperty("--p", (9 / 59) * 100 + "%");

  $("#bgs").innerHTML = Object.keys(BGS).map((k) => `<button class="chip sm ${k === S.bg ? "on" : ""}" data-bg="${k}">${k}</button>`).join("");
  $("#bgs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-bg]"); if (!b) return;
    S.bg = b.dataset.bg;
    $$("#bgs .chip").forEach((c) => c.classList.toggle("on", c === b));
    viewer.draw(); drawAnim();
  });

  $("#gifScales").innerHTML = [1, 2, 4, 8].map((k) => `<button class="chip sm ${k === S.anim.gifScale ? "on" : ""}" data-gs="${k}">×${k}</button>`).join("");
  $("#gifScales").addEventListener("click", (e) => {
    const b = e.target.closest("[data-gs]"); if (!b) return;
    S.anim.gifScale = +b.dataset.gs;
    $$("#gifScales .chip").forEach((c) => c.classList.toggle("on", c === b));
  });
  $$("[data-exp]").forEach((b) => b.addEventListener("click", () => Promise.resolve().then(() => EXPORT[b.dataset.exp]()).catch((e) => toast(e.message || "Failed"))));

  $(".view-bar").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    ({ in: () => viewer.zoomBy(1.5), out: () => viewer.zoomBy(1 / 1.5), fit: () => viewer.fit(), one: () => viewer.actual() })[b.dataset.act]();
  });

  $("#openSheet").addEventListener("click", () => $("#sheetIn").click());
  $("#addFrames").addEventListener("click", () => $("#framesIn").click());
  $("#addFolder").addEventListener("click", () => $("#folderIn").click());
  $("#sheetIn").addEventListener("change", (e) => { if (e.target.files[0]) loadSheet(e.target.files[0]); e.target.value = ""; });
  $("#framesIn").addEventListener("change", (e) => { loadFrames(e.target.files); e.target.value = ""; });
  $("#folderIn").addEventListener("change", (e) => { loadFrames(e.target.files); e.target.value = ""; });

  const view = $("#view");
  ["dragenter", "dragover"].forEach((t) => view.addEventListener(t, (e) => { e.preventDefault(); view.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => view.addEventListener(t, () => view.classList.remove("over")));
  view.addEventListener("drop", (e) => {
    e.preventDefault();
    const files = [...e.dataTransfer.files].filter(isImage);
    if (!files.length) return toast("No images found");
    if (S.tab === "slice") loadSheet(files[0]); else loadFrames(files);
  });
  view.addEventListener("click", () => { if (!currentSheet()) (S.tab === "slice" ? $("#sheetIn") : $("#framesIn")).click(); });
  window.addEventListener("resize", drawAnim);

  // ---------- start ----------
  setSheet(demoSheet(), "demo_skull");
  syncSliceUI(); syncPackUI();
  setTab("slice");
  requestAnimationFrame(tick);
})();
