/**
 * The police, without any graphics. They drive with the same physics as you, follow the streets when they cannot see you,
 * cut corners when they can, and close roads when you have been naughty for too long. You get away by not being seen.
 */
import { HALF_X, HALF_Z, ROAD_X, ROAD_Z, type BoxCollider } from "./plan";
import { clamp, Rickshaw, STEP, wrap, type DriveInput } from "./rickshaw";
import { Rng } from "./rng";
import type { World } from "./world";

/** How many follow you at each wanted level, how fast they are, and how long you must stay hidden. */
export const WANTED = [
  { cops: 0, top: 1, hide: 0, block: 0, ahead: 0 },
  { cops: 1, top: 0.93, hide: 9, block: 0, ahead: 0 },
  { cops: 2, top: 0.99, hide: 12, block: 0, ahead: 0 },
  { cops: 3, top: 1.03, hide: 15, block: 1, ahead: 0 },
  { cops: 4, top: 1.08, hide: 18, block: 1, ahead: 2 },
  { cops: 6, top: 1.13, hide: 22, block: 2, ahead: 3 },
] as const;
export const SEE = 78;
/** Seconds of pursuit until the next star. */
const RISE = 26;

export interface Cop {
  car: Rickshaw;
  /** Drives to where you will be, not to where you are. */
  ahead: boolean;
  path: [number, number][];
  think: number;
  sees: boolean;
  /** Nothing in the way for the whole width of the car. */
  free: boolean;
  stuck: number;
  back: number;
  /** Where they look for you when you are gone. */
  hunt: { x: number; z: number };
}
export interface Block { x: number; z: number; along: "x" | "z"; gap: number; half: number; boxes: BoxCollider[]; left: number }
export type PoliceEvent =
  | { type: "wanted"; level: number }
  | { type: "seen" }
  | { type: "hidden" }
  | { type: "escaped"; level: number; time: number }
  | { type: "busted"; level: number }
  | { type: "block" }
  | { type: "ram"; force: number; x: number; z: number };

const at = (i: number, j: number) => ({ x: ROAD_X[i]!, z: ROAD_Z[j]! });
const nearest = (list: readonly number[], v: number) => list.reduce((b, q, i) => (Math.abs(q - v) < Math.abs(list[b]! - v) ? i : b), 0);
/** The crossing closest to a place. */
export const crossing = (x: number, z: number): [number, number] => [nearest(ROAD_X, x), nearest(ROAD_Z, z)];
/** Streets from one crossing to another. All streets are open, so going along x first and then along z is as short as any. */
export function route(from: [number, number], to: [number, number], first: "x" | "z"): [number, number][] {
  const out: [number, number][] = [];
  let [i, j] = from;
  for (const axis of first === "x" ? (["x", "z"] as const) : (["z", "x"] as const)) {
    if (axis === "x") while (i !== to[0]) out.push([(i += Math.sign(to[0] - i)), j]);
    else while (j !== to[1]) out.push([i, (j += Math.sign(to[1] - j))]);
  }
  return out;
}

export class Police {
  level = 0;
  /** What the next star is made of: bumps and time. */
  heat = 0;
  readonly cops: Cop[] = [];
  readonly blocks: Block[] = [];
  readonly events: PoliceEvent[] = [];
  state: "calm" | "chase" | "search" = "calm";
  /** 0 to 1: how close you are to getting away. */
  escape = 0;
  /** 0 to 1: how close they are to stopping you. */
  grab = 0;
  time = 0;
  private last = { x: 0, z: 0 };
  private blockAt = 12;
  /** Seconds in which they know where you are, because somebody has just called them. */
  private radio = 0;
  private readonly rng: Rng;

  constructor(private readonly world: World, seed = Date.now()) {
    this.rng = new Rng(seed);
  }

  start(level: number, p: Rickshaw) {
    this.level = clamp(Math.round(level), 1, 5);
    this.state = "chase";
    this.time = this.heat = this.escape = this.grab = 0;
    this.blockAt = 10;
    this.radio = 16;
    this.last = { x: p.x, z: p.z };
    this.staff(p);
    this.events.push({ type: "wanted", level: this.level });
  }
  stop() {
    this.level = 0;
    this.state = "calm";
    this.cops.length = this.blocks.length = 0;
    this.escape = this.grab = this.heat = 0;
  }
  /** You did something the police do not like. While nobody is after you, it slowly becomes the first star. */
  crime(k: number, p: Rickshaw) {
    this.heat += k;
    if (this.level === 0) {
      if (this.heat >= 1) this.start(1, p);
    } else if (this.state === "chase") this.rise(p);
  }
  private rise(p: Rickshaw) {
    if (this.heat < 1 || this.level >= 5) return;
    this.heat = 0;
    this.level++;
    this.staff(p);
    this.events.push({ type: "wanted", level: this.level });
  }

  /** New cars come from side streets where you do not look. */
  private staff(p: Rickshaw) {
    const want = WANTED[this.level]!;
    while (this.cops.length < want.cops) {
      const car = new Rickshaw(this.world);
      this.cops.push({ car, ahead: false, path: [], think: 0, sees: false, free: false, stuck: 0, back: 0, hunt: { x: p.x, z: p.z } });
      this.bring(car, p);
    }
    this.cops.forEach((c, n) => {
      c.ahead = n >= want.cops - want.ahead;
      c.car.tune = { ...c.car.tune, top: want.top - n * 0.012, power: 1.05 + this.level * 0.05, grip: 1.15 };
    });
  }
  private bring(car: Rickshaw, p: { x: number; z: number; heading: number }) {
    let best = at(0, 0), score = -1e9;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const q = at(i, j), d = Math.hypot(q.x - p.x, q.z - p.z), behind = -((q.x - p.x) * Math.sin(p.heading) + (q.z - p.z) * Math.cos(p.heading)) / (d || 1);
      const s = -Math.abs(d - 88) + behind * 26 + this.rng.range(0, 24) - (this.cops.some((c) => c.car !== car && Math.hypot(c.car.x - q.x, c.car.z - q.z) < 14) ? 90 : 0);
      if (d > 45 && s > score) [best, score] = [q, s];
    }
    car.place(best.x, best.z, Math.atan2(p.x - best.x, p.z - best.z));
  }

  /** `p` is the player. `hidden`: in the sky, in a memory... the police wait. */
  step(p: Rickshaw) {
    if (!this.level) {
      this.heat = Math.max(0, this.heat - STEP * 0.035);
      return;
    }
    this.time += STEP;
    const want = WANTED[this.level]!;
    let seen = false;
    for (const c of this.cops) {
      this.look(c, p);
      if (c.sees) seen = true;
    }
    this.radio = seen ? 0 : Math.max(0, this.radio - STEP);
    if (this.radio > 0) this.last = { x: p.x, z: p.z };
    else if (seen) {
      this.last = { x: p.x, z: p.z };
      if (this.state === "search") this.events.push({ type: "seen" });
      this.state = "chase";
      this.escape = Math.max(0, this.escape - STEP * 0.6);
      this.heat += STEP / RISE;
      this.rise(p);
    } else {
      if (this.state === "chase") {
        this.events.push({ type: "hidden" });
        for (const c of this.cops) c.think = 0;
      }
      this.state = "search";
      this.escape += STEP / want.hide;
      if (this.escape >= 1) {
        const level = this.level, time = this.time;
        this.stop();
        this.events.push({ type: "escaped", level, time });
        return;
      }
    }
    for (const c of this.cops) this.drive(c, p);
    this.touch(p);
    this.roads(p);
    // They have you when you stand still next to them.
    const close = this.cops.some((c) => Math.hypot(c.car.x - p.x, c.car.z - p.z) < 5.2 && Math.abs(c.car.y - p.y) < 2);
    this.grab = close && Math.hypot(p.vx, p.vz) < 2.4 ? this.grab + STEP / 2.6 : Math.max(0, this.grab - STEP);
    if (this.grab >= 1) {
      const level = this.level;
      this.stop();
      this.events.push({ type: "busted", level });
    }
  }

  private look(c: Cop, p: Rickshaw) {
    const d = Math.hypot(c.car.x - p.x, c.car.z - p.z);
    // Rain and dark corners help you a little.
    const far = SEE * (1 - this.world.wet * 0.2);
    c.free = d < 60 && this.world.sight(c.car.x, c.car.y + 1, c.car.z, p.x, p.y + 1, p.z, 1.5) >= 0.95;
    c.sees = d < 11 || (d < far && this.world.sight(c.car.x, c.car.y + 1.6, c.car.z, p.x, p.y + 1.2, p.z, 0.1) >= 0.99);
  }

  private aim(c: Cop, p: Rickshaw): { x: number; z: number; slow: number } {
    const car = c.car, d = Math.hypot(p.x - car.x, p.z - car.z);
    if (c.sees && (d < 9 || (c.free && d < 46))) {
      const lead = clamp(d / 24, 0, 1.3);
      return { x: p.x + p.vx * lead, z: p.z + p.vz * lead, slow: 99 };
    }
    c.think -= STEP;
    if (c.think <= 0) {
      c.think = this.rng.range(0.9, 1.6);
      let to = this.state === "chase" ? { x: p.x, z: p.z } : c.hunt;
      if (this.state === "chase" && c.ahead) to = { x: p.x + p.vx * 4.5, z: p.z + p.vz * 4.5 };
      if (this.state === "search" && (Math.hypot(c.hunt.x - car.x, c.hunt.z - car.z) < 12 || Math.hypot(c.hunt.x - this.last.x, c.hunt.z - this.last.z) > 150)) {
        // Look around the place where you were seen last.
        const [i, j] = crossing(this.last.x, this.last.z);
        c.hunt = at(clamp(i + this.rng.int(-1, 1), 0, 5), clamp(j + this.rng.int(-1, 1), 0, 5));
        to = c.hunt;
      } else if (this.state === "chase") c.hunt = { x: p.x, z: p.z };
      const from = crossing(car.x, car.z), goal = crossing(to.x, to.z), here = at(...from), near = Math.hypot(here.x - car.x, here.z - car.z) < 9;
      const way = route(from, goal, Math.abs(here.x - car.x) > Math.abs(here.z - car.z) ? "x" : "z");
      // Drive to the crossing first, unless it lies behind us on the way.
      c.path = near || (way[0] && dotTo(car, here, at(...way[0])) < -0.7) ? way : [from, ...way];
    }
    const q = c.path[0];
    if (!q) return this.state === "chase" ? { x: p.x, z: p.z, slow: 99 } : { ...c.hunt, slow: 9 };
    const n = at(...q), dn = Math.hypot(n.x - car.x, n.z - car.z);
    if (dn < 8) c.path.shift();
    const next = c.path[1] ?? c.path[0], turn = next && c.path.length > 1 ? Math.abs(wrap(Math.atan2(at(...next).x - n.x, at(...next).z - n.z) - Math.atan2(n.x - car.x, n.z - car.z))) : 0;
    // The wide street carries the flyover in its middle: keep to the lane beside it.
    const wide = q[1] === 3 && Math.abs(n.x - car.x) > 10 && Math.abs(car.z - n.z) < 16;
    return { x: wide ? car.x + Math.sign(n.x - car.x) * 14 : n.x, z: wide ? n.z - Math.sign(n.x - car.x) * 8.3 : n.z, slow: turn > 0.6 ? Math.sqrt(100 + 2 * 11 * Math.max(0, dn - 8)) : 99 };
  }

  private drive(c: Cop, p: Rickshaw) {
    const car = c.car, v = car.forward, goal = this.aim(c, p);
    const a = wrap(Math.atan2(goal.x - car.x, goal.z - car.z) - car.heading), far = Math.hypot(p.x - car.x, p.z - car.z);
    let input: DriveInput = { steer: clamp(-a * 2.3, -1, 1), throttle: v > goal.slow + 1 ? -1 : v > goal.slow ? 0 : Math.abs(a) > 1.3 && v > 9 ? -0.4 : 1, drift: false };
    c.stuck = Math.abs(v) < 1.2 && far > 6 ? c.stuck + STEP : Math.max(0, c.stuck - STEP * 2);
    if (c.back > 0) {
      c.back -= STEP;
      input = { steer: -input.steer, throttle: -1, drift: false };
    } else if (c.stuck > 1.1) {
      c.back = 1.1;
      c.stuck = 0.3;
    }
    // Close beside you they push, but they do not run you over from behind at full speed.
    if (far < 7 && Math.abs(a) < 0.5 && v > Math.hypot(p.vx, p.vz) + 7) input.throttle = 0;
    car.step(input);
    // While they search, help arrives at the place where you were seen last, not where you really are.
    const from = this.state === "search" ? { ...this.last, heading: p.heading } : p;
    if (car.events.some((e) => e.type === "splash") || (Math.hypot(from.x - car.x, from.z - car.z) > 210 && !c.sees)) this.bring(car, from);
    car.events.length = 0;
  }

  private touch(p: Rickshaw) {
    const all = this.cops.map((c) => c.car);
    for (let i = 0; i < all.length; i++) {
      const a = all[i]!;
      for (const b of [...all.slice(i + 1), p]) {
        if (Math.abs(a.x - b.x) > 4 || Math.abs(a.z - b.z) > 4 || Math.abs(a.y - b.y) > 1.7) continue;
        for (const m of [0.85, -0.85]) for (const n of [0.75, -0.75]) {
          const ax = a.x + Math.sin(a.heading) * m, az = a.z + Math.cos(a.heading) * m, bx = b.x + Math.sin(b.heading) * n, bz = b.z + Math.cos(b.heading) * n;
          const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz) || 0.01, depth = 1.78 - d;
          if (depth <= 0) continue;
          const nx = dx / d, nz = dz / d, vx = (a.vx + b.vx) / 2, vz = (a.vz + b.vz) / 2;
          const force = a.shove(nx, nz, depth * 0.5, vx, vz, 0.25) + b.shove(-nx, -nz, depth * 0.5, vx, vz, 0.25);
          if (b === p && force > 2.5) this.events.push({ type: "ram", force, x: (ax + bx) / 2, z: (az + bz) / 2 });
        }
      }
    }
  }

  /** Road blocks stand across the street ahead of you, always with one gap that is just wide enough. */
  private roads(p: Rickshaw) {
    for (const b of [...this.blocks]) {
      b.left -= STEP;
      if (b.left < 0 || Math.hypot(b.x - p.x, b.z - p.z) > 190) this.blocks.splice(this.blocks.indexOf(b), 1);
    }
    const most = WANTED[this.level]!.block;
    if (!most || this.blocks.length >= most || this.state !== "chase" || (this.blockAt -= STEP) > 0) return;
    const v = Math.hypot(p.vx, p.vz);
    if (v < 9) return;
    // Which street are we on, and which way?
    const alongX = Math.abs(p.vx) > Math.abs(p.vz), road = alongX ? nearest(ROAD_Z, p.z) : nearest(ROAD_X, p.x), middle = alongX ? ROAD_Z[road]! : ROAD_X[road]!;
    if (Math.abs((alongX ? p.z : p.x) - middle) > 9 || (alongX && middle === 45)) return;
    const way = Math.sign(alongX ? p.vx : p.vz), here = alongX ? p.x : p.z, list = alongX ? ROAD_X : ROAD_Z;
    for (let k = 0; k < 5; k++) {
      const mid = (list[k]! + list[k + 1]!) / 2, d = (mid - here) * way;
      // Two blocks at the same place could close each other's gap.
      if (d < 62 || d > 125 || this.blocks.some((b) => Math.hypot(b.x - (alongX ? mid : middle), b.z - (alongX ? middle : mid)) < 30)) continue;
      const half = alongX ? HALF_Z[road]! : HALF_X[road]!, gap = this.rng.pick([-1, 0, 1]) * (half - 2.4);
      const boxes: BoxCollider[] = [];
      for (const [a, b] of [[-half - 2, gap - 2.3], [gap + 2.3, half + 2]] as const) if (b - a > 0.6) boxes.push(alongX ? { x0: mid - 0.9, x1: mid + 0.9, z0: middle + a, z1: middle + b, y0: -1, y1: 1.5 } : { x0: middle + a, x1: middle + b, z0: mid - 0.9, z1: mid + 0.9, y0: -1, y1: 1.5 });
      this.blocks.push({ x: alongX ? mid : middle, z: alongX ? middle : mid, along: alongX ? "z" : "x", gap, half, boxes, left: 40 });
      this.blockAt = this.rng.range(9, 15);
      this.events.push({ type: "block" });
      return;
    }
  }
  get fences(): BoxCollider[] {
    return this.blocks.flatMap((b) => b.boxes);
  }
}
/** -1: the way goes straight back past the car. 1: straight on. */
const dotTo = (car: { x: number; z: number }, mid: { x: number; z: number }, to: { x: number; z: number }) => ((mid.x - car.x) * (to.x - mid.x) + (mid.z - car.z) * (to.z - mid.z)) / (Math.hypot(mid.x - car.x, mid.z - car.z) * Math.hypot(to.x - mid.x, to.z - mid.z) || 1);

/* ------------------------------------------------------------------- cases */

/** The chase mode: five cases, each starts with more stars. Get away to win. */
export const CASES = [
  { name: "The Missing Mithai", about: "Somebody took the inspector's sweets. They think it was you.", level: 1, pay: 90, xp: 100, gold: 40 },
  { name: "Horn Not Okay", about: "You honked outside the police station. At midnight.", level: 2, pay: 150, xp: 160, gold: 55 },
  { name: "The Wedding Band", about: "The whole band is in your back seat. The police want them back.", level: 3, pay: 230, xp: 230, gold: 75 },
  { name: "Inspector's Scooter", about: "It was parked. Now it is flat. Road blocks are up.", level: 4, pay: 340, xp: 330, gold: 95 },
  { name: "Most Wanted Rickshaw", about: "Every siren in the city, and only one of you.", level: 5, pay: 500, xp: 480, gold: 120 },
] as const;
