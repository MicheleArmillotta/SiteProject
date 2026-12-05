// Motore "pastello a cera": ogni tratto è fatto di tanti piccoli granelli
// che si depositano solo sui "rilievi" della carta (grain map), così
// tutto ha la stessa texture ruvida, sia i disegni dell'utente che lo stickman.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── grana della carta: una piastrella di rumore ripetuta ─────────────
const TILE = 256;
const grainTile = (() => {
  const rnd = mulberry32(1234);
  const out = new Float32Array(TILE * TILE);
  // rumore "a valori" su più ottave
  const octave = (cell, weight) => {
    const n = TILE / cell;
    const g = new Float32Array(n * n).map(() => rnd());
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const gx = x / cell, gy = y / cell;
        const x0 = Math.floor(gx), y0 = Math.floor(gy);
        const fx = gx - x0, fy = gy - y0;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const v = (i, j) => g[((j % n) * n) + (i % n)];
        const a = v(x0, y0), b = v(x0 + 1, y0), c = v(x0, y0 + 1), d = v(x0 + 1, y0 + 1);
        out[y * TILE + x] += weight * ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy);
      }
    }
  };
  octave(16, 0.25);
  octave(4, 0.4);
  octave(2, 0.35);
  // contrasto: la carta ha "denti" netti
  for (let i = 0; i < out.length; i++) {
    const v = (out[i] - 0.5) * 2.2 + 0.5;
    out[i] = Math.min(1, Math.max(0, v));
  }
  return out;
})();

export function grain(x, y) {
  return grainTile[((y | 0) & (TILE - 1)) * TILE + ((x | 0) & (TILE - 1))];
}

// ── primitive ────────────────────────────────────────────────────────

/**
 * Deposita granelli di pastello in un disco centrato in (x,y).
 * opts: { color, width, rng, density }
 */
function stamp(ctx, x, y, w, rng, density, gx = 0, gy = 0) {
  const n = Math.max(2, Math.round(w * density));
  const r = w / 2;
  for (let k = 0; k < n; k++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * r;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    const g = grain(px + gx, py + gy);
    if (rng() > g * 1.25) continue; // il pastello salta i "buchi" della carta
    const s = 0.7 + rng() * 1.2;
    ctx.globalAlpha = 0.25 + 0.65 * g * (0.5 + rng() * 0.5);
    ctx.fillRect(px - s / 2, py - s / 2, s, s);
  }
}

// grainOffset: sposta la grana della carta (per una tela che si muove, così la grana segue i disegni)
export function crayonLine(ctx, x0, y0, x1, y1, { color, width = 5, rng = Math.random, density = 1.6, grainOffset } = {}) {
  const gx = grainOffset ? grainOffset[0] : 0, gy = grainOffset ? grainOffset[1] : 0;
  ctx.fillStyle = color;
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len / 0.9));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    stamp(ctx, x0 + dx * t, y0 + dy * t, width, rng, density, gx, gy);
  }
  ctx.globalAlpha = 1;
}

export function crayonPolyline(ctx, pts, opts) {
  for (let i = 1; i < pts.length; i++) {
    crayonLine(ctx, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], opts);
  }
}

/** Cerchio a mano libera (leggermente irregolare, chiude con una sovrapposizione). */
export function crayonCircle(ctx, cx, cy, r, opts) {
  const rng = opts.rng || Math.random;
  const wob = opts.wobble ?? 0.06;
  const pts = [];
  const start = rng() * Math.PI * 2;
  const seg = Math.max(14, Math.round(r * 1.2));
  const p1 = rng() * 6, p2 = rng() * 6;
  for (let i = 0; i <= seg + 2; i++) {
    const a = start + (i / seg) * Math.PI * 2;
    const rr = r * (1 + wob * Math.sin(a * 2 + p1) * 0.6 + wob * Math.sin(a * 3 + p2) * 0.4);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  crayonPolyline(ctx, pts, opts);
}

/** Riempimento a "scarabocchio" di un'ellisse (per i padiglioni delle cuffie). */
export function crayonFillEllipse(ctx, cx, cy, rx, ry, rot, opts) {
  const rng = opts.rng || Math.random;
  ctx.fillStyle = opts.color;
  const n = Math.round(rx * ry * (opts.density ?? 2.2));
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng());
    const lx = Math.cos(a) * d * rx, ly = Math.sin(a) * d * ry;
    const px = cx + lx * c - ly * s, py = cy + lx * s + ly * c;
    const g = grain(px, py);
    if (rng() > g * 1.2) continue;
    const sz = 0.8 + rng() * 1.2;
    ctx.globalAlpha = 0.3 + 0.6 * g;
    ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
}
