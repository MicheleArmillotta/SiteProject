// ─────────────────────────────────────────────────────────────
//  Configurazione dell'album: cambia qui titoli e file audio.
//  Metti gli mp3 in /public/audio con questi nomi.
//  Se un file manca, il sito suona una melodia segnaposto.
// ─────────────────────────────────────────────────────────────
export const ALBUM = {
  title: "album name",   // ogni parola va su una riga
  year: "2026",
  tracks: [
    { title: "muri",        src: "audio/track1.m4a", bpm: 92 },
    { title: "track two",   src: "audio/track2.mp3", bpm: 84 },
    { title: "track three", src: "audio/track3.mp3", bpm: 100 },
    { title: "track four",  src: "audio/track4.mp3", bpm: 76 },
    { title: "track five",  src: "audio/track5.mp3", bpm: 110 },
  ],
};

// Colori della tela. bg = sfondo, ink = stickman/pavimento, accent = scritte.
// Il toggle in basso a destra passa da un tema all'altro.
export const THEMES = [
  { name: "black", bg: "#0a0a0a", ink: "#f4f1ea", accent: "#ff2a95" },
  { name: "red",   bg: "#e8000b", ink: "#f4f1ea", accent: "#0a0a0a" },
  { name: "green", bg: "#00c43a", ink: "#0a0a0a", accent: "#ff2a95" },
];

// Colori dei pastelli che l'utente può scegliere.
export const CRAYONS = [
  "#f4f1ea", // white
  "#0a0a0a", // black
  "#ff2a95", // fuchsia
  "#ff3b1f", // vermilion
  "#ff9500", // orange
  "#ffe600", // acid yellow
  "#39ff6a", // lime
  "#00e5ff", // cyan
  "#2f5bff", // electric blue
  "#b04bff", // violet
];

// Link nella galleria (a destra della corda), scritti a mano come le tracce.
// ⚠ indirizzi segnaposto: sostituiscili con i tuoi.
export const LINKS = [
  { label: "bandcamp",  url: "https://bandcamp.com/" },
  { label: "spotify",   url: "https://open.spotify.com/" },
  { label: "instagram", url: "https://instagram.com/" },
  { label: "youtube",   url: "https://youtube.com/" },
  { label: "contact",   url: "mailto:hello@example.com" },
];

// Comandi che si possono scrivere a mano sulla tela.
export const COMMANDS = ["STOP", "START", "NEXT", "SONG"];
