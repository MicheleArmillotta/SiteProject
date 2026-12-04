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
  }

  /** Va chiamato dentro un gesto dell'utente (Safari/iOS bloccano l'audio altrimenti). */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx.resume();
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
      this.synth = new Synth(this.ctx, this.index, t.bpm || 90);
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
  constructor(ctx, i, bpm) {
    this.ctx = ctx;
    this.i = i;
    this.step = 60 / bpm / 2; // crome
    this.out = ctx.createGain();
    this.out.gain.value = 0.0;
    this.out.connect(ctx.destination);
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
