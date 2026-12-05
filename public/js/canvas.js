// La tela dell'utente. Ogni tratto è salvato come dati (colore, spessore,
// seed, punti) e ridisegnato in modo identico: così in futuro basterà
// salvare i tratti su un server per avere la tela condivisa.

import { mulberry32, crayonLine } from "./crayon.js";
import { LocalStore } from "./store.js";

export class DrawingCanvas {
  constructor(canvas, { getBannerTop, onStrokeEnd, onPoint }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.getBannerTop = getBannerTop;
    this.onStrokeEnd = onStrokeEnd;
    this.onPoint = onPoint;
    this.color = "#f4f1ea";
    this.width = 6;
    this.store = new LocalStore();
    this.strokes = this.store.load();
    this.current = null;

    canvas.addEventListener("pointerdown", (e) => this.down(e));
    canvas.addEventListener("pointermove", (e) => this.move(e));
    window.addEventListener("pointerup", (e) => this.up(e));
    window.addEventListener("pointercancel", (e) => this.up(e));
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  redraw() {
    this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const s of this.strokes) this.paint(s);
  }

  /** Ridisegna un tratto intero (stesso seed → stessi granelli). */
  paint(s) {
    const rng = mulberry32(s.seed);
    const opts = { color: s.color, width: s.width, rng };
    const p = s.pts;
    crayonLine(this.ctx, p[0][0], p[0][1], p[0][0] + 0.5, p[0][1] + 0.5, opts);
    for (let i = 1; i < p.length; i++) crayonLine(this.ctx, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], opts);
  }

  clampY(y) { return Math.min(y, this.getBannerTop() - this.width / 2); }

  down(e) {
    if (e.button !== undefined && e.button !== 0) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const pressure = e.pointerType === "pen" ? 0.6 + e.pressure * 0.8 : 1;
    this.current = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
      color: this.color,
      width: +(this.width * pressure).toFixed(1),
      seed,
      t: Date.now(),
      pts: [[Math.round(e.clientX), Math.round(this.clampY(e.clientY))]],
    };
    this.rng = mulberry32(seed);
    const [x, y] = this.current.pts[0];
    this.onPoint && this.onPoint(x, y, x, y, this.current.width);
    crayonLine(this.ctx, x, y, x + 0.5, y + 0.5, { color: this.color, width: this.current.width, rng: this.rng });
  }

  move(e) {
    if (!this.current) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const x = Math.round(ev.clientX), y = Math.round(this.clampY(ev.clientY));
      const pts = this.current.pts;
      const [lx, ly] = pts[pts.length - 1];
      if (Math.hypot(x - lx, y - ly) < 2) continue;
      pts.push([x, y]);
      this.onPoint && this.onPoint(lx, ly, x, y, this.current.width);
      crayonLine(this.ctx, lx, ly, x, y, { color: this.current.color, width: this.current.width, rng: this.rng });
    }
  }

  up() {
    if (!this.current) return;
    const s = this.current;
    this.current = null;
    this.strokes.push(s);
    this.store.add(s);
    this.onStrokeEnd && this.onStrokeEnd(s);
  }
}
