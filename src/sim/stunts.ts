/** Points for stunts, in the sky and in the city. Tricks wait in a combo; a clean finish banks them, a crash loses them. */
import type { Landing } from "./sky/rig";

export type TrickKind = "air" | "flip" | "roll" | "spin" | "perfect" | "drift" | "near";
export interface Trick { kind: TrickKind; text: string; points: number }
export type StuntEvent =
  | { type: "trick"; trick: Trick; mult: number; pending: number }
  | { type: "bank"; points: number; mult: number; tricks: number }
  | { type: "lost"; points: number };

/** Seconds to add another trick before the combo is counted. */
export const COMBO_TIME = 4;
const MAX_MULT = 10;
const TURN = Math.PI * 2;
/** How many whole turns. Past half way the rickshaw finishes a flip by itself (see rig.ts), so the last third is given for free. */
export const turns = (angle: number) => Math.floor(Math.abs(angle) / TURN + 0.34);
const COUNT = ["", "", "Double ", "Triple ", "Quadruple "];
const many = (n: number) => COUNT[n] ?? `${n}× `;

export class StuntBook {
  /** Banked points. */
  score = 0;
  pending = 0;
  mult = 1;
  tricks = 0;
  /** Seconds left to keep the combo alive. */
  left = 0;
  best = { combo: 0, air: 0, jump: 0, flips: 0 };
  events: StuntEvent[] = [];
  private drift = 0;
  private close = new Map<unknown, number>();
  private clock = 0;

  add(kind: TrickKind, text: string, points: number) {
    points = Math.round(points / 5) * 5;
    // A small hop keeps the combo alive, but only real tricks raise it.
    if (this.tricks > 0 && points >= 100) this.mult = Math.min(MAX_MULT, this.mult + 1);
    this.tricks++;
    this.pending += points;
    this.left = COMBO_TIME;
    this.events.push({ type: "trick", trick: { kind, text, points }, mult: this.mult, pending: this.pending });
  }

  /** A jump that ended on its wheels. Returns the whole turns, for achievements and daily tasks. */
  land(l: Landing, perfect: boolean): { flips: number; rolls: number } {
    const flips = turns(l.flip), rolls = turns(l.roll), spins = turns(l.spin);
    if (l.air < 0.5) return { flips: 0, rolls: 0 };
    this.best.air = Math.max(this.best.air, l.air);
    this.best.jump = Math.max(this.best.jump, l.distance);
    this.best.flips += flips + rolls;
    if (flips) this.add("flip", `${many(flips)}${l.flip > 0 ? "front flip" : "back flip"}`, 500 * flips * (1 + (flips - 1) * 0.4));
    if (rolls) this.add("roll", `${many(rolls)}barrel roll`, 400 * rolls * (1 + (rolls - 1) * 0.4));
    if (spins) this.add("spin", `${many(spins)}spin`, 350 * spins);
    this.add("air", l.distance >= 90 ? `Mega jump ${Math.round(l.distance)} m` : `Air ${l.air.toFixed(1)} s · ${Math.round(l.distance)} m`, l.air * 60 + l.distance * 1.5);
    if (perfect && l.air > 0.7) this.add("perfect", "Perfect landing", 150);
    return { flips, rolls };
  }
  crash() {
    if (this.pending) this.events.push({ type: "lost", points: this.pending * this.mult });
    this.drift = 0;
    this.reset();
  }
  /** Metres slid sideways; counted when the drift ends. Returns the length of a finished drift. */
  slide(on: boolean, metres: number): number {
    if (on) {
      this.drift += metres;
      if (this.tricks) this.left = Math.max(this.left, 1.2);
      return 0;
    }
    const d = this.drift;
    this.drift = 0;
    if (d < 12) return 0;
    this.add("drift", `Drift ${Math.round(d)} m`, d * 5);
    return d;
  }
  /** Something solid went past very closely. Each thing counts once in a few seconds. */
  near(what: unknown): boolean {
    if ((this.close.get(what) ?? -9) > this.clock - 4) return false;
    this.close.set(what, this.clock);
    this.add("near", "Close call", 120);
    return true;
  }
  /** That was not close, it was a hit: no points for it. */
  touched(what: unknown) {
    this.close.set(what, this.clock);
  }

  /** `hold`: in the air or sliding, the clock of the combo stands still. */
  step(dt: number, hold: boolean) {
    this.clock += dt;
    if (!this.tricks || hold) return;
    this.left -= dt;
    if (this.left <= 0) this.bank();
  }
  bank() {
    if (!this.tricks) return;
    const points = this.pending * this.mult;
    this.score += points;
    this.best.combo = Math.max(this.best.combo, points);
    this.events.push({ type: "bank", points, mult: this.mult, tricks: this.tricks });
    this.reset();
  }
  private reset() {
    this.pending = this.tricks = this.left = 0;
    this.mult = 1;
  }
}
