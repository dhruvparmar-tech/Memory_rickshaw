/** One visit to the sky: the rickshaw, gates, coins, turbo arrows, moving obstacles, the clock and the stunt points. */
import { clamp, STEP } from "../rickshaw";
import { StuntBook } from "../stunts";
import { Rig, type SkyEvent, type SkyInput, type SkyTune } from "./rig";
import { frameAt, SkyWorld, type Frame, type Gate, type Layout, type Moving } from "./track";
import { add, dot, len, mul, sub, unit, type V3 } from "./vec";

export const COUNTDOWN = 3.4;

export type RunEvent =
  | SkyEvent
  | { type: "count"; left: number }
  | { type: "go" }
  | { type: "gate"; index: number; total: number; time: number }
  | { type: "missed" }
  | { type: "coin"; index: number; kind: "coin" | "marigold" }
  | { type: "fall" }
  | { type: "back" }
  | { type: "knock"; force: number; at: V3 }
  | { type: "finish"; time: number };

/** Middle of a moving obstacle, its speed, and for the turning bar both ends. */
export interface MovingNow { a: V3; b: V3; v: V3 }
export function movingAt(m: Moving, time: number): MovingNow {
  const f = m.at, w = time * m.rate + m.phase;
  if (m.kind === "slider") {
    const p = add(add(f.p, f.r, Math.sin(w) * m.reach), f.n, m.r);
    return { a: p, b: p, v: mul(f.r, Math.cos(w) * m.reach * m.rate) };
  }
  if (m.kind === "hammer") {
    // Hangs from a beam nine metres up.
    const a = Math.sin(w) * 0.85, l = 8, p = add(add(f.p, f.r, Math.sin(a) * l), f.n, 9.5 - Math.cos(a) * l);
    return { a: p, b: p, v: mul(f.r, Math.cos(w) * 0.85 * m.rate * l * Math.cos(a)) };
  }
  const d = add(mul(f.t, Math.cos(w)), f.r, Math.sin(w)), c = add(f.p, f.n, 0.75);
  return { a: add(c, d, -m.reach), b: add(c, d, m.reach), v: [0, 0, 0] };
}

export class SkyRun {
  readonly world: SkyWorld;
  readonly rig: Rig;
  readonly book = new StuntBook();
  readonly events: RunEvent[] = [];
  /** Below zero before the start. */
  clock = -COUNTDOWN;
  /** Time for the obstacles: they move before the start too. */
  time = 0;
  /** Gates passed. Level gates must be passed in order. */
  passed = 0;
  readonly gates: readonly Gate[];
  readonly checks: number;
  finished: number | null = null;
  falls = 0;
  coins = 0;
  readonly got: boolean[];
  /** Seconds until a fallen rickshaw is put back. */
  lost = 0;
  back: { f: Frame; speed: number };
  /** Longest drift, jumps and so on, for tasks and achievements. */
  readonly tally = { jumps: 0, flips: 0, rolls: 0, drift: 0, perfect: 0, near: 0, top: 0 };
  private was: V3;
  private sleep = 0;
  private strip = new Map<number, number>();

  /** `free`: no clock, no order of gates; the last light you touched is where you come back. */
  constructor(readonly layout: Layout, tune: SkyTune, readonly free = false) {
    this.world = new SkyWorld(layout);
    this.rig = new Rig(this.world);
    this.rig.tune = tune;
    const start = layout.gates.find((g) => g.kind === "start")!;
    this.gates = free ? layout.gates.filter((g) => g.kind === "check") : layout.gates.filter((g) => g.kind !== "start");
    this.checks = this.gates.length;
    this.got = layout.coins.map(() => false);
    const grid = this.world.at(start.ribbon, Math.max(4, start.s - 7));
    this.back = { f: grid, speed: 0 };
    this.rig.place(grid);
    this.was = this.rig.p;
    if (free) this.clock = 0;
  }
  get running() {
    return this.clock >= 0 && this.finished === null;
  }
  get next(): Gate | null {
    return this.free ? null : (this.gates[this.passed] ?? null);
  }

  /** Back to the last gate, already rolling, so the next ramp is never out of reach. */
  respawn() {
    this.rig.place(this.back.f, this.back.speed);
    this.was = this.rig.p;
    this.lost = this.sleep = 0;
    this.rig.tank = Math.max(this.rig.tank, 0.4);
    this.events.push({ type: "back" });
  }

  step(input: SkyInput) {
    const rig = this.rig, before = Math.ceil(-this.clock);
    this.time += STEP;
    if (this.finished === null) this.clock += STEP;
    if (this.clock < 0) {
      const left = Math.ceil(-this.clock);
      if (left !== before && left > 0 && left <= 3) this.events.push({ type: "count", left });
      return;
    }
    if (before === 1 && this.clock < STEP * 1.5 && !this.free) this.events.push({ type: "go" });
    if (this.lost > 0) {
      this.lost -= STEP;
      if (this.lost <= 0) return this.respawn();
    }
    this.was = rig.p;
    const over = this.finished !== null;
    rig.step(over ? { steer: 0, throttle: rig.speed > 6 ? -0.7 : 0, drift: false, nitro: false } : input);
    for (const e of rig.events.splice(0)) this.react(e);
    this.tally.top = Math.max(this.tally.top, rig.speed);

    const sliding = rig.drifting && rig.grounded;
    this.tally.drift += this.book.slide(sliding, sliding ? rig.speed * STEP : 0);
    if (!over) {
      this.arrows();
      this.collect();
      this.obstacles();
      this.passGates();
      this.falling();
    }
    this.book.step(STEP, (!rig.grounded && this.lost <= 0) || sliding);
  }

  private react(e: SkyEvent) {
    this.events.push(e);
    if (e.type === "land") {
      const t = this.book.land(e.landing, e.perfect);
      if (e.landing.air > 0.6) this.tally.jumps++;
      this.tally.flips += t.flips;
      this.tally.rolls += t.rolls;
      if (e.perfect && e.landing.air > 0.7) this.tally.perfect++;
      this.rig.refuel((t.flips + t.rolls) * 0.3 + (e.perfect ? 0.15 : 0) + Math.min(0.25, e.landing.air * 0.06));
    } else if (e.type === "crash") this.book.crash();
    else if (e.type === "hit" && e.force > 13) this.book.crash();
  }

  private arrows() {
    const rig = this.rig;
    if (!rig.road) return;
    this.layout.pads.forEach((q, i) => {
      if (q.ribbon !== rig.road!.ribbon || Math.abs(rig.road!.s - q.s) > 2.2 || Math.abs(rig.road!.u - q.u) > 5.5 || rig.forward < 1) return;
      if (this.time - (this.strip.get(i) ?? -9) < 1) return;
      this.strip.set(i, this.time);
      rig.arrows(q.speed, q.hold);
    });
  }
  private collect() {
    const c = this.rig.middle;
    this.layout.coins.forEach((q, i) => {
      if (this.got[i] || Math.abs(q.p[0] - c[0]) > 3.4 || Math.abs(q.p[1] - c[1]) > 3.4 || Math.abs(q.p[2] - c[2]) > 3.4) return;
      if (len(sub(q.p, c)) > (q.kind === "coin" ? 2.9 : 2.5)) return;
      this.got[i] = true;
      if (q.kind === "coin") this.coins++;
      this.events.push({ type: "coin", index: i, kind: q.kind });
    });
  }
  private obstacles() {
    const rig = this.rig, c = rig.middle;
    for (const m of this.layout.moving) {
      if (Math.abs(m.at.p[0] - c[0]) > 18 || Math.abs(m.at.p[2] - c[2]) > 18 || Math.abs(m.at.p[1] - c[1]) > 14) continue;
      const q = movingAt(m, this.time), ab = sub(q.b, q.a), l2 = dot(ab, ab);
      const k = l2 > 0 ? clamp(dot(sub(c, q.a), ab) / l2, 0, 1) : 0, at = add(q.a, ab, k);
      const d = sub(c, at), far = len(d), reach = m.r + 1.05;
      // The end of a bar moves faster than its middle.
      const speed = m.kind === "spinner" ? mul(add(mul(m.at.r, Math.cos(this.time * m.rate + m.phase)), m.at.t, -Math.sin(this.time * m.rate + m.phase)), m.rate * (k * 2 - 1) * m.reach) : q.v;
      if (far < reach) {
        const flat = rig.road ? add(d, rig.road.n, -dot(d, rig.road.n)) : d;
        const n = unit(flat, mul(rig.fwd, -1)), force = rig.knock(n, reach - far, speed);
        this.book.touched(m);
        if (force > 2) {
          this.events.push({ type: "knock", force, at });
          if (force > 9) this.book.crash();
        }
      } else if (far < reach + 1.5 && rig.speed > 17 && this.book.near(m)) {
        this.tally.near++;
        rig.refuel(0.15);
      }
    }
  }
  private passGates() {
    const c = this.rig.p;
    const through = (g: Gate) => {
      const a = dot(sub(this.was, g.p), g.t), d = sub(c, g.p), b = dot(d, g.t);
      const u = dot(d, g.r), h = dot(d, g.n);
      return a < 0 && b >= 0 && Math.abs(u) < g.w + 7 && h > -4 && h < 26;
    };
    if (this.free) {
      this.gates.forEach((g, i) => {
        const d = sub(c, g.p);
        if (len(d) < g.w + 3 && this.back.f !== g) {
          this.back = { f: g, speed: 0 };
          this.events.push({ type: "gate", index: i, total: this.checks, time: this.clock });
        }
      });
      return;
    }
    const g = this.gates[this.passed];
    if (!g) return;
    if (through(g)) {
      this.passed++;
      this.events.push({ type: "gate", index: this.passed - 1, total: this.checks, time: this.clock });
      this.back = { f: g, speed: 20 };
      if (g.kind === "finish") {
        this.finished = this.clock;
        this.book.bank();
        this.events.push({ type: "finish", time: this.clock });
      }
    } else if (this.gates.slice(this.passed + 1).some(through)) this.events.push({ type: "missed" });
  }
  /** Nobody falls for longer than it is fun. */
  private falling() {
    const rig = this.rig;
    if (this.lost > 0) return;
    if (rig.grounded) return void (this.sleep = 0);
    this.sleep += STEP;
    if (rig.airTime < 0.8 || Math.floor(this.sleep / STEP) % 6) return;
    let low = 1e9;
    for (const r of this.layout.ribbons) for (let i = 0; i < r.nodes.length; i += 4) {
      const n = r.nodes[i]!;
      if (Math.abs(n.p[0] - rig.p[0]) < 190 && Math.abs(n.p[2] - rig.p[2]) < 190) low = Math.min(low, n.p[1]);
    }
    if (rig.p[1] > (low > 1e8 ? this.world.lowest : low) - 22 && rig.airTime < 12) return;
    this.falls++;
    this.book.crash();
    this.lost = 0.55;
    this.events.push({ type: "fall" });
  }
}

/* ------------------------------------------------------------------- robot */

/** Drives a level by itself, to prove that it can be driven. It knows the road, but it has to use the same pedals as you. */
export function robot(run: SkyRun): SkyInput {
  const rig = run.rig, q = rig.road;
  if (!q || !rig.grounded) return { steer: 0, throttle: 1, drift: false, nitro: false };
  const nodes = run.layout.ribbons[q.ribbon]!.nodes, look = 6 + Math.abs(rig.forward) * 0.34;
  const f = frameAt(nodes, Math.min(nodes[nodes.length - 1]!.s, q.s + look)), here = frameAt(nodes, q.s + 8);
  const to = sub(f.p, rig.p), steer = clamp(Math.atan2(dot(to, rig.right), Math.max(1, dot(to, rig.fwd))) * 3.2, -1, 1);
  const pace = here.pace || 99;
  return { steer, throttle: rig.forward > pace + 1.5 ? -1 : rig.forward > pace ? 0 : 1, drift: false, nitro: false };
}
