// SFX Generator — HGS Tools
// Own offline synth: oscillator → envelope → filters → grit → echo → normalize. Mono, 44.1 kHz, 16-bit WAV.
(() => {
  const $ = (s) => document.querySelector(s);
  const SR = 44100;
  const TAU = Math.PI * 2;
  const WAVES = ["Square", "Saw", "Triangle", "Sine", "Noise"];
  const GROUPS = ["Tone", "Envelope", "Pitch", "Wobble", "Filter", "Grit", "Echo", "Output"];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const chance = (p) => Math.random() < p;
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  // key, label, group, min, max, default, curve (lin | sq | log), unit, decimals
  const PARAMS = [
    ["duty",      "Duty",       "Tone",     0.05, 0.95, 0.5,   "lin", "",       2],
    ["dutySweep", "Duty sweep", "Tone",     -2,   2,    0,     "lin", "/s",     2],
    ["attack",    "Attack",     "Envelope", 0,    1,    0,     "sq",  "s",      2],
    ["sustain",   "Sustain",    "Envelope", 0,    2,    0.15,  "sq",  "s",      2],
    ["punch",     "Punch",      "Envelope", 0,    1,    0,     "lin", "",       2],
    ["decay",     "Decay",      "Envelope", 0,    3,    0.3,   "sq",  "s",      2],
    ["freq",      "Pitch",      "Pitch",    20,   4000, 440,   "log", "Hz",     0],
    ["slide",     "Slide",      "Pitch",    -8,   8,    0,     "lin", "oct/s",  2],
    ["accel",     "Accel",      "Pitch",    -40,  40,   0,     "lin", "oct/s²", 1],
    ["arpMult",   "Jump to",    "Pitch",    0.5,  2,    1,     "lin", "×",      2],
    ["arpTime",   "Jump at",    "Pitch",    0,    1,    0,     "sq",  "s",      2],
    ["vibDepth",  "Vibrato",    "Wobble",   0,    12,   0,     "sq",  "st",     2],
    ["vibSpeed",  "Speed",      "Wobble",   0,    40,   6,     "sq",  "Hz",     1],
    ["repeat",    "Repeat",     "Wobble",   0,    1,    0,     "sq",  "s",      2],
    ["lpf",       "Low-pass",   "Filter",   100,  20000, 20000, "log", "Hz",    0],
    ["lpfSweep",  "LP sweep",   "Filter",   -6,   6,    0,     "lin", "oct/s",  2],
    ["res",       "Resonance",  "Filter",   0,    0.95, 0,     "lin", "",       2],
    ["hpf",       "High-pass",  "Filter",   10,   5000, 10,    "log", "Hz",     0],
    ["drive",     "Drive",      "Grit",     0,    1,    0,     "lin", "",       2],
    ["bits",      "Bits",       "Grit",     2,    16,   16,    "lin", "",       0],
    ["echoTime",  "Echo time",  "Echo",     0.02, 0.8,  0.2,   "lin", "s",      2],
    ["echoFb",    "Feedback",   "Echo",     0,    0.85, 0,     "lin", "",       2],
    ["echoMix",   "Mix",        "Echo",     0,    1,    0.4,   "lin", "",       2],
    ["volume",    "Volume",     "Output",   0,    1,    0.8,   "lin", "",       2],
  ].map(([k, label, group, min, max, def, curve, unit, dec]) => ({ k, label, group, min, max, def, curve, unit, dec }));
  const BY = Object.fromEntries(PARAMS.map((d) => [d.k, d]));
  const DEF = { wave: "Square", ...Object.fromEntries(PARAMS.map((d) => [d.k, d.def])) };

  const OFF = {
    lpf: (v) => v >= 19500, hpf: (v) => v <= 10.5, bits: (v) => v >= 16, arpTime: (v) => v <= 0,
    repeat: (v) => v <= 0, echoFb: (v) => v <= 0, vibDepth: (v) => v <= 0,
  };

  // slider position (0..1) <-> value
  function toU(d, v) {
    const t = d.curve === "log" ? Math.log(v / d.min) / Math.log(d.max / d.min) : (v - d.min) / (d.max - d.min);
    return clamp(d.curve === "sq" ? Math.sqrt(Math.max(0, t)) : t, 0, 1);
  }
  function fromU(d, u) {
    const v = d.curve === "log" ? d.min * (d.max / d.min) ** u : d.min + (d.max - d.min) * (d.curve === "sq" ? u * u : u);
    return d.k === "bits" ? Math.round(v) : v;
  }
  const fmt = (d, v) => (OFF[d.k] && OFF[d.k](v) ? "Off" : v.toFixed(d.dec) + (d.unit ? " " + d.unit : ""));

  // ---------- presets: each call forges a new variation ----------
  const PRESETS = {
    Shot: () => ({ wave: pick(["Noise", "Noise", "Square"]), freq: r(400, 1800), slide: r(-6, -2), sustain: r(0.02, 0.12),
      punch: r(0.3, 0.8), decay: r(0.1, 0.35), lpf: chance(0.5) ? r(3000, 9000) : 20000, hpf: r(10, 200), drive: r(0, 0.4) }),
    Hit: () => ({ wave: pick(["Noise", "Square", "Saw"]), freq: r(150, 700), slide: r(-6, -3), sustain: r(0, 0.05),
      punch: r(0.2, 0.6), decay: r(0.08, 0.2), lpf: r(2000, 8000), drive: r(0.2, 0.6) }),
    Explosion: () => ({ wave: "Noise", freq: r(40, 200), slide: r(-1.5, 0.3), sustain: r(0.1, 0.4), punch: r(0.4, 0.9),
      decay: r(0.6, 1.6), lpf: r(800, 4000), lpfSweep: r(-2, 0), drive: r(0.2, 0.7),
      echoFb: chance(0.5) ? r(0.2, 0.4) : 0, echoTime: r(0.08, 0.16) }),
    Scream: () => ({ wave: pick(["Saw", "Square"]), duty: r(0.2, 0.5), freq: r(500, 1100), slide: r(-1.5, -0.3),
      attack: r(0.03, 0.12), sustain: r(0.4, 0.9), decay: r(0.3, 0.7), vibDepth: r(0.8, 2.5), vibSpeed: r(5, 9),
      lpf: r(1800, 3500), res: r(0.5, 0.8), drive: r(0.3, 0.7), echoFb: r(0.2, 0.4), echoTime: r(0.15, 0.3) }),
    Creak: () => ({ wave: "Saw", freq: r(30, 70), slide: r(-0.3, 0.3), attack: r(0.05, 0.2), sustain: r(0.4, 1),
      decay: r(0.2, 0.4), vibDepth: r(4, 10), vibSpeed: r(1, 4), lpf: r(800, 1800), res: r(0.6, 0.9),
      hpf: r(80, 200), drive: r(0.1, 0.4) }),
    Bell: () => ({ wave: pick(["Sine", "Triangle"]), freq: r(200, 900), sustain: r(0.01, 0.05), punch: r(0.2, 0.5),
      decay: r(1.5, 3), vibDepth: r(0, 0.3), vibSpeed: r(3, 6), echoFb: r(0.3, 0.6), echoTime: r(0.2, 0.4), echoMix: 0.5 }),
    Magic: () => ({ wave: pick(["Sine", "Triangle", "Square"]), duty: 0.3, freq: r(400, 1200), slide: r(-0.5, 1.5),
      attack: r(0.02, 0.15), sustain: r(0.2, 0.5), decay: r(0.3, 0.8), vibDepth: r(0.5, 3), vibSpeed: r(10, 25),
      repeat: r(0.06, 0.15), echoFb: r(0.3, 0.5), echoTime: r(0.08, 0.2) }),
    Pickup: () => ({ wave: pick(["Square", "Triangle"]), duty: r(0.2, 0.5), freq: r(600, 1400), sustain: r(0.04, 0.12),
      decay: r(0.1, 0.3), punch: r(0.2, 0.5), arpMult: pick([1.25, 1.5, 2]), arpTime: r(0.04, 0.1) }),
    Jump: () => ({ wave: "Square", duty: r(0.2, 0.6), freq: r(200, 500), slide: r(1.5, 4), sustain: r(0.05, 0.15),
      decay: r(0.1, 0.25), hpf: r(10, 200) }),
    Blip: () => ({ wave: pick(["Square", "Triangle"]), duty: r(0.25, 0.5), freq: r(400, 1600), sustain: r(0.02, 0.08),
      decay: r(0.02, 0.1) }),
    Random: () => ({ wave: pick(WAVES), freq: r(60, 2000), slide: chance(0.5) ? r(-4, 4) : 0, accel: chance(0.2) ? r(-10, 10) : 0,
      attack: chance(0.5) ? r(0, 0.2) : 0, sustain: r(0, 0.5), punch: r(0, 0.8), decay: r(0.05, 1),
      vibDepth: chance(0.3) ? r(0, 4) : 0, vibSpeed: r(2, 20), arpTime: chance(0.3) ? r(0.03, 0.3) : 0, arpMult: r(0.5, 2),
      repeat: chance(0.2) ? r(0.05, 0.4) : 0, duty: r(0.1, 0.9), dutySweep: chance(0.3) ? r(-1, 1) : 0,
      lpf: chance(0.5) ? r(300, 8000) : 20000, res: r(0, 0.7), hpf: chance(0.3) ? r(20, 800) : 10,
      drive: chance(0.4) ? r(0, 0.6) : 0, bits: chance(0.15) ? Math.round(r(3, 10)) : 16,
      echoFb: chance(0.3) ? r(0.2, 0.6) : 0, echoTime: r(0.05, 0.4) }),
  };

  function fromPreset(name) {
    const p = { ...DEF, ...PRESETS[name]() };
    for (const d of PARAMS) p[d.k] = clamp(p[d.k], d.min, d.max);
    return p;
  }

  function mutated(src, amt) {
    const p = { ...src };
    for (const d of PARAMS) {
      if (d.k === "volume" || d.k === "bits" || src[d.k] === d.def) continue;
      p[d.k] = fromU(d, clamp(toU(d, src[d.k]) + r(-amt, amt), 0, 1));
    }
    return p;
  }

  // ---------- synth ----------
  function synth(p) {
    const A = p.attack, S = p.sustain, D = p.decay;
    const N = Math.max(1, Math.ceil(Math.max(0.01, A + S + D) * SR));
    const x = new Float32Array(N);
    const noise = new Float32Array(32);
    const refill = () => { for (let i = 0; i < 32; i++) noise[i] = Math.random() * 2 - 1; };
    refill();

    const rep = p.repeat > 0 ? Math.max(1, Math.round(p.repeat * SR)) : 0;
    let f, slide, arpDone, local, phase = 0, duty = p.duty;
    const reset = () => { f = p.freq; slide = p.slide; arpDone = p.arpTime <= 0; local = 0; };
    reset();

    let low = 0, band = 0, hpX = 0, hpY = 0;
    const q = 0.1 + 1.6 * (1 - p.res);
    const hpOn = p.hpf > 10.5, hpA = 1 / (1 + (TAU * p.hpf) / SR);
    const drive = p.drive > 0 ? 1 + p.drive * 24 : 0, dn = drive ? Math.tanh(drive) : 1;
    const crush = p.bits < 16 ? 2 ** (Math.round(p.bits) - 1) : 0;

    for (let i = 0; i < N; i++) {
      const t = i / SR;
      if (rep && i && i % rep === 0) reset();
      const lt = local++ / SR;
      if (!arpDone && lt >= p.arpTime) { f *= p.arpMult; arpDone = true; }
      slide += p.accel / SR;
      f = clamp(f * 2 ** (slide / SR), 10, 20000);
      const vib = p.vibDepth > 0 ? 2 ** ((p.vibDepth * Math.sin(TAU * p.vibSpeed * t)) / 12) : 1;
      phase += (f * vib) / SR;
      if (phase >= 1) { phase -= Math.floor(phase); if (p.wave === "Noise") refill(); }
      duty = clamp(duty + p.dutySweep / SR, 0.05, 0.95);

      let s;
      switch (p.wave) {
        case "Square": s = phase < duty ? 1 : -1; break;
        case "Saw": s = 1 - 2 * phase; break;
        case "Triangle": s = phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase; break;
        case "Sine": s = Math.sin(TAU * phase); break;
        default: s = noise[(phase * 32) | 0];
      }

      let env;
      if (t < A) env = t / A;
      else if (t < A + S) env = 1 + 2 * p.punch * (1 - (t - A) / S);
      else env = D > 0 ? 1 - (t - A - S) / D : 0;
      s *= Math.max(0, env);

      // resonant low-pass (Chamberlin state variable, 2× oversampled for stability)
      const fc = p.lpf * 2 ** (p.lpfSweep * t);
      if (fc < 19500) {
        const k = 2 * Math.sin((Math.PI * clamp(fc, 30, SR / 4)) / (2 * SR));
        for (let o = 0; o < 2; o++) { low += k * band; const high = s - low - q * band; band += k * high; }
        s = low;
      }
      if (hpOn) { hpY = hpA * (hpY + s - hpX); hpX = s; s = hpY; }
      if (drive) s = Math.tanh(s * drive) / dn;
      if (crush) s = Math.round(s * crush) / crush;
      x[i] = s;
    }

    let y = x;
    if (p.echoFb > 0) {
      const dl = Math.max(1, Math.round(p.echoTime * SR));
      const tail = Math.min(3, (p.echoTime * Math.log(0.01)) / Math.log(p.echoFb));
      const M = N + Math.ceil(tail * SR);
      y = new Float32Array(M);
      const w = new Float32Array(M);
      for (let n = 0; n < M; n++) {
        if (n >= dl) w[n] = (n - dl < N ? x[n - dl] : 0) + p.echoFb * w[n - dl];
        y[n] = (n < N ? x[n] : 0) + p.echoMix * w[n];
      }
    }

    let peak = 0;
    for (let n = 0; n < y.length; n++) peak = Math.max(peak, Math.abs(y[n]));
    const g = peak > 0 ? (p.volume * 0.98) / peak : 0;
    const fade = Math.min(y.length, Math.round(0.004 * SR));
    for (let n = 0; n < y.length; n++) {
      y[n] *= g;
      const left = y.length - n;
      if (left < fade) y[n] *= left / fade;
    }
    return y;
  }

  function wavBlob(data) {
    const n = data.length, b = new DataView(new ArrayBuffer(44 + n * 2));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); w(8, "WAVE");
    w(12, "fmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, SR, true); b.setUint32(28, SR * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
    w(36, "data"); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(clamp(data[i], -1, 1) * 32767), true);
    return new Blob([b], { type: "audio/wav" });
  }

  // ---------- state ----------
  const state = { p: { ...DEF }, data: null, name: "Sound", preset: null, history: [], count: {}, auto: true };

  // ---------- waveform ----------
  const wave = $("#wave"), wbuf = document.createElement("canvas");
  function drawWave() {
    const dpr = devicePixelRatio || 1;
    const W = Math.max(1, (wave.clientWidth * dpr) | 0), H = Math.max(1, (wave.clientHeight * dpr) | 0);
    wave.width = wbuf.width = W; wave.height = wbuf.height = H;
    const g = wbuf.getContext("2d");
    g.clearRect(0, 0, W, H);
    g.fillStyle = "rgba(201,164,92,.25)";
    g.fillRect(0, H >> 1, W, 1);
    const d = state.data;
    if (d) {
      const per = d.length / W;
      g.fillStyle = "#c2142e";
      for (let x = 0; x < W; x++) {
        const s = (x * per) | 0, e = Math.max(s + 1, Math.min(d.length, ((x + 1) * per) | 0));
        let mn = 1, mx = -1;
        for (let i = s; i < e; i++) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
        g.fillRect(x, ((1 - mx) * H) / 2, 1, Math.max(1, ((mx - mn) * H) / 2));
      }
    }
    blit(-1);
  }
  function blit(head) {
    const g = wave.getContext("2d");
    g.clearRect(0, 0, wave.width, wave.height);
    g.drawImage(wbuf, 0, 0);
    if (head >= 0) { g.fillStyle = "#e8dcc4"; g.fillRect(head * wave.width, 0, Math.max(1, devicePixelRatio || 1), wave.height); }
  }

  // ---------- playback ----------
  let ac, src, raf;
  function play() {
    if (!state.data) return;
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    if (src) try { src.stop(); } catch (e) { /* already stopped */ }
    const buf = ac.createBuffer(1, state.data.length, SR);
    buf.copyToChannel(state.data, 0);
    src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start();
    const t0 = ac.currentTime, dur = buf.duration;
    cancelAnimationFrame(raf);
    const tick = () => {
      const k = (ac.currentTime - t0) / dur;
      if (k >= 1) return blit(-1);
      blit(Math.max(0, k));
      raf = requestAnimationFrame(tick);
    };
    tick();
  }

  // ---------- UI ----------
  $("#presets").innerHTML = Object.keys(PRESETS).map((n) => `<button class="chip${n === "Random" ? " rnd" : ""}" data-preset="${n}">${n === "Random" ? "✠ Random" : n}</button>`).join("");

  $("#params").innerHTML = GROUPS.map((g) => `
    <div class="panel sfx-group">
      <span class="lbl">${g}</span>
      ${g === "Tone" ? `<div class="row sfx-waves" id="waves">${WAVES.map((w) => `<button class="chip sm" data-w="${w}">${w}</button>`).join("")}</div>` : ""}
      ${PARAMS.filter((d) => d.group === g).map((d) => `
        <label class="sl" title="Double-click to reset">
          <span class="sl-name">${d.label}</span>
          <input type="range" min="0" max="1000" data-k="${d.k}" aria-label="${d.label}">
          <span class="mono sl-val" id="v-${d.k}"></span>
        </label>`).join("")}
    </div>`).join("");

  function syncSlider(d) {
    const el = document.querySelector(`input[data-k="${d.k}"]`), u = toU(d, state.p[d.k]);
    el.value = Math.round(u * 1000);
    el.style.setProperty("--p", u * 100 + "%");
    $("#v-" + d.k).textContent = fmt(d, state.p[d.k]);
  }
  function syncUI() {
    PARAMS.forEach(syncSlider);
    document.querySelectorAll("#waves .chip").forEach((c) => c.classList.toggle("on", c.dataset.w === state.p.wave));
    document.querySelectorAll("#presets .chip").forEach((c) => c.classList.toggle("on", c.dataset.preset === state.preset));
    $("#sndName").textContent = state.name;
    $("#sndInfo").textContent = state.data ? `${(state.data.length / SR).toFixed(2)} s · 44.1 kHz · 16-bit` : "—";
  }

  function renderHistory() {
    $("#hist").innerHTML = state.history.length ? state.history.map((h, i) => `
      <button class="q-item" data-h="${i}">
        <span class="mono q-name">${h.name}</span>
        <span class="lbl" style="font-size:9px">${h.p.wave}</span>
      </button>`).join("") : `<p class="muted" style="font-size:16px">Nothing forged yet.</p>`;
  }

  function writeHash() {
    const o = { w: state.p.wave };
    for (const d of PARAMS) if (Math.abs(state.p[d.k] - d.def) > 1e-9) o[d.k] = +state.p[d.k].toPrecision(4);
    history.replaceState(null, "", "#" + btoa(JSON.stringify(o)));
  }

  function regen(sound = state.auto) {
    state.data = synth(state.p);
    syncUI(); drawWave(); writeHash();
    if (sound) play();
  }

  function commit(name, sound = state.auto) {
    state.name = name;
    state.history.unshift({ name, p: { ...state.p } });
    state.history.length = Math.min(state.history.length, 16);
    renderHistory();
    regen(sound);
  }

  function conjure(name, sound) {
    state.preset = name;
    state.p = fromPreset(name);
    state.count[name] = (state.count[name] || 0) + 1;
    commit(`${name} ${state.count[name]}`, sound);
  }

  function mutate() {
    state.p = mutated(state.p, 0.08);
    state.count.Mutant = (state.count.Mutant || 0) + 1;
    commit(`${state.name.replace(/ ~\d+$/, "")} ~${state.count.Mutant}`);
  }

  function saveWav() {
    if (!state.data) return;
    download(`hgs-sfx-${slug(state.name) || "sound"}.wav`, wavBlob(state.data));
  }

  async function batch() {
    toast("Forging 8 variations…");
    const base = slug(state.name.replace(/ ~\d+$/, "")) || "sound";
    const files = [];
    for (let i = 0; i < 8; i++) {
      const p = i === 0 ? state.p : mutated(state.p, 0.1);
      files.push({ name: `hgs-${base}-${String(i + 1).padStart(2, "0")}.wav`, data: wavBlob(synth(p)) });
    }
    download(`hgs-sfx-${base}-x8.zip`, await makeZip(files));
  }

  // ---------- events ----------
  $("#presets").addEventListener("click", (e) => {
    const b = e.target.closest("[data-preset]");
    if (b) conjure(b.dataset.preset);
  });

  const params = $("#params");
  params.addEventListener("input", (e) => {
    const k = e.target.dataset.k; if (!k) return;
    const d = BY[k];
    state.p[k] = fromU(d, e.target.value / 1000);
    e.target.style.setProperty("--p", e.target.value / 10 + "%");
    $("#v-" + k).textContent = fmt(d, state.p[k]);
  });
  params.addEventListener("change", (e) => { if (e.target.dataset.k) regen(); });
  params.addEventListener("dblclick", (e) => {
    const inp = e.target.closest(".sl")?.querySelector("input"); if (!inp) return;
    state.p[inp.dataset.k] = BY[inp.dataset.k].def;
    regen();
  });
  params.addEventListener("click", (e) => {
    const b = e.target.closest("[data-w]"); if (!b) return;
    state.p.wave = b.dataset.w;
    regen();
  });

  $("#hist").addEventListener("click", (e) => {
    const b = e.target.closest("[data-h]"); if (!b) return;
    const h = state.history[+b.dataset.h];
    state.p = { ...h.p }; state.name = h.name;
    regen();
  });

  $("#play").addEventListener("click", play);
  wave.addEventListener("click", play);
  $("#mutate").addEventListener("click", mutate);
  $("#saveWav").addEventListener("click", saveWav);
  $("#batch").addEventListener("click", batch);
  $("#copyLink").addEventListener("click", () =>
    navigator.clipboard.writeText(location.href).then(() => toast("Link copied"), () => toast("Copy failed")));
  $("#autoplay").addEventListener("click", (e) => {
    state.auto = !state.auto;
    e.currentTarget.classList.toggle("on", state.auto);
    e.currentTarget.textContent = "Auto-play: " + (state.auto ? "On" : "Off");
  });

  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || e.target.closest("button, select, textarea, input:not([type=range])")) return;
    e.preventDefault();
    play();
  });
  window.addEventListener("resize", drawWave);

  // ---------- start: from share link or a fresh Shot ----------
  let shared = null;
  try { shared = JSON.parse(atob(location.hash.slice(1))); } catch (e) { shared = null; }
  if (shared && typeof shared === "object" && WAVES.includes(shared.w)) {
    state.p = { ...DEF, wave: shared.w };
    for (const d of PARAMS) if (typeof shared[d.k] === "number") state.p[d.k] = clamp(shared[d.k], d.min, d.max);
    commit("Shared", false);
  } else {
    conjure("Shot", false);
  }
})();
