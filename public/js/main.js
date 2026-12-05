import { ALBUM, ACCENT, PLINTH_LABEL, CRAYONS, COMMANDS } from "./config.js";
import { mulberry32, crayonFillEllipse } from "./crayon.js";
import { Scene } from "./scene.js";
import { Player } from "./audio.js";
import { DrawingCanvas } from "./canvas.js";
import { Recognizer } from "./recognizer.js";

const $ = (s) => document.querySelector(s);
const tracksEl = $("#tracks");
const banner = $("#banner");
const hint = $("#hint");
const nowEl = $("#now");

document.title = ALBUM.title;
document.documentElement.style.setProperty("--accent", ACCENT);
$("#album-title").textContent = ALBUM.title;
$("#album-year").textContent = `${ALBUM.year} — ${ALBUM.tracks.length} tracce`;

// ── elenco tracce ────────────────────────────────────────────────────
const buttons = ALBUM.tracks.map((t, i) => {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.innerHTML = `<span class="n">${String(i + 1).padStart(2, "0")}</span><span class="t">${t.title}</span>`;
  b.addEventListener("click", () => selectTrack(i));
  li.appendChild(b);
  tracksEl.appendChild(li);
  return b;
});

const showSongs = (v) => tracksEl.classList.toggle("hidden", !v);

// ── scena, player, tela ──────────────────────────────────────────────
const scene = new Scene($("#scene"), { cupColor: ACCENT, label: PLINTH_LABEL });
const player = new Player(ALBUM.tracks);
let wanted = -1; // traccia scelta, in attesa che lo stickman metta le cuffie

scene.onReady = () => { if (wanted >= 0) player.playTrack(wanted); };

player.onChange = (p) => {
  const t = p.current;
  buttons.forEach((b, i) => b.classList.toggle("active", i === p.index));
  nowEl.textContent = t ? `${p.playing ? "▶" : "■"} ${String(p.index + 1).padStart(2, "0")} — ${t.title}` : "";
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

let flashTimer;
function flash(cmd) {
  hint.classList.add("flash");
  hint.innerHTML = `<b>${cmd}</b>`;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    hint.classList.remove("flash");
    hint.innerHTML = "scrivi " + COMMANDS.map((c) => `<b>${c}</b>`).join(" / ");
  }, 1800);
}

const recognizer = new Recognizer(COMMANDS, (cmd) => command(cmd));

const drawing = new DrawingCanvas($("#draw"), {
  getBannerTop: () => banner.getBoundingClientRect().top,
  onStrokeEnd: (s) => recognizer.addStroke(s),
});
// il primo tocco sulla tela sblocca anche l'audio (Safari)
$("#draw").addEventListener("pointerdown", () => player.unlock(), { once: true });

// ── tavolozza: piccoli scarabocchi di pastello ───────────────────────
const palette = $("#palette");
const chips = CRAYONS.map((color, i) => {
  const c = document.createElement("canvas");
  const dpr = window.devicePixelRatio || 1;
  c.width = c.height = 26 * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  crayonFillEllipse(g, 13, 13, 9, 9, -0.3, { color, rng: mulberry32(i * 31 + 7), density: 7 });
  c.title = color;
  c.addEventListener("click", () => {
    drawing.color = color;
    chips.forEach((x) => x.classList.toggle("selected", x === c));
  });
  palette.appendChild(c);
  return c;
});
chips[0].classList.add("selected");

// per i test da console
window.__app = { scene, player, drawing, recognizer, command };
