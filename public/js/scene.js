// Piano di sopra: pavimento, piedistallo con le cuffie, botola, stickman.
// Movimento ridotto al minimo: la figura è rigida e avanza dondolando
// "a pinguino"; le cuffie salgono da sole sulla testa.
// Le linee alternano 3 varianti (effetto "boil" dei disegni animati a mano).

import { mulberry32, crayonLine, crayonPolyline, crayonCircle } from "./crayon.js";
import { drawStickman, drawHeadphones, trapX, stickmanHeight } from "./stickman.js";

const FPS = 10;
const BOIL_EVERY = 3;
const GRAVITY = 2600; // px/s²

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Scene {
  constructor(canvas, { ink = "#f4f1ea", cupColor = "#ff2a95" } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ink = ink;
    this.cupColor = cupColor;
    // idle | walk | pause | lift | listen | drop | gone | emerge
    this.state = "idle";
    this.t = 0;
    this.dist = 0;
    this.wearing = false;
    this.fallY = 0;          // quanto è sceso nella botola
    this.vy = 0;
    this.lid = 0;            // 0 = botola chiusa, 1 = aperta
    this.lidTarget = 0;
    this.onReady = null;     // cuffie in testa
    this.onLayout = null;    // per posizionare l'icona della botola
    this.frame = 0;
    this.last = performance.now();
    this.acc = 0;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((n) => this.loop(n));
  }

  setColors(ink, cupColor) { this.ink = ink; this.cupColor = cupColor; this.draw(); }

  get busy() { return !["idle", "listen"].includes(this.state); }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const W = this.canvas.clientWidth || window.innerWidth;
    const H = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const banner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--banner-h")) || 64;
    const h = stickmanHeight(H);
    const L = {
      W, H, h,
      floorY: H - banner - Math.max(22, H * 0.05),
      homeX: Math.max(W * 0.12, h * 0.6),
      plinthX: W * 0.5,
      plinthW: h * 0.42,
      plinthH: h * 0.5,
      trapX: trapX(W, h),
      trapW: h * 0.55,
    };
    L.standX = L.plinthX - h * 0.5;
    const oldW = this.L ? this.L.W : W;
    this.x = this.x === undefined ? L.homeX : (this.x / oldW) * W;
    if (this.state === "listen" || this.state === "pause" || this.state === "lift") this.x = L.standX;
    if (this.state === "drop" || this.state === "emerge") this.x = L.trapX;
    this.L = L;
    this.onLayout && this.onLayout(L);
    this.draw();
  }

  walkTo(x, after) {
    this.state = "walk";
    this.walkTarget = x;
    this.afterWalk = after;
  }

  /** Cammina fino alle cuffie e le indossa → onReady(). */
  goListen() {
    if (this.wearing) { if (this.state === "listen" || this.state === "idle") this.onReady && this.onReady(); return; }
    if (this.state === "idle") this.walkTo(this.L.standX, () => { this.state = "pause"; this.t = 0; });
  }

  /** Cammina sulla botola e ci cade dentro → onFell(). */
  goTrap(onFell) {
    if (["drop", "gone", "emerge"].includes(this.state)) return false;
    if (this.busy) { this.queuedTrap = onFell; return true; }   // lo fa appena ha finito
    this.queuedTrap = null;
    this.onFell = onFell;
    this.walkTo(this.L.trapX, () => { this.state = "drop"; this.t = 0; this.fallY = 0; this.vy = 0; this.lidTarget = 1; });
    return true;
  }

  /** Se era stata chiesta la botola mentre era occupato, ci va ora. */
  settled() {
    if (this.queuedTrap && !this.busy) { const f = this.queuedTrap; this.queuedTrap = null; this.goTrap(f); }
  }

  /** Risale dalla botola (dopo la corda) e si sposta di lato. */
  emerge() {
    this.state = "emerge";
    this.t = 0;
    this.x = this.L.trapX;
    this.fallY = this.L.h * 1.3;
    this.lidTarget = 1;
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
    this.lid += clamp(this.lidTarget - this.lid, -dt * 6, dt * 6);

    switch (this.state) {
      case "walk": {
        const d = this.walkTarget - this.x;
        const step = Math.sign(d) * Math.min(Math.abs(d), L.h * 0.9 * dt);
        this.x += step;
        this.dist += Math.abs(step);
        if (Math.abs(this.walkTarget - this.x) < 0.5) {
          this.x = this.walkTarget;
          const after = this.afterWalk;
          this.state = this.wearing ? "listen" : "idle";
          after && after();
          this.settled();
        }
        break;
      }
      case "pause":
        if (this.t > 0.35) { this.state = "lift"; this.t = 0; }
        break;
      case "lift":
        if (this.t > 0.9) {
          this.state = "listen"; this.t = 0; this.wearing = true;
          this.onReady && this.onReady();
          this.settled();
        }
        break;
      case "drop":
        if (this.lid > 0.6) {
          this.vy += GRAVITY * dt;
          this.fallY += this.vy * dt;
        }
        if (this.fallY > L.h * 1.6) {
          this.state = "gone"; this.t = 0;
          this.onFell && this.onFell();
        }
        break;
      case "gone":
        if (this.t > 0.4) this.lidTarget = 0;
        break;
      case "emerge":
        this.fallY = L.h * 1.3 * (1 - ease(clamp(this.t / 0.7, 0, 1)));
        if (this.t > 0.7) {
          this.fallY = 0;
          this.lidTarget = 0;
          this.walkTo(L.trapX - L.h * 0.8, null);
        }
        break;
    }
  }

  waddle() {
    if (this.state !== "walk") return { rot: 0, lift: 0 };
    const p = (this.dist / (this.L.h * 0.18)) * Math.PI;
    return { rot: Math.sin(p) * 0.09, lift: Math.abs(Math.sin(p)) * this.L.h * 0.015 };
  }

  // ── disegno ─────────────────────────────────────────────────────────
  draw() {
    const { ctx, L } = this;
    if (!L) return;
    ctx.clearRect(0, 0, L.W, L.H);
    const rng = mulberry32(1000 + (Math.floor(this.frame / BOIL_EVERY) % 3) * 7919);
    const w = Math.max(3, L.h * 0.03);
    const pen = { color: this.ink, width: w, rng };
    const fy = L.floorY;

    // pavimento, interrotto dalla botola
    const gapL = L.trapX - L.trapW / 2, gapR = L.trapX + L.trapW / 2;
    const r0 = mulberry32(42);
    const left = [], right = [];
    for (let x = -10; x <= L.W + 10; x += 40) {
      const y = fy + (r0() - 0.5) * 1.6 + (rng() - 0.5) * 0.8;
      if (x < gapL) left.push([x, y]);
      else if (x > gapR) right.push([x, y]);
    }
    left.push([gapL, fy]); right.unshift([gapR, fy]);
    const floorPen = { ...pen, width: Math.max(3, w * 0.9) };
    crayonPolyline(ctx, left, floorPen);
    crayonPolyline(ctx, right, floorPen);

    // botola: anta incernierata a sinistra, si apre verso il basso
    // (da chiusa: anta staccata dal pavimento da due fessure, cerniera e maniglia ad anello)
    const seam = w * 1.6;
    const a = this.lid * 1.7;
    const hx = gapL + seam;
    const lw = L.trapW - seam * 2;
    const lx = hx + Math.cos(a) * lw, ly = fy + 2 + Math.sin(a) * lw;
    crayonLine(ctx, hx, fy + 2, lx, ly, { ...pen, width: w * 1.1 });
    crayonLine(ctx, hx - w * 0.2, fy - w * 0.9, hx + w * 0.4, fy + w * 1.4, { ...pen, width: w * 0.6 });   // cerniera
    if (this.lid < 0.05) crayonCircle(ctx, gapR - seam - lw * 0.18, fy - w * 1.6, w * 1.4, { ...pen, width: w * 0.55, wobble: 0.15 });
    crayonLine(ctx, gapL, fy, gapL, fy + L.h * 0.14, { ...pen, width: w * 0.6 });
    crayonLine(ctx, gapR, fy, gapR, fy + L.h * 0.14, { ...pen, width: w * 0.6 });

    // piedistallo
    const px = L.plinthX, pw = L.plinthW, ph = L.plinthH;
    const pl = px - pw / 2, pr = px + pw / 2, top = fy - ph;
    crayonPolyline(ctx, [[pl, fy], [pl + 1, top], [pr - 1, top], [pr, fy]], pen);
    crayonLine(ctx, pl - pw * 0.07, top, pr + pw * 0.07, top, pen);

    if (this.state === "gone") {
      if (!this.wearing) drawHeadphones(ctx, this.headphonesPos(null), pen, this.cupColor);
      return;
    }

    // stickman (quando entra/esce dalla botola si vede solo sopra il pavimento)
    const inHole = this.state === "drop" || this.state === "emerge";
    if (inHole) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, fy - 1); ctx.clip(); }
    const { rot, lift } = this.waddle();
    const head = drawStickman(ctx, this.x, fy + this.fallY, { h: L.h, pen, rot, lift });
    if (this.wearing) drawHeadphones(ctx, { x: head.x, y: head.y, r: head.hs * 1.3 }, pen, this.cupColor);
    if (inHole) ctx.restore();
    if (!this.wearing) drawHeadphones(ctx, this.headphonesPos(head), pen, this.cupColor);
  }

  headphonesPos(head) {
    const L = this.L;
    const r = L.h * 0.11 * 1.3;
    const onPlinth = { x: L.plinthX, y: L.floorY - L.plinthH - r * 0.55, r };
    if (this.state === "lift" && head) {
      const t = ease(clamp(this.t / 0.9, 0, 1));
      const arc = Math.sin(t * Math.PI) * L.h * 0.12;
      return { x: lerp(onPlinth.x, head.x, t), y: lerp(onPlinth.y, head.y, t) - arc, r };
    }
    return onPlinth;
  }
}
