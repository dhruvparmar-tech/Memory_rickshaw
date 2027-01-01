/** One visit to the sky: the rickshaw, gates, coins, turbo arrows, moving obstacles, the clock and the stunt points. */
import { clamp, STEP } from "../rickshaw";
import { StuntBook } from "../stunts";
import { Recorder } from "../ghost";
import { Derby, type DerbyEvent } from "./derby";
import { Rng } from "../rng";
import { PLAIN, Rig, type SkyEvent, type SkyInput, type SkyTune } from "./rig";
import { frameAt, SkyWorld, type Frame, type Gate, type Layout, type Moving, type Toy } from "./track";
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
  | { type: "finish"; time: number }
  /** The time is up. */
  | { type: "lost" }
  | { type: "smash"; index: number; count: number }
  | { type: "place"; place: number }
  | DerbyEvent;

/** Somebody you race against. They use the same pedals and the same physics as you. */
export interface Rival { name: string; rig: Rig; passed: number; time: number | null; pace: number; side: number; think: number; lost: number; back: { f: Frame; speed: number }; was: V3; nitro: number }
export const NAMES = ["Chhat Champion Chhotu", "Parkour Pinky", "Balcony Babu", "Terrace Tony", "Godown Golu"] as const;
/** What happened to a toy: when it was hit, and how it flies. */
export interface Tumble { at: number; v: V3; spin: number }
export function toyAt(t: Toy, time: number): { p: V3; rot: number } {
  if (!t.drive) return { p: t.p, rot: t.rot };
  const a = time * t.drive.rate + t.tint;
  return { p: [t.p[0] + Math.cos(a) * t.drive.r, t.p[1], t.p[2] + Math.sin(a) * t.drive.r], rot: -a + (t.drive.rate > 0 ? 0 : Math.PI) };
}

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

/** The point of an obstacle that is closest to `c`, and how fast that point moves. */
export function nearest(m: Moving, c: V3, time: number): { at: V3; d: V3; far: number; speed: V3 } {
  const q = movingAt(m, time), ab = sub(q.b, q.a), l2 = dot(ab, ab);
  const k = l2 > 0 ? clamp(dot(sub(c, q.a), ab) / l2, 0, 1) : 0, at = add(q.a, ab, k), d = sub(c, at);
  // The end of a bar moves faster than its middle.
  const speed = m.kind === "spinner" ? mul(add(mul(m.at.r, Math.cos(time * m.rate + m.phase)), m.at.t, -Math.sin(time * m.rate + m.phase)), m.rate * (k * 2 - 1) * m.reach) : q.v;
  return { at, d, far: len(d), speed };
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
  readonly rivals: Rival[] = [];
  place = 1;
  readonly tumbles: (Tumble | null)[];
  smashed = 0;
  /** The clock ran out before the work was done. */
  over = false;
  readonly tape = new Recorder();
  readonly derby: Derby | null = null;
  private was: V3;
  private readonly grid: Frame;
  private sleep = 0;
  private readonly rng: Rng;
  private strip = new Map<number, number>();

  /** `free`: no clock, no order of gates; the last light you touched is where you come back. */
  constructor(readonly layout: Layout, tune: SkyTune, readonly free = false, readonly o: { rivals?: number; size?: number; smash?: number; limit?: number; seed?: number; derby?: number; tough?: number; /** Place on the grid in an online race. */ slot?: number; /** An online derby with so many people: the server decides what hurts. */ arena?: number } = {}) {
    this.world = new SkyWorld(layout);
    this.rig = new Rig(this.world, o.size ?? 1);
    this.rng = new Rng(o.seed ?? Date.now());
    this.rig.tune = tune;
    const start = layout.gates.find((g) => g.kind === "start")!;
    this.gates = free ? layout.gates.filter((g) => g.kind === "check") : layout.gates.filter((g) => g.kind !== "start");
    this.checks = o.smash ?? this.gates.length;
    this.tumbles = (layout.toys ?? []).map(() => null);
    this.got = layout.coins.map(() => false);
    const grid = o.arena ? seat(layout, o.slot ?? 0, o.arena) : o.slot === undefined ? this.world.at(start.ribbon, Math.max(4, start.s - 7)) : this.world.at(start.ribbon, Math.max(3, start.s - 5 - Math.floor(o.slot / 2) * 5), o.slot % 2 ? 3.4 : -3.4);
    this.grid = grid;
    this.back = { f: grid, speed: 0 };
    this.rig.place(grid);
    this.was = this.rig.p;
    if (free) this.clock = 0;
    const many = o.derby ?? o.rivals ?? 0;
    for (let i = 0; i < many; i++) {
      // In the arena everybody stands in a big ring and looks at the middle.
      const a = ((i + 1) / (many + 1)) * Math.PI * 2 + Math.PI, round = o.derby ? ring(layout, a) : null;
      const side = i % 2 ? 4.2 : -4.2, f = round ?? this.world.at(start.ribbon, Math.max(3, start.s - 5 - Math.floor(i / 2) * 5), side), rig = new Rig(this.world), pace = 0.9 + i * 0.035 + this.rng.range(-0.01, 0.015);
      rig.tune = { ...PLAIN, top: pace, power: pace };
      rig.place(f);
      this.rivals.push({ name: NAMES[i % NAMES.length]!, rig, passed: 0, time: null, pace, side: side * 0.5, think: 0, lost: 0, back: { f, speed: 0 }, was: f.p, nitro: this.rng.range(6, 12) });
    }
    if (o.derby) this.derby = new Derby(this.rig, this.rivals, o.seed, o.tough);
  }
  get running() {
    return this.clock >= 0 && this.finished === null && !this.over;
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

  /** The server saw only so many gates: go on from there. */
  rewind(gates: number) {
    if (this.o.arena) return this.respawn();
    const g = this.gates[gates - 1];
    this.passed = Math.min(gates, this.gates.length);
    this.back = g ? { f: g, speed: 20 } : { f: this.grid, speed: 0 };
    this.finished = null;
    this.respawn();
  }
  step(input: SkyInput) {
    const rig = this.rig, before = Math.ceil(-this.clock);
    this.time += STEP;
    this.world.time = this.time;
    if (this.finished === null && !this.over) this.clock += STEP;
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
    const over = this.finished !== null || this.over;
    if (!over && !this.free && !this.o.derby) this.tape.add(this.clock, rig);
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
      this.toys();
      if (this.derby) this.fight();
      else if (this.o.limit && !this.o.arena && this.clock > this.o.limit && this.finished === null) {
        this.over = true;
        this.events.push({ type: "lost" });
      }
    }
    // Also a wreck stays inside.
    if (this.o.arena) this.walls();
    this.race();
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
      const { at, d, far, speed } = nearest(m, c, this.time), reach = m.r + 1.05 * rig.size;
      if (far < reach) {
        const flat = rig.road ? add(d, rig.road.n, -dot(d, rig.road.n)) : d;
        const n = unit(flat, mul(rig.fwd, -1)), force = rig.knock(n, reach - far, speed);
        this.book.touched(m);
        if (force > 2) {
          this.events.push({ type: "knock", force, at });
          this.derby?.hurt(this.derby.you, clamp(force * 0.7, 2, 14), null, this.clock);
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
    if (through(g, this.was, c)) {
      this.passed++;
      this.events.push({ type: "gate", index: this.passed - 1, total: this.checks, time: this.clock });
      this.back = { f: g, speed: this.rig.size > 1 ? 12 : 20 };
      if (g.kind === "finish") this.done();
    } else if (this.gates.slice(this.passed + 1).some((q) => through(q, this.was, c))) this.events.push({ type: "missed" });
  }
  private done() {
    this.finished = this.clock;
    this.book.bank();
    this.place = this.derby ? this.derby.place : 1 + this.rivals.filter((r) => r.time !== null).length;
    this.events.push({ type: "finish", time: this.clock });
  }

  /** The giant rickshaw sends houses flying. They cost a little speed, never the run. */
  private toys() {
    const rig = this.rig, list = this.layout.toys;
    if (!list || rig.speed < 3) return;
    const reach = 1.05 * rig.size;
    list.forEach((t, i) => {
      if (this.tumbles[i] || Math.abs(t.p[0] - rig.p[0]) > 40 || Math.abs(t.p[2] - rig.p[2]) > 40) return;
      const q = toyAt(t, this.time).p, d = sub(q, rig.p), along = clamp(dot(d, rig.fwd), -reach, reach * 1.25), off = add(d, rig.fwd, -along);
      if (Math.hypot(off[0], off[2]) > t.r + reach * 0.75 || rig.p[1] > q[1] + t.h) return;
      const away = unit([off[0], 0, off[2]], rig.fwd);
      this.tumbles[i] = { at: this.time, v: add(add(mul(rig.v, 0.85), away, 7), [0, 1, 0], 9 + rig.speed * 0.22), spin: this.rng.range(3, 8) * (this.rng.chance(0.5) ? 1 : -1) };
      rig.v = mul(rig.v, t.kind === "tower" ? 0.82 : t.kind === "car" || t.kind === "stall" ? 0.985 : 0.95);
      this.smashed++;
      this.book.add("near", t.kind === "tower" ? "Timber!" : t.kind === "bus" ? "Bus stop!" : "Crunch", t.kind === "tower" ? 150 : 60);
      this.events.push({ type: "smash", index: i, count: this.smashed });
      if (this.o.smash && this.smashed === this.o.smash && this.finished === null) this.done();
    });
  }

  /** The walls of the arena are as high as the sky: nobody is thrown out. */
  walls(rigs: readonly Rig[] = [this.rig]) {
    const { c, sides } = arenaOf(this.layout);
    for (const rig of rigs) for (const [axis, most] of sides) {
      const at = dot(sub(rig.p, c.p), axis), v = dot(rig.v, axis);
      if (Math.abs(at) <= most) continue;
      rig.p = add(rig.p, axis, Math.sign(at) * most - at);
      if (v * at > 0) rig.v = add(rig.v, axis, -v * 1.4);
    }
  }
  private fight() {
    const d = this.derby!;
    d.step(this.clock);
    this.walls(d.all.map((f) => f.rig));
    for (const e of d.events.splice(0)) {
      this.events.push(e);
      if (e.type === "smack" && e.by === d.you && e.damage > 3) this.book.add("near", e.damage > 13 ? "Massive hit" : e.damage > 8 ? "Hard hit" : "Hit", e.damage * 22);
      if (e.type === "wreck" && e.by === d.you) this.book.add("perfect", "Wrecked!", 400);
    }
    this.place = d.place;
    if (d.you.out !== null) {
      this.over = true;
      this.events.push({ type: "lost" });
    } else if (d.alive.length === 1 || this.clock > (this.o.limit ?? 90)) this.done();
  }

  /* ----------------------------------------------------------------- rivals */

  private race() {
    if (!this.rivals.length) return;
    if (this.derby) {
      for (const f of this.derby.all) if (f.rival) {
        f.rival.was = f.rig.p;
        f.rig.step(this.finished === null ? this.derby.drive(f) : { steer: 0, throttle: 0, drift: false, nitro: false });
        f.rig.events.length = 0;
      }
      return;
    }
    for (const r of this.rivals) {
      if (r.lost > 0) {
        r.lost -= STEP;
        if (r.lost <= 0) r.rig.place(r.back.f, r.back.speed);
        r.was = r.rig.p;
        continue;
      }
      r.was = r.rig.p;
      r.think -= STEP;
      if (r.think <= 0) {
        r.think = this.rng.range(0.9, 2.2);
        const w = r.rig.road?.w ?? 6;
        r.side = clamp(r.side + this.rng.range(-3, 3), -w * 0.5, w * 0.5);
      }
      r.nitro -= STEP;
      const input = r.time === null ? robot(this, r.rig, r.side) : { steer: 0, throttle: r.rig.speed > 5 ? -0.7 : 0, drift: false, nitro: false };
      if (r.nitro < 0 && r.rig.grounded && Math.abs(input.steer) < 0.2) input.nitro = r.nitro > -1.2;
      if (r.nitro < -1.2) r.nitro = this.rng.range(8, 15);
      r.rig.step(input);
      for (const e of r.rig.events.splice(0)) void e;
      if (r.rig.road) this.layout.pads.forEach((q) => {
        if (q.ribbon === r.rig.road!.ribbon && Math.abs(r.rig.road!.s - q.s) < 2.2 && Math.abs(r.rig.road!.u - q.u) < 6.5 && r.rig.turbo < q.hold - 0.5) r.rig.arrows(q.speed * (0.97 + 0.03 * r.pace), q.hold);
      });
      const g = this.gates[r.passed];
      if (g && through(g, r.was, r.rig.p)) {
        r.passed++;
        r.back = { f: g, speed: 20 };
        // Your clock stops at the finish; theirs goes on.
        if (g.kind === "finish") r.time = this.time - COUNTDOWN;
      }
      if (!r.rig.grounded && r.rig.airTime > 1 && r.rig.p[1] < r.back.f.p[1] - 46) r.lost = 0.6;
    }
    // Everybody pushes everybody, gently.
    const all = [this.rig, ...this.rivals.filter((r) => r.lost <= 0).map((r) => r.rig)];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!, b = all[j]!, d = sub(a.p, b.p), far = len(d);
      if (far > 2.5 || far < 1e-3) continue;
      const n = unit([d[0], 0, d[2]], a.right), v = mul(add(a.v, b.v), 0.5), force = a.knock(n, (2.5 - far) / 2, v) + b.knock(mul(n, -1), (2.5 - far) / 2, v);
      if (force > 3 && a === this.rig) this.events.push({ type: "knock", force: force * 0.6, at: add(lerpHalf(a.p, b.p), [0, 1, 0], 0.7) });
    }
    if (this.finished !== null) return;
    const score = (passed: number, p: V3) => {
      const g = this.gates[passed];
      return passed * 10000 - (g ? len(sub(g.p, p)) : 0);
    };
    const me = score(this.passed, this.rig.p), place = 1 + this.rivals.filter((r) => r.time !== null || score(r.passed, r.rig.p) > me).length;
    if (place !== this.place) this.events.push({ type: "place", place });
    this.place = place;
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

/** The middle of an arena, and how far it goes along both of its axes. */
export function arenaOf(layout: Layout) {
  const r = layout.ribbons[0]!, c = frameAt(r.nodes, r.length / 2);
  return { c, sides: [[c.r, c.w - 1], [c.t, r.length / 2 - 1]] as const };
}
/** Where the people of an online derby stand: evenly in a big ring. */
export const seat = (layout: Layout, slot: number, many: number): Frame => ring(layout, (slot / many) * Math.PI * 2 + Math.PI);
/** A place on the edge of the arena, looking at its middle. */
function ring(layout: Layout, a: number): Frame {
  const r = layout.ribbons[0]!, c = frameAt(r.nodes, r.length / 2), d = Math.min(c.w, r.length / 2) - 9, out: V3 = [Math.sin(a), 0, Math.cos(a)], t = mul(out, -1);
  return { p: add(c.p, out, d), t, n: [0, 1, 0], r: [-t[2], 0, t[0]], w: 1 };
}
const lerpHalf = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
export function through(g: Gate, was: V3, c: V3): boolean {
  const a = dot(sub(was, g.p), g.t), d = sub(c, g.p), b = dot(d, g.t), u = dot(d, g.r), h = dot(d, g.n);
  return a < 0 && b >= 0 && Math.abs(u) < g.w + 7 && h > -4 && h < 26;
}

/** Drives a level by itself, to prove that it can be driven. It knows the road, but it has to use the same pedals as you. */
export function robot(run: SkyRun, rig = run.rig, side = 0): SkyInput {
  const q = rig.road;
  if (run.layout.toys && rig === run.rig) return roam(run);
  if (run.derby) return run.derby.drive(run.derby.all.find((f) => f.rig === rig)!);
  if (!q || !rig.grounded) return { steer: 0, throttle: 1, drift: false, nitro: false };
  const nodes = run.layout.ribbons[q.ribbon]!.nodes, look = 6 + Math.abs(rig.forward) * 0.34;
  const end = nodes[nodes.length - 1]!.s, f0 = frameAt(nodes, Math.min(end, q.s + look)), here = frameAt(nodes, q.s + 8);
  // Before an edge, look past it: whoever takes off crooked lands beside the road.
  const f = { ...f0, p: add(f0.p, f0.t, Math.max(0, q.s + look - end)) };
  const to = sub(add(f.p, f.r, clamp(side, -f.w + 2, f.w - 2)), rig.p), steer = clamp(Math.atan2(dot(to, rig.right), Math.max(1, dot(to, rig.fwd))) * 3.2, -1, 1);
  const pace = here.pace || 99;
  return { steer, throttle: rig.forward > pace + 1.5 ? -1 : rig.forward > pace ? 0 : 1, drift: false, nitro: false };
}

/** On the play mat there is no road to follow: drive to the next gate, or to the nearest toy. */
function roam(run: SkyRun): SkyInput {
  const rig = run.rig, g = run.gates[run.passed];
  if (!rig.grounded) return { steer: 0, throttle: 1, drift: false, nitro: false };
  let aim: V3 | null = g ? g.p : null;
  if (run.o.smash) {
    let best = 1e9;
    run.layout.toys!.forEach((t, i) => {
      if (run.tumbles[i]) return;
      const p = toyAt(t, run.time).p, d = sub(p, rig.p), far = len(d), turn = Math.acos(clamp(dot(unit(d), rig.fwd), -1, 1));
      if (far + turn * 30 < best) [best, aim] = [far + turn * 30, p];
    });
  }
  if (!aim) return { steer: 0, throttle: 0, drift: false, nitro: false };
  if (g && !run.o.smash) {
    // Come at a gate from its front side.
    const behind = dot(sub(rig.p, g.p), g.t);
    aim = add(g.p, g.t, behind > -28 && behind < 0 ? 12 : -26);
    if (behind >= 0) aim = add(add(g.p, g.t, -45), g.r, dot(sub(rig.p, g.p), g.r) > 0 ? 30 : -30);
  }
  const to = sub(aim, rig.p), a = Math.atan2(dot(to, rig.right), dot(to, rig.fwd)), fast = rig.forward > 24 - Math.min(14, Math.abs(a) * 12);
  return { steer: clamp(a * 2.4, -1, 1), throttle: fast ? (rig.forward > 30 ? -1 : 0) : 1, drift: false, nitro: false };
}
