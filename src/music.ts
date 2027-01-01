/** Small band that plays live in the browser: strings, flute, squeeze-box, music box and tabla, all made in code. */
import { storage } from "./portal";

const KEY = "memory-rickshaw:music";
/** Volume of the whole band. Low enough to hear the engine, the horn and the passengers over it. */
const VOLUME = 0.38;
type Tune = "today" | "diwali" | "ocean" | "toys" | "home" | "holi" | "snow" | "arcade" | "jungle" | "cinema" | "moon" | "sky";
type Voice = "pluck" | "flute" | "squeeze" | "box" | "chip" | "brass";
const _ = null;
type Line = readonly (number | null)[];

interface Score {
  /** Steps per minute (eighth notes). */
  pace: number;
  root: number;
  voice: Voice;
  /** Several phrases; they are played in turn. */
  lead: readonly Line[];
  /** Joins in when more pieces are found. */
  second: { voice: Voice; notes: Line; gain: number };
  bass: Line;
  drum: string;
  drone: boolean;
  gain: number;
  /** Makes a busy tune as loud as the others. 1 if left out. */
  level?: number;
}
const SCORES: Record<Tune, Score> = {
  today: {
    pace: 188, root: 293.66, voice: "pluck", drone: true, gain: 0.5,
    lead: [
      [0, _, 4, 7, 9, _, 7, _, 5, _, 4, 2, 4, _, _, _, 7, _, 9, 12, 9, 7, _, 4, 5, 4, 2, _, 0, _, _, _],
      [12, _, _, 9, 7, _, 9, _, 5, _, _, 4, 2, _, 4, _, 0, 2, 4, _, 7, _, 4, _, 2, _, -3, _, 0, _, _, _],
      [_, _, 7, _, 9, _, 12, _, 14, _, 12, 9, 7, _, _, _, _, _, 5, _, 4, _, 2, _, 0, _, 2, _, 0, _, _, _],
    ],
    second: { voice: "flute", gain: 0.3, notes: [7, _, _, _, _, _, _, _, 9, _, _, _, 7, _, _, _, 4, _, _, _, _, _, _, _, 5, _, _, _, 4, _, _, _] },
    bass: [0, _, _, 0, 7, _, _, _, 5, _, _, 5, 0, _, _, _], drum: "D.tkN.tkD.t.N.k.",
  },
  diwali: {
    pace: 172, root: 277.18, voice: "flute", drone: true, gain: 0.62,
    lead: [
      [7, _, 9, 12, _, _, 9, _, 7, _, 4, _, 7, _, _, _, 4, _, 7, 9, _, 7, 4, _, 2, _, 4, 2, 0, _, _, _],
      [12, _, _, 14, 16, _, 14, 12, 9, _, _, _, 12, _, _, _, 9, _, 7, _, 4, _, 7, 9, 7, 4, 2, _, 0, _, _, _],
      [4, _, _, 7, _, _, 9, _, 12, _, _, _, 14, 12, 9, _, 7, _, _, 4, _, 2, _, 4, 0, _, _, _, _, _, _, _],
    ],
    second: { voice: "pluck", gain: 0.5, notes: [0, 4, 7, 12, 7, 4, 7, 12, 9, 12, 16, 12, 9, 7, 4, 7, 0, 4, 7, 9, 12, 9, 7, 4, 2, 7, 9, 14, 12, 7, 4, 0] },
    bass: [0, _, _, _, 7, _, _, _, 9, _, _, _, 7, _, _, _], drum: "D.tkN.tkD.tkNkt.",
  },
  ocean: {
    pace: 330, root: 293.66, voice: "squeeze", drone: false, gain: 0.5,
    lead: [
      [0, _, 0, 3, _, 5, 7, _, 7, 5, _, 3, 5, _, 5, 2, _, -2, 0, _, 3, 0, _, _],
      [7, _, 7, 10, _, 12, 10, _, 7, 5, _, 7, 3, _, 5, 7, _, 5, 3, _, 2, 0, _, _],
      [12, _, 10, 12, _, 10, 7, _, 5, 3, _, _, 5, _, 7, 5, _, 3, 2, _, -2, 0, _, _],
    ],
    second: { voice: "pluck", gain: 0.45, notes: [_, 7, 12, _, 7, 12, _, 7, 15, _, 7, 15, _, 5, 10, _, 5, 10, _, 3, 7, _, 3, 7] },
    bass: [0, _, _, 7, _, _, 3, _, _, 7, _, _, -2, _, _, 5, _, _, 0, _, _, 7, _, _], drum: "D..k..N..k.k",
  },
  toys: {
    level: 0.8, pace: 300, root: 523.25, voice: "box", drone: false, gain: 0.55,
    lead: [
      [0, _, 4, _, 7, _, 4, _, 12, _, 11, 9, 7, _, _, _, 5, _, 9, _, 12, _, 9, _, 7, 9, 7, 5, 4, _, _, _],
      [7, 7, 9, _, 7, _, 4, _, 5, 5, 7, _, 5, _, 2, _, 4, 4, 5, _, 4, _, 0, _, 2, 4, 5, 7, 0, _, _, _],
      [12, _, 7, _, 9, 7, 5, 4, 5, _, 2, _, 7, _, _, _, 12, 11, 12, _, 14, _, 11, _, 12, _, 7, _, 0, _, _, _],
    ],
    second: { voice: "pluck", gain: 0.4, notes: [-12, _, -5, _, -8, _, -5, _, -7, _, 0, _, -3, _, 0, _, -10, _, -7, _, -3, _, -7, _, -5, _, -1, _, -8, _, -5, _] },
    bass: [0, _, 7, _, 0, _, 7, _, 5, _, 0, _, 7, _, 2, _], drum: "D.k.N.k.D.k.NkNk",
  },
  home: {
    pace: 148, root: 261.63, voice: "flute", drone: true, gain: 0.64,
    lead: [
      [4, _, _, 2, 0, _, _, _, -3, _, 0, _, 2, _, _, _, 4, _, _, 7, 9, _, _, _, 7, _, 4, _, 2, _, _, _],
      [12, _, _, 11, 9, _, 7, _, 9, _, _, 7, 4, _, _, _, 5, _, _, 4, 2, _, 4, _, 0, _, _, _, _, _, _, _],
    ],
    second: { voice: "box", gain: 0.24, notes: [0, _, 4, _, 7, _, 4, _, -3, _, 0, _, 4, _, 0, _, -7, _, -3, _, 0, _, 5, _, -5, _, -1, _, 2, _, 7, _] },
    bass: [0, _, _, _, _, _, _, _, -3, _, _, _, _, _, _, _, -7, _, _, _, _, _, _, _, -5, _, _, _, _, _, _, _], drum: "D...k...N...k.k.",
  },
  // Fast folk dance for Holi.
  holi: {
    level: 0.76, pace: 372, root: 293.66, voice: "squeeze", drone: true, gain: 0.55,
    lead: [
      [0, _, 4, 5, _, 7, 9, _, 7, 5, _, 4, 5, _, 4, 2, _, 0, 2, _, 4, 0, _, _],
      [7, _, 7, 9, _, 10, 9, _, 7, 12, _, _, 10, _, 9, 7, _, 5, 7, _, 5, 4, _, _],
      [12, _, 12, 10, _, 9, 10, _, 9, 7, _, 5, 9, _, 7, 5, _, 4, 5, _, 2, 0, _, _],
    ],
    second: { voice: "flute", gain: 0.34, notes: [12, _, _, 16, _, _, 14, _, _, 12, _, _, 10, _, _, 14, _, _, 12, _, _, 7, _, _] },
    bass: [0, _, _, 0, _, 7, 0, _, _, 0, _, 5, -2, _, _, -2, _, 5, 0, _, _, 0, _, 7], drum: "D.tN.tD.kNtk",
  },
  // Slow and wide, five notes only.
  snow: {
    pace: 156, root: 261.63, voice: "flute", drone: true, gain: 0.62,
    lead: [
      [0, _, _, 2, 4, _, 7, _, 9, _, _, _, 7, _, 4, _, 2, _, _, 4, 2, _, 0, _, -3, _, _, _, 0, _, _, _],
      [12, _, _, _, 9, _, 7, _, 9, _, 12, _, 14, _, _, _, 12, _, 9, _, 7, _, 4, _, 7, _, _, _, _, _, _, _],
    ],
    second: { voice: "box", gain: 0.3, notes: [12, _, 16, _, 19, _, 16, _, 21, _, 19, _, 16, _, 14, _] },
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _, 9, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _], drum: "D.....k.N.....k.",
  },
  arcade: {
    level: 0.8, pace: 336, root: 440, voice: "chip", drone: false, gain: 0.5,
    lead: [
      [0, _, 3, _, 7, _, 10, 12, _, 10, 7, _, 3, _, 5, _, -2, _, 2, _, 5, _, 8, 10, _, 8, 5, _, 7, _, _, _],
      [12, 12, _, 10, 12, _, 15, _, 14, 12, _, 10, 7, _, _, _, 8, 8, _, 7, 8, _, 12, _, 10, 8, _, 7, 5, _, 7, _],
      [0, 7, 12, 7, 3, 7, 15, 7, 0, 7, 12, 7, 3, 7, 15, 7, -4, 3, 8, 3, 0, 3, 12, 3, -2, 5, 10, 5, 2, 5, 14, 5],
    ],
    second: { voice: "chip", gain: 0.3, notes: [12, 15, 19, 24, 19, 15, 12, 15, 10, 14, 17, 22, 17, 14, 10, 14] },
    bass: [0, 0, _, 0, 0, _, 0, _, -4, -4, _, -4, -2, _, -2, _], drum: "D.tkN.tkD.DkN.tk",
  },
  jungle: {
    level: 0.74, pace: 232, root: 246.94, voice: "flute", drone: true, gain: 0.58,
    lead: [
      [0, _, _, 3, _, _, 5, _, 7, _, _, 5, 3, _, 5, _, 7, _, _, 10, _, _, 7, _, 5, 3, _, 0, _, _, _, _],
      [12, _, 10, _, 7, _, _, _, 10, _, 7, _, 5, _, _, _, 3, _, 5, 7, _, 5, 3, _, 0, _, _, _, _, _, _, _],
    ],
    second: { voice: "pluck", gain: 0.46, notes: [0, _, 7, _, 12, 7, _, 3, _, 10, _, 7, 5, _, 7, _] },
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 0, _, 5, _, _], drum: "D.kDt.N.D.kDtkN.",
  },
  // A big-band chase.
  cinema: {
    level: 0.82, pace: 348, root: 261.63, voice: "brass", drone: false, gain: 0.5,
    lead: [
      [7, _, _, 7, 9, _, 10, _, 9, _, 7, _, 4, _, _, _, 0, _, 4, _, 7, _, 10, _, 9, _, _, _, _, _, _, _],
      [12, _, 12, _, _, 10, _, 9, _, 7, _, _, 5, _, _, _, 4, 5, 6, 7, _, _, 10, _, 9, 7, 5, 4, 0, _, _, _],
      [0, _, 3, 4, _, 7, _, _, 0, _, 3, 4, _, 9, _, _, 10, _, 9, _, 7, _, 4, _, 5, _, 3, _, 0, _, _, _],
    ],
    second: { voice: "pluck", gain: 0.42, notes: [_, _, 4, 7, _, _, 4, 7, _, _, 5, 9, _, _, 5, 9] },
    bass: [0, _, 4, _, 7, _, 9, _, 10, _, 9, _, 7, _, 4, _], drum: "D.kkN.kkD.kkN.kt",
  },
  // High over the city: wide steps and a fast beat.
  sky: {
    level: 0.78, pace: 320, root: 293.66, voice: "brass", drone: false, gain: 0.46,
    lead: [
      [0, _, _, 7, _, _, 12, _, 11, _, 7, _, 9, _, _, _, 5, _, _, 9, _, _, 14, _, 12, _, 9, _, 7, _, _, _],
      [12, _, 12, _, 14, _, 16, _, 14, _, 12, _, 9, _, 7, _, 5, _, 7, _, 9, _, 12, _, 7, _, _, _, _, _, _, _],
      [0, _, 4, _, 7, _, _, 4, 9, _, 7, _, 4, _, _, _, 2, _, 5, _, 9, _, _, 5, 11, _, 9, _, 7, _, _, _],
    ],
    second: { voice: "chip", gain: 0.24, notes: [12, 7, 16, 7, 12, 7, 19, 7, 9, 5, 12, 5, 14, 7, 11, 7] },
    bass: [0, _, 0, _, _, 0, _, 7, 5, _, 5, _, _, 7, _, 7], drum: "D.tkN.kDD.tkN.tk",
  },
  // Weightless.
  moon: {
    pace: 176, root: 329.63, voice: "box", drone: false, gain: 0.55,
    lead: [
      [0, _, 7, _, 11, _, 14, _, 12, _, _, _, 7, _, _, _, -3, _, 4, _, 9, _, 12, _, 11, _, _, _, 7, _, _, _],
      [16, _, _, 14, _, _, 12, _, 11, _, _, _, 7, _, _, _, 9, _, _, 11, _, _, 7, _, 4, _, _, _, _, _, _, _],
    ],
    second: { voice: "flute", gain: 0.24, notes: [7, _, _, _, _, _, _, _, 11, _, _, _, _, _, _, _, 4, _, _, _, _, _, _, _, 9, _, _, _, 7, _, _, _] },
    bass: [0, _, _, _, _, _, 7, _, -3, _, _, _, _, _, 4, _, -7, _, _, _, _, _, 0, _, -5, _, _, _, _, _, 2, _], drum: "D.......k...t...",
  },
};

export class Music {
  on = storage.get(KEY) !== "0";
  /** 0 to 1: how many instruments play. */
  energy = 0.3;
  hold = false;
  /** From the settings, 0 to 1. */
  private size = 1;
  set volume(v: number) {
    this.size = v;
    if (this.ctx) this.bus.gain.setTargetAtTime(this.on ? VOLUME * v : 0, this.ctx.currentTime, 0.1);
  }
  private ctx: AudioContext | null = null;
  private bus!: GainNode;
  private echo!: GainNode;
  private tune: Tune = "today";
  private step = 0;
  private next = 0;
  private string!: AudioBuffer;
  private hiss!: AudioBuffer;

  attach(c: AudioContext, out: AudioNode) {
    this.ctx = c;
    this.bus = c.createGain();
    this.bus.gain.value = this.on ? VOLUME * this.size : 0;
    this.bus.connect(out);
    // A little room around the band.
    this.echo = c.createGain();
    this.echo.gain.value = 0.32;
    const d = c.createDelay(1), f = c.createBiquadFilter(), back = c.createGain();
    d.delayTime.value = 0.29;
    f.type = "lowpass";
    f.frequency.value = 2200;
    back.gain.value = 0.34;
    this.echo.connect(d).connect(f).connect(back).connect(d);
    f.connect(this.bus);
    this.string = string(c);
    this.hiss = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
    const h = this.hiss.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.4;
    setInterval(() => this.plan(), 70);
  }

  play(t: Tune) {
    if (t === this.tune) return;
    this.tune = t;
    this.step = 0;
    if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime + 0.5);
  }
  toggle(): boolean {
    this.on = !this.on;
    storage.set(KEY, this.on ? "1" : "0");
    if (this.ctx) this.bus.gain.setTargetAtTime(this.on ? VOLUME * this.size : 0, this.ctx.currentTime, 0.2);
    return this.on;
  }

  private plan() {
    const c = this.ctx;
    if (!c || this.hold || c.state !== "running") return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.1;
    while (this.next < c.currentTime + 0.24) {
      if (this.on) this.beat(this.next);
      this.step++;
      this.next += 60 / SCORES[this.tune].pace;
    }
  }

  private beat(at: number) {
    const s = SCORES[this.tune], n = this.step, len = 60 / s.pace;
    const hz = (k: number) => s.root * 2 ** (k / 12);
    const size = s.lead[0]!.length;
    const bar = Math.floor(n / size);
    // Every fourth phrase the tune rests, so it never becomes tiring.
    const rest = this.tune === "today" && bar % 4 === 3;
    const line = s.lead[bar % s.lead.length]!;
    const note = line[n % size];
    if (note != null && !rest) {
      let hold = 1;
      while (hold < 6 && line[(n % size) + hold] === null) hold++;
      this.sound(s.voice, hz(note), at, len * hold, 0.2 * s.gain);
    }
    if (this.energy > 0.35) {
      const k = s.second.notes[n % s.second.notes.length];
      if (k != null) this.sound(s.second.voice, hz(k), at, len * 2.4, 0.2 * s.second.gain * Math.min(1, this.energy));
    }
    const b = s.bass[n % s.bass.length];
    if (b != null) this.sound("pluck", hz(b) / (this.tune === "toys" ? 4 : 2), at, len * 3, 0.22);
    if (s.drone && n % 4 === 0) this.sound("pluck", s.root / 2 * [1.5, 1, 1, 0.5][(n / 4) % 4]!, at + 0.02, 2.4, 0.075);
    const d = s.drum[n % s.drum.length]!;
    if (d !== "." && this.energy > 0.15) this.drum(d, at, 0.55 + this.energy * 0.45);
  }

  private sound(v: Voice, f: number, at: number, len: number, vol: number) {
    const c = this.ctx!;
    vol *= SCORES[this.tune].level ?? 1;
    const g = c.createGain();
    g.connect(this.bus);
    g.connect(this.echo);
    if (v === "pluck") {
      const s = c.createBufferSource();
      s.buffer = this.string;
      s.playbackRate.value = f / 220;
      g.gain.setValueAtTime(vol * 1.5, at);
      g.gain.setTargetAtTime(0, at + len * 0.8, 0.12);
      s.connect(g);
      s.start(at);
      s.stop(at + Math.min(3, len + 0.8));
      return;
    }
    const o = c.createOscillator(), f1 = c.createBiquadFilter();
    f1.type = "lowpass";
    o.frequency.value = f;
    if (v === "box") {
      o.type = "sine";
      f1.frequency.value = 9000;
      const p = c.createOscillator(), pg = c.createGain();
      p.frequency.value = f * 4.02;
      pg.gain.value = 0.16;
      p.connect(pg).connect(g);
      p.start(at);
      p.stop(at + 0.35);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0006, at + 1.1);
      len = 1.1;
    } else {
      const flute = v === "flute";
      o.type = flute ? "triangle" : v === "chip" ? "square" : "sawtooth";
      f1.frequency.value = flute ? 2200 : v === "chip" ? 5200 : 1500;
      // Brass opens like a mouth at the start of every note.
      if (v === "brass") {
        f1.Q.value = 2;
        f1.frequency.setValueAtTime(500, at);
        f1.frequency.linearRampToValueAtTime(2400, at + 0.07);
        f1.frequency.linearRampToValueAtTime(1300, at + len);
      }
      const vib = c.createOscillator(), depth = c.createGain();
      vib.frequency.value = flute ? 5.1 : 6;
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(f * (flute ? 0.009 : 0.004), at + Math.min(0.35, len));
      vib.connect(depth).connect(o.frequency);
      vib.start(at);
      vib.stop(at + len + 0.2);
      if (flute) {
        const h = c.createBufferSource(), hf = c.createBiquadFilter(), hg = c.createGain();
        h.buffer = this.hiss;
        h.loop = true;
        hf.type = "bandpass";
        hf.frequency.value = f * 2;
        hf.Q.value = 3;
        hg.gain.setValueAtTime(vol * 0.5, at);
        hg.gain.exponentialRampToValueAtTime(vol * 0.06, at + 0.14);
        hg.gain.linearRampToValueAtTime(0, at + len);
        h.connect(hf).connect(hg).connect(g);
        h.start(at);
        h.stop(at + len);
      } else if (v === "chip") vol *= 0.34;
      else {
        const o2 = c.createOscillator();
        o2.type = "sawtooth";
        o2.frequency.value = f * 1.006;
        o2.connect(f1);
        o2.start(at);
        o2.stop(at + len + 0.1);
        vol *= 0.4;
      }
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + (flute ? 0.05 : 0.03));
      g.gain.setValueAtTime(vol * 0.85, at + len * 0.75);
      g.gain.linearRampToValueAtTime(0, at + len);
    }
    o.connect(f1).connect(g);
    o.start(at);
    o.stop(at + len + 0.05);
  }

  /** D: deep left drum. N: ringing right drum. t, k: light taps. */
  private drum(d: string, at: number, k: number) {
    const c = this.ctx!;
    k *= SCORES[this.tune].level ?? 1;
    const hit = (f0: number, f1: number, len: number, vol: number) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + len * 0.6);
      g.gain.setValueAtTime(vol * k, at);
      g.gain.exponentialRampToValueAtTime(0.0008, at + len);
      o.connect(g).connect(this.bus);
      o.start(at);
      o.stop(at + len);
    };
    const tap = (freq: number, vol: number, len: number) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.hiss;
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = 2;
      g.gain.setValueAtTime(vol * k, at);
      g.gain.exponentialRampToValueAtTime(0.0008, at + len);
      s.connect(f).connect(g).connect(this.bus);
      s.start(at);
      s.stop(at + len);
    };
    if (d === "D") {
      hit(78, 112, 0.42, 0.34);
      tap(900, 0.12, 0.04);
    } else if (d === "N") {
      hit(420, 408, 0.34, 0.12);
      hit(845, 835, 0.2, 0.05);
      tap(2600, 0.09, 0.03);
    } else tap(d === "t" ? 1900 : 1150, 0.13, 0.045);
  }
}

/** One plucked string at 220 Hz (the Karplus-Strong trick: noise that rings itself smooth). */
function string(c: AudioContext): AudioBuffer {
  const rate = c.sampleRate, n = Math.floor(rate * 3);
  const b = c.createBuffer(1, n, rate), d = b.getChannelData(0);
  const p = Math.round(rate / 220);
  for (let i = 0; i < p; i++) d[i] = Math.random() * 2 - 1;
  for (let k = 0; k < 2; k++) for (let i = 1; i < p; i++) d[i] = (d[i]! + d[i - 1]!) / 2;
  for (let i = p; i < n; i++) d[i] = (d[i - p]! * 0.5 + d[i - p + 1]! * 0.5) * 0.9965;
  // The noise is different at every start, so set the loudness (not the highest peak): the music must always be equally loud.
  let sum = 0;
  for (let i = 0; i < rate; i++) sum += d[i]! ** 2;
  const k = 0.13 / Math.sqrt(sum / rate);
  for (let i = 0; i < n; i++) d[i]! *= k;
  return b;
}
