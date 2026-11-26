// HGS Tools — zoomable canvas viewer.
// Wheel zoom at the cursor, drag to pan, pinch, double-click = fit, click callback with image coords.
// const v = new PixelViewer(boxEl, { zoomLabel, posLabel, bg: () => "checker" | "#hex", overlay(g, v), onClick(x, y, e) });
// v.setImage(canvas | ImageData | null, keepView)   v.fit()   v.zoomBy(f)   v.draw()
const hgsChecker = (() => {
  let tile = null;
  return () => {
    if (!tile) {
      tile = document.createElement("canvas");
      tile.width = tile.height = 16;
      const x = tile.getContext("2d");
      x.fillStyle = "#0d090b"; x.fillRect(0, 0, 16, 16);
      x.fillStyle = "#1a1316"; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
    }
    return tile;
  };
})();

class PixelViewer {
  constructor(box, opts = {}) {
    this.o = { maxZ: 4096, bg: () => "checker", ...opts };
    this.box = box;
    this.cv = box.querySelector("canvas");
    this.g = this.cv.getContext("2d");
    this.src = null; this.w = this.h = 0; this.z = 1; this.ox = this.oy = 0;
    this.pts = new Map(); this.pattern = null; this.down = null;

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
      this.down = this.pts.size === 1 ? { x: e.clientX, y: e.clientY, moved: false } : null;
      box.classList.add("drag");
    });
    box.addEventListener("pointermove", (e) => {
      this.hover(e);
      const p = this.pts.get(e.pointerId);
      if (!p) return;
      if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) this.down.moved = true;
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
    const up = (e) => {
      if (this.down && !this.down.moved && this.pts.size === 1 && this.o.onClick) {
        const p = this.toImage(e);
        this.o.onClick(p.x, p.y, e);
      }
      this.down = null;
      this.pts.delete(e.pointerId);
      if (!this.pts.size) box.classList.remove("drag");
    };
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", (e) => { this.down = null; this.pts.delete(e.pointerId); box.classList.remove("drag"); });
    box.addEventListener("pointerleave", () => { if (this.o.posLabel) this.o.posLabel.textContent = ""; });
    box.addEventListener("dblclick", () => this.src && this.fit());
    new ResizeObserver(() => { this.clamp(); this.draw(); }).observe(box);
  }

  get vw() { return this.box.clientWidth; }
  get vh() { return this.box.clientHeight; }
  fitZ() { return Math.max(1e-4, Math.min((this.vw - 16) / this.w, (this.vh - 16) / this.h)); }
  minZ() { return Math.min(this.fitZ(), 1); }

  toImage(e) {
    const r = this.box.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left - this.ox) / this.z), y: Math.floor((e.clientY - r.top - this.oy) / this.z) };
  }

  setImage(img, keep) {
    let u = 0.5, v = 0.5, dw = 0;
    if (keep && this.src) {
      u = (this.vw / 2 - this.ox) / (this.w * this.z);
      v = (this.vh / 2 - this.oy) / (this.h * this.z);
      dw = this.w * this.z;
    }
    if (!img) { this.src = null; this.w = this.h = 0; this.draw(); return; }
    let c = img;
    if (!(img instanceof HTMLCanvasElement)) {
      c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      c.getContext("2d").putImageData(img, 0, 0);
    }
    const sameSize = this.src && this.w === c.width && this.h === c.height;
    this.src = c; this.w = c.width; this.h = c.height;
    if (keep && sameSize) { this.clamp(); this.draw(); }
    else if (dw) {
      this.z = dw / this.w;
      this.ox = this.vw / 2 - u * this.w * this.z;
      this.oy = this.vh / 2 - v * this.h * this.z;
      this.clamp(); this.draw();
    } else this.fit();
  }

  fit() {
    if (!this.src) return;
    const f = this.fitZ();
    this.z = f >= 1 ? Math.floor(f) : f;
    this.update();
  }
  zoomBy(f) { this.zoomAt(this.vw / 2, this.vh / 2, f); }
  actual() { if (this.src) this.zoomBy(1 / this.z); }
  zoomAt(mx, my, f) {
    if (!this.src) return;
    const nz = Math.min(this.o.maxZ, Math.max(this.minZ(), this.z * f));
    this.ox = mx - ((mx - this.ox) * nz) / this.z;
    this.oy = my - ((my - this.oy) * nz) / this.z;
    this.z = nz;
    this.update();
  }
  clamp() {
    if (!this.src) return;
    this.z = Math.min(this.o.maxZ, Math.max(this.minZ(), this.z));
    const sw = this.w * this.z, sh = this.h * this.z, vw = this.vw, vh = this.vh;
    this.ox = sw <= vw ? (vw - sw) / 2 : Math.min(0, Math.max(vw - sw, this.ox));
    this.oy = sh <= vh ? (vh - sh) / 2 : Math.min(0, Math.max(vh - sh, this.oy));
  }
  update() { this.clamp(); this.draw(); }

  hover(e) {
    if (!this.src || !this.o.posLabel) return;
    const { x, y } = this.toImage(e);
    this.o.posLabel.textContent = x >= 0 && y >= 0 && x < this.w && y < this.h ? `${x}, ${y} · ` : "";
  }

  draw() {
    const dpr = window.devicePixelRatio || 1, vw = this.vw, vh = this.vh;
    const W = Math.max(1, Math.round(vw * dpr)), H = Math.max(1, Math.round(vh * dpr));
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.pattern = null; }
    const g = this.g, bg = this.o.bg();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = bg === "checker" ? this.pattern || (this.pattern = g.createPattern(hgsChecker(), "repeat")) : bg;
    g.fillRect(0, 0, vw, vh);
    const fz = (z) => (z >= 10 ? "×" + (z < 100 ? z.toFixed(1) : Math.round(z)) : Math.round(z * 100) + "%");
    if (this.o.zoomLabel) this.o.zoomLabel.textContent = this.src ? fz(this.z) : "—";
    if (!this.src) return;
    const z = this.z;
    const x0 = Math.max(0, Math.floor(-this.ox / z)), y0 = Math.max(0, Math.floor(-this.oy / z));
    const x1 = Math.min(this.w, Math.ceil((vw - this.ox) / z)), y1 = Math.min(this.h, Math.ceil((vh - this.oy) / z));
    if (x1 > x0 && y1 > y0) g.drawImage(this.src, x0, y0, x1 - x0, y1 - y0, this.ox + x0 * z, this.oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);
    g.strokeStyle = "rgba(201,164,92,.35)";
    g.lineWidth = 1 / dpr;
    g.strokeRect(this.ox, this.oy, this.w * z, this.h * z);
    if (this.o.overlay) { g.save(); this.o.overlay(g, this); g.restore(); }
  }
}
