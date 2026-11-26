// Palette Forge — HGS Tools
(() => {
  const $ = (s) => document.querySelector(s);
  const HARMONIES = ["Gothic", "Analogous", "Triad", "Complement", "Mono", "Chaos"];

  const state = { harmony: "Gothic", count: 8, base: "#8b0a1a", colors: [] }; // colors: [{hex, locked}]

  // ---------- color math ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const wrap = (h) => ((h % 360) + 360) % 360;

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgbToHex = (r, g, b) => "#" + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l * 100];
    const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s * 100, l * 100];
  }
  function hslToHex(h, s, l) {
    s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    const k = (n) => (n + wrap(h) / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
  }
  const hexToHsl = (hex) => rgbToHsl(...hexToRgb(hex));

  function luminance(hex) {
    const c = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  // ---------- naming ----------
  function nameOf(hex) {
    const [h, s, l] = hexToHsl(hex);
    if (s < 12) return l < 12 ? "Abyss" : l < 30 ? "Crypt" : l < 55 ? "Ash" : l < 80 ? "Fog" : "Bone";
    const hues = [[15, "Blood"], [40, "Ember"], [65, "Gilt"], [150, "Moss"], [195, "Venom"], [255, "Drowned"], [290, "Bruise"], [335, "Flesh"], [360, "Blood"]];
    const word = hues.find(([max]) => h < max)[1];
    const pre = l < 14 ? "Abyssal " : l < 30 ? "Dark " : l < 62 ? "" : l < 80 ? "Pale " : "Ghost ";
    return pre + word;
  }

  // ---------- generators: return n hex colors, dark → light ----------
  function generate(n) {
    const [h0, s0] = hexToHsl(state.base);
    const jitter = rnd(-8, 8);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1); // 0 = darkest, 1 = lightest
      let h, s, l;
      switch (state.harmony) {
        case "Gothic": // shadows lean cold/violet, highlights lean warm gold
          h = h0 + jitter + (t < 0.5 ? -20 * (0.5 - t) * 2 : 45 * (t - 0.5) * 2);
          s = clamp(s0, 35, 90) * (0.35 + 0.65 * Math.sin(Math.PI * t));
          l = 3 + t ** 1.25 * 85;
          break;
        case "Analogous":
          h = h0 + jitter + (t - 0.5) * 70;
          s = clamp(s0, 30, 90) * rnd(0.75, 1);
          l = 8 + t * 78;
          break;
        case "Triad":
          h = h0 + jitter + [0, 120, 240][i % 3];
          s = clamp(s0, 35, 85) * rnd(0.7, 1);
          l = 10 + t * 72;
          break;
        case "Complement":
          h = h0 + jitter + (i % 2 ? 180 : 0);
          s = clamp(s0, 30, 85) * rnd(0.7, 1);
          l = 8 + t * 78;
          break;
        case "Mono":
          h = h0 + jitter * 0.3;
          s = clamp(s0, 20, 90) * (0.5 + 0.5 * Math.sin(Math.PI * t));
          l = 4 + t * 86;
          break;
        default: // Chaos
          h = rnd(0, 360); s = rnd(25, 85); l = 6 + t * 80 + rnd(-6, 6);
      }
      out.push(hslToHex(wrap(h), s, l));
    }
    return out;
  }

  function conjure() {
    const n = state.count;
    const fresh = generate(n);
    const old = state.colors;
    state.colors = fresh.map((hex, i) => (old[i] && old[i].locked ? old[i] : { hex, locked: false }));
    render();
  }

  // ---------- extract from image (k-means) ----------
  function fromImage(file) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"), S = 64;
      c.width = S; c.height = S;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S).data, px = [];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]);
      if (!px.length) return toast("No visible pixels");
      const k = Math.min(state.count, px.length);
      let cent = Array.from({ length: k }, (_, i) => px[Math.floor((i + 0.5) * px.length / k)].slice());
      for (let it = 0; it < 12; it++) {
        const sum = cent.map(() => [0, 0, 0, 0]);
        for (const p of px) {
          let bi = 0, bd = Infinity;
          cent.forEach((c, j) => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; bi = j; } });
          sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; sum[bi][3]++;
        }
        cent = cent.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c));
      }
      state.colors = cent.map((c) => ({ hex: rgbToHex(...c), locked: false })).sort((a, b) => luminance(a.hex) - luminance(b.hex));
      render();
      toast("Palette drawn from image");
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }

  // ---------- render ----------
  function render() {
    const sw = $("#swatches");
    sw.innerHTML = state.colors.map((c, i) => `
      <div class="sw">
        <div class="sw-color" style="background:${c.hex}" data-copy="${i}" role="button" tabindex="0" aria-label="Copy ${c.hex}">
          <button class="sw-lock ${c.locked ? "on" : ""}" data-lock="${i}" aria-label="${c.locked ? "Unlock" : "Lock"} color">✠</button>
        </div>
        <span class="sw-name">${nameOf(c.hex)}</span>
        <span class="mono muted" style="font-style:normal">${c.hex.toUpperCase()}</span>
      </div>`).join("");
    renderContrast();
    renderPreview();
    history.replaceState(null, "", "#" + state.colors.map((c) => c.hex.slice(1)).join("-"));
  }

  function renderContrast() {
    const sorted = state.colors.map((c) => c.hex).sort((a, b) => luminance(a) - luminance(b));
    const bg = sorted[0];
    $("#contrast").innerHTML = sorted.slice(1).reverse().map((hex) => {
      const r = contrast(hex, bg);
      const [cls, grade] = r >= 7 ? ["ok", "AAA"] : r >= 4.5 ? ["ok", "AA"] : r >= 3 ? ["bad", "Large only"] : ["bad", "Fail"];
      return `<div class="contrast-row"><span class="pair"><i style="background:${hex}"></i><i style="background:${bg}"></i></span>
        <span class="mono">${r.toFixed(1)}:1</span><span class="lbl ${cls}" style="font-size:10px">${grade}</span></div>`;
    }).join("");
  }

  const SKULL = ["..XXXX..", ".XXXXXX.", "XXXXXXXX", "X..XX..X", "X..XX..X", "XXX..XXX", ".XXXXXX.", ".X.XX.X."];
  function renderPreview() {
    const cv = $("#preview"), g = cv.getContext("2d"), W = cv.width, H = cv.height;
    const p = state.colors.map((c) => c.hex).sort((a, b) => luminance(a) - luminance(b));
    const at = (t) => p[Math.round(t * (p.length - 1))];
    const vivid = [...p].sort((a, b) => hexToHsl(b)[1] - hexToHsl(a)[1])[0];
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, at(0.15)); sky.addColorStop(1, at(0));
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = at(1); g.shadowColor = at(1); g.shadowBlur = 30;
    g.beginPath(); g.arc(W * 0.72, 54, 26, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.fillStyle = at(0.3); // church
    g.fillRect(40, 90, 90, 150); g.fillRect(70, 40, 30, 50);
    g.beginPath(); g.moveTo(66, 40); g.lineTo(85, 8); g.lineTo(104, 40); g.fill();
    g.fillStyle = at(0.15);
    g.fillRect(160, 150, 140, 90); g.fillRect(330, 120, 80, 120);
    g.fillStyle = vivid; g.shadowColor = vivid; g.shadowBlur = 16; // windows
    g.fillRect(76, 120, 14, 26); g.fillRect(352, 150, 12, 18); g.shadowBlur = 0;
    g.fillStyle = at(0.45); g.fillRect(0, 226, W, 14);
    g.fillStyle = at(0.85); // skull
    SKULL.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "X") g.fillRect(220 + x * 5, 186 + y * 5, 5, 5); }));
  }

  // ---------- export ----------
  const hexes = () => state.colors.map((c) => c.hex.toUpperCase());
  const EXPORT = {
    png() {
      const c = document.createElement("canvas"), S = 64;
      c.width = S * state.colors.length; c.height = S;
      const g = c.getContext("2d");
      state.colors.forEach((col, i) => { g.fillStyle = col.hex; g.fillRect(i * S, 0, S, S); });
      c.toBlob((b) => download("hgs-palette.png", b));
    },
    gpl() {
      const lines = ["GIMP Palette", "Name: HGS Palette", "Columns: " + state.colors.length, "#"];
      state.colors.forEach((c) => lines.push(hexToRgb(c.hex).map((v) => String(v).padStart(3)).join(" ") + "\t" + nameOf(c.hex)));
      download("hgs-palette.gpl", lines.join("\n") + "\n");
    },
    css() {
      const css = ":root{\n" + state.colors.map((c, i) => `  --hgs-${i + 1}: ${c.hex}; /* ${nameOf(c.hex)} */`).join("\n") + "\n}\n";
      copy(css, "CSS copied");
    },
    json() {
      download("hgs-palette.json", JSON.stringify(state.colors.map((c) => ({ name: nameOf(c.hex), hex: c.hex.toUpperCase(), rgb: hexToRgb(c.hex) })), null, 2));
    },
    hex() { copy(hexes().join("\n"), "HEX list copied"); },
    link() { copy(location.href, "Link copied"); },
  };
  function copy(text, msg) {
    navigator.clipboard.writeText(text).then(() => toast(msg), () => toast("Copy failed"));
  }

  // ---------- events ----------
  function setBase(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    state.base = hex.toLowerCase();
    $("#basePick").value = state.base;
    $("#baseText").value = state.base.toUpperCase();
    conjure();
  }

  $("#harmony").innerHTML = HARMONIES.map((h) => `<button class="chip ${h === state.harmony ? "on" : ""}" data-h="${h}">${h}</button>`).join("");
  $("#harmony").addEventListener("click", (e) => {
    const b = e.target.closest("[data-h]"); if (!b) return;
    state.harmony = b.dataset.h;
    document.querySelectorAll("#harmony .chip").forEach((c) => c.classList.toggle("on", c === b));
    conjure();
  });
  $("#basePick").addEventListener("input", (e) => setBase(e.target.value));
  $("#baseText").addEventListener("change", (e) => setBase(e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value));
  $("#count").addEventListener("change", (e) => {
    state.count = clamp(parseInt(e.target.value) || 8, 2, 16);
    e.target.value = state.count;
    state.colors = state.colors.slice(0, state.count);
    conjure();
  });
  $("#conjure").addEventListener("click", conjure);
  $("#fromImg").addEventListener("click", () => $("#imgFile").click());
  $("#imgFile").addEventListener("change", (e) => { if (e.target.files[0]) fromImage(e.target.files[0]); e.target.value = ""; });

  $("#swatches").addEventListener("click", (e) => {
    const lock = e.target.closest("[data-lock]");
    if (lock) { const c = state.colors[lock.dataset.lock]; c.locked = !c.locked; return render(); }
    const sw = e.target.closest("[data-copy]");
    if (sw) copy(state.colors[sw.dataset.copy].hex.toUpperCase(), state.colors[sw.dataset.copy].hex.toUpperCase() + " copied");
  });
  $("#swatches").addEventListener("keydown", (e) => {
    if ((e.key === "Enter") && e.target.matches("[data-copy]")) e.target.click();
  });
  document.querySelectorAll("[data-exp]").forEach((b) => b.addEventListener("click", () => EXPORT[b.dataset.exp]()));

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !e.target.closest("input, button, [role=button]")) { e.preventDefault(); conjure(); }
  });

  // ---------- start: from share link or fresh ----------
  const fromHash = location.hash.slice(1).split("-").filter((h) => /^[0-9a-f]{6}$/i.test(h));
  if (fromHash.length >= 2) {
    state.colors = fromHash.map((h) => ({ hex: "#" + h.toLowerCase(), locked: false }));
    state.count = state.colors.length;
    $("#count").value = state.count;
    render();
  } else {
    conjure();
  }
})();
