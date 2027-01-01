/** What the land outside the city looks like: hills, roads, villages, towers, the beach, the railway and its traffic. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Euler, Group, InstancedMesh, Matrix4, Mesh, Quaternion, SRGBColorSpace, Uint8BufferAttribute, Vector3, type MeshStandardMaterial } from "three";
import type { Cruise, CruiserKind } from "../sim/cruise";
import { barrierAt, DISTRICTS, GATES, LAND, RAIL, trainAt, type Land, type SolidKind, type Thing } from "../sim/land";
import { GATE_HALF, OPENINGS, type CityPlan } from "../sim/plan";
import { Geo, glass, glow, mix, rgb, S, shade, type P3, type RGB } from "./geo";
import { chhatri } from "./sky";
import { surface } from "./surfaces";
import { bus, car, truck } from "./vehicles";

const PAINTS = ["#e5a93c", "#e2887c", "#7fb79a", "#5e97c9", "#ecd9ae", "#cf6f4a", "#b18bbf", "#d9e0cf"], LEAF = ["#5d8f3c", "#4c8240", "#7aa044", "#3f7a48", "#6f9a3c", "#87a850", "#4f8a50", "#5f7f38"];
const GREY: RGB = [0.8, 0.8, 0.8];
/** One of each thing, one metre in every direction; the real size comes with every copy. `grey` parts take its colour. */
const SHAPES: Record<Exclude<SolidKind, "ramp">, (g: Geo) => void> = {
  hut(g) {
    g.s = S.plaster;
    g.box(0, -0.4, 0, 0.9, 1.05, 0.9, GREY, { ao: 0.7 });
    g.as(S.wood, () => g.box(0, 0, 0.452, 0.2, 0.52, 0.01, rgb("#4a2f22")));
    // Straw roof with deep eaves.
    g.s = S.cloth;
    for (const s of [-1, 1]) g.sheet([s * 0.62, 0.52, 0.6], [s * 0.62, 0.52, -0.6], [0, 1.12, -0.58], [0, 1.12, 0.58], rgb("#b58d4e"), rgb("#cfa95f"));
    for (const z of [-0.45, 0.45]) g.tri([-0.45, 0.6, z], [0.45, 0.6, z], [0, 1.06, z], rgb("#c9a478"), true);
    g.s = S.paint;
    for (let k = 0; k < 7; k++) g.box(-0.36 + k * 0.12, 0.08, 0.455, 0.04, 0.05, 0.008, rgb("#fbf4e4"));
  },
  shed(g) {
    g.s = S.plaster;
    g.box(0, -0.4, 0, 1, 1.1, 1, GREY, { ao: 0.65 });
    g.s = S.chrome;
    for (let k = 0; k < 3; k++) g.quad([-0.5, 0.7, 0.5 - k / 3], [0.5, 0.7, 0.5 - k / 3], [0.5, 0.98, 0.3 - k / 3], [-0.5, 0.98, 0.3 - k / 3], rgb("#8c979c")), g.quad([0.5, 0.7, 0.17 - k / 3], [-0.5, 0.7, 0.17 - k / 3], [-0.5, 0.98, 0.3 - k / 3], [0.5, 0.98, 0.3 - k / 3], rgb("#4a5c66"));
    g.as(S.wood, () => g.box(0, 0, 0.502, 0.34, 0.5, 0.01, rgb("#2f6b5e")));
    g.as(glass(0.8), () => {
      for (const x of [-0.36, 0.36]) g.box(x, 0.38, 0.502, 0.16, 0.14, 0.008, rgb("#3a4c58"));
    });
  },
  tower(g) {
    g.s = S.paint;
    g.box(0, -0.1, 0, 0.98, 1.08, 0.98, GREY);
    g.as(glass(0.62), () => {
      for (let y = 0; y < 14; y++) for (let k = 0; k < 4; k++) g.in(0, 0, 0, (k * Math.PI) / 2, () => {
        for (let x = 0; x < 5; x++) g.panel(-0.46 + x * 0.19, -0.3 + x * 0.19, 0.06 + y * 0.065, 0.105 + y * 0.065, 0.494, rgb("#3c5a70"), rgb("#5f8aa0"));
      });
    });
    g.as(S.brass, () => g.box(0, 0.98, 0, 1.02, 0.012, 1.02, rgb("#d9a52a")));
    g.as(glow(0.6), () => g.ball(0, 1.05, 0, 0.02, 0.008, 0.02, rgb("#ff3b3b"), 8));
  },
  office(g) {
    g.s = S.plaster;
    g.box(0, -0.1, 0, 1, 1.1, 1, GREY, { ao: 0.8 });
    g.s = S.matte;
    for (let y = 0; y < 9; y++) g.box(0, 0.09 + y * 0.1, 0, 1.06, 0.018, 1.06, rgb("#f6eedb"));
    g.as(glass(0.5), () => {
      for (let y = 0; y < 9; y++) for (let k = 0; k < 4; k++) g.in(0, 0, 0, (k * Math.PI) / 2, () => {
        for (let x = 0; x < 4; x++) g.panel(-0.42 + x * 0.22, -0.26 + x * 0.22, 0.03 + y * 0.1, 0.082 + y * 0.1, 0.506, rgb("#3a4c58"));
      });
    });
  },
  stall(g) {
    g.s = S.wood;
    g.box(0, 0, 0, 0.9, 0.34, 0.8, GREY);
    for (const x of [-0.44, 0.44]) for (const z of [-0.4, 0.4]) g.box(x, 0, z, 0.03, 0.8, 0.03, rgb("#8a5a35"));
    g.s = S.cloth;
    for (let k = 0; k < 6; k++) g.sheet([-0.52 + k * 0.173, 0.72, 0.62], [-0.347 + k * 0.173, 0.72, 0.62], [-0.347 + k * 0.173, 0.98, -0.45], [-0.52 + k * 0.173, 0.98, -0.45], rgb(k % 2 ? "#fff6e2" : "#d8334a"));
    for (let k = 0; k < 8; k++) g.blob(-0.36 + k * 0.1, 0.38, (k % 2) * 0.3 - 0.1, 0.05, 0.045, 0.06, rgb(["#ffc53a", "#8fb158", "#ff8a1c"][k % 3]!), { dark: 0.7 });
  },
  dhaba(g) {
    g.s = S.plaster;
    g.box(0, -0.2, -0.2, 0.96, 1.05, 0.6, GREY, { ao: 0.7 });
    g.s = S.cloth;
    g.sheet([-0.52, 0.56, 0.5], [0.52, 0.56, 0.5], [0.52, 0.72, 0.1], [-0.52, 0.72, 0.1], rgb("#d8334a"), rgb("#f0a51e"));
    g.s = S.wood;
    for (const x of [-0.48, 0, 0.48]) g.box(x, 0, 0.48, 0.02, 0.57, 0.02, rgb("#6b3f2a"));
    for (const x of [-0.28, 0.26]) g.box(x, 0, 0.3, 0.26, 0.17, 0.16, rgb("#8a5a35"));
    g.as(glow(0.3), () => {
      for (let k = 0; k < 9; k++) g.ball(-0.46 + k * 0.115, 0.6, 0.47, 0.012, 0.03, 0.014, rgb(["#ff5a5a", "#ffd23f", "#5ad6ff"][k % 3]!), 6);
    });
    g.as(S.paint, () => g.box(0, 0.84, 0.115, 0.8, 0.2, 0.02, rgb("#a3222c")));
    g.as(glow(0.2), () => g.box(0, 0.89, 0.13, 0.62, 0.09, 0.01, rgb("#ffd23f")));
  },
  chimney(g) {
    g.s = S.plaster;
    g.lathe(0, -0.1, 0, [[0.5, 0], [0.34, 0.72], [0.3, 1.08]], 16, rgb("#b0654a"));
    g.s = S.paint;
    for (const y of [0.86, 0.94]) g.lathe(0, y, 0, [[0.345, 0], [0.335, 0.03]], 16, rgb("#fbf4e4"));
  },
  tank(g) {
    g.s = S.chrome;
    g.lathe(0, -0.1, 0, [[0.5, 0], [0.5, 0.9], [0.4, 1.02], [0.001, 1.08]], 20, GREY);
    for (const y of [0.3, 0.6]) g.lathe(0, y, 0, [[0.505, 0], [0.505, 0.02]], 20, rgb("#8c979c"));
  },
  tree(g) {
    g.s = S.wood;
    g.tube([[0, -0.1, 0], [0.1, 0.25, 0], [-0.05, 0.5, 0.1]], [0.3, 0.22, 0.14], 7, rgb("#6b5140"));
    g.s = S.leaf;
    for (const [x, y, z, r] of [[0, 0.72, 0, 2.3], [1.5, 0.56, 0.5, 1.7], [-1.4, 0.58, -0.6, 1.8], [0.2, 0.54, -1.5, 1.6], [-0.4, 0.55, 1.5, 1.6]] as const) g.blob(x, y, z, r, 0.2, r, GREY, { wob: 0.35, fine: true, seed: x * 7 + 3, dark: 0.5 });
  },
  palm(g) {
    g.s = S.wood;
    g.tube([[0, -0.1, 0], [0.3, 0.4, 0], [1, 0.84, 0]], [0.36, 0.26, 0.2], 8, rgb("#a08562"));
    g.s = S.leaf;
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4, c = Math.cos(a), s = Math.sin(a), L = 3.9;
      g.sheet([1 + c * 0.2 - s * 0.3, 0.85, s * 0.2 + c * 0.3], [1 + c * 0.2 + s * 0.3, 0.85, s * 0.2 - c * 0.3], [1 + c * L * 0.55 + s * 0.5, 0.94 - (k % 3) * 0.03, s * L * 0.55 - c * 0.5], [1 + c * L * 0.55 - s * 0.5, 0.94 - (k % 3) * 0.03, s * L * 0.55 + c * 0.5], rgb("#4f8a3c"));
      g.tri([1 + c * L * 0.55 + s * 0.5, 0.94 - (k % 3) * 0.03, s * L * 0.55 - c * 0.5], [1 + c * L * 0.55 - s * 0.5, 0.94 - (k % 3) * 0.03, s * L * 0.55 + c * 0.5], [1 + c * L, 0.72 - (k % 3) * 0.05, s * L], rgb("#6fa04a"), true);
    }
  },
  banyan(g) {
    g.s = S.wood;
    g.lathe(0, -0.05, 0, [[0.62, 0], [0.4, 0.1], [0.34, 0.34], [0.5, 0.46]], 12, rgb("#6b5140"));
    for (let k = 0; k < 9; k++) g.tube([[Math.cos(k * 0.7) * 1.3, 0.5, Math.sin(k * 0.7) * 1.3], [Math.cos(k * 0.7) * 1.35, -0.02, Math.sin(k * 0.7) * 1.35]], [0.05, 0.06], 5, rgb("#7a6048"));
    g.s = S.leaf;
    for (let k = 0; k < 11; k++) g.blob(Math.cos(k * 0.63) * (k ? 1.7 : 0), k ? 0.66 : 0.82, Math.sin(k * 0.63) * (k ? 1.7 : 0), 1.25, 0.2, 1.25, rgb(LEAF[k % 4]!), { wob: 0.35, fine: true, seed: k, dark: 0.5 });
    g.as(S.cloth, () => g.lathe(0, 0.12, 0, [[0.42, 0], [0.41, 0.03]], 12, rgb("#d8334a")));
  },
  hay(g) {
    g.s = S.cloth;
    g.lathe(0, -0.05, 0, [[0.48, 0], [0.5, 0.4], [0.34, 0.8], [0.04, 1.05], [0.001, 1.06]], 12, (r) => rgb(r % 2 ? "#d6b15c" : "#c29a48"));
  },
  lamp(g) {
    g.s = S.chrome;
    g.tube([[0, 0, 0], [0, 0.9, 0], [0, 1, 0.9], [0, 1, 2.4]], [0.2, 0.15, 0.13, 0.11], 7, rgb("#3a4448"));
    g.as(glow(0.35), () => g.ball(0, 0.985, 2.6, 0.5, 0.018, 0.9, rgb("#ffdf9a"), 9));
  },
  sign(g) {
    g.s = S.chrome;
    for (const x of [-2.6, 2.6]) g.cyl(x, -0.02, 0, 0.2, 0.2, 0.7, 7, rgb("#6f7a80"));
    g.s = S.paint;
    g.box(0, 0.5, 0, 8, 0.48, 0.3, rgb("#14506b"));
    g.box(0, 0.53, 0.17, 7.6, 0.42, 0.05, GREY);
    g.box(-2.4, 0.57, 0.21, 2, 0.32, 0.04, rgb("#a3222c"));
    for (let k = 0; k < 3; k++) g.box(1.2, 0.6 + k * 0.1, 0.21, 4 - k * 0.8, 0.05, 0.04, rgb("#2b2430"));
  },
  temple(g) {
    g.s = S.stone;
    const c = rgb("#f6e3c0"), d = rgb("#d98a3c");
    for (let k = 0; k < 4; k++) g.box(0, -0.06 + k * 0.03, 0, 1.3 - k * 0.1, 0.06, 1.3 - k * 0.1, shade(c, 0.9));
    g.box(0, 0.06, 0, 0.72, 0.3, 0.72, c);
    g.lathe(0, 0.36, 0, [[0.4, 0], [0.42, 0.08], [0.34, 0.28], [0.2, 0.46], [0.08, 0.56], [0.001, 0.58]], 12, (r) => (r % 2 ? d : c));
    for (const [x, z] of [[-0.46, -0.46], [0.46, -0.46], [-0.46, 0.46], [0.46, 0.46]] as const) g.lathe(x, 0.06, z, [[0.07, 0], [0.07, 0.26], [0.1, 0.28], [0.07, 0.38], [0.001, 0.46]], 9, (r) => (r > 1 ? d : c));
    g.as(S.brass, () => g.lathe(0, 0.94, 0, [[0.03, 0], [0.05, 0.02], [0.001, 0.07]], 8, rgb("#f2b632")));
    g.as(S.cloth, () => g.sheet([0, 1, 0], [0.24, 0.99, 0.02], [0.24, 1.05, 0.02], [0, 1.07, 0], rgb("#ff7a1c")));
    g.as(glow(0.3), () => g.box(0, 0.06, 0.365, 0.2, 0.2, 0.01, rgb("#ffb04a")));
  },
  container(g) {
    g.s = S.paint;
    g.box(0, 0, 0, 0.96, 0.98, 0.98, GREY, { ao: 0.85 });
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) g.box(s * 0.485, 0.05, -0.44 + k * 0.11, 0.03, 0.88, 0.04, shade(GREY, 0.8));
  },
  scarecrow(g) {
    g.s = S.wood;
    g.box(0, 0, 0, 0.05, 0.8, 0.05, rgb("#8a5a35"));
    g.box(0, 0.6, 0, 0.8, 0.04, 0.04, rgb("#8a5a35"));
    g.s = S.cloth;
    g.sheet([-0.36, 0.64, 0.03], [0.36, 0.64, 0.03], [0.2, 0.3, 0.03], [-0.2, 0.3, 0.03], rgb("#d8334a"));
    g.ball(0, 0.78, 0, 0.11, 0.09, 0.11, rgb("#e6d8b0"), 9);
    g.lathe(0, 0.84, 0, [[0.22, 0], [0.11, 0.02], [0.09, 0.1], [0.001, 0.11]], 10, rgb("#b58d4e"));
  },
  pump(g) {
    g.s = S.paint;
    g.box(0, 0.86, 0.1, 1, 0.14, 0.9, rgb("#f4f5f8"));
    g.box(0, 0.89, 0.56, 1.01, 0.09, 0.02, GREY);
    for (const x of [-0.4, 0.4]) g.cyl(x, 0, 0.35, 0.02, 0.02, 0.86, 8, rgb("#c9ccd2"));
    for (const x of [-0.18, 0.18]) {
      g.rbox(x, 0.2, 0.3, 0.09, 0.4, 0.09, 0.01, rgb("#d8232f"));
      g.as(glow(0.25), () => g.box(x, 0.28, 0.347, 0.06, 0.07, 0.005, rgb("#dff6ff")));
    }
    g.s = S.plaster;
    g.box(0, 0, -0.34, 0.7, 0.66, 0.3, rgb("#f6eedb"));
  },
  boat(g) {
    g.s = S.wood;
    g.hull([{ z: -0.5, w: 0.1, lo: 0.4, hi: 0.9 }, { z: -0.3, w: 0.42, lo: 0, hi: 0.72 }, { z: 0.2, w: 0.48, lo: 0, hi: 0.68 }, { z: 0.5, w: 0.06, lo: 0.5, hi: 1.05 }], 14, GREY);
    g.box(0, 0.6, 0, 0.7, 0.06, 0.55, rgb("#6b3f2a"));
  },
  umbrella(g) {
    g.s = S.chrome;
    g.cyl(0, 0, 0, 0.1, 0.1, 0.96, 6, rgb("#e4e7ec"));
    g.s = S.cloth;
    g.lathe(0, 0.72, 0, [[3.2, 0], [1.9, 0.14], [0.001, 0.27]], 10, (_, k) => (k % 2 ? GREY : rgb("#fff6e2")));
    g.sheet([1.2, 0.06, -1], [3.4, 0.06, -1], [3.4, 0.06, 1.4], [1.2, 0.06, 1.4], rgb("#2fc9b0"));
  },
};

export class Country {
  readonly group = new Group();
  private readonly parts: { mesh: Mesh; x: number; z: number; r: number; far: number }[] = [];
  private readonly train = new Group();
  private readonly arms: Mesh[] = [];
  private readonly bars = new Group();
  private readonly herd: Record<CruiserKind, InstancedMesh>;
  private readonly signal: Mesh[] = [];

  constructor(private readonly land: Land, plan: CityPlan, private readonly cruise: Cruise, low: boolean) {
    const ground = surface({ low, far: true }), tint = surface({ low, far: true, tint: true }), shiny = surface({ low, far: true, tint: true, clearcoat: low ? 0 : 0.5 });
    this.terrain(ground);
    this.roads(ground);
    this.things(tint, low);
    this.extras(plan, ground, tint);
    const make = (g: Geo, n: number) => {
      const m = new InstancedMesh(g.build(), shiny, Math.max(1, n));
      m.count = n;
      m.castShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    const many = (k: CruiserKind) => cruise.list.filter((c) => c.kind === k).length;
    this.herd = { car: make(car(), many("car")), bus: make(bus(), many("bus")), truck: make(truck(), many("truck")) };
    for (const k of Object.keys(this.herd) as CruiserKind[]) cruise.list.filter((c) => c.kind === k).forEach((c, i) => this.herd[k].setColorAt(i, tone.set(PAINTS[c.tint]!)));
  }

  private color(x: number, z: number, y: number, slope: number): RGB {
    const n = 0.5 + 0.5 * Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2) * Math.cos(z * 0.037), dry = rgb("#a98d57"), green = rgb("#6f8a45"), rock = rgb("#8f7763");
    let c = mix(mix(green, dry, n), rock, Math.min(1, slope * 1.3 + Math.max(0, y - 60) / 90));
    const near = (id: string, color: RGB, k: number) => {
      const d = DISTRICTS.find((q) => q.id === id)!, t = Math.max(0, Math.min(1, (d.r * 1.25 - Math.hypot(x - d.x, z - d.z)) / 40));
      c = mix(c, color, t * k);
    };
    // Fields in squares, each with its own crop.
    const plot = Math.floor(x / 34) * 7 + Math.floor(z / 42) * 13;
    near("fields", rgb(["#d9b21f", "#e3c02c", "#7d9a3c", "#c9a22a", "#93a845"][((plot % 5) + 5) % 5]!), 0.92);
    near("village", rgb("#b8935c"), 0.7);
    near("industry", rgb("#8f8578"), 0.85);
    if (x > 150 && z > 290) c = mix(c, rgb("#e6cf9c"), Math.min(1, (x - 150) / 26));
    if (Math.abs(x - 32) < 150 && Math.abs(z - 356) < 118 && x < 160) c = rgb("#b5a48c");
    return c;
  }
  private terrain(mat: MeshStandardMaterial) {
    const L = this.land, step = 24;
    for (let j0 = 0; j0 < L.nz - 1; j0 += step) for (let i0 = 0; i0 < L.nx - 1; i0 += step) {
      const ni = Math.min(step, L.nx - 1 - i0), nj = Math.min(step, L.nz - 1 - j0), w = ni + 1, pos: number[] = [], nor: number[] = [], col: number[] = [], sur: number[] = [], idx: number[] = [];
      for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
        const gi = i0 + i, gj = j0 + j, x = LAND.x0 + gi * LAND.cell, z = LAND.z0 + gj * LAND.cell, at = (a: number, b: number) => L.grid[Math.max(0, Math.min(L.nz - 1, b)) * L.nx + Math.max(0, Math.min(L.nx - 1, a))]!;
        // Under the city itself the city draws its own ground.
        const inside = x > -214 && x < 212 && z > -206 && z < 211, y = at(gi, gj) - (inside ? 3 : 0);
        const dx = (at(gi + 1, gj) - at(gi - 1, gj)) / (2 * LAND.cell), dz = (at(gi, gj + 1) - at(gi, gj - 1)) / (2 * LAND.cell), l = Math.hypot(dx, 1, dz), c = this.color(x, z, y, Math.hypot(dx, dz));
        pos.push(x, y, z);
        nor.push(-dx / l, 1 / l, -dz / l);
        col.push(...c);
        sur.push(...(x > 150 && z > 290 ? S.dirt : S.grass));
      }
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
        const o = j * w + i;
        // The same diagonal as in the height map.
        idx.push(o, o + w, o + 1, o + 1, o + w, o + w + 1);
      }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
      g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
      g.setAttribute("surf", new Uint8BufferAttribute(new Uint8Array(sur), 4, true));
      g.setIndex(idx);
      g.computeBoundingSphere();
      const m = new Mesh(g, mat);
      m.receiveShadow = true;
      this.group.add(m);
    }
  }
  private roads(mat: MeshStandardMaterial) {
    for (const r of this.land.roads) {
      const g = new Geo(), dirt = r.kind === "track" || r.kind === "hill", c: RGB = dirt ? rgb("#c09a68") : [0.27, 0.27, 0.27], spots = r.spots;
      const row = (i: number, u0: number, u1: number, up: number, n: number): P3[] => Array.from({ length: n + 1 }, (_, k) => {
        const q = spots[i]!, u = u1 + (u0 - u1) * (k / n);
        return [q.x - q.tz * u, q.y + up, q.z + q.tx * u];
      });
      g.s = dirt ? S.dirt : S.road;
      g.skin(spots.map((_, i) => row(i, -r.half, r.half, 0.03, 4).reverse()), () => c);
      // Shoulders go down into the land, so no edge ever floats.
      for (const s of [-1, 1]) g.skin(spots.map((q): P3[] => {
        const a: P3 = [q.x - q.tz * r.half * s, q.y + 0.03, q.z + q.tx * r.half * s], b: P3 = [q.x - q.tz * (r.half + 2.4) * s, q.y - 0.5, q.z + q.tx * (r.half + 2.4) * s];
        return s > 0 ? [a, b] : [b, a];
      }), () => (dirt ? shade(c, 0.85) : rgb("#a58a62")));
      if (!dirt) {
        g.s = S.line;
        const white = rgb("#efe6cf"), dash = (from: number, to: number, u0: number, u1: number) => g.skin(spots.slice(from, to + 1).map((_, k) => row(from + k, u0, u1, 0.055, 1).reverse()), () => white);
        for (let i = 2; i < spots.length - 3; i += 4) dash(i, i + 1, -0.09, 0.09);
        if (r.kind === "highway" || r.kind === "beach") for (const s of [-1, 1]) dash(0, spots.length - 1, s * (r.half - 0.5) - 0.07, s * (r.half - 0.5) + 0.07);
      }
      const m = new Mesh(g.build(), mat);
      m.receiveShadow = true;
      this.group.add(m);
    }
  }
  private things(mat: MeshStandardMaterial, low: boolean) {
    const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), K = new Vector3(), up = new Vector3(0, 1, 0);
    for (const kind of Object.keys(SHAPES) as (keyof typeof SHAPES)[]) {
      const g = new Geo();
      SHAPES[kind](g);
      const shape = g.build(), places = new Map<string, Thing[]>();
      // In bundles of a few hundred metres, so what you cannot see is not drawn.
      for (const t of this.land.things) if (t.kind === kind) {
        const k = `${Math.round(t.x / 260)},${Math.round(t.z / 260)}`, l = places.get(k);
        if (l) l.push(t);
        else places.set(k, [t]);
      }
      for (const list of places.values()) {
        const m = new InstancedMesh(shape, mat, list.length);
        list.forEach((t, i) => {
          m.setMatrixAt(i, M.compose(P.set(t.x, t.y, t.z), Q.setFromAxisAngle(up, t.rot), K.set(t.w, t.h, t.d)));
          m.setColorAt(i, tone.set(kind === "tree" ? LEAF[t.tint % 8]! : PAINTS[t.tint % 8]!));
        });
        m.castShadow = m.receiveShadow = true;
        m.computeBoundingSphere();
        const s = m.boundingSphere!;
        this.parts.push({ mesh: m, x: s.center.x, z: s.center.z, r: s.radius, far: kind === "tower" || kind === "office" || kind === "chimney" || kind === "temple" ? 1500 : low ? 260 : 520 });
        this.group.add(m);
      }
    }
  }

  /** Gates, railway, roofs to drive on, a pond. */
  private extras(plan: CityPlan, mat: MeshStandardMaterial, tint: MeshStandardMaterial) {
    const g = new Geo(), stone = rgb("#d99f62"), pale = rgb("#efc78e"), red = rgb("#a3222c"), gold = rgb("#f2b632"), steel = rgb("#8c979c"), wood = rgb("#6b4a35");
    for (const w of plan.walls) {
      g.s = S.stone;
      const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, a = w.x1 - w.x0, b = w.z1 - w.z0;
      g.box(cx, -0.5, cz, a, 7.4, b, stone, { ao: 0.7 });
      for (let k = 0, n = Math.max(1, Math.round(Math.max(a, b) / 1.6)); k < n; k++) g.box(a > b ? w.x0 + ((k + 0.5) * a) / n : cx, 6.9, a > b ? cz : w.z0 + ((k + 0.5) * b) / n, a > b ? a / n / 1.7 : b > a ? a : a, 0.9, a > b ? b : b / n / 1.7, pale);
    }
    OPENINGS.forEach((o, i) => g.in(o.x, 0, o.z, o.axis === "x" ? 0 : Math.PI / 2, () => {
      const W = GATE_HALF + 0.3;
      g.s = S.stone;
      for (const s of [-1, 1]) {
        g.cyl(s * (W + 1.3), -0.5, 0, 2, 1.7, 10.5, 14, stone);
        chhatri(g, s * (W + 1.3), 10, 0, 1.5, pale, rgb("#1f7a6d"), 12);
      }
      // A pointed arch, then a wall above it.
      const n = 16, top = (k: number): P3 => {
        const t = (k / n) * 2 - 1;
        return [t * W, 5 + 3.1 * (1 - Math.abs(t) ** 1.7), 0];
      };
      for (let k = 0; k < n; k++) for (const z of [-1.5, 1.5]) {
        const [a, b] = [top(k), top(k + 1)], q: [P3, P3, P3, P3] = [[a[0], a[1], z], [b[0], b[1], z], [b[0], 10.4, z], [a[0], 10.4, z]];
        g.sheet(q[0], q[1], q[2], q[3], pale);
      }
      for (let k = 0; k < n; k++) {
        const [a, b] = [top(k), top(k + 1)];
        g.sheet([a[0], a[1], -1.5], [b[0], b[1], -1.5], [b[0], b[1], 1.5], [a[0], a[1], 1.5], shade(stone, 0.7));
      }
      g.box(0, 10.4, 0, W * 2 + 0.6, 0.6, 3.6, stone);
      for (let k = -2; k <= 2; k++) chhatri(g, k * 2.6, 11, 0, 0.8, pale, rgb("#d8334a"), 9);
      const t = sign(GATES[i]!.name);
      for (const z of [-1, 1]) {
        const b = new Geo();
        b.s = S.paint;
        b.panel(-3.4, 3.4, 8.5, 10.1, 1.56, [1, 1, 1]);
        const m = new Mesh(b.build({ uv: true }), surface({ map: t, far: true }));
        m.position.set(o.x, 0, o.z);
        m.rotation.y = (o.axis === "x" ? 0 : Math.PI / 2) + (z < 0 ? Math.PI : 0);
        this.group.add(m);
      }
      // The wooden doors, shut when you may not leave.
      const d = new Geo();
      d.s = S.wood;
      for (const s of [-1, 1]) {
        d.box((s * W) / 2, 0, 0, W - 0.1, 4.9, 0.4, wood);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) d.as(S.brass, () => d.ball(s * (0.9 + x * 1.3), 0.8 + y * 1.1, 0.24, 0.13, 0.13, 0.08, gold, 8)), d.as(S.brass, () => d.ball(s * (0.9 + x * 1.3), 0.8 + y * 1.1, -0.24, 0.13, 0.13, 0.08, gold, 8));
      }
      const m = new Mesh(d.build(), mat);
      m.position.set(o.x, 0, o.z);
      m.rotation.y = o.axis === "x" ? 0 : Math.PI / 2;
      this.bars.add(m);
    }));
    this.group.add(this.bars);

    // Railway: two rails on sleepers, and the crossing.
    const y = 0.03, len = RAIL.x1 - RAIL.x0;
    g.s = S.stone;
    g.box((RAIL.x0 + RAIL.x1) / 2, -0.8, RAIL.z, len, 0.78, 4.6, rgb("#8f8578"));
    g.s = S.wood;
    for (let x = RAIL.x0; x < RAIL.x1; x += 1.6) if (Math.abs(x - 45) > 7.5) g.box(x, y - 0.04, RAIL.z, 0.34, 0.1, 2.9, wood);
    g.s = S.chrome;
    for (const s of [-1, 1]) g.box((RAIL.x0 + RAIL.x1) / 2, y, RAIL.z + s * 0.85, len, 0.07, 0.1, steel);
    for (const s of [-1, 1]) {
      const z = RAIL.z + s * 8.4, x = 45 - s * 7.6;
      g.as(S.paint, () => g.box(x, 0, z, 0.7, 1.3, 0.7, red));
      g.as(S.chrome, () => g.cyl(45 + s * 8.2, 0, z, 0.1, 0.1, 4, 7, steel));
      const a = new Geo();
      a.s = S.paint;
      for (let k = 0; k < 8; k++) a.box(s * (0.9 + k * 1.75), -0.1, 0, 1.75, 0.2, 0.16, rgb(k % 2 ? "#fff6e2" : "#d8232f"));
      const m = new Mesh(a.build(), mat);
      m.position.set(x, 1.15, z);
      this.arms.push(m);
      const l = new Geo();
      l.s = glow(0.7);
      l.ball(0, 0, 0, 0.26, 0.26, 0.14, rgb("#ff2f2f"), 10);
      const lamp = new Mesh(l.build(), mat);
      lamp.position.set(45 + s * 8.2, 3.7, z + s * 0.16);
      this.signal.push(lamp);
      this.group.add(m, lamp);
    }

    // Skyline Square.
    for (const t of this.land.things) if (t.kind === "ramp") {
      const h = Math.abs(t.h), x0 = t.x - t.w / 2, x1 = t.x + t.w / 2, z0 = t.z - t.d / 2, z1 = t.z + t.d / 2;
      if (t.h > 0) {
        g.as(S.plaster, () => g.box(t.x, t.y - 1, t.z, t.w, h + 0.95, t.d, rgb("#c98f5a"), { ao: 0.7, top: rgb("#b5a48c") }));
        g.as(glass(0.9), () => {
          for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.box(x0 + ((k + 0.5) * t.w) / 6, t.y + 1.4, t.z + (s * t.d) / 2, 2.4, 2, 0.08, rgb("#3a4c58"));
        });
        g.as(S.paint, () => {
          for (const s of [-1, 1]) for (let k = 0; k < t.w / 2; k++) g.box(x0 + 1 + k * 2, t.y + h - 0.45, z0 + (s > 0 ? t.d : 0), 2, 0.4, 0.2, k % 2 ? gold : red);
        });
      } else {
        g.s = S.wood;
        g.quad([x0, t.y, z1], [x1, t.y + h, z1], [x1, t.y + h, z0], [x0, t.y, z0], rgb("#a5763f"));
        for (const [z, f] of [[z1, 1], [z0, -1]] as const) f > 0 ? g.tri([x0, t.y - 0.5, z], [x1, t.y - 0.5, z], [x1, t.y + h, z], rgb("#c8402a")) : g.tri([x1, t.y - 0.5, z], [x0, t.y - 0.5, z], [x1, t.y + h, z], rgb("#c8402a"));
        for (let k = 1; k < 5; k++) g.as(glow(0.25), () => {
          const a = x0 + (t.w * k) / 5, yy = t.y + (h * k) / 5 + 0.04, m = h / t.w;
          for (const s of [-1, 1]) g.sheet([a + 1.2, yy + 1.2 * m, t.z], [a, yy, t.z + s * 3], [a - 0.7, yy - 0.7 * m, t.z + s * 3], [a + 0.5, yy + 0.5 * m, t.z], gold);
        });
      }
    }
    // The village pond.
    const py = this.land.height(-420, -96) + 0.06;
    g.s = [3, 18, 130, 0];
    g.disc(-420, py, -98, 13, 30, rgb("#3f7f86"), rgb("#6aa39a"));
    g.s = S.stone;
    for (let k = 0; k < 30; k++) g.blob(-420 + Math.cos(k * 0.21) * 13.4, py, -98 + Math.sin(k * 0.21) * 13.4, 0.9, 0.5, 0.8, rgb("#9a8a78"), { wob: 0.3, fine: true, seed: k });
    const m = new Mesh(g.build(), mat);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    this.group.add(m);

    const engine = new Geo(), wagon = new Geo();
    engine.s = wagon.s = S.paint;
    engine.rbox(-7, 2.3, 0, 13, 3, 2.9, 0.25, rgb("#1f4fa0"));
    engine.rbox(-2, 2.9, 0, 4, 3.2, 2.9, 0.3, rgb("#f0a51e"));
    engine.as(glass(0.9), () => engine.box(0.02, 3.2, 0, 0.1, 0.9, 2.2, rgb("#26303a")));
    engine.as(glow(0.7), () => engine.ball(0.05, 4.7, 0, 0.1, 0.26, 0.26, rgb("#fff0bd"), 10));
    wagon.rbox(-7, 2.5, 0, 14, 3.1, 2.9, 0.25, GREY);
    wagon.rbox(-7, 1.6, 0, 14.05, 0.5, 2.94, 0.1, rgb("#fff1cf"));
    wagon.as(glass(0.9), () => {
      for (const s of [-1, 1]) for (let k = 0; k < 8; k++) wagon.box(-1.2 - k * 1.65, 2.7, s * 1.46, 1, 0.8, 0.06, rgb("#3a4c58"));
    });
    for (const q of [engine, wagon]) for (const x of [-2.4, -4.2, -10.2, -12]) for (const s of [-1, 1]) q.as(S.rubber, () => q.in(x, 0.55, s * 0.9, Math.PI / 2, () => q.wheel(0, 0, 0, 0.5, 0.2, 12, rgb("#1f1c24"), steel)));
    const e = new Mesh(engine.build(), mat), w = new InstancedMesh(wagon.build(), tint, 5);
    for (let k = 0; k < 5; k++) {
      w.setMatrixAt(k, new Matrix4().makeTranslation(-14.6 - k * 14.6, 0, 0));
      w.setColorAt(k, tone.set(["#a3222c", "#1f7a4d", "#a3222c", "#2b6cb8", "#a3222c"][k]!));
    }
    e.castShadow = w.castShadow = true;
    w.frustumCulled = false;
    this.train.add(e, w);
    this.group.add(this.train);
  }

  /** `closed`: the doors of the gates. */
  update(time: number, eye: { x: number; z: number }, closed: boolean, high: boolean) {
    for (const p of this.parts) p.mesh.visible = high || Math.hypot(p.x - eye.x, p.z - eye.z) - p.r < p.far;
    this.bars.visible = closed;
    const x = trainAt(time), down = barrierAt(time);
    this.train.visible = x !== null;
    if (x !== null) this.train.position.set(x, 0.1, RAIL.z);
    this.arms.forEach((a, i) => (a.rotation.z = (1 - down) * 1.35 * (i ? 1 : -1)));
    this.signal.forEach((l, i) => (l.visible = down > 0.05 && Math.sin(time * 8 + i * Math.PI) > 0));
    const n = { car: 0, bus: 0, truck: 0 };
    for (const c of this.cruise.list) this.herd[c.kind].setMatrixAt(n[c.kind]++, MAT.compose(POS.set(c.x, c.y, c.z), ROT.setFromEuler(EUL.set(c.pitch, c.heading, 0, "YXZ")), ONE));
    for (const m of Object.values(this.herd)) m.instanceMatrix.needsUpdate = true;
  }
}
const MAT = new Matrix4(), POS = new Vector3(), ROT = new Quaternion(), ONE = new Vector3(1, 1, 1), tone = new Color();
const EUL = new Euler();

function sign(text: string): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 680;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = "#a3222c";
  g.fillRect(0, 0, 680, 160);
  g.strokeStyle = "#ffd23f";
  g.lineWidth = 9;
  g.strokeRect(10, 10, 660, 140);
  g.font = '86px "Yatra One", serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#4d0b12";
  g.fillText(text, 344, 90);
  g.fillStyle = "#ffd23f";
  g.fillText(text, 340, 84);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
