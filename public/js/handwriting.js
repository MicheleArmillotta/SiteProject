// Scrittura a mano in stampatello, disegnata con il pastello.
// Ogni lettera è una serie di tratti (polilinee) in un box alto 1;
// a ogni lettera vengono date piccole irregolarità (dimensione, rotazione,
// linea di base, tremolio) così sembra scritta davvero a mano.

import { mulberry32, crayonPolyline } from "./crayon.js";

const PI = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });

// [larghezza, tratti...]
const G = {
  A: [0.72, [[0, 1], [0.36, 0], [0.72, 1]], [[0.15, 0.62], [0.58, 0.6]]],
  B: [0.62, [[0, 1], [0, 0]], [[0, 0], [0.22, 0], ...arc(0.22, 0.24, 0.3, 0.24, -PI / 2, PI / 2), [0, 0.48], [0.26, 0.48], ...arc(0.26, 0.74, 0.34, 0.26, -PI / 2, PI / 2), [0, 1]]],
  C: [0.68, arc(0.36, 0.5, 0.36, 0.5, -0.7, -(2 * PI - 0.7), 18)],
  D: [0.66, [[0, 0], [0, 1]], [[0, 0], [0.18, 0], ...arc(0.18, 0.5, 0.46, 0.5, -PI / 2, PI / 2, 16), [0, 1]]],
  E: [0.6, [[0.6, 0], [0, 0], [0, 1], [0.62, 1]], [[0, 0.5], [0.46, 0.5]]],
  F: [0.6, [[0.62, 0], [0, 0], [0, 1]], [[0, 0.5], [0.46, 0.5]]],
  G: [0.74, arc(0.36, 0.5, 0.36, 0.5, -0.6, -(2 * PI - 0.6), 18), [[0.42, 0.56], [0.74, 0.56], [0.72, 0.92]]],
  H: [0.66, [[0, 0], [0, 1]], [[0.66, 0], [0.66, 1]], [[0, 0.5], [0.66, 0.5]]],
  I: [0.12, [[0.06, 0], [0.06, 1]]],
  J: [0.56, [[0.54, 0], [0.54, 0.68], ...arc(0.28, 0.68, 0.26, 0.32, 0, PI, 10)]],
  K: [0.62, [[0, 0], [0, 1]], [[0.6, 0], [0, 0.58]], [[0.2, 0.42], [0.64, 1]]],
  L: [0.56, [[0, 0], [0, 1], [0.58, 1]]],
  M: [0.82, [[0, 1], [0.05, 0], [0.41, 0.62], [0.77, 0], [0.82, 1]]],
  N: [0.66, [[0, 1], [0, 0], [0.66, 1], [0.66, 0]]],
  O: [0.74, arc(0.37, 0.5, 0.37, 0.5, -PI / 2 - 0.3, (3 * PI) / 2 + 0.1, 22)],
  P: [0.6, [[0, 1], [0, 0]], [[0, 0], [0.24, 0], ...arc(0.24, 0.26, 0.34, 0.26, -PI / 2, PI / 2), [0, 0.52]]],
  Q: [0.78, arc(0.37, 0.5, 0.37, 0.5, -PI / 2 - 0.3, (3 * PI) / 2 + 0.1, 22), [[0.46, 0.7], [0.8, 1.06]]],
  R: [0.62, [[0, 1], [0, 0]], [[0, 0], [0.24, 0], ...arc(0.24, 0.26, 0.34, 0.26, -PI / 2, PI / 2), [0, 0.52]], [[0.16, 0.52], [0.64, 1]]],
  S: [0.64, [...arc(0.33, 0.25, 0.31, 0.25, -0.4, -(3 * PI) / 2, 10), ...arc(0.33, 0.75, 0.33, 0.25, -PI / 2, PI * 0.9, 12)]],
  T: [0.72, [[0, 0], [0.72, 0]], [[0.36, 0], [0.36, 1]]],
  U: [0.64, [[0, 0], [0, 0.64], ...arc(0.32, 0.64, 0.32, 0.36, PI, 0, 12), [0.64, 0]]],
  V: [0.7, [[0, 0], [0.35, 1], [0.7, 0]]],
  W: [0.92, [[0, 0], [0.2, 1], [0.46, 0.34], [0.72, 1], [0.92, 0]]],
  X: [0.66, [[0, 0], [0.66, 1]], [[0.66, 0], [0, 1]]],
  Y: [0.7, [[0, 0], [0.35, 0.5], [0.7, 0]], [[0.35, 0.5], [0.35, 1]]],
  Z: [0.66, [[0, 0], [0.66, 0], [0, 1], [0.68, 1]]],
  0: [0.6, arc(0.3, 0.5, 0.3, 0.5, -PI / 2 - 0.2, (3 * PI) / 2 + 0.1, 20)],
  1: [0.32, [[0.02, 0.22], [0.26, 0], [0.26, 1]]],
  2: [0.62, [...arc(0.3, 0.28, 0.3, 0.28, -PI, 0.35, 10), [0, 1], [0.64, 1]]],
  3: [0.6, [...arc(0.29, 0.25, 0.29, 0.25, -PI * 0.9, PI / 2, 10), ...arc(0.29, 0.75, 0.31, 0.25, -PI / 2, PI * 0.9, 10)]],
  4: [0.64, [[0.46, 1], [0.46, 0], [0, 0.66], [0.66, 0.66]]],
  5: [0.6, [[0.6, 0], [0.06, 0], [0.02, 0.44], ...arc(0.3, 0.7, 0.3, 0.3, -PI * 0.75, PI * 0.85, 12)]],
  6: [0.62, [[0.52, 0], [0.06, 0.58], ...arc(0.31, 0.72, 0.29, 0.28, PI, 3 * PI, 16)]],
  7: [0.62, [[0, 0], [0.62, 0], [0.2, 1]]],
  8: [0.6, [...arc(0.3, 0.24, 0.25, 0.24, PI / 2, PI / 2 + 2 * PI, 14), ...arc(0.3, 0.74, 0.3, 0.26, -PI / 2, (3 * PI) / 2, 16)]],
  9: [0.62, arc(0.3, 0.3, 0.3, 0.3, 0, 2 * PI, 14), [[0.6, 0.3], [0.5, 1]]],
  "-": [0.42, [[0.04, 0.55], [0.4, 0.55]]],
  ".": [0.14, [[0.06, 0.95], [0.08, 0.98]]],
  ",": [0.16, [[0.1, 0.9], [0.04, 1.1]]],
  "'": [0.14, [[0.08, 0], [0.06, 0.26]]],
  "!": [0.14, [[0.07, 0], [0.07, 0.68]], [[0.07, 0.95], [0.08, 0.98]]],
  "?": [0.56, [...arc(0.28, 0.26, 0.28, 0.26, -PI, PI / 2, 10), [0.28, 0.68]], [[0.28, 0.95], [0.29, 0.98]]],
  "&": [0.56, [[0.28, 0.2], [0.28, 0.8]], [[0.02, 0.5], [0.56, 0.5]]],
  "/": [0.5, [[0.5, 0], [0, 1]]],
  " ": [0.42],
};

const normalize = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/**
 * Calcola i tratti di un testo (o più righe) in coordinate pixel.
 * Ritorna { strokes, width, height }.
 */
export function layoutHand(text, { size = 40, seed = 1, tilt = -0.05, lineGap = 1.25, align = "right" } = {}) {
  const rnd = mulberry32(seed);
  const j = (a) => (rnd() - 0.5) * 2 * a;
  const lines = String(text).split("\n");
  const lineData = lines.map((line, li) => {
    const strokes = [];
    let x = 0;
    for (const ch of normalize(line)) {
      const g = G[ch] || G[" "];
      const [w, ...paths] = g;
      const sc = size * (0.88 + rnd() * 0.26);     // ogni lettera di grandezza diversa
      const rot = j(0.09);                          // leggermente storta
      const by = j(size * 0.07);                    // linea di base irregolare
      const cx = (w * sc) / 2, cy = sc / 2;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      for (const p of paths) {
        strokes.push(p.map(([u, v]) => {
          const lx = u * sc - cx + j(size * 0.018), ly = v * sc - cy + j(size * 0.018);
          return [x + cx + lx * cr - ly * sr, li * size * lineGap + by + cy + lx * sr + ly * cr];
        }));
      }
      x += w * sc + size * (0.16 + rnd() * 0.1);
    }
    return { strokes, width: x - size * 0.2 };
  });
  const maxW = Math.max(...lineData.map((l) => l.width));
  // allineamento + inclinazione dell'intera scritta
  const all = [];
  lineData.forEach((l) => {
    const off = align === "right" ? maxW - l.width : align === "center" ? (maxW - l.width) / 2 : 0;
    for (const s of l.strokes) all.push(s.map(([x, y]) => [x + off, y]));
  });
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const out = all.map((s) => s.map(([x, y]) => {
    const p = [x * ct - y * st, x * st + y * ct];
    x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    return p;
  }));
  return { strokes: out.map((s) => s.map(([x, y]) => [x - x0, y - y0])), width: x1 - x0, height: y1 - y0 };
}

/** Disegna il testo su un <canvas> che si adatta alla scritta. */
export function renderHand(canvas, text, { size = 40, color = "#fff", seed = 1, tilt = -0.05, weight = 0.1, align = "right" } = {}) {
  const lay = layoutHand(text, { size, seed, tilt, align });
  const pen = size * weight;
  const pad = Math.ceil(pen * 1.5 + 2);
  const dpr = window.devicePixelRatio || 1;
  const W = Math.ceil(lay.width + pad * 2), H = Math.ceil(lay.height + pad * 2);
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(seed * 7 + 3);
  for (const s of lay.strokes) {
    crayonPolyline(ctx, s.map(([x, y]) => [x + pad, y + pad]), { color, width: pen, rng, density: 2.2 });
  }
}
