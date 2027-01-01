/** Every sound is made in code, so there is nothing to download and nobody else's music to license. */
import type { HornId } from "./save";
import type { PropKind } from "./sim/plan";
import { Music } from "./music";
import { storage } from "./portal";

const KEY = "memory-rickshaw:muted";

export class Sound {
  muted = storage.get(KEY) === "1";
  /** Silence for other reasons than the player's own button: the website asks for it, or an ad is playing. */
  private readonly hush = { site: false, ad: false };
  private ctx: AudioContext | null = null;
  /** Volume of everything except the music, 0 to 1. */
  private loud = 1;
  private out!: GainNode;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private engine!: { src: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode };
  private skid!: GainNode;
  private wind!: GainNode;
  private jet!: GainNode;
  private squeal!: GainNode;
  private shower!: GainNode;
  private siren!: GainNode;
  readonly music = new Music();
  private lastHit = 0;
  private lastFlutter = -9;

  /** Browsers only allow sound after a tap or key press, so this runs from the Drive button. */
  start() {
    if (this.ctx) return void this.ctx.resume();
    if (typeof AudioContext === "undefined") return;
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    const squeeze = c.createDynamicsCompressor();
    this.master.connect(squeeze).connect(c.destination);
    this.out = c.createGain();
    this.out.gain.value = this.loud;
    this.out.connect(this.master);

    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    const src = c.createBufferSource();
    src.buffer = putt(c);
    src.loop = true;
    const tone = c.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 900;
    const gain = c.createGain();
    gain.gain.value = 0;
    src.connect(tone).connect(gain).connect(this.out);
    src.start();
    this.engine = { src, gain, tone };
    this.music.attach(c, this.master);
    this.jet = this.loop("bandpass", 900, 0.7);
    this.squeal = this.loop("bandpass", 2600, 9);
    this.shower = this.loop("highpass", 2400, 0.3);
    this.siren = this.wail();
    this.skid = this.loop("bandpass", 1500, 1.4);
    this.wind = this.loop("lowpass", 420, 0.3);
  }

  toggle(): boolean {
    this.muted = !this.muted;
    storage.set(KEY, this.muted ? "1" : "0");
    this.level();
    return this.muted;
  }
  silence(why: "site" | "ad", on: boolean) {
    this.hush[why] = on;
    this.level();
  }
  private get volume() {
    return this.muted || this.hush.site || this.hush.ad ? 0 : 0.9;
  }
  private level() {
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
  }
  /** From the settings. */
  volumes(sounds: number, music: number) {
    this.loud = sounds;
    this.music.volume = music;
    if (this.ctx) this.out.gain.setTargetAtTime(sounds, this.ctx.currentTime, 0.03);
  }

  pause(on: boolean) {
    if (!this.ctx) return;
    this.music.hold = on;
    void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  drive(s: { speed: number; throttle: number; slide: number; grounded: boolean; boost: boolean; nitro?: boolean; braking?: boolean }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const k = Math.min(1.9, s.speed / 20);
    this.engine.src.playbackRate.setTargetAtTime(0.62 + k * 1.35 + (s.throttle > 0 ? 0.18 : 0) + (s.grounded ? 0 : 0.35), t, 0.07);
    this.engine.gain.gain.setTargetAtTime(0.2 + (s.throttle > 0 ? 0.1 : 0) + k * 0.05, t, 0.08);
    this.engine.tone.frequency.setTargetAtTime(700 + k * 1500 + (s.boost ? 1400 : 0), t, 0.1);
    this.skid.gain.setTargetAtTime(s.grounded ? Math.min(0.2, Math.max(0, s.slide - 1.6) * 0.045) : 0, t, 0.05);
    this.wind.gain.setTargetAtTime(Math.min(0.5, k * k * 0.16 + (s.grounded ? 0 : 0.05)), t, 0.2);
    this.jet.gain.setTargetAtTime(s.nitro ? 0.34 : 0, t, s.nitro ? 0.04 : 0.18);
    this.squeal.gain.setTargetAtTime(s.braking && s.grounded && s.speed > 8 ? 0.1 : 0, t, 0.06);
  }

  horn(kind: HornId) {
    if (kind === "bulb") for (const at of [0, 0.24]) this.note(at ? 250 : 330, at, 0.17, 0.3, "square", 900, at ? 215 : 290);
    else if (kind === "truck") for (const f of [185, 233, 277]) this.note(f, 0, 0.75, 0.12, "sawtooth", 1300);
    else if (kind === "tune") [0, 4, 7, 12, 7, 12].forEach((n, i) => {
      for (const o of [1, 2]) this.note(392 * 2 ** (n / 12) * o, i * 0.13, i === 5 ? 0.4 : 0.12, 0.08 / o, "sawtooth", 2400);
    });
    else for (const [at, len] of [[0, 0.13], [0.19, 0.3]] as const) for (const f of [415, 523]) this.note(f, at, len, 0.11, "sawtooth", 1700);
  }
  /** Soft babble under the speech cards: a little voice without words. */
  talk(text: string, pitch: number) {
    const n = Math.min(26, Math.floor(text.length / 2.6));
    for (let i = 0; i < n; i++) if (text[Math.floor(i * 2.6)] !== " ") this.note(pitch * (0.88 + Math.random() * 0.34), i * 0.062, 0.055, 0.075, "triangle", 1500, pitch * (0.85 + Math.random() * 0.3));
  }
  /** Something was found: the notes climb with every piece. */
  piece(count: number) {
    const up = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][count - 1] ?? 12;
    for (const [k, at] of [[0, 0], [7, 0.07], [12, 0.14]] as const) this.note(523 * 2 ** ((up + k) / 12), at, 0.45, 0.11, "triangle", 6000);
  }
  wave() {
    this.burst(2.6, 200, 3600, 0.3, "bandpass");
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.note(262 * 2 ** (n / 12), 0.15 + i * 0.13, 0.9, 0.07, "triangle", 5000));
  }
  fanfare(stars: number) {
    [0, 4, 7].forEach((n, i) => this.note(392 * 2 ** (n / 12), i * 0.12, 0.3, 0.1, "triangle", 5000));
    for (let s = 0; s < stars; s++) this.note(784 * 2 ** ([0, 4, 7][s]! / 12), 0.55 + s * 0.28, 0.5, 0.13, "triangle", 7000);
  }
  /** Rain on the roof, and the police behind you (0 to 1, by distance). */
  around(rain: number, police: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.shower.gain.setTargetAtTime(rain * 0.085, t, 0.4);
    this.siren.gain.setTargetAtTime(police * 0.055, t, 0.15);
  }
  thunder(far = 0.5) {
    if (this.ctx) setTimeout(() => {
      this.burst(2.6, 240, 50, 0.7, "lowpass");
      this.burst(0.5, 1800, 200, 0.25, "lowpass");
    }, far * 1600);
  }
  /** Two notes, up and down, as long as somebody is after you. */
  private wail(): GainNode {
    const c = this.ctx!, o = c.createOscillator(), l = c.createOscillator(), d = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.value = 760;
    l.type = "triangle";
    l.frequency.value = 0.55;
    d.gain.value = 260;
    f.type = "lowpass";
    f.frequency.value = 1900;
    g.gain.value = 0;
    l.connect(d).connect(o.frequency);
    o.connect(f).connect(g).connect(this.out);
    o.start();
    l.start();
    return g;
  }
  /** Nitro starts with a hiss and a deep push. */
  nitro() {
    this.burst(0.5, 300, 4800, 0.3, "bandpass");
    this.note(70, 0, 0.4, 0.3, "sine", 700, 180);
  }
  /** The wheels leave the road. */
  jump() {
    this.burst(0.35, 420, 1900, 0.14, "bandpass");
    this.note(220, 0, 0.22, 0.07, "triangle", 2600, 420);
  }
  gate(good = true) {
    for (const [f, at] of [[659, 0], [988, 0.09], [1319, 0.18]] as const) this.note(good ? f : f / 2, at, 0.28, 0.11, "triangle", 6000);
  }
  /** A trick: higher with every step of the combo. */
  trick(mult: number) {
    const f = 587 * 2 ** (Math.min(9, mult - 1) / 12);
    this.note(f, 0, 0.1, 0.09, "square", 3600);
    this.note(f * 1.5, 0.07, 0.24, 0.09, "triangle", 6000);
  }
  bank(big: boolean) {
    [0, 4, 7, 12, 16].slice(0, big ? 5 : 3).forEach((n, i) => this.note(523 * 2 ** (n / 12), i * 0.055, 0.25, 0.08, "triangle", 6000));
  }
  fall() {
    this.note(620, 0, 0.7, 0.1, "triangle", 2600, 130);
  }
  flower() {
    [0, 4, 7, 11, 14, 19].forEach((n, i) => this.note(659 * 2 ** (n / 12), i * 0.07, 0.5, 0.08, "triangle", 7000));
  }
  badge() {
    for (const [n, at] of [[0, 0], [7, 0.1], [12, 0.2], [16, 0.3]] as const) for (const o of [1, 2]) this.note(440 * 2 ** (n / 12) * o, at, 0.5, 0.07 / o, "triangle", 6000);
  }
  click() {
    this.note(880, 0, 0.05, 0.05, "triangle", 5000);
  }
  coin() {
    this.note(1318, 0, 0.09, 0.1, "square", 5000);
    this.note(1760, 0.08, 0.28, 0.1, "square", 5000);
  }
  bounce() {
    this.note(170, 0, 0.34, 0.32, "sine", 2500, 620);
  }
  boom(far: number) {
    this.burst(0.7, 320, 60, 0.32 / (1 + far * 0.012), "lowpass");
    this.burst(0.9, 5000, 2500, 0.05 / (1 + far * 0.012), "highpass");
  }
  boost(level: 1 | 2) {
    this.burst(0.7, 500, 3200, 0.22, "bandpass");
    [294, 370, 440, 587].slice(0, level === 2 ? 4 : 3).forEach((f, i) => this.note(f * 2, i * 0.07, 0.22, 0.1, "triangle", 5000));
  }
  charge(level: 1 | 2) {
    this.note(level === 2 ? 1175 : 880, 0, 0.12, 0.07, "triangle", 6000);
  }
  crash(force: number) {
    if (!this.ctx || this.ctx.currentTime - this.lastHit < 0.12) return;
    this.lastHit = this.ctx.currentTime;
    const v = Math.min(1, force / 14);
    this.burst(0.18, 900, 160, 0.25 + v * 0.35, "lowpass");
    this.note(95, 0, 0.16, 0.25 * v + 0.1, "sine", 800, 48);
  }
  land(force: number) {
    this.burst(0.14, 420, 120, Math.min(0.5, force * 0.05), "lowpass");
  }
  prop(kind: PropKind) {
    if (kind === "pot") {
      this.burst(0.16, 5200, 2400, 0.22, "bandpass");
      for (let i = 0; i < 4; i++) this.note(1500 + Math.random() * 2400, i * 0.025, 0.07, 0.05, "triangle", 9000);
    } else if (kind === "cone") this.note(260, 0, 0.2, 0.16, "sine", 3000, 620);
    else if (kind === "drum") this.note(150, 0, 0.35, 0.28, "triangle", 1500, 110);
    else if (kind === "crate") this.burst(0.12, 1300, 420, 0.35, "bandpass");
    else this.burst(0.14, 700, 300, 0.25, "lowpass");
  }
  flutter() {
    if (!this.ctx || this.ctx.currentTime - this.lastFlutter < 0.6) return;
    this.lastFlutter = this.ctx.currentTime;
    for (let i = 0; i < 9; i++) setTimeout(() => this.burst(0.05, 1500, 700, 0.12 * (1 - i / 11), "bandpass"), i * 48);
  }
  splash() {
    this.burst(0.9, 2600, 350, 0.5, "bandpass");
  }
  /** A clay pot full of powder bursts. */
  burstPot() {
    this.prop("pot");
    this.burst(0.7, 1800, 300, 0.4, "bandpass");
  }
  /** A bronze bell: a few tones that do not quite agree, ringing for a long time. */
  bell(count: number) {
    const f = 392 * 2 ** (([0, 2, 4, 7, 9, 12, 14, 16][count - 1] ?? 12) / 12);
    for (const [k, vol, len] of [[0.5, 0.1, 3], [1, 0.12, 2.6], [1.19, 0.06, 1.8], [2.02, 0.05, 1.3], [2.74, 0.035, 0.8]] as const) this.note(f * k, 0, len, vol, "sine", 9000);
  }
  arcade() {
    [988, 1319, 1568, 2093].forEach((f, i) => this.note(f, i * 0.055, i === 3 ? 0.26 : 0.055, 0.07, "square", 6000));
    this.burst(0.8, 400, 4200, 0.24, "bandpass");
  }
  /** An elephant. The small ones have higher voices. */
  trumpet(k: number) {
    for (const d of [1, 1.012]) {
      this.note(330 * k * d, 0, 0.16, 0.08, "sawtooth", 2200 * k, 620 * k * d);
      this.note(620 * k * d, 0.15, 0.55, 0.09, "sawtooth", 2600 * k, 470 * k * d);
    }
    this.burst(0.5, 2400, 1200, 0.07, "bandpass");
  }
  beep() {
    for (const [f, at] of [[1760, 0], [1760, 0.12], [2349, 0.24]] as const) this.note(f, at, 0.08, 0.08, "sine", 8000);
  }
  /** The clapperboard. */
  clap() {
    this.burst(0.07, 3200, 1400, 0.5, "bandpass");
    this.burst(0.05, 900, 500, 0.4, "lowpass");
  }
  /** Three, two, one… and a higher one for GO. */
  count(left: number) {
    for (const o of [1, 2]) this.note((left ? 440 : 880) * o, 0, left ? 0.18 : 0.7, 0.14 / o, "square", 3200);
  }
  lost() {
    [392, 370, 349, 294].forEach((f, i) => this.note(f, i * 0.2, i === 3 ? 0.7 : 0.2, 0.11, "triangle", 3000));
  }
  rocket() {
    for (const at of [0, 0.3, 0.6]) this.note(880, at, 0.12, 0.08, "sine", 6000);
    if (this.ctx) setTimeout(() => this.burst(4.5, 160, 900, 0.6, "lowpass"), 900);
  }
  moo() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.25;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(128, t);
    o.frequency.linearRampToValueAtTime(158, t + 0.35);
    o.frequency.linearRampToValueAtTime(104, t + 1.15);
    f.type = "bandpass";
    f.Q.value = 2.2;
    f.frequency.setValueAtTime(260, t);
    f.frequency.linearRampToValueAtTime(620, t + 0.4);
    f.frequency.linearRampToValueAtTime(330, t + 1.1);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.42, t + 0.15);
    g.gain.setValueAtTime(0.42, t + 0.8);
    g.gain.linearRampToValueAtTime(0, t + 1.2);
    o.connect(f).connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 1.25);
  }

  private loop(type: BiquadFilterType, freq: number, q: number): GainNode {
    const c = this.ctx!;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.out);
    s.start();
    return g;
  }
  private burst(len: number, from: number, to: number, vol: number, type: BiquadFilterType) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + len);
  }
  private note(freq: number, at: number, len: number, vol: number, type: OscillatorType, cut: number, to = freq) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + len);
    f.type = "lowpass";
    f.frequency.value = cut;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.setValueAtTime(vol, t + len * 0.6);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(f).connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.02);
  }
}

/** One second of "putt-putt-putt": a small two-stroke engine. */
function putt(c: AudioContext): AudioBuffer {
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  const beats = 22;
  for (let p = 0; p < beats; p++) {
    const at = Math.floor((p / beats) * d.length);
    const amp = (p % 2 ? 0.72 : 1) * (0.85 + Math.random() * 0.3);
    for (let i = 0; i < d.length / 8; i++) {
      const t = i / c.sampleRate;
      const v = Math.sin(t * 2 * Math.PI * 86) * Math.exp(-t * 48) + (Math.random() * 2 - 1) * Math.exp(-t * 260) * 0.6 + Math.sin(t * 2 * Math.PI * 212) * Math.exp(-t * 85) * 0.35;
      const k = (at + i) % d.length;
      d[k] = d[k]! + v * amp * 0.7;
    }
  }
  return b;
}

