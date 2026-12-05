import { ALBUM, THEMES, CRAYONS, COMMANDS, LINKS } from "./config.js";
import { mulberry32, crayonFillEllipse } from "./crayon.js";
import { renderHand } from "./handwriting.js";
import { Scene } from "./scene.js";
import { Player } from "./audio.js";
import { DrawingCanvas } from "./canvas.js";
import { Recognizer } from "./recognizer.js";
import { Generator } from "./generative.js";
import { InfiniteCanvas, GalleryScene } from "./gallery.js";
import { drawArrow } from "./icons.js";

const $ = (s) => document.querySelector(s);
const tracksEl = $("#tracks");
const banner = $("#banner");
const hint = $("#hint");
const nowEl = $("#now");
const pad2 = (n) => String(n).padStart(2, "0");
const html = document.documentElement;
let floor = "top"; // "top" | "gallery"

document.title = ALBUM.title;
$("#album-year").textContent = `${ALBUM.year} — ${ALBUM.tracks.length} tracks`;

// ── titolo e tracce, scritti a mano col pastello ─────────────────────
const titleCanvas = $("#album-title");
const buttons = ALBUM.tracks.map((t, i) => {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.setAttribute("aria-label", t.title);
  b.innerHTML = `<span class="n">${pad2(i + 1)}</span><canvas></canvas>`;
  b.addEventListener("click", () => selectTrack(i));
  li.appendChild(b);
  tracksEl.appendChild(li);
  return b;
});

function renderTexts(color) {
  const vw = window.innerWidth;
  const titleSize = Math.max(40, Math.min(92, vw * 0.062));
  const trackSize = Math.max(18, Math.min(34, vw * 0.023));
  renderHand(titleCanvas, ALBUM.title.split(/\s+/).join("\n"), { size: titleSize, color, seed: 11, tilt: -0.09, weight: 0.11 });
  buttons.forEach((b, i) =>
    renderHand(b.querySelector("canvas"), ALBUM.tracks[i].title, {
      size: trackSize, color, seed: 101 + i * 17, tilt: (i % 2 ? 0.02 : -0.035), weight: 0.12,
    })
  );
}

const showSongs = (v) => tracksEl.classList.toggle("hidden", !v);

// ── scena, player, tela ──────────────────────────────────────────────
const scene = new Scene($("#scene"));
const player = new Player(ALBUM.tracks);
let wanted = -1; // traccia scelta, in attesa che lo stickman metta le cuffie

scene.onReady = () => { if (wanted >= 0) player.playTrack(wanted); };

player.onChange = (p) => {
  const t = p.current;
  buttons.forEach((b, i) => b.classList.toggle("active", i === p.index));
  nowEl.textContent = t ? `${p.playing ? "▶" : "■"} ${pad2(p.index + 1)} — ${t.title}` : "";
};
player.onEnded = () => command("NEXT", true);

function selectTrack(i) {
  player.unlock();
  wanted = i;
  showSongs(false);
  if (scene.wearing) player.playTrack(i);
  else scene.goListen();
}

function command(cmd, silent = false) {
  switch (cmd) {
    case "STOP":
      player.stop();
      break;
    case "START":
      if (player.index < 0 && wanted < 0) selectTrack(0);
      else if (player.index >= 0) player.start();
      break;
    case "NEXT":
      if (player.index < 0 && wanted < 0) selectTrack(0);
      else if (scene.wearing) { wanted = (Math.max(player.index, wanted) + 1) % ALBUM.tracks.length; player.playTrack(wanted); }
      else wanted = (wanted + 1) % ALBUM.tracks.length;
      break;
    case "SONG":
      showSongs(true);
      break;
  }
  if (!silent) flash(cmd);
}

const HINT = "write " + COMMANDS.map((c) => `<b>${c}</b>`).join(" / ");
hint.innerHTML = HINT;
let flashTimer;
function flash(cmd) {
  hint.classList.add("flash");
  hint.innerHTML = `<b>${cmd}</b>`;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { hint.classList.remove("flash"); hint.innerHTML = HINT; }, 1800);
}

const recognizer = new Recognizer(COMMANDS, (cmd) => command(cmd));

const bannerTop = () => banner.getBoundingClientRect().top;

// disegni generati dalla musica (strato sotto le scritte dell'utente)
const gen = new Generator($("#gen"), {
  getBannerTop: bannerTop,
  getLevels: () => player.analyse(),
  isPlaying: () => player.playing && floor === "top",
  colors: { ink: THEMES[0].ink, accent: THEMES[0].accent },
});

const drawing = new DrawingCanvas($("#draw"), {
  getBannerTop: bannerTop,
  onStrokeEnd: (s) => recognizer.addStroke(s),
  onPoint: (x0, y0, x1, y1, w) => gen.mark(x0, y0, x1, y1, w),
});
gen.strokesSource = () => drawing.strokes;

// [branch sperimentazione] selettore dei modi generativi
const MODES = ["mix", "lines", "rain", "shapes", "spirals"];
let modeIndex = Math.max(0, MODES.indexOf(localStorage.getItem("gen-mode")));
const modeBtn = $("#mode");
function applyMode() {
  gen.setMode(MODES[modeIndex]);
  modeBtn.textContent = "mode: " + MODES[modeIndex];
  localStorage.setItem("gen-mode", MODES[modeIndex]);
}
modeBtn.addEventListener("click", () => { modeIndex = (modeIndex + 1) % MODES.length; applyMode(); });
applyMode();
gen.resize();
// il primo tocco sulla tela sblocca anche l'audio (Safari)
$("#draw").addEventListener("pointerdown", () => player.unlock(), { once: true });

// ── tavolozza: piccoli scarabocchi di pastello ───────────────────────
const palette = $("#palette");
const chips = CRAYONS.map((color, i) => {
  const c = document.createElement("canvas");
  const dpr = window.devicePixelRatio || 1;
  c.width = c.height = 24 * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  crayonFillEllipse(g, 12, 12, 8.5, 8.5, -0.3, { color, rng: mulberry32(i * 31 + 7), density: 7 });
  c.title = color;
  c.addEventListener("click", () => pickCrayon(color));
  palette.appendChild(c);
  return c;
});
function pickCrayon(color) {
  if (floor === "gallery") globalCanvas.color = color;
  else drawing.color = color;
  chips.forEach((x, i) => x.classList.toggle("selected", CRAYONS[i] === color));
}

// ── toggle colore della tela ─────────────────────────────────────────
const themeBtn = $("#theme");
let themeIndex = Math.max(0, THEMES.findIndex((t) => t.name === localStorage.getItem("canvas-theme")));
function applyTheme(i) {
  const t = THEMES[i];
  const root = document.documentElement.style;
  root.setProperty("--bg", t.bg);
  root.setProperty("--ink", t.ink);
  root.setProperty("--accent", t.accent);
  document.documentElement.dataset.theme = t.name;
  themeBtn.querySelector("i").style.background = THEMES[(i + 1) % THEMES.length].bg;
  themeBtn.title = `canvas: ${t.name}`;
  scene.setColors(t.ink, t.accent);
  gen.setColors({ ink: t.ink, accent: t.accent });
  renderTexts(t.accent);
  if (floor === "top") pickCrayon(t.ink); else drawing.color = t.ink;
  drawArrow(goDown.querySelector("canvas"), "down", t.ink);
  localStorage.setItem("canvas-theme", t.name);
}
themeBtn.addEventListener("click", () => { themeIndex = (themeIndex + 1) % THEMES.length; applyTheme(themeIndex); });

// ── botola e galleria con la tela globale ────────────────────────────
const goDown = $("#go-down"), goUp = $("#go-up");
const art = $("#art"), lights = $("#lights"), zoomVal = $("#zoom-val");
const GALLERY_INK = "#f4f1ea", GALLERY_CUPS = "#ff2a95";
const GALLERY_HINT = "global canvas — <b>scroll</b> or <b>right-drag</b> to move / <b>pinch</b> or <b>double-click</b> to zoom";

const coordsEl = $("#coords");
const globalCanvas = new InfiniteCanvas($("#global"), {
  onZoom: (s) => { zoomVal.textContent = Math.round(s * 100) + "%"; },
  onView: (x, y) => { coordsEl.textContent = `x ${Math.round(x)} · y ${Math.round(-y)}`; },
});
$("#home").addEventListener("click", () => globalCanvas.home());

// link scritti a mano (a destra della corda)
const linksEl = $("#links");
const linkEls = LINKS.map((l, i) => {
  const a = document.createElement("a");
  a.href = l.url;
  a.setAttribute("aria-label", l.label);
  if (!l.url.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; }
  a.appendChild(document.createElement("canvas"));
  linksEl.appendChild(a);
  return a;
});
function renderLinks(avail) {
  const size = Math.max(15, Math.min(24, window.innerWidth * 0.016));
  linkEls.forEach((a, i) => {
    const c = a.querySelector("canvas");
    renderHand(c, LINKS[i].label, { size, color: GALLERY_CUPS, seed: 300 + i * 13, tilt: i % 2 ? 0.03 : -0.04, weight: 0.12, align: "left" });
    const w = parseFloat(c.style.width);
    if (w > avail) { c.style.height = (parseFloat(c.style.height) * avail) / w + "px"; c.style.width = avail + "px"; }
  });
}
globalCanvas.color = CRAYONS[1];
const gallery = new GalleryScene($("#gallery-scene"), { ink: GALLERY_INK, cupColor: GALLERY_CUPS });
drawArrow(goUp.querySelector("canvas"), "up", GALLERY_INK);
goUp.classList.add("hidden");

scene.onLayout = (L) => {
  goDown.style.left = `${L.trapX - 27}px`;
  goDown.style.top = `${L.floorY - L.h * 0.8}px`;
};
scene.onLayout(scene.L);

gallery.onLayout = (L) => {
  goUp.style.left = `${L.ropeX + 10}px`;
  goUp.style.top = `${L.floorY - L.h * 1.05}px`;
  // link: nello spazio tra la corda e il bordo destro
  const linksLeft = L.ropeX + Math.max(36, L.h * 0.45);
  const avail = Math.max(60, L.W - linksLeft - 24);
  Object.assign(linksEl.style, { left: linksLeft + "px", top: L.ceilY + Math.max(56, L.H * 0.11) + "px", width: avail + "px" });
  renderLinks(avail);
  // la tela va dal bordo sinistro fino a poco prima della corda
  const left = Math.max(16, L.W * 0.06);
  const right = Math.max(16, L.W - (L.holeX - L.holeW / 2 - 28));
  const top = L.ceilY + Math.max(56, L.H * 0.11);
  const bottom = L.H - L.floorY + 28;
  Object.assign(art.style, { left: left + "px", right: right + "px", top: top + "px", bottom: bottom + "px" });
  // tre faretti appesi al soffitto
  lights.innerHTML = "";
  const artW = L.W - left - right;
  const lampY = L.ceilY + Math.max(14, L.H * 0.018);
  [0.2, 0.5, 0.8].forEach((f) => {
    const x = left + artW * f;
    const beam = document.createElement("div");
    beam.className = "beam";
    const bw = artW * 0.42;
    Object.assign(beam.style, { left: x - bw / 2 + "px", width: bw + "px", top: lampY + 12 + "px", height: top - lampY + 30 + "px" });
    const lamp = document.createElement("div");
    lamp.className = "lamp";
    Object.assign(lamp.style, { left: x + "px", top: lampY + "px" });
    lamp.style.setProperty("--stem", lampY - L.ceilY + "px");
    lights.append(beam, lamp);
  });
};
gallery.onLand = () => goUp.classList.remove("hidden");

function setFloor(f) {
  floor = f;
  html.classList.toggle("down", f === "gallery");
  html.classList.toggle("in-gallery", f === "gallery");
  hint.innerHTML = f === "gallery" ? GALLERY_HINT : HINT;
  pickCrayon(f === "gallery" ? globalCanvas.color : drawing.color);
}

goDown.addEventListener("click", () => {
  player.unlock();
  const ok = scene.goTrap(() => {
    setFloor("gallery");
    setTimeout(() => gallery.dropIn(scene.wearing, GALLERY_CUPS), 600);
  });
  if (ok) goDown.classList.add("hidden");
});

goUp.addEventListener("click", () => {
  const ok = gallery.climb(() => {
    setFloor("top");
    setTimeout(() => scene.emerge(), 600);
    setTimeout(() => goDown.classList.remove("hidden"), 2000);
  });
  if (ok) goUp.classList.add("hidden");
});

// zoom e spostamento della tela globale
document.querySelectorAll("#zoom [data-zoom]").forEach((b) =>
  b.addEventListener("click", () => globalCanvas.zoomBy(b.dataset.zoom === "in" ? 1.25 : 0.8))
);
const moveBtn = $("#move");
moveBtn.addEventListener("click", () => {
  globalCanvas.setMoveMode(!globalCanvas.moveMode);
  moveBtn.classList.toggle("on", globalCanvas.moveMode);
});

applyTheme(themeIndex);

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => renderTexts(THEMES[themeIndex].accent), 150);
});

// per i test da console
window.__app = { scene, player, drawing, recognizer, command, gen, gallery, globalCanvas };
