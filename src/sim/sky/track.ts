/**
 * Roads in the sky, without any graphics. A road is a ribbon: a line of cross-sections that can climb, bank, loop and stop
 * in mid-air. `Pen` draws ribbons the way you would describe them ("straight, ramp up, jump, land"), and works out where the
 * next piece must be so that a jump at the planned speed really lands on it. `SkyWorld` answers "what road is under me?".
 */
import { add, cross, dot, flat, lerp, mul, sub, turn, unit, v, type V3 } from "./vec";

export const GRAVITY = 18;
/** Metres between two cross-sections. */
const GAP = 2;
const RAD = Math.PI / 180;
const UP: V3 = [0, 1, 0];

/** How a piece of road is painted: plain, arrows before a ramp, landing zone, festival square. */
export type Paint = "road" | "arrows" | "land" | "plaza" | "wood" | "roof" | "mat";
export interface Node {
  p: V3;
  /** Along the road, out of the surface, and to the right. */
  t: V3;
  n: V3;
  r: V3;
  /** Metres from the start of the ribbon. */
  s: number;
  /** Half the width. */
  w: number;
  railL: boolean;
  railR: boolean;
  /** How fast the surface curves towards you (+, a loop) or away from you (-, a crest): 1 / radius. */
  bend: number;
  paint: Paint;
  /** A good speed here, for the robot that tests the track. 0: as fast as you like. */
  pace: number;
}
export interface Ribbon {
  nodes: Node[];
  length: number;
  /** A solid wedge (kicker ramps): you cannot drive through its side. */
  solid: boolean;
  /** Walls at both ends too: an arena. */
  box?: boolean;
  /** A platform that slides to and fro: where to, in metres, and how fast. */
  move?: { by: V3; rate: number; phase: number };
}
/** Where a sliding platform is now, compared with where it was drawn, and its speed. */
export function shifted(m: NonNullable<Ribbon["move"]>, time: number): { at: V3; v: V3 } {
  const w = time * m.rate + m.phase;
  return { at: mul(m.by, Math.sin(w)), v: mul(m.by, Math.cos(w) * m.rate) };
}
/** Small things in the world of the giant rickshaw that fly away when it hits them. */
export interface Toy { kind: "house" | "shop" | "tree" | "car" | "bus" | "stall" | "tower"; p: V3; rot: number; r: number; h: number; tint: number; /** Cars drive round and round: radius of their way and speed. */ drive?: { r: number; rate: number } }
/** Where something stands on a road: ribbon, metres along it, metres to the right, height above it. */
export interface Spot { ribbon: number; s: number; u: number; h: number }
export interface Frame { p: V3; t: V3; n: V3; r: V3; w: number }

export interface Coin extends Frame { kind: "coin" | "marigold" }
export interface Pad extends Frame { ribbon: number; s: number; u: number; speed: number; hold: number }
export interface Gate extends Frame { ribbon: number; s: number; kind: "start" | "check" | "finish" }
export type Moving =
  /** Slides from side to side. */
  | { kind: "slider"; at: Frame; reach: number; rate: number; phase: number; r: number }
  /** A heavy drum on a rope that swings across the road. */
  | { kind: "hammer"; at: Frame; reach: number; rate: number; phase: number; r: number }
  /** A bar that turns in the middle of the road. */
  | { kind: "spinner"; at: Frame; reach: number; rate: number; phase: number; r: number };

/** Everything in one sky world. */
export interface Layout {
  ribbons: Ribbon[];
  gates: Gate[];
  coins: Coin[];
  pads: Pad[];
  moving: Moving[];
  toys?: Toy[];
}

export class Pen {
  readonly out: Layout = { ribbons: [], gates: [], coins: [], pads: [], moving: [] };
  private nodes: Node[] = [];
  /** Number of the ribbon that is being drawn. */
  private id = -1;
  p: V3 = [0, 0, 0];
  private t: V3 = [0, 0, 1];
  private n: V3 = UP;
  /** Degrees of roll to the right, on top of the plain road. */
  private bank = 0;
  half = 7;
  rail: "both" | "none" | "left" | "right" = "both";
  paint: Paint = "road";
  pace = 0;
  /** Last ballistic arc, for coins in the air. */
  arc: V3[] = [];

  /** Put the pen down somewhere. Heading in degrees: 0 is +z, 90 is +x. */
  start(x: number, y: number, z: number, heading: number, half = this.half): this {
    this.flush();
    this.p = [x, y, z];
    this.t = [Math.sin(heading * RAD), 0, Math.cos(heading * RAD)];
    this.n = UP;
    this.bank = 0;
    this.half = half;
    this.mark();
    return this;
  }
  set(o: Partial<Pick<Pen, "half" | "rail" | "paint" | "pace">>): this {
    Object.assign(this, o);
    return this;
  }
  get heading() {
    return Math.atan2(this.t[0], this.t[2]) / RAD;
  }
  get pitch() {
    return Math.asin(Math.max(-1, Math.min(1, this.t[1]))) / RAD;
  }
  private frame(): Frame {
    const r0 = cross(this.t, this.n), b = this.bank * RAD;
    const n = unit(add(mul(this.n, Math.cos(b)), r0, Math.sin(b)));
    return { p: this.p, t: this.t, n, r: cross(this.t, n), w: this.half };
  }
  private mark() {
    const f = this.frame(), last = this.nodes[this.nodes.length - 1];
    const d = last ? Math.hypot(...sub(f.p, last.p)) : 0;
    if (last && d < 0.05) return;
    if (!last) this.id = this.out.ribbons.push({ nodes: this.nodes, length: 0, solid: false }) - 1;
    this.nodes.push({ ...f, s: last ? last.s + d : 0, railL: this.rail === "both" || this.rail === "left", railR: this.rail === "both" || this.rail === "right", bend: 0, paint: this.paint, pace: this.pace });
  }
  /** Finish the ribbon that is being drawn. */
  flush(solid = false, more: Pick<Ribbon, "box" | "move"> = {}): this {
    const q = this.nodes;
    if (!q.length) return this;
    this.nodes = [];
    q.forEach((a, i) => {
      const b = q[Math.max(0, i - 1)]!, c = q[Math.min(q.length - 1, i + 1)]!;
      a.bend = -dot(a.t, mul(sub(c.n, b.n), 1 / Math.max(0.01, c.s - b.s)));
    });
    Object.assign(this.out.ribbons[this.id]!, { length: q[q.length - 1]!.s, solid }, more);
    return this;
  }

  /**
   * Draw `length` metres while turning: degrees per metre to the right and up. The width and the bank slide to their new values.
   */
  private run(length: number, yaw: number, lift: number, o: { bank?: number; half?: number; ease?: number; level?: boolean; side?: number } = {}) {
    const n = Math.max(1, Math.round(length / GAP)), d = length / n;
    const bank0 = this.bank, half0 = this.half, ease = Math.min(length * 0.5, o.ease ?? 26);
    for (let i = 1; i <= n; i++) {
      const before = this.t;
      if (yaw) {
        // Ordinary bends turn around the world's up, so a climbing spiral keeps its slope.
        const k = o.level === false ? this.n : UP;
        this.t = unit(turn(this.t, k, -yaw * d * RAD));
        this.n = unit(turn(this.n, k, -yaw * d * RAD));
      }
      if (lift) {
        const r = unit(cross(this.t, this.n));
        this.t = unit(turn(this.t, r, lift * d * RAD));
        this.n = unit(turn(this.n, r, lift * d * RAD));
      }
      this.n = unit(flat(this.n, this.t));
      let way = unit(add(before, this.t));
      const s = i * d;
      if (o.side) {
        // Loops drift sideways, slowly at both ends, so the way out is beside the way in.
        const r = cross(this.t, this.n), k = (o.side / length) * (1 - Math.cos((2 * Math.PI * (s - d / 2)) / length));
        way = add(way, r, k);
      }
      this.p = add(this.p, way, d);
      if (o.bank !== undefined) {
        const k = smooth(s / ease);
        this.bank = bank0 + (o.bank - bank0) * k;
      }
      if (o.half !== undefined) this.half = half0 + (o.half - half0) * smooth(s / Math.min(length, 24));
      this.mark();
    }
    if (o.bank !== undefined) this.bank = o.bank;
    if (o.half !== undefined) this.half = o.half;
  }

  straight(length: number, o: { half?: number; bank?: number } = {}): this {
    this.run(length, 0, 0, { bank: o.bank ?? 0, half: o.half });
    return this;
  }
  /** A bend, in degrees (+ is right). It leans into the turn by itself. */
  bendBy(deg: number, radius: number, o: { bank?: number; half?: number } = {}): this {
    const length = Math.abs(deg) * RAD * radius;
    const lean = o.bank ?? Math.min(32, 1500 / radius);
    this.run(length, Math.sign(deg) / radius / RAD, 0, { bank: Math.sign(deg) * lean, half: o.half });
    return this;
  }
  /** Change the slope, in degrees from the horizon, along a smooth curve. */
  slope(to: number, radius = 60): this {
    const by = to - this.pitch;
    if (Math.abs(by) < 0.01) return this;
    this.run(Math.abs(by) * RAD * radius, 0, Math.sign(by) / radius / RAD, { bank: 0 });
    return this;
  }
  /** All the way round. `side`: metres to the right between the way in and the way out. */
  loop(radius: number, side = this.half * 2 + 3): this {
    this.run(2 * Math.PI * radius, 0, 1 / radius / RAD, { side });
    this.n = UP;
    this.t = unit(v(this.t[0], 0, this.t[2]));
    return this;
  }
  /** A bend where the road stands up like a wall. */
  wall(deg: number, radius: number, lean = 68): this {
    const length = Math.abs(deg) * RAD * radius, yaw = Math.sign(deg) / radius / RAD;
    const mix = Math.min(length * 0.4, 46);
    this.run(mix, yaw, 0, { bank: Math.sign(deg) * lean, ease: mix });
    this.run(length - 2 * mix, yaw, 0, { bank: Math.sign(deg) * lean });
    this.run(mix, yaw, 0, { bank: Math.sign(deg) * 12, ease: mix });
    return this;
  }

  /**
   * The road stops here, and goes on where somebody who leaves at `speed` comes down. `down`: metres lower (+) or higher (-)
   * than the edge. The landing starts early and is long, so slower and faster jumps find it too.
   */
  jump(speed: number, down: number, o: { run?: number; half?: number; early?: number; tilt?: number; paint?: Paint } = {}): this {
    const vx = Math.hypot(this.t[0], this.t[2]) * speed, vy = this.t[1] * speed;
    const way = unit(v(this.t[0], 0, this.t[2]));
    const time = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * down))) / GRAVITY;
    const far = vx * time, fall = Math.atan2(GRAVITY * time - vy, vx) / RAD;
    const from = this.p, tilt = o.tilt ?? Math.max(0, fall - 14) * 0.62;
    this.arc = Array.from({ length: 9 }, (_, i) => {
      const q = (time * (i + 1)) / 10;
      return add(add(from, way, vx * q), UP, vy * q - (GRAVITY * q * q) / 2);
    });
    this.flush();
    const dir = unit(v(way[0] * Math.cos(tilt * RAD), -Math.sin(tilt * RAD), way[2] * Math.cos(tilt * RAD)));
    // Somebody a tenth slower must still come down on the road, not against its edge.
    const slow = 0.9 * speed, sx = (vx / speed) * slow, sy = (vy / speed) * slow;
    const over = (e: number) => {
      const x = far - e * Math.cos(tilt * RAD), q = x / sx;
      return sy * q - (GRAVITY * q * q) / 2 - (-down + e * Math.sin(tilt * RAD));
    };
    let early = o.early ?? 0;
    while (!o.early && early < far * 0.5 && over(early) < 0.5) early += 0.5;
    this.p = add(add(add(from, way, far), UP, -down), dir, -early);
    this.t = dir;
    this.n = unit(flat(UP, dir));
    this.bank = 0;
    if (o.half) this.half = o.half;
    const paint = this.paint;
    this.paint = o.paint ?? "land";
    this.mark();
    this.straight(early + (o.run ?? far * 0.45 + 24));
    this.paint = paint;
    return this;
  }

  /** A smooth road from here to another place and direction. Used to close circuits. */
  to(x: number, y: number, z: number, heading: number, o: { pull?: number; half?: number; lean?: number } = {}): this {
    const a = this.p, b: V3 = [x, y, z], t1: V3 = [Math.sin(heading * RAD), 0, Math.cos(heading * RAD)];
    const d = Math.hypot(...sub(b, a)), k = (o.pull ?? 1) * d;
    const at = (q: number): V3 => {
      const q2 = q * q, q3 = q2 * q;
      const h = [2 * q3 - 3 * q2 + 1, q3 - 2 * q2 + q, -2 * q3 + 3 * q2, q3 - q2];
      return add(add(add(mul(a, h[0]!), mul(this0, k * h[1]!)), mul(b, h[2]!)), mul(t1, k * h[3]!));
    };
    const this0 = this.t, half0 = this.half, half1 = o.half ?? half0, bank0 = this.bank;
    // Walk along the curve in even steps.
    const fine = Array.from({ length: 401 }, (_, i) => at(i / 400));
    const sum = [0];
    for (let i = 1; i <= 400; i++) sum.push(sum[i - 1]! + Math.hypot(...sub(fine[i]!, fine[i - 1]!)));
    const all = sum[400]!, n = Math.max(2, Math.round(all / GAP));
    const line: V3[] = [];
    for (let i = 0, j = 0; i <= n; i++) {
      const s = (all * i) / n;
      while (j < 399 && sum[j + 1]! < s) j++;
      line.push(lerp(fine[j]!, fine[j + 1]!, (s - sum[j]!) / Math.max(1e-6, sum[j + 1]! - sum[j]!)));
    }
    const way = (i: number) => (i <= 0 ? this0 : i >= n ? t1 : unit(sub(line[i + 1]!, line[i - 1]!)));
    const lean = (i: number) => {
      let sumBend = 0, c = 0;
      for (let q = -6; q <= 6; q++) {
        const e = way(Math.max(0, i + q - 1)), f = way(Math.min(n, i + q + 1));
        sumBend += Math.atan2(e[0] * f[2] - e[2] * f[0], e[0] * f[0] + e[2] * f[2]) / (2 * GAP);
        c++;
      }
      return Math.max(-32, Math.min(32, (sumBend / c) * 1500 * (o.lean ?? 1)));
    };
    for (let i = 1; i <= n; i++) {
      const q = i / n;
      this.p = line[i]!;
      this.t = way(i);
      this.n = unit(flat(UP, this.t));
      const edge = smooth((i * GAP) / 24) * smooth(((n - i) * GAP) / 24);
      this.bank = lean(i) * edge + bank0 * (1 - smooth((i * GAP) / 24));
      this.half = half0 + (half1 - half0) * smooth(q);
      this.mark();
    }
    this.bank = 0;
    this.half = half1;
    return this;
  }

  /* ---------------------------------------------------- things on the road */

  /** The frame `back` metres behind the pen. */
  behind(back: number): { f: Frame; s: number } {
    const end = this.nodes[this.nodes.length - 1]!, s = Math.max(0, end.s - back);
    return { f: frameAt(this.nodes, s), s };
  }
  gate(kind: Gate["kind"], back = 0): this {
    const { f, s } = this.behind(back);
    this.out.gates.push({ ...f, kind, s, ribbon: this.id });
    return this;
  }
  /** Turbo arrows: whoever drives over them leaves with at least this speed. */
  pad(speed: number, hold = 1.4, back = 0, u = 0): this {
    const { f, s } = this.behind(back);
    this.out.pads.push({ ...f, p: add(f.p, f.r, u), speed, hold, ribbon: this.id, s, u });
    return this;
  }
  coins(count: number, back: number, o: { u?: number; gap?: number; wave?: number } = {}): this {
    for (let i = 0; i < count; i++) {
      const { f } = this.behind(back - i * (o.gap ?? 5));
      const u = (o.u ?? 0) + (o.wave ? Math.sin(i * 0.9) * o.wave : 0);
      this.out.coins.push({ ...f, p: add(add(f.p, f.r, u), f.n, 1.1), kind: "coin" });
    }
    return this;
  }
  /** Coins along the last jump: they show the way through the air. */
  arcCoins(from = 1, to = 7): this {
    for (let i = from; i <= to; i++) this.out.coins.push({ p: add(this.arc[i]!, UP, 1), t: this.t, n: UP, r: cross(this.t, UP), w: 1, kind: "coin" });
    return this;
  }
  /** A hidden golden marigold. */
  marigold(back: number, u = 0, h = 1.2): this {
    const { f } = this.behind(back);
    this.out.coins.push({ ...f, p: add(add(f.p, f.r, u), f.n, h), kind: "marigold" });
    return this;
  }
  obstacle(kind: Moving["kind"], back: number, o: { reach?: number; rate?: number; phase?: number; r?: number } = {}): this {
    const { f } = this.behind(back);
    this.out.moving.push({ kind, at: f, reach: o.reach ?? (kind === "spinner" ? 5 : this.half - 2), rate: o.rate ?? 1, phase: o.phase ?? 0, r: o.r ?? (kind === "hammer" ? 1.3 : kind === "slider" ? 1.25 : 0.45) });
    return this;
  }
  /** Draw something apart from the main road, then go on where you were. */
  aside(draw: (pen: Pen) => void): this {
    const { nodes, id, p, t, n, bank, half, rail, paint, pace } = this;
    this.nodes = [];
    draw(this);
    this.flush();
    return Object.assign(this, { nodes, id, p, t, n, bank, half, rail, paint, pace });
  }
  done(): Layout {
    this.flush();
    return this.out;
  }
}
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** The cross-section at any distance along a line of nodes. */
export function frameAt(nodes: readonly Node[], s: number): Frame & { pace: number; bend: number } {
  let a = 0, b = nodes.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (nodes[m]!.s <= s) a = m;
    else b = m;
  }
  const A = nodes[a]!, B = nodes[b]!, t = Math.max(0, Math.min(1, (s - A.s) / Math.max(1e-6, B.s - A.s)));
  const n = unit(lerp(A.n, B.n, t)), d = unit(flat(lerp(A.t, B.t, t), n));
  return { p: lerp(A.p, B.p, t), t: d, n, r: cross(d, n), w: A.w + (B.w - A.w) * t, pace: A.pace, bend: A.bend + (B.bend - A.bend) * t };
}

/* ------------------------------------------------------------- finding roads */

const CELL = 12;
const key = (x: number, y: number, z: number) => ((Math.floor(x / CELL) + 1024) * 2048 + (Math.floor(z / CELL) + 1024)) * 512 + (Math.floor(y / CELL) + 128);

export interface Under extends Spot {
  n: V3;
  t: V3;
  r: V3;
  w: number;
  bend: number;
  railL: boolean;
  railR: boolean;
}

export class SkyWorld {
  private readonly grid = new Map<number, number[]>();
  /** Sliding platforms are not in the grid: there are only a few, so they are simply tried one by one. */
  private readonly sliding: number[] = [];
  /** Game time, for the sliding platforms. */
  time = 0;
  readonly lowest: number;

  constructor(readonly layout: Layout) {
    let low = 1e9;
    layout.ribbons.forEach((rib, k) => {
      if (rib.move) return void this.sliding.push(k);
      for (let i = 0; i < rib.nodes.length - 1; i++) {
        const a = rib.nodes[i]!, b = rib.nodes[i + 1]!, id = k * 65536 + i, seen = new Set<number>();
        low = Math.min(low, a.p[1]);
        const side = Math.ceil((a.w + 2) / 5);
        for (const q of [a, b]) for (let u = -side; u <= side; u++) for (const h of [-3, 1, 5, 9]) {
          const p = add(add(q.p, q.r, (u / side) * (q.w + 2)), q.n, h);
          seen.add(key(p[0], p[1], p[2]));
        }
        for (const c of seen) {
          const list = this.grid.get(c);
          if (list) list.push(id);
          else this.grid.set(c, [id]);
        }
      }
    });
    this.lowest = low;
  }

  /** Calls back for every road near this point: also when it is a little outside the edge, above or below. */
  near(p: V3, each: (u: Under) => void) {
    for (const id of this.grid.get(key(p[0], p[1], p[2])) ?? []) this.piece(id, p, each);
    for (const k of this.sliding) {
      const rib = this.layout.ribbons[k]!, q = sub(p, shifted(rib.move!, this.time).at), a = rib.nodes[0]!, reach = rib.length + a.w + 4;
      if (Math.abs(q[0] - a.p[0]) > reach || Math.abs(q[2] - a.p[2]) > reach || Math.abs(q[1] - a.p[1]) > 24) continue;
      for (let i = 0; i < rib.nodes.length - 1; i++) this.piece(k * 65536 + i, q, each);
    }
  }
  /** How fast the ground under a ribbon moves. */
  speedOf(ribbon: number): V3 | null {
    const m = this.layout.ribbons[ribbon]!.move;
    return m ? shifted(m, this.time).v : null;
  }
  private piece(id: number, p: V3, each: (u: Under) => void) {
    {
      const rib = this.layout.ribbons[id >> 16]!, i = id & 65535, a = rib.nodes[i]!, b = rib.nodes[i + 1]!;
      // Each piece owns the space between the planes of its two cross-sections.
      const f0 = (p[0] - a.p[0]) * a.t[0] + (p[1] - a.p[1]) * a.t[1] + (p[2] - a.p[2]) * a.t[2];
      if (f0 < -1e-6) return;
      const f1 = (p[0] - b.p[0]) * b.t[0] + (p[1] - b.p[1]) * b.t[1] + (p[2] - b.p[2]) * b.t[2];
      if (f1 > 1e-6) return;
      const k = f0 - f1 > 1e-9 ? f0 / (f0 - f1) : 0;
      const c = lerp(a.p, b.p, k), n = unit(lerp(a.n, b.n, k)), t = unit(flat(lerp(a.t, b.t, k), n)), r = cross(t, n), d = sub(p, c);
      each({ ribbon: id >> 16, s: a.s + (b.s - a.s) * k, u: dot(d, r), h: dot(d, n), n, t, r, w: a.w + (b.w - a.w) * k, bend: a.bend + (b.bend - a.bend) * k, railL: a.railL, railR: a.railR });
    }
  }

  /** The road the wheels stand on: the highest one within reach. */
  under(p: V3, up: number, down: number): Under | null {
    let best: Under | null = null;
    this.near(p, (q) => {
      if (q.h < -up || q.h > down || Math.abs(q.u) > q.w + 0.35) return;
      if (!best || q.h < best.h) best = q;
    });
    return best;
  }
  /** Is there another road beyond this edge? Then it has no barrier there. */
  open(p: V3, except: number): boolean {
    let yes = false;
    this.near(p, (q) => {
      if (q.ribbon !== except && Math.abs(q.h) < 1 && Math.abs(q.u) < q.w) yes = true;
    });
    return yes;
  }
  at(ribbon: number, s: number, u = 0): Frame {
    const f = frameAt(this.layout.ribbons[ribbon]!.nodes, s);
    return { ...f, p: add(f.p, f.r, u) };
  }
}
