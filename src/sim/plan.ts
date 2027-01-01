/**
 * The city plan: pure data (no 3D code). Both the physics and the 3D view are built from it,
 * so what you see and what you crash into can never disagree.
 *
 * Units are metres. +x is east, +z is south, y is up.
 */
import { Rng } from "./rng";

export type Side = "n" | "s" | "e" | "w";
export type GroundKind = "road" | "paved" | "grass" | "dirt" | "wood" | "water";

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export interface BoxCollider extends Rect {
  y0: number;
  y1: number;
}
export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
}
/** A flat or sloping surface you can drive on. Height goes from h0 (low x/z) to h1 (high x/z). */
export interface Surface extends Rect {
  axis: "x" | "z";
  h0: number;
  h1: number;
  kind: GroundKind;
}
export interface Mound {
  x: number;
  z: number;
  r: number;
  h: number;
}
export interface Building extends Rect {
  floors: number;
  height: number;
  front: Side;
  /** Sides you can see from a street, besides the front. */
  exposed: Side[];
  shop: boolean;
  seed: number;
  chunk: number;
}
export type BlockKind = "homes" | "bazaar" | "market" | "chowk" | "temple" | "park" | "yard";
export interface Block extends Rect {
  i: number;
  j: number;
  kind: BlockKind;
  name: string;
}
export type PropKind = "pot" | "crate" | "cone" | "drum" | "basket";
export interface PropSpot {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
}
export type DecorKind = "neem" | "palm" | "pole" | "lamp" | "chai" | "fruit" | "scooter" | "charpoy" | "bench";
export interface Decor {
  kind: DecorKind;
  x: number;
  z: number;
  rot: number;
  scale: number;
  chunk: number;
}
export interface Ramp {
  surface: Surface;
  style: "wood" | "dirt";
}
export interface CityPlan {
  blocks: Block[];
  buildings: Building[];
  boxes: BoxCollider[];
  circles: CircleCollider[];
  surfaces: Surface[];
  mounds: Mound[];
  ramps: Ramp[];
  props: PropSpot[];
  decor: Decor[];
  /** Overhead bunting strings across lanes: [x0,z0,x1,z1,height]. */
  bunting: [number, number, number, number, number][];
  /** Old walls beside the three gates. */
  walls: BoxCollider[];
  chunkCount: number;
}

/** Roads that run north-south (constant x) and east-west (constant z). */
export const ROAD_X = [-200, -130, -45, 45, 110, 190] as const;
export const HALF_X = [7, 5.5, 8, 8, 5.5, 7] as const;
export const ROAD_Z = [-190, -120, -45, 45, 125, 195] as const;
export const HALF_Z = [7, 5.5, 8, 12, 5.5, 7] as const;
/** Distance from the middle of the road to the middle of the driving lane. */
export const LANE_X = [3.4, 2.7, 4, 4, 2.7, 3.4] as const;
export const LANE_Z = [3.4, 2.7, 4, 8.3, 2.7, 3.4] as const;

export const BLOCK_HEIGHT = 0.1;
export const SIDEWALK = 2.6;
export const LAKE_X = 209;
export const WATER_LEVEL = -1.5;
export const FLYOVER = { z: 45, half: 4.4, x0: -118, x1: -60, x2: 60, x3: 102, height: 6.5 } as const;
export const CHOWK = { x: 0, z: -2 } as const;
export const SPAWN = { x: -41, z: -34, heading: 0 } as const;

const KINDS: BlockKind[][] = [
  ["homes", "market", "homes", "temple", "homes"],
  ["homes", "bazaar", "bazaar", "homes", "homes"],
  ["homes", "bazaar", "chowk", "market", "homes"],
  ["park", "homes", "market", "yard", "homes"],
  ["homes", "homes", "park", "homes", "homes"],
];
const NAMES: string[][] = [
  ["Potter's Lane", "Station Road", "Kite Street", "Shiv Mandir", "Lotus Colony"],
  ["Blue Houses", "Cloth Bazaar", "Spice Bazaar", "Teachers' Colony", "Boat Street"],
  ["Mango Lane", "Bangle Bazaar", "Ghanta Ghar Chowk", "Cinema Road", "Ghat Road"],
  ["Rani Bagh", "Weavers' Lane", "New Market", "Builder's Yard", "Fisher Lane"],
  ["Old Mill Road", "Peepal Street", "Children's Park", "Tailor Street", "Sunset Colony"],
];

export function createPlan(seed = 11): CityPlan {
  const rng = new Rng(seed);
  const plan: CityPlan = {
    blocks: [], buildings: [], boxes: [], circles: [], surfaces: [], mounds: [],
    ramps: [], props: [], decor: [], bunting: [], walls: [], chunkCount: 29,
  };

  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 5; i++) {
      plan.blocks.push({
        i, j,
        kind: KINDS[j]![i]!,
        name: NAMES[j]![i]!,
        x0: ROAD_X[i]! + HALF_X[i]!,
        x1: ROAD_X[i + 1]! - HALF_X[i + 1]!,
        z0: ROAD_Z[j]! + HALF_Z[j]!,
        z1: ROAD_Z[j + 1]! - HALF_Z[j + 1]!,
      });
    }
  }
  plan.blocks.forEach((b, chunk) => fillBlock(plan, b, chunk, rng));
  outerRing(plan, rng);
  flyover(plan);
  streetFurniture(plan, rng);
  openGates(plan);
  return plan;
}

/* ------------------------------------------------------------------ helpers */

function addBuilding(plan: CityPlan, r: Rect, front: Side, exposed: Side[], o: { floors: number; shop: boolean; chunk: number; seed: number }) {
  const height = o.floors * 3.2 + 0.5;
  plan.buildings.push({ ...r, front, exposed, floors: o.floors, height, shop: o.shop, seed: o.seed, chunk: o.chunk });
  plan.boxes.push({ ...r, y0: -2, y1: height + 1 });
}

/** Split a strip of land into side-by-side houses. */
function row(plan: CityPlan, r: Rect, front: Side, ends: [boolean, boolean], rng: Rng, o: { floors: [number, number]; shops: number; chunk: number }) {
  const alongX = front === "n" || front === "s";
  const a0 = alongX ? r.x0 : r.z0;
  const a1 = alongX ? r.x1 : r.z1;
  if (a1 - a0 < 4) return;
  let a = a0;
  while (a < a1 - 0.01) {
    let w = rng.range(7.5, 12.5);
    if (a1 - (a + w) < 7) w = a1 - a;
    if (w > 15) w /= 2;
    const b = Math.min(a1, a + w);
    const exposed: Side[] = [];
    if (a === a0 && ends[0]) exposed.push(alongX ? "w" : "n");
    if (b >= a1 - 0.01 && ends[1]) exposed.push(alongX ? "e" : "s");
    // Slightly different depths keep the street from looking like one long wall.
    const inset = rng.chance(0.35) ? rng.range(0.3, 0.9) : 0;
    const lot: Rect = alongX ? { x0: a, x1: b, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: a, z1: b };
    if (front === "n") lot.z0 += inset;
    if (front === "s") lot.z1 -= inset;
    if (front === "w") lot.x0 += inset;
    if (front === "e") lot.x1 -= inset;
    addBuilding(plan, lot, front, exposed, {
      floors: rng.int(o.floors[0], o.floors[1]),
      shop: rng.chance(o.shops),
      chunk: o.chunk,
      seed: rng.int(1, 1e9),
    });
    a = b;
  }
}

function decor(plan: CityPlan, kind: DecorKind, x: number, z: number, rot: number, chunk: number, scale = 1) {
  plan.decor.push({ kind, x, z, rot, scale, chunk });
  const solid: Partial<Record<DecorKind, [number, number]>> = {
    neem: [0.42, 6], palm: [0.3, 8], pole: [0.22, 8], lamp: [0.18, 6], chai: [1.25, 2.4], fruit: [1.0, 1.4], scooter: [0.6, 1.1], charpoy: [0.9, 0.7], bench: [0.8, 0.8],
  };
  const s = solid[kind];
  if (s) plan.circles.push({ x, z, r: s[0] * (kind === "neem" ? scale : 1), y0: -1, y1: s[1] });
}

function props(plan: CityPlan, rng: Rng, kind: PropKind, x: number, z: number, n: number, spread: number, y = BLOCK_HEIGHT) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rng.range(0, 0.6);
    const d = n === 1 ? 0 : spread * rng.range(0.55, 1);
    plan.props.push({ kind, x: x + Math.cos(a) * d, y, z: z + Math.sin(a) * d });
  }
}

function ramp(plan: CityPlan, r: Rect, axis: "x" | "z", h0: number, h1: number, style: "wood" | "dirt") {
  const surface: Surface = { ...r, axis, h0, h1, kind: style === "wood" ? "wood" : "dirt" };
  plan.surfaces.push(surface);
  plan.ramps.push({ surface, style });
  rampWalls(plan, surface, -0.35, 0.3);
}

/** Solid sides (and tall back) for a ramp, in short steps that follow the slope. */
function rampWalls(plan: CityPlan, s: Surface, extra: number, thick: number) {
  const a0 = s.axis === "x" ? s.x0 : s.z0;
  const a1 = s.axis === "x" ? s.x1 : s.z1;
  const n = Math.max(3, Math.round((a1 - a0) / 2));
  for (let k = 0; k < n; k++) {
    const p = a0 + ((a1 - a0) * k) / n;
    const q = a0 + ((a1 - a0) * (k + 1)) / n;
    const hp = s.h0 + (s.h1 - s.h0) * (k / n);
    const hq = s.h0 + (s.h1 - s.h0) * ((k + 1) / n);
    const top = (extra < 0 ? Math.min(hp, hq) : Math.max(hp, hq)) + extra;
    if (top < 0.35) continue;
    if (s.axis === "x") {
      plan.boxes.push({ x0: p, x1: q, z0: s.z0, z1: s.z0 + thick, y0: -1, y1: top });
      plan.boxes.push({ x0: p, x1: q, z0: s.z1 - thick, z1: s.z1, y0: -1, y1: top });
    } else {
      plan.boxes.push({ x0: s.x0, x1: s.x0 + thick, z0: p, z1: q, y0: -1, y1: top });
      plan.boxes.push({ x0: s.x1 - thick, x1: s.x1, z0: p, z1: q, y0: -1, y1: top });
    }
  }
  const hi = Math.max(s.h0, s.h1) - 0.35;
  if (hi < 0.35) return;
  const high = s.h1 > s.h0 ? a1 : a0;
  const e0 = s.h1 > s.h0 ? high - thick : high;
  const e1 = s.h1 > s.h0 ? high : high + thick;
  plan.boxes.push(s.axis === "x" ? { x0: e0, x1: e1, z0: s.z0, z1: s.z1, y0: -1, y1: hi } : { x0: s.x0, x1: s.x1, z0: e0, z1: e1, y0: -1, y1: hi });
}

/* ------------------------------------------------------------------- blocks */

function fillBlock(plan: CityPlan, b: Block, chunk: number, rng: Rng) {
  const inner: Rect = { x0: b.x0 + SIDEWALK, x1: b.x1 - SIDEWALK, z0: b.z0 + SIDEWALK, z1: b.z1 - SIDEWALK };
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  switch (b.kind) {
    case "homes":
    case "market":
      return perimeter(plan, inner, chunk, rng, b.kind === "market");
    case "bazaar":
      return bazaar(plan, inner, chunk, rng);
    case "chowk": {
      // Clock tower in the middle, open square around it for drifting.
      plan.boxes.push({ x0: CHOWK.x - 2.4, x1: CHOWK.x + 2.4, z0: CHOWK.z - 2.4, z1: CHOWK.z + 2.4, y0: -1, y1: 22 });
      plan.circles.push({ x: CHOWK.x, z: CHOWK.z, r: 4.2, y0: -1, y1: 0.7 });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const x = CHOWK.x + sx * 30;
        const z = CHOWK.z + sz * 28;
        decor(plan, "neem", x, z, rng.range(0, 6), chunk, 1.25);
        decor(plan, "bench", x - sx * 4.5, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2, chunk);
        decor(plan, "lamp", CHOWK.x + sx * 15, CHOWK.z + sz * 15, 0, chunk);
      }
      decor(plan, "chai", -31, -4, Math.PI / 2, chunk);
      decor(plan, "fruit", 31, -6, -Math.PI / 2, chunk);
      decor(plan, "fruit", 31.5, 2, -Math.PI / 2 + 0.2, chunk);
      props(plan, rng, "basket", 27, -2, 5, 2);
      props(plan, rng, "pot", -26, 6, 7, 2.2);
      props(plan, rng, "pot", 12, 26, 6, 2);
      return;
    }
    case "temple": {
      // Raised temple platform with wide steps at the front (south side).
      const t = { x: cx, z: cz - 4 };
      plan.boxes.push({ x0: t.x - 9, x1: t.x + 9, z0: t.z - 11, z1: t.z + 9, y0: -1, y1: 14 });
      for (const sx of [-1, 1]) {
        decor(plan, "neem", cx + sx * 19, cz + 16, rng.range(0, 6), chunk, 1.15);
        decor(plan, "palm", cx + sx * 20, cz - 6, rng.range(0, 6), chunk);
        decor(plan, "palm", cx + sx * 20, cz - 18, rng.range(0, 6), chunk);
        props(plan, rng, "basket", cx + sx * 8, cz + 15, 4, 1.4);
      }
      decor(plan, "bench", cx - 14, cz + 22, Math.PI, chunk);
      decor(plan, "bench", cx + 14, cz + 22, Math.PI, chunk);
      return;
    }
    case "park": {
      const n = 13;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const x = cx + Math.cos(a) * ((b.x1 - b.x0) / 2 - 6) * rng.range(0.88, 1);
        const z = cz + Math.sin(a) * ((b.z1 - b.z0) / 2 - 6) * rng.range(0.88, 1);
        decor(plan, rng.chance(0.3) ? "palm" : "neem", x, z, rng.range(0, 6), chunk, rng.range(0.85, 1.25));
      }
      plan.mounds.push({ x: cx - 10, z: cz + 4, r: 13, h: 2.6 }, { x: cx + 10, z: cz - 6, r: 11, h: 2.0 });
      ramp(plan, { x0: cx + 4, x1: cx + 8.5, z0: cz + 9, z1: cz + 17 }, "z", 2.1, 0, "wood");
      decor(plan, "bench", cx, b.z0 + 6, 0, chunk);
      props(plan, rng, "basket", cx - 16, cz - 14, 4, 1.8);
      return;
    }
    case "yard": {
      // Builder's yard: the jump playground.
      ramp(plan, { x0: cx - 4, x1: cx + 2, z0: b.z0 + 9, z1: b.z0 + 20 }, "z", 0, 3.1, "dirt");
      ramp(plan, { x0: cx - 4, x1: cx + 2, z0: b.z0 + 33, z1: b.z0 + 45 }, "z", 3.1, 0, "dirt");
      ramp(plan, { x0: b.x1 - 13, x1: b.x1 - 8, z0: cz + 4, z1: cz + 13 }, "z", 0, 2.2, "wood");
      ramp(plan, { x0: b.x0 + 7, x1: b.x0 + 12, z0: cz - 6, z1: cz + 3 }, "z", 2.2, 0, "wood");
      plan.mounds.push({ x: b.x0 + 9, z: b.z1 - 12, r: 7.5, h: 2.1 });
      for (let k = 0; k < 4; k++) props(plan, rng, k % 2 ? "drum" : "crate", b.x1 - 6, b.z0 + 8 + k * 7, 4, 1.5);
      for (let k = 0; k < 8; k++) props(plan, rng, "cone", cx - 6.5 + (k % 2) * 11, b.z0 + 8 + k * 5, 1, 0);
      return;
    }
  }
}

/** Houses all around the block with a courtyard inside and a short-cut lane through it. */
function perimeter(plan: CityPlan, r: Rect, chunk: number, rng: Rng, market: boolean) {
  const depth = 12;
  const lane = 7.5;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const floors: [number, number] = market ? [3, 5] : [2, 4];
  const shops = market ? 0.95 : 0.35;
  const o = { floors, shops, chunk };
  const northSouthLane = rng.chance(0.5);
  const n: Rect = { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z0 + depth };
  const s: Rect = { x0: r.x0, x1: r.x1, z0: r.z1 - depth, z1: r.z1 };
  const w: Rect = { x0: r.x0, x1: r.x0 + depth, z0: r.z0 + depth, z1: r.z1 - depth };
  const e: Rect = { x0: r.x1 - depth, x1: r.x1, z0: r.z0 + depth, z1: r.z1 - depth };
  if (northSouthLane) {
    const at = cx + rng.range(-5, 5);
    for (const [strip, side] of [[n, "n"], [s, "s"]] as const) {
      row(plan, { ...strip, x1: at - lane / 2 }, side, [true, true], rng, o);
      row(plan, { ...strip, x0: at + lane / 2 }, side, [true, true], rng, o);
    }
    row(plan, w, "w", [false, false], rng, o);
    row(plan, e, "e", [false, false], rng, o);
    plan.bunting.push([at - lane / 2, r.z0 + 4, at + lane / 2, r.z0 + 4, 5.2], [at - lane / 2, r.z1 - 4, at + lane / 2, r.z1 - 4, 5.2]);
  } else {
    row(plan, n, "n", [true, true], rng, o);
    row(plan, s, "s", [true, true], rng, o);
    for (const [strip, side] of [[w, "w"], [e, "e"]] as const) {
      row(plan, { ...strip, z1: cz - lane / 2 }, side, [false, true], rng, o);
      row(plan, { ...strip, z0: cz + lane / 2 }, side, [true, false], rng, o);
    }
    plan.bunting.push([r.x0 + 4, cz - lane / 2, r.x0 + 4, cz + lane / 2, 5.2], [r.x1 - 4, cz - lane / 2, r.x1 - 4, cz + lane / 2, 5.2]);
  }
  // Courtyard life, kept away from the lane so the short-cut stays open.
  const ix = (r.x1 - r.x0) / 2 - depth - 3;
  const iz = (r.z1 - r.z0) / 2 - depth - 3;
  if (ix > 4 && iz > 4) {
    decor(plan, "neem", cx + ix * 0.8, cz + iz * 0.8, rng.range(0, 6), chunk, 1.1);
    decor(plan, "charpoy", cx - ix * 0.8, cz + iz * 0.75, rng.range(0, 3), chunk);
    props(plan, rng, rng.pick(["pot", "crate", "basket"] as const), cx - ix * 0.75, cz - iz * 0.75, 5, 1.6);
    props(plan, rng, "pot", cx + ix * 0.75, cz - iz * 0.75, 4, 1.3);
  }
}

/** Four tight groups of shops with a cross of narrow lanes between them. */
function bazaar(plan: CityPlan, r: Rect, chunk: number, rng: Rng) {
  const lane = 7;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const o = { floors: [2, 4] as [number, number], shops: 1, chunk };
  for (const [x0, x1] of [[r.x0, cx - lane / 2], [cx + lane / 2, r.x1]] as const) {
    for (const [z0, z1] of [[r.z0, cz - lane / 2], [cz + lane / 2, r.z1]] as const) {
      const mid = (z0 + z1) / 2;
      row(plan, { x0, x1, z0, z1: mid }, "n", [true, true], rng, o);
      row(plan, { x0, x1, z0: mid, z1 }, "s", [true, true], rng, o);
    }
  }
  for (let k = 0; k < 4; k++) {
    const x = r.x0 + 6 + ((r.x1 - r.x0 - 12) * k) / 3;
    const z = r.z0 + 5 + ((r.z1 - r.z0 - 10) * k) / 3;
    if (Math.abs(x - cx) > lane) plan.bunting.push([x, cz - lane / 2, x, cz + lane / 2, 4.9]);
    if (Math.abs(z - cz) > lane) plan.bunting.push([cx - lane / 2, z, cx + lane / 2, z, 4.9]);
  }
  props(plan, rng, "basket", r.x0 + 9, cz - 2.4, 3, 0.7);
  props(plan, rng, "crate", r.x1 - 10, cz + 2.4, 3, 0.7);
  props(plan, rng, "pot", cx + 2.4, r.z0 + 9, 4, 0.7);
  props(plan, rng, "drum", cx - 2.4, r.z1 - 9, 2, 0.6);
}

/** Houses around the outside of the city, and the lake on the east side. */
function outerRing(plan: CityPlan, rng: Rng) {
  const d = 12;
  const gap = SIDEWALK;
  const n = ROAD_Z[0] - HALF_Z[0] - gap;
  const s = ROAD_Z[5] + HALF_Z[5] + gap;
  const w = ROAD_X[0] - HALF_X[0] - gap;
  const e = LAKE_X - 3;
  row(plan, { x0: w - d, x1: e, z0: n - d, z1: n }, "s", [false, true], rng, { floors: [2, 4], shops: 0.4, chunk: 25 });
  row(plan, { x0: w - d, x1: e, z0: s, z1: s + d }, "n", [false, true], rng, { floors: [2, 4], shops: 0.4, chunk: 26 });
  row(plan, { x0: w - d, x1: w, z0: n, z1: s }, "e", [false, false], rng, { floors: [2, 4], shops: 0.4, chunk: 27 });
  // Invisible stops at both ends of the lake steps.
  plan.boxes.push({ x0: e, x1: 280, z0: n - d, z1: n, y0: -9, y1: 30 }, { x0: e, x1: 280, z0: s, z1: s + d, y0: -9, y1: 30 });
  // Ghat: steps going down into the water, treated as a slope by the wheels.
  plan.surfaces.push({ x0: LAKE_X, x1: LAKE_X + 60, z0: n, z1: s, axis: "x", h0: BLOCK_HEIGHT, h1: BLOCK_HEIGHT - 15, kind: "paved" });
  for (let z = n + 14; z < s - 8; z += 26) {
    decor(plan, "lamp", LAKE_X - 2.2, z, 0, 28);
    decor(plan, rng.chance(0.5) ? "palm" : "neem", LAKE_X - 3.4, z + 13, rng.range(0, 6), 28, 0.95);
  }
  props(plan, rng, "pot", LAKE_X - 5, -60, 6, 1.6);
  props(plan, rng, "pot", LAKE_X - 5, 60, 6, 1.6);
}

/** Three gates in the ring of houses. The houses in the way go; old walls fill what is left open beside the road. */
export const OPENINGS = [{ x: 45, z: -206.6, axis: "x" }, { x: -213.6, z: -45, axis: "z" }, { x: -45, z: 210.6, axis: "x" }] as const;
export const GATE_HALF = 7;
function openGates(plan: CityPlan) {
  for (const o of OPENINGS) {
    const hit = (r: Rect) => r.x1 > o.x - (o.axis === "x" ? GATE_HALF : 7) && r.x0 < o.x + (o.axis === "x" ? GATE_HALF : 7) && r.z1 > o.z - (o.axis === "z" ? GATE_HALF : 7) && r.z0 < o.z + (o.axis === "z" ? GATE_HALF : 7);
    const gone = plan.buildings.filter((b) => b.chunk >= 25 && hit(b));
    plan.buildings = plan.buildings.filter((b) => !gone.includes(b));
    plan.boxes = plan.boxes.filter((b) => !gone.some((g) => g.x0 === b.x0 && g.x1 === b.x1 && g.z0 === b.z0 && g.z1 === b.z1));
    plan.circles = plan.circles.filter((c) => !(Math.abs(c.x - o.x) < (o.axis === "x" ? GATE_HALF : 9) && Math.abs(c.z - o.z) < (o.axis === "z" ? GATE_HALF : 9)));
    plan.decor = plan.decor.filter((c) => !(Math.abs(c.x - o.x) < (o.axis === "x" ? GATE_HALF : 9) && Math.abs(c.z - o.z) < (o.axis === "z" ? GATE_HALF : 9)));
    const lo = Math.min(...gone.map((g) => (o.axis === "x" ? g.x0 : g.z0))), hi = Math.max(...gone.map((g) => (o.axis === "x" ? g.x1 : g.z1))), c = o.axis === "x" ? o.x : o.z;
    for (const [a, b] of [[lo, c - GATE_HALF], [c + GATE_HALF, hi]] as const) {
      if (!(b - a > 0.2)) continue;
      const box: BoxCollider = o.axis === "x" ? { x0: a, x1: b, z0: o.z - 1.6, z1: o.z + 1.6, y0: -2, y1: 7 } : { x0: o.x - 1.6, x1: o.x + 1.6, z0: a, z1: b, y0: -2, y1: 7 };
      plan.boxes.push(box);
      plan.walls.push(box);
    }
  }
}

function flyover(plan: CityPlan) {
  const f = FLYOVER;
  const z0 = f.z - f.half;
  const z1 = f.z + f.half;
  const up: Surface = { x0: f.x0, x1: f.x1, z0, z1, axis: "x", h0: 0, h1: f.height, kind: "road" };
  const top: Surface = { x0: f.x1, x1: f.x2, z0, z1, axis: "x", h0: f.height, h1: f.height, kind: "road" };
  const down: Surface = { x0: f.x2, x1: f.x3, z0, z1, axis: "x", h0: f.height, h1: 0, kind: "road" };
  plan.surfaces.push(up, top, down);
  rampWalls(plan, up, 0.9, 0.4);
  rampWalls(plan, down, 0.9, 0.4);
  // Railings on the flat part: you can drive underneath them.
  plan.boxes.push({ x0: f.x1, x1: f.x2, z0, z1: z0 + 0.4, y0: f.height - 0.6, y1: f.height + 0.9 });
  plan.boxes.push({ x0: f.x1, x1: f.x2, z0: z1 - 0.4, z1, y0: f.height - 0.6, y1: f.height + 0.9 });
  for (const x of FLYOVER_PILLARS) plan.circles.push({ x, z: f.z, r: 1.1, y0: -1, y1: f.height - 0.8 });
}
export const FLYOVER_PILLARS = [-32, -16, 0, 16, 32] as const;

/** Poles, lamps, parked scooters and trees along the sidewalks. */
function streetFurniture(plan: CityPlan, rng: Rng) {
  plan.blocks.forEach((b, chunk) => {
    const edge = 0.7;
    for (let x = b.x0 + 8; x < b.x1 - 6; x += 24) {
      decor(plan, "pole", x, b.z0 + edge, 0, chunk);
      if (b.kind !== "chowk") decor(plan, "lamp", x + 10, b.z1 - edge, Math.PI, chunk);
    }
    if (b.kind === "homes" || b.kind === "market") {
      for (const side of [0, 1]) {
        const x = side ? b.x1 - 1 : b.x0 + 1;
        for (let z = b.z0 + 9; z < b.z1 - 8; z += rng.range(9, 15)) {
          // Leave the middle free: that is where a short-cut lane may open.
          if (Math.abs(z - (b.z0 + b.z1) / 2) < 7) continue;
          if (rng.chance(0.35)) decor(plan, "scooter", x, z, rng.range(-0.3, 0.3) + (side ? Math.PI / 2 : -Math.PI / 2), chunk);
          else if (rng.chance(0.4)) decor(plan, "neem", x, z, rng.range(0, 6), chunk, rng.range(0.6, 0.75));
        }
      }
    }
  });
}
