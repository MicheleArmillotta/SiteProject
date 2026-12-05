// Player: prova a suonare l'mp3 della traccia; se il file non esiste
// usa una piccola melodia generata (segnaposto per i test in locale).

export class Player {
  constructor(tracks) {
    this.tracks = tracks;
    this.index = -1;
    this.playing = false;
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.synth = null;
    this.usingSynth = false;
    this.onChange = null;
    this.onEnded = null;
    this.audio.addEventListener("ended", () => { if (this.playing && !this.usingSynth) this.onEnded && this.onEnded(); });
    this.loadToken = 0;
    this.unlocked = false;
    this.levels = { bass: 0, mid: 0, high: 0, rms: 0, onset: false };
  }

  /** Va chiamato dentro un gesto dell'utente (Safari/iOS bloccano l'audio altrimenti). */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx.resume();
    // analizzatore: tutto l'audio (mp3 o melodia segnaposto) passa da qui
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.3;
    this.analyser.connect(this.ctx.destination);
    try {
      this.ctx.createMediaElementSource(this.audio).connect(this.analyser);
    } catch (e) { console.warn("Analisi audio non disponibile per i file:", e); }
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.prevBass = 0;
    this.lastOnset = 0;
    // "sblocca" l'elemento audio con un suono vuoto
    this.audio.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
    this.audio.play().catch(() => {});
  }

  get current() { return this.tracks[this.index]; }

  async load(i) {
    this.stopAll();
    this.index = ((i % this.tracks.length) + this.tracks.length) % this.tracks.length;
    const t = this.current;
    this.usingSynth = false;
    const token = ++this.loadToken;
    const ok = await this.tryFile(t.src);
    if (token !== this.loadToken) return false;
    if (!ok) {
      this.usingSynth = true;
      this.synth = new Synth(this.ctx, this.analyser, this.index, t.bpm || 90);
    }
    return true;
  }

  tryFile(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(false);
      const a = this.audio;
      const done = (v) => { a.removeEventListener("canplay", yes); a.removeEventListener("error", no); resolve(v); };
      const yes = () => done(true), no = () => done(false);
      a.addEventListener("canplay", yes);
      a.addEventListener("error", no);
      a.src = src;
      a.load();
    });
  }

  async playTrack(i) {
    if (await this.load(i)) this.start();
  }

  start() {
    if (this.index < 0) return false;
    this.ctx && this.ctx.resume();
    if (this.usingSynth) this.synth.start();
    else this.audio.play().catch(() => {});
    this.playing = true;
    this.emit();
    return true;
  }

  stop() {
    if (this.usingSynth && this.synth) this.synth.stop();
    else this.audio.pause();
    this.playing = false;
    this.emit();
  }

  next() { return this.playTrack(this.index + 1); }

  stopAll() {
    this.audio.pause();
    if (this.synth) { this.synth.dispose(); this.synth = null; }
    this.playing = false;
  }

  emit() { this.onChange && this.onChange(this); }

  /**
   * Energia di bassi / medi / acuti (0..1) e colpi ritmici, da chiamare a ogni frame.
   * I livelli sono in parte relativi alla dinamica recente del brano: così un pezzo
   * con bassi sempre pieni non resta "al massimo", ma si sentono le variazioni.
   */
  analyse() {
    const L = this.levels;
    if (!this.analyser || !this.playing) {
      L.bass *= 0.9; L.mid *= 0.9; L.high *= 0.9; L.rms *= 0.9; L.onset = false;
      return L;
    }
    const f = this.freq;
    if (!this.prevFreq) this.prevFreq = new Uint8Array(f.length);
    this.prevFreq.set(f);
    this.analyser.getByteFrequencyData(f);
    const hz = this.ctx.sampleRate / 2 / f.length;
    const idx = (v) => Math.max(1, Math.floor(v / hz));
    const band = (a, b) => {
      const i0 = idx(a), i1 = Math.max(i0 + 1, idx(b));
      let sum = 0;
      for (let i = i0; i < i1; i++) sum += f[i];
      return sum / (i1 - i0) / 255;
    };
    const raw = { bass: band(30, 160), mid: band(300, 2000), high: band(4000, 12000) };

    // inviluppo lento min/max per banda → livello relativo
    this.env ||= { bass: [1, 0], mid: [1, 0], high: [1, 0] };
    const ABS = { bass: [0.3, 0.55], mid: [0.15, 0.5], high: [0.02, 0.35] }; // [soglia, ampiezza]
    for (const k of ["bass", "mid", "high"]) {
      const x = raw[k], e = this.env[k];
      e[0] = Math.min(x, e[0] + (x - e[0]) * 0.003);
      e[1] = Math.max(x, e[1] + (x - e[1]) * 0.003);
      const rel = (x - e[0]) / (e[1] - e[0] + 0.06);
      const abs = Math.min(1, Math.max(0, (x - ABS[k][0]) / ABS[k][1]));
      const v = Math.min(1, Math.max(0, 0.65 * rel + 0.35 * abs));
      L[k] = L[k] * 0.75 + v * 0.25;
    }
    L.rms = (L.bass + L.mid + L.high) / 3;

    // colpo: "flusso spettrale" (quanto cresce lo spettro da un frame all'altro)
    // confrontato con una soglia che si adatta al brano
    let flux = 0;
    const i0 = idx(30), i1 = idx(3000);
    for (let i = i0; i < i1; i++) { const d = f[i] - this.prevFreq[i]; if (d > 0) flux += d; }
    flux /= (i1 - i0) * 255;
    this.fluxMean ??= flux; this.fluxVar ??= 0;
    const dev = flux - this.fluxMean;
    const now = performance.now();
    L.onset = flux > this.fluxMean + 2.2 * Math.sqrt(this.fluxVar) && flux > 0.012 && now - this.lastOnset > 220;
    if (L.onset) this.lastOnset = now;
    this.fluxMean += dev * 0.06;
    this.fluxVar = this.fluxVar * 0.94 + dev * dev * 0.06;
    return L;
  }
}

// ── melodia segnaposto ────────────────────────────────────────────────
const SCALES = [
  [0, 3, 5, 7, 10],   // pentatonica minore
  [0, 2, 4, 7, 9],    // pentatonica maggiore
  [0, 2, 3, 7, 8],    // hirajoshi-ish
  [0, 2, 5, 7, 9],
  [0, 4, 5, 7, 11],
];
const ROOTS = [57, 55, 60, 52, 62];

class Synth {
  constructor(ctx, dest, i, bpm) {
    this.ctx = ctx;
    this.i = i;
    this.step = 60 / bpm / 2; // crome
    this.out = ctx.createGain();
    this.out.gain.value = 0.0;
    this.out.connect(dest || ctx.destination);
    this.n = 0;
    this.timer = null;
    let s = (i + 1) * 9301;
    this.rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  }
  freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  note(m, t, dur, type, vol) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = this.freq(m);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  kick(t, vol) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.4);
  }
  start() {
    if (this.timer) return;
    const ctx = this.ctx;
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.3);
    this.nextT = ctx.currentTime + 0.05;
    const scale = SCALES[this.i % SCALES.length], root = ROOTS[this.i % ROOTS.length];
    this.timer = setInterval(() => {
      while (this.nextT < ctx.currentTime + 0.2) {
        const n = this.n++;
        const bar = Math.floor(n / 8) % 4;
        const chord = [0, 3, 4, 2][bar];
        if (n % 2 === 0) this.kick(this.nextT, n % 8 === 0 ? 0.9 : 0.55);
        if (n % 8 === 0) this.note(root - 12 + scale[chord % 5], this.nextT, this.step * 8, "triangle", 0.22);
        if (this.rnd() < 0.7) {
          const deg = (chord + Math.floor(this.rnd() * 5)) % 5;
          const oct = this.rnd() < 0.3 ? 12 : 0;
          this.note(root + scale[deg] + oct, this.nextT, this.step * 1.8, "sine", 0.12);
        }
        this.nextT += this.step;
      }
    }, 50);
  }
  stop() {
    clearInterval(this.timer); this.timer = null;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + 0.15);
  }
  dispose() {
    this.stop();
    const out = this.out;
    setTimeout(() => out.disconnect(), 400);
  }
}
