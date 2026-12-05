// ─────────────────────────────────────────────────────────────
//  Configurazione dell'album: cambia qui titoli e file audio.
//  Metti gli mp3 in /public/audio con questi nomi.
//  Se un file manca, il sito suona una melodia segnaposto.
// ─────────────────────────────────────────────────────────────
export const ALBUM = {
  title: "nome album",
  year: "2026",
  tracks: [
    { title: "traccia uno",     src: "audio/track1.mp3", bpm: 92 },
    { title: "traccia due",     src: "audio/track2.mp3", bpm: 84 },
    { title: "traccia tre",     src: "audio/track3.mp3", bpm: 100 },
    { title: "traccia quattro", src: "audio/track4.mp3", bpm: 76 },
    { title: "traccia cinque",  src: "audio/track5.mp3", bpm: 110 },
  ],
};

// Colore delle scritte (titolo, tracce) e dei padiglioni delle cuffie.
export const ACCENT = "#ff2a95";

// Didascalia "da museo" accanto al piedistallo.
export const PLINTH_LABEL = ["Cuffie, 2026", "oggetto trovato,", "piedistallo in legno"];

// Colori dei pastelli che l'utente può scegliere (il primo è quello iniziale).
export const CRAYONS = [
  "#f4f1ea", // bianco
  "#ff1f8e", // fucsia
  "#ff3b1f", // rosso vermiglio
  "#ff9500", // arancio
  "#ffe600", // giallo acido
  "#39ff6a", // verde lime
  "#00e5ff", // ciano
  "#2f5bff", // blu elettrico
  "#b04bff", // viola
];

// Comandi che si possono scrivere a mano sulla tela.
export const COMMANDS = ["STOP", "START", "NEXT", "SONG"];
