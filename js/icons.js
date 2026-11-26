// Icon Forge — HGS Tools
// One source image → icons for Windows, macOS, iOS, Android, Web, Linux, Steam and a plain PNG set.
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const ctx = (c) => c.getContext("2d");
  const toBlob = (c, type = "image/png", q) => new Promise((res) => c.toBlob(res, type, q));
  const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";

  const D = { src: null, small: null, fit: "contain", pad: 0, shape: "none", color: "#070507", transparent: true, pixel: false, name: "My Game" };

  // ---------- resampling ----------
  // smooth: halve step by step (sharp, no aliasing); pixel: nearest, whole-number scale when it fits
  function mip(src, tw, th) {
    src._mips = src._mips || [src];
    let i = 0;
    while (true) {
      const c = src._mips[i];
      if (c.width / 2 < tw || c.height / 2 < th) return c;
      if (!src._mips[i + 1]) {
        const n = canvasOf(Math.ceil(c.width / 2), Math.ceil(c.height / 2)), g = ctx(n);
        g.imageSmoothingQuality = "high";
        g.drawImage(c, 0, 0, n.width, n.height);
        src._mips[i + 1] = n;
      }
      i++;
    }
  }

  function drawSource(g, x, y, w, h, size) {
    const src = D.small && size <= 32 ? D.small : D.src;
    if (!src) return;
    const p = src === D.small ? 0 : D.pad / 100;
    x += w * p; y += h * p; w *= 1 - 2 * p; h *= 1 - 2 * p;
    const sw = src.width, sh = src.height;
    let k = D.fit === "contain" ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh);
    if (D.pixel && k >= 1 && D.fit === "contain") k = Math.floor(k);
    const dw = sw * k, dh = sh * k;
    let dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
    g.save();
    if (D.fit === "cover") { g.beginPath(); g.rect(x, y, w, h); g.clip(); }
    if (D.pixel) {
      g.imageSmoothingEnabled = false;
      if (k >= 1) { dx = Math.round(dx); dy = Math.round(dy); }
      g.drawImage(src, dx, dy, dw, dh);
    } else {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(mip(src, dw, dh), dx, dy, dw, dh);
    }
    g.restore();
  }

  function roundPath(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function shapePath(g, x, y, s, shape) {
    if (shape === "circle") { g.beginPath(); g.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); }
    else if (shape === "rounded") roundPath(g, x, y, s, s, s * 0.2237);
    else { g.beginPath(); g.rect(x, y, s, s); }
  }

  // ---------- one icon ----------
  // variants: plain · opaque · macos · androidSquare · androidRound · adaptiveFg · maskable
  function render(size, variant = "plain") {
    const c = canvasOf(size, size), g = ctx(c), S = size;
    const filled = (x, y, s, shape, fill = true) => {
      g.save(); shapePath(g, x, y, s, shape); g.clip();
      if (fill) { g.fillStyle = D.color; g.fillRect(x, y, s, s); }
      drawSource(g, x, y, s, s, size); g.restore();
    };
    switch (variant) {
      case "plain": filled(0, 0, S, D.shape, !D.transparent); break;
      case "opaque": g.fillStyle = D.color; g.fillRect(0, 0, S, S); drawSource(g, 0, 0, S, S, size); break;
      case "macos": { // Big Sur grid: 824/1024 rounded square, soft shadow
        const m = (S * 100) / 1024, s = (S * 824) / 1024;
        g.save();
        g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = S * 0.03; g.shadowOffsetY = S * 0.012;
        roundPath(g, m, m, s, s, s * 0.225); g.fillStyle = D.color; g.fill();
        g.restore();
        g.save(); roundPath(g, m, m, s, s, s * 0.225); g.clip(); drawSource(g, m, m, s, s, size); g.restore();
        break;
      }
      case "androidSquare": { const m = S / 24, s = S - 2 * m; g.save(); roundPath(g, m, m, s, s, s * 0.18); g.clip(); g.fillStyle = D.color; g.fillRect(m, m, s, s); drawSource(g, m, m, s, s, size); g.restore(); break; }
      case "androidRound": { const m = S / 24; filled(m, m, S - 2 * m, "circle"); break; }
      case "adaptiveFg": { const s = (S * 66) / 108, m = (S - s) / 2; drawSource(g, m, m, s, s, size); break; }
      case "maskable": g.fillStyle = D.color; g.fillRect(0, 0, S, S); drawSource(g, S * 0.1, S * 0.1, S * 0.8, S * 0.8, size); break;
    }
    return c;
  }

  // PNG without alpha (App Store rejects icons with an alpha channel)
  async function pngRGB(c) {
    const w = c.width, h = c.height, d = ctx(c).getImageData(0, 0, w, h).data, row = w * 3 + 1;
    const raw = new Uint8Array(row * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4, o = y * row + 1 + x * 3;
      raw[o] = d[s]; raw[o + 1] = d[s + 1]; raw[o + 2] = d[s + 2];
    }
    const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    const chunk = (type, data) => {
      const t = new TextEncoder().encode(type), body = new Uint8Array(4 + data.length);
      body.set(t); body.set(data, 4);
      const v = new DataView(new ArrayBuffer(4)); v.setUint32(0, data.length);
      const c = new DataView(new ArrayBuffer(4)); c.setUint32(0, crc32(body));
      return [v, body, c];
    };
    const ihdr = new DataView(new ArrayBuffer(13));
    ihdr.setUint32(0, w); ihdr.setUint32(4, h); ihdr.setUint8(8, 8); ihdr.setUint8(9, 2);
    return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ...chunk("IHDR", new Uint8Array(ihdr.buffer)), ...chunk("IDAT", z), ...chunk("IEND", new Uint8Array(0))], { type: "image/png" });
  }

  // ---------- containers ----------
  async function makeIco(list) { // list: [size, canvas]
    const pngs = [];
    for (const [s, c] of list) pngs.push([s, await bytes(await toBlob(c))]);
    const head = new DataView(new ArrayBuffer(6 + 16 * pngs.length));
    head.setUint16(2, 1, true); head.setUint16(4, pngs.length, true);
    let off = head.byteLength;
    pngs.forEach(([s, d], i) => {
      const o = 6 + i * 16;
      head.setUint8(o, s >= 256 ? 0 : s); head.setUint8(o + 1, s >= 256 ? 0 : s);
      head.setUint16(o + 4, 1, true); head.setUint16(o + 6, 32, true);
      head.setUint32(o + 8, d.length, true); head.setUint32(o + 12, off, true);
      off += d.length;
    });
    return new Blob([head, ...pngs.map((p) => p[1])], { type: "image/x-icon" });
  }

  const ICNS_TYPES = [["icp4", 16], ["icp5", 32], ["icp6", 64], ["ic07", 128], ["ic08", 256], ["ic09", 512], ["ic10", 1024], ["ic11", 32], ["ic12", 64], ["ic13", 256], ["ic14", 512]];
  async function makeIcns(get) {
    const parts = [];
    let total = 8;
    for (const [type, s] of ICNS_TYPES) {
      const d = await bytes(await toBlob(get(s)));
      const h = new DataView(new ArrayBuffer(8));
      for (let i = 0; i < 4; i++) h.setUint8(i, type.charCodeAt(i));
      h.setUint32(4, d.length + 8);
      parts.push(h, d);
      total += d.length + 8;
    }
    const h = new DataView(new ArrayBuffer(8));
    [..."icns"].forEach((ch, i) => h.setUint8(i, ch.charCodeAt(0)));
    h.setUint32(4, total);
    return new Blob([h, ...parts], { type: "image/icns" });
  }

  // ---------- platforms ----------
  const IOS = [["iphone", 20, 2], ["iphone", 20, 3], ["iphone", 29, 2], ["iphone", 29, 3], ["iphone", 40, 2], ["iphone", 40, 3], ["iphone", 60, 2], ["iphone", 60, 3],
    ["ipad", 20, 1], ["ipad", 20, 2], ["ipad", 29, 1], ["ipad", 29, 2], ["ipad", 40, 1], ["ipad", 40, 2], ["ipad", 76, 1], ["ipad", 76, 2], ["ipad", 83.5, 2], ["ios-marketing", 1024, 1]];
  const DPI = [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]];
  const MAC_SET = [[16, 1], [16, 2], [32, 1], [32, 2], [128, 1], [128, 2], [256, 1], [256, 2], [512, 1], [512, 2]];

  const PLATFORMS = [
    { id: "windows", name: "Windows", note: "app.ico · 16–256", on: true,
      async build(add, get) { add("windows/app.ico", await makeIco([16, 20, 24, 32, 40, 48, 64, 96, 128, 256].map((s) => [s, get(s)]))); } },
    { id: "macos", name: "macOS", note: "AppIcon.icns + .iconset", on: true,
      async build(add, get) {
        const m = (s) => get(s, "macos");
        add("macos/AppIcon.icns", await makeIcns(m));
        for (const [p, k] of MAC_SET) add(`macos/AppIcon.iconset/icon_${p}x${p}${k > 1 ? "@2x" : ""}.png`, await toBlob(m(p * k)));
      } },
    { id: "ios", name: "iOS / iPadOS", note: "AppIcon.appiconset + Contents.json", on: true,
      async build(add, get) {
        const images = [], done = new Set();
        for (const [idiom, pt, sc] of IOS) {
          const filename = `Icon-${pt}@${sc}x.png`;
          images.push({ size: `${pt}x${pt}`, idiom, filename, scale: `${sc}x` });
          if (!done.has(filename)) { done.add(filename); add("ios/AppIcon.appiconset/" + filename, await pngRGB(get(Math.round(pt * sc), "opaque"))); }
        }
        add("ios/AppIcon.appiconset/Contents.json", JSON.stringify({ images, info: { version: 1, author: "HGS Tools" } }, null, 2));
      } },
    { id: "android", name: "Android", note: "mipmaps, round, adaptive + XML, Play 512", on: true,
      async build(add, get) {
        for (const [dpi, k] of DPI) {
          const dir = `android/res/mipmap-${dpi}/`;
          add(dir + "ic_launcher.png", await toBlob(get(48 * k, "androidSquare")));
          add(dir + "ic_launcher_round.png", await toBlob(get(48 * k, "androidRound")));
          add(dir + "ic_launcher_foreground.png", await toBlob(get(108 * k, "adaptiveFg")));
        }
        const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
        add("android/res/mipmap-anydpi-v26/ic_launcher.xml", xml);
        add("android/res/mipmap-anydpi-v26/ic_launcher_round.xml", xml);
        add("android/res/values/ic_launcher_background.xml", `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${D.color}</color>\n</resources>\n`);
        add("android/play_store_512.png", await toBlob(get(512, "opaque")));
      } },
    { id: "web", name: "Web / PWA", note: "favicons, manifest, <head> snippet", on: true,
      async build(add, get) {
        add("web/favicon.ico", await makeIco([16, 32, 48].map((s) => [s, get(s)])));
        add("web/favicon-16x16.png", await toBlob(get(16)));
        add("web/favicon-32x32.png", await toBlob(get(32)));
        add("web/apple-touch-icon.png", await pngRGB(get(180, "opaque")));
        add("web/android-chrome-192x192.png", await toBlob(get(192)));
        add("web/android-chrome-512x512.png", await toBlob(get(512)));
        add("web/maskable-512x512.png", await toBlob(get(512, "maskable")));
        add("web/site.webmanifest", JSON.stringify({
          name: D.name, short_name: D.name.slice(0, 12),
          icons: [
            { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
            { src: "/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
          theme_color: D.color, background_color: D.color, display: "standalone",
        }, null, 2));
        add("web/head-snippet.html", `<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="${D.color}">
`);
      } },
    { id: "linux", name: "Linux", note: "hicolor 16–512", on: false,
      async build(add, get) { for (const s of [16, 22, 24, 32, 48, 64, 128, 256, 512]) add(`linux/hicolor/${s}x${s}/apps/${slug(D.name)}.png`, await toBlob(get(s))); } },
    { id: "steam", name: "Steam", note: "community 184 JPG, client .ico", on: false,
      async build(add, get) {
        add("steam/community_icon_184.jpg", await toBlob(get(184, "opaque"), "image/jpeg", 0.92));
        add("steam/client_icon.ico", await makeIco([16, 32].map((s) => [s, get(s)])));
      } },
    { id: "png", name: "PNG set", note: "16–1024 for Unity, Godot, itch", on: true,
      async build(add, get) { for (const s of [16, 32, 48, 64, 128, 256, 512, 1024]) add(`png/icon-${s}.png`, await toBlob(get(s))); } },
  ];

  async function buildAll(ids) {
    const files = [], cache = new Map();
    const get = (s, v = "plain") => { const k = v + s; if (!cache.has(k)) cache.set(k, render(s, v)); return cache.get(k); };
    const add = (name, data) => files.push({ name, data });
    for (const p of PLATFORMS) if (ids.includes(p.id)) await p.build(add, get);
    return files;
  }

  // ---------- preview ----------
  function realRow(el, sizes) {
    el.innerHTML = "";
    for (const s of sizes) {
      const w = document.createElement("div");
      w.className = "if-cell";
      const c = render(s);
      c.style.width = c.style.height = s + "px";
      w.append(c);
      w.insertAdjacentHTML("beforeend", `<span class="mono">${s}</span>`);
      el.append(w);
    }
  }

  function mock(cls, label, canvas, css = 0) {
    const d = document.createElement("div");
    d.className = "if-mock " + cls;
    if (css) canvas.style.width = canvas.style.height = css + "px";
    const art = document.createElement("div");
    art.className = "if-art";
    art.append(canvas);
    d.append(art);
    d.insertAdjacentHTML("beforeend", `<span class="lbl">${label}</span>`);
    return d;
  }

  function adaptivePreview() {
    const S = 216, c = canvasOf(S, S), g = ctx(c);
    g.fillStyle = D.color; g.fillRect(0, 0, S, S);
    g.drawImage(render(S, "adaptiveFg"), 0, 0);
    const out = canvasOf(144, 144), o = ctx(out); // visible circle = 72/108 of the layer
    o.beginPath(); o.arc(72, 72, 72, 0, Math.PI * 2); o.clip();
    o.drawImage(c, (S - 144) / 2, (S - 144) / 2, 144, 144, 0, 0, 144, 144);
    return out;
  }

  let previewTimer = 0;
  function preview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!D.src) return;
      realRow($("#realDark"), [16, 24, 32, 48, 64, 128]);
      realRow($("#realLight"), [16, 24, 32, 48, 64, 128]);
      const z = $("#zoomed");
      z.innerHTML = "";
      for (const s of [16, 32, 48]) {
        const c = render(s);
        c.className = "pix";
        c.style.width = c.style.height = s * 4 + "px";
        const w = document.createElement("div");
        w.className = "if-cell";
        w.append(c);
        w.insertAdjacentHTML("beforeend", `<span class="mono">${s} px · ×4</span>`);
        z.append(w);
      }
      const m = $("#mocks");
      m.innerHTML = "";
      const tab = document.createElement("div");
      tab.className = "if-mock tab";
      const fav = render(32); fav.style.width = fav.style.height = "16px";
      tab.innerHTML = `<div class="if-tab"></div><span class="lbl">Browser tab</span>`;
      tab.firstElementChild.append(fav);
      tab.firstElementChild.insertAdjacentHTML("beforeend", `<span>${D.name.replace(/</g, "&lt;")}</span><i>×</i>`);
      m.append(
        mock("ios", "iOS", render(180, "opaque"), 60),
        mock("droid", "Android round", render(144, "androidRound"), 56),
        mock("droid", "Android adaptive", adaptivePreview(), 56),
        mock("mac", "macOS dock", render(256, "macos"), 72),
        mock("win", "Windows taskbar", render(32), 24),
        tab,
        mock("steam", "Steam", render(184, "opaque"), 46),
      );
    }, 60);
  }

  function drawSourceBox() {
    const cv = $("#srcCv"), box = $("#srcBox"), s = D.src;
    $("#srcHint").style.display = s ? "none" : "";
    $("#srcSize").textContent = s ? `${s.width}×${s.height}${s.width !== s.height ? " · not square" : ""}` : "—";
    if (!s) return;
    const k = Math.min((box.clientWidth - 16) / s.width, (box.clientHeight - 16) / s.height);
    cv.width = s.width; cv.height = s.height;
    ctx(cv).drawImage(s, 0, 0);
    cv.style.width = s.width * k + "px"; cv.style.height = s.height * k + "px";
    cv.classList.toggle("pix", D.pixel || k > 2);
  }

  function updateCount() {
    const on = PLATFORMS.filter((p) => p.on);
    $("#fileCount").textContent = on.length ? `${on.length} platform${on.length > 1 ? "s" : ""}` : "nothing selected";
  }

  // ---------- loading ----------
  function readImage(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) { w = h = 1024; } // SVG without size
        if (/svg/.test(file.type)) { const k = 1024 / Math.max(w, h); w *= k; h *= k; }
        const c = canvasOf(w, h); ctx(c).drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src); res(c);
      };
      img.onerror = () => rej(new Error("Cannot read " + file.name));
      img.src = URL.createObjectURL(file);
    });
  }

  async function loadMain(file) {
    try {
      D.src = await readImage(file);
      setPixel(Math.max(D.src.width, D.src.height) <= 128);
      drawSourceBox(); preview();
      if (D.src.width !== D.src.height) toast("Not square — use Fit: Cover or Contain");
    } catch (e) { toast(e.message); }
  }
  async function loadSmall(file) {
    try {
      D.small = await readImage(file);
      $("#smallSize").textContent = `${D.small.width}×${D.small.height}`;
      $("#smallClear").hidden = false;
      preview();
    } catch (e) { toast(e.message); }
  }

  // ---------- demo ----------
  function demo() {
    const S = 512, c = canvasOf(S, S), g = ctx(c);
    const grd = g.createRadialGradient(S / 2, S * 0.42, S * 0.05, S / 2, S / 2, S * 0.48);
    grd.addColorStop(0, "#c2142e"); grd.addColorStop(1, "#2a0309");
    g.fillStyle = grd; g.beginPath(); g.arc(S / 2, S / 2, S * 0.47, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#c9a45c"; g.lineWidth = S * 0.025; g.stroke();
    const sk = ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", ".XEEXXEEX.", ".XEEXXEEX.", ".XXX..XXX.", "..XXXXXX..", "..X.XX.X.."], p = 26;
    sk.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return;
      g.fillStyle = ch === "X" ? "#e8dcc4" : "#070507";
      g.fillRect(S / 2 - 5 * p + x * p, S * 0.24 + y * p, p, p);
    }));
    D.src = c;
  }

  // ---------- controls ----------
  function chips(el, items, get, set) {
    el.innerHTML = items.map(([v, label]) => `<button class="chip sm ${get() === v ? "on" : ""}" data-v="${v}">${label}</button>`).join("");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      set(b.dataset.v);
      el.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      drawSourceBox(); preview();
    });
  }
  chips($("#fitChips"), [["contain", "Contain"], ["cover", "Cover (crop)"]], () => D.fit, (v) => (D.fit = v));
  chips($("#shapeChips"), [["none", "Square"], ["rounded", "Rounded"], ["circle", "Circle"]], () => D.shape, (v) => (D.shape = v));
  chips($("#resChips"), [["smooth", "Smooth"], ["pixel", "Pixel art"]], () => (D.pixel ? "pixel" : "smooth"), (v) => (D.pixel = v === "pixel"));
  function setPixel(on) {
    D.pixel = on;
    $$("#resChips .chip").forEach((c) => c.classList.toggle("on", (c.dataset.v === "pixel") === on));
  }

  $("#pad").addEventListener("input", (e) => {
    D.pad = +e.target.value;
    $("#padVal").textContent = D.pad + "%";
    e.target.style.setProperty("--p", (D.pad / 30) * 100 + "%");
    preview();
  });
  $("#pad").style.setProperty("--p", "0%");
  $("#color").addEventListener("input", (e) => { D.color = e.target.value; preview(); });
  $("#transBtn").addEventListener("click", (e) => { D.transparent = !D.transparent; e.currentTarget.classList.toggle("on", D.transparent); preview(); });
  $("#appName").addEventListener("input", (e) => { D.name = e.target.value.trim() || "My Game"; preview(); });

  $("#plats").innerHTML = PLATFORMS.map((p) => `
    <button class="if-plat ${p.on ? "on" : ""}" data-p="${p.id}">
      <b>${p.name}</b><span class="muted">${p.note}</span>
    </button>`).join("");
  $("#plats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]"); if (!b) return;
    const p = PLATFORMS.find((x) => x.id === b.dataset.p);
    p.on = !p.on; b.classList.toggle("on", p.on); updateCount();
  });

  $("#zipBtn").addEventListener("click", async () => {
    if (!D.src) return toast("Open an image first");
    const ids = PLATFORMS.filter((p) => p.on).map((p) => p.id);
    if (!ids.length) return toast("Pick at least one platform");
    toast("Forging icons…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      const files = await buildAll(ids);
      download(`${slug(D.name)}-icons.zip`, await makeZip(files));
      toast(files.length + " files forged");
    } catch (e) { toast(e.message || "Failed"); console.error(e); }
  });

  $$("[data-quick]").forEach((b) => b.addEventListener("click", async () => {
    if (!D.src) return toast("Open an image first");
    const q = b.dataset.quick;
    if (q === "ico") download("app.ico", await makeIco([16, 20, 24, 32, 40, 48, 64, 96, 128, 256].map((s) => [s, render(s)])));
    if (q === "icns") download("AppIcon.icns", await makeIcns((s) => render(s, "macos")));
    if (q === "png") download("icon-1024.png", await toBlob(render(1024)));
  }));

  $("#openBtn").addEventListener("click", () => $("#fileIn").click());
  $("#fileIn").addEventListener("change", (e) => { if (e.target.files[0]) loadMain(e.target.files[0]); e.target.value = ""; });
  $("#smallBtn").addEventListener("click", () => $("#smallIn").click());
  $("#smallIn").addEventListener("change", (e) => { if (e.target.files[0]) loadSmall(e.target.files[0]); e.target.value = ""; });
  $("#smallClear").addEventListener("click", () => {
    D.small = null; $("#smallSize").textContent = "—"; $("#smallClear").hidden = true; preview();
  });

  const box = $("#srcBox");
  ["dragenter", "dragover"].forEach((t) => box.addEventListener(t, (e) => { e.preventDefault(); box.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => box.addEventListener(t, () => box.classList.remove("over")));
  box.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadMain(f); });
  box.addEventListener("click", () => $("#fileIn").click());
  window.addEventListener("resize", drawSourceBox);

  demo();
  drawSourceBox();
  updateCount();
  preview();
})();
