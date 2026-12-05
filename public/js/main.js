import { ALBUM, THEMES, CRAYONS, COMMANDS } from "./config.js";
import { mulberry32, crayonFillEllipse } from "./crayon.js";
import { renderHand } from "./handwriting.js";
import { Scene } from "./scene.js";
import { Player } from "./audio.js";
import { DrawingCanvas } from "./canvas.js";
import { Recognizer } from "./recognizer.js";
import { Generator } from "./generative.js";

const $ = (s) => document.querySelector(s);
const tracksEl = $("#tracks");
const banner = $("#banner");
const hint = $("#hint");
const nowEl = $("#now");
const pad2 = (n) => String(n).padStart(2, "0");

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
  isPlaying: () => player.playing,
  colors: { ink: THEMES[0].ink, accent: THEMES[0].accent },
});

const drawing = new DrawingCanvas($("#draw"), {
  getBannerTop: bannerTop,
  onStrokeEnd: (s) => recognizer.addStroke(s),
  onPoint: (x0, y0, x1, y1, w) => gen.mark(x0, y0, x1, y1, w),
});
gen.strokesSource = () => drawing.strokes;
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
  drawing.color = color;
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
  pickCrayon(t.ink);
  localStorage.setItem("canvas-theme", t.name);
}
themeBtn.addEventListener("click", () => { themeIndex = (themeIndex + 1) % THEMES.length; applyTheme(themeIndex); });
applyTheme(themeIndex);

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => renderTexts(THEMES[themeIndex].accent), 150);
});

// per i test da console
window.__app = { scene, player, drawing, recognizer, command, gen };
