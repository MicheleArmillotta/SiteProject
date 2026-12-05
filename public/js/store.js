// Archivio dei tratti. Per ora: localStorage (solo questo browser).
// Al deploy su Vercel si sostituirà con uno store remoto (es. /api/strokes
// su Vercel KV / Upstash / Blob) con la stessa interfaccia load()/add(),
// così la tela diventa condivisa tra tutti i visitatori.

const KEY = "tela-strokes-v2";

export class LocalStore {
  load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; }
    catch { return []; }
  }
  add(stroke) {
    const all = this.load();
    all.push(stroke);
    try { localStorage.setItem(KEY, JSON.stringify(all)); }
    catch { /* quota piena: in locale va bene così */ }
  }
}

// Tela globale (piano di sotto). Per ora anche lei nel browser:
// è questa che al deploy diventerà condivisa e permanente per tutti.
const GLOBAL_KEY = "global-canvas-v1";

export class GlobalStore {
  load() {
    try { return JSON.parse(localStorage.getItem(GLOBAL_KEY)) || []; }
    catch { return []; }
  }
  add(stroke) {
    const all = this.load();
    all.push(stroke);
    try { localStorage.setItem(GLOBAL_KEY, JSON.stringify(all)); }
    catch { /* quota piena */ }
  }
}
