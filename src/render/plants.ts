/** Trees with real-looking leaves, flowering creepers and grass. All of them sway in the wind. */
import { Color, Group, InstancedMesh, Object3D, type Texture } from "three";
import type { CityPlan } from "../sim/plan";
import { BLOCK_HEIGHT, LAKE_X } from "../sim/plan";
import { Rng } from "../sim/rng";
import { Geo, rgb, S, scaleTo, shade, type P3, type RGB } from "./geo";
import { shadowOf, surface, type SurfaceOptions } from "./surfaces";

export type GreenKind = "neem" | "neem2" | "flower" | "palm" | "creeper" | "bush" | "grass";
export interface Green { kind: GreenKind; x: number; y: number; z: number; rot: number; scale: number; tint: string }

const LEAF = [0.004, 0.004, 0.496, 0.496] as const;
const BLOOM = [0.504, 0.004, 0.996, 0.496] as const;
const GRASS = [0.504, 0.504, 0.996, 0.998] as const;

/** A fluffy ball of leaf pictures around a point. */
function fluff(g: Geo, r: Rng, c: P3, rad: number, flat: number, n: number, size: number, col: RGB, uv: readonly [number, number, number, number], crown: P3) {
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 1.72, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + r.range(-0.3, 0.3);
    const d: P3 = [Math.cos(a) * q, y, Math.sin(a) * q];
    const k = rad * r.range(0.66, 1);
    const p: P3 = [c[0] + d[0] * k, c[1] + d[1] * k * flat, c[2] + d[2] * k];
    // Cards mostly face outwards, tilted at random so no edge is ever seen as a line.
    const f = scaleTo([d[0] + r.range(-0.7, 0.7), d[1] + r.range(-0.5, 0.7), d[2] + r.range(-0.7, 0.7)], 1);
    const spin = r.range(0, 6.28), s = size * r.range(0.8, 1.25);
    const t: P3 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u0 = scaleTo([f[1] * t[2] - f[2] * t[1], f[2] * t[0] - f[0] * t[2], f[0] * t[1] - f[1] * t[0]], 1);
    const v0: P3 = [f[1] * u0[2] - f[2] * u0[1], f[2] * u0[0] - f[0] * u0[2], f[0] * u0[1] - f[1] * u0[0]];
    const cs = Math.cos(spin) * s, sn = Math.sin(spin) * s;
    const u: P3 = [u0[0] * cs + v0[0] * sn, u0[1] * cs + v0[1] * sn, u0[2] * cs + v0[2] * sn];
    const v: P3 = [v0[0] * cs - u0[0] * sn, v0[1] * cs - u0[1] * sn, v0[2] * cs - u0[2] * sn];
    const n2 = scaleTo([p[0] - crown[0], (p[1] - crown[1]) * 1.2 + 0.35, p[2] - crown[2]], 1);
    const depth = 0.55 + 0.45 * Math.min(1, Math.hypot(p[0] - crown[0], p[1] - crown[1], p[2] - crown[2]) / 2.3);
    g.card(p, u, v, n2, shade(col, depth * r.range(0.86, 1.12) * (0.78 + 0.22 * (d[1] * 0.5 + 0.5))), uv);
  }
}

function trunk(g: Geo, r: Rng, tips: P3[], bark: RGB) {
  const low = 1.9;
  g.s = S.wood;
  g.tube([[0, -0.2, 0], [0.03, 0.5, 0.02], [-0.03, 1.2, 0.02], [0.04, low, 0]], [0.44, 0.3, 0.25, 0.23], 9, bark);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * 6.28 + r.range(-0.2, 0.2);
    g.tube([[Math.cos(a) * 0.5, -0.1, Math.sin(a) * 0.5], [Math.cos(a) * 0.26, 0.16, Math.sin(a) * 0.26], [0, 0.7, 0]], [0.06, 0.12, 0.1], 6, bark);
  }
  g.s = S.cloth;
  g.cyl(0.01, 0.42, 0.015, 0.325, 0.29, 0.62, 10, rgb("#fbf4e4"), { cap: null });
  g.cyl(0.01, 0.86, 0.015, 0.3, 0.292, 0.14, 10, rgb("#b5432f"), { cap: null });
  g.s = S.wood;
  for (const t of tips) g.tube([[0.03, low - 0.2, 0], [t[0] * 0.35, low + (t[1] - low) * 0.42, t[2] * 0.35], [t[0] * 0.8, t[1] - 0.3, t[2] * 0.8]], [0.19, 0.13, 0.06], 7, bark);
}

function tree(kind: "neem" | "neem2" | "flower", low: boolean): { wood: Geo; leaves: Geo } {
  const wood = new Geo(), leaves = new Geo();
  const r = new Rng(kind === "neem" ? 5 : kind === "neem2" ? 9 : 14);
  const tips: P3[] = kind === "neem2"
    ? [[0.1, 5.7, 0], [1.2, 4.7, 0.5], [-1.1, 4.8, -0.5], [0.2, 4.5, -1.3], [-0.5, 4.3, 1.2]]
    : kind === "neem" ? [[0, 5.0, 0], [1.6, 4.3, 0.5], [-1.5, 4.2, -0.6], [0.3, 4.3, -1.6], [-0.4, 4.1, 1.6], [1.0, 4.9, -0.9], [-1, 4.9, 0.8]]
      : [[0, 4.6, 0], [1.9, 4.0, 0.4], [-1.8, 4.05, -0.5], [0.4, 4.0, -1.9], [-0.5, 3.95, 1.9]];
  trunk(wood, r, tips, rgb(kind === "flower" ? "#8a735c" : "#6b5140"));
  leaves.s = S.leaf;
  const crown: P3 = [0, 3.9, 0];
  const white: RGB = [1, 1, 1];
  const n = low ? 9 : 17;
  for (const t of tips) {
    if (kind === "flower") {
      fluff(leaves, r, t, 1.12, 0.62, Math.round(n * 0.5), 0.62, rgb("#7fae55"), LEAF, crown);
      fluff(leaves, r, [t[0], t[1] + 0.22, t[2]], 1.25, 0.66, n, 0.6, white, BLOOM, crown);
    } else fluff(leaves, r, t, kind === "neem2" ? 1.15 : 1.3, 0.82, n + 2, low ? 0.86 : 0.7, white, LEAF, crown);
  }
  return { wood, leaves };
}

function palm(): { wood: Geo; leaves: Geo } {
  const wood = new Geo(), leaves = new Geo();
  const path = Array.from({ length: 8 }, (_, k): P3 => [Math.sin(k * 0.2) * 0.9 - 0.02 * k, k * 1.02 - 0.1, 0]);
  wood.s = S.wood;
  wood.tube(path, path.map((_, k) => 0.27 - k * 0.018), 9, (k) => shade(rgb("#a08562"), k % 2 ? 1 : 0.86));
  for (let k = 0; k < 22; k++) {
    const t = k / 22, i = Math.floor(t * 7), f = t * 7 - i, a = path[i]!, b = path[i + 1]!;
    wood.cyl(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0, 0.285 - t * 0.12, 0.27 - t * 0.12, 0.09, 9, rgb("#7d6649"), { cap: null });
  }
  const top = path[7]!;
  for (let k = 0; k < 6; k++) wood.ball(top[0] + Math.sin(k * 1.05) * 0.24, top[1] - 0.14, Math.cos(k * 1.05) * 0.24, 0.15, 0.18, 0.15, rgb(k % 2 ? "#8a6a2f" : "#7a8a3a"), 8);
  leaves.s = S.leaf;
  for (let k = 0; k < 15; k++) {
    const a = k * 2.39996, lift = 0.95 - (k / 15) * 1.25;
    const s = Math.sin(a), c = Math.cos(a), len = 3.1 - lift * 0.35;
    const at = (t: number): P3 => [top[0] + s * len * t * 0.95, top[1] + 0.1 + lift * t * 1.7 - t * t * (1.9 + (1 - lift) * 0.4), top[2] + c * len * t * 0.95];
    const parts = 5;
    for (let i = 0; i < parts; i++) {
      const p = at(i / parts), q = at((i + 1) / parts);
      const u0 = i / parts / 2, u1 = (i + 1) / parts / 2;
      const m: P3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      const u: P3 = [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2, (q[2] - p[2]) / 2];
      leaves.card(m, u, [c * 0.95, 0.12, -s * 0.95], scaleTo([s * 0.4, 1, c * 0.4], 1), shade([1, 1, 1], 0.8 + 0.2 * (i / parts)), [u0 + 0.004, 0.504, u1 - 0.001, 0.996]);
    }
  }
  return { wood, leaves };
}

/** Bougainvillea hanging over a wall: the wall is behind it at z = 0. */
function creeper(): Geo {
  const g = new Geo(), r = new Rng(3);
  g.s = S.leaf;
  for (let k = 0; k < 7; k++) {
    const x = r.range(-1.1, 1.1), y = -k * 0.32 + r.range(-0.1, 0.2);
    fluff(g, r, [x * (1 - k * 0.07), y, 0.28], 0.52, 0.8, 4, 0.42, rgb("#6f9a4d"), LEAF, [0, y, -0.8]);
    fluff(g, r, [x * (1 - k * 0.07), y + 0.05, 0.42], 0.6, 0.8, 8, 0.4, [1, 1, 1], BLOOM, [0, y, -0.8]);
  }
  return g;
}
function bush(): Geo {
  const g = new Geo(), r = new Rng(6);
  g.s = S.leaf;
  fluff(g, r, [0, 0.42, 0], 0.55, 0.8, 16, 0.42, [1, 1, 1], LEAF, [0, 0, 0]);
  return g;
}
function tuft(): Geo {
  const g = new Geo();
  g.s = S.leaf;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    g.card([0, 0.26, 0], [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [0, 0.28, 0], [0, 1, 0], [1, 1, 1], GRASS);
  }
  return g;
}

const OBJ = new Object3D();
const COL = new Color();

export class Plants {
  readonly group = new Group();
  constructor(plan: CityPlan, extra: Green[], atlas: Texture, low: boolean) {
    const list: Green[] = [...extra];
    const r = new Rng(77);
    const leaf = ["#8fbf55", "#79ad4a", "#a3c95a", "#6aa356"];
    const bloom = ["#ff5a2e", "#ff3f7f", "#c77dff", "#ffb02e"];
    for (const d of plan.decor) {
      if (d.kind !== "neem" && d.kind !== "palm") continue;
      const y = d.x > LAKE_X - 5 ? 0 : BLOCK_HEIGHT;
      const k = r.next();
      const kind: GreenKind = d.kind === "palm" ? "palm" : k < 0.4 ? "neem" : k < 0.68 ? "neem2" : "flower";
      list.push({ kind, x: d.x, y, z: d.z, rot: d.rot, scale: d.scale * (d.kind === "palm" ? 1 : 1.08), tint: kind === "flower" ? r.pick(bloom) : kind === "palm" ? "#b9d36a" : r.pick(leaf) });
    }
    for (const b of plan.blocks) if (b.kind === "park") {
      const n = low ? 260 : 1500;
      for (let i = 0; i < n; i++) {
        const x = r.range(b.x0 + 3.2, b.x1 - 3.2), z = r.range(b.z0 + 3.2, b.z1 - 3.2);
        if (plan.mounds.some((m) => Math.hypot(m.x - x, m.z - z) < m.r) || plan.ramps.some((p) => x > p.surface.x0 - 0.5 && x < p.surface.x1 + 0.5 && z > p.surface.z0 - 0.5 && z < p.surface.z1 + 0.5)) continue;
        list.push({ kind: "grass", x, y: BLOCK_HEIGHT - 0.03, z, rot: r.range(0, 6), scale: r.range(0.6, 1.25), tint: r.pick(["#a9c95c", "#93bb4e", "#bccf6a"]) });
      }
    }
    const wood: SurfaceOptions = { role: "notToys", low };
    const green: SurfaceOptions = { role: "notToys", sway: 0.022, tint: true, cutout: true, map: atlas, low };
    const woodM = surface(wood), woodD = shadowOf(wood), leafM = surface(green), leafD = shadowOf(green);
    const still: SurfaceOptions = { ...green, sway: 0 };
    const stillM = surface(still), stillD = shadowOf(still);
    const shapes: Record<GreenKind, { wood?: Geo; leaves: Geo }> = {
      neem: tree("neem", low), neem2: tree("neem2", low), flower: tree("flower", low), palm: palm(), creeper: { leaves: creeper() }, bush: { leaves: bush() }, grass: { leaves: tuft() },
    };
    for (const kind of Object.keys(shapes) as GreenKind[]) {
      const mine = list.filter((p) => p.kind === kind);
      if (!mine.length) continue;
      // Split by part of the city, so plants behind the camera are not drawn.
      const cells = new Map<string, Green[]>();
      for (const p of mine) {
        const key = `${Math.floor((p.x + 260) / 130)},${Math.floor((p.z + 260) / 130)}`;
        const cell = cells.get(key);
        if (cell) cell.push(p);
        else cells.set(key, [p]);
      }
      const s = shapes[kind];
      const flat = kind === "creeper" || kind === "bush";
      const parts = [[s.leaves, flat ? stillM : leafM, flat ? stillD : leafD, true], ...(s.wood ? [[s.wood, woodM, woodD, false] as const] : [])] as const;
      for (const [geo, m, d, leafy] of parts) {
        const shape = geo.build({ uv: leafy });
        for (const cell of cells.values()) {
          const mesh = new InstancedMesh(shape, m, cell.length);
          mesh.customDepthMaterial = d;
          cell.forEach((p, i) => {
            OBJ.position.set(p.x, p.y, p.z);
            OBJ.rotation.set(0, p.rot, 0);
            OBJ.scale.setScalar(p.scale);
            OBJ.updateMatrix();
            mesh.setMatrixAt(i, OBJ.matrix);
            if (leafy) mesh.setColorAt(i, COL.set(p.tint));
          });
          mesh.castShadow = kind !== "grass" && !(low && flat);
          mesh.receiveShadow = true;
          mesh.computeBoundingSphere();
          this.group.add(mesh);
        }
      }
    }
  }
}
