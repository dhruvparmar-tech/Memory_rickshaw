/**
 * Destruction derby: everybody against everybody, in an arena with ramps and swinging drums. Ram others from the side or
 * from behind; your own nose is strong, your doors are not. After the round every rickshaw is as good as new.
 */
import { clamp, STEP } from "../rickshaw";
import { Rng } from "../rng";
import type { SkyLevel } from "./levels";
import type { Rig, SkyInput } from "./rig";
import type { Rival } from "./run";
import { Pen, type Layout } from "./track";
import { add, dot, len, mul, sub, unit, type V3 } from "./vec";

const Y = 300;
function arena(half: number, length: number, more: (p: Pen) => void, hang: (p: Pen) => void = () => {}): Layout {
  const p = new Pen().set({ rail: "both", paint: "plaza", half }).start(0, Y, -length / 2, 0, half);
  p.straight(14).gate("start").straight(length / 2 - 14);
  hang(p);
  p.straight(length / 2).flush(false, { box: true });
  more(p);
  return p.done();
}
const ramp = (p: Pen, x: number, z: number, heading: number, up: number, half = 5, size = 22) => p.set({ rail: "none", paint: "arrows" }).start(x, Y + 0.01, z, heading, half).slope(up, size).straight(3).flush(true);

export const DERBIES: readonly SkyLevel[] = [
  {
    id: "derby-mela", name: "Mela Ground", about: "An open fairground and three hot-headed neighbours. Last one rolling wins.", hard: 2, light: "day", times: [1, 2, 3], pay: 160, xp: 160, derby: 3, limit: 90,
    draw: () => arena(42, 84, (p) => {
      ramp(p, 24, 0, 0, 16);
      ramp(p, -24, 0, 180, 16);
    }),
  },
  {
    id: "derby-scrap", name: "Scrap Yard", about: "Four rivals, steep ramps, and a turning beam in the middle.", hard: 3, light: "gold", times: [1, 2, 3], pay: 240, xp: 240, derby: 4, limit: 100,
    draw: () => arena(44, 92, (p) => {
      ramp(p, 27, 20, 180, 22, 5, 20);
      ramp(p, -27, -20, 0, 22, 5, 20);
      ramp(p, 27, -26, 270, 14);
      ramp(p, -27, 26, 90, 14);
    }, (p) => p.obstacle("spinner", 0, { reach: 10, rate: 1.2, r: 0.7 })),
  },
  {
    id: "derby-fort", name: "Fort of Thunder", about: "Night, five champions, two war drums and nowhere to hide.", hard: 4, light: "night", times: [1, 2, 3], pay: 360, xp: 360, derby: 5, limit: 110,
    draw: () => arena(46, 100, (p) => {
      for (const s of [-1, 1]) {
        ramp(p, s * 30, 0, s > 0 ? 270 : 90, 18, 6, 22);
        ramp(p, s * 14, s * 32, s > 0 ? 180 : 0, 20, 5, 20);
      }
    }, (p) => p.obstacle("hammer", -18, { rate: 1.3 }).obstacle("hammer", 18, { rate: 1.3, phase: 1.6 })),
  },
];

/** One who takes part: you, or a rival. */
export interface Fighter { name: string; rig: Rig; rival: Rival | null; health: number; out: number | null; dealt: number; wrecks: number; target: Fighter | null; think: number; back: number; stuck: number; last: Fighter | null; rest: number }
export type DerbyEvent =
  | { type: "smack"; force: number; at: V3; to: Fighter; by: Fighter; damage: number }
  | { type: "wreck"; who: Fighter; by: Fighter | null };

/** How much a hit hurts: fast is worse, and the side is softer than the nose. */
export function damage(closing: number, victim: { fwd: V3 }, from: V3): number {
  const k = dot(from, victim.fwd);
  return clamp((closing - 5) * 0.5, 0, 14) * (k > 0.55 ? 0.45 : k < -0.55 ? 1.05 : 1.3);
}

/** As much of a rickshaw as a crash needs to know. */
export interface Body { p: V3; fwd: V3; v: V3 }
/** Do these two touch? `n` points from b to a. Two balls for every body: nose and tail. */
export function touching(a: Body, b: Body): { depth: number; n: V3 } | null {
  const d = sub(a.p, b.p);
  if (len(d) > 5 || Math.abs(d[1]) > 2.2) return null;
  let depth = 0, n: V3 = [0, 0, 1];
  for (const p of [0.8, -0.8]) for (const q of [0.8, -0.8]) {
    const e = sub(add(a.p, a.fwd, p), add(b.p, b.fwd, q)), flat = Math.hypot(e[0], e[2]), t = 1.75 - flat;
    if (t > depth) [depth, n] = [t, unit([e[0], 0, e[2]], [1, 0, 0])];
  }
  return depth > 0 ? { depth, n } : null;
}
/** What a crash does: how fast they meet, how hard each is pushed along `n`, and how much it hurts. */
export function crash(a: Body, b: Body, n: V3) {
  const closing = -dot(sub(a.v, b.v), n), drivesA = Math.max(0, -dot(a.v, n)), drivesB = Math.max(0, dot(b.v, n));
  // Who was driving into whom? That one is thrown less.
  const share = (drivesB + 1) / (drivesA + drivesB + 2), push = Math.max(0, closing) * 1.55;
  return { closing, pushA: push * share, pushB: push * (1 - share), hurtA: damage(closing, a, mul(n, -1)) * (0.45 + share), hurtB: damage(closing, b, n) * (1.45 - share) };
}
/** Slowest crash that hurts. */
export const HARD = 5;

export class Derby {
  readonly all: Fighter[] = [];
  readonly events: DerbyEvent[] = [];
  private readonly rng: Rng;
  constructor(readonly me: Rig, rivals: readonly Rival[], seed = Date.now(), private readonly tough = 0) {
    this.rng = new Rng(seed);
    const make = (name: string, rig: Rig, rival: Rival | null): Fighter => ({ name, rig, rival, health: 100, out: null, dealt: 0, wrecks: 0, target: null, think: 0, back: 0, stuck: 0, last: null, rest: 0 });
    this.all.push(make("You", me, null), ...rivals.map((r) => make(r.name, r.rig, r)));
  }
  get you() {
    return this.all[0]!;
  }
  get alive() {
    return this.all.filter((f) => f.out === null);
  }
  /** Best first: who is still rolling, then who lasted longest. */
  order() {
    return [...this.all].sort((a, b) => (b.out ?? 1e9) - (a.out ?? 1e9) || b.health - a.health || b.dealt - a.dealt);
  }
  get place() {
    return this.order().indexOf(this.you) + 1;
  }
  hurt(f: Fighter, d: number, by: Fighter | null, time: number) {
    if (f.out !== null || d <= 0) return;
    if (by && by !== f) {
      by.dealt += Math.min(d, f.health);
      f.last = by;
    }
    // Strong springs take a little of it.
    f.health = Math.max(0, f.health - d * (1 - 0.25 * f.rig.tune.spring) * (f === this.you ? 1 - this.tough : 1));
    if (f.health > 0) return;
    f.out = time;
    if (f.last) f.last.wrecks++;
    this.events.push({ type: "wreck", who: f, by: f.last });
  }

  step(time: number) {
    for (const f of this.all) {
      f.rest = Math.max(0, f.rest - STEP);
      // A broken rickshaw is slower and pulls to one side, but it can always still be driven.
      const weak = clamp((45 - f.health) / 45, 0, 1);
      if (f.rig.grounded && f.out === null && weak > 0) f.rig.v = mul(f.rig.v, 1 - weak * 0.0045);
    }
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) this.meet(this.all[i]!, this.all[j]!, time);
  }
  private meet(a: Fighter, b: Fighter, time: number) {
    const t = touching(a.rig, b.rig);
    if (!t) return;
    const { depth, n } = t, { closing, pushA, pushB, hurtA: da, hurtB: db } = crash(a.rig, b.rig, n);
    a.rig.p = add(a.rig.p, n, depth / 2);
    b.rig.p = add(b.rig.p, n, -depth / 2);
    if (closing <= 0) return;
    a.rig.v = add(a.rig.v, n, pushA);
    b.rig.v = add(b.rig.v, n, -pushB);
    if (closing < HARD || a.rest > 0 || b.rest > 0) return;
    a.rest = b.rest = 0.35;
    const at = add(add(b.rig.p, n, 0.9), [0, 1, 0], 0.7);
    if (closing > 15) {
      const loser = da > db ? a : b;
      loser.rig.toss([0, clamp(closing * 0.22, 2, 7), 0], this.rng.range(-3.5, 3.5));
    }
    this.hurt(a, da, b, time);
    this.hurt(b, db, a, time);
    const [to, by, dmg] = da > db ? [a, b, da] : [b, a, db];
    this.events.push({ type: "smack", force: closing, at, to, by, damage: dmg });
  }

  /** What a rival does now: find somebody, take a run-up, and go. */
  drive(f: Fighter): SkyInput {
    const rig = f.rig, none: SkyInput = { steer: 0, throttle: 0, drift: false, nitro: false };
    if (f.out !== null) return none;
    if (!rig.grounded) return none;
    f.think -= STEP;
    const others = this.alive.filter((o) => o !== f);
    if (!others.length) return none;
    if (f.think <= 0 || !f.target || f.target.out !== null) {
      f.think = this.rng.range(2, 4.5);
      // Near, weak, or you: everybody has a reason.
      const like = (o: Fighter) => len(sub(o.rig.p, rig.p)) + o.health * 0.25 + this.rng.range(0, 24);
      f.target = others.reduce((a, b) => (like(a) < like(b) ? a : b));
    }
    const t = f.target, d = len(sub(t.rig.p, rig.p)), aim = add(t.rig.p, t.rig.v, clamp(d / 26, 0, 1)), to = sub(aim, rig.p), side = dot(to, rig.right), front = dot(to, rig.fwd), a = Math.atan2(side, front);
    f.stuck = Math.abs(rig.forward) < 1.5 ? f.stuck + STEP : Math.max(0, f.stuck - STEP * 2);
    if (f.stuck > 0.7) {
      f.stuck = 0;
      f.back = 0.9;
    }
    // Too close to turn: back off first and take a run-up.
    if (d < 7 && Math.abs(a) > 1.1 && f.back <= 0) f.back = 0.8;
    if (f.back > 0) {
      f.back -= STEP;
      return { ...none, steer: clamp(-a, -1, 1), throttle: -1 };
    }
    return { steer: clamp(a * 2.6, -1, 1), throttle: Math.abs(a) > 1.2 && rig.forward > 12 ? 0 : 1, drift: false, nitro: Math.abs(a) < 0.25 && d > 12 && d < 40 && rig.tank > 0.35 };
  }
}
