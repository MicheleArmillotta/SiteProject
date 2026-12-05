// Lo stickman squadrato e le cuffie, condivisi dai due piani.

import { crayonPolyline, crayonFillEllipse } from "./crayon.js";

/**
 * Disegna lo stickman con i piedi in (x, footY).
 * opts: { h, pen, rot, lift, pose: "stand" | "climb", phase }
 * Ritorna il centro della testa e metà lato, per posizionare le cuffie.
 */
export function drawStickman(ctx, x, footY, { h, pen, rot = 0, lift = 0, pose = "stand", phase = 0 }) {
  const side = h * 0.22;
  const shY = -h * 0.72, hipY = -h * 0.44;
  const shW = h * 0.12, hipW = h * 0.08;
  const head = { cx: 0, cy: shY - h * 0.05 - side / 2 };

  let arms, legs;
  if (pose === "climb") {
    // mani sulla corda (in x = +0.12h), alternate
    const up = phase % 2 ? -0.06 : 0.06;
    arms = [
      [[-shW, shY], [h * 0.04, shY - h * (0.3 + up)]],
      [[shW, shY], [h * 0.12, shY - h * (0.3 - up)]],
    ];
    legs = [
      [[0, hipY], [-hipW, phase % 2 ? -h * 0.06 : 0]],
      [[0, hipY], [hipW * 1.2, phase % 2 ? 0 : -h * 0.06]],
    ];
  } else {
    arms = [[[-shW, shY], [-shW - h * 0.07, -h * 0.4]], [[shW, shY], [shW + h * 0.07, -h * 0.4]]];
    legs = [[[0, hipY], [-hipW * 1.4, 0]], [[0, hipY], [hipW * 1.4, 0]]];
  }

  // rotazione rigida attorno al piede d'appoggio (dondolio a pinguino)
  const pivot = rot > 0 ? hipW * 1.4 : -hipW * 1.4;
  const c = Math.cos(rot), s = Math.sin(rot);
  const T = ([px, py]) => {
    const lx = px - pivot, ly = py - lift;
    return [x + pivot + lx * c - ly * s, footY + lx * s + ly * c];
  };
  const seg = (a) => crayonPolyline(ctx, a.map(T), pen);

  seg([[0, shY - h * 0.05], [0, shY]]);           // collo
  seg([[0, shY], [0, hipY]]);                     // busto
  seg([[-shW, shY], [shW, shY]]);                 // spalle
  arms.forEach(seg);
  legs.forEach(seg);
  const hs = side / 2, rng = pen.rng;
  const jit = () => (rng() - 0.5) * side * 0.05;
  const { cx, cy } = head;
  seg([[cx - hs + jit(), cy - hs], [cx + hs, cy - hs + jit()], [cx + hs + jit(), cy + hs], [cx - hs, cy + hs + jit()], [cx - hs + jit(), cy - hs - pen.width * 0.3]]);

  const [hx, hy] = T([cx, cy]);
  return { x: hx, y: hy, hs };
}

export function drawHeadphones(ctx, { x, y, r }, pen, cupColor) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI + 0.12 + (i / 16) * (Math.PI - 0.24);
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 1.05]);
  }
  crayonPolyline(ctx, pts, { ...pen, width: pen.width * 0.9 });
  const cupY = y + r * 0.12;
  for (const sgn of [-1, 1]) {
    crayonFillEllipse(ctx, x + sgn * r * 0.98, cupY, r * 0.26, r * 0.42, 0, { color: cupColor, rng: pen.rng, density: 3.6 });
  }
}

/** Posizione orizzontale della botola (e della corda al piano di sotto). */
export function trapX(W, h) {
  return Math.min(W - h * 0.7, Math.max(W * 0.5 + h * 1.4, W * 0.8));
}

export function stickmanHeight(H) {
  return Math.max(80, Math.min(150, H * 0.16));
}
