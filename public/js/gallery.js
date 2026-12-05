// Piano di sotto: la galleria con la tela globale.
//  • InfiniteCanvas: tela bianca infinita, si disegna, si sposta, si allarga/restringe.
//    (per ora salvata nel browser; al deploy diventerà condivisa tra tutti)
//  • GalleryScene: soffitto con il buco della botola, corda, stickman che cade e risale.

import { mulberry32, crayonLine, crayonPolyline } from "./crayon.js";
import { drawStickman, drawHeadphones, trapX, stickmanHeight } from "./stickman.js";
import { GlobalStore } from "./store.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MIN_ZOOM = 0.02, MAX_ZOOM = 20;

// ─────────────────────────────────────────────────────────────────────
export class InfiniteCanvas {
  constructor(canvas, { onZoom, onView } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onZoom = onZoom;
    this.onView = onView;
    this.vel = [0, 0];       // inerzia dello spostamento
    this.glide = null;
    this.color = "#141414";
    this.width = 6;
    this.store = new GlobalStore();
    this.strokes = this.store.load();
    this.view = { ox: 0, oy: 0, s: 1 };   // schermo = (mondo - origine) * scala
    this.moveMode = false;
    this.space = false;
    this.pointers = new Map();
    this.current = null;
    this.pan = null;
    this.pinch = null;
    this.pending = false;

    canvas.addEventListener("pointerdown", (e) => this.down(e));
    canvas.addEventListener("pointermove", (e) => this.move(e));
    canvas.addEventListener("pointerup", (e) => this.up(e));
    canvas.addEventListener("pointercancel", (e) => this.up(e));
    canvas.addEventListener("wheel", (e) => this.wheel(e), { passive: false });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("dblclick", (e) => { const [x, y] = this.local(e); this.animateZoom(x, y, e.shiftKey ? 0.5 : 2); });
    window.addEventListener("keydown", (e) => { if (e.code === "Space") { this.space = true; this.updateCursor(); } });
    window.addEventListener("keyup", (e) => { if (e.code === "Space") { this.space = false; this.updateCursor(); } });
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    if (!r.width) return;
    this.W = r.width; this.H = r.height;
    this.canvas.width = r.width * dpr; this.canvas.height = r.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.centered) { this.view.ox = -this.W / 2; this.view.oy = -this.H / 2; this.centered = true; }
    this.render();
  }

  // ── coordinate ──
  local(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  toWorld([x, y]) { const v = this.view; return [x / v.s + v.ox, y / v.s + v.oy]; }
  toScreen([x, y]) { const v = this.view; return [(x - v.ox) * v.s, (y - v.oy) * v.s]; }

  zoomAt(sx, sy, f) {
    const v = this.view;
    const [wx, wy] = this.toWorld([sx, sy]);
    v.s = clamp(v.s * f, MIN_ZOOM, MAX_ZOOM);
    v.ox = wx - sx / v.s; v.oy = wy - sy / v.s;
    this.onZoom && this.onZoom(v.s);
    this.requestRender();
  }
  zoomBy(f) { this.animateZoom(this.W / 2, this.H / 2, f); }
  panBy(dx, dy) { this.view.ox -= dx / this.view.s; this.view.oy -= dy / this.view.s; this.requestRender(); }

  /** Zoom morbido verso un punto. */
  animateZoom(sx, sy, f, ms = 260) {
    const start = performance.now();
    let done = 1;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const target = Math.pow(f, 1 - Math.pow(1 - t, 3));   // ease-out
      this.zoomAt(sx, sy, target / done);
      done = target;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Torna all'origine, zoom 100%. */
  home() {
    const v = this.view, from = { ...v }, start = performance.now();
    const to = { ox: -this.W / 2, oy: -this.H / 2, s: 1 };
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 600), e = 1 - Math.pow(1 - t, 3);
      v.ox = from.ox + (to.ox - from.ox) * e; v.oy = from.oy + (to.oy - from.oy) * e; v.s = from.s + (to.s - from.s) * e;
      this.onZoom && this.onZoom(v.s);
      this.requestRender();
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Dopo aver trascinato, la tela continua a scorrere e rallenta. */
  startGlide() {
    cancelAnimationFrame(this.glide);
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const k = Math.pow(0.004, dt);
      this.vel[0] *= k; this.vel[1] *= k;
      if (Math.hypot(...this.vel) < 8) return;
      this.panBy(this.vel[0] * dt, this.vel[1] * dt);
      this.glide = requestAnimationFrame(tick);
    };
    this.glide = requestAnimationFrame(tick);
  }

  setMoveMode(v) { this.moveMode = v; this.updateCursor(); }
  updateCursor() { this.canvas.style.cursor = this.moveMode || this.space ? "grab" : "crosshair"; }

  // ── input ──
  wheel(e) {
    e.preventDefault();
    const [sx, sy] = this.local(e);
    if (e.ctrlKey || e.metaKey) this.zoomAt(sx, sy, Math.exp(-e.deltaY * 0.01)); // pizzico sul trackpad
    else this.panBy(-e.deltaX, -e.deltaY);
  }

  down(e) {
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 2) {           // due dita: pizzico + spostamento
      this.cancelStroke();
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      return;
    }
    cancelAnimationFrame(this.glide);
    if (this.moveMode || this.space || e.button === 1 || e.button === 2) { this.pan = p; this.panT = performance.now(); this.vel = [0, 0]; return; }
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const [wx, wy] = this.toWorld(p);
    this.current = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
      color: this.color,
      width: +(this.width / this.view.s).toFixed(2),   // lo spessore è nel mondo
      seed, t: Date.now(),
      pts: [[+wx.toFixed(1), +wy.toFixed(1)]],
    };
    this.rng = mulberry32(seed);
    crayonLine(this.ctx, p[0], p[1], p[0] + 0.5, p[1] + 0.5, { color: this.color, width: this.width, rng: this.rng, grainOffset: this.grainOffset() });
  }

  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      this.panBy(c[0] - this.pinch.c[0], c[1] - this.pinch.c[1]);
      this.zoomAt(c[0], c[1], d / this.pinch.d);
      this.pinch = { d, c };
      return;
    }
    if (this.pan) {
      const now = performance.now(), dt = Math.max(1, now - this.panT) / 1000;
      const dx = p[0] - this.pan[0], dy = p[1] - this.pan[1];
      this.vel = [this.vel[0] * 0.6 + (dx / dt) * 0.4, this.vel[1] * 0.6 + (dy / dt) * 0.4];
      this.panBy(dx, dy); this.pan = p; this.panT = now;
      return;
    }
    if (!this.current) return;
    const pts = this.current.pts;
    const last = this.toScreen(pts[pts.length - 1]);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2) return;
    const [wx, wy] = this.toWorld(p);
    pts.push([+wx.toFixed(1), +wy.toFixed(1)]);
    crayonLine(this.ctx, last[0], last[1], p[0], p[1], { color: this.current.color, width: this.current.width * this.view.s, rng: this.rng, grainOffset: this.grainOffset() });
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pan && performance.now() - this.panT < 80) this.startGlide();
    this.pan = null;
    if (this.current) {
      const s = this.current;
      this.current = null;
      this.strokes.push(s);
      this.store.add(s);
    }
  }

  cancelStroke() { this.current = null; this.requestRender(); }

  // ── disegno ──
  grainOffset() { return [this.view.ox * this.view.s, this.view.oy * this.view.s]; }

  /** Puntini leggerissimi ancorati alla tela: fanno sentire lo spostamento e lo zoom. */
  drawGrid() {
    const { ctx } = this, v = this.view;
    let step = 60;
    while (step * v.s < 18) step *= 4;
    while (step * v.s > 90) step /= 4;
    const x0 = Math.floor(v.ox / step) * step, y0 = Math.floor(v.oy / step) * step;
    const x1 = v.ox + this.W / v.s, y1 = v.oy + this.H / v.s;
    ctx.fillStyle = "rgba(20, 16, 12, 0.28)";
    for (let wx = x0; wx <= x1; wx += step) {
      for (let wy = y0; wy <= y1; wy += step) {
        const sx = (wx - v.ox) * v.s, sy = (wy - v.oy) * v.s;
        const big = Math.round(wx / step) % 4 === 0 && Math.round(wy / step) % 4 === 0;
        const r = big ? 2.4 : 1.3;
        ctx.fillRect(sx - r / 2, sy - r / 2, r, r);
      }
    }
  }

  requestRender() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => { this.pending = false; this.render(); });
  }

  render() {
    const { ctx } = this;
    if (!this.W) return;
    if (this.onView) { const v = this.view; this.onView(v.ox + this.W / 2 / v.s, v.oy + this.H / 2 / v.s, v.s); }
    ctx.clearRect(0, 0, this.W, this.H);
    const s = this.view.s;
    this.drawGrid();
    const go = this.grainOffset();
    for (const st of this.strokes) {
      // salta i tratti fuori dalla vista
      const sp = st.pts.map((p) => this.toScreen(p));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of sp) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      const m = st.width * s;
      if (x1 < -m || y1 < -m || x0 > this.W + m || y0 > this.H + m) continue;
      const w = Math.max(0.6, st.width * s);
      const opts = { color: st.color, width: w, rng: mulberry32(st.seed), density: 1.6 * Math.min(1, 14 / w), grainOffset: go };
      crayonLine(ctx, sp[0][0], sp[0][1], sp[0][0] + 0.5, sp[0][1] + 0.5, opts);
      for (let i = 1; i < sp.length; i++) crayonLine(ctx, sp[i - 1][0], sp[i - 1][1], sp[i][0], sp[i][1], opts);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────
const FPS = 10, BOIL_EVERY = 3, GRAVITY = 2600;

export class GalleryScene {
  constructor(canvas, { ink = "#f4f1ea", cupColor = "#ff2a95" } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ink = ink;
    this.cupColor = cupColor;
    this.wearing = false;
    this.state = "empty";   // empty | fall | idle | walk | climb
    this.t = 0;
    this.footY = 0;
    this.vy = 0;
    this.dist = 0;
    this.climbStep = 0;
    this.onLayout = null;
    this.frame = 0;
    this.last = performance.now();
    this.acc = 0;
    new ResizeObserver(() => this.resize()).observe(canvas);
    requestAnimationFrame((n) => this.loop(n));
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    if (!W) return;
    this.canvas.width = W * dpr; this.canvas.height = H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const banner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--banner-h")) || 64;
    const h = stickmanHeight(H);
    const hole = trapX(W, h);
    this.L = {
      W, H, h,
      floorY: H - banner - Math.max(22, H * 0.05),
      ceilY: Math.max(14, H * 0.025),
      holeX: hole, holeW: h * 0.55,
      ropeX: hole + h * 0.2,
      landX: hole - h * 0.05,
    };
    if (this.state === "idle") this.x = this.L.landX;
    if (this.state === "idle" || this.state === "empty") this.footY = this.L.floorY;
    this.onLayout && this.onLayout(this.L);
    this.draw();
  }

  get busy() { return this.state !== "idle"; }

  /** Lo stickman cade dal buco nel soffitto. */
  dropIn(wearing, cupColor) {
    this.wearing = wearing;
    if (cupColor) this.cupColor = cupColor;
    this.state = "fall";
    this.x = this.L.landX;
    this.footY = -this.L.h * 0.2;
    this.vy = 300;
  }

  /** Va alla corda e si arrampica → onClimbed(). */
  climb(onClimbed) {
    if (this.state !== "idle") return false;
    this.onClimbed = onClimbed;
    this.state = "walk";
    this.walkTarget = this.L.ropeX - this.L.h * 0.12;
    return true;
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.acc += dt;
    if (this.acc >= 1 / FPS) { this.acc = 0; this.frame++; this.draw(); }
    requestAnimationFrame((n) => this.loop(n));
  }

  update(dt) {
    const L = this.L;
    if (!L) return;
    this.t += dt;
    if (this.state === "fall") {
      this.vy += GRAVITY * dt;
      this.footY += this.vy * dt;
      if (this.footY >= L.floorY) { this.footY = L.floorY; this.state = "idle"; this.t = 0; this.onLand && this.onLand(); }
    } else if (this.state === "walk") {
      const d = this.walkTarget - this.x;
      const step = Math.sign(d) * Math.min(Math.abs(d), L.h * 0.9 * dt);
      this.x += step; this.dist += Math.abs(step);
      if (Math.abs(this.walkTarget - this.x) < 0.5) { this.state = "climb"; this.t = 0; this.climbStep = 0; }
    } else if (this.state === "climb") {
      // sale a scatti, una presa alla volta
      if (this.t > 0.17) {
        this.t = 0;
        this.climbStep++;
        this.footY -= L.h * 0.22;
      }
      if (this.footY < L.ceilY - L.h * 0.1) {
        this.state = "empty";
        this.onClimbed && this.onClimbed();
      }
    }
  }

  draw() {
    const { ctx, L } = this;
    if (!L) return;
    ctx.clearRect(0, 0, L.W, L.H);
    const rng = mulberry32(5000 + (Math.floor(this.frame / BOIL_EVERY) % 3) * 7919);
    const w = Math.max(3, L.h * 0.03);
    const pen = { color: this.ink, width: w, rng };

    // soffitto con il buco della botola
    const gl = L.holeX - L.holeW / 2, gr = L.holeX + L.holeW / 2;
    crayonPolyline(ctx, [[-10, L.ceilY], [gl, L.ceilY + 1]], pen);
    crayonPolyline(ctx, [[gr, L.ceilY], [L.W + 10, L.ceilY + 1]], pen);
    // pavimento
    const fl = [], r0 = mulberry32(77);
    for (let x = -10; x <= L.W + 10; x += 40) fl.push([x, L.floorY + (r0() - 0.5) * 1.6 + (rng() - 0.5) * 0.8]);
    crayonPolyline(ctx, fl, { ...pen, width: Math.max(3, w * 0.9) });

    // corda: oscilla appena, tesa quando ci si arrampica
    const sway = this.state === "climb" ? 0 : Math.sin(performance.now() / 900) * L.h * 0.04;
    const rope = [];
    const ropeEnd = L.floorY - L.h * 0.12;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      rope.push([L.ropeX + sway * t * t + (rng() - 0.5) * 1.2, L.ceilY + (ropeEnd - L.ceilY) * t]);
    }
    crayonPolyline(ctx, rope, { ...pen, width: w * 0.8 });
    // nodo in fondo
    crayonLine(ctx, rope[12][0] - w, ropeEnd, rope[12][0] + w, ropeEnd + w * 0.5, { ...pen, width: w * 1.4 });

    if (this.state === "empty") return;
    const walking = this.state === "walk";
    const p = (this.dist / (L.h * 0.18)) * Math.PI;
    const head = drawStickman(ctx, this.x, this.footY, {
      h: L.h, pen,
      rot: walking ? Math.sin(p) * 0.09 : 0,
      lift: walking ? Math.abs(Math.sin(p)) * L.h * 0.015 : 0,
      pose: this.state === "climb" ? "climb" : "stand",
      phase: this.climbStep,
    });
    if (this.wearing) drawHeadphones(ctx, { x: head.x, y: head.y, r: head.hs * 1.3 }, pen, this.cupColor);
  }
}
