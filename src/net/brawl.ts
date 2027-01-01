/** Crashes in an online derby, on the player's side: push at once what you see, and tell the server about it. */
import { crash, HARD, touching } from "../sim/sky/derby";
import type { Rig } from "../sim/sky/rig";
import { add, type V3 } from "../sim/sky/vec";
import type { Shown } from "./smooth";

export interface Ram { id: number; n: [x: number, z: number]; force: number; at: V3 }
export class Brawl {
  /** When I last felt a crash with somebody. */
  private readonly felt = new Map<number, number>();

  /** Call in every step. `now` in ms. Returns what the server should hear about. */
  touch(rig: Rig, others: readonly { id: number; at: Shown | null }[], now: number): Ram[] {
    const out: Ram[] = [];
    for (const { id, at } of others) {
      if (!at) continue;
      const t = touching(rig, at);
      if (!t) continue;
      const c = crash(rig, { p: at.p, fwd: at.fwd, v: at.v }, t.n);
      // They cannot be moved from here, so I make all of the room.
      rig.p = add(rig.p, t.n, t.depth);
      if (c.closing <= 0) continue;
      rig.v = add(rig.v, t.n, c.pushA);
      if (c.closing < HARD || now - (this.felt.get(id) ?? -1e9) < 450) continue;
      this.felt.set(id, now);
      if (c.closing > 15 && c.hurtA > c.hurtB) rig.toss([0, Math.min(7, c.closing * 0.22), 0], (Math.random() - 0.5) * 7);
      out.push({ id, n: [t.n[0], t.n[2]], force: c.closing, at: add(add(at.p, t.n, 0.9), [0, 1, 0], 0.7) });
    }
    return out;
  }
  /** The server says somebody drove into me. If I did not feel it myself, I do now. */
  struck(rig: Rig, by: number, n: readonly [number, number], push: number, force: number, worse: boolean, now: number): boolean {
    if (now - (this.felt.get(by) ?? -1e9) < 900) return false;
    this.felt.set(by, now);
    rig.v = add(rig.v, [n[0], 0, n[1]], -push);
    if (force > 15 && worse) rig.toss([0, Math.min(7, force * 0.22), 0], (Math.random() - 0.5) * 7);
    return true;
  }
}
