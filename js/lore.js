// Names & Lore — HGS Tools
// Offline dark-fantasy name + lore generator: syllable names by flavor, templates with word banks, seeded RNG.
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- seeded random ----------
  function hashSeed(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let rnd = Math.random;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const chance = (p) => rnd() < p;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- names by flavor ----------
  const FLAVORS = {
    infernal: { a: ["Ba", "Az", "Mol", "Bel", "Xa", "Zag", "Mor", "As", "Va", "Gre", "Ur", "Ka", "Neb", "Lil", "Mam", "Sab", "Nac", "Or", "Ab", "Ty", "Gal", "Hal", "Pho", "Zor", "Ik"],
      b: ["", "", "a", "o", "ra", "ze", "ga", "the", "li", "mu", "ro", "sha", "ka"],
      c: ["el", "oth", "ax", "us", "ith", "on", "ar", "eus", "iel", "oz", "ul", "ath", "rax", "goth", "mon", "zael", "phas", "bor", "naal"] },
    latin: { a: ["Aur", "Bene", "Cas", "Dom", "Ser", "Val", "Ign", "Luc", "Mar", "Sev", "Ter", "Oct", "Fla", "Vit", "Cel", "Pra", "Quir", "Sab", "Cor", "Hon", "Aug", "Ul", "Ver"],
      b: ["", "e", "i", "a", "o", "en", "ar", "ul", "in"],
      c: ["ius", "ian", "ina", "us", "a", "ene", "ilda", "ora", "ix", "ent", "ia", "ianus", "ella", "o"] },
    slavic: { a: ["Bor", "Vel", "Mir", "Rad", "Svet", "Yar", "Zla", "Dob", "Ost", "Chor", "Mor", "Lyu", "Bog", "Vol", "Cher", "Ziv", "Stry", "Kos", "Hor", "Vse", "Ol", "Za"],
      b: ["", "", "o", "e", "a", "i"],
      c: ["omir", "oslav", "ana", "ena", "ko", "ych", "ovid", "ava", "ush", "ota", "yn", "oslava", "yna", "ian", "ek", "ukha", "ozar"] },
    norse: { a: ["Hal", "Rag", "Thor", "Sig", "Ulf", "Grim", "Ey", "Bjor", "Ing", "Ska", "Hel", "Vig", "Fen", "Sva", "Gun", "As", "Hro", "Ket", "Sol", "Tor"],
      b: ["", "", "a", "e", "i"],
      c: ["dr", "nar", "rid", "ulf", "gerd", "mund", "hild", "vald", "rik", "ir", "a", "bjorn", "dis", "ar", "laug", "geir"] },
  };
  function nameOf(flavor) {
    const f = FLAVORS[flavor];
    for (let tries = 0; tries < 20; tries++) {
      let n = pick(f.a) + (chance(0.55) ? pick(f.b) : "") + pick(f.c);
      n = n.replace(/([aeiouy])\1\1/g, "$1$1").replace(/([^aeiouy])\1\1/gi, "$1$1");
      if (n.length >= 4 && n.length <= 11 && !/[aeiouy]{3}|aa|ii|uu|yy/i.test(n)) return cap(n.toLowerCase());
    }
    return cap((pick(f.a) + pick(f.c)).toLowerCase());
  }

  // ---------- word banks ----------
  const W = {
    adj: ["Ashen", "Hollow", "Weeping", "Blind", "Hungry", "Silent", "Crimson", "Drowned", "Pale", "Rotten", "Iron", "Thorned", "Forgotten", "Burning", "Starless", "Gilded", "Black", "Last", "Nameless", "Sunken", "Bleeding", "Withered", "Sleepless", "Broken", "Eyeless", "Wailing", "Cinder", "Moonless", "Veiled", "Salt-Crowned"],
    noun: ["Hunger", "Silence", "Ash", "Rot", "Thorns", "Mercy", "Ruin", "Dusk", "Plague", "Embers", "Tears", "Bones", "Chains", "Ravens", "Wolves", "Teeth", "Salt", "Candles", "Bells", "Graves", "Mirrors", "Moths", "Lanterns", "Wounds", "Debts", "Oaths", "Masks", "Shadows", "Ink", "Smoke"],
    collective: ["Order", "Brotherhood", "Sisterhood", "Covenant", "Choir", "Congregation", "Circle", "Lodge", "Host", "Synod", "Coven", "Keepers", "Penitents", "Vigil", "Fellowship"],
    symbol: ["a black candle", "an eyeless face", "a broken crown", "three iron nails", "a moth with a human face", "an upside-down bell", "a six-fingered hand", "a red thread", "a key carved from bone", "a closed eye", "a crow with a coin in its beak", "a cracked mirror"],
    place: ["beneath the old cathedral", "in a drowned village", "deep in the salt mines", "on a hill no map shows", "in a chapel that moves at night", "at the bottom of a dry well", "in the catacombs under the market", "inside a lighthouse that never shines", "among the roots of a dead oak"],
    rite: ["drink from the Weeping Bowl", "forget their mother's name", "sleep one night in an open grave", "give up a tooth", "sing to the bells at midnight", "cut a mark into their palm", "burn their own portrait", "keep silent for forty days", "walk barefoot over cold ash", "swallow a black pearl"],
    form: ["a stag with a man's face", "a child with grey eyes", "a swarm of black moths", "a knight in rusted armor", "a crow with three legs", "a woman made of smoke", "an old man without a shadow", "a burning hound", "a bishop with no face", "a pillar of wet ash"],
    gift: ["true sight", "the gift of tongues", "wealth that rots by morning", "knowledge of hidden graves", "a voice that commands dogs", "dreamless sleep", "victory in a single battle", "the names of the dead", "a face no one remembers", "the strength of ten men until dawn"],
    price: ["a year of their life", "their reflection", "the memory of their first love", "their sense of taste", "one drop of blood each night", "their true name", "a promise they cannot keep", "the warmth of their hands", "their own shadow"],
    creature: ["hollow knights", "weeping hounds", "plague crows", "ash spirits", "drowned maidens", "bone-locusts", "nameless things", "grave moths", "salt wraiths"],
    domain: ["the Ninth Pit", "Rot and Rust", "Broken Oaths", "the Hungry Dark", "Unquiet Graves", "False Mirrors", "Midnight Bells", "the Salt Wastes", "Forgotten Names", "Smoke and Ash", "the Last Winter", "Unpaid Debts"],
    rank: ["Duke", "Marquis", "Prince", "Countess", "President", "Knight", "Herald", "Archfiend", "Baroness", "Keeper", "Steward", "Queen"],
    epithet: ["the Martyr", "the Blind", "the Unburned", "the Twice-Buried", "the Silent", "the Penitent", "the Lantern-Bearer", "the Merciful", "the Iron-Handed", "of the Seven Wounds", "the Wanderer", "the Salt-Weeper", "of the Last Bell"],
    patron: ["gravediggers", "lost children", "bell-ringers", "the drowned", "liars who repent", "plague doctors", "widows", "travelers at night", "candle-makers", "the sleepless", "executioners", "the nameless dead"],
    martyr: ["burned on a frozen lake", "walled up alive in a bell tower", "fed to the ravens", "drowned in holy water", "starved in a salt mine", "blinded with silver needles", "buried twice", "hanged from a church door", "left in the snow with a candle"],
    material: ["Bone", "Iron", "Silver", "Obsidian", "Ivory", "Black Glass", "Rusted", "Gilded", "Ashwood", "Bloodstone", "Pale Gold", "Grave-Iron", "Thorned"],
    object: ["Crown", "Chalice", "Bell", "Lantern", "Dagger", "Key", "Rosary", "Mask", "Reliquary", "Censer", "Mirror", "Nail", "Gauntlet", "Codex", "Ring", "Candle", "Shroud", "Sword", "Locket", "Hourglass"],
    power: ["lets its bearer speak with the dead", "never goes out in wind or rain", "shows the face of your killer", "opens any grave", "closes any wound", "turns lies to ash in the mouth", "calls crows from miles away", "makes its bearer forgotten by all", "rings before a death", "shows the way out of any maze"],
    curse: ["whispers its last owner's name at night", "demands a drop of blood every dawn", "slowly turns the bearer's hair white", "cannot be put down once lifted", "brings rain wherever it goes", "steals one memory with each use", "makes dogs howl at the bearer", "grows heavier with every lie"],
    townA: ["Ash", "Grim", "Raven", "Black", "Hollow", "Mourn", "Gall", "Thorn", "Wither", "Salt", "Cinder", "Bleak", "Grey", "Crow", "Dread", "Moth", "Wolf", "Sorrow"],
    townB: ["mere", "hollow", "ford", "moor", "wick", "fall", "reach", "gate", "holm", "stead", "barrow", "fen", "crag", "haven", "vale", "wood", "bury"],
    placeType: ["village", "abbey", "crypt", "marsh", "fortress", "mine", "forest", "bridge", "monastery", "lighthouse", "ossuary", "orphanage"],
    event: ["the bells ring on their own every new moon", "the dead were buried face-down", "no child has been born for forty years", "the river runs red each spring", "every mirror broke in a single night", "travelers lose their shadows", "a saint's body never decayed", "the well answers questions", "the snow never melts", "every door is painted black"],
    rumor: ["The locals will not speak of it.", "Some say {demon} still sleeps beneath it.", "Pilgrims still come, but fewer return.", "The last priest carved a warning into the door.", "Its name was struck from every map.", "The candles there never burn out.", "Crows will not fly over it."],
    role: ["gravedigger", "bell-ringer", "witch-hunter", "plague doctor", "exiled knight", "relic thief", "hermit", "inquisitor", "ferryman", "candle-maker", "sellsword", "apothecary", "heretic monk", "executioner", "mapmaker"],
    trait: ["who never sleeps", "missing two fingers", "who talks to crows", "with a voice like broken glass", "who smells of incense and rot", "with one silver eye", "who laughs at funerals", "who counts everything twice", "who never takes off their gloves", "with a scar shaped like a key"],
    secret: ["Secretly serves the {cultName}.", "Owes a debt to {demon}.", "Carries {relicName} hidden in a coat.", "Has already died once.", "Knows where Saint {saint} is truly buried.", "Is hunted by the {cultName}.", "Was born in {town}, which no longer exists.", "Hears the bells nobody else hears."],
    beastA: ["Bone", "Ash", "Grave", "Hollow", "Weeping", "Plague", "Rot", "Moon", "Salt", "Cinder", "Thorn", "Black", "Mire", "Hymn"],
    beastB: ["Wyrm", "Stag", "Hound", "Crow", "Mare", "Widow", "Maw", "Shepherd", "Lurker", "Hag", "Toad", "Knight", "Moth", "Bishop", "Eel"],
    when: ["on foggy nights", "only in winter", "when church bells fall silent", "those who walk alone", "near fresh graves", "under a red moon", "when someone lies"],
    sign: ["You will hear it long before you see it.", "It mimics the voices of the drowned.", "It leaves frost on the windows.", "Iron and salt keep it away.", "It cannot cross running water.", "Some say it was once a knight.", "It only fears the sound of bells."],
  };

  // ---------- template engine ----------
  let FL = "auto"; // flavor override
  const fl = (def) => (FL === "auto" ? def : FL);
  const SPECIAL = {
    demon: () => nameOf(fl("infernal")),
    saint: () => nameOf(fl("latin")),
    person: () => nameOf(fl(pick(["slavic", "norse", "latin"]))),
    town: () => pick(W.townA) + pick(W.townB),
    num: () => String(6 + Math.floor(rnd() * 61)),
    nounl: () => pick(W.noun).toLowerCase(),
    cultName: () => T(pick(["{collective} of the {adj} {object}", "{collective} of {noun}", "{adj} {collective}"])),
    relicName: () => T(pick(["the {material} {object}", "the {object} of {noun}"])),
  };
  function T(s) {
    return s.replace(/\{(\w+)\}/g, (_, k) => (SPECIAL[k] ? SPECIAL[k]() : W[k] ? T(pick(W[k])) : k));
  }
  function sentences(list, n) {
    const pool = [...list], out = [];
    while (out.length < n && pool.length) out.push(T(pool.splice(Math.floor(rnd() * pool.length), 1)[0]));
    return out.join(" ");
  }

  // ---------- categories ----------
  const CATS = {
    demons: { label: "Demons", gen() {
      const n = SPECIAL.demon();
      const title = T(pick([`{rank} of {domain}`, `the {adj} {rank}`, `{rank} of {domain}, Seal {num}`, `Lord of {noun}`]));
      return { name: n, title, lore: [`Commands {num} legions of {creature}.`, `Appears as {form}.`, `Grants {gift} in exchange for {price}.`, `Summoned with {symbol} and a voice that never trembles.`, `Cannot abide the sound of {nounl}.`] };
    } },
    cults: { label: "Cults", gen() {
      const name = T(pick(["The {collective} of the {adj} {object}", "The {collective} of {noun}", "The {adj} {collective}", "Children of {town}", "The {noun}bound"]));
      return { name, title: T(pick(["Sign: {symbol}", "Gathers {place}", "Founded in {town}"])), lore: [`They worship {demon} {place}.`, `Their sign is {symbol}.`, `Initiates must {rite}.`, `They are said to hold {relicName}.`, `Their leader is a {role} {trait}.`] };
    } },
    saints: { label: "Saints", gen() {
      const n = SPECIAL.saint();
      return { name: `Saint ${n}`, title: T(pick(["{epithet}", "of {town}", "{epithet} of {town}"])), lore: [`Patron of {patron}.`, `Martyred — {martyr}.`, `{relicName} is kept {place}.`, `Pilgrims {rite} in their honor.`, `Their feast is the night of {noun}.`].map((s) => cap(s)) };
    } },
    relics: { label: "Relics", gen() {
      const name = T(pick(["The {material} {object}", "The {object} of {noun}", "The {adj} {object}"])) + (chance(0.35) ? ` of ${SPECIAL.saint()}` : "");
      return { name, title: T(pick(["Relic · {material}", "Lost {place}", "Once owned by {demon}"])), lore: [`It {power}.`, `But it {curse}.`, `Last seen {place}.`, `The {cultName} would kill for it.`] };
    } },
    places: { label: "Places", gen() {
      const town = SPECIAL.town(), type = pick(W.placeType);
      const name = chance(0.5) ? town : T(`The ${cap(type)} of {adj} {noun}`);
      return { name, title: cap(type) + (chance(0.5) ? ` near ${SPECIAL.town()}` : ""), lore: [`A ${type} where {event}.`, `{rumor}`, `The {cultName} still meets here.`, `Somewhere inside lies {relicName}.`] };
    } },
    characters: { label: "Characters", gen() {
      const n = SPECIAL.person();
      return { name: n + (chance(0.6) ? " " + T(pick(["the {adj}", "of {town}", "{townA}born", "Twice-Buried", "Half-Drowned"])) : ""), title: cap(T("{role}")), lore: [cap(T(`A {role} {trait}.`)), `{secret}`, `Seeks {relicName}.`, `Fears {nounl} more than death.`] };
    } },
    beasts: { label: "Beasts", gen() {
      const name = T(pick(["The {beastA}-{beastB}", "The {adj} {beastB}", "{beastA} {beastB} of {town}"]));
      return { name, title: T(pick(["Haunts {place}", "Beast of {domain}", "Hunts {when}"])), lore: [`Hunts {when}.`, `{sign}`, `Its {object} is worth a fortune to the {cultName}.`, `Born from {nounl} and {nounl}.`] };
    } },
  };
  const CAT_KEYS = Object.keys(CATS);

  // ---------- state ----------
  const S = { cat: "demons", flavor: "auto", count: 12, loreN: 2, seed: "", items: [], favs: [] };
  try { S.favs = JSON.parse(localStorage.getItem("hgs-lore-favs") || "[]"); } catch (e) { S.favs = []; }
  const saveFavs = () => { try { localStorage.setItem("hgs-lore-favs", JSON.stringify(S.favs)); } catch (e) { /* private mode */ } };

  function makeItem(cat) {
    const c = cat === "mixed" ? pick(CAT_KEYS) : cat;
    const g = CATS[c].gen();
    return { cat: c, name: g.name, title: g.title, lore: S.loreN ? sentences(g.lore, S.loreN) : "", locked: false };
  }

  function summon(newSeed = true) {
    if (newSeed || !S.seed) S.seed = Math.random().toString(36).slice(2, 8);
    $("#seed").value = S.seed;
    rnd = mulberry(hashSeed(S.seed + "|" + S.cat + "|" + S.flavor + "|" + S.loreN));
    FL = S.flavor;
    const seen = new Set(S.items.filter((x) => x.locked).map((x) => x.name));
    const next = [];
    for (let i = 0; i < S.count; i++) {
      const old = S.items[i];
      if (old && old.locked) { next.push(old); continue; }
      let it, tries = 0;
      do { it = makeItem(S.cat); } while (seen.has(it.name) && ++tries < 10);
      seen.add(it.name);
      next.push(it);
    }
    S.items = next;
    render();
  }

  // ---------- render ----------
  const isFav = (it) => S.favs.some((f) => f.name === it.name && f.title === it.title);
  const asText = (it) => `${it.name} — ${it.title}${it.lore ? "\n" + it.lore : ""}`;

  function render() {
    $("#cards").innerHTML = S.items.map((it, i) => `
      <div class="panel lore-card ${it.locked ? "locked" : ""}" data-i="${i}">
        <div class="lore-top">
          <span class="lbl" style="font-size:9px;color:var(--dim)">${CATS[it.cat].label}</span>
          <span class="lore-acts">
            <button class="lore-btn ${it.locked ? "on" : ""}" data-a="lock" title="Lock — keep on next summon">✠</button>
            <button class="lore-btn ${isFav(it) ? "on" : ""}" data-a="fav" title="Add to favorites">★</button>
            <button class="lore-btn" data-a="copy" title="Copy">⧉</button>
          </span>
        </div>
        <b class="lore-name">${esc(it.name)}</b>
        <span class="lore-title">${esc(it.title)}</span>
        ${it.lore ? `<p class="lore-text">${esc(it.lore)}</p>` : ""}
      </div>`).join("");
    renderFavs();
  }

  function renderFavs() {
    $("#favCount").textContent = S.favs.length;
    $("#favs").innerHTML = S.favs.length ? S.favs.map((f, i) => `
      <div class="q-item" data-f="${i}" title="${esc(f.lore || "")}">
        <span class="q-name" style="font-family:Cinzel,serif;font-size:12px">${esc(f.name)}<span class="muted" style="font-family:'Cormorant Garamond',serif;font-size:14px"> — ${esc(f.title)}</span></span>
        <button class="lore-btn" data-rm="${i}" title="Remove">×</button>
      </div>`).join("") : `<p class="muted" style="font-size:16px">Star a card to keep it here.</p>`;
  }

  const copy = (text, msg = "Copied") => navigator.clipboard.writeText(text).then(() => toast(msg), () => toast("Copy failed"));

  // ---------- export ----------
  function exportList(list, fmt, base) {
    if (!list.length) return toast("Nothing to export");
    if (fmt === "txt") return download(base + ".txt", list.map(asText).join("\n\n") + "\n");
    if (fmt === "json") return download(base + ".json", JSON.stringify(list.map(({ cat, name, title, lore }) => ({ category: cat, name, title, lore })), null, 2), "application/json");
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    download(base + ".csv", "category,name,title,lore\n" + list.map((x) => [x.cat, x.name, x.title, x.lore].map(q).join(",")).join("\n") + "\n", "text/csv");
  }

  // ---------- controls ----------
  function chips(el, items, key, after) {
    el.innerHTML = items.map(([v, label]) => `<button class="chip sm ${S[key] == v ? "on" : ""}" data-v="${v}">${label}</button>`).join("");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      S[key] = typeof S[key] === "number" ? +b.dataset.v : b.dataset.v;
      el.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      after();
    });
  }
  const reset = () => { S.items = S.items.filter((x) => x.locked); summon(false); };
  chips($("#cats"), [...CAT_KEYS.map((k) => [k, CATS[k].label]), ["mixed", "✠ Mixed"]], "cat", reset);
  chips($("#flavors"), [["auto", "Auto"], ["infernal", "Infernal"], ["latin", "Latin"], ["slavic", "Slavic"], ["norse", "Norse"]], "flavor", reset);
  chips($("#counts"), [[6, "6"], [12, "12"], [24, "24"], [48, "48"]], "count", reset);
  chips($("#loreNs"), [[0, "Names only"], [1, "1 line"], [2, "2 lines"], [3, "3 lines"]], "loreN", reset);

  $("#summon").addEventListener("click", () => summon(true));
  $("#seed").addEventListener("change", (e) => { S.seed = e.target.value.trim() || Math.random().toString(36).slice(2, 8); S.items = S.items.filter((x) => x.locked); summon(false); });
  $("#copySeed").addEventListener("click", () => copy(S.seed, "Seed copied"));

  $("#cards").addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]"), card = e.target.closest("[data-i]");
    if (!card) return;
    const it = S.items[+card.dataset.i];
    if (!b) return copy(asText(it));
    if (b.dataset.a === "lock") { it.locked = !it.locked; render(); }
    if (b.dataset.a === "copy") copy(asText(it));
    if (b.dataset.a === "fav") {
      if (isFav(it)) S.favs = S.favs.filter((f) => !(f.name === it.name && f.title === it.title));
      else S.favs.unshift({ cat: it.cat, name: it.name, title: it.title, lore: it.lore });
      saveFavs(); render();
    }
  });
  $("#favs").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    if (rm) { S.favs.splice(+rm.dataset.rm, 1); saveFavs(); renderFavs(); render(); return; }
    const f = e.target.closest("[data-f]");
    if (f) copy(asText(S.favs[+f.dataset.f]));
  });
  $$("[data-exp]").forEach((b) => b.addEventListener("click", () => {
    const [what, fmt] = b.dataset.exp.split(":");
    exportList(what === "favs" ? S.favs : S.items, fmt, what === "favs" ? "hgs-lore-favorites" : `hgs-lore-${S.cat}-${S.seed}`);
  }));
  $("#clearFavs").addEventListener("click", () => { if (!S.favs.length) return; S.favs = []; saveFavs(); render(); });
  $("#copyAll").addEventListener("click", () => copy(S.items.map(asText).join("\n\n"), "All copied"));

  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || e.target.closest("input, button, textarea")) return;
    e.preventDefault(); summon(true);
  });

  summon(true);
})();
