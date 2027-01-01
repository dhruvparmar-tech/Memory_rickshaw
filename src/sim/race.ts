/**
 * Races, without any graphics: three circuits on the city streets, six rivals who drive with the same physics as you
 * and make mistakes like people do, the gates that change the world, and the workshop where a racing engine costs a fortune.
 */
import { FLYOVER, HALF_X, HALF_Z, ROAD_X, ROAD_Z, type BoxCollider } from "./plan";
import { clamp, ORDINARY, Rickshaw, STEP, STREET, wrap, type DriveInput, type Rules, type Tune } from "./rickshaw";
import { MOON_PADS, PADS, type MemoryWorld } from "./rides";
import { Rng } from "./rng";
import type { World } from "./world";

export type CupId = "chowk" | "lake" | "memory";
export interface Cup {
  id: CupId;
  name: string;
  about: string;
  laps: number;
  /** Street corners, in driving order. The start line is `start` metres after the first one. */
  corners: readonly (readonly [number, number])[];
  start: number;
  /** One gate for each: drive through it, and the city becomes this world. */
  worlds: readonly MemoryWorld[];
  /** Money for first, second and third place. */
  prize: readonly [number, number, number];
  /** Slowest and fastest rival, compared with an untuned rickshaw. */
  pace: readonly [number, number];
  /** How often a rival makes a mistake at a corner. */
  slips: number;
}
export const CUPS: readonly Cup[] = [
  {
    id: "chowk", name: "Clock Tower Cup", about: "Two short laps around the square, through six worlds.", laps: 2, start: 60,
    corners: [[-45, 125], [-45, -45], [45, -45], [45, -120], [110, -120], [110, 125]],
    worlds: [5, 7, 8, 1, 3, 9], prize: [150, 75, 35], pace: [0.86, 0.97], slips: 0.24,
  },
  {
    id: "lake", name: "Lakeside Cup", about: "Two long laps, over the flyover and along the lake.", laps: 2, start: 120,
    corners: [[-200, -190], [190, -190], [190, 125], [110, 125], [110, 45], [-130, 45], [-130, -45], [-200, -45]],
    worlds: [6, 2, 7, 5, 1, 10, 8, 3], prize: [300, 150, 70], pace: [0.96, 1.05], slips: 0.17,
  },
  {
    id: "memory", name: "Grand Memory Cup", about: "One giant lap through all ten worlds. Only for a tuned engine.", laps: 1, start: 90,
    corners: [[-200, -190], [-45, -190], [-45, -120], [45, -120], [45, -190], [190, -190], [190, -45], [45, -45], [45, 125], [190, 125], [190, 195], [-200, 195]],
    worlds: [1, 6, 7, 2, 9, 3, 5, 10, 8, 4], prize: [600, 300, 140], pace: [1.03, 1.12], slips: 0.13,
  },
];

/* ------------------------------------------------------------------ workshop */

export type PartId = "engine" | "gears" | "tyres" | "brakes" | "springs" | "nitro" | "body";
export const LEVELS = 5;
/**
 * For races and the sky: rides always use the ordinary engine. Only the nitro tank helps everywhere. A ride pays about 50 to 90, so the cheapest part takes
 * more than ten rides and the best engine alone about 150. That is on purpose: it should be something to drive for.
 */
export const PARTS: readonly { id: PartId; name: string; about: string; prices: readonly number[] }[] = [
  { id: "engine", name: "Engine", about: "Top speed", prices: [1200, 2500, 4500, 7500, 12000] },
  { id: "gears", name: "Gearbox", about: "Quicker start", prices: [1000, 2000, 3500, 6000, 9500] },
  { id: "tyres", name: "Tyres", about: "Grip in corners", prices: [800, 1600, 3000, 5000, 8000] },
  { id: "brakes", name: "Brakes", about: "Stops sooner", prices: [600, 1300, 2400, 4000, 6500] },
  { id: "springs", name: "Springs", about: "Softer landings, faster on dirt", prices: [700, 1400, 2600, 4400, 7000] },
  { id: "nitro", name: "Nitro tank", about: "Longer nitro, everywhere", prices: [900, 1800, 3200, 5400, 8500] },
  { id: "body", name: "Steel body", about: "Takes more hits in the derby", prices: [650, 1350, 2500, 4200, 6800] },
];
export type Workshop = Record<PartId, number>;
export const STOCK: Workshop = { engine: 0, gears: 0, tyres: 0, brakes: 0, springs: 0, nitro: 0, body: 0 };
export const tuned = (w: Partial<Workshop>): Tune => ({ top: 1 + (w.engine ?? 0) * 0.036, power: 1 + (w.gears ?? 0) * 0.12, grip: 1 + (w.tyres ?? 0) * 0.1, brake: 1 + (w.brakes ?? 0) * 0.12, spring: (w.springs ?? 0) * 0.2 });

/* --------------------------------------------------------------------- track */

export interface Spot { x: number; z: number; /** Direction of driving. */ h: number; /** 1 / radius, 0 on a straight. */ bend: number }
const GAP = 2;
const TURN = 8.5;

/** A closed line through the streets, with round corners, as a point every two metres. */
export class Track {
  readonly length: number;
  readonly spots: Spot[] = [];
  readonly gates: { at: number; world: MemoryWorld }[] = [];
  /** Turbo strips on the road: metres along the lap, and how far to the side. */
  readonly strips: { at: number; side: number }[] = [];
  readonly barriers: (BoxCollider & { x: number; z: number; along: "x" | "z" })[] = [];

  /** Goes over the flyover. */
  high = false;

  constructor(readonly cup: Cup) {
    const n = cup.corners.length;
    const raw: Spot[] = [];
    let carry = 0;
    const line = (x0: number, z0: number, x1: number, z1: number) => {
      const l = Math.hypot(x1 - x0, z1 - z0), h = Math.atan2(x1 - x0, z1 - z0);
      let d = carry;
      for (; d < l; d += GAP) raw.push({ x: x0 + ((x1 - x0) * d) / l, z: z0 + ((z1 - z0) * d) / l, h, bend: 0 });
      carry = d - l;
    };
    for (let i = 0; i < n; i++) {
      const [ax, az] = cup.corners[i]!, [bx, bz] = cup.corners[(i + 1) % n]!, [cx, cz] = cup.corners[(i + 2) % n]!;
      const u = [Math.sign(bx - ax), Math.sign(bz - az)] as const, v = [Math.sign(cx - bx), Math.sign(cz - bz)] as const;
      line(ax + u[0] * TURN, az + u[1] * TURN, bx - u[0] * TURN, bz - u[1] * TURN);
      const l = (Math.PI / 2) * TURN;
      let d = carry;
      const h0 = Math.atan2(u[0], u[1]), way = Math.sign(wrap(Math.atan2(v[0], v[1]) - h0));
      for (; d < l; d += GAP) {
        const a = d / TURN;
        // From the start of the bend: forward by sin, and to the new side by 1 - cos.
        raw.push({ x: bx - u[0] * TURN + u[0] * Math.sin(a) * TURN + v[0] * (1 - Math.cos(a)) * TURN, z: bz - u[1] * TURN + u[1] * Math.sin(a) * TURN + v[1] * (1 - Math.cos(a)) * TURN, h: wrap(h0 + way * a), bend: way / TURN });
      }
      carry = d - l;
    }
    const first = Math.round(cup.start / GAP);
    this.spots = [...raw.slice(first), ...raw.slice(0, first)];
    this.length = this.spots.length * GAP;

    // Gates and strips lie on straight pieces, away from corners.
    const calm = (s: number, room: number) => {
      for (let d = -room; d <= room; d += GAP) if (this.at(s + d).bend) return false;
      return true;
    };
    const near = (s: number, room: number) => {
      for (let k = 0; k < 60; k++) for (const q of [k, -k]) if (calm(s + q * GAP, room)) return s + q * GAP;
      return s;
    };
    const all = this.length * cup.laps;
    cup.worlds.forEach((world, i) => this.gates.push({ at: near(70 + ((all - 110) * i) / cup.worlds.length, 12), world }));
    for (let s = 45, k = 0; s < this.length - 30; s += 95, k++) this.strips.push({ at: near(s, 10), side: k % 2 ? 2.1 : -2.1 });
    this.close();
  }

  /** The middle of the track at any distance; it goes round and round. */
  at(s: number): Spot {
    const n = this.spots.length, f = (((s / GAP) % n) + n) % n, i = Math.floor(f), t = f - i;
    const a = this.spots[i % n]!, b = this.spots[(i + 1) % n]!;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: wrap(a.h + wrap(b.h - a.h) * t), bend: a.bend };
  }
  /** A place beside the middle; to the right is positive. */
  beside(s: number, side: number): Spot {
    const p = this.at(s);
    return { ...p, x: p.x - Math.cos(p.h) * side, z: p.z + Math.sin(p.h) * side };
  }
  /** Where on the lap is this point? Only looks near the last known place, so streets that cross never confuse it. */
  find(x: number, z: number, from: number, back = 12, ahead = 30): { s: number; off: number } {
    let s = from, off = 1e9;
    for (let d = -back; d <= ahead; d += GAP) {
      const p = this.spots[((Math.round((from + d) / GAP) % this.spots.length) + this.spots.length) % this.spots.length]!;
      const q = Math.hypot(p.x - x, p.z - z);
      if (q < off) {
        off = q;
        s = Math.round((from + d) / GAP) * GAP + (x - p.x) * Math.sin(p.h) + (z - p.z) * Math.cos(p.h);
      }
    }
    return { s, off };
  }

  /** Red and white barriers close every street that is not part of the race. */
  private close() {
    const key = (i: number, j: number, k: number, l: number) => `${i},${j},${k},${l}`;
    const used = new Set<string>(), nodes = new Set<string>();
    const n = this.cup.corners.length;
    const I = (x: number) => (ROAD_X as readonly number[]).indexOf(x), J = (z: number) => (ROAD_Z as readonly number[]).indexOf(z);
    this.cup.corners.forEach(([x, z], c) => {
      const [x2, z2] = this.cup.corners[(c + 1) % n]!;
      let i = I(x), j = J(z);
      const di = Math.sign(I(x2) - i), dj = Math.sign(J(z2) - j);
      while (i !== I(x2) || j !== J(z2)) {
        const high = z === FLYOVER.z && z2 === z;
        // Lead everyone up the ramp, not past it.
        if (high && !this.high) {
          this.high = true;
          for (const x of [FLYOVER.x0 - 1.4, FLYOVER.x3 + 1.4]) for (const s of [-1, 1]) {
            const a = FLYOVER.z + s * (FLYOVER.half - 0.1), b = FLYOVER.z + s * 14.5;
            this.barriers.push({ x, z: (a + b) / 2, along: "z", x0: x - 0.4, x1: x + 0.4, z0: Math.min(a, b), z1: Math.max(a, b), y0: -1, y1: 1.3 });
          }
        }
        if (!high || ROAD_X[i]! < FLYOVER.x0 || ROAD_X[i]! > FLYOVER.x3) nodes.add(`${i},${j}`);
        used.add(key(i, j, i + di, j + dj)).add(key(i + di, j + dj, i, j));
        i += di;
        j += dj;
      }
    });
    for (const node of nodes) {
      const [i, j] = node.split(",").map(Number) as [number, number];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        // Houses close the edge of the city already, except on the side of the lake.
        const edge = i + di < 0 || j + dj < 0 || j + dj > 5 || i + di > 5;
        if ((edge && di !== 1) || used.has(key(i, j, i + di, j + dj))) continue;
        const x = ROAD_X[i]! + di * (HALF_X[i]! + 1.6), z = ROAD_Z[j]! + dj * (HALF_Z[j]! + 1.6);
        const half = (di ? HALF_Z[j]! : HALF_X[i]!) + 2.4;
        this.barriers.push(di ? { x, z, along: "z", x0: x - 0.4, x1: x + 0.4, z0: z - half, z1: z + half, y0: -1, y1: 1.3 } : { x, z, along: "x", x0: x - half, x1: x + half, z0: z - 0.4, z1: z + 0.4, y0: -1, y1: 1.3 });
      }
    }
  }
}

/* --------------------------------------------------------------------- races */

/** What driving feels like in each world during a race. The jumps are small hops, so nobody flies out of the race. */
export const RACE_RULES: Partial<Record<MemoryWorld, Rules>> = {
  2: { sea: true, gravity: 24, bounce: 1.3, pads: [], grip: 0.6 },
  3: { sea: false, gravity: 16, bounce: 1.3, pads: PADS, lift: 6 },
  6: { sea: false, gravity: 24, bounce: 1.3, pads: [], grip: 0.42 },
  10: { sea: false, gravity: 9, bounce: 1.3, pads: MOON_PADS, lift: 4.6, grip: 0.8 },
};
export const raceRules = (w: MemoryWorld | 0): Rules => (w && RACE_RULES[w]) || STREET;

export const RIVALS = [
  { name: "Slow-Motion Shambhu", body: "#5b6b7a", roof: "#d9e0cf", trim: "#f0a51e", seat: "#3a4148" },
  { name: "Pappu Express", body: "#d8232f", roof: "#fff1cf", trim: "#f7b71d", seat: "#5a0f16" },
  { name: "Bijli Bano", body: "#7a2fb0", roof: "#ff7ac8", trim: "#ffd23f", seat: "#3a1458" },
  { name: "Mechanic Murli", body: "#2b2b33", roof: "#e8642c", trim: "#c9ccd2", seat: "#1c1a1e" },
  { name: "Rocket Rani", body: "#1c7fd6", roof: "#f4f5f8", trim: "#ff5a3a", seat: "#123a5a" },
  { name: "Turbo Tiku", body: "#0e9f7a", roof: "#c6f04a", trim: "#26222b", seat: "#0a4a3a" },
] as const;

export interface Racer {
  name: string;
  car: Rickshaw;
  /** Metres since the start line, all laps together. Starts below zero, on the grid. */
  total: number;
  /** Metres from the middle of the track. */
  off: number;
  lost: number;
  /** Time at the finish, or null while still driving. */
  time: number | null;
  strip: number;
  bot: Mind | null;
  /** Somebody far away: the server says where they are. */
  far?: number;
}
/** A rival's head: how fast they dare to go, and what is going wrong at the moment. */
interface Mind {
  pace: number;
  /** Speed they take a corner with. */
  nerve: number;
  side: number;
  sideTo: number;
  think: number;
  wake: number;
  /** Seconds left of a mistake, and which one. */
  slip: number;
  kind: "late" | "lift" | "wobble";
  corner: number;
  stuck: number;
  input: DriveInput;
  /** Seconds until the next burst of nitro. */
  burst: number;
}
export type RaceEvent =
  | { type: "count"; left: number }
  | { type: "gate"; world: MemoryWorld; at: Spot }
  | { type: "strip"; me: boolean }
  | { type: "bump"; force: number; x: number; z: number }
  | { type: "lap"; lap: number }
  | { type: "place"; place: number }
  | { type: "back" }
  | { type: "finish"; place: number; time: number };

export const COUNTDOWN = 3.6;
/** Metres from the middle of the track where the race no longer sees you. */
export const LOST = 15;
/** Under the flyover, while the race goes over it. */
export function underBridge(t: Track, s: number, y: number): boolean {
  const p = t.at(s);
  return t.high && y < 2 && Math.abs(p.z - FLYOVER.z) < 1 && p.x > FLYOVER.x1 && p.x < FLYOVER.x2;
}

export class Race {
  readonly track: Track;
  readonly racers: Racer[] = [];
  readonly me: Racer;
  readonly events: RaceEvent[] = [];
  /** Counts up to 0 before the start, then it is the race time. */
  clock = -COUNTDOWN;
  gate = 0;
  place = 7;
  private lap = 1;
  private readonly rng: Rng;

  /** `nitro`: the player has a tank, so the rivals get bursts too. */
  constructor(readonly cup: Cup, world: World, car: Rickshaw, tune: Tune, seed = Date.now(), private readonly nitro = false, readonly online: { slot: number; others: readonly { id: number; name: string }[] } | null = null) {
    this.rng = new Rng(seed);
    this.track = new Track(cup);
    const [lo, hi] = cup.pace;
    if (online) for (const o of online.others) this.racers.push({ name: o.name, car: new Rickshaw(world), total: -5, off: 0, lost: 0, time: null, strip: -9, bot: null, far: o.id });
    else RIVALS.forEach((r, i) => {
      const pace = lo + ((hi - lo) * i) / 5 + this.rng.range(-0.012, 0.012);
      const c = new Rickshaw(world);
      c.tune = { ...ORDINARY, top: pace, power: 0.9 + (pace - 0.86) * 1.5 };
      this.racers.push({ name: r.name, car: c, total: 0, off: 0, lost: 0, time: null, strip: -9, bot: { pace, nerve: 9.4 + (pace - 0.86) * 9 + this.rng.range(-0.4, 0.4), side: 0, sideTo: 0, think: 0, wake: this.rng.range(0.05, 0.55), slip: 0, kind: "lift", corner: -1, stuck: 0, input: { steer: 0, throttle: 0, drift: false }, burst: this.rng.range(7, 14) } });
    });
    car.tune = tune;
    this.me = { name: "You", car, total: 0, off: 0, lost: 0, time: null, strip: -9, bot: null };
    this.racers.push(this.me);
    if (online) {
      this.me.total = Race.grid(online.slot);
      this.put(this.me, Race.lane(online.slot));
      return;
    }
    // The fastest stand in front and you stand at the back: every race is a hunt.
    [...this.racers.slice(0, 6).reverse(), this.me].forEach((r, i) => {
      r.total = Race.grid(i);
      const side = i === 6 ? 0 : Race.lane(i);
      if (r.bot) r.bot.side = r.bot.sideTo = side;
      this.put(r, side);
    });
  }

  /** Two rows behind the start line. */
  static grid(i: number) {
    return -5 - Math.floor(i / 2) * 5.2 - (i % 2) * 2;
  }
  static lane(i: number) {
    return i % 2 ? 2.3 : -2.3;
  }
  get running() {
    return this.clock >= 0;
  }
  get lapNow() {
    return clamp(Math.floor(this.me.total / this.track.length) + 1, 1, this.cup.laps);
  }
  get distance() {
    return this.track.length * this.cup.laps;
  }
  /** Everyone, best first. */
  order(): Racer[] {
    return [...this.racers].sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.total - a.total);
  }
  /** Put someone back in the middle of the track, standing still. */
  put(r: Racer, side = 0) {
    const p = this.track.beside(r.total, side);
    r.car.place(p.x, p.z, p.h);
    // On the flyover the road is high above the ground.
    if (Math.abs(p.z - FLYOVER.z) < 1 && p.x > FLYOVER.x0 && p.x < FLYOVER.x3 && this.track.high) r.car.lift();
    r.car.safe = { x: p.x, z: p.z, heading: p.h };
    r.lost = 0;
  }

  /**
   * One step for everybody except the player's own rickshaw, which the game moves itself.
   * `rules` tells what world a place is in.
   */
  step(rules: (x: number, z: number) => Rules) {
    const before = Math.ceil(-this.clock);
    this.clock += STEP;
    const left = Math.ceil(-this.clock);
    if (left !== before && left > 0 && left <= 3) this.events.push({ type: "count", left });
    if (!this.running) return;
    for (const r of this.racers) if (r.bot) {
      r.car.rules = rules(r.car.x, r.car.z);
      r.car.step(r.time === null ? this.drive(r, r.bot) : { steer: this.follow(r, r.bot, 8), throttle: r.car.forward > 7 ? -1 : 0.3, drift: false });
      if (r.car.events.some((e) => e.type === "splash")) this.put(r);
      r.car.events.length = 0;
    }
    if (!this.online) this.touch();
    for (const r of this.racers) if (r.far === undefined) this.follow1(r);
    this.gates();
    const place = this.order().indexOf(this.me) + 1;
    if (place !== this.place && this.me.time === null) this.events.push({ type: "place", place });
    this.place = place;
  }

  private follow1(r: Racer) {
    const t = this.track, f = t.find(r.car.x, r.car.z, r.total);
    r.off = f.off;
    if (f.off < LOST && !underBridge(t, f.s, r.car.y)) {
      r.total = f.s;
      r.lost = 0;
    } else r.lost += STEP;
    // Far away from the race: help them back.
    if (r.lost > 2.5) {
      this.put(r);
      if (r === this.me) this.events.push({ type: "back" });
    }
    t.strips.forEach((q, i) => {
      const lap = Math.floor(r.total / t.length), id = lap * 100 + i;
      if (r.strip === id || Math.abs(r.total - lap * t.length - q.at) > 1.6 || r.car.airTime > 0.1) return;
      const p = t.beside(q.at, q.side);
      if (Math.hypot(p.x - r.car.x, p.z - r.car.z) > 2) return;
      r.strip = id;
      r.car.turbo(0.75);
      this.events.push({ type: "strip", me: r === this.me });
    });
    if (r.time === null && r.total >= this.distance) {
      r.time = this.clock;
      if (r === this.me) this.events.push({ type: "finish", place: this.order().indexOf(r) + 1, time: this.clock });
    }
  }
  private gates() {
    const g = this.track.gates[this.gate];
    if (g && this.me.time === null && this.me.total >= g.at) {
      this.gate++;
      this.events.push({ type: "gate", world: g.world, at: this.track.at(g.at) });
    }
    const lap = Math.floor(this.me.total / this.track.length) + 1;
    if (lap > this.lap && lap <= this.cup.laps) this.events.push({ type: "lap", lap: (this.lap = lap) });
  }

  /** Rickshaws push each other, gently. */
  private touch() {
    const R = this.racers;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i]!.car, b = R[j]!.car;
      if (Math.abs(a.x - b.x) > 3.4 || Math.abs(a.z - b.z) > 3.4 || Math.abs(a.y - b.y) > 1.6) continue;
      for (const p of [0.75, -0.75]) for (const q of [0.75, -0.75]) {
        const ax = a.x + Math.sin(a.heading) * p, az = a.z + Math.cos(a.heading) * p, bx = b.x + Math.sin(b.heading) * q, bz = b.z + Math.cos(b.heading) * q;
        const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz) || 0.01, depth = 1.66 - d;
        if (depth <= 0) continue;
        const nx = dx / d, nz = dz / d, vx = (a.vx + b.vx) / 2, vz = (a.vz + b.vz) / 2;
        const force = a.shove(nx, nz, depth / 2, vx, vz, 0.2) + b.shove(-nx, -nz, depth / 2, vx, vz, 0.2);
        if (force > 2.5 && (a === this.me.car || b === this.me.car)) this.events.push({ type: "bump", force, x: (ax + bx) / 2, z: (az + bz) / 2 });
      }
    }
  }

  /** Steering towards a point on the track ahead. */
  private follow(r: Racer, m: Mind, look: number): number {
    const p = this.track.beside(r.total + look, m.side), c = r.car;
    return clamp(-wrap(Math.atan2(p.x - c.x, p.z - c.z) - c.heading) * 2.5, -1, 1);
  }

  private drive(r: Racer, m: Mind): DriveInput {
    const t = this.track, c = r.car, v = Math.max(0, c.forward), rng = this.rng;
    if (this.clock < m.wake) return { steer: 0, throttle: 0, drift: false };
    const grip = c.floating ? 0.8 : Math.min(1, 0.55 + (c.rules.grip ?? 1) * 0.5);

    // How fast may I be here, if I want to be slow enough for the next corners?
    let want = 99, next = -1;
    for (let d = 0; d < 56; d += 4) if (t.at(r.total + d).bend) {
      const enter = m.nerve * grip + (m.slip > 0 && m.kind === "late" ? 5.5 : 0);
      want = Math.min(want, Math.sqrt(enter ** 2 + 2 * 11 * grip * Math.max(0, d - 3)));
      if (next < 0) next = Math.round((r.total + d) / 40);
    }
    // Every corner is a new chance to get it wrong; and now and then somebody dreams on a straight.
    if (next >= 0 && next !== m.corner) {
      m.corner = next;
      if (m.slip <= 0 && rng.chance(this.cup.slips)) {
        m.kind = rng.pick(["late", "late", "lift"] as const);
        m.slip = m.kind === "late" ? 2.6 : rng.range(0.8, 1.7);
      }
    }
    m.slip -= STEP;
    m.think -= STEP;
    if (m.think <= 0) {
      m.think = rng.range(0.8, 2.2);
      m.sideTo = clamp(m.sideTo + rng.range(-2.2, 2.2), -3.2, 3.2);
      if (m.slip <= 0 && rng.chance(this.cup.slips * 0.18)) {
        m.kind = rng.pick(["wobble", "lift"] as const);
        m.slip = rng.range(0.7, 1.5);
      }
    }
    // Somebody slower ahead: go round them.
    for (const o of this.racers) {
      const gap = o.total - r.total;
      if (o === r || gap < 0.5 || gap > 9) continue;
      const p = t.at(o.total), side = -(o.car.x - p.x) * Math.cos(p.h) + (o.car.z - p.z) * Math.sin(p.h);
      if (Math.abs(side - m.side) < 1.9 && o.car.forward < v + 1) m.sideTo = clamp(side + (side > m.side ? -2.3 : 2.3), -3.4, 3.4);
    }
    m.side += (m.sideTo - m.side) * Math.min(1, STEP * 1.6);

    // They ease off a little when far ahead of you, and try harder when far behind: races stay close.
    const lead = r.total - this.me.total;
    c.tune.top = m.pace * (lead > 25 ? 1 - Math.min(0.07, (lead - 25) * 0.0011) : lead < -35 ? 1 + Math.min(0.035, (-35 - lead) * 0.0006) : 1);

    let steer = this.follow(r, m, 4.5 + v * 0.4);
    if (m.slip > 0 && m.kind === "wobble") steer = clamp(steer + Math.sin(this.clock * 7) * 0.5, -1, 1);
    let throttle = v > want + 1 ? -1 : v > want ? 0 : 1;
    if (m.slip > 0 && m.kind === "lift") throttle = Math.min(throttle, 0);

    // A burst of nitro on a free straight.
    if (this.nitro && (m.burst -= STEP) <= 0 && want > 30 && Math.abs(steer) < 0.25 && m.slip <= 0) {
      m.burst = rng.range(9, 17);
      c.turbo(rng.range(0.7, 1.2));
    }

    // Nose against a wall: back out, and after a while start again from the middle of the road.
    m.stuck = v < 1.2 ? m.stuck + STEP : Math.max(0, m.stuck - STEP * 2);
    if (m.stuck > 2.4) {
      m.stuck = 0;
      this.put(r);
    } else if (m.stuck > 0.9) return { steer: -steer, throttle: -1, drift: false };
    return { steer, throttle, drift: false };
  }
}

/** Money for a place: only the first three get some. */
export const prizeFor = (cup: Cup, place: number): number => cup.prize[place - 1] ?? 0;
/** A cup opens when you have won a medal in the one before it. */
export function isOpen(id: CupId, best: Partial<Record<CupId, number>>): boolean {
  const i = CUPS.findIndex((c) => c.id === id);
  return i === 0 || (best[CUPS[i - 1]!.id] ?? 9) <= 3;
}
