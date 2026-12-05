// Icone disegnate col pastello (frecce della botola e della corda).

import { mulberry32, crayonPolyline } from "./crayon.js";

export function drawArrow(canvas, dir, color, size = 42) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.height = size * dpr;
  canvas.style.width = canvas.style.height = size + "px";
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, size, size);
  const rng = mulberry32(dir === "down" ? 3 : 9);
  const pen = { color, width: size * 0.11, rng, density: 2.4 };
  const c = size / 2, m = size * 0.18;
  const flip = dir === "down" ? 1 : -1;
  const tip = c + flip * (c - m), tail = c - flip * (c - m);
  crayonPolyline(g, [[c + 0.6, tail], [c - 0.4, tip]], pen);
  crayonPolyline(g, [[c - size * 0.26, tip - flip * size * 0.26], [c, tip], [c + size * 0.27, tip - flip * size * 0.24]], pen);
}
