// HGS Tools — shared layout: sidebar, links, toast.
// To add a tool: add it to TOOLS below and create tools/<id>.html.

const SITE = {
  official: "https://harugamestudio.github.io",
  github: "https://github.com/harugamestudio/hgs-tools",
  support: "https://patreon.com/ruslanharu",
};

const TOOLS = [
  { cat: "Graphics", id: "palette",  name: "Palette Forge",  desc: "Harmonies, locks, export to GPL / PNG", ready: true },
  { cat: "Graphics", id: "upscaler", name: "Pixel Upscaler", desc: "xBR, AI and Scale2x — batch to ZIP", ready: true },
  { cat: "Graphics", id: "sprite",   name: "Sprite Sheets",  desc: "Slice, pack, preview, export GIF", ready: true },
  { cat: "Graphics", id: "icons",    name: "Icon Forge",     desc: "One image → every platform size", ready: true },
  { cat: "Graphics", id: "normal",   name: "Normal Maps",    desc: "Bevel, detail, live lighting, AO", ready: true },
  { cat: "Audio",    id: "sfx",      name: "SFX Generator",  desc: "Shots, screams, creaks in one click", ready: true },
  { cat: "Text",     id: "lore",     name: "Names & Lore",   desc: "Demons, cults, saints, relics", ready: true },
];

(function () {
  const root = document.body.dataset.root || ".";   // "." on index, ".." inside /tools
  const active = document.body.dataset.tool || "home";
  const side = document.getElementById("side");
  if (!side) return;

  const esc = (s) => s.replace(/&/g, "&amp;");
  const link = (t) =>
    `<a href="${root}/tools/${t.id}.html" class="${t.id === active ? "on" : ""} ${t.ready ? "" : "soon"}">${esc(t.name)}</a>`;

  let html = `
    <a class="brand" href="${root}/index.html"><img src="${root}/assets/logo.png" alt=""><b>HGS TOOLS</b></a>
    <nav class="nav" aria-label="Tools">
      <a href="${root}/index.html" class="${active === "home" ? "on" : ""}">Sanctum</a>`;
  for (const cat of [...new Set(TOOLS.map((t) => t.cat))]) {
    html += `<div class="nav-sec">✠ ${cat}</div>` + TOOLS.filter((t) => t.cat === cat).map(link).join("");
  }
  html += `</nav>
    <div class="nav side-links">
      <a href="${SITE.official}" target="_blank" rel="noopener">Official Site ↗</a>
      <a href="${SITE.github}" target="_blank" rel="noopener">GitHub ↗</a>
      <a href="${SITE.support}" target="_blank" rel="noopener" class="support">✠ Support HGS ↗</a>
    </div>`;
  side.innerHTML = html;

  // Home tiles
  const tiles = document.getElementById("tiles");
  if (tiles) {
    tiles.innerHTML = TOOLS.map((t) => `
      <a class="panel tile ${t.ready ? "" : "soon"}" href="${root}/tools/${t.id}.html">
        <span class="lbl" style="font-size:9px;color:var(--dim)">${t.cat}${t.ready ? "" : " · soon"}</span>
        <b>${esc(t.name)}</b>
        <span class="muted">${esc(t.desc)}</span>
      </a>`).join("");
  }
  document.querySelectorAll("[data-link]").forEach((a) => (a.href = SITE[a.dataset.link]));
})();

function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 1600);
}

function download(name, data, type = "text/plain") {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
