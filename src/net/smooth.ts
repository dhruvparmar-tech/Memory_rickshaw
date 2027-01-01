/** Turns positions that arrive 15 times a second, sometimes late, into smooth movement: shown a little in the past, and guessed for a moment when none arrive. */
import { cross, unit, type V3 } from "../sim/sky/vec";
import type { Pose } from "./protocol";

/** How far in the past others are shown, and how long we guess, in ms. */
export const BEHIND = 140;
const GUESS = 280;

export interface Shown { p: V3; fwd: V3; up: V3; speed: number; steer: number; flags: number; v: V3 }

export class Smooth {
  private readonly list: { t: number; p: Pose }[] = [];
  add(t: number, p: Pose) {
    const last = this.list.at(-1);
    if (last && t <= last.t) return;
    this.list.push({ t, p });
    if (this.list.length > 24) this.list.shift();
  }
  get last() {
    return this.list.at(-1)?.t ?? 0;
  }
  clear() {
    this.list.length = 0;
  }
  at(time: number): Shown | null {
    const q = this.list, n = q.length;
    if (!n) return null;
    if (n === 1 || time <= q[0]!.t) return show(q[0]!.p, q[0]!.p, 0, [0, 0, 0]);
    let i = n - 2;
    while (i > 0 && q[i]!.t > time) i--;
    const a = q[i]!, b = q[i + 1]!, gap = (b.t - a.t) / 1000, d: V3 = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], far = Math.hypot(...d);
    // A jump back to the road is a jump, not a very fast drive.
    if (far > 12 && far / gap > 110) return show(time < b.t ? a.p : b.p, time < b.t ? a.p : b.p, 0, [0, 0, 0]);
    const v: V3 = [d[0] / gap, d[1] / gap, d[2] / gap];
    if (time <= b.t) return show(a.p, b.p, (time - a.t) / (b.t - a.t), v);
    // Nothing new: keep rolling for a moment, then stand still.
    const more = Math.min(GUESS, time - b.t) / 1000, s = show(b.p, b.p, 0, v);
    s.p = [s.p[0] + v[0] * more, s.p[1] + v[1] * more, s.p[2] + v[2] * more];
    return s;
  }
}
function show(a: Pose, b: Pose, t: number, v: V3): Shown {
  const m = (i: number) => a[i]! + (b[i]! - a[i]!) * t;
  const fwd = unit([m(3), m(4), m(5)], [b[3], b[4], b[5]]), side = unit(cross(fwd, [m(6), m(7), m(8)]), [1, 0, 0]);
  return { p: [m(0), m(1), m(2)], fwd, up: cross(side, fwd), speed: m(9), steer: m(10), flags: b[11], v };
}
