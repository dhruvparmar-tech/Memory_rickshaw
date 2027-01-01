/**
 * The land outside the city walls: hills, roads and eight districts, as pure data. The wheels and the picture both read the
 * same height map, so what you see is what you drive on. Units are metres, like in plan.ts.
 */
import { hillHeight } from "./hills";
import type { BoxCollider, CircleCollider, GroundKind } from "./plan";
import { Rng } from "./rng";
import type { Stop } from "./rides";

/** The whole map. The lake closes the east side. */
export const LAND = { x0: -906, x1: 330, z0: -804, z1: 804, cell: 6 } as const;
/** Everything inside this frame belongs to the city plan. */
export const TOWN = { x0: -221.6, x1: 209, z0: -213.6, z1: 218.6 } as const;
/** Openings in the ring of houses: middle, and which way is out. */
export const GATES = [
  { name: "Delhi Gate", x: 45, z: -206, out: "n" }, { name: "Gaon Gate", x: -213, z: -45, out: "w" }, { name: "Naya Gate", x: -45, z: 211, out: "s" },
] as const;
export const inTown = (x: number, z: number) => x > TOWN.x0 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1;

export type DistrictId = "centre" | "market" | "homes" | "village" | "highway" | "mountain" | "beach" | "industry" | "railway" | "roofs" | "business" | "fields";
export interface District { id: DistrictId; name: string; about: string; x: number; z: number; r: number; /** Where you arrive when you travel there. */ at: readonly [x: number, z: number, heading: number] }
export const DISTRICTS: readonly District[] = [
  { id: "centre", name: "Ghanta Ghar", about: "The old heart of the city", x: 0, z: 0, r: 60, at: [-45, 0, 0] },
  { id: "market", name: "Spice Bazaar", about: "Narrow lanes, loud prices", x: -3, z: -82, r: 48, at: [-45, -82, 0] },
  { id: "homes", name: "Lotus Colony", about: "Quiet streets and courtyards", x: 150, z: -155, r: 48, at: [110, -155, 0] },
  { id: "railway", name: "Railway Crossing", about: "The gate is closed. It is always closed.", x: 45, z: -262, r: 30, at: [41, -232, Math.PI] },
  { id: "highway", name: "National Highway", about: "Trucks, dhabas and a long straight road", x: -250, z: -334, r: 110, at: [-200, -330, -Math.PI / 2] },
  { id: "industry", name: "Mill Area", about: "Chimneys, sheds and shortcuts", x: 62, z: -440, r: 88, at: [45, -372, Math.PI] },
  { id: "village", name: "Rampur Village", about: "Mud walls, a pond and a big banyan", x: -440, z: -60, r: 84, at: [-372, -48, -Math.PI / 2] },
  { id: "fields", name: "Mustard Fields", about: "Yellow as far as you can see", x: -640, z: 70, r: 130, at: [-560, 30, -Math.PI / 2] },
  { id: "mountain", name: "Temple Hill", about: "Hairpins all the way to the top", x: -742, z: -560, r: 90, at: [-700, -455, 2.6] },
  { id: "business", name: "Naya Shahar", about: "Glass towers and very important meetings", x: -10, z: 340, r: 112, at: [-45, 262, 0] },
  { id: "roofs", name: "Skyline Square", about: "Ramps lead up to the first roofs", x: 86, z: 440, r: 56, at: [60, 400, 0] },
  { id: "beach", name: "Marine Drive", about: "Palms, corn on the cob and the evening sun", x: 190, z: 560, r: 150, at: [186, 470, 0] },
];

export type RoadKind = "highway" | "street" | "track" | "beach" | "hill";
export interface RoadSpot { x: number; y: number; z: number; /** Half width. */ w: number; tx: number; tz: number; s: number }
export interface Road { kind: RoadKind; half: number; spots: RoadSpot[]; length: number }
const LINES: readonly { kind: RoadKind; half: number; by: readonly (readonly [number, number])[] }[] = [
  // From Delhi Gate over the railway to the highway and the mills.
  { kind: "street", half: 6.5, by: [[45, -196], [45, -230], [45, -262], [45, -300], [45, -330], [45, -380]] },
  { kind: "highway", half: 9, by: [[176, -336], [100, -331], [0, -330], [-120, -330], [-240, -334], [-360, -330], [-480, -318], [-590, -322], [-650, -350]] },
  { kind: "street", half: 5.5, by: [[45, -380], [45, -430], [30, -480], [70, -512], [124, -500], [136, -440], [118, -388], [80, -372], [45, -380]] },
  // From Gaon Gate to the village, the fields and round to the highway.
  { kind: "track", half: 5, by: [[-206, -45], [-250, -45], [-310, -38], [-372, -48], [-440, -24], [-510, -6], [-570, 28], [-650, 20], [-716, 70], [-690, 150], [-600, 170], [-520, 130], [-500, 60], [-510, -6]] },
  { kind: "track", half: 5, by: [[-372, -48], [-400, -110], [-470, -130], [-540, -160], [-580, -230], [-590, -322]] },
  // Up the hill, in hairpins.
  { kind: "hill", half: 5, by: [[-650, -350], [-700, -380], [-742, -420], [-720, -462], [-660, -476], [-640, -510], [-680, -540], [-744, -520], [-790, -546], [-772, -600], [-730, -604]] },
  // From Naya Gate through the new town, and along the sea.
  { kind: "street", half: 7, by: [[-45, 202], [-45, 240], [-45, 290], [-45, 340], [-45, 410], [-10, 440], [50, 440], [110, 430], [124, 380], [122, 310], [90, 282], [20, 290], [-45, 290]] },
  { kind: "street", half: 6, by: [[-45, 340], [20, 345], [70, 350], [122, 345]] },
  { kind: "beach", half: 7, by: [[122, 345], [160, 372], [184, 420], [187, 500], [184, 590], [186, 680], [176, 752]] },
  // The long way round through the countryside.
  { kind: "track", half: 5, by: [[-45, 410], [-110, 430], [-190, 400], [-270, 350], [-350, 300], [-430, 250], [-500, 190], [-520, 130]] },
];
/** Flat places: middle, half size, height, and how wide the slope around it is. */
const FLAT: readonly { x: number; z: number; w: number; d: number; y: number; edge: number }[] = [
  { x: 45, z: -262, w: 200, d: 22, y: 0, edge: 30 }, { x: 72, z: -440, w: 100, d: 92, y: 1, edge: 46 }, { x: -440, z: -60, w: 96, d: 82, y: 2, edge: 50 }, { x: -620, z: 80, w: 130, d: 110, y: 4, edge: 80 },
  { x: 32, z: 356, w: 150, d: 118, y: 0, edge: 46 }, { x: 176, z: 560, w: 44, d: 210, y: 0.4, edge: 44 }, { x: -230, z: -334, w: 420, d: 22, y: 1, edge: 46 }, { x: -744, z: -600, w: 34, d: 26, y: 96, edge: 40 },
  { x: 45, z: -222, w: 40, d: 20, y: 0, edge: 24 }, { x: -240, z: -45, w: 40, d: 18, y: 0, edge: 26 }, { x: -45, z: 232, w: 40, d: 24, y: 0, edge: 24 },
];

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Hills as nature made them; far outside they go down to the plain. */
function wild(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let h = r < 785 ? hillHeight(x, z) : hillHeight((x * 785) / r, (z * 785) / r) * (1 - smooth(785, 1250, r));
  // Down to the sea in the east, all along the shore.
  h *= 1 - smooth(120, 200, x);
  return x > 200 ? h - smooth(200, 250, x) * 9 : h;
}

export type SolidKind = "hut" | "shed" | "tower" | "office" | "stall" | "dhaba" | "chimney" | "tank" | "tree" | "palm" | "banyan" | "hay" | "lamp" | "sign" | "temple" | "container" | "scarecrow" | "pump" | "ramp" | "boat" | "umbrella";
export interface Thing { kind: SolidKind; x: number; y: number; z: number; rot: number; /** Size: across, up, deep. */ w: number; h: number; d: number; tint: number }

export class Land {
  readonly nx = Math.round((LAND.x1 - LAND.x0) / LAND.cell) + 1;
  readonly nz = Math.round((LAND.z1 - LAND.z0) / LAND.cell) + 1;
  readonly grid: Float32Array;
  readonly roads: Road[] = [];
  readonly things: Thing[] = [];
  readonly boxes: BoxCollider[] = [];
  readonly circles: CircleCollider[] = [];
  /** Roofs and ramps you can drive on. */
  readonly decks: { x0: number; x1: number; z0: number; z1: number; h0: number; h1: number; axis: "x" | "z" }[] = [];
  private readonly near = new Map<number, RoadSpot[]>();

  constructor(seed = 5) {
    this.grid = new Float32Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = LAND.x0 + i * LAND.cell, z = LAND.z0 + j * LAND.cell;
      let h = wild(x, z);
      for (const f of FLAT) {
        const d = Math.hypot(Math.max(0, Math.abs(x - f.x) - f.w), Math.max(0, Math.abs(z - f.z) - f.d));
        if (d < f.edge) h = f.y + (h - f.y) * smooth(0, f.edge, d);
      }
      this.grid[j * this.nx + i] = h;
    }
    for (const l of LINES) this.roads.push(this.build(l));
    this.carve();
    this.furnish(new Rng(seed));
  }

  private build(l: (typeof LINES)[number]): Road {
    const p = l.by, loop = p[0]![0] === p[p.length - 1]![0] && p[0]![1] === p[p.length - 1]![1], raw: [number, number][] = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] ?? (loop ? p[p.length - 2]! : p[i]!), b = p[i]!, c = p[i + 1]!, d = p[i + 2] ?? (loop ? p[1]! : c), n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 3));
      for (let k = 0; k < n; k++) {
        const t = k / n, q = (m: 0 | 1) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3);
        raw.push([q(0), q(1)]);
      }
    }
    raw.push([...p[p.length - 1]!]);
    const spots: RoadSpot[] = [];
    let s = 0;
    raw.forEach(([x, z], i) => {
      const a = raw[Math.max(0, i - 1)]!, b = raw[Math.min(raw.length - 1, i + 1)]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (i) s += Math.hypot(x - a[0], z - a[1]);
      spots.push({ x, z, y: this.soft(x, z), w: l.half, tx: (b[0] - a[0]) / len, tz: (b[1] - a[1]) / len, s });
    });
    // No road is steeper than a rickshaw likes: first uphill, then downhill, then everything a little rounder.
    const grade = l.kind === "hill" ? 0.21 : 0.12;
    for (let i = 1; i < spots.length; i++) spots[i]!.y = Math.min(spots[i]!.y, spots[i - 1]!.y + (spots[i]!.s - spots[i - 1]!.s) * grade);
    for (let i = spots.length - 2; i >= 0; i--) spots[i]!.y = Math.min(spots[i]!.y, spots[i + 1]!.y + (spots[i + 1]!.s - spots[i]!.s) * grade);
    for (let n = 0; n < 14; n++) for (let i = 1; i < spots.length - 1; i++) spots[i]!.y = (spots[i - 1]!.y + spots[i]!.y * 2 + spots[i + 1]!.y) / 4;
    // Where a road begins on another one, or at a gate, it has the same height.
    for (const e of [0, spots.length - 1]) {
      const at = spots[e]!, other = inTown(at.x, at.z) ? 0 : this.roads.flatMap((r) => r.spots).reduce<[number, number]>((m, q) => {
        const d = Math.hypot(q.x - at.x, q.z - at.z);
        return d < m[0] ? [d, q.y] : m;
      }, [9, NaN])[1];
      if (!Number.isFinite(other)) continue;
      const by = other - at.y;
      for (let i = 0; i < spots.length; i++) {
        const d = Math.abs(spots[i]!.s - at.s);
        if (d < 90) spots[i]!.y += by * (1 - smooth(0, 90, d));
      }
    }
    return { kind: l.kind, half: l.half, spots, length: s };
  }
  /** Ground and road fit together: the land is cut and filled along every road. */
  private carve() {
    const best = new Map<number, [d: number, y: number]>();
    for (const r of this.roads) for (const q of r.spots) {
      const k = cellKey(q.x, q.z), list = this.near.get(k);
      if (list) list.push(q);
      else this.near.set(k, [q]);
      const reach = q.w + 30, i0 = Math.ceil((q.x - reach - LAND.x0) / LAND.cell), i1 = Math.floor((q.x + reach - LAND.x0) / LAND.cell), j0 = Math.ceil((q.z - reach - LAND.z0) / LAND.cell), j1 = Math.floor((q.z + reach - LAND.z0) / LAND.cell);
      for (let j = Math.max(0, j0); j <= Math.min(this.nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.nx - 1, i1); i++) {
        const d = Math.hypot(LAND.x0 + i * LAND.cell - q.x, LAND.z0 + j * LAND.cell - q.z) - q.w, id = j * this.nx + i, old = best.get(id);
        if (d < 30 && (!old || d < old[0])) best.set(id, [d, q.y]);
      }
    }
    for (const [id, [d, y]] of best) this.grid[id] = y - 0.16 + (this.grid[id]! - y + 0.16) * smooth(LAND.cell * 0.9, 30, d);
  }
  private soft(x: number, z: number) {
    return this.height(x, z);
  }

  /** Height of the bare land. */
  height(x: number, z: number): number {
    const fx = Math.max(0, Math.min(this.nx - 1.001, (x - LAND.x0) / LAND.cell)), fz = Math.max(0, Math.min(this.nz - 1.001, (z - LAND.z0) / LAND.cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, g = this.grid, o = j * this.nx + i;
    // The same two triangles as in the picture.
    const a = g[o]!, b = g[o + 1]!, c = g[o + this.nx]!, d = g[o + this.nx + 1]!;
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  /** The road at this place, if there is one. */
  road(x: number, z: number): { y: number; spot: RoadSpot; off: number } | null {
    let best: RoadSpot | null = null, d = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.near.get(cellKey(x + a * CELL, z + b * CELL)) ?? []) {
      const e = Math.hypot(q.x - x, q.z - z);
      if (e - q.w < d) [best, d] = [q, e - q.w];
    }
    if (!best || d > 0) return null;
    // Slope along the road between two spots.
    const along = (x - best.x) * best.tx + (z - best.z) * best.tz, off = (x - best.x) * -best.tz + (z - best.z) * best.tx;
    return { y: best.y + along * this.slope(best), spot: best, off };
  }
  private slope(q: RoadSpot): number {
    for (const r of this.roads) {
      const i = r.spots.indexOf(q);
      if (i < 0) continue;
      const a = r.spots[Math.max(0, i - 1)]!, b = r.spots[Math.min(r.spots.length - 1, i + 1)]!;
      return (b.y - a.y) / Math.max(0.1, b.s - a.s);
    }
    return 0;
  }
  ground(x: number, z: number, y: number): number {
    let h = this.road(x, z)?.y ?? this.height(x, z);
    for (const d of this.decks) {
      if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
      const t = d.axis === "x" ? (x - d.x0) / (d.x1 - d.x0) : (z - d.z0) / (d.z1 - d.z0), e = d.h0 + (d.h1 - d.h0) * t;
      if (e > h && e <= y + 0.9) h = e;
    }
    return h;
  }
  kind(x: number, z: number): GroundKind {
    const r = this.road(x, z);
    if (r) return "road";
    if (Math.abs(x - 32) < 150 && Math.abs(z - 356) < 118) return "paved";
    return x > 150 ? "dirt" : "grass";
  }
  /** Too steep to climb: how much, and which way is down. */
  steep(x: number, z: number): { k: number; nx: number; nz: number } | null {
    if (this.road(x, z)) return null;
    const e = 3, dx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), dz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e), g = Math.hypot(dx, dz);
    return g > 0.72 ? { k: g - 0.72, nx: -dx / g, nz: -dz / g } : null;
  }

  /* ----------------------------------------------------------- things in it */

  private free(x: number, z: number, r: number) {
    if (inTown(x - r, z) || inTown(x + r, z) || inTown(x, z - r) || inTown(x, z + r)) return false;
    for (let a = 0; a < 8; a++) if (this.road(x + Math.cos(a * 0.785) * (r + 1.2), z + Math.sin(a * 0.785) * (r + 1.2))) return false;
    return !this.road(x, z) && !this.things.some((t) => Math.hypot(t.x - x, t.z - z) < r + Math.max(t.w, t.d) * 0.62);
  }
  private put(kind: SolidKind, x: number, z: number, o: { rot?: number; w?: number; h?: number; d?: number; tint?: number; y?: number; solid?: "box" | "round" | "none" } = {}) {
    const w = o.w ?? 1, h = o.h ?? 1, d = o.d ?? w, rot = o.rot ?? 0, y = o.y ?? this.height(x, z);
    this.things.push({ kind, x, y, z, rot, w, h, d, tint: o.tint ?? 0 });
    const turned = Math.abs(Math.sin(rot)) > 0.7, a = (turned ? d : w) / 2, b = (turned ? w : d) / 2;
    if (o.solid === "none") return;
    if (o.solid === "round") this.circles.push({ x, z, r: w / 2, y0: y - 3, y1: y + h });
    else this.boxes.push({ x0: x - a, x1: x + a, z0: z - b, z1: z + b, y0: y - 4, y1: y + h });
  }
  private furnish(rng: Rng) {
    const quarter = () => Math.floor(rng.range(0, 4)) * (Math.PI / 2), tint = () => rng.int(0, 7);
    const many = (n: number, x: number, z: number, w: number, d: number, size: number, draw: (x: number, z: number) => void) => {
      for (let k = 0, t = 0; k < n && t < n * 14; t++) {
        const px = x + rng.range(-w, w), pz = z + rng.range(-d, d);
        if (!this.free(px, pz, size) || this.steep(px, pz)) continue;
        draw(px, pz);
        k++;
      }
    };
    /** Things in a row on both sides of a road. */
    const beside = (r: Road, step: number, out: number, size: number, draw: (x: number, z: number, face: number, n: number) => void, from = 0, to = 1e9) => {
      let n = 0;
      for (let s = Math.max(step, from), i = 0; s < Math.min(r.length - step, to); s += step) {
        while (i < r.spots.length - 1 && r.spots[i]!.s < s) i++;
        const q = r.spots[i]!, side = n++ % 2 ? 1 : -1, x = q.x - q.tz * (q.w + out) * side, z = q.z + q.tx * (q.w + out) * side;
        if (this.free(x, z, size)) draw(x, z, Math.atan2(q.tz * side, -q.tx * side), n);
      }
    };
    const snap = (a: number) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    const [gateN, highway, mill, westRoad, , hill, newTown, , beach, country] = this.roads as [Road, Road, Road, Road, Road, Road, Road, Road, Road, Road];

    // Village: huts around a pond and a banyan, haystacks, a few stalls.
    this.put("banyan", -462, -72, { w: 3.2, h: 13, solid: "round" });
    many(22, -440, -62, 84, 70, 6.5, (x, z) => this.put("hut", x, z, { rot: quarter(), w: rng.range(6, 9), h: rng.range(3, 4), d: rng.range(6, 8), tint: tint() }));
    many(9, -440, -62, 90, 76, 3, (x, z) => this.put("hay", x, z, { w: 3.4, h: 2.8, solid: "round" }));
    // Fields, with somebody to scare the birds.
    many(12, -640, 84, 130, 100, 2, (x, z) => this.put(rng.chance(0.4) ? "scarecrow" : "hay", x, z, { rot: rng.range(0, 6), w: 2.6, h: 2.6, solid: "round" }));
    many(4, -600, 90, 120, 80, 6, (x, z) => this.put("hut", x, z, { rot: quarter(), w: 7, h: 3.4, d: 6.4, tint: tint() }));

    // Highway: dhabas, pumps, big signs, lamps.
    beside(highway, 118, 11, 7, (x, z, face, n) => this.put(n % 3 === 1 ? "pump" : "dhaba", x, z, { rot: snap(face), w: n % 3 === 1 ? 10 : 11, h: n % 3 === 1 ? 5 : 4.2, d: 8, tint: tint() }), 60);
    beside(highway, 46, 2.4, 0.6, (x, z, face) => this.put("lamp", x, z, { rot: face, w: 0.4, h: 7, solid: "round" }));
    beside(highway, 171, 7, 1, (x, z, face, n) => this.put("sign", x, z, { rot: face, w: 0.8, h: 7, tint: n, solid: "round" }), 30);

    // Mills: long sheds, chimneys, tanks and containers.
    many(9, 76, -440, 92, 78, 12, (x, z) => this.put("shed", x, z, { rot: quarter(), w: rng.range(14, 20), h: rng.range(6, 9), d: rng.range(11, 15), tint: tint() }));
    many(4, 76, -440, 90, 78, 4, (x, z) => this.put("chimney", x, z, { w: 3.6, h: rng.range(22, 32), solid: "round" }));
    many(6, 76, -440, 92, 78, 4, (x, z) => this.put("tank", x, z, { w: 5.5, h: 5.5, solid: "round", tint: tint() }));
    many(16, 76, -440, 94, 80, 4, (x, z) => this.put("container", x, z, { rot: quarter(), w: 2.6, h: rng.chance(0.3) ? 5.2 : 2.6, d: 6.4, tint: tint() }));

    // New town: towers of glass along the streets.
    for (const [x, z] of [[-84, 268], [-84, 306], [-84, 346], [-84, 386], [-8, 318], [26, 318], [60, 316], [-14, 374], [20, 376], [56, 378], [92, 376], [158, 296], [-8, 406], [26, 410], [-84, 424], [90, 316], [-20, 262], [24, 262], [66, 256]] as const) {
      const w = rng.range(15, 21), d = rng.range(14, 19);
      if (this.free(x, z, Math.max(w, d) * 0.62)) this.put(rng.chance(0.5) ? "tower" : "office", x, z, { w, d, h: rng.range(20, 64), tint: tint() });
    }
    beside(newTown, 30, 1.6, 0.5, (x, z, face) => this.put("lamp", x, z, { rot: face, w: 0.4, h: 7, solid: "round" }));

    // Skyline Square: ramps up to two low roofs, with a jump between them.
    const y = this.height(70, 480);
    const roof = (x0: number, x1: number, z0: number, z1: number, h: number) => {
      this.things.push({ kind: "ramp", x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, rot: 0, w: x1 - x0, h, d: z1 - z0, tint: 0 });
      this.decks.push({ x0, x1, z0, z1, h0: y + h, h1: y + h, axis: "x" });
      this.boxes.push({ x0, x1, z0, z1, y0: y - 3, y1: y + h - 0.5 });
    };
    const up = (x0: number, x1: number, z0: number, z1: number, h: number) => {
      this.things.push({ kind: "ramp", x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, rot: 0, w: x1 - x0, h: -h, d: z1 - z0, tint: 1 });
      this.decks.push({ x0, x1, z0, z1, h0: y, h1: y + h, axis: "x" });
      // Sides, so nobody drives into the slope from the wrong direction.
      for (let k = 1; k < 10; k++) for (const z of [z0, z1]) this.boxes.push({ x0: x0 + ((x1 - x0) * k) / 10, x1: x0 + ((x1 - x0) * (k + 1)) / 10, z0: z - 0.25, z1: z + 0.25, y0: y - 3, y1: y + (h * k) / 10 - 0.35 });
    };
    up(4, 36, 461, 471, 7);
    roof(36, 64, 456, 476, 7);
    roof(76, 108, 454, 478, 5.6);

    // Beach: palms, stalls, umbrellas, boats in the sand.
    beside(beach, 17, 3, 0.7, (x, z, face) => this.put("palm", x, z, { rot: face, w: 0.8, h: rng.range(8, 11), solid: "round" }), 60);
    beside(beach, 58, 8, 2.6, (x, z, face) => this.put("stall", x, z, { rot: snap(face), w: 3.4, h: 3, d: 2.6, tint: tint() }), 90);
    many(18, 205, 560, 6, 170, 2, (x, z) => this.put("umbrella", x, z, { w: 0.5, h: 3, tint: tint(), solid: "round" }));
    many(5, 209, 560, 4, 170, 3, (x, z) => this.put("boat", x, z, { rot: rng.range(0, 6), w: 2.4, h: 1.4, d: 6, tint: tint(), solid: "round" }));

    // The temple on the hill.
    this.put("temple", -748, -622, { w: 12, h: 16, d: 12 });
    beside(hill, 34, 2, 0.5, (x, z, face) => this.put("lamp", x, z, { rot: face, w: 0.4, h: 6, solid: "round" }), 260);

    // Trees everywhere else, most of them along the roads.
    for (const r of [westRoad, country, gateN]) beside(r, 15, 5, 1.6, (x, z) => this.put("tree", x, z, { rot: rng.range(0, 6), w: 1, h: rng.range(6, 9), solid: "round", tint: tint() }));
    beside(hill, 11, 4.4, 1.2, (x, z) => this.put("tree", x, z, { rot: rng.range(0, 6), w: 0.9, h: rng.range(5, 8), solid: "round", tint: tint() }));
    beside(mill, 40, 3, 0.5, (x, z, face) => this.put("lamp", x, z, { rot: face, w: 0.4, h: 7, solid: "round" }));
    many(330, -400, 0, 480, 760, 2.4, (x, z) => this.put("tree", x, z, { rot: rng.range(0, 6), w: 1, h: rng.range(6, 10), solid: "round", tint: tint() }));
  }

  /** Taxi customers outside the city. */
  stops(level: number): Stop[] {
    const out: Stop[] = [];
    const add = (name: string, road: number, s: number) => {
      const r = this.roads[road]!, q = r.spots.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a));
      // On the side where no other road is.
      const side = this.road(q.x - q.tz * (q.w + 1.9), q.z + q.tx * (q.w + 1.9)) ? -1 : 1, at = (m: number) => ({ x: q.x - q.tz * m * side, z: q.z + q.tx * m * side });
      out.push({ name, ...at(q.w - 2.6), px: at(q.w + 1.9).x, pz: at(q.w + 1.9).z });
    };
    if (level >= 2) for (const s of [70, 130, 330, 480]) add("Naya Shahar", 6, s);
    if (level >= 3) for (const s of [170, 235]) add("Rampur Village", 3, s);
    if (level >= 3) for (const s of [60, 180]) add("Mill Area", 2, s);
    if (level >= 4) for (const s of [150, 300]) add("Marine Drive", 8, s);
    if (level >= 4) for (const s of [300, 480]) add("the highway dhaba", 1, s);
    if (level >= 5) add("Temple Hill", 5, this.roads[5]!.length - 16);
    return out;
  }
}
const CELL = 14;
const cellKey = (x: number, z: number) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;

export const districtAt = (x: number, z: number): District | null => DISTRICTS.reduce<District | null>((best, d) => (Math.hypot(d.x - x, d.z - z) < d.r && (!best || d.r < best.r) ? d : best), null);

/* ------------------------------------------------------------------- train */

/** The railway: a straight line north of the city, and a train that is always a little late. */
export const RAIL = { z: -262, x0: -560, x1: 190, every: 46, speed: 30, length: 92 } as const;
/** Front of the train, or null if there is none now. */
export function trainAt(time: number): number | null {
  const t = time % RAIL.every, x = RAIL.x0 - 40 + t * RAIL.speed;
  return x - RAIL.length > RAIL.x1 ? null : x;
}
/** How far the barriers at the crossing are down, 0 to 1. They close early and stay down until the last wagon has passed. */
export function barrierAt(time: number): number {
  const x = trainAt(time);
  if (x === null) return 0;
  const d = 45 - x;
  return d > 190 ? 0 : d > 130 ? (190 - d) / 60 : x - RAIL.length < 52 ? 1 : Math.max(0, 1 - (x - RAIL.length - 52) / 40);
}
