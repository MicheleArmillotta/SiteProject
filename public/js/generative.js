// Disegni generati dalla musica.
// "Mani invisibili" entrano da ogni lato dello schermo (o nascono dentro la tela)
// e disegnano col pastello guidate dal suono:
//   bassi  → quante mani arrivano e quanto è spesso il tratto
//   medi   → velocità
//   acuti  → quanto il segno trema
//   colpi  → spinta improvvisa; se la mano sta toccando una scritta, si spezza in schegge
// Quando incontrano le scritte dell'utente ci scivolano lungo il contorno.
// I segni stanno su strati separati, sotto le scritte, e sfumano in ~10 s.

import { crayonLine } from "./crayon.js";

const CELL = 5;          // risoluzione della mappa delle scritte (px)
const MAX_HANDS = 6;
const LAYER_SECONDS = 2.5; // ogni quanto si inizia uno strato nuovo
const LAYERS = 4;          // strati vivi → i segni durano ~10 s e sfumano

const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Generator {
  constructor(container, { getBannerTop, getLevels, isPlaying, colors }) {
    // strati che "invecchiano": il più nuovo riceve i segni, i vecchi sfumano
    // con l'opacità CSS e quando arrivano a zero vengono svuotati e riusati
    this.layers = Array.from({ length: LAYERS }, () => {
      const c = document.createElement("canvas");
      container.appendChild(c);
      return { c, ctx: c.getContext("2d"), born: performance.now() };
    });
    this.cur = 0;
    this.getBannerTop = getBannerTop;
    this.getLevels = getLevels;
    this.isPlaying = isPlaying;
    this.colors = colors;       // { ink, accent }
    this.hands = [];
    this.shards = [];
    this.spawnAcc = 0;
    this.boost = 0;
    this.strokesSource = () => [];
    this.last = performance.now();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((n) => this.loop(n));
  }

  setColors(colors) { this.colors = colors; this.clear(); }

  clear() {
    const now = performance.now();
    for (const l of this.layers) { l.ctx.clearRect(0, 0, this.W, this.H); l.born = now - LAYER_SECONDS * LAYERS * 1000; }
    this.layers[this.cur].born = now;
  }

  get ctx() { return this.layers[this.cur].ctx; }

  ageLayers(now) {
    const life = LAYER_SECONDS * LAYERS * 1000;
    if (now - this.layers[this.cur].born > LAYER_SECONDS * 1000) {
      this.cur = (this.cur + 1) % LAYERS;          // il più vecchio diventa il nuovo
      const l = this.layers[this.cur];
      l.ctx.clearRect(0, 0, this.W, this.H);
      l.born = now;
    }
    for (const l of this.layers) {
      const t = Math.min(1, (now - l.born) / life);
      l.c.style.opacity = Math.pow(1 - t, 1.4).toFixed(3);
    }
  }

  resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    for (const l of this.layers) {
      l.c.width = this.W * dpr; l.c.height = this.H * dpr;
      l.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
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
      life: rand(4, 8),
      entered: inside,
      leaving: false,
      sliding: 0,
      w: 1.2 + lv.bass * 4,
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
    try { this.ageLayers(now); this.step(dt); }
    catch (e) { console.error(e); }
    requestAnimationFrame((n) => this.loop(n));
  }

  // ── modi ─────────────────────────────────────────────────────────────
  // "lines" | "rain" | "shapes" | "spirals" | "mix"
  setMode(m) { this.mode = m; }

  /** Quanto conta ogni pennello: fisso nei modi singoli, guidato dalla musica in "mix". */
  weights(lv) {
    const m = this.mode || "lines";
    if (m !== "mix") return { lines: +(m === "lines"), rain: +(m === "rain"), shapes: +(m === "shapes"), spirals: +(m === "spirals") };
    const W = (this.mixW ||= { lines: 0.5, rain: 0, shapes: 0.5, spirals: 0 });
    const target = {
      lines: 0.25 + lv.mid * 0.9,
      rain: Math.max(0, lv.high - 0.2) * 1.6,
      spirals: Math.max(0, lv.bass - 0.5) * 2.5,
      shapes: 0.7,
    };
    for (const k in W) W[k] += (Math.min(1, target[k]) - W[k]) * 0.01; // cambia lentamente
    return W;
  }

  step(dt) {
    const lv = this.getLevels();
    const playing = this.isPlaying();
    const bt = this.getBannerTop();
    const w = this.weights(lv);
    if (lv.onset) this.boost = 1;
    this.boost *= Math.pow(0.02, dt);
    this.t = (this.t || 0) + dt;

    this.stepLines(dt, lv, playing && w.lines > 0.02 ? w.lines : 0, bt);
    this.stepRain(dt, lv, playing ? w.rain : 0, bt);
    this.stepShapes(dt, lv, playing ? w.shapes : 0, bt);
    this.stepSpirals(dt, lv, playing ? w.spirals : 0, bt);
    this.stepShards(dt, bt);
  }

  // ── linee (le "mani" originali) ───────────────────────────────────────
  stepLines(dt, lv, weight, bt) {
    const ctx = this.ctx;
    if (weight > 0) {
      this.spawnAcc += dt * (0.06 + lv.bass * 0.6) * weight;
      if (lv.onset) this.spawnAcc += 0.2 * weight;
      const cap = Math.min(MAX_HANDS, 1 + Math.round(lv.bass * 5 * weight));
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        if (this.hands.length < cap) this.spawnHand(lv);
      }
    }
    const speed = 30 + lv.mid * 170 + this.boost * 200;
    const wander = 0.4 + lv.high * 5;
    const density = 1.1 + lv.rms * 1.6;

    for (const h of this.hands) {
      h.age += dt;
      h.sliding = Math.max(0, h.sliding - dt);
      h.w += (1.2 + lv.bass * 4.5 - h.w) * Math.min(1, dt * 4);
      if (!h.leaving && h.age > h.life) { h.leaving = true; h.target = this.randomOutside(); }
      if (!h.leaving && Math.hypot(h.target[0] - h.x, h.target[1] - h.y) < 80) h.target = this.randomInside(100);
      const want = Math.atan2(h.target[1] - h.y, h.target[0] - h.x);
      h.a += angDiff(h.a, want) * Math.min(1, dt * 0.9);
      h.a += (Math.sin(h.age * 2.3 + h.seed) + Math.sin(h.age * 5.1 + h.seed * 1.7) * 0.6) * wander * dt;
      let nx = h.x + Math.cos(h.a) * speed * dt;
      let ny = h.y + Math.sin(h.a) * speed * dt;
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
      if (ny < bt || h.y < bt) crayonLine(ctx, h.x, Math.min(h.y, bt), nx, Math.min(ny, bt), { color: h.color, width: h.w, density });
      h.x = nx; h.y = ny;
      const far = nx < -120 || nx > this.W + 120 || ny < -120 || ny > bt + 120;
      h.dead = (h.entered && !inside && h.leaving) || far || h.age > h.life + 15;
    }
    this.hands = this.hands.filter((h) => !h.dead);
  }

  // ── pioggia sottile: densità dagli acuti, vento lento, cola sulle scritte ──
  stepRain(dt, lv, weight, bt) {
    const ctx = this.ctx;
    this.drops ||= [];
    const wind = Math.sin(this.t * 0.13) * 90 + Math.sin(this.t * 0.37) * 40;   // px/s
    if (weight > 0) {
      this.rainAcc = (this.rainAcc || 0) + dt * (2 + lv.high * 40 + lv.mid * 10) * weight;
      while (this.rainAcc >= 1 && this.drops.length < 110) {
        this.rainAcc -= 1;
        // dall'alto, ma con il vento a volte entra dai lati
        const side = Math.abs(wind) > 60 && Math.random() < 0.35;
        const x = side ? (wind > 0 ? -10 : this.W + 10) : rand(-60, this.W + 60);
        const y = side ? rand(0, bt * 0.7) : rand(-40, -5);
        this.drops.push({ x, y, vy: rand(320, 520) + lv.rms * 300, w: rand(0.6, 1.1), dash: rand(0.06, 0.14), color: Math.random() < 0.12 ? this.colors.accent : this.colors.ink, slide: 0 });
      }
    }
    for (const d of this.drops) {
      d.age = (d.age || 0) + dt;
      let vx = wind * 0.6, vy = d.vy;
      let nx = d.x + vx * dt, ny = d.y + vy * dt;
      // se resta troppo su una scritta, gocciola giù oltre il bordo
      if (d.stuck > 1.2) { d.dripping = (d.dripping || 0) + dt; if (d.dripping > 0.4) { d.stuck = 0; d.dripping = 0; } }
      if (this.occupied(nx, ny) && !d.dripping) {
        d.stuck = (d.stuck || 0) + dt;
        // cola lungo la scritta, sempre verso il basso; se è in piano gocciola dal bordo
        const n = this.normalAt(d.x, d.y) || [0, -1];
        let tx = -n[1], ty = n[0];
        if (ty < 0) { tx = -tx; ty = -ty; }
        const sp = d.vy * 0.25;
        nx = d.x + tx * sp * dt + n[0] * 0.5;
        ny = d.y + Math.max(ty, 0.15) * sp * dt + n[1] * 0.5;
        if (this.occupied(nx, ny)) { nx = d.x + tx * 2; ny = d.y + 0.5; }
        if (d.slide === 0 && lv.onset) this.burst(d.x, d.y, 3, -Math.PI / 2);
        d.slide = 0.3;
      }
      d.slide = Math.max(0, d.slide - dt);
      // a trattini: la goccia lascia segni corti, non righe continue (mentre cola invece traccia)
      const on = d.slide > 0 || (d.age % (d.dash * 2.6)) < d.dash;
      if (ny < bt && on) crayonLine(ctx, d.x, d.y, nx, ny, { color: d.color, width: d.w, density: 0.75 });
      d.x = nx; d.y = ny;
      d.dead = ny > bt || nx < -80 || nx > this.W + 80 || d.age > 8;
      if (d.dead && ny > bt && lv.onset && Math.random() < 0.3) this.burst(d.x, bt - 2, 2, -Math.PI / 2);
    }
    this.drops = this.drops.filter((d) => !d.dead);
  }

  // ── forme disegnate a mano, sui colpi; si spezzano sulle scritte ─────────
  stepShapes(dt, lv, weight, bt) {
    const ctx = this.ctx;
    this.shapes ||= [];
    if (weight > 0 && lv.onset && Math.random() < 0.75 * weight && this.shapes.length < 5) {
      const types = ["circle", "square", "triangle", "cross", "circle"];
      const type = types[Math.floor(Math.random() * types.length)];
      const r = 18 + lv.bass * 90 + Math.random() * 30;
      // ovunque, anche a metà fuori schermo
      const cx = rand(-r * 0.4, this.W + r * 0.4), cy = rand(-r * 0.4, bt - r * 0.2);
      this.shapes.push({ pts: shapePoints(type, cx, cy, r, rand(0, Math.PI * 2)), i: 1, speed: 40 + lv.mid * 120, w: 1.5 + lv.bass * 3, color: Math.random() < 0.35 ? this.colors.accent : this.colors.ink });
    }
    for (const sh of this.shapes) {
      // la mano invisibile percorre il contorno: più medi = più veloce
      let budget = (sh.speed + this.boost * 150) * dt * 6;
      while (budget > 0 && sh.i < sh.pts.length) {
        const [x0, y0] = sh.pts[sh.i - 1], [x1, y1] = sh.pts[sh.i];
        if (this.occupied(x1, y1)) {
          if (!sh.cracked || Math.random() < 0.15) this.burst(x1, y1, 4);   // si incrina sulla scritta
          sh.cracked = true;
        } else if (y1 < bt && y0 < bt) {
          crayonLine(ctx, x0, y0, x1, y1, { color: sh.color, width: sh.w, density: 1.5 });
        }
        const seg = Math.hypot(x1 - x0, y1 - y0);
        budget -= Number.isFinite(seg) ? seg : 0;
        sh.i++;
      }
    }
    this.shapes = this.shapes.filter((sh) => sh.i < sh.pts.length);
  }

  // ── spirali: si allargano coi bassi, girano coi medi, avvolgono le scritte ──
  stepSpirals(dt, lv, weight, bt) {
    const ctx = this.ctx;
    this.spirals ||= [];
    if (weight > 0) {
      this.spiralAcc = (this.spiralAcc || 0) + dt * (0.05 + lv.bass * 0.35) * weight + (lv.onset ? 0.25 * weight : 0);
      while (this.spiralAcc >= 1 && this.spirals.length < 4) {
        this.spiralAcc -= 1;
        const inside = Math.random() < 0.4;
        const [cx, cy] = inside ? this.randomInside(80) : this.randomOutside();
        const target = this.randomInside(140);
        this.spirals.push({
          cx, cy, target, th: rand(0, Math.PI * 2), r: rand(2, 8), dir: Math.random() < 0.5 ? 1 : -1,
          rmax: 60 + lv.bass * 220, w: 1.2 + lv.bass * 3, prev: null,
          color: Math.random() < 0.3 ? this.colors.accent : this.colors.ink,
        });
      }
    }
    for (const sp of this.spirals) {
      // il centro scivola verso l'interno, il raggio cresce coi bassi
      sp.cx += (sp.target[0] - sp.cx) * dt * 0.25;
      sp.cy += (sp.target[1] - sp.cy) * dt * 0.25;
      const omega = (1.2 + lv.mid * 4 + this.boost * 3) * sp.dir;
      sp.th += omega * dt;
      sp.r += (4 + lv.bass * 26) * dt;
      let x = sp.cx + Math.cos(sp.th) * sp.r, y = sp.cy + Math.sin(sp.th) * sp.r;
      if (this.occupied(x, y)) {
        sp.r = Math.max(2, sp.r - 5);       // si stringe e gira attorno alla scritta
        x = sp.cx + Math.cos(sp.th) * sp.r; y = sp.cy + Math.sin(sp.th) * sp.r;
        if (lv.onset) this.burst(x, y, 5);
      }
      if (sp.prev && y < bt && sp.prev[1] < bt && !this.occupied(x, y)) {
        crayonLine(ctx, sp.prev[0], sp.prev[1], x, y, { color: sp.color, width: sp.w, density: 1.3 });
      }
      sp.prev = [x, y];
      sp.dead = sp.r > sp.rmax;
    }
    this.spirals = this.spirals.filter((sp) => !sp.dead);
  }

  stepShards(dt, bt) {
    const ctx = this.ctx;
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

/** Contorno di una forma "a mano libera" come lista di punti. */
function shapePoints(type, cx, cy, r, rot) {
  const j = () => (Math.random() - 0.5) * r * 0.08;
  let pts = [];
  const poly = (corners) => {
    for (let k = 0; k < corners.length; k++) {
      const [ax, ay] = corners[k], [bx, by] = corners[(k + 1) % corners.length];
      const n = Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) / 4));
      for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n + j() * 0.3, ay + ((by - ay) * i) / n + j() * 0.3]);
    }
    pts.push([...corners[0]]);
  };
  if (type === "circle") {
    const n = Math.max(24, Math.round(r));
    const over = 0.15 + Math.random() * 0.3;            // il cerchio a mano si sovrappone un po'
    for (let i = 0; i <= n * (1 + over); i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (1 + Math.sin(a * 2 + rot) * 0.05);
      pts.push([Math.cos(a) * rr + j() * 0.2, Math.sin(a) * rr + j() * 0.2]);
    }
  } else if (type === "square") {
    poly([[-r, -r], [r, -r * 0.92], [r * 1.04, r], [-r * 0.96, r]]);
  } else if (type === "triangle") {
    poly([[0, -r * 1.1], [r, r * 0.7], [-r, r * 0.75]]);
  } else {
    // croce: due tratti, collegati da un salto invisibile
    pts = [[-r, -r], [r, r]];
    const n = 20;
    const a = Array.from({ length: n + 1 }, (_, i) => [-r + (2 * r * i) / n + j() * 0.2, -r + (2 * r * i) / n + j() * 0.2]);
    const b = Array.from({ length: n + 1 }, (_, i) => [r - (2 * r * i) / n + j() * 0.2, -r + (2 * r * i) / n + j() * 0.2]);
    pts = [...a, ...b];
    pts.jump = n + 1;
  }
  const c = Math.cos(rot), s = Math.sin(rot);
  const out = pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  if (pts.jump) out.splice(pts.jump, 0, [NaN, NaN]); // interrompe il tratto tra le due aste
  return out;
}
