// Disegni generati dalla musica.
// "Mani invisibili" entrano da ogni lato dello schermo (o nascono dentro la tela)
// e disegnano col pastello guidate dal suono:
//   bassi  → quante mani arrivano e quanto è spesso il tratto
//   medi   → velocità
//   acuti  → quanto il segno trema
//   colpi  → spinta improvvisa; se la mano sta toccando una scritta, si spezza in schegge
// Quando incontrano le scritte dell'utente ci scivolano lungo il contorno.
// I segni stanno su uno strato separato, sotto le scritte, e sfumano lentamente.

import { crayonLine } from "./crayon.js";

const CELL = 5;          // risoluzione della mappa delle scritte (px)
const MAX_HANDS = 14;
const FADE_EVERY = 0.6;  // s
const FADE_ALPHA = 0.06;

const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Generator {
  constructor(canvas, { getBannerTop, getLevels, isPlaying, colors }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.getBannerTop = getBannerTop;
    this.getLevels = getLevels;
    this.isPlaying = isPlaying;
    this.colors = colors;       // { ink, accent }
    this.hands = [];
    this.shards = [];
    this.spawnAcc = 0;
    this.fadeAcc = 0;
    this.boost = 0;
    this.strokesSource = () => [];
    this.last = performance.now();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((n) => this.loop(n));
  }

  setColors(colors) { this.colors = colors; this.clear(); }

  clear() { this.ctx.clearRect(0, 0, this.W, this.H); }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.canvas.width = this.W * dpr; this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cols = Math.ceil(this.W / CELL); this.rows = Math.ceil(this.H / CELL);
    this.grid = new Uint8Array(this.cols * this.rows);
    for (const s of this.strokesSource()) {
      const p = s.pts;
      this.mark(p[0][0], p[0][1], p[0][0], p[0][1], s.width);
      for (let i = 1; i < p.length; i++) this.mark(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], s.width);
    }
  }

  // ── mappa delle scritte dell'utente ─────────────────────────────────
  /** Segna un segmento di tratto dell'utente come "ostacolo". */
  mark(x0, y0, x1, y1, width) {
    const r = Math.ceil((width / 2 + 3) / CELL);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(len / 2));
    for (let i = 0; i <= steps; i++) {
      const cx = Math.floor((x0 + ((x1 - x0) * i) / steps) / CELL);
      const cy = Math.floor((y0 + ((y1 - y0) * i) / steps) / CELL);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const gx = cx + dx, gy = cy + dy;
        if (gx >= 0 && gy >= 0 && gx < this.cols && gy < this.rows) this.grid[gy * this.cols + gx] = 1;
      }
    }
  }

  occupied(x, y) {
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) return false;
    return this.grid[gy * this.cols + gx] === 1;
  }

  /** Direzione che si allontana dalla scritta più vicina. */
  normalAt(x, y) {
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL), R = 4;
    let sx = 0, sy = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const X = gx + dx, Y = gy + dy;
      if (X < 0 || Y < 0 || X >= this.cols || Y >= this.rows) continue;
      if (this.grid[Y * this.cols + X]) { sx += dx; sy += dy; }
    }
    const l = Math.hypot(sx, sy);
    return l ? [-sx / l, -sy / l] : null;
  }

  // ── mani ────────────────────────────────────────────────────────────
  randomInside(margin = 60) {
    return [rand(margin, this.W - margin), rand(margin, this.getBannerTop() - margin)];
  }

  randomOutside() {
    const m = 40, bt = this.getBannerTop();
    switch (Math.floor(Math.random() * 4)) {
      case 0: return [rand(0, this.W), -m];          // sopra
      case 1: return [this.W + m, rand(0, bt)];      // destra
      case 2: return [rand(0, this.W), bt + m];      // sotto (dal banner)
      default: return [-m, rand(0, bt)];             // sinistra
    }
  }

  spawnHand(lv) {
    const inside = Math.random() < 0.2;               // a volte nasce dentro la tela
    const [x, y] = inside ? this.randomInside() : this.randomOutside();
    const target = this.randomInside(100);
    const { ink, accent } = this.colors;
    this.hands.push({
      x, y,
      a: Math.atan2(target[1] - y, target[0] - x) + rand(-0.4, 0.4),
      target,
      seed: Math.random() * 100,
      age: 0,
      life: rand(5, 11),
      entered: inside,
      leaving: false,
      sliding: 0,
      w: 1.5 + lv.bass * 6,
      color: Math.random() < 0.25 ? accent : ink,
    });
  }

  burst(x, y, n, around) {
    for (let i = 0; i < n; i++) {
      const a = around !== undefined ? around + rand(-1.2, 1.2) : rand(0, Math.PI * 2);
      this.shards.push({ x, y, a, v: rand(160, 420), life: rand(0.15, 0.45), age: 0, w: rand(1, 2.4), color: this.colors.accent });
    }
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    try { this.step(dt); }
    catch (e) { console.error(e); }
    requestAnimationFrame((n) => this.loop(n));
  }

  step(dt) {
    const lv = this.getLevels();
    const playing = this.isPlaying();
    const bt = this.getBannerTop();
    const ctx = this.ctx;

    // lenta dissolvenza dei segni generati
    this.fadeAcc += dt;
    if (this.fadeAcc > FADE_EVERY) {
      this.fadeAcc = 0;
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0,0,0,${FADE_ALPHA})`;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.restore();
    }

    // nuove mani: più bassi = più mani
    if (playing) {
      this.spawnAcc += dt * (0.12 + lv.bass * 1.4);
      if (lv.onset) { this.spawnAcc += 0.35; this.boost = 1; }
      const cap = Math.min(MAX_HANDS, 2 + Math.round(lv.bass * 12));
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        if (this.hands.length < cap) this.spawnHand(lv);
      }
    }
    this.boost *= Math.pow(0.02, dt);

    const speed = 35 + lv.mid * 260 + this.boost * 220;
    const wander = 0.6 + lv.high * 6;
    const density = 1.1 + lv.rms * 1.6;

    for (const h of this.hands) {
      h.age += dt;
      h.sliding = Math.max(0, h.sliding - dt);
      h.w += (1.5 + lv.bass * 7 - h.w) * Math.min(1, dt * 4);

      // dopo un po' la mano se ne va verso fuori
      if (!h.leaving && h.age > h.life) { h.leaving = true; h.target = this.randomOutside(); }
      if (!h.leaving && Math.hypot(h.target[0] - h.x, h.target[1] - h.y) < 80) h.target = this.randomInside(100);

      // sterzata verso il bersaglio + tremolio
      const want = Math.atan2(h.target[1] - h.y, h.target[0] - h.x);
      h.a += angDiff(h.a, want) * Math.min(1, dt * 0.9);
      h.a += (Math.sin(h.age * 2.3 + h.seed) + Math.sin(h.age * 5.1 + h.seed * 1.7) * 0.6) * wander * dt;

      let nx = h.x + Math.cos(h.a) * speed * dt;
      let ny = h.y + Math.sin(h.a) * speed * dt;

      // scivola lungo le scritte
      if (this.occupied(nx, ny)) {
        const n = this.normalAt(h.x, h.y) || [-Math.cos(h.a), -Math.sin(h.a)];
        let tx = -n[1], ty = n[0];
        if (tx * Math.cos(h.a) + ty * Math.sin(h.a) < 0) { tx = -tx; ty = -ty; }
        h.a = Math.atan2(ty + n[1] * 0.25, tx + n[0] * 0.25);
        nx = h.x + Math.cos(h.a) * speed * dt;
        ny = h.y + Math.sin(h.a) * speed * dt;
        if (this.occupied(nx, ny)) { nx = h.x + n[0] * CELL; ny = h.y + n[1] * CELL; }
        if (h.sliding === 0 && lv.onset) this.burst(h.x, h.y, 7, Math.atan2(n[1], n[0]));
        h.sliding = 0.4;
      }
      if (lv.onset && h.sliding > 0) this.burst(h.x, h.y, 6, h.a + Math.PI);

      const inside = nx > 0 && nx < this.W && ny > 0 && ny < bt;
      if (inside) h.entered = true;
      if (ny < bt || h.y < bt) {
        crayonLine(ctx, h.x, Math.min(h.y, bt), nx, Math.min(ny, bt), { color: h.color, width: h.w, density });
      }
      h.x = nx; h.y = ny;
      const far = nx < -120 || nx > this.W + 120 || ny < -120 || ny > bt + 120;
      h.dead = (h.entered && !inside && h.leaving) || far || h.age > h.life + 15;
    }
    this.hands = this.hands.filter((h) => !h.dead);

    for (const s of this.shards) {
      s.age += dt;
      const v = s.v * (1 - s.age / s.life);
      const nx = s.x + Math.cos(s.a) * v * dt, ny = s.y + Math.sin(s.a) * v * dt;
      if (ny < bt && !this.occupied(nx, ny)) crayonLine(ctx, s.x, s.y, nx, ny, { color: s.color, width: s.w, density: 1.4 });
      s.x = nx; s.y = ny;
    }
    this.shards = this.shards.filter((s) => s.age < s.life);
  }
}
