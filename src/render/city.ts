/** Turns the city plan into 3D: roads, houses, shops, temple, clock tower, stalls and steps. */
import { BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, type Texture } from "three";
import {
  BLOCK_HEIGHT, CHOWK, FLYOVER, FLYOVER_PILLARS, HALF_X, HALF_Z, LAKE_X, ROAD_X, ROAD_Z, SIDEWALK, type Block, type Building, type CityPlan, type Decor, type Side,
} from "../sim/plan";
import { Rng } from "../sim/rng";
import { moundShape } from "../sim/world";
import { Geo, glass, glow, mix, rgb, S, shade, type P3, type RGB } from "./geo";
import type { Green } from "./plants";
import { SIGN_COUNT, signUv } from "./signs";
import { chhatri } from "./sky";
import { shadowOf, surface, type SurfaceOptions } from "./surfaces";
import type { Theme } from "./theme";

const TURN: Record<Side, number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
const INK = rgb("#2b2430");
const STONE = rgb("#e3c79a");
const WHITE = rgb("#fbf4e4");
const GOLD = rgb("#f2b632");
const WOOD = rgb("#8a5a35");
const TAR: RGB = [0.27, 0.27, 0.27];
const ONE: RGB = [1, 1, 1];

export interface CityMeshes {
  group: Group;
  /** Creepers and bushes that grow on the houses. */
  greens: Green[];
  /** Show tiny details only close to this spot, and windows only up to `far`. */
  near(x: number, z: number, reach: number, far: number): void;
}

export function buildCity(plan: CityPlan, theme: Theme, art: { signs: Texture; murals: Texture; rangoli: Texture }, low: boolean): CityMeshes {
  const group = new Group();
  const greens: Green[] = [];
  const o: SurfaceOptions = { city: true, low };
  const wall = surface(o), shadow = shadowOf(o);
  const ground = surface({ low });
  const decal = surface({ low });
  decal.polygonOffset = true;
  decal.polygonOffsetFactor = -2;
  decal.polygonOffsetUnits = -4;
  // Houses, their details, and things in the street. Houses throw shadows through simple boxes: nobody sees the difference, and phones stay fast.
  const chunks = Array.from({ length: plan.chunkCount }, () => new Geo());
  const details = Array.from({ length: plan.chunkCount }, () => new Geo());
  const street = Array.from({ length: plan.chunkCount }, () => new Geo());
  const boxes = Array.from({ length: plan.chunkCount }, () => new Geo());
  // Very small things: shop goods, railings, slats. Only shown when you are close.
  const tiny = Array.from({ length: plan.chunkCount }, () => new Geo());
  details.forEach((d, i) => (d.tiny = tiny[i]!));
  const signs = new Geo(), murals = new Geo(), floor = new Geo(), paint = new Geo();
  signs.s = S.plastic;
  murals.s = S.plaster;

  drawGround(floor, paint, plan, theme);
  plan.buildings.forEach((b) => building(chunks[b.chunk]!, details[b.chunk]!, boxes[b.chunk]!, signs, murals, greens, b, plan.blocks[b.chunk]?.name ?? "", theme));
  plan.decor.forEach((d, n) => decorate(street[d.chunk]!, signs, d, n, theme));
  plan.blocks.forEach((b, n) => {
    if (b.kind === "chowk") clockTower(street[n]!);
    if (b.kind === "temple") temple(street[n]!, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2 - 4);
  });
  flyover(street[28]!, paint);
  ramps(street[16]!, plan, theme);
  for (const m of plan.mounds) mound(floor, m.x, m.z, m.r, m.h, rgb(m.h === 2.1 ? theme.dirt : theme.grass), m.h !== 2.1);
  ghat(street[28]!, theme);
  bunting(details[28]!, plan, theme);

  const add = (g: Geo, m: ReturnType<typeof surface>, uv: boolean, cast: boolean): Mesh | null => {
    if (!g.vertices) return null;
    const mesh = new Mesh(g.build({ uv }), m);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    if (cast) mesh.customDepthMaterial = shadow;
    group.add(mesh);
    return mesh;
  };
  add(floor, ground, false, false);
  add(paint, decal, false, false);
  chunks.forEach((c) => add(c, wall, false, false));
  // On phones, stalls and lamps throw no shadow, and distant ones are left out.
  const small = street.map((c) => add(c, wall, false, !low)).filter((m) => m !== null);
  const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const c of boxes) {
    if (!c.vertices) continue;
    const m = new Mesh(c.build(), unseen);
    m.castShadow = true;
    m.customDepthMaterial = shadow;
    m.renderOrder = -5;
    group.add(m);
  }
  const mid = details.map((c) => add(c, wall, false, false)).filter((m) => m !== null);
  const near = tiny.map((c) => add(c, wall, false, false)).filter((m) => m !== null);
  add(signs, surface({ ...o, map: art.signs }), true, false);
  add(murals, surface({ ...o, map: art.murals }), true, false);
  group.add(wires(plan));
  const rug = new Geo();
  rug.s = S.cloth;
  rug.disc(CHOWK.x, BLOCK_HEIGHT + 0.014, CHOWK.z, 17, 48, ONE);
  const pattern = surface({ low, map: art.rangoli, transparent: true });
  pattern.polygonOffset = true;
  pattern.polygonOffsetFactor = -3;
  pattern.polygonOffsetUnits = -6;
  add(rug, pattern, true, false);
  return {
    group, greens,
    near(x, z, reach, far) {
      const show = (list: Mesh[], limit: number) => {
        for (const m of list) {
          const s = m.geometry.boundingSphere!;
          m.visible = Math.hypot(s.center.x - x, s.center.z - z) - s.radius < limit;
        }
      };
      show(near, reach);
      show(mid, far);
      if (low) show(small, far + 40);
    },
  };
}

/* ------------------------------------------------------------------- ground */

function drawGround(g: Geo, paint: Geo, plan: CityPlan, t: Theme) {
  const pave = rgb(t.paving);
  const x0 = ROAD_X[0] - HALF_X[0], x1 = ROAD_X[5] + HALF_X[5];
  const z0 = ROAD_Z[0] - HALF_Z[0], z1 = ROAD_Z[5] + HALF_Z[5];
  // Land around the city, in strips so nothing overlaps the lake.
  g.s = S.dirt;
  g.floor(-300, LAKE_X, z1, 300, 0, rgb(t.dirt));
  g.floor(-300, LAKE_X, -300, z0, 0, rgb(t.dirt));
  g.floor(-300, x0, z0, z1, 0, rgb(t.dirt));
  g.s = S.tiles;
  g.floor(x1, LAKE_X, z0, z1, 0, pave);
  g.s = S.road;
  for (let j = 0; j < 6; j++) {
    g.floor(x0, x1, ROAD_Z[j]! - HALF_Z[j]!, ROAD_Z[j]! + HALF_Z[j]!, 0, TAR);
    if (j < 5) for (let i = 0; i < 6; i++) g.floor(ROAD_X[i]! - HALF_X[i]!, ROAD_X[i]! + HALF_X[i]!, ROAD_Z[j]! + HALF_Z[j]!, ROAD_Z[j + 1]! - HALF_Z[j + 1]!, 0, TAR);
  }
  for (const b of plan.blocks) block(g, b, t);
  markings(paint);
}

function block(g: Geo, b: Block, t: Theme) {
  const y = BLOCK_HEIGHT;
  const s = SIDEWALK;
  const pave = rgb(t.paving, 1.06);
  g.s = S.tiles;
  const inner = b.kind === "park" ? rgb(t.grass) : b.kind === "yard" ? rgb(t.dirt) : b.kind === "homes" ? rgb(t.dirt, 1.08) : b.kind === "chowk" ? rgb("#dcc39c") : rgb(t.paving, 0.95);
  g.floor(b.x0, b.x1, b.z0, b.z0 + s, y, pave);
  g.floor(b.x0, b.x1, b.z1 - s, b.z1, y, pave);
  g.floor(b.x0, b.x0 + s, b.z0 + s, b.z1 - s, y, pave);
  g.floor(b.x1 - s, b.x1, b.z0 + s, b.z1 - s, y, pave);
  g.s = b.kind === "park" ? S.grass : b.kind === "yard" || b.kind === "homes" ? S.dirt : b.kind === "chowk" || b.kind === "temple" ? S.plaza : S.tiles;
  g.floor(b.x0 + s, b.x1 - s, b.z0 + s, b.z1 - s, y, inner);
  g.s = S.stone;
  // Black and white kerb stones, like every Indian city.
  const step = 1.5;
  const kerb = (n: number) => (n % 2 ? rgb("#f4efe2") : rgb("#3a3540"));
  for (let k = 0, x = b.x0; x < b.x1 - 0.01; x += step, k++) {
    const e = Math.min(b.x1, x + step);
    g.quad([x, 0, b.z1], [e, 0, b.z1], [e, y, b.z1], [x, y, b.z1], kerb(k));
    g.quad([e, 0, b.z0], [x, 0, b.z0], [x, y, b.z0], [e, y, b.z0], kerb(k));
    g.floor(x, e, b.z1 - 0.28, b.z1, y + 0.012, kerb(k));
    g.floor(x, e, b.z0, b.z0 + 0.28, y + 0.012, kerb(k));
  }
  for (let k = 0, z = b.z0; z < b.z1 - 0.01; z += step, k++) {
    const e = Math.min(b.z1, z + step);
    g.quad([b.x1, 0, e], [b.x1, 0, z], [b.x1, y, z], [b.x1, y, e], kerb(k));
    g.quad([b.x0, 0, z], [b.x0, 0, e], [b.x0, y, e], [b.x0, y, z], kerb(k));
    g.floor(b.x1 - 0.28, b.x1, z, e, y + 0.012, kerb(k));
    g.floor(b.x0, b.x0 + 0.28, z, e, y + 0.012, kerb(k));
  }
}

function markings(p: Geo) {
  const line = rgb("#f1e8d2", 0.85);
  p.s = S.line;
  const y = 0.015;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) {
    if (j === 3) continue; // The flyover road has its own lines.
    for (let x = ROAD_X[i]! + HALF_X[i]! + 7; x < ROAD_X[i + 1]! - HALF_X[i + 1]! - 8; x += 7) p.floor(x, x + 3, ROAD_Z[j]! - 0.09, ROAD_Z[j]! + 0.09, y, line);
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    for (let z = ROAD_Z[j]! + HALF_Z[j]! + 7; z < ROAD_Z[j + 1]! - HALF_Z[j + 1]! - 8; z += 7) p.floor(ROAD_X[i]! - 0.09, ROAD_X[i]! + 0.09, z, z + 3, y, line);
  }
  // Zebra crossings at the four corners of the clock tower square.
  for (const i of [2, 3]) for (const j of [2, 3]) {
    const X = ROAD_X[i]!, Z = ROAD_Z[j]!, hx = HALF_X[i]!, hz = HALF_Z[j]!;
    for (const s of [-1, 1]) {
      for (let x = X - hx + 0.8; x < X + hx - 0.6; x += 1.5) p.floor(x, x + 0.75, Z + s * (hz + 2.6) - 1.3, Z + s * (hz + 2.6) + 1.3, y, line);
      for (let z = Z - hz + 0.8; z < Z + hz - 0.6; z += 1.5) {
        if (j === 3 && Math.abs(z + 0.4 - Z) < FLYOVER.half + 0.4) continue;
        p.floor(X + s * (hx + 2.6) - 1.3, X + s * (hx + 2.6) + 1.3, z, z + 0.75, y, line);
      }
    }
  }
}

function mound(g: Geo, x: number, z: number, r: number, h: number, c: RGB, grass: boolean) {
  const rings = 9, seg = 28;
  g.s = grass ? S.grass : S.dirt;
  const at = (i: number, k: number): P3 => {
    const d = i / rings;
    const a = (k / seg) * Math.PI * 2;
    return [x + Math.sin(a) * d * r, BLOCK_HEIGHT + h * moundShape(d) + 0.01, z + Math.cos(a) * d * r];
  };
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const tone = 0.94 + ((i * 7 + k * 3) % 5) * 0.025;
    g.quad(at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), at(i, k), shade(c, tone), shade(c, tone * 1.03));
  }
}

/* ---------------------------------------------------------------- buildings */

interface Style {
  wall: RGB; trim: RGB; dado: RGB; shutter: RGB; arch: boolean; chajja: boolean; balcony: boolean; bands: boolean; rail: RGB; haveli: boolean;
}
const SHOP_DEPTH = 1.7;
const SHOP_TOP = 3.1;

function building(g: Geo, fine: Geo, cast: Geo, signs: Geo, murals: Geo, greens: Green[], b: Building, street: string, t: Theme) {
  const r = new Rng(b.seed);
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const W = b.x1 - b.x0, D = b.z1 - b.z0;
  const wall = rgb(r.pick(t.streets[street] ?? t.walls), r.range(0.92, 1.05));
  const haveli = b.floors >= 3 && r.chance(0.42);
  const s: Style = {
    wall, trim: rgb(haveli ? "#fbf0d8" : r.pick(t.trims)), dado: rgb(r.pick(t.dados)), shutter: rgb(r.pick(t.shutters)),
    arch: haveli || r.chance(0.3), chajja: r.chance(0.6), balcony: !haveli && r.chance(0.6), bands: haveli || r.chance(0.7), rail: rgb(r.pick(t.shutters)), haveli,
  };
  const H = b.height;
  const spin = TURN[b.front];
  const side = b.front === "n" || b.front === "s";
  const w = side ? W : D, dp = side ? D : W;
  // Everything on the front is drawn with z = 0 at the street wall and the house behind it.
  const front = [cx + Math.sin(spin) * (dp / 2), 0, cz + Math.cos(spin) * (dp / 2), spin] as const;
  const at = (x: number, y: number, z: number): P3 => [front[0] + x * Math.cos(spin) + z * Math.sin(spin), y, front[2] + z * Math.cos(spin) - x * Math.sin(spin)];

  g.s = S.plaster;
  fine.s = S.stone;
  g.in(...front, () => {
    if (b.shop) {
      // The upper floors stand over an open shop.
      g.box(0, SHOP_TOP, -dp / 2, w, H - SHOP_TOP, dp, wall, { top: rgb("#b99f7c") });
      g.box(0, 0, -(dp + SHOP_DEPTH) / 2, w, SHOP_TOP, dp - SHOP_DEPTH, wall, { skip: "tb" });
      for (const x of [-w / 2 + 0.11, w / 2 - 0.11]) g.box(x, 0, -SHOP_DEPTH / 2, 0.22, SHOP_TOP, SHOP_DEPTH, wall, { skip: "tbn" });
    } else g.box(0, 0, -dp / 2, w, H, dp, wall, { top: rgb("#b99f7c"), skip: "b" });
  });
  cast.in(cx, 0, cz, 0, () => cast.box(0, b.shop ? SHOP_TOP : 0, 0, W, H + 0.85 - (b.shop ? SHOP_TOP : 0), D, ONE, { skip: "b" }));
  if (b.shop) cast.in(...front, () => {
    cast.box(0, 0, -(dp + SHOP_DEPTH) / 2, w, SHOP_TOP, dp - SHOP_DEPTH, ONE, { skip: "tb" });
    cast.sheet([w / 2 - 0.1, 2.3, 1.48], [-w / 2 + 0.1, 2.3, 1.48], [-w / 2 + 0.1, 2.78, 0], [w / 2 - 0.1, 2.78, 0], ONE);
  });
  g.in(cx, 0, cz, 0, () => {
    const p = mix(wall, WHITE, 0.22);
    for (const [x, z, a, d] of [[0, D / 2 - 0.1, W, 0.2], [0, -D / 2 + 0.1, W, 0.2], [W / 2 - 0.1, 0, 0.2, D - 0.4], [-W / 2 + 0.1, 0, 0.2, D - 0.4]] as const) g.box(x, H, z, a, 0.85, d, p, { skip: "b" });
    g.as(S.stone, () => {
      // Cornice all around the top.
      for (const [x, z, a, d] of [[0, D / 2 + 0.1, W + 0.4, 0.2], [0, -D / 2 - 0.1, W + 0.4, 0.2], [W / 2 + 0.1, 0, 0.2, D], [-W / 2 - 0.1, 0, 0.2, D]] as const) g.box(x, H - 0.06, z, a, 0.2, d, s.trim);
    });
    roof(g, r, W, D, H, t);
    if (haveli) {
      const k = Math.min(0.78, W / 12, D / 12);
      const c = mix(wall, WHITE, 0.4), d = r.chance(0.5) ? s.trim : wall;
      for (const [a, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const px = a * (W / 2 - k * 1.3), pz = q * (D / 2 - k * 1.3);
        chhatri(g, px, H + 0.85, pz, k, c, d, 9);
        cast.in(cx, 0, cz, 0, () => cast.cyl(px, H + 0.85 + k * 1.5, pz, k, 0.05, k * 1.5, 5, ONE));
      }
      g.s = S.plaster;
    }
  });
  const face = (which: Side, main: boolean) => {
    const alongX = which === "n" || which === "s";
    const fw = alongX ? W : D;
    const out = alongX ? D / 2 : W / 2;
    const q = TURN[which];
    const pos = [cx + Math.sin(q) * out, 0, cz + Math.cos(q) * out, q] as const;
    // Some blank side walls carry a big painting.
    if (!main && fw > 8 && H > 9 && r.chance(0.34)) {
      const size = Math.min(fw - 1.6, H - 3.4, 7.5);
      const n = r.int(0, 3), u = (n % 2) / 2, v = 1 - Math.floor(n / 2) / 2;
      murals.in(...pos, () => murals.panel(-size / 2, size / 2, 2.3, 2.3 + size, 0.03, ONE, ONE, [u + 0.003, v - 0.497, u + 0.497, v - 0.003]));
      fine.in(...pos, () => {
        fine.box(0, 2.3 + size, 0.08, size + 0.4, 0.18, 0.16, s.trim, { skip: "n" });
        fine.box(0, 2.1, 0.08, size + 0.4, 0.18, 0.16, s.trim, { skip: "n" });
        for (const e of [-1, 1]) fine.box((e * (size + 0.2)) / 2, 2.2, 0.08, 0.18, size + 0.2, 0.16, s.trim, { skip: "ntb" });
      });
      return;
    }
    g.in(...pos, () => fine.in(...pos, () => cast.in(...pos, () => facade(g, fine, cast, r, b, fw, s, main, t, main ? (x, y, z, k) => {
      const p = at(x, y, z);
      greens.push({ kind: k === "bush" ? "bush" : "creeper", x: p[0], y: p[1], z: p[2], rot: spin, scale: k === "bush" ? r.range(0.55, 0.8) : r.range(0.85, 1.25), tint: k === "bush" ? "#86b04e" : r.pick(["#ff3f8e", "#ff5fa8", "#e052d8", "#ff7a3c"]) });
    } : null))));
  };
  face(b.front, true);
  if (b.shop) signs.in(...front, () => shopBoards(signs, b, w));
  for (const e of b.exposed) face(e, false);
  // Plain back wall, only a few small windows (seen from courtyards).
  const back: Side = b.front === "n" ? "s" : b.front === "s" ? "n" : b.front === "e" ? "w" : "e";
  const q = TURN[back];
  fine.in(cx + Math.sin(q) * (dp / 2), 0, cz + Math.cos(q) * (dp / 2), q, () => {
    for (let f = 0; f < b.floors; f++) for (const x of [-w * 0.25, w * 0.25]) if (r.chance(0.7)) {
      fine.panel(x - 0.55, x + 0.55, f * 3.2 + 1, f * 3.2 + 2.4, 0.03, s.trim);
      fine.as(glass(r.next()), () => fine.panel(x - 0.42, x + 0.42, f * 3.2 + 1.12, f * 3.2 + 2.28, 0.05, PANE));
    }
    fine.as(S.paint, () => fine.tube([[w * 0.42, 0.1, 0.1], [w * 0.42, H, 0.1]], 0.055, 6, rgb("#7d8a86")));
  });
}
const PANE = rgb("#33505e");

export const shopBays = (w: number) => Math.max(1, Math.round(w / 5.4));
type Grow = ((x: number, y: number, z: number, kind: "bush" | "creeper") => void) | null;

function facade(big: Geo, g: Geo, cast: Geo, r: Rng, b: Building, w: number, s: Style, main: boolean, t: Theme, grow: Grow) {
  const hw = w / 2;
  const shop = main && b.shop;
  g.s = S.stone;
  if (!shop) g.box(0, 0, 0.05, w - 0.02, 1.0, 0.1, s.dado, { skip: "nb" });
  if (s.bands) for (let f = 1; f < b.floors; f++) {
    g.box(0, f * 3.2 - 0.12, 0.08, w, 0.2, 0.18, s.trim, { skip: "n" });
    // Small teeth under the ledge.
    if (main && s.haveli) g.small((g) => {
      for (let x = -hw + 0.3; x < hw - 0.1; x += 0.55) g.box(x, f * 3.2 - 0.3, 0.07, 0.18, 0.18, 0.14, s.trim, { skip: "ntb" });
    });
  }
  if (s.haveli) for (const x of [-hw + 0.16, hw - 0.16]) g.box(x, shop ? SHOP_TOP : 0, 0.06, 0.32, b.height - (shop ? SHOP_TOP : 0), 0.12, s.trim, { skip: "ntb" });
  if (shop) shopFronts(big, g, r, w, t);
  const cols = Math.max(2, Math.floor((w - 0.6) / 2.7));
  const gap = w / cols;
  const doorAt = main && !b.shop ? r.int(0, cols - 1) : -1;
  const bay = main && s.haveli && cols >= 3 ? Math.floor(cols / 2) : -1;
  for (let f = shop ? 1 : 0; f < b.floors; f++) {
    const y = f * 3.2;
    const hasBalcony = main && s.balcony && f > 0 && r.chance(0.75);
    if (hasBalcony) cast.box(0, y - 0.05, 0.55, Math.min(w - 0.8, gap * Math.max(2, cols - 1)), 0.6, 1.1, ONE, { skip: "nb" });
    if (hasBalcony) balcony(big, g, r, y, Math.min(w - 0.8, gap * Math.max(2, cols - 1)), s, t, grow);
    for (let k = 0; k < cols; k++) {
      const x = -hw + gap * (k + 0.5);
      if (f === 0 && k === doorAt) door(g, r, x, s, grow);
      else if (k === bay && f >= 1 && f < b.floors) {
        if (f === 1 || f === b.floors - 1) {
          jharokha(big, g, r, x, y, s);
          cast.box(x, y + 0.2, 0.47, 1.9, 3.0, 0.95, ONE, { skip: "nb" });
        }
      } else if (hasBalcony && k === Math.floor(cols / 2)) openWindow(big, g, r, x, y + 0.1, 1.15, 2.2, s, false, main);
      else openWindow(big, g, r, x, y + 0.95, 1.1, 1.45, s, !hasBalcony, main);
    }
  }
  if (main) {
    if (r.chance(0.3)) {
      // Air cooler with a drip stain.
      const x = r.pick([-1, 1]) * (hw - 0.75), y = 3.2 * r.int(1, b.floors - 1) + 0.35;
      big.as(S.paint, () => big.rbox(x, y, 0.32, 0.85, 0.6, 0.6, 0.05, rgb("#e6e0d2")));
      g.as(S.rubber, () => {
        for (let k = 0; k < 5; k++) g.panel(x - 0.34, x + 0.34, y - 0.22 + k * 0.1, y - 0.17 + k * 0.1, 0.63, rgb("#8d8a84"));
      });
    }
    g.as(S.paint, () => g.tube([[hw - 0.1, 0.05, 0.14], [hw - 0.1, b.height, 0.14]], 0.05, 6, rgb("#8a9690")));
    if (grow && r.chance(0.2)) grow(r.range(-hw + 1.2, hw - 1.2), b.height + 0.8, 0.12, "creeper");
  }
}

function balcony(big: Geo, g: Geo, r: Rng, y: number, bw: number, s: Style, t: Theme, grow: Grow) {
  big.as(S.stone, () => big.box(0, y - 0.05, 0.55, bw, 0.14, 1.1, s.trim));
  g.as(S.paint, () => {
    g.box(0, y + 0.98, 1.04, bw, 0.07, 0.08, s.rail);
    for (const x of [-bw / 2 + 0.035, bw / 2 - 0.035]) {
      g.box(x, y + 0.98, 0.55, 0.07, 0.07, 1.0, s.rail);
      for (let k = 0; k < 4; k++) g.box(x, y + 0.09, 0.2 + k * 0.24, 0.035, 0.9, 0.035, s.rail, { skip: "tb" });
    }
    const bars = Math.floor(bw / 0.36);
    g.small((g) => {
    for (let k = 0; k <= bars; k++) {
      const x = -bw / 2 + 0.04 + ((bw - 0.08) * k) / bars;
      g.box(x, y + 0.09, 1.04, 0.035, 0.9, 0.035, s.rail, { skip: "tbn" });
      if (k < bars) g.box(x + (bw - 0.08) / bars / 2, y + 0.42, 1.04, (bw - 0.08) / bars, 0.03, 0.03, s.rail, { skip: "nb" });
    }
    });
  });
  if (r.chance(0.6)) {
    // Washing or a carpet hung over the rail.
    const x = r.range(-bw / 2 + 0.7, bw / 2 - 0.7), c = rgb(r.pick(t.cloth)), c2 = rgb(r.pick(t.cloth));
    g.as(S.cloth, () => {
      for (let k = 0; k < 5; k++) g.quad([x - 0.55 + k * 0.22, y + 0.2 + (k % 2) * 0.03, 1.13], [x - 0.33 + k * 0.22, y + 0.2 + ((k + 1) % 2) * 0.03, 1.13], [x - 0.33 + k * 0.22, y + 1.07, 1.1], [x - 0.55 + k * 0.22, y + 1.07, 1.1], k % 2 ? c2 : c);
    });
  }
  for (const x of [-bw / 2 + 0.35, 0, bw / 2 - 0.35]) g.shell([[[x - 0.09, y - 0.8, 0.02], [x + 0.09, y - 0.8, 0.02]], [[x - 0.09, y - 0.5, 0.2], [x + 0.09, y - 0.5, 0.2]], [[x - 0.09, y - 0.06, 0.92], [x + 0.09, y - 0.06, 0.92]]], () => s.trim, 0.8);
  if (grow && r.chance(0.42)) grow(r.range(-bw / 2 + 0.9, bw / 2 - 0.9), y + 1.05, 1.02, "creeper");
  if (grow) for (let k = 0; k < 2; k++) if (r.chance(0.5)) {
    const x = r.pick([-1, 1]) * (bw / 2 - 0.4 - k * 0.5);
    g.as(S.matte, () => g.cyl(x, y + 0.09, 0.75, 0.13, 0.18, 0.3, 8, rgb("#b5532f")));
    grow(x, y + 0.34, 0.75, "bush");
  }
}

/** Carved window that stands out from the wall, with its own little dome. */
function jharokha(big: Geo, g: Geo, r: Rng, x: number, y: number, s: Style) {
  const w = 2.0, d = 0.95;
  big.as(S.stone, () => big.in(x, y, 0, 0, () => {
    big.box(0, 0.35, d / 2, w, 0.16, d + 0.16, s.trim);
    big.box(0, 0.5, d / 2, w - 0.1, 0.55, d - 0.06, s.trim, { skip: "nb" });
    big.box(0, 2.45, d / 2, w + 0.1, 0.16, d + 0.2, s.trim);
    // Curved roof.
    const n = 9;
    const rows = [[1.16, 0], [1.12, 0.12], [0.86, 0.42], [0.5, 0.68], [0.16, 0.82], [0.02, 0.86]].map(([k, h]): P3[] => Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * (1 - i / n);
      return [Math.cos(a) * (w / 2) * k!, 2.6 + h!, Math.sin(a) * d * 1.12 * k!];
    }));
    big.skin(rows, () => s.trim);
    // Brackets that taper back into the wall.
    big.skin([[1, 0], [0.82, -0.3], [0.42, -0.62], [0.12, -0.8]].map(([k, h]): P3[] => Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * (i / n);
      return [Math.cos(a) * (w / 2) * k!, 0.36 + h!, Math.sin(a) * d * k!];
    })), (q) => shade(s.trim, 1 - q * 0.08));
  }));
  g.as(S.brass, () => g.lathe(x, y + 3.44, 0.06, [[0.05, 0], [0.1, 0.1], [0.03, 0.2], [0.001, 0.42]], 7, GOLD));
  g.as(S.stone, () => {
    for (const p of [-w / 2 + 0.08, -0.33, 0.33, w / 2 - 0.08]) g.lathe(x + p, y + 1.05, d - 0.08, [[0.075, 0], [0.05, 0.1], [0.045, 0.7], [0.075, 0.82], [0.06, 1.4]], 7, s.trim);
    for (const q of [-1, 1]) g.box(x + q * (w / 2 - 0.08), y + 1.05, d / 2, 0.08, 1.42, d - 0.2, s.trim, { skip: "tb" });
    // Latticed panel.
    for (let k = 0; k < 7; k++) g.box(x - w / 2 + 0.25 + k * 0.25, y + 0.58, d - 0.01, 0.12, 0.38, 0.05, shade(s.wall, 0.9), { skip: "ntb" });
  });
  g.as(glass(r.next()), () => g.panel(x - w / 2 + 0.1, x + w / 2 - 0.1, y + 1.05, y + 2.45, d - 0.24, PANE, shade(PANE, 1.3)));
  for (const p of [-0.66, 0, 0.66]) g.as(S.stone, () => {
    const n = 7;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI, q = ((k + 1) / n) * Math.PI;
      const at = (t: number): P3 => [x + p + Math.cos(t) * 0.27, y + 2.05 + Math.sin(t) * (0.27 + 0.05 * Math.cos(t * 6)), d - 0.1];
      const top = (t: number): P3 => [x + p + Math.cos(t) * 0.33, y + 2.46, d - 0.1];
      g.quad(at(q), at(a), top(a), top(q), s.trim);
    }
  });
}

function openWindow(big: Geo, g: Geo, r: Rng, x: number, y: number, w: number, h: number, s: Style, extras: boolean, main: boolean) {
  const hw = w / 2;
  g.s = S.stone;
  if (main) {
    // Frame with real depth.
    for (const q of [-1, 1]) g.box(x + q * (hw + 0.06), y - 0.05, 0.07, 0.13, h + 0.1, 0.14, s.trim, { skip: "nb" });
    if (!s.arch) g.box(x, y + h, 0.07, w + 0.24, 0.13, 0.14, s.trim, { skip: "n" });
  } else g.panel(x - hw - 0.12, x + hw + 0.12, y - 0.1, y + h + 0.1, 0.03, s.trim);
  const pane = glass(r.next());
  g.as(pane, () => g.panel(x - hw, x + hw, y, y + h, 0.04, PANE, shade(PANE, 1.35)));
  if (s.arch) {
    const n = 8;
    const cusp = (a: number) => 1 + 0.09 * Math.abs(Math.cos(a * 2.5));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI, q = ((k + 1) / n) * Math.PI;
      const at = (t: number, m: number, e: number, z: number): P3 => [x + Math.cos(t) * (hw * m + e), y + h + Math.sin(t) * (0.5 * m + e), z];
      g.as(pane, () => g.tri([x, y + h, 0.04], at(a, 1, 0, 0.04), at(q, 1, 0, 0.04), shade(PANE, 1.35)));
      g.quad(at(q, 0.97 / cusp(q), 0, 0.12), at(a, 0.97 / cusp(a), 0, 0.12), at(a, 1, 0.13, 0.12), at(q, 1, 0.13, 0.12), s.trim);
    }
  }
  g.as(S.wood, () => {
    g.panel(x - 0.03, x + 0.03, y, y + h, 0.06, s.shutter);
    g.panel(x - hw, x + hw, y + h * 0.62, y + h * 0.62 + 0.06, 0.06, s.shutter);
  });
  if (!extras) return;
  if (r.chance(0.6)) g.as(S.wood, () => {
    for (const side of [-1, 1]) {
      // Wooden shutters with slats, standing half open.
      const a: P3 = [x + side * (hw + 0.1), y, 0.12], b: P3 = [x + side * (hw + 0.52), y, 0.34];
      const up = (p: P3, q: number): P3 => [p[0], y + h * q, p[2]];
      if (side > 0) g.sheet(a, b, up(b, 1), up(a, 1), s.shutter);
      else g.sheet(b, a, up(a, 1), up(b, 1), s.shutter);
      if (main) g.small((g) => {
      for (let k = 0; k < 6; k++) {
        const m = (q: number, z: number): P3 => [a[0] + (b[0] - a[0]) * q, y + h * (0.1 + k * 0.14), a[2] + (b[2] - a[2]) * q + z];
        g.beam(m(0.12, 0.02), m(0.88, 0.02), 0.045, shade(s.shutter, 0.72));
      }
      });
    }
  });
  g.s = S.stone;
  g.box(x, y - 0.2, 0.14, w + 0.4, 0.12, 0.3, s.trim, { skip: "n" });
  if (s.chajja && !s.arch) big.as(S.stone, () => {
    const a = w / 2 + 0.3, t = y + h + 0.3;
    big.shell([[[x - a, t - 0.16, 0.72], [x + a, t - 0.16, 0.72]], [[x - a, t + 0.05, 0.02], [x + a, t + 0.05, 0.02]]], () => s.trim, 0.6);
  });
}

function door(g: Geo, r: Rng, x: number, s: Style, grow: Grow) {
  g.s = S.stone;
  for (const q of [-1, 1]) g.box(x + q * 0.74, 0, 0.13, 0.2, 2.5, 0.26, s.trim, { skip: "nb" });
  g.box(x, 2.5, 0.15, 1.9, 0.24, 0.34, s.trim, { skip: "n" });
  g.as(S.wood, () => {
    g.panel(x - 0.64, x + 0.64, 0.25, 2.5, 0.05, s.shutter);
    for (const px of [-0.32, 0.32]) for (const y of [0.42, 1.12, 1.82]) g.box(x + px, y, 0.07, 0.42, 0.52, 0.05, shade(s.shutter, 1.25), { skip: "n" });
    g.box(x, 0.25, 0.08, 0.05, 2.25, 0.06, shade(s.shutter, 0.6), { skip: "ntb" });
  });
  g.as(S.brass, () => {
    for (const px of [-0.09, 0.09]) g.ball(x + px, 1.4, 0.13, 0.035, 0.035, 0.03, GOLD, 7);
  });
  g.box(x, 0, 0.5, 2.0, 0.16, 0.75, STONE);
  g.box(x, 0.16, 0.3, 1.75, 0.12, 0.42, STONE);
  // Flower string over the door.
  g.small((g) => g.as(S.cloth, () => {
    if (r.chance(0.75)) for (let k = 0; k < 11; k++) {
      const u = k / 10 - 0.5;
      g.blob(x + u * 1.5, 2.42 - (0.25 - u * u) * 0.55, 0.3, 0.08, 0.08, 0.08, k % 2 ? rgb("#ff8a1c") : rgb("#ffc93a"), { dark: 0.75 });
    }
  }));
  if (r.chance(0.6)) {
    const px = x + r.pick([-1, 1]) * 1.25;
    g.as(S.matte, () => g.lathe(px, 0, 0.45, [[0.16, 0], [0.24, 0.22], [0.2, 0.34], [0.24, 0.38]], 10, rgb("#b5532f")));
    grow?.(px, 0.32, 0.45, "bush");
  }
}

const GOODS = ["#f08a1c", "#ffc93a", "#d8334a", "#86a650", "#fbf4e4", "#2b6cb8", "#e6589b", "#7b3fa0", "#2f8f83"];
function shopFronts(big: Geo, g: Geo, r: Rng, w: number, t: Theme) {
  const n = shopBays(w);
  const bw = w / n;
  const back = -SHOP_DEPTH + 0.02;
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + bw * (k + 0.5);
    const iw = bw - 0.5;
    if (k > 0) big.as(S.plaster, () => big.box(x - bw / 2, 0, -SHOP_DEPTH / 2, 0.3, SHOP_TOP, SHOP_DEPTH, rgb("#d9c39a"), { skip: "tbn" }));
    g.as(S.tiles, () => g.floor(x - bw / 2, x + bw / 2, back, 0, 0.13, rgb("#b99a72")));
    if (r.chance(0.86)) {
      const warm = rgb(r.pick(["#ffdf9e", "#ffe9bf", "#d7f0e4", "#ffd0b0"]));
      // Bright back wall, shelves and goods: they glow a little, as if lit by the lamps inside.
      g.as(glow(0.055), () => g.panel(x - iw / 2 - 0.1, x + iw / 2 + 0.1, 0.13, SHOP_TOP, back, shade(warm, 0.7), warm));
      g.as(glow(0.6), () => g.rbox(x, SHOP_TOP - 0.14, -0.85, Math.min(1.3, iw * 0.5), 0.05, 0.07, 0.02, rgb("#fff1c9")));
      g.small((g) => {
      g.as(S.wood, () => {
        for (let s = 0; s < 4; s++) g.box(x, 0.62 + s * 0.56, back + 0.2, iw, 0.05, 0.36, WOOD, { skip: "nb" });
      });
      g.as(glow(0.028), () => {
        for (let s = 0; s < 4; s++) for (let q = 0.2; q < iw - 0.15; q += 0.27) if (r.chance(0.9)) {
          const c = rgb(r.pick(GOODS)), px = x - iw / 2 + q, y = 0.67 + s * 0.56, h = r.range(0.18, 0.42);
          if (r.chance(0.55)) g.box(px, y, back + 0.22, 0.2, h, 0.2, c, { skip: "nb" });
          else g.cyl(px, y, back + 0.22, 0.09, 0.09, h * 0.8, 7, c);
        }
      });
      });
      // Counter with sacks and fruit.
      const cx = x + iw * 0.12, cw = iw * 0.62;
      big.as(S.wood, () => big.box(cx, 0.13, -0.42, cw, 0.85, 0.6, rgb(r.pick(t.shutters)), { top: WOOD, skip: "b" }));
      g.small((g) => g.as(S.cloth, () => {
        for (let q = 0; q < Math.floor(cw / 0.5); q++) {
          const c = rgb(r.pick(GOODS)), px = cx - cw / 2 + 0.28 + q * 0.5;
          g.lathe(px, 0.98, -0.42, [[0.17, 0], [0.22, 0.1], [0.2, 0.14]], 9, rgb("#b98b4e"));
          for (let m = 0; m < 6; m++) g.blob(px + Math.cos(m * 1.05) * 0.1, 1.13 + (m === 5 ? 0.08 : 0), -0.42 + Math.sin(m * 1.05) * 0.1, 0.075, 0.07, 0.075, c, { dark: 0.6 });
        }
        for (let q = 0; q < 2; q++) if (r.chance(0.7)) {
          const px = x - iw * 0.36 + q * 0.5;
          g.lathe(px, 0.13, 0.35, [[0.2, 0], [0.26, 0.2], [0.24, 0.42], [0.28, 0.5]], 9, rgb("#d9bd84"));
          g.ball(px, 0.56, 0.35, 0.24, 0.12, 0.24, rgb(r.pick(["#d8334a", "#ffb02e", "#8a4a1c", "#86a650"])), 9);
        }
        // Things hanging from the ceiling.
        for (let q = 0; q < 5; q++) if (r.chance(0.6)) {
          const px = x - iw * 0.42 + q * iw * 0.21, c = rgb(r.pick(GOODS));
          const l = r.range(0.35, 0.75);
          g.sheet([px - 0.12, SHOP_TOP - 0.3 - l, -0.18], [px + 0.12, SHOP_TOP - 0.3 - l, -0.18], [px + 0.1, SHOP_TOP - 0.25, -0.18], [px - 0.1, SHOP_TOP - 0.25, -0.18], shade(c, 0.8), c);
        }
      }));
    } else {
      const c = rgb(r.pick(t.shutters), 1.1);
      g.as(S.paint, () => {
        for (let s = 0; s < 13; s++) g.quad([x - iw / 2, 0.13 + s * 0.23, -0.1], [x + iw / 2, 0.13 + s * 0.23, -0.1], [x + iw / 2, 0.36 + s * 0.23, -0.14], [x - iw / 2, 0.36 + s * 0.23, -0.14], shade(c, 0.72), c);
      });
    }
    awning(g, x, bw - 0.2, rgb(r.pick(t.cloth)));
  }
}

/** Striped cloth shade that sags a little, with a wavy edge. */
function awning(g: Geo, x: number, w: number, c1: RGB) {
  const n = Math.max(4, Math.round(w / 0.5));
  const at = (q: number): [number, number][] => {
    const sag = Math.sin(q * Math.PI) * 0.05;
    return [[2.86, 0.02], [2.68 - sag, 0.5], [2.5 - sag, 1.0], [2.36 - sag * 0.6, 1.5]];
  };
  g.s = S.cloth;
  for (let k = 0; k < n; k++) {
    const c = k % 2 ? WHITE : c1;
    const a = x - w / 2 + (w * k) / n, b = x - w / 2 + (w * (k + 1)) / n;
    const p = at(k / n), q = at((k + 1) / n);
    g.shell(p.map(([y, z], i): P3[] => [[a, y, z], [b, q[i]![0], q[i]![1]]]).reverse(), () => c, 0.45);
    const e = p[3]!, f = q[3]!, m = (a + b) / 2;
    g.quad([a, e[0] - 0.17, 1.5], [m, e[0] - 0.24, 1.5], [m, (e[0] + f[0]) / 2, 1.5], [a, e[0], 1.5], shade(c, 0.9), c);
    g.quad([m, e[0] - 0.24, 1.5], [b, f[0] - 0.17, 1.5], [b, f[0], 1.5], [m, (e[0] + f[0]) / 2, 1.5], shade(c, 0.9), c);
  }
  g.as(S.paint, () => {
    for (const px of [-w / 2 + 0.05, w / 2 - 0.05]) g.tube([[x + px, 0.1, 1.45], [x + px, 2.34, 1.45]], 0.032, 7, INK);
  });
  g.s = S.stone;
}

function shopBoards(signs: Geo, b: Building, w: number) {
  const n = shopBays(w);
  const bw = w / n;
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + bw * (k + 0.5);
    const sw = Math.min(bw - 0.3, 5);
    const sh = sw / 4;
    const uv = signUv((b.seed + k * 7) % SIGN_COUNT);
    // Leaning forward a little, as painted boards do.
    signs.quad([x - sw / 2, 2.92, 0.2], [x + sw / 2, 2.92, 0.2], [x + sw / 2, 2.92 + sh, 0.4], [x - sw / 2, 2.92 + sh, 0.4], ONE, ONE, uv);
  }
}

function roof(g: Geo, r: Rng, W: number, D: number, H: number, t: Theme) {
  const sx = r.chance(0.5) ? 1 : -1;
  if (r.chance(0.6)) {
    const c = rgb(r.pick(t.walls));
    const w = Math.min(W * 0.45, 3.4);
    g.as(S.plaster, () => g.box(sx * (W / 2 - w / 2 - 0.4), H, -D * 0.18, w, 2.5, 3, c, { skip: "b" }));
    g.as(S.stone, () => g.box(sx * (W / 2 - w / 2 - 0.4), H + 2.5, -D * 0.18, w + 0.5, 0.14, 3.5, WHITE));
  }
  if (r.chance(0.65)) g.as(S.plastic, () => {
    // The black water tank that sits on every roof.
    const x = -sx * (W / 2 - 1.5), z = r.range(-D * 0.3, D * 0.2);
    g.as(S.stone, () => g.box(x, H, z, 1.5, 0.5, 1.5, STONE, { skip: "b" }));
    g.lathe(x, H + 0.5, z, [[0.68, 0], [0.7, 0.05], [0.67, 0.3], [0.7, 0.35], [0.67, 0.65], [0.7, 0.7], [0.68, 1.02], [0.5, 1.2], [0.26, 1.28], [0.24, 1.38], [0.001, 1.4]], 10, rgb("#2b2931"));
  });
  if (r.chance(0.5) && W > 6) {
    const z = D * 0.3;
    const a = -W / 2 + 0.7, b = W / 2 - 0.7;
    g.as(S.wood, () => {
      g.tube([[a, H, z], [a, H + 2, z]], 0.04, 6, WOOD);
      g.tube([[b, H, z], [b, H + 2, z]], 0.04, 6, WOOD);
    });
    g.as(S.cloth, () => {
      g.beam([a, H + 1.9, z], [b, H + 1.9, z], 0.02, WHITE);
      for (let x = a + 0.5; x < b - 0.8; x += r.range(1, 1.5)) {
        const w = r.range(0.6, 0.9), h = r.range(0.7, 1.15);
        const c = rgb(r.pick(t.cloth));
        g.shell([[[x, H + 1.9 - h, z + 0.14], [x + w * 0.5, H + 1.86 - h, z - 0.04], [x + w, H + 1.9 - h, z + 0.1]], [[x, H + 1.9, z], [x + w * 0.5, H + 1.9, z], [x + w, H + 1.9, z]]], () => c, 0.75);
      }
    });
  }
  if (r.chance(0.25)) g.as(S.paint, () => {
    const x = r.range(-W * 0.3, W * 0.3);
    g.tube([[x, H, 0], [x, H + 1.1, 0]], 0.03, 6, INK);
    g.ball(x, H + 1.25, 0.1, 0.5, 0.5, 0.12, rgb("#dcdde0"), 14);
  });
}

/* -------------------------------------------------------------- street life */

function decorate(g: Geo, signs: Geo, d: Decor, n: number, t: Theme) {
  if (d.kind === "neem" || d.kind === "palm") return; // Plants draw these.
  const y = d.x > LAKE_X - 5 ? 0 : BLOCK_HEIGHT;
  g.in(d.x, y, d.z, d.rot, () => {
    switch (d.kind) {
      case "pole": {
        g.s = S.stone;
        g.cyl(0, 0, 0, 0.15, 0.09, 8.2, 8, rgb("#9a958f"));
        g.s = S.paint;
        g.box(0, 7.4, 0, 0.1, 0.1, 1.7, INK);
        for (const z of [-0.75, -0.25, 0.25, 0.75]) g.lathe(0, 7.5, z, [[0.05, 0], [0.07, 0.04], [0.04, 0.08], [0.06, 0.12], [0.001, 0.17]], 7, WHITE);
        if (n % 3 === 0) {
          g.rbox(0.36, 5.9, 0, 0.6, 0.85, 0.6, 0.06, rgb("#7d8a86"));
          for (let k = 0; k < 4; k++) g.rbox(0.36, 5.9, -0.24 + k * 0.16, 0.72, 0.7, 0.03, 0.01, rgb("#6a7672"));
        }
        if (n % 2 === 0) g.as(S.cloth, () => g.panel(-0.24, 0.24, 1.5, 2.15, 0.16, rgb(t.cloth[n % t.cloth.length]!)));
        return;
      }
      case "lamp": {
        const iron = rgb("#1f4a4e");
        g.s = S.paint;
        g.lathe(0, 0, 0, [[0.28, 0], [0.28, 0.12], [0.18, 0.22], [0.16, 0.5], [0.2, 0.56], [0.09, 0.7], [0.075, 2.4], [0.11, 2.46], [0.07, 2.54], [0.06, 4.4], [0.09, 4.46], [0.001, 4.7]], 10, iron);
        g.tube([[0, 4.3, 0], [0, 4.75, 0.2], [0, 4.85, 0.5], [0, 4.7, 0.75]], 0.035, 7, iron);
        g.lathe(0, 4.5, 0.75, [[0.26, 0], [0.24, 0.06], [0.1, 0.18], [0.05, 0.24]], 12, iron);
        g.as(glow(0.35), () => g.ball(0, 4.47, 0.75, 0.15, 0.13, 0.15, rgb("#ffe0a0"), 10));
        return;
      }
      case "chai": {
        const blue = rgb("#2b6cb8");
        g.s = S.wood;
        g.rbox(0, 0.48, 0, 2.2, 0.95, 1.2, 0.05, blue);
        g.rbox(0, 0.98, 0, 2.4, 0.07, 1.4, 0.03, WOOD);
        g.s = S.paint;
        for (const [x, z] of [[-1.05, -0.55], [1.05, -0.55], [-1.05, 0.55], [1.05, 0.55]] as const) g.tube([[x, 0.9, z], [x, 2.35, z]], 0.035, 7, WOOD);
        g.s = S.cloth;
        const stripes = 10;
        for (let s = 0; s < stripes; s++) {
          const c = s % 2 ? WHITE : rgb("#d8334a");
          const a = -1.4 + (2.8 * s) / stripes, b = a + 2.8 / stripes;
          g.shell([[[a, 2.18, 1.1], [b, 2.18, 1.1]], [[a, 2.45, 0.4], [b, 2.45, 0.4]], [[a, 2.55, -0.3], [b, 2.55, -0.3]], [[a, 2.4, -0.95], [b, 2.4, -0.95]]], () => c, 0.5);
          g.quad([a, 2.02, 1.1], [b, 2.02, 1.1], [b, 2.18, 1.1], [a, 2.18, 1.1], c);
        }
        g.s = S.chrome;
        g.lathe(-0.55, 1.01, 0, [[0.2, 0], [0.27, 0.1], [0.28, 0.26], [0.2, 0.36], [0.06, 0.42], [0.05, 0.48], [0.001, 0.5]], 14, rgb("#cfd2d8"));
        g.tube([[-0.3, 1.16, 0], [-0.18, 1.28, 0], [-0.14, 1.36, 0]], [0.04, 0.03, 0.02], 7, rgb("#cfd2d8"));
        g.as(glow(0.35), () => g.ball(-0.55, 1.0, 0, 0.18, 0.03, 0.18, rgb("#ff7a2e"), 9));
        g.s = S.plastic;
        for (const [x, c] of [[0.2, "#d8334a"], [0.5, "#f7b71d"], [0.8, "#2f8f83"]] as const) {
          g.cyl(x, 1.01, -0.2, 0.11, 0.11, 0.3, 11, rgb(c, 0.9));
          g.cyl(x, 1.31, -0.2, 0.12, 0.12, 0.05, 11, WHITE);
        }
        g.s = S.matte;
        for (let k = 0; k < 7; k++) g.lathe(0.0 + (k % 4) * 0.15, 1.01, 0.42 - (k > 3 ? 0.17 : 0), [[0.035, 0], [0.055, 0.12], [0.045, 0.12], [0.03, 0.02]], 9, rgb("#b5532f"));
        for (const x of [-0.7, 0.7]) g.as(S.wood, () => {
          g.rbox(x, 0.42, 1.35, 0.55, 0.06, 0.34, 0.02, WOOD);
          for (const s of [-0.22, 0.22]) g.rbox(x + s, 0.2, 1.35, 0.05, 0.4, 0.28, 0.01, WOOD);
        });
        signs.in(d.x, y, d.z, d.rot, () => signs.panel(-1.05, 1.05, 0.2, 0.725, 0.625, ONE, ONE, signUv(0)));
        return;
      }
      case "fruit": {
        g.s = S.wood;
        g.rbox(0, 0.82, 0, 2.05, 0.14, 1.25, 0.04, rgb("#2f7d6b"));
        for (const s of [-1, 1]) g.rbox(0, 0.95, s * 0.6, 2.05, 0.16, 0.05, 0.02, rgb("#f0a51e"));
        for (const x of [-0.72, 0.72]) for (const z of [-0.55, 0.62]) g.wheel(x, 0.42, z, 0.42, 0.07, 16, INK, GOLD);
        g.s = S.plastic;
        ([[-0.66, "#ff8a1c", 0.115], [0, "#d8232f", 0.1], [0.66, "#ffd23c", 0.12]] as const).forEach(([x, c, q]) => {
          for (let ly = 0; ly < 4; ly++) for (let i = 0; i < 4 - ly; i++) for (let j = 0; j < 4 - ly; j++) g.ball(x + (i - (3 - ly) / 2) * q * 1.55, 0.97 + ly * q * 1.35, (j - (3 - ly) / 2) * q * 1.75, q, q, q, rgb(c, 0.86 + ((i * 3 + j * 5 + ly) % 4) * 0.07), 8);
        });
        g.s = S.wood;
        g.tube([[0, 0.8, -0.55], [0, 2.4, -0.55], [0, 2.62, -0.1]], 0.035, 7, WOOD);
        g.s = S.cloth;
        const k = 10;
        for (let i = 0; i < k; i++) {
          const a = (i / k) * 6.283, b = ((i + 1) / k) * 6.283, c = i % 2 ? rgb("#ff9f1c") : rgb("#14867a");
          const at = (r: number, h: number, q: number): P3 => [Math.sin(q) * r, h, -0.1 + Math.cos(q) * r];
          g.shell([[at(1.5, 2.12, a), at(1.5, 2.12, b)], [at(1.0, 2.46, a), at(1.0, 2.46, b)], [at(0.02, 2.72, a), at(0.02, 2.72, b)]], () => c, 0.55);
          g.quad(at(1.5, 1.98, a), at(1.5, 1.98, b), at(1.5, 2.12, b), at(1.5, 2.12, a), WHITE);
        }
        return;
      }
      case "scooter":
        parkedScooter(g, rgb(t.cloth[n % t.cloth.length]!));
        return;
      case "charpoy": {
        g.s = S.wood;
        for (const [x, z] of [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]] as const) g.lathe(x, 0, z, [[0.045, 0], [0.07, 0.1], [0.045, 0.2], [0.075, 0.38], [0.05, 0.52], [0.001, 0.55]], 8, WOOD);
        for (const z of [-0.45, 0.45]) g.tube([[-0.9, 0.42, z], [0.9, 0.42, z]], 0.035, 7, WOOD);
        g.s = S.cloth;
        g.rbox(0, 0.42, 0, 1.75, 0.03, 0.86, 0.01, rgb("#e6d3a8"));
        const c = rgb(t.cloth[n % t.cloth.length]!);
        for (let k = 0; k < 6; k++) g.rbox(-0.55 + k * 0.2, 0.46, 0, 0.2, 0.05, 0.88, 0.02, k % 2 ? WHITE : c);
        g.rbox(0.68, 0.51, 0, 0.3, 0.13, 0.6, 0.06, c);
        return;
      }
      case "bench": {
        g.s = S.stone;
        g.rbox(0, 0.46, 0, 1.9, 0.1, 0.52, 0.03, STONE);
        g.rbox(0, 0.8, -0.26, 1.9, 0.5, 0.09, 0.03, STONE);
        for (const x of [-0.7, 0.7]) g.rbox(x, 0.21, 0, 0.18, 0.42, 0.46, 0.03, STONE);
        return;
      }
    }
  }, d.scale);
}

function parkedScooter(g: Geo, c: RGB) {
  g.wheel(0, 0.26, 0.66, 0.26, 0.11, 14, INK, rgb("#dfe2e8"));
  g.wheel(0, 0.26, -0.54, 0.26, 0.11, 14, INK, rgb("#dfe2e8"));
  g.s = S.paint;
  g.rbox(0, 0.28, 0.1, 0.38, 0.07, 0.7, 0.03, c);
  g.ball(0, 0.54, -0.5, 0.24, 0.25, 0.46, c, 12);
  g.skin([[[-0.24, 0.28, 0.44], [0, 0.26, 0.54], [0.24, 0.28, 0.44]], [[-0.21, 0.6, 0.42], [0, 0.6, 0.53], [0.21, 0.6, 0.42]], [[-0.12, 0.96, 0.36], [0, 0.98, 0.44], [0.12, 0.96, 0.36]]], () => c);
  g.skin([[[0.24, 0.28, 0.43], [-0.24, 0.28, 0.43]], [[0.12, 0.96, 0.35], [-0.12, 0.96, 0.35]]], () => shade(c, 0.6));
  g.ball(0, 1.02, 0.38, 0.13, 0.1, 0.12, c, 10);
  g.as(S.cloth, () => g.rbox(0, 0.76, -0.42, 0.29, 0.1, 0.78, 0.04, INK));
  g.as(S.chrome, () => {
    g.tube([[-0.34, 1.08, 0.28], [-0.16, 1.05, 0.36], [0.16, 1.05, 0.36], [0.34, 1.08, 0.28]], 0.02, 6, rgb("#dfe2e8"));
    g.ball(0, 1.03, 0.48, 0.07, 0.07, 0.03, rgb("#fff3cf"), 10);
  });
}

/* ---------------------------------------------------------------- landmarks */

function clockTower(g: Geo) {
  const rose = rgb("#d8795a"), cream = rgb("#f7e3b8"), teal = rgb("#1f7f7c"), dark = rgb("#2b3b44");
  g.in(CHOWK.x, BLOCK_HEIGHT, CHOWK.z, 0, () => {
    g.s = S.stone;
    g.lathe(0, 0, 0, [[4.25, 0], [4.25, 0.12], [4.1, 0.18], [4.1, 0.46], [4.25, 0.52], [4.25, 0.62], [3.5, 0.62], [3.5, 0.5], [0.1, 0.5]], 40, STONE);
    g.s = S.cloth;
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      g.blob(Math.sin(a) * 3.86, 0.7, Math.cos(a) * 3.86, 0.2, 0.17, 0.2, k % 3 ? rgb("#ff8a1c") : rgb("#ffc93a"), { dark: 0.6 });
    }
    g.s = S.plaster;
    g.box(0, 0.3, 0, 4.8, 5.2, 4.8, rose);
    g.box(0, 5.9, 0, 4.0, 6.6, 4.0, cream);
    g.box(0, 12.85, 0, 3.7, 3.7, 3.7, rose);
    g.s = S.stone;
    const ledge = (y: number, w: number, c: RGB) => {
      g.box(0, y, 0, w, 0.18, w, c);
      g.box(0, y + 0.18, 0, w + 0.5, 0.16, w + 0.5, c);
      g.box(0, y + 0.34, 0, w + 0.2, 0.12, w + 0.2, c);
      for (let s = 0; s < 4; s++) g.in(0, 0, 0, (s * Math.PI) / 2, () => {
        for (let k = 0; k < 11; k++) g.box(-w / 2 + (w * (k + 0.5)) / 11, y - 0.2, w / 2 + 0.05, 0.16, 0.22, 0.2, c, { skip: "n" });
      });
    };
    ledge(5.45, 5.0, cream);
    ledge(12.4, 4.3, rose);
    ledge(16.45, 4.1, cream);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      g.lathe(x * 2.38, 0.5, z * 2.38, [[0.34, 0], [0.34, 0.3], [0.24, 0.45], [0.22, 4.2], [0.34, 4.4], [0.34, 4.9]], 12, cream);
      g.lathe(x * 1.98, 5.9, z * 1.98, [[0.26, 0], [0.18, 0.3], [0.17, 5.9], [0.28, 6.2], [0.28, 6.5]], 10, rose);
      chhatri(g, x * 1.85, 16.9, z * 1.85, 0.58, cream, teal, 12);
    }
    g.lathe(0, 16.9, 0, [[1.55, 0], [1.55, 1.1], [1.8, 1.2], [1.8, 1.35], [1.5, 1.4]], 24, cream);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 6.283;
      g.as(S.plaster, () => g.in(Math.sin(a) * 1.55, 17.05, Math.cos(a) * 1.55, a, () => g.panel(-0.2, 0.2, 0, 0.85, 0.01, dark)));
    }
    g.lathe(0, 18.3, 0, [[1.62, 0], [1.86, 0.35], [1.84, 0.85], [1.55, 1.4], [1.0, 1.9], [0.42, 2.25], [0.2, 2.4], [0.24, 2.5], [0.001, 2.52]], 28, (_, k) => shade(teal, k % 4 < 2 ? 1 : 0.86));
    g.as(S.brass, () => g.lathe(0, 20.75, 0, [[0.12, 0], [0.26, 0.16], [0.08, 0.34], [0.17, 0.48], [0.05, 0.64], [0.03, 1.2], [0.001, 1.6]], 12, GOLD));
    for (let s = 0; s < 4; s++) g.in(0, 0, 0, (s * Math.PI) / 2, () => {
      // Arched doorway, tall windows and a clock on every side.
      g.s = S.stone;
      arch(g, 0, 0.3, 2.42, 1.0, 2.6, teal, cream, S.wood);
      arch(g, -0.95, 7, 2.02, 0.42, 2.6, dark, rose, glass(0.92));
      arch(g, 0.95, 7, 2.02, 0.42, 2.6, dark, rose, glass(0.95));
      const z = 1.87;
      const dial = (r: number, off: number, c: RGB) => {
        for (let k = 0; k < 36; k++) {
          const a = (k / 36) * Math.PI * 2, b = ((k + 1) / 36) * Math.PI * 2;
          g.tri([0, 14.7, z + off], [Math.cos(a) * r, 14.7 + Math.sin(a) * r, z + off], [Math.cos(b) * r, 14.7 + Math.sin(b) * r, z + off], c);
        }
      };
      g.as(S.brass, () => {
        dial(1.52, 0, GOLD);
        g.tube(Array.from({ length: 33 }, (_, i): P3 => [Math.cos((i / 32) * 6.283) * 1.42, 14.7 + Math.sin((i / 32) * 6.283) * 1.42, z + 0.04]), 0.09, 7, GOLD);
      });
      g.as(glow(0.07), () => dial(1.34, 0.03, rgb("#fff3d2")));
      g.s = S.paint;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, i = k % 3 ? 1.1 : 0.98;
        g.beam([Math.cos(a) * i, 14.7 + Math.sin(a) * i, z + 0.05], [Math.cos(a) * 1.24, 14.7 + Math.sin(a) * 1.24, z + 0.05], k % 3 ? 0.05 : 0.09, INK);
      }
      g.beam([0, 14.7, z + 0.08], [0.62, 15.05, z + 0.08], 0.11, INK);
      g.beam([0, 14.7, z + 0.1], [-0.35, 15.68, z + 0.1], 0.07, INK);
      g.as(S.brass, () => g.ball(0, 14.7, z + 0.1, 0.1, 0.1, 0.06, GOLD, 8));
    });
  });
}

function arch(g: Geo, x: number, y: number, z: number, hw: number, h: number, inside: RGB, frame: RGB, surf = S.wood as readonly [number, number, number, number]) {
  const n = 12;
  const out = (t: number, w: number, q: number): P3 => [x + Math.cos(t) * w, y + h + Math.sin(t) * w * 1.2 + (Math.abs(Math.cos(t)) < 0.12 ? w * 0.12 : 0), q];
  g.as(surf, () => {
    g.panel(x - hw, x + hw, y, y + h, z, inside);
    for (let k = 0; k < n; k++) g.tri([x, y + h, z], out((k / n) * Math.PI, hw, z), out(((k + 1) / n) * Math.PI, hw, z), inside);
  });
  // Raised frame.
  for (const s of [-1, 1]) g.box(x + s * (hw + 0.1), y, z + 0.06, 0.2, h, 0.16, frame, { skip: "nb" });
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI, b = ((k + 1) / n) * Math.PI;
    g.quad(out(b, hw, z + 0.14), out(a, hw, z + 0.14), out(a, hw + 0.2, z + 0.14), out(b, hw + 0.2, z + 0.14), frame);
    g.quad(out(a, hw, z + 0.14), out(b, hw, z + 0.14), out(b, hw, z), out(a, hw, z), shade(frame, 0.7));
  }
}

function temple(g: Geo, x: number, z: number) {
  const cream = rgb("#fbeccb"), saffron = rgb("#ff8a1c"), rose = rgb("#d98a6a");
  g.in(x, BLOCK_HEIGHT, z, 0, () => {
    g.s = S.stone;
    // Platform x -9..9, z -11..9 (the solid part). Steps are inside that space.
    g.box(0, 0, -1.7, 17.4, 1.2, 18, STONE, { skip: "b" });
    g.box(0, 1.2, -1.7, 17.7, 0.14, 18.3, cream);
    for (let k = 0; k < 6; k++) g.box(0, 0, 7.4 + k * 0.28, 8.4 - k * 0.1, 1.3 - k * 0.215, 0.3, shade(STONE, 1.05 - k * 0.03));
    // Two stone elephants guard the steps.
    for (const s of [-1, 1]) g.in(s * 5.3, 1.3, 6.4, 0, () => {
      const c = shade(cream, 0.92);
      g.ball(0, 0.85, -0.2, 0.5, 0.55, 0.8, c, 14);
      g.ball(0, 1.25, 0.65, 0.36, 0.38, 0.36, c, 12);
      for (const [a, b] of [[-0.28, 0.3], [0.28, 0.3], [-0.28, -0.7], [0.28, -0.7]] as const) g.tube([[a, 0, b], [a, 0.7, b]], 0.16, 9, c);
      g.tube([[0, 1.2, 0.95], [0, 0.8, 1.15], [0, 0.45, 1.1], [0, 0.35, 1.3]], [0.14, 0.11, 0.08, 0.06], 9, c);
      for (const q of [-1, 1]) g.ball(q * 0.4, 1.28, 0.5, 0.08, 0.32, 0.26, c, 10);
      g.as(S.cloth, () => g.ball(0, 1.12, -0.2, 0.46, 0.33, 0.55, rgb("#d8334a"), 12, 0.5));
    });
    // Pillared hall.
    for (const px of [-4.2, -1.5, 1.5, 4.2]) for (const pz of [0.5, 5.6]) {
      g.lathe(px, 1.3, pz, [[0.46, 0], [0.46, 0.22], [0.36, 0.32], [0.4, 0.5], [0.28, 0.62], [0.26, 1.5], [0.33, 1.6], [0.26, 1.7], [0.25, 2.7], [0.36, 2.85], [0.3, 3.0], [0.46, 3.2], [0.46, 3.32]], 14, (r) => (r > 5 && r < 9 ? rose : cream));
    }
    for (const [y, w, d, c] of [[4.6, 10.6, 7.4, cream], [4.95, 11.2, 8, rose], [5.15, 9.6, 6.6, cream], [5.6, 10, 7, rose], [5.78, 7.8, 5.2, cream], [6.2, 8.2, 5.6, rose], [6.36, 6, 3.9, cream]] as const) g.box(0, y, 3, w, 0.45, d, c);
    g.lathe(0, 6.8, 3, [[2.0, 0], [2.25, 0.3], [2.05, 0.8], [1.4, 1.3], [0.6, 1.6], [0.2, 1.7]], 22, cream, 1, 0.86);
    g.as(S.brass, () => g.lathe(0, 8.45, 3, [[0.14, 0], [0.26, 0.14], [0.08, 0.3], [0.001, 0.85]], 10, GOLD));
    // Garlands across the front.
    g.s = S.cloth;
    for (let s = 0; s < 3; s++) for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      g.blob(-4.2 + s * 2.8 + u * 2.8, 4.5 - Math.sin(u * Math.PI) * 0.7, 6.15, 0.11, 0.11, 0.11, k % 2 ? saffron : rgb("#ffc93a"), { dark: 0.7 });
    }
    // Main tower: many thin storeys that curve in towards the top, with ribs on every side.
    g.s = S.stone;
    const n = 22, step = 0.58;
    for (let k = 0; k < n; k++) {
      const u = k / n;
      const w = 7.6 * (1 - u ** 2.1 * 0.8);
      g.box(0, 1.3 + k * step, -5.6, w, step * 0.66, w, mix(cream, rose, k % 2 ? 0.22 : 0));
      g.box(0, 1.3 + (k + 0.66) * step, -5.6, w * 1.06, step * 0.34, w * 1.06, k % 5 === 4 ? saffron : cream);
      if (k > 0 && k < n - 2) for (let s = 0; s < 4; s++) g.in(0, 0, -5.6, (s * Math.PI) / 2, () => {
        g.box(0, 1.3 + k * step, w / 2 + 0.16, w * 0.26, step, 0.32, k % 2 ? rose : cream, { skip: "nb" });
        for (const q of [-1, 1]) g.box(q * w * 0.32, 1.3 + k * step, w / 2 + 0.07, w * 0.12, step, 0.16, cream, { skip: "nb" });
      });
    }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.lathe(a * 3.7, 1.3, -5.6 + b * 3.7, [[0.75, 0], [0.75, 2.2], [0.85, 2.3], [0.7, 3.2], [0.4, 4.0], [0.15, 4.4], [0.2, 4.5], [0.001, 4.8]], 10, cream);
    const top = 1.3 + n * step;
    g.lathe(0, top, -5.6, [[0.7, 0], [1.25, 0.16], [1.32, 0.34], [1.25, 0.52], [0.6, 0.66], [0.4, 0.8]], 26, (_, k) => shade(rose, k % 2 ? 1 : 0.84));
    g.as(S.brass, () => g.lathe(0, top + 0.75, -5.6, [[0.3, 0], [0.55, 0.3], [0.5, 0.6], [0.2, 0.85], [0.28, 0.95], [0.08, 1.15], [0.001, 1.8]], 16, GOLD));
    g.as(S.wood, () => g.tube([[0.7, top, -5.6], [0.7, top + 3.8, -5.6]], 0.045, 7, WOOD));
    g.as(S.cloth, () => g.shell(Array.from({ length: 7 }, (_, k): P3[] => {
      const q = k / 6;
      return [[0.7 + q * 2.6, top + 2.3 + q * 0.55, -5.6 + Math.sin(q * 7) * 0.22], [0.7 + q * 2.6, top + 3.75 - q * 0.75, -5.6 + Math.sin(q * 7) * 0.22]];
    }), () => saffron, 0.85));
    // Door to the inner room, and brass bells.
    g.in(0, 0, -1.78, 0, () => arch(g, 0, 1.3, 0.05, 0.85, 1.7, rgb("#5a2418"), GOLD));
    for (const bx of [-1.4, 0, 1.4]) g.as(S.brass, () => {
      g.tube([[bx, 4.6, 3], [bx, 4.1, 3]], 0.015, 5, GOLD);
      g.lathe(bx, 3.72, 3, [[0.27, 0], [0.24, 0.06], [0.16, 0.2], [0.13, 0.34], [0.001, 0.42]], 14, GOLD);
    });
  });
}

function flyover(g: Geo, paint: Geo) {
  const f = FLYOVER;
  const c = rgb("#cbbfae"), dark = rgb("#8d8378");
  const z0 = f.z - f.half, z1 = f.z + f.half;
  const pieces: [number, number, number, number][] = [[f.x0, 0, f.x1, f.height], [f.x1, f.height, f.x2, f.height], [f.x2, f.height, f.x3, 0]];
  paint.s = S.line;
  pieces.forEach(([xa, ya, xb, yb], n) => {
    g.as(S.road, () => g.quad([xa, ya + 0.02, z1], [xb, yb + 0.02, z1], [xb, yb + 0.02, z0], [xa, ya + 0.02, z0], TAR));
    g.s = S.stone;
    const steps = Math.ceil((xb - xa) / 2.4);
    for (let k = 0; k < steps; k++) {
      const p = xa + ((xb - xa) * k) / steps, q = xa + ((xb - xa) * (k + 1)) / steps;
      const hp = ya + ((yb - ya) * k) / steps, hq = ya + ((yb - ya) * (k + 1)) / steps;
      const band = k % 2 ? rgb("#f2b632") : INK;
      for (const [z, s] of [[z0, -1], [z1, 1]] as const) {
        const inn = z - s * 0.32;
        // Low wall: outside, inside, top with a painted yellow-black edge.
        const under = n === 1 ? f.height - 0.8 : 0;
        const o = (x: number, y: number): P3 => [x, y, z];
        const i = (x: number, y: number): P3 => [x, y, inn];
        if (s > 0) {
          g.quad(o(p, under), o(q, under), o(q, hq + 0.85), o(p, hp + 0.85), c);
          g.quad(i(q, hq), i(p, hp), i(p, hp + 0.85), i(q, hq + 0.85), c);
          g.quad(o(p, hp + 0.85), o(q, hq + 0.85), i(q, hq + 0.85), i(p, hp + 0.85), band);
        } else {
          g.quad(o(q, under), o(p, under), o(p, hp + 0.85), o(q, hq + 0.85), c);
          g.quad(i(p, hp), i(q, hq), i(q, hq + 0.85), i(p, hp + 0.85), c);
          g.quad(i(p, hp + 0.85), i(q, hq + 0.85), o(q, hq + 0.85), o(p, hp + 0.85), band);
        }
        if (k % 2 === 0 && hp > 1.2) g.as(S.cloth, () => {
          // Row of painted flowers on the outside.
          const m: P3 = [(p + q) / 2, (hp + hq) / 2 + 0.36, z + s * 0.02];
          for (let e = 0; e < 8; e++) {
            const a = (e / 8) * 6.283, b = ((e + 1) / 8) * 6.283;
            const v = (t: number, r: number): P3 => [m[0] + Math.cos(t) * r * s, m[1] + Math.sin(t) * r, m[2]];
            g.tri(m, v(a, 0.32), v(b, 0.32), rgb(e % 2 ? "#d8334a" : "#f7b71d"));
          }
        });
      }
      if (k % 3 === 1) paint.quad([p, hp + 0.045, f.z + 0.09], [q, hq + 0.045, f.z + 0.09], [q, hq + 0.045, f.z - 0.09], [p, hp + 0.045, f.z - 0.09], rgb("#f1e8d2", 0.85));
    }
  });
  const u = f.height - 0.8;
  g.quad([f.x1, u, z0], [f.x2, u, z0], [f.x2, u, z1], [f.x1, u, z1], dark);
  for (const x of [f.x1, f.x2]) {
    g.quad([x, 0, z0], [x, 0, z1], [x, u, z1], [x, u, z0], c);
    g.quad([x, 0, z1], [x, 0, z0], [x, u, z0], [x, u, z1], c);
  }
  FLYOVER_PILLARS.forEach((x, k) => {
    const paintC = rgb(["#e5a93c", "#2f8f83", "#d2647a", "#5e97c9", "#7b3fa0"][k]!);
    g.lathe(x, 0, f.z, [[1.25, 0], [1.25, 0.4], [1.08, 0.55], [1.02, 3.6], [1.12, 3.8], [1.12, u - 1.3], [2.2, u - 0.2], [2.2, u]], 20, c, 1, 1.35);
    g.as(S.cloth, () => {
      g.cyl(x, 0.9, f.z, 1.13, 1.12, 1.6, 20, paintC, { cap: null });
      for (let e = 0; e < 9; e++) {
        const a = (e / 9) * 6.283;
        g.ball(x + Math.sin(a) * 1.13, 1.7, f.z + Math.cos(a) * 1.13, 0.16, 0.26, 0.16, e % 2 ? WHITE : GOLD, 7);
      }
    });
  });
}

function ramps(g: Geo, plan: CityPlan, t: Theme) {
  for (const r of plan.ramps) {
    const s = r.surface;
    const wood = r.style === "wood";
    const top = wood ? rgb("#c98a4b") : rgb(t.dirt, 1.12);
    const side = wood ? rgb("#8a5a35") : rgb(t.dirt, 0.78);
    const n = wood ? 14 : 6;
    for (let k = 0; k < n; k++) {
      const a = s.z0 + ((s.z1 - s.z0) * k) / n, b = s.z0 + ((s.z1 - s.z0) * (k + 1)) / n;
      const ha = s.h0 + (s.h1 - s.h0) * (k / n) + 0.02, hb = s.h0 + (s.h1 - s.h0) * ((k + 1) / n) + 0.02;
      const c = shade(top, wood ? (k % 2 ? 1 : 0.84) : 1);
      g.s = wood ? S.wood : S.dirt;
      g.quad([s.x0, hb, b], [s.x1, hb, b], [s.x1, ha, a], [s.x0, ha, a], c);
      g.quad([s.x1, 0, b], [s.x1, 0, a], [s.x1, ha, a], [s.x1, hb, b], side);
      g.quad([s.x0, 0, a], [s.x0, 0, b], [s.x0, hb, b], [s.x0, ha, a], side);
      if (wood) g.as(S.cloth, () => {
        for (const x of [s.x0 + 0.15, s.x1 - 0.15]) g.quad([x - 0.15, hb + 0.02, b], [x + 0.15, hb + 0.02, b], [x + 0.15, ha + 0.02, a], [x - 0.15, ha + 0.02, a], k % 2 ? rgb("#f7b71d") : rgb("#d8334a"));
      });
    }
    const high = s.h1 > s.h0;
    const z = high ? s.z1 : s.z0, h = Math.max(s.h0, s.h1);
    if (high) g.quad([s.x0, 0, z], [s.x1, 0, z], [s.x1, h, z], [s.x0, h, z], side);
    else g.quad([s.x1, 0, z], [s.x0, 0, z], [s.x0, h, z], [s.x1, h, z], side);
  }
}

function ghat(g: Geo, t: Theme) {
  const z0 = ROAD_Z[0] - HALF_Z[0] - SIDEWALK, z1 = ROAD_Z[5] + HALF_Z[5] + SIDEWALK;
  const c = rgb(t.paving, 1.08);
  g.s = S.stone;
  for (let k = 0; k < 14; k++) {
    const y = -k * 0.25;
    g.quad([LAKE_X + k, y, z1], [LAKE_X + k, y, z0], [LAKE_X + k, y + 0.25, z0], [LAKE_X + k, y + 0.25, z1], shade(c, 0.86));
    g.floor(LAKE_X + k, LAKE_X + k + 1, z0, z1, y, shade(c, k % 2 ? 1 : 0.94));
  }
  // Small shrines and umbrellas on the steps.
  for (const [n, z] of [-150, -84, -22, 30, 92, 160].entries()) {
    g.in(LAKE_X + 4.5, -1.1, z, 0, () => {
      g.s = S.stone;
      g.lathe(0, 0, 0, [[1.9, 0], [1.9, 0.9], [2.05, 1.0], [2.05, 1.1], [0.1, 1.1]], 8, STONE);
      if (n % 2) chhatri(g, 0, 1.1, 0, 1.25, rgb("#fbf0d8"), rgb("#f0b45e"), 16);
      else {
        const cloth = rgb(t.cloth[n % t.cloth.length]!);
        g.as(S.wood, () => g.tube([[0, 1, 0], [0, 3.5, 0]], 0.045, 7, WOOD));
        g.s = S.cloth;
        const q = 12;
        for (let k = 0; k < q; k++) {
          const a = (k / q) * 6.283, b = ((k + 1) / q) * 6.283;
          const at = (r: number, h: number, w: number): P3 => [Math.sin(w) * r, h, Math.cos(w) * r];
          g.shell([[at(2, 2.95, a), at(2, 2.95, b)], [at(1.3, 3.4, a), at(1.3, 3.4, b)], [at(0.02, 3.75, a), at(0.02, 3.75, b)]], () => (k % 2 ? cloth : WHITE), 0.55);
        }
      }
    });
  }
}

function bunting(g: Geo, plan: CityPlan, t: Theme) {
  plan.bunting.forEach(([x0, z0, x1, z1, h], n) => {
    const at = (u: number): P3 => [x0 + (x1 - x0) * u, h - Math.sin(u * Math.PI) * 0.7, z0 + (z1 - z0) * u];
    const k = 14;
    const l = Math.hypot(x1 - x0, z1 - z0);
    const dx = (x1 - x0) / l, dz = (z1 - z0) / l;
    for (let i = 0; i < k; i++) {
      const a = at(i / k), b = at((i + 1) / k);
      g.s = S.cloth;
      g.beam(a, b, 0.025, INK);
      const m = at((i + 0.5) / k);
      const c = rgb(t.cloth[(i + n) % t.cloth.length]!);
      g.tri([m[0] - dx * 0.2, m[1], m[2] - dz * 0.2], [m[0], m[1] - 0.48, m[2]], [m[0] + dx * 0.2, m[1], m[2] + dz * 0.2], c, true);
      if (i % 2) g.as(glow(0.3), () => g.ball(a[0], a[1] - 0.07, a[2], 0.05, 0.065, 0.05, rgb(["#ffd98a", "#ff8f5a", "#8fd8ff"][(i + n) % 3]!), 6));
    }
  });
}

/** Drooping cables between the electricity poles. */
function wires(plan: CityPlan): LineSegments {
  const pts: number[] = [];
  const poles = plan.decor.filter((d) => d.kind === "pole");
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i]!, b = poles[i + 1]!;
    if (Math.abs(a.z - b.z) > 0.1 || Math.abs(a.x - b.x) > 45) continue;
    for (const off of [-0.75, -0.25, 0.25, 0.75]) {
      const n = 10;
      const sag = 0.7 + Math.abs(off) * 0.5;
      for (let k = 0; k < n; k++) {
        const u = k / n, v = (k + 1) / n;
        const y = (w: number) => BLOCK_HEIGHT + 7.66 - Math.sin(w * Math.PI) * sag;
        pts.push(a.x + (b.x - a.x) * u, y(u), a.z + off, a.x + (b.x - a.x) * v, y(v), a.z + off);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  return new LineSegments(g, new LineBasicMaterial({ color: new Color("#1d1822") }));
}
