// Riconosce le parole-comando scritte a mano sulla tela.
// 1. dopo una pausa nel disegno raggruppa i tratti recenti in "parole"
// 2. ridisegna la parola più recente in nero su bianco, pulita
// 3. OCR con Tesseract.js e confronto (tollerante) con i comandi

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
const IDLE_MS = 900;      // pausa dopo l'ultimo tratto prima di leggere
const MAX_AGE_MS = 8000;  // i tratti più vecchi non contano più

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.async = true;
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

function bbox(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s.pts) {
    if (x < x0) x0 = x; if (y < y0) y0 = y;
    if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

function levenshtein(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// confusioni tipiche dell'OCR su lettere scritte a mano
const FIX = { "0": "O", "5": "S", "$": "S", "1": "T", "7": "T", "|": "I", "8": "B", "6": "G", "9": "G", "€": "E" };

export function matchCommand(raw, commands) {
  const txt = raw.toUpperCase().split("").map((c) => FIX[c] || c).join("").replace(/[^A-Z]/g, "");
  if (txt.length < 3) return null;
  let best = null, bestD = Infinity;
  for (const c of commands) {
    const d = levenshtein(txt, c);
    if (d < bestD) { bestD = d; best = c; }
  }
  return bestD === 0 || (bestD === 1 && txt.length >= 3) ? best : null;
}

/** Raggruppa i tratti in parole: tratti vicini in orizzontale e allineati in verticale. */
export function clusterWords(strokes) {
  const items = strokes.map((s) => ({ strokes: [s], b: bbox([s]) }));
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].b, b = items[j].b;
        const h = Math.max(a.h, b.h, 12);
        const gapX = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
        const gapY = Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
        const cyA = (a.y0 + a.y1) / 2, cyB = (b.y0 + b.y1) / 2;
        if (gapX < h * 0.9 && gapY < h * 0.3 && Math.abs(cyA - cyB) < h * 0.8) {
          items[i].strokes.push(...items[j].strokes);
          items[i].b = bbox(items[i].strokes);
          items.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return items;
}

/** Ridisegna i tratti come linee nere pulite su fondo bianco, a grandezza fissa. */
export function renderForOCR(strokes, b) {
  const target = 72; // altezza lettere in px
  const scale = target / Math.max(b.h, 10);
  const pad = 30;
  const c = document.createElement("canvas");
  c.width = Math.ceil(b.w * scale + pad * 2);
  c.height = Math.ceil(b.h * scale + pad * 2);
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#000"; g.lineWidth = 8; g.lineCap = "round"; g.lineJoin = "round";
  for (const s of strokes) {
    g.beginPath();
    s.pts.forEach(([x, y], i) => {
      const px = (x - b.x0) * scale + pad, py = (y - b.y0) * scale + pad;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    });
    if (s.pts.length === 1) g.lineTo((s.pts[0][0] - b.x0) * scale + pad + 0.1, (s.pts[0][1] - b.y0) * scale + pad);
    g.stroke();
  }
  return c;
}

export class Recognizer {
  constructor(commands, onCommand) {
    this.commands = commands;
    this.onCommand = onCommand;
    this.pending = [];
    this.timer = null;
    this.busy = false;
    this.worker = null;
    this.ready = this.init();
  }

  async init() {
    try {
      if (!window.Tesseract) await loadScript(TESSERACT_URL);
      this.worker = await window.Tesseract.createWorker("eng");
      await this.worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
        tessedit_pageseg_mode: "7", // una sola riga di testo
      });
      return true;
    } catch (err) {
      console.warn("Riconoscimento scrittura non disponibile:", err);
      return false;
    }
  }

  addStroke(s) {
    this.pending.push(s);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), IDLE_MS);
  }

  async run() {
    if (this.busy) { this.timer = setTimeout(() => this.run(), 300); return; }
    if (!(await this.ready)) return;
    const now = Date.now();
    this.pending = this.pending.filter((s) => now - s.t < MAX_AGE_MS);
    if (!this.pending.length) return;

    const newest = this.pending[this.pending.length - 1];
    const word = clusterWords(this.pending).find((w) => w.strokes.includes(newest));
    if (!word) return;
    const b = word.b;
    // una parola è più larga che alta e non è enorme
    if (b.w < b.h * 1.3 || b.h < 12 || b.h > window.innerHeight * 0.45 || word.strokes.length > 16) return;

    this.busy = true;
    try {
      const img = renderForOCR(word.strokes, b);
      const { data } = await this.worker.recognize(img);
      const cmd = matchCommand(data.text || "", this.commands);
      if (window.__DEBUG_OCR) console.log("OCR:", JSON.stringify(data.text), "→", cmd);
      if (cmd) {
        this.pending = this.pending.filter((s) => !word.strokes.includes(s));
        this.onCommand(cmd);
      }
    } finally {
      this.busy = false;
    }
  }
}
