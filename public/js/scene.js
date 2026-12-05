// Scena: pavimento, piedistallo con le cuffie, stickman — pastello bianco su nero.
// Movimento ridotto al minimo: la figura è rigida e avanza dondolando
// "a pinguino"; le cuffie salgono da sole sulla testa.
// Le linee alternano 3 varianti (effetto "boil" dei disegni animati a mano).

import { mulberry32, crayonLine, crayonPolyline, crayonCircle, crayonFillEllipse } from "./crayon.js";

const INK = "#f4f1ea";
const FPS = 10;
const BOIL_EVERY = 3; // frame per variante di linea

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Scene {
  constructor(canvas, { cupColor = INK, label = [] } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.state = "idle";   // idle | walk | pause | lift | listen
    this.t = 0;
    this.dist = 0;         // distanza percorsa (per il dondolio)
    this.wearing = false;
    this.cupColor = cupColor;
    this.label = label;    // didascalia "da museo" accanto al piedistallo
    this.onReady = null;
    this.frame = 0;
    this.last = performance.now();
    this.acc = 0;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    document.fonts && document.fonts.ready.then(() => this.draw());
    requestAnimationFrame((n) => this.loop(n));
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth, H = window.innerHeight;
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const banner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--banner-h")) || 64;
    const h = clamp(H * 0.22, 100, 210);
    const L = {
      W, H, h,
      floorY: H - banner - Math.max(22, H * 0.05),
      homeX: Math.max(W * 0.12, h * 0.45),
      plinthX: W * 0.5,
      plinthW: h * 0.36,
      plinthH: h * 0.46,
    };
    L.standX = L.plinthX - h * 0.42;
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
      const step = Math.min(L.standX - this.x, L.h * 0.55 * dt);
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
    const p = (this.dist / (this.L.h * 0.16)) * Math.PI;
    return { rot: Math.sin(p) * 0.085, lift: Math.abs(Math.sin(p)) * this.L.h * 0.012 };
  }

  figure() {
    const h = this.L.h;
    const headR = h * 0.1;
    // coordinate relative al punto tra i piedi (0,0); y negativa = verso l'alto
    return {
      hip: [0, -h * 0.47],
      sh: [0, -h * 0.76],
      neck: [0, -h * 0.8],
      head: [0, -h * 0.8 - headR, headR],
      legs: [[-h * 0.075, 0], [h * 0.075, 0]],
      arms: [[-h * 0.1, -h * 0.43], [h * 0.1, -h * 0.43]],
    };
  }

  // ── disegno ─────────────────────────────────────────────────────────
  draw() {
    const { ctx, L } = this;
    if (!L) return;
    ctx.clearRect(0, 0, L.W, L.H);
    const rng = mulberry32(1000 + (Math.floor(this.frame / BOIL_EVERY) % 3) * 7919);
    const w = Math.max(3, L.h * 0.026);
    const pen = { color: INK, width: w, rng };

    // pavimento
    const fl = [];
    const r0 = mulberry32(42);
    for (let x = -10; x <= L.W + 10; x += 40) fl.push([x, L.floorY + (r0() - 0.5) * 1.6 + (rng() - 0.5) * 0.8]);
    crayonPolyline(ctx, fl, { ...pen, width: w * 0.9 });

    // piedistallo
    const px = L.plinthX, pw = L.plinthW, ph = L.plinthH, fy = L.floorY;
    const left = px - pw / 2, right = px + pw / 2, top = fy - ph;
    crayonPolyline(ctx, [[left, fy], [left + 1, top], [right - 1, top], [right, fy]], pen);
    crayonLine(ctx, left - pw * 0.07, top, right + pw * 0.07, top, pen);

    // didascalia accanto al piedistallo
    if (this.label.length) {
      ctx.save();
      ctx.fillStyle = "rgba(244,241,234,0.55)";
      const size = Math.round(clamp(L.h * 0.055, 9, 11));
      ctx.font = `${size}px "IBM Plex Mono", monospace`;
      const lx = right + pw * 0.35;
      this.label.forEach((s, i) => ctx.fillText(s, lx, top + ph * 0.25 + i * size * 1.45));
      ctx.restore();
    }

    // stickman (rigido, ruotato attorno al piede d'appoggio)
    const f = this.figure();
    const { rot, lift } = this.waddle();
    const pivotX = this.x + (rot > 0 ? f.legs[1][0] : f.legs[0][0]);
    const c = Math.cos(rot), s = Math.sin(rot);
    const T = ([x, y]) => {
      const lx = this.x + x - pivotX, ly = y - lift;
      return [pivotX + lx * c - ly * s, fy + lx * s + ly * c];
    };
    const hip = T(f.hip), sh = T(f.sh), neck = T(f.neck), head = T(f.head);
    crayonLine(ctx, ...hip, ...neck, pen);
    for (const leg of f.legs) crayonLine(ctx, ...hip, ...T(leg), pen);
    for (const arm of f.arms) crayonLine(ctx, ...sh, ...T(arm), pen);
    crayonCircle(ctx, head[0], head[1], f.head[2], pen);

    this.drawHeadphones(this.headphonesPos(head, f.head[2]), pen, w);
  }

  headphonesPos(head, headR) {
    const L = this.L;
    const r = headR * 1.15;
    const onPlinth = { x: L.plinthX, y: L.floorY - L.plinthH - r * 0.55, r };
    const onHead = { x: head[0], y: head[1], r };
    if (this.wearing) return onHead;
    if (this.state === "lift") {
      const t = ease(clamp(this.t / 0.9, 0, 1));
      const arc = Math.sin(t * Math.PI) * L.h * 0.1;
      return { x: lerp(onPlinth.x, onHead.x, t), y: lerp(onPlinth.y, onHead.y, t) - arc, r };
    }
    return onPlinth;
  }

  drawHeadphones({ x, y, r }, pen, w) {
    const { ctx } = this;
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + 0.15 + (i / 16) * (Math.PI - 0.3);
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 1.05]);
    }
    crayonPolyline(ctx, pts, { ...pen, width: w * 0.9 });
    const cupY = y + r * 0.1;
    for (const sgn of [-1, 1]) {
      crayonFillEllipse(ctx, x + sgn * r * 0.98, cupY, r * 0.28, r * 0.44, 0, { color: this.cupColor, rng: pen.rng, density: 3.2 });
    }
  }
}
