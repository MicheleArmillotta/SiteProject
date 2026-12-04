// Scena: pavimento, piedistallo con le cuffie, stickman.
// Disegnata a scatti (~10 fps) con 3 "varianti" della linea che si alternano
// (effetto "boil" dei cartoni fatti a mano).

import { mulberry32, crayonLine, crayonPolyline, crayonCircle, crayonFillEllipse } from "./crayon.js";

const INK = "#1d1d1d";
const FPS = 10;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// IK a due segmenti: dato spalla e bersaglio restituisce gomito e mano.
function ik(sx, sy, tx, ty, l1, l2, bend = 1) {
  let dx = tx - sx, dy = ty - sy;
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.01;
  if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; }
  const a = Math.atan2(dy, dx);
  const cosB = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const b = Math.acos(cosB) * bend;
  const ex = sx + Math.cos(a - b) * l1, ey = sy + Math.sin(a - b) * l1;
  return { ex, ey, hx: sx + dx, hy: sy + dy };
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.state = "idle";      // idle | walk | reach | lift | settle | listen
    this.t = 0;               // tempo nello stato corrente
    this.phase = 0;           // fase della camminata
    this.wearing = false;
    this.playing = false;
    this.bpm = 90;
    this.beatStart = 0;
    this.cupColor = INK;
    this.onReady = null;      // chiamata quando le cuffie sono in testa
    this.frame = 0;
    this.last = performance.now();
    this.acc = 0;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((n) => this.loop(n));
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth, H = window.innerHeight;
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const banner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--banner-h")) || 64;
    const h = clamp(H * 0.24, 110, 230);
    const L = {
      W, H, h,
      floorY: H - banner - Math.max(22, H * 0.05),
      homeX: Math.max(W * 0.12, h * 0.45),
      plinthX: W * 0.5,
      plinthW: h * 0.4,
      plinthH: h * 0.46,
    };
    L.standX = L.plinthX - h * 0.4;
    this.L = L;
    if (this.x === undefined || this.state === "idle") this.x = this.wearing ? L.standX : L.homeX;
    else if (this.state === "listen" || this.state === "settle") this.x = L.standX;
    this.draw();
  }

  /** Avvia la sequenza: cammina, prende le cuffie, le indossa → onReady(). */
  goListen(cupColor, bpm) {
    this.cupColor = cupColor || INK;
    this.bpm = bpm || 90;
    if (this.wearing) { this.onReady && this.onReady(); return; }
    if (this.state === "idle") { this.state = "walk"; this.t = 0; }
    // se è già in cammino, la sequenza prosegue: onReady userà la traccia più recente
  }

  setPlaying(p, bpm) {
    this.playing = p;
    if (bpm) this.bpm = bpm;
    if (p) this.beatStart = performance.now();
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
    switch (this.state) {
      case "walk": {
        const speed = L.h * 0.75;
        const dx = L.standX - this.x;
        const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
        this.x += step;
        this.phase += Math.abs(step) / (L.h * 0.2);
        if (Math.abs(L.standX - this.x) < 0.5) {
          this.x = L.standX;
          this.state = "reach"; this.t = 0;
        }
        break;
      }
      case "reach":
        // chiude il passo dolcemente
        this.phase = lerp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, 0.2);
        if (this.t > 0.6) { this.state = "lift"; this.t = 0; }
        break;
      case "lift":
        if (this.t > 1.0) {
          this.state = "settle"; this.t = 0; this.wearing = true;
          this.onReady && this.onReady();
        }
        break;
      case "settle":
        if (this.t > 0.5) { this.state = "listen"; this.t = 0; }
        break;
    }
  }

  // ── posa ────────────────────────────────────────────────────────────
  pose() {
    const L = this.L, h = L.h;
    const legL = h * 0.24, shinL = h * 0.23;
    const upL = h * 0.2, foreL = h * 0.19;
    const headR = h * 0.1;
    const walking = this.state === "walk";
    const A = walking ? 0.5 : 0;
    const ph = this.phase;

    // gambe relative all'anca
    const legs = [0, Math.PI].map((off) => {
      const s = Math.sin(ph + off);
      const th = walking ? A * s : (off ? 0.13 : -0.13);
      const bend = walking ? 0.8 * Math.max(0, Math.cos(ph + off)) : 0;
      const kx = Math.sin(th) * legL, ky = Math.cos(th) * legL;
      const sh = th - bend;
      const fx = kx + Math.sin(sh) * shinL, fy = ky + Math.cos(sh) * shinL;
      return { kx, ky, fx, fy };
    });
    const lowest = Math.max(legs[0].fy, legs[1].fy);
    let hipX = this.x, hipY = L.floorY - lowest;

    // ascolto: dondola la testa a tempo
    let nod = 0, sway = 0;
    if (this.state === "listen" && this.playing) {
      const beat = ((performance.now() - this.beatStart) / 1000) * (this.bpm / 60);
      nod = Math.abs(Math.sin(beat * Math.PI)) * h * 0.025;
      sway = Math.sin(beat * Math.PI * 0.5) * h * 0.012;
    }
    // respiro da fermo
    const breathe = Math.sin(performance.now() / 700) * h * 0.004;

    const shX = hipX + sway, shY = hipY - h * 0.3 + breathe;
    const neckX = shX + sway * 0.5, neckY = shY - h * 0.04;
    const headX = neckX + sway, headY = neckY - headR + nod;

    // braccia
    const hp = this.headphonesPos(headX, headY, headR);
    let arms;
    const rest = (side) => {
      const sw = walking ? -0.45 * Math.sin(ph + (side ? Math.PI : 0)) : 0.3 * (side ? 1 : -1);
      const ex = shX + Math.sin(sw) * upL, ey = shY + Math.cos(sw) * upL;
      const fw = sw + (walking ? 0.35 : (side ? -0.08 : 0.08));
      return { ex, ey, hx: ex + Math.sin(fw) * foreL, hy: ey + Math.cos(fw) * foreL };
    };
    if (this.state === "reach" || this.state === "lift" || this.state === "settle") {
      // mano verso le cuffie (o, mentre le indossa, ai lati della testa)
      let t = this.state === "reach" ? ease(clamp(this.t / 0.6, 0, 1)) : 1;
      const r0 = rest(0), r1 = rest(1);
      let tgtA, tgtB;
      if (this.state === "reach") {
        tgtA = [lerp(r0.hx, hp.x - hp.r * 0.9, t), lerp(r0.hy, hp.y, t)];
        tgtB = [lerp(r1.hx, hp.x + hp.r * 0.2, t), lerp(r1.hy, hp.y - hp.r * 0.6, t)];
      } else if (this.state === "lift") {
        tgtA = [hp.x - hp.r * 1.1, hp.y + hp.r * 0.2];
        tgtB = [hp.x + hp.r * 1.1, hp.y + hp.r * 0.2];
      } else {
        const s = ease(clamp(this.t / 0.5, 0, 1));
        tgtA = [lerp(hp.x - hp.r * 1.1, r0.hx, s), lerp(hp.y + hp.r * 0.2, r0.hy, s)];
        tgtB = [lerp(hp.x + hp.r * 1.1, r1.hx, s), lerp(hp.y + hp.r * 0.2, r1.hy, s)];
      }
      arms = [ik(shX, shY, tgtA[0], tgtA[1], upL, foreL, -1), ik(shX, shY, tgtB[0], tgtB[1], upL, foreL, 1)];
    } else {
      arms = [rest(0), rest(1)];
    }

    return {
      hip: [hipX, hipY], sh: [shX, shY], neck: [neckX, neckY],
      head: [headX, headY, headR],
      legs: legs.map((l) => ({ k: [hipX + l.kx, hipY + l.ky], f: [hipX + l.fx, hipY + l.fy] })),
      arms: arms.map((a) => ({ e: [a.ex, a.ey], h: [a.hx, a.hy] })),
      hp,
    };
  }

  /** Posizione delle cuffie: sul piedistallo, in mano, o in testa. */
  headphonesPos(headX, headY, headR) {
    const L = this.L;
    const r = headR * 1.15;
    const onPlinth = { x: L.plinthX, y: L.floorY - L.plinthH - r * 0.55, r };
    const onHead = { x: headX, y: headY, r };
    if (this.wearing) return { ...onHead, worn: true };
    if (this.state === "lift") {
      const t = ease(clamp(this.t / 1.0, 0, 1));
      const arc = Math.sin(t * Math.PI) * L.h * 0.12;
      return { x: lerp(onPlinth.x, onHead.x, t), y: lerp(onPlinth.y, onHead.y, t) - arc, r, worn: t > 0.98 };
    }
    return onPlinth;
  }

  // ── disegno ─────────────────────────────────────────────────────────
  draw() {
    const { ctx, L } = this;
    if (!L) return;
    ctx.clearRect(0, 0, L.W, L.H);
    const rng = mulberry32(1000 + (this.frame % 3) * 7919);
    const w = Math.max(3.2, L.h * 0.028);
    const pen = { color: INK, width: w, rng };

    // pavimento: una linea leggermente storta da bordo a bordo
    const fl = [];
    const r0 = mulberry32(42);
    for (let x = -10; x <= L.W + 10; x += 40) fl.push([x, L.floorY + (r0() - 0.5) * 1.6 + (rng() - 0.5) * 1]);
    crayonPolyline(ctx, fl, { ...pen, width: w * 0.9 });

    // piedistallo (stile museo)
    const px = L.plinthX, pw = L.plinthW, ph = L.plinthH, fy = L.floorY;
    const left = px - pw / 2, right = px + pw / 2, top = fy - ph;
    crayonPolyline(ctx, [[left, fy], [left + 1, top], [right - 1, top], [right, fy]], pen);
    crayonLine(ctx, left - pw * 0.08, top, right + pw * 0.08, top, pen);
    crayonLine(ctx, left - pw * 0.06, top + ph * 0.1, right + pw * 0.06, top + ph * 0.1, { ...pen, width: w * 0.6 });

    const p = this.pose();
    // stickman
    const [hx, hy] = p.hip, [sx, sy] = p.sh, [nx, ny] = p.neck, [cx, cy, cr] = p.head;
    crayonLine(ctx, hx, hy, nx, ny, pen);
    for (const leg of p.legs) crayonPolyline(ctx, [[hx, hy], leg.k, leg.f], pen);
    for (const arm of p.arms) crayonPolyline(ctx, [[sx, sy], arm.e, arm.h], pen);
    crayonCircle(ctx, cx, cy, cr, pen);

    this.drawHeadphones(p.hp, pen, w);
  }

  drawHeadphones(hp, pen, w) {
    const { ctx } = this;
    const { x, y, r } = hp;
    // archetto
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + 0.15 + (i / 16) * (Math.PI - 0.3);
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 1.05]);
    }
    crayonPolyline(ctx, pts, { ...pen, width: w * 0.9 });
    // padiglioni
    const cupY = y + r * 0.1;
    for (const sgn of [-1, 1]) {
      const cx = x + sgn * r * 0.98;
      crayonFillEllipse(ctx, cx, cupY, r * 0.26, r * 0.42, 0, { color: this.cupColor, rng: pen.rng, density: 2.6 });
      crayonCircle(ctx, cx, cupY, r * 0.34, { ...pen, width: w * 0.7, wobble: 0.12 });
    }
  }
}
