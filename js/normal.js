// Normal Maps — HGS Tools
// height = edge bevel (distance from transparent pixels) + detail (luminance) → Sobel → normal map; AO from height cavities.
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const ctx = (c) => c.getContext("2d", { willReadFrequently: true });
  const toBlob = (c) => new Promise((res) => c.toBlob(res, "image/png"));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const BGS = { Dark: "#0b080a", Checker: "checker", Light: "#e8dcc4" };

  const P = {
    strength: 2.5, shape: "round", bevel: 4, detail: 0.5, blur: 1, ao: 0.8, invert: false, wrap: false, dx: false,
    lightColor: "#ffd9a8", lightZ: 0.5, radius: 1.4, ambient: 0.2, spec: 0.35, orbit: true, useAO: true,
    view: "lit", bg: "Dark",
  };
  const FMT = { strength: (v) => v.toFixed(1), bevel: (v) => v + " px", detail: (v) => v.toFixed(2), blur: (v) => (v ? v + " px" : "Off"), ao: (v) => v.toFixed(2),
    lightZ: (v) => v.toFixed(2), radius: (v) => v.toFixed(1), ambient: (v) => v.toFixed(2), spec: (v) => v.toFixed(2) };

  // ---------- math ----------
  // exact Euclidean distance transform (Felzenszwalb), distance to the nearest "outside" pixel
  function dt1d(f, n, d, v, z) {
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  }
  function edt(inside, W, H) {
    const w = W + 2, h = H + 2, n = Math.max(w, h), g = new Float64Array(w * h);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside[y * W + x]) g[(y + 1) * w + x + 1] = 1e20;
    const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) f[y] = g[y * w + x];
      dt1d(f, h, d, v, z);
      for (let y = 0; y < h; y++) g[y * w + x] = d[y];
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) f[x] = g[y * w + x];
      dt1d(f, w, d, v, z);
      for (let x = 0; x < w; x++) g[y * w + x] = d[x];
    }
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = Math.sqrt(g[(y + 1) * w + x + 1]);
    return out;
  }

  // alpha-weighted box blur, 2 passes ≈ gaussian
  function blur(src, wgt, W, H, r, wrap) {
    if (r < 1) return src;
    let a = Float32Array.from(src);
    const b = new Float32Array(W * H), wa = new Float32Array(W * H), wb = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { wa[i] = wgt ? wgt[i] : 1; a[i] *= wa[i]; }
    const idx = (i, n) => (wrap ? ((i % n) + n) % n : clamp(i, 0, n - 1));
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let s = 0, sw = 0;
        for (let k = -r; k <= r; k++) { const j = y * W + idx(x + k, W); s += a[j]; sw += wa[j]; }
        b[y * W + x] = s; wb[y * W + x] = sw;
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let s = 0, sw = 0;
        for (let k = -r; k <= r; k++) { const j = idx(y + k, H) * W + x; s += b[j]; sw += wb[j]; }
        a[y * W + x] = s; wa[y * W + x] = sw;
      }
      // keep the weighted sums for the next pass
    }
    const out = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) out[i] = wa[i] > 1e-6 ? a[i] / wa[i] : 0;
    return out;
  }

  // ---------- maps ----------
  function computeMaps(src) {
    const W = src.width, H = src.height, N = W * H, d = ctx(src).getImageData(0, 0, W, H).data;
    const A = new Float32Array(N), L = new Float32Array(N), inside = new Uint8Array(N);
    let hasAlpha = false;
    for (let i = 0; i < N; i++) {
      const a = d[i * 4 + 3] / 255;
      A[i] = a; inside[i] = a >= 0.5;
      if (a < 1) hasAlpha = true;
      const l = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
      L[i] = P.invert ? 1 - l : l;
    }
    const wrap = P.wrap || !hasAlpha;
    const detail = blur(L, hasAlpha ? A : null, W, H, P.blur, wrap);

    // bevel: rises from 0 at the edge to 1 at "bevel" pixels inside
    const Hm = new Float32Array(N);
    const bevelOn = hasAlpha && !P.wrap && P.shape !== "off";
    const dist = bevelOn ? edt(inside, W, H) : null;
    for (let i = 0; i < N; i++) {
      let hb = 1;
      if (bevelOn) {
        const t = Math.min(1, Math.max(0, dist[i] - 0.5) / P.bevel);
        hb = P.shape === "round" ? Math.sqrt(1 - (1 - t) * (1 - t)) : t;
      }
      Hm[i] = (hasAlpha && !inside[i] && !P.wrap) ? 0 : hb * (1 + 0.0001) + detail[i] * P.detail;
    }

    // normals (Sobel), OpenGL convention internally: +Y = up
    const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N), s = P.strength;
    const at = (x, y) => {
      if (wrap) return Hm[((y + H) % H) * W + ((x + W) % W)];
      if (x < 0 || y < 0 || x >= W || y >= H) return hasAlpha ? 0 : Hm[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)];
      return Hm[y * W + x];
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const tl = at(x - 1, y - 1), t = at(x, y - 1), tr = at(x + 1, y - 1), l = at(x - 1, y), r = at(x + 1, y), bl = at(x - 1, y + 1), b = at(x, y + 1), br = at(x + 1, y + 1);
      const gx = (tr + 2 * r + br - tl - 2 * l - bl) / 4, gy = (bl + 2 * b + br - tl - 2 * t - tr) / 4;
      let vx = -gx * s, vy = gy * s, vz = 1;
      const len = Math.hypot(vx, vy, vz);
      const i = y * W + x;
      nx[i] = vx / len; ny[i] = vy / len; nz[i] = vz / len;
    }

    // AO: darker where the surface is below its surroundings
    const big = Math.max(2, Math.round(Math.max(P.bevel, 3)));
    const around = blur(Hm, null, W, H, big, wrap);
    const ao = new Float32Array(N);
    for (let i = 0; i < N; i++) ao[i] = clamp(1 - Math.max(0, around[i] - Hm[i]) * P.ao * 2, 0, 1);

    // images
    const mk = () => { const c = canvasOf(W, H); return [c, ctx(c).createImageData(W, H)]; };
    const [nC, nD] = mk(), [hC, hD] = mk(), [aC, aD] = mk();
    let hMax = 1e-6;
    for (let i = 0; i < N; i++) hMax = Math.max(hMax, Hm[i]);
    for (let i = 0, o = 0; i < N; i++, o += 4) {
      const alpha = d[o + 3];
      nD.data[o] = (nx[i] * 0.5 + 0.5) * 255;
      nD.data[o + 1] = ((P.dx ? -ny[i] : ny[i]) * 0.5 + 0.5) * 255;
      nD.data[o + 2] = (nz[i] * 0.5 + 0.5) * 255;
      const hv = (Hm[i] / hMax) * 255, av = ao[i] * 255;
      hD.data[o] = hD.data[o + 1] = hD.data[o + 2] = hv;
      aD.data[o] = aD.data[o + 1] = aD.data[o + 2] = av;
      nD.data[o + 3] = hD.data[o + 3] = aD.data[o + 3] = alpha;
    }
    ctx(nC).putImageData(nD, 0, 0); ctx(hC).putImageData(hD, 0, 0); ctx(aC).putImageData(aD, 0, 0);
    return { W, H, d, nx, ny, nz, ao, normal: nC, height: hC, aoMap: aC };
  }

  // ---------- state ----------
  let src = null, name = "sprite", M = null, lit = null, litData = null;
  const light = { x: 0, y: 0, hover: false, t: 0 };
  let dirty = true;

  const viewer = new PixelViewer($("#view"), {
    zoomLabel: $("#zoom"), posLabel: $("#pos"),
    bg: () => BGS[P.bg],
    overlay: (g, v) => {
      if (P.view !== "lit" || !M) return;
      const X = v.ox + light.x * v.z, Y = v.oy + light.y * v.z;
      g.strokeStyle = "rgba(255,217,168,.9)"; g.lineWidth = 1.5;
      g.beginPath(); g.arc(X, Y, 7, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(X, Y, 2, 0, Math.PI * 2); g.fillStyle = "#ffd9a8"; g.fill();
    },
  });

  function rebuild() {
    if (!src) return;
    M = computeMaps(src);
    lit = canvasOf(M.W, M.H); litData = ctx(lit).createImageData(M.W, M.H);
    if (!light.hover && !P.orbit) { light.x = M.W * 0.3; light.y = M.H * 0.3; }
    renderLit();
    showView(true);
  }

  function renderLit() {
    if (!M) return;
    const { W, H, d, nx, ny, nz, ao } = M, o = litData.data;
    const c = parseInt(P.lightColor.slice(1), 16), lr = (c >> 16) / 255, lg = ((c >> 8) & 255) / 255, lb = (c & 255) / 255;
    const size = Math.max(W, H), lz = P.lightZ * size * 0.5, rad = P.radius * size, amb = P.ambient;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const p = i * 4;
      if (!d[p + 3]) { o[p + 3] = 0; continue; }
      const dx = light.x - (x + 0.5), dy = -(light.y - (y + 0.5)), dist = Math.hypot(dx, dy, lz);
      const Lx = dx / dist, Ly = dy / dist, Lz = lz / dist;
      const nd = Math.max(0, nx[i] * Lx + ny[i] * Ly + nz[i] * Lz);
      let att = Math.max(0, 1 - Math.hypot(dx, dy) / rad); att *= att;
      let hx = Lx, hy = Ly, hz = Lz + 1; const hl = Math.hypot(hx, hy, hz);
      const sp = Math.pow(Math.max(0, (nx[i] * hx + ny[i] * hy + nz[i] * hz) / hl), 24) * P.spec * att;
      const occ = P.useAO ? ao[i] : 1, k = nd * att;
      o[p] = clamp(d[p] * (amb * occ + k * lr) + sp * 255 * lr, 0, 255);
      o[p + 1] = clamp(d[p + 1] * (amb * occ + k * lg) + sp * 255 * lg, 0, 255);
      o[p + 2] = clamp(d[p + 2] * (amb * occ + k * lb) + sp * 255 * lb, 0, 255);
      o[p + 3] = d[p + 3];
    }
    ctx(lit).putImageData(litData, 0, 0);
  }

  function viewCanvas() {
    if (!M) return null;
    return { lit, normal: M.normal, height: M.height, ao: M.aoMap, diffuse: src }[P.view];
  }
  function showView(keep) {
    const c = viewCanvas();
    $("#size").textContent = M ? `${M.W}×${M.H}` : "—";
    $("#hint").textContent = src ? "" : "Drop a sprite here";
    $("#view").classList.toggle("empty", !src);
    viewer.setImage(c, keep && !!viewer.src);
  }

  function loop(t) {
    if (M && P.view === "lit") {
      if (P.orbit && !light.hover) {
        light.t = t / 1000;
        light.x = M.W / 2 + Math.cos(light.t * 0.9) * M.W * 0.45;
        light.y = M.H / 2 + Math.sin(light.t * 0.9) * M.H * 0.45;
        dirty = true;
      }
      if (dirty) { renderLit(); viewer.draw(); dirty = false; }
    }
    requestAnimationFrame(loop);
  }

  // recompute maps at most once per frame while sliders move
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; rebuild(); });
  }

  // ---------- loading ----------
  function readImage(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { const c = canvasOf(img.naturalWidth, img.naturalHeight); ctx(c).drawImage(img, 0, 0); URL.revokeObjectURL(img.src); res(c); };
      img.onerror = () => rej(new Error("Cannot read " + file.name));
      img.src = URL.createObjectURL(file);
    });
  }
  const base = (f) => f.name.replace(/\.[^.]+$/, "");
  const MAX = 4096;

  async function load(file) {
    try {
      const c = await readImage(file);
      if (Math.max(c.width, c.height) > MAX) return toast(`Max ${MAX}px`);
      src = c; name = base(file);
      if (Math.max(c.width, c.height) <= 128 && P.blur) setP("blur", 0);
      light.x = c.width * 0.3; light.y = c.height * 0.3;
      viewer.src = null;
      rebuild();
    } catch (e) { toast(e.message); }
  }

  // ---------- demo: shaded pixel skull ----------
  function demo() {
    const sk = ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", ".XEEXXEEX.", ".XEEXXEEX.", ".XXX..XXX.", "..XXXXXX..", "..X.XX.X..", "....RR....", "...R..R..."];
    const k = 6, c = canvasOf(64, 64), g = ctx(c);
    sk.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return;
      g.fillStyle = ch === "X" ? ((x + y) % 3 ? "#e8dcc4" : "#d8ccb2") : ch === "R" ? "#c2142e" : "#2a0309";
      g.fillRect(2 + x * k, 2 + y * k, k, k);
    }));
    // a few cracks for the detail channel
    g.fillStyle = "#9a8f86";
    [[20, 8, 1, 6], [21, 14, 1, 4], [44, 10, 1, 5], [30, 40, 4, 1]].forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
    src = c; name = "demo_skull";
    light.x = 20; light.y = 18;
  }

  // ---------- controls ----------
  function setP(k, v) {
    P[k] = v;
    const el = document.querySelector(`input[data-p="${k}"]`);
    if (el) {
      el.value = v;
      el.style.setProperty("--p", ((v - el.min) / (el.max - el.min)) * 100 + "%");
      el.parentElement.querySelector(".sl-val").textContent = FMT[k](+v);
    }
  }
  const LIGHT_ONLY = new Set(["lightZ", "radius", "ambient", "spec"]);
  $$("input[data-p]").forEach((el) => {
    setP(el.dataset.p, P[el.dataset.p]);
    el.addEventListener("input", () => {
      const k = el.dataset.p;
      setP(k, +el.value);
      if (LIGHT_ONLY.has(k)) dirty = true; else schedule();
    });
  });

  const syncToggles = () => $$("[data-t]").forEach((b) => b.classList.toggle("on", !!P[b.dataset.t]));
  $$("[data-t]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.t;
    P[k] = !P[k]; syncToggles();
    if (k === "orbit" || k === "useAO") dirty = true; else schedule();
  }));
  syncToggles();

  function chips(el, items, key, after) {
    el.innerHTML = items.map(([v, label]) => `<button class="chip sm ${P[key] === v ? "on" : ""}" data-v="${v}">${label}</button>`).join("");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      P[key] = b.dataset.v === "true" ? true : b.dataset.v === "false" ? false : b.dataset.v;
      el.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      after();
    });
  }
  chips($("#views"), [["lit", "Lit"], ["normal", "Normal"], ["height", "Height"], ["ao", "AO"], ["diffuse", "Sprite"]], "view", () => { showView(true); dirty = true; });
  chips($("#shapes"), [["round", "Round"], ["linear", "Linear"], ["off", "Off"]], "shape", schedule);
  chips($("#ys"), [[false, "OpenGL · Y+"], [true, "DirectX · Y−"]], "dx", schedule);
  chips($("#bgs"), Object.keys(BGS).map((k) => [k, k]), "bg", () => viewer.draw());
  $("#lightColor").addEventListener("input", (e) => { P.lightColor = e.target.value; dirty = true; });

  // light follows the mouse in the lit view
  const view = $("#view");
  view.addEventListener("pointermove", (e) => {
    if (!M || P.view !== "lit") return;
    const r = view.getBoundingClientRect();
    light.x = (e.clientX - r.left - viewer.ox) / viewer.z;
    light.y = (e.clientY - r.top - viewer.oy) / viewer.z;
    light.hover = true; dirty = true;
  });
  view.addEventListener("pointerleave", () => { light.hover = false; });

  $(".view-bar").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    ({ in: () => viewer.zoomBy(1.5), out: () => viewer.zoomBy(1 / 1.5), fit: () => viewer.fit(), one: () => viewer.actual() })[b.dataset.act]();
  });

  // ---------- export ----------
  const EXPORT = {
    async normal() { download(name + "_normal.png", await toBlob(M.normal)); },
    async height() { download(name + "_height.png", await toBlob(M.height)); },
    async ao() { download(name + "_ao.png", await toBlob(M.aoMap)); },
    batch() { $("#batchIn").click(); },
  };
  $$("[data-exp]").forEach((b) => b.addEventListener("click", () => {
    if (!M && b.dataset.exp !== "batch") return toast("Open a sprite first");
    Promise.resolve().then(() => EXPORT[b.dataset.exp]()).catch((e) => toast(e.message || "Failed"));
  }));
  $("#zipBtn").addEventListener("click", async () => {
    if (!M) return toast("Open a sprite first");
    download(name + "_maps.zip", await makeZip([
      { name: name + "_normal.png", data: await toBlob(M.normal) },
      { name: name + "_height.png", data: await toBlob(M.height) },
      { name: name + "_ao.png", data: await toBlob(M.aoMap) },
    ]));
  });
  $("#batchIn").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    const out = [];
    for (let i = 0; i < files.length; i++) {
      toast(`Baking ${i + 1} / ${files.length}…`);
      await new Promise((r) => setTimeout(r, 0));
      try {
        const c = await readImage(files[i]), m = computeMaps(c), n = base(files[i]);
        out.push({ name: n + "_normal.png", data: await toBlob(m.normal) }, { name: n + "_height.png", data: await toBlob(m.height) }, { name: n + "_ao.png", data: await toBlob(m.aoMap) });
      } catch (err) { toast(err.message); }
    }
    if (out.length) download("normal-maps.zip", await makeZip(out));
  });

  $("#openBtn").addEventListener("click", () => $("#fileIn").click());
  $("#fileIn").addEventListener("change", (e) => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ""; });
  ["dragenter", "dragover"].forEach((t) => view.addEventListener(t, (e) => { e.preventDefault(); view.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => view.addEventListener(t, () => view.classList.remove("over")));
  view.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); });
  view.addEventListener("click", () => { if (!src) $("#fileIn").click(); });

  demo();
  setP("blur", 0);
  rebuild();
  requestAnimationFrame(loop);
})();
