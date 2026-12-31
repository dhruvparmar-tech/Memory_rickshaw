/** Traffic that keeps left (this is India), cows that go where they like, and people on the footpath. */
import { HALF_X, HALF_Z, LANE_X, LANE_Z, ROAD_X, ROAD_Z, type CityPlan } from "./plan";
import { Rng } from "./rng";
import { clamp, wrap } from "./rickshaw";

export type VehicleKind = "car" | "auto" | "scooter" | "bus" | "truck";
export const VEHICLES: Record<VehicleKind, { length: number; radius: number; speed: number; mass: number }> = {
  car: { length: 3.8, radius: 0.95, speed: 9, mass: 1 },
  auto: { length: 2.7, radius: 0.85, speed: 7.5, mass: 0.6 },
  scooter: { length: 1.8, radius: 0.5, speed: 9.5, mass: 0.25 },
  bus: { length: 8.2, radius: 1.3, speed: 7, mass: 4 },
  truck: { length: 6.2, radius: 1.2, speed: 6.5, mass: 3 },
};

interface Path {
  x0: number; z0: number; cx: number; cz: number; x1: number; z1: number;
  curve: boolean;
  len: number;
}
export interface Vehicle {
  kind: VehicleKind;
  tint: number;
  x: number; y: number; z: number; heading: number;
  speed: number;
  /** Knocked out of its lane by the player; springs back. */
  ox: number; oz: number; ovx: number; ovz: number; spin: number; ospin: number;
  path: Path;
  s: number;
  i: number; j: number; di: number; dj: number;
  next: [number, number];
  stuck: number;
  hurry: number;
}
export interface Cow {
  x: number; z: number; heading: number;
  tx: number; tz: number;
  homeX: number; homeZ: number;
  offX: number; offZ: number;
  state: "stand" | "walk";
  timer: number;
  walk: number;
  tint: number;
}
export interface Person {
  block: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  x: number; y: number; z: number; heading: number;
  vy: number;
  walk: number;
  tint: number;
  tall: number;
}

const HEAD = (dx: number, dz: number) => Math.atan2(dx, dz);

export class Traffic {
  vehicles: Vehicle[] = [];
  cows: Cow[] = [];
  people: Person[] = [];
  private readonly rng = new Rng(77);

  constructor(private readonly plan: CityPlan, count: number, people: number) {
    const kinds: VehicleKind[] = ["car", "auto", "scooter", "car", "auto", "scooter", "bus", "car", "auto", "truck"];
    for (let n = 0; n < count; n++) this.vehicles.push(this.spawn(kinds[n % kinds.length]!));
    const spots: [number, number, number, number][] = [
      [-45, 8, -53.6, 8], [45, -84, 53.6, -84], [-88, -45, -88, -53.6], [6, -45, 6, -53.6],
      [-130, 86, -136.2, 86], [110, 0, 116.2, 0], [150, 125, 150, 131.2], [45, 158, 53.6, 158],
    ];
    for (const [x, z, ox, oz] of spots) {
      this.cows.push({ x, z, heading: this.rng.range(0, 6), tx: x, tz: z, homeX: x, homeZ: z, offX: ox, offZ: oz, state: "stand", timer: this.rng.range(8, 30), walk: 0, tint: this.rng.int(0, 2) });
    }
    for (let n = 0; n < people; n++) {
      this.people.push({
        block: this.rng.int(0, plan.blocks.length - 1), s: this.rng.range(0, 260), dir: this.rng.chance(0.5) ? 1 : -1,
        speed: this.rng.range(0.9, 1.6), x: 0, y: 0, z: 0, heading: 0, vy: 0, walk: this.rng.range(0, 6), tint: this.rng.int(0, 7), tall: this.rng.range(0.88, 1.08),
      });
    }
  }

  /** Close the streets for a race, or open them again. People stay on the footpaths and watch. */
  clear(on: boolean) {
    if (on && !this.away) {
      this.away = [this.vehicles, this.cows];
      this.vehicles = [];
      this.cows = [];
    } else if (!on && this.away) {
      [this.vehicles, this.cows] = this.away;
      this.away = null;
    }
  }
  private away: [Vehicle[], Cow[]] | null = null;

  step(dt: number, player: { x: number; y: number; z: number; speed: number }) {
    for (const v of this.vehicles) this.stepVehicle(v, dt, player);
    for (const c of this.cows) this.stepCow(c, dt, player);
    for (const p of this.people) this.stepPerson(p, dt, player);
  }

  /** The horn: traffic ahead hurries up, cows slowly agree to move. Returns how many cows heard it. */
  honk(x: number, z: number, heading: number): number {
    for (const v of this.vehicles) {
      const dx = v.x - x;
      const dz = v.z - z;
      if (Math.hypot(dx, dz) < 22 && dx * Math.sin(heading) + dz * Math.cos(heading) > 0) v.hurry = 3;
    }
    let cows = 0;
    for (const c of this.cows) {
      if (Math.hypot(c.x - x, c.z - z) > 17) continue;
      cows++;
      if (c.state === "walk") continue;
      const home = Math.hypot(c.x - c.homeX, c.z - c.homeZ) < 1.5;
      this.sendCow(c, home);
    }
    return cows;
  }

  private sendCow(c: Cow, away: boolean) {
    c.tx = away ? c.offX : c.homeX;
    c.tz = away ? c.offZ : c.homeZ;
    c.state = "walk";
  }

  /* ---------------------------------------------------------------- vehicles */

  private spawn(kind: VehicleKind): Vehicle {
    const { rng } = this;
    for (;;) {
      const i = rng.int(0, 5);
      const j = rng.int(0, 5);
      const [di, dj] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]] as const);
      if (!inside(i + di, j + dj)) continue;
      const path = lane(i, j, di, dj);
      const s = rng.range(0, path.len * 0.9);
      const v: Vehicle = {
        kind, tint: rng.int(0, 7), x: 0, y: 0, z: 0, heading: 0, speed: VEHICLES[kind].speed,
        ox: 0, oz: 0, ovx: 0, ovz: 0, spin: 0, ospin: 0, path, s, i: i + di, j: j + dj, di, dj, next: [0, 0], stuck: 0, hurry: 0,
      };
      v.next = this.choose(v);
      follow(v);
      if (Math.hypot(v.x + 41, v.z + 34) < 24) continue;
      if (this.vehicles.some((o) => Math.hypot(o.x - v.x, o.z - v.z) < 12)) continue;
      return v;
    }
  }

  private choose(v: Vehicle): [number, number] {
    const options = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]).filter(
      ([a, b]) => inside(v.i + a, v.j + b) && !(a === -v.di && b === -v.dj),
    );
    return this.rng.pick(options);
  }

  private stepVehicle(v: Vehicle, dt: number, player: { x: number; y: number; z: number; speed: number }) {
    const spec = VEHICLES[v.kind];
    const sin = Math.sin(v.heading);
    const cos = Math.cos(v.heading);
    let gap = 99;
    const look = (x: number, z: number, size: number, heading?: number) => {
      const dx = x - v.x;
      const dz = z - v.z;
      const along = dx * sin + dz * cos;
      if (along <= 0 || along > 20) return;
      const side = Math.abs(dx * cos - dz * sin);
      if (side > spec.radius + size * 0.8 + 0.35) return;
      // Vehicles coming the other way are in their own lane.
      if (heading !== undefined && Math.cos(heading - v.heading) < -0.5) return;
      gap = Math.min(gap, along - spec.length / 2 - size);
    };
    if (v.stuck < 5) for (const o of this.vehicles) if (o !== v) look(o.x, o.z, VEHICLES[o.kind].length / 2, o.heading);
    for (const c of this.cows) look(c.x, c.z, 1);
    if (player.y < 3) look(player.x, player.z, 1.5);

    const cruise = spec.speed * (v.path.curve ? 0.6 : 1) * (v.hurry > 0 ? 1.45 : 1);
    const target = gap < 1.2 ? 0 : Math.min(cruise, (gap - 1.2) * 1.3);
    v.speed += clamp(target - v.speed, -16 * dt, 5 * dt);
    v.speed = Math.max(0, v.speed);
    v.stuck = v.speed < 0.3 ? v.stuck + dt : v.stuck > 5 ? (v.stuck + dt > 8 ? 0 : v.stuck + dt) : 0;
    v.hurry = Math.max(0, v.hurry - dt);

    v.s += v.speed * dt;
    while (v.s >= v.path.len) {
      v.s -= v.path.len;
      if (!v.path.curve) {
        const [ni, nj] = v.next;
        const after = lane(v.i, v.j, ni, nj);
        v.path = turn(v.path, after, v.di === ni && v.dj === nj);
        v.di = ni;
        v.dj = nj;
      } else {
        v.path = lane(v.i, v.j, v.di, v.dj);
        v.i += v.di;
        v.j += v.dj;
        v.next = this.choose(v);
      }
    }
    // Spring back into the lane after a bump.
    const k = 14;
    const d = 5;
    v.ovx += (-k * v.ox - d * v.ovx) * dt;
    v.ovz += (-k * v.oz - d * v.ovz) * dt;
    v.ospin += (-30 * v.spin - 7 * v.ospin) * dt;
    v.ox += v.ovx * dt;
    v.oz += v.ovz * dt;
    v.spin += v.ospin * dt;
    follow(v);
  }

  bump(v: Vehicle, nx: number, nz: number, force: number, spin: number) {
    const m = VEHICLES[v.kind].mass;
    v.ovx += (nx * force * 0.9) / (0.6 + m);
    v.ovz += (nz * force * 0.9) / (0.6 + m);
    v.ospin += clamp((spin * force) / (0.6 + m), -4, 4);
    v.speed *= 0.3;
  }

  /* -------------------------------------------------------------------- cows */

  private stepCow(c: Cow, dt: number, player: { x: number; z: number }) {
    if (c.state === "walk") {
      const dx = c.tx - c.x;
      const dz = c.tz - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.2) {
        c.state = "stand";
        c.timer = this.rng.range(18, 45);
        return;
      }
      const want = HEAD(dx, dz);
      c.heading = wrap(c.heading + clamp(wrap(want - c.heading), -2.4 * dt, 2.4 * dt));
      if (Math.abs(wrap(want - c.heading)) < 0.9) {
        const sp = Math.min(d / dt, 2.1);
        c.x += (dx / d) * sp * dt;
        c.z += (dz / d) * sp * dt;
      }
      c.walk += dt * 7;
      return;
    }
    c.timer -= dt;
    // Only wander while the player is far enough away not to be surprised by it.
    if (c.timer < 0 && Math.hypot(player.x - c.x, player.z - c.z) > 45) this.sendCow(c, Math.hypot(c.x - c.homeX, c.z - c.homeZ) < 1.5);
  }

  /* ------------------------------------------------------------------ people */

  private stepPerson(p: Person, dt: number, player: { x: number; y: number; z: number; speed: number }) {
    p.s += p.speed * p.dir * dt;
    p.walk += dt * p.speed * 6;
    const b = this.plan.blocks[p.block]!;
    const m = 1.35;
    const w = b.x1 - b.x0 - 2 * m;
    const h = b.z1 - b.z0 - 2 * m;
    const total = 2 * (w + h);
    let s = ((p.s % total) + total) % total;
    let dx = 0;
    let dz = 0;
    if (s < w) { p.x = b.x0 + m + s; p.z = b.z0 + m; dx = 1; }
    else if ((s -= w) < h) { p.x = b.x1 - m; p.z = b.z0 + m + s; dz = 1; }
    else if ((s -= h) < w) { p.x = b.x1 - m - s; p.z = b.z1 - m; dx = -1; }
    else { s -= w; p.x = b.x0 + m; p.z = b.z1 - m - s; dz = -1; }
    p.heading = HEAD(dx * p.dir, dz * p.dir);
    // Nobody ever gets hurt: people jump well clear of a speeding rickshaw.
    const near = Math.hypot(player.x - p.x, player.z - p.z);
    if (p.y <= 0 && p.vy <= 0 && near < 2.2 + player.speed * 0.2 && player.speed > 3.5 && player.y < 2) p.vy = 9.5;
    if (p.vy !== 0 || p.y > 0) {
      p.vy -= 20 * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
      }
    }
  }
}

function inside(i: number, j: number) {
  return i >= 0 && i < 6 && j >= 0 && j < 6;
}

/** The left-hand lane from one crossing to the next. */
function lane(i: number, j: number, di: number, dj: number): Path {
  const fx = ROAD_X[i]!;
  const fz = ROAD_Z[j]!;
  if (di !== 0) {
    const z = fz - di * LANE_Z[j]!;
    const x0 = fx + di * (HALF_X[i]! + 0.5);
    const x1 = ROAD_X[i + di]! - di * (HALF_X[i + di]! + 0.5);
    return { x0, z0: z, cx: 0, cz: 0, x1, z1: z, curve: false, len: Math.abs(x1 - x0) };
  }
  const x = fx + dj * LANE_X[i]!;
  const z0 = fz + dj * (HALF_Z[j]! + 0.5);
  const z1 = ROAD_Z[j + dj]! - dj * (HALF_Z[j + dj]! + 0.5);
  return { x0: x, z0, cx: 0, cz: 0, x1: x, z1, curve: false, len: Math.abs(z1 - z0) };
}

function turn(a: Path, b: Path, straight: boolean): Path {
  const alongX = a.z0 === a.z1;
  const cx = straight ? (a.x1 + b.x0) / 2 : alongX ? b.x0 : a.x1;
  const cz = straight ? (a.z1 + b.z0) / 2 : alongX ? a.z1 : b.z0;
  const chord = Math.hypot(b.x0 - a.x1, b.z0 - a.z1);
  const legs = Math.hypot(cx - a.x1, cz - a.z1) + Math.hypot(b.x0 - cx, b.z0 - cz);
  return { x0: a.x1, z0: a.z1, cx, cz, x1: b.x0, z1: b.z0, curve: true, len: Math.max(0.5, (chord * 2 + legs) / 3) };
}

function follow(v: Vehicle) {
  const p = v.path;
  const t = clamp(v.s / p.len, 0, 1);
  let x: number;
  let z: number;
  let dx: number;
  let dz: number;
  if (p.curve) {
    const u = 1 - t;
    x = u * u * p.x0 + 2 * u * t * p.cx + t * t * p.x1;
    z = u * u * p.z0 + 2 * u * t * p.cz + t * t * p.z1;
    dx = 2 * u * (p.cx - p.x0) + 2 * t * (p.x1 - p.cx);
    dz = 2 * u * (p.cz - p.z0) + 2 * t * (p.z1 - p.cz);
  } else {
    x = p.x0 + (p.x1 - p.x0) * t;
    z = p.z0 + (p.z1 - p.z0) * t;
    dx = p.x1 - p.x0;
    dz = p.z1 - p.z0;
  }
  v.x = x + v.ox;
  v.z = z + v.oz;
  if (dx || dz) v.heading = HEAD(dx, dz) + v.spin;
}
