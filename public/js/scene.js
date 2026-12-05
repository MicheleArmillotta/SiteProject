// Scena: pavimento, piedistallo con le cuffie, stickman squadrato.
// Movimento ridotto al minimo: la figura è rigida e avanza dondolando
// "a pinguino"; le cuffie salgono da sole sulla testa.
// Le linee alternano 3 varianti (effetto "boil" dei disegni animati a mano).

import { mulberry32, crayonLine, crayonPolyline, crayonFillEllipse } from "./crayon.js";

const FPS = 10;
const BOIL_EVERY = 3; // frame per variante di linea

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Scene {
  constructor(canvas, { ink = "#f4f1ea", cupColor = "#ff2a95" } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ink = ink;
    this.cupColor = cupColor;
    this.state = "idle";   // idle | walk | pause | lift | listen
    this.t = 0;
    this.dist = 0;         // distanza percorsa (per il dondolio)
    this.wearing = false;
    this.onReady = null;
    this.frame = 0;
    this.last = performance.now();
    this.acc = 0;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((n) => this.loop(n));
  }

  setColors(ink, cupColor) { this.ink = ink; this.cupColor = cupColor; this.draw(); }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth, H = window.innerHeight;
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const banner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--banner-h")) || 64;
    const h = clamp(H * 0.16, 80, 150);
    const L = {
      W, H, h,
      floorY: H - banner - Math.max(22, H * 0.05),
      homeX: Math.max(W * 0.12, h * 0.6),
      plinthX: W * 0.5,
      plinthW: h * 0.42,
      plinthH: h * 0.5,
    };
    L.standX = L.plinthX - h * 0.5;
    this.L = L;
    if (this.state === "idle") this.x = this.wearing ? L.standX : L.homeX;
    else if (this.state !== "walk") this.x = L.standX;
    else this.x = Math.min(this.x, L.standX);
    this.draw();
  }

  /** Cammina fino alle cuffie e le indossa → onReady(). */
  goListen() {
    if (this.wearing) { this.onReady && this.onReady(); return; }
    if (this.state === "idle") { this.state = "walk"; this.t = 0; }
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.acc += dt;
    if (this.acc >= 1 / FPS) {
      this.acc = 0;
      this.frame++;
      this.draw();
    }
    requestAnimationFrame((n) => this.loop(n));
  }

  update(dt) {
    const L = this.L;
    this.t += dt;
    if (this.state === "walk") {
      const step = Math.min(L.standX - this.x, L.h * 0.6 * dt);
      this.x += step;
      this.dist += step;
      if (L.standX - this.x < 0.5) { this.x = L.standX; this.state = "pause"; this.t = 0; }
    } else if (this.state === "pause" && this.t > 0.5) {
      this.state = "lift"; this.t = 0;
    } else if (this.state === "lift" && this.t > 0.9) {
      this.state = "listen"; this.t = 0; this.wearing = true;
      this.onReady && this.onReady();
    }
  }

  // dondolio a pinguino: la figura rigida oscilla sui piedi
  waddle() {
    if (this.state !== "walk") return { rot: 0, lift: 0 };
    const p = (this.dist / (this.L.h * 0.18)) * Math.PI;
    return { rot: Math.sin(p) * 0.09, lift: Math.abs(Math.sin(p)) * this.L.h * 0.015 };
  }

  // figura squadrata: coordinate relative al punto tra i piedi (y negativa = su)
  figure() {
    const h = this.L.h;
    const side = h * 0.22;           // lato della testa quadrata
    const shY = -h * 0.72, hipY = -h * 0.44;
    const shW = h * 0.12, hipW = h * 0.08;
    return {
      side,
      head: { cx: 0, cy: shY - h * 0.05 - side / 2 },
      neck: [[0, shY - h * 0.05], [0, shY]],
      spine: [[0, shY], [0, hipY]],
      shoulders: [[-shW, shY], [shW, shY]],
      arms: [[[-shW, shY], [-shW - h * 0.07, -h * 0.4]], [[shW, shY], [shW + h * 0.07, -h * 0.4]]],
      legs: [[[0, hipY], [-hipW * 1.4, 0]], [[0, hipY], [hipW * 1.4, 0]]],
    };
  }

  // ── disegno ─────────────────────────────────────────────────────────
  draw() {
    const { ctx, L } = this;
    if (!L) return;
    ctx.clearRect(0, 0, L.W, L.H);
    const rng = mulberry32(1000 + (Math.floor(this.frame / BOIL_EVERY) % 3) * 7919);
    const w = Math.max(3, L.h * 0.03);
    const pen = { color: this.ink, width: w, rng };

    // pavimento
    const fl = [];
    const r0 = mulberry32(42);
    for (let x = -10; x <= L.W + 10; x += 40) fl.push([x, L.floorY + (r0() - 0.5) * 1.6 + (rng() - 0.5) * 0.8]);
    crayonPolyline(ctx, fl, { ...pen, width: Math.max(3, w * 0.9) });

    // piedistallo
    const px = L.plinthX, pw = L.plinthW, ph = L.plinthH, fy = L.floorY;
    const left = px - pw / 2, right = px + pw / 2, top = fy - ph;
    crayonPolyline(ctx, [[left, fy], [left + 1, top], [right - 1, top], [right, fy]], pen);
    crayonLine(ctx, left - pw * 0.07, top, right + pw * 0.07, top, pen);

    // stickman (rigido, ruotato attorno al piede d'appoggio)
    const f = this.figure();
    const { rot, lift } = this.waddle();
    const pivotX = this.x + (rot > 0 ? f.legs[1][1][0] : f.legs[0][1][0]);
    const c = Math.cos(rot), s = Math.sin(rot);
    const T = ([x, y]) => {
      const lx = this.x + x - pivotX, ly = y - lift;
      return [pivotX + lx * c - ly * s, fy + lx * s + ly * c];
    };
    const seg = (a) => crayonPolyline(ctx, a.map(T), pen);
    seg(f.neck); seg(f.spine); seg(f.shoulders);
    f.arms.forEach(seg); f.legs.forEach(seg);
    // testa quadrata, leggermente irregolare
    const hs = f.side / 2, { cx, cy } = f.head;
    const jit = () => (rng() - 0.5) * f.side * 0.05;
    seg([[cx - hs + jit(), cy - hs], [cx + hs, cy - hs + jit()], [cx + hs + jit(), cy + hs], [cx - hs, cy + hs + jit()], [cx - hs + jit(), cy - hs - w * 0.3]]);

    const headC = T([cx, cy]);
    this.drawHeadphones(this.headphonesPos(headC, hs), pen, w);
  }

  headphonesPos(head, hs) {
    const L = this.L;
    const r = hs * 1.3;
    const onPlinth = { x: L.plinthX, y: L.floorY - L.plinthH - r * 0.55, r };
    const onHead = { x: head[0], y: head[1], r };
    if (this.wearing) return onHead;
    if (this.state === "lift") {
      const t = ease(clamp(this.t / 0.9, 0, 1));
      const arc = Math.sin(t * Math.PI) * L.h * 0.12;
      return { x: lerp(onPlinth.x, onHead.x, t), y: lerp(onPlinth.y, onHead.y, t) - arc, r };
    }
    return onPlinth;
  }

  drawHeadphones({ x, y, r }, pen, w) {
    const { ctx } = this;
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + 0.12 + (i / 16) * (Math.PI - 0.24);
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 1.05]);
    }
    crayonPolyline(ctx, pts, { ...pen, width: w * 0.9 });
    const cupY = y + r * 0.12;
    for (const sgn of [-1, 1]) {
      crayonFillEllipse(ctx, x + sgn * r * 0.98, cupY, r * 0.26, r * 0.42, 0, { color: this.cupColor, rng: pen.rng, density: 3.6 });
    }
  }
}
