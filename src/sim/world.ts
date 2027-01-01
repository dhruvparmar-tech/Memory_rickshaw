/** Answers two questions for anything that moves: "how high is the ground here?" and "am I inside a wall?" */
import { inTown, LAND, type Land } from "./land";
import { BLOCK_HEIGHT, GATE_HALF, LAKE_X, OPENINGS, SIDEWALK, type Block, type BoxCollider, type CircleCollider, type CityPlan, type GroundKind } from "./plan";

const CELL = 12;
const key = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);

export interface Hit {
  hit: boolean;
  x: number;
  z: number;
  /** Direction pointing away from the thing that was hit. */
  nx: number;
  nz: number;
}

export class World {
  private readonly boxGrid = new Map<number, BoxCollider[]>();
  private readonly circleGrid = new Map<number, CircleCollider[]>();

  /** The three gates: closed when there is no country outside, in races, and while a memory fills the city. */
  private bars: BoxCollider[] = [];
  shut(on: boolean) {
    this.bars = on || !this.land ? OPENINGS.map((o) => (o.axis === "x" ? { x0: o.x - GATE_HALF, x1: o.x + GATE_HALF, z0: o.z - 0.7, z1: o.z + 0.7, y0: -2, y1: 4 } : { x0: o.x - 0.7, x1: o.x + 0.7, z0: o.z - GATE_HALF, z1: o.z + GATE_HALF, y0: -2, y1: 4 })) : [];
  }
  get closed() {
    return this.bars.length > 0;
  }
  /** How wet the streets are, 0 to 1: everybody has less grip and longer brakes. */
  wet = 0;
  /** Things that only stand there sometimes, like toy blocks or a lighthouse. */
  extras: CircleCollider[] = [];
  /** Barriers that close streets during a race. */
  fences: BoxCollider[] = [];

  /** `land`: the country outside the gates. Without it the world ends at the last houses. */
  constructor(readonly plan: CityPlan, readonly land: Land | null = null) {
    this.shut(!land);
    for (const b of land ? [...plan.boxes, ...land.boxes] : plan.boxes) {
      for (let cx = Math.floor((b.x0 - 2) / CELL); cx <= Math.floor((b.x1 + 2) / CELL); cx++)
        for (let cz = Math.floor((b.z0 - 2) / CELL); cz <= Math.floor((b.z1 + 2) / CELL); cz++) push(this.boxGrid, key(cx, cz), b);
    }
    for (const c of land ? [...plan.circles, ...land.circles] : plan.circles) {
      const m = c.r + 2;
      for (let cx = Math.floor((c.x - m) / CELL); cx <= Math.floor((c.x + m) / CELL); cx++)
        for (let cz = Math.floor((c.z - m) / CELL); cz <= Math.floor((c.z + m) / CELL); cz++) push(this.circleGrid, key(cx, cz), c);
    }
  }

  blockAt(x: number, z: number): Block | null {
    for (const b of this.plan.blocks) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return b;
    return null;
  }

  /** Highest surface the wheels can reach from height y. */
  groundHeight(x: number, z: number, y: number): number {
    if (this.land && !inTown(x, z)) return z > -214 && z < 219 && x >= 209 ? this.shore(x, z) : this.land.ground(x, z, y);
    const reach = y + 0.9;
    let h = x > LAKE_X ? -99 : this.blockAt(x, z) ? BLOCK_HEIGHT : 0;
    for (const s of this.plan.surfaces) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const t = s.axis === "x" ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0);
      const sh = s.h0 + (s.h1 - s.h0) * t;
      if (sh > h && sh <= reach) h = sh;
    }
    for (const m of this.plan.mounds) {
      const d = Math.hypot(x - m.x, z - m.z) / m.r;
      if (d < 1) h = Math.max(h, BLOCK_HEIGHT + m.h * moundShape(d));
    }
    return h;
  }

  /** The steps down to the water, in front of the city. */
  private shore(x: number, z: number): number {
    const s = this.plan.surfaces.find((q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
    return s ? s.h0 + ((s.h1 - s.h0) * (x - s.x0)) / (s.x1 - s.x0) : -99;
  }

  groundKind(x: number, z: number, y: number): GroundKind {
    if (this.land && !inTown(x, z) && x < 209) return this.land.kind(x, z);
    for (const s of this.plan.surfaces) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const t = s.axis === "x" ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0);
      if (Math.abs(s.h0 + (s.h1 - s.h0) * t - y) < 0.5) return s.kind;
    }
    const b = this.blockAt(x, z);
    if (!b) return "road";
    const edge = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z);
    if (edge < SIDEWALK) return "paved";
    if (b.kind === "park") return "grass";
    if (b.kind === "yard") return "dirt";
    if (b.kind === "homes" && edge > SIDEWALK + 12) return "dirt";
    return "paved";
  }

  /** Push a circle out of every wall it touches. Mutates and returns `out`. */
  resolve(x: number, z: number, r: number, y: number, out: Hit): Hit {
    out.hit = false;
    out.x = x;
    out.z = z;
    out.nx = 0;
    out.nz = 0;
    for (let pass = 0; pass < 2; pass++) {
      const k = key(Math.floor(out.x / CELL), Math.floor(out.z / CELL));
      for (const b of this.fences.length || this.bars.length ? [...(this.boxGrid.get(k) ?? []), ...this.fences, ...this.bars] : (this.boxGrid.get(k) ?? [])) {
        if (y >= b.y1 - 0.05 || y + 1.9 <= b.y0) continue;
        const px = Math.max(b.x0, Math.min(out.x, b.x1));
        const pz = Math.max(b.z0, Math.min(out.z, b.z1));
        const dx = out.x - px;
        const dz = out.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          apply(out, dx / d, dz / d, r - d);
        } else {
          // The centre is inside the wall: leave by the nearest side.
          const l = out.x - b.x0;
          const rr = b.x1 - out.x;
          const t = out.z - b.z0;
          const bb = b.z1 - out.z;
          const m = Math.min(l, rr, t, bb);
          if (m === l) apply(out, -1, 0, l + r);
          else if (m === rr) apply(out, 1, 0, rr + r);
          else if (m === t) apply(out, 0, -1, t + r);
          else apply(out, 0, 1, bb + r);
        }
      }
      for (const c of this.extras.length ? [...(this.circleGrid.get(k) ?? []), ...this.extras] : (this.circleGrid.get(k) ?? [])) {
        if (y >= c.y1 - 0.05 || y + 1.9 <= c.y0) continue;
        const dx = out.x - c.x;
        const dz = out.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d >= r + c.r) continue;
        if (d > 1e-5) apply(out, dx / d, dz / d, r + c.r - d);
        else apply(out, 1, 0, r + c.r);
      }
    }
    if (this.land && !inTown(out.x, out.z)) {
      // Hills that are too steep push you back, and so does the edge of the map.
      const s = this.land.steep(out.x, out.z);
      if (s) apply(out, s.nx, s.nz, Math.min(0.5, 0.06 + s.k * 0.5));
      if (out.x < LAND.x0 + 24) apply(out, 1, 0, LAND.x0 + 24 - out.x);
      if (out.z < LAND.z0 + 24) apply(out, 0, 1, LAND.z0 + 24 - out.z);
      if (out.z > LAND.z1 - 24) apply(out, 0, -1, out.z - LAND.z1 + 24);
    }
    const n = Math.hypot(out.nx, out.nz);
    if (n > 1e-6) {
      out.nx /= n;
      out.nz /= n;
    }
    return out;
  }

  /** How far a sight line gets before a wall blocks it (0..1). Used by the camera. */
  sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, pad: number): number {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len / 0.5));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const z = z0 + (z1 - z0) * t;
      for (const b of this.boxGrid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
        if (y > b.y1 || y < b.y0 || b.y1 - b.y0 < 3.5) continue;
        if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return Math.max(0, (i - 1) / steps);
      }
    }
    return 1;
  }
}

export function moundShape(d: number): number {
  const c = Math.cos((d * Math.PI) / 2);
  return c * c;
}

function apply(out: Hit, nx: number, nz: number, depth: number) {
  out.hit = true;
  out.x += nx * depth;
  out.z += nz * depth;
  out.nx += nx * depth;
  out.nz += nz * depth;
}

function push<T>(m: Map<number, T[]>, k: number, v: T) {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
}
