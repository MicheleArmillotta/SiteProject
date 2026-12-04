// ─────────────────────────────────────────────────────────────
//  Configurazione dell'album: cambia qui titoli e file audio.
//  Metti gli mp3 in /public/audio con questi nomi.
//  Se un file manca, il sito suona una melodia segnaposto.
// ─────────────────────────────────────────────────────────────
export const ALBUM = {
  title: "Nome Album",
  tracks: [
    { title: "Traccia uno",     src: "audio/track1.mp3", color: "#e63946", bpm: 92 },
    { title: "Traccia due",     src: "audio/track2.mp3", color: "#f4a261", bpm: 84 },
    { title: "Traccia tre",     src: "audio/track3.mp3", color: "#2a9d8f", bpm: 100 },
    { title: "Traccia quattro", src: "audio/track4.mp3", color: "#457b9d", bpm: 76 },
    { title: "Traccia cinque",  src: "audio/track5.mp3", color: "#9b5de5", bpm: 110 },
  ],
};

// Colori dei pastelli che l'utente può scegliere per disegnare.
export const CRAYONS = [
  "#1d1d1d", // nero
  "#e63946", // rosso
  "#f4a261", // arancio
  "#f6d32d", // giallo
  "#43aa8b", // verde
  "#3a86ff", // blu
  "#9b5de5", // viola
  "#ff8fab", // rosa
  "#8d5a3b", // marrone
];

// Comandi che si possono scrivere a mano sulla tela.
export const COMMANDS = ["STOP", "START", "NEXT", "SONG"];
