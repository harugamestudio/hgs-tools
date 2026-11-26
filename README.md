<p align="center">
  <img src="assets/logo.png" width="140" alt="HARU Game Studio">
</p>

<h1 align="center">HGS Tools</h1>

<p align="center">
  <b>Free browser tools for game developers</b> — by <a href="https://harugamestudio.github.io">HARU Game Studio</a><br>
  No install · no sign-up · nothing is uploaded — everything runs in your browser.
</p>

<p align="center">
  <a href="https://harugamestudio.github.io/hgs-tools/"><b>▶ Open HGS Tools</b></a> ·
  <a href="https://harugamestudio.github.io">Official site</a> ·
  <a href="https://patreon.com/ruslanharu">Support on Patreon</a>
</p>

![HGS Tools](docs/screens/index.jpg)

---

## The Arsenal

| Tool | What it does |
|---|---|
| [**Palette Forge**](#palette-forge) | Dark, game-ready color palettes. Lock colors, pull a palette from an image, export to GIMP / Aseprite / CSS. |
| [**Pixel Upscaler**](#pixel-upscaler) | Enlarge pixel art and images ×2–×8: crisp xBR, smooth Super-xBR, AI (ESRGAN), Scale2x, Nearest. Batch to ZIP. |
| [**Sprite Sheets**](#sprite-sheets) | Slice a sheet into frames or pack frames into a sheet. Animation preview, JSON for engines, animated GIF. |
| [**Icon Forge**](#icon-forge) | One image → every icon: Windows `.ico`, macOS `.icns`, iOS, Android, favicons + PWA, Linux, Steam. |
| [**Normal Maps**](#normal-maps) | Normal, height and AO maps for 2D sprites, with a live lighting preview. |
| [**SFX Generator**](#sfx-generator) | Retro and dark sound effects in one click — shots, hits, screams, creaks, bells. Export WAV. |
| [**Names & Lore**](#names--lore) | Names and short lore for demons, cults, saints, relics, places, characters and beasts. |

All image views share the same controls: **scroll** to zoom at the cursor, **drag** to pan, **pinch** on touch screens, **double-click** to fit.

---

### Palette Forge

![Palette Forge](docs/screens/palette.jpg)

1. Pick a **base color** and a **harmony** — Gothic, Analogous, Triad, Complement, Mono or Chaos.
2. Press **Space** (or *Conjure*) for a new palette. Click ✠ on a swatch to **lock** it.
3. Or press **From Image** to extract a palette from any picture.
4. Check the **live preview scene** and the **contrast** list, then export.

**Export:** PNG strip · GPL (GIMP, Aseprite, Krita) · CSS variables · JSON · HEX list · share link.

---

### Pixel Upscaler

![Pixel Upscaler](docs/screens/upscaler.jpg)

1. **Add images** or a whole **folder** (or drop them on the left view).
2. Choose the **scale** (×2, ×3, ×4, ×6, ×8) and an **algorithm**:

| Algorithm | Best for |
|---|---|
| **xBR · Crisp** | Pixel art. Smooth contours, but every pixel keeps a color from the original palette. |
| **Super-xBR** | Anti-aliased art, icons, UI, small renders. Smooth edges, blends new colors. |
| **AI · Fast / AI · Max** | Art, renders, photos, textures. A neural network (ESRGAN) adds real detail. The model (~3 MB / ~29 MB) is downloaded once and runs on your GPU. |
| **Scale2x / 3x** | Classic retro look on clean pixel art. |
| **Nearest** | Just bigger square pixels. |

3. Compare **Original** and **Result** side by side — *Sync views* keeps both on the same spot, *Pixel grid* shows pixels from ×8.
4. **Download PNG** for one image or **Download All** as a ZIP.

---

### Sprite Sheets

![Sprite Sheets](docs/screens/sprite.jpg)

**Slice a sheet** — open a sprite sheet and cut it into frames:
- by **cell size**, by **columns × rows** (with offset and spacing), or **Auto detect** separate sprites;
- *Guess cell size* finds the grid for you, empty cells are skipped, click a cell to include / exclude it.

**Pack frames** — add frame images (or a folder) and build a sheet:
- **Grid** (equal cells — easy to slice in any engine) or **Tight** (trimmed, smallest sheet);
- padding, power-of-two size, sort, reverse, remove frames.

**Preview** the animation with speed, ping-pong and frame stepping.

**Export:** sheet PNG · JSON (TexturePacker / Aseprite *Hash* format — works with Phaser, Pixi, Godot and Unity importers) · PNG + JSON as ZIP · frames as ZIP · strip PNG · **animated GIF** (×1–×8).

---

### Icon Forge

![Icon Forge](docs/screens/icons.jpg)

1. Open a square image (PNG, JPG, WebP or SVG — 1024 px or larger is best; pixel art can be any size).
2. Optionally add a **hand-made 16–32 px version** — it is used for the tiny sizes, where shrunk icons get blurry.
3. Set **fit, padding, shape, background** and **resampling** (*Smooth* or *Pixel art*).
4. Check the **real-size** previews and the **platform mockups**, pick platforms and press **Download ZIP**.

| Platform | You get |
|---|---|
| Windows | `app.ico` (16–256) |
| macOS | `AppIcon.icns` + `.iconset` (Big Sur style) |
| iOS / iPadOS | `AppIcon.appiconset` with `Contents.json` — opaque, ready for Xcode |
| Android | `mipmap-*` launcher, round and adaptive icons + XML, Play Store 512 |
| Web / PWA | `favicon.ico`, PNG favicons, Apple touch icon, maskable icon, `site.webmanifest`, `<head>` snippet |
| Linux | hicolor set 16–512 |
| Steam | community icon 184 JPG, client `.ico` |
| PNG set | 16–1024 for Unity, Godot, itch.io |

---

### Normal Maps

![Normal Maps](docs/screens/normal.jpg)

1. Open a sprite (transparent PNG) or a texture.
2. Shape the surface:
   - **Edge bevel** — rounded or linear edges built from the sprite's outline;
   - **Detail** — bumps from the sprite's light and dark pixels (*Invert detail* flips them);
   - **Strength**, **Smooth**, **AO**.
3. Move the mouse over the **Lit** view — the light follows it. Switch to *Normal*, *Height* or *AO* to see each map.
4. Pick the **green channel**: *OpenGL* for Unity and Godot, *DirectX* for Unreal. Use **Seamless** for tiling textures.

**Export:** `name_normal.png`, `name_height.png`, `name_ao.png` (alpha kept) · all as ZIP · **batch** many sprites with the same settings.

---

### SFX Generator

![SFX Generator](docs/screens/sfx.jpg)

1. Click a preset — **Shot, Hit, Explosion, Scream, Creak, Bell, Magic, Pickup, Jump, Blip, Random**. Every click makes a new variation.
2. Tweak any slider: envelope, pitch, vibrato, filters, drive, bit-crush, echo. Double-click a slider to reset it.
3. **Mutate** for a close variation, **Space** to play, pick older sounds from **History**.

**Export:** WAV (mono, 44.1 kHz, 16-bit) · 8 variations as ZIP · share link.

---

### Names & Lore

![Names & Lore](docs/screens/lore.jpg)

1. Pick a **category** — Demons, Cults, Saints, Relics, Places, Characters, Beasts or Mixed.
2. Choose the **name flavor** (Infernal, Latin, Slavic, Norse) and how much **lore** you want.
3. Press **Space** (or *Summon*). Click a card to copy it, ✠ to keep it on the next summon, ★ to save it to favorites.
4. The same **seed** always gives the same results — share it with your team.

**Export:** TXT · JSON · CSV (the current page or your favorites).

---

## Privacy

Your files never leave your computer — there is no server. The only network requests are:
- fonts from Google Fonts;
- the AI upscaler model and TensorFlow.js from jsDelivr — **only** when you pick an *AI* mode in Pixel Upscaler.

Favorites in Names & Lore are stored in your browser (localStorage).

## Run locally

```bash
git clone https://github.com/harugamestudio/hgs-tools.git
cd hgs-tools
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works — there is no build step.

## Project structure

```
index.html          home page
tools/<id>.html     one page per tool
js/<id>.js          tool logic
js/layout.js        sidebar, tool list, toast, download helper
js/viewer.js        zoomable canvas viewer
js/zip.js           ZIP writer          js/gif.js   animated GIF encoder
css/style.css       HGS style
assets/logo.png     logo
docs/screens/       screenshots for this README
```

Plain HTML, CSS and JavaScript — no frameworks, no dependencies.

## Credits

- **Super-xBR** scaling algorithm by Hyllian (MIT) — reimplemented in JavaScript.
- **ESRGAN** models from [UpscalerJS](https://github.com/thekevinscott/UpscalerJS) (MIT), run with [TensorFlow.js](https://github.com/tensorflow/tfjs) (Apache-2.0).
- Fonts: Cinzel, Cormorant Garamond, IBM Plex Mono (SIL Open Font License).

## Support

If HGS Tools saves you time, consider supporting the studio on **[Patreon](https://patreon.com/ruslanharu)** ✠

## License

© 2026 HARU Game Studio. All rights reserved — see [LICENSE](LICENSE).

Everything you **make** with HGS Tools (palettes, images, icons, sprite sheets, maps, sounds, names, texts) is **yours** — use it freely, including in commercial games.
