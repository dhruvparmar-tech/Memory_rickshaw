/** People: rounded, friendly figures with faces, saris, kurtas and walking legs. */
import { Color, Group, InstancedBufferAttribute, InstancedMesh, Object3D } from "three";
import { Geo, mix, rgb, S, shade, type P3, type RGB } from "./geo";
import { shadowOf, surface, type SurfaceOptions } from "./surfaces";

export interface Look {
  style: "sari" | "kurta" | "shirt" | "dress" | "coat";
  skin: string;
  hair: "short" | "bun" | "long" | "cap" | "turban" | "sailor" | "pigtails" | "fur" | "bob" | "waves";
  hairColor: string;
  /** "tint" leaves the cloth neutral, so every copy can have its own colour. */
  main: string;
  second: string;
  trim: string;
  beard?: string;
  moustache?: string;
  glasses?: boolean;
  bindi?: boolean;
}
const NEUTRAL: RGB = [0.92, 0.92, 0.92];
const cloth = (c: string): RGB => (c === "tint" ? NEUTRAL : rgb(c));

/** Draws a person standing at 0,0,0 and facing +z. About 1.7 m tall. */
export function figure(g: Geo, k: Look, seg = 10) {
  const skin = rgb(k.skin), dark = rgb("#241a1c"), main = cloth(k.main), second = cloth(k.second), trim = rgb(k.trim);
  const hair = rgb(k.hairColor);
  g.limb = 0;
  g.s = S.cloth;
  const leg = (side: 1 | -1, c: RGB, shoe: RGB, bare: boolean) => {
    g.limb = side > 0 ? 1 : 2;
    g.as(bare ? S.skin : S.cloth, () => g.tube([[side * 0.085, 0.8, 0], [side * 0.09, 0.44, 0.012], [side * 0.09, 0.09, -0.005]], [0.095, 0.075, 0.058], seg, c));
    g.as(S.rubber, () => g.ball(side * 0.092, 0.045, 0.045, 0.062, 0.05, 0.125, shoe, seg));
    g.limb = 0;
  };
  const arm = (side: 1 | -1, c: RGB, long: boolean) => {
    g.limb = side > 0 ? 3 : 4;
    const a: P3 = [side * 0.19, 1.27, 0], b: P3 = [side * 0.262, 1.0, 0.01], e: P3 = [side * 0.262, 0.78, 0.07];
    g.as(S.cloth, () => g.limbo(a, long ? b : [side * 0.24, 1.1, 0], 0.072, 0.06, c, seg));
    if (long) g.as(S.cloth, () => g.limbo(b, [e[0], e[1] + 0.05, e[2] - 0.01], 0.058, 0.05, c, seg));
    g.as(S.skin, () => {
      if (!long) g.tube([[side * 0.235, 1.14, 0], b, e], [0.046, 0.044, 0.035], seg, skin);
      g.ball(e[0], e[1] - 0.025, e[2] + 0.01, 0.042, 0.055, 0.045, skin, 8);
    });
    if (k.bindi) g.as(S.brass, () => g.cyl(e[0], e[1] + 0.05, e[2] - 0.01, 0.045, 0.045, 0.035, 9, rgb("#f2b632"), { cap: null }));
    g.limb = 0;
  };

  switch (k.style) {
    case "sari":
    case "dress": {
      const sari = k.style === "sari";
      const hem = sari ? 0.05 : 0.42;
      for (const s of [1, -1] as const) leg(s, sari ? main : skin, rgb(sari ? "#8a5a35" : "#d8334a"), !sari);
      g.lathe(0, 0, 0, [[sari ? 0.235 : 0.3, hem], [sari ? 0.24 : 0.305, hem + 0.07], [sari ? 0.215 : 0.26, hem + 0.14], [0.195, 0.6], [0.2, 0.8], [0.155, 0.99]], seg + 6, (r, i) => (r < 2 ? trim : shade(main, i % 3 ? 1 : 0.88)), 1, 0.86);
      g.lathe(0, 0, 0, [[0.155, 0.97], [0.175, 1.1], [0.19, 1.22], [0.15, 1.32], [0.06, 1.37]], seg + 4, second, 1, 0.74);
      if (sari) {
        // The loose end goes over the shoulder and down the back.
        const path: [number, number, number, number][] = [[-0.17, 0.95, 0.12, 0.09], [0.0, 1.14, 0.155, 0.1], [0.14, 1.31, 0.09, 0.085], [0.17, 1.36, 0, 0.085], [0.165, 1.26, -0.13, 0.095], [0.15, 0.95, -0.2, 0.12], [0.14, 0.6, -0.235, 0.14]];
        g.shell(path.map(([x, y, z, w]): P3[] => [[x + w * 0.75, y - w * 0.65, z], [x + w * 0.6, y - w * 0.52, z + 0.012], [x - w * 0.6, y + w * 0.52, z + 0.012], [x - w * 0.75, y + w * 0.65, z]]), (_, c) => (c === 0 || c === 3 ? trim : main), 0.7);
      }
      break;
    }
    case "kurta":
      for (const s of [1, -1] as const) leg(s, second, rgb("#7a4a2c"), false);
      g.lathe(0, 0, 0, [[0.215, 0.5], [0.205, 0.72], [0.185, 0.92], [0.2, 1.12], [0.205, 1.24], [0.15, 1.33], [0.066, 1.38]], seg + 6, main, 1, 0.76);
      g.tube([[0, 0.96, 0.139], [0, 1.12, 0.15], [0, 1.24, 0.154], [0, 1.325, 0.115]], 0.013, 6, trim);
      for (let i = 0; i < 4; i++) g.as(S.brass, () => g.ball(0, 1.02 + i * 0.07, 0.158, 0.01, 0.01, 0.009, rgb("#f2b632"), 6));
      break;
    case "coat":
    case "shirt": {
      const coat = k.style === "coat";
      for (const s of [1, -1] as const) leg(s, second, dark, false);
      g.lathe(0, 0, 0, [[0.185, coat ? 0.6 : 0.76], [0.19, 0.86], [0.182, 0.96], [0.2, 1.12], [0.21, 1.24], [0.155, 1.33], [0.068, 1.38]], seg + 6, main, 1, 0.76);
      g.as(S.rubber, () => g.cyl(0, 0.84, 0, 0.196, 0.194, 0.045, seg + 6, dark, { cap: null }));
      if (coat) {
        for (const s of [-1, 1]) {
          for (let i = 0; i < 4; i++) g.as(S.brass, () => g.ball(s * 0.055, 0.92 + i * 0.09, 0.146 + i * 0.004, 0.015, 0.015, 0.009, rgb("#f2b632"), 7));
          g.as(S.brass, () => g.rbox(s * 0.17, 1.325, 0, 0.12, 0.03, 0.11, 0.012, rgb("#f2b632")));
        }
      } else g.tube([[0, 0.88, 0.139], [0, 1.12, 0.15], [0, 1.24, 0.156], [0, 1.325, 0.118]], 0.008, 5, shade(main, 0.7));
      break;
    }
  }
  const long = k.style === "coat" || k.style === "kurta";
  arm(1, k.style === "sari" ? second : main, long);
  arm(-1, k.style === "sari" ? second : main, long);

  // Head.
  g.s = S.skin;
  g.cyl(0, 1.33, 0.004, 0.06, 0.055, 0.12, seg, skin, { cap: null });
  g.ball(0, 1.545, 0.012, 0.142, 0.168, 0.152, skin, seg + 4);
  g.ball(0, 1.455, 0.05, 0.088, 0.075, 0.09, skin, seg);
  for (const s of [-1, 1]) {
    g.ball(s * 0.14, 1.535, 0, 0.026, 0.042, 0.032, skin, 7);
    g.as(S.paint, () => {
      g.ball(s * 0.056, 1.555, 0.139, 0.026, 0.03, 0.017, rgb("#fffaf0"), 8);
      g.ball(s * 0.054, 1.553, 0.149, 0.016, 0.02, 0.012, dark, 8);
      g.ball(s * 0.049, 1.561, 0.16, 0.005, 0.006, 0.004, WHITE, 5);
    });
    g.tube([[s * 0.026, 1.603, 0.151], [s * 0.056, 1.614, 0.147], [s * 0.088, 1.602, 0.132]], 0.0075, 5, mix(hair, dark, 0.4));
    g.ball(s * 0.078, 1.49, 0.115, 0.03, 0.022, 0.016, mix(skin, rgb("#d8506a"), 0.28), 7);
  }
  g.ball(0, 1.525, 0.162, 0.019, 0.027, 0.022, shade(skin, 1.06), 7);
  g.tube([[-0.043, 1.466, 0.139], [-0.02, 1.453, 0.15], [0.02, 1.453, 0.15], [0.043, 1.466, 0.139]], 0.0075, 5, rgb("#8c2f33"));
  if (k.bindi) g.ball(0, 1.61, 0.153, 0.011, 0.011, 0.006, rgb("#d8142c"), 6);
  if (k.glasses) g.as(S.chrome, () => {
    for (const s of [-1, 1]) {
      g.tube(Array.from({ length: 13 }, (_, i): P3 => [s * 0.057 + Math.cos((i / 12) * 6.283) * 0.037, 1.552 + Math.sin((i / 12) * 6.283) * 0.034, 0.171]), 0.004, 4, rgb("#c9a24a"));
      g.tube([[s * 0.094, 1.556, 0.168], [s * 0.142, 1.56, 0.02]], 0.004, 4, rgb("#c9a24a"));
    }
    g.tube([[-0.02, 1.558, 0.172], [0.02, 1.558, 0.172]], 0.004, 4, rgb("#c9a24a"));
  });
  g.s = S.cloth;
  if (k.beard) {
    const b = rgb(k.beard);
    g.ball(0, 1.43, 0.052, 0.112, 0.1, 0.108, b, seg);
    g.ball(0, 1.37, 0.07, 0.07, 0.08, 0.07, b, 8);
    g.as(S.skin, () => g.tube([[-0.036, 1.463, 0.157], [0, 1.452, 0.164], [0.036, 1.463, 0.157]], 0.0095, 5, rgb("#a8444a")));
  }
  if (k.beard || k.moustache) {
    const m = rgb(k.moustache ?? k.beard!);
    for (const s of [-1, 1]) g.tube([[0, 1.492, 0.17], [s * 0.034, 1.487, 0.164], [s * 0.07, 1.478, 0.138]], [0.016, 0.014, 0.006], 6, m);
  }
  switch (k.hair) {
    case "short":
      g.ball(0, 1.585, -0.014, 0.153, 0.15, 0.155, hair, seg + 2, 0.36);
      g.ball(0.03, 1.665, 0.085, 0.1, 0.042, 0.06, hair, 8);
      break;
    case "bun":
      g.ball(0, 1.582, -0.02, 0.153, 0.15, 0.154, hair, seg + 2, 0.34);
      g.ball(0, 1.57, -0.175, 0.078, 0.078, 0.07, hair, 9);
      for (let i = 0; i < 8; i++) g.blob(Math.cos(i * 0.785) * 0.072, 1.57 + Math.sin(i * 0.785) * 0.072, -0.165, 0.021, 0.021, 0.021, rgb(i % 2 ? "#fff6e0" : "#ffb02e"), { dark: 0.85 });
      break;
    case "long":
      g.ball(0, 1.585, -0.016, 0.153, 0.15, 0.156, hair, seg + 2, 0.34);
      g.tube([[0, 1.6, -0.14], [0, 1.36, -0.17], [0, 1.02, -0.2], [0.01, 0.84, -0.19]], [0.08, 0.062, 0.045, 0.02], 8, hair);
      break;
    case "pigtails":
      g.ball(0, 1.585, -0.014, 0.153, 0.152, 0.156, hair, seg + 2, 0.36);
      for (const s of [-1, 1]) {
        g.tube([[s * 0.13, 1.6, -0.03], [s * 0.22, 1.56, -0.04], [s * 0.235, 1.44, -0.03]], [0.035, 0.05, 0.02], 7, hair);
        g.blob(s * 0.16, 1.605, -0.03, 0.045, 0.045, 0.03, rgb(k.trim), { dark: 0.85, fine: true });
      }
      break;
    case "turban": {
      g.ball(0, 1.57, -0.018, 0.15, 0.12, 0.15, hair, seg, 0.3);
      const t = rgb(k.trim);
      for (let i = 0; i < 5; i++) g.in(0, 0, 0, i * 0.7, () => g.tube(Array.from({ length: 15 }, (_, q): P3 => {
        const a = (q / 14) * 6.283;
        return [Math.sin(a) * (0.158 - i * 0.012), 1.635 + i * 0.027 + Math.cos(a) * 0.022, Math.cos(a) * (0.16 - i * 0.012)];
      }), 0.032, 6, shade(t, i % 2 ? 0.88 : 1)));
      g.ball(0, 1.71, 0, 0.11, 0.075, 0.11, t, 9);
      break;
    }
    case "cap":
      g.ball(0, 1.585, -0.014, 0.153, 0.14, 0.155, hair, seg, 0.4);
      g.rbox(0, 1.695, 0, 0.21, 0.085, 0.3, 0.035, rgb(k.trim));
      break;
    case "fur": {
      // Warm mountain hat with ear flaps.
      g.ball(0, 1.585, -0.014, 0.153, 0.14, 0.155, hair, seg, 0.4);
      g.ball(0, 1.68, -0.005, 0.158, 0.135, 0.158, rgb(k.trim), seg + 2, 0.4);
      const f = rgb("#e9dcc4");
      for (let i = 0; i < 14; i++) g.blob(Math.sin(i * 0.449) * 0.158, 1.665 - Math.cos(i * 0.449) * -0.012, Math.cos(i * 0.449) * 0.162, 0.046, 0.05, 0.046, f, { dark: 0.8, wob: 0.3, seed: i });
      for (const s of [-1, 1]) g.ball(s * 0.155, 1.54, -0.02, 0.036, 0.1, 0.065, f, 8);
      break;
    }
    case "bob":
      g.ball(0, 1.585, -0.016, 0.16, 0.156, 0.162, hair, seg + 2, 0.36);
      g.ball(0, 1.51, -0.055, 0.166, 0.14, 0.12, hair, seg);
      g.ball(0, 1.675, 0.08, 0.125, 0.045, 0.07, hair, 9);
      break;
    case "waves":
      g.ball(0, 1.59, -0.02, 0.162, 0.16, 0.162, hair, seg + 2, 0.35);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.ball(s * (0.142 + (i % 2) * 0.024), 1.6 - i * 0.066, -0.045 - (i % 2) * 0.012, 0.058, 0.055, 0.075, hair, 8);
      for (let i = 0; i < 4; i++) g.ball(0, 1.55 - i * 0.075, -0.13, 0.15, 0.06, 0.07, hair, 9);
      g.ball(-0.055, 1.682, 0.085, 0.09, 0.05, 0.062, hair, 9);
      break;
    case "sailor":
      g.ball(0, 1.585, -0.014, 0.153, 0.14, 0.155, hair, seg, 0.4);
      g.lathe(0, 1.635, -0.004, [[0.156, 0], [0.16, 0.055], [0.19, 0.085], [0.196, 0.12], [0.17, 0.142], [0.001, 0.15]], 16, (r) => (r < 2 ? dark : WHITE));
      g.as(S.paint, () => g.shell([[[-0.13, 1.645, 0.11], [0, 1.64, 0.158], [0.13, 1.645, 0.11]], [[-0.13, 1.622, 0.17], [0, 1.608, 0.23], [0.13, 1.622, 0.17]]], () => dark));
      g.as(S.brass, () => g.ball(0, 1.69, 0.172, 0.024, 0.024, 0.012, rgb("#f2b632"), 8));
      break;
  }
  g.s = S.matte;
}
const WHITE: RGB = [1, 0.99, 0.96];

const CROWD: Look[] = [
  { style: "sari", skin: "#a86f48", hair: "bun", hairColor: "#1d1618", main: "tint", second: "#f2c14e", trim: "#f2b632", bindi: true },
  { style: "kurta", skin: "#8f5b3a", hair: "short", hairColor: "#1d1618", main: "tint", second: "#f4ead2", trim: "#e8d8b0", moustache: "#1d1618" },
  { style: "shirt", skin: "#b57e54", hair: "short", hairColor: "#2a1d18", main: "tint", second: "#3f5573", trim: "#2b2430" },
  { style: "sari", skin: "#c18a5e", hair: "long", hairColor: "#2a1d18", main: "tint", second: "#2f8f83", trim: "#fbf4e4", bindi: true },
  { style: "kurta", skin: "#9a6240", hair: "turban", hairColor: "#d9d2c6", main: "tint", second: "#fbf4e4", trim: "#e8642c", beard: "#e6e0d6" },
  { style: "dress", skin: "#a86f48", hair: "pigtails", hairColor: "#1d1618", main: "tint", second: "#fbf4e4", trim: "#e6589b" },
];

const OBJ = new Object3D();
const COL = new Color();
export interface Pose { phase: number; swing: number; arms: number; lean: number }

/** Many people drawn together. */
export class Crowd {
  readonly group = new Group();
  private readonly kinds: { mesh: InstancedMesh; walk: InstancedBufferAttribute; n: number }[] = [];
  private readonly rings: InstancedMesh;
  private ringCount = 0;

  constructor(count: number, private readonly colors: readonly string[], low: boolean) {
    const o: SurfaceOptions = { limbs: true, tint: true, low };
    const m = surface(o), d = shadowOf(o);
    for (const look of CROWD) {
      const n = Math.ceil(count / CROWD.length) + 1;
      const g = new Geo();
      figure(g, look, low ? 6 : 8);
      const shape = g.build({ limb: true });
      const walk = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
      shape.setAttribute("aWalk", walk);
      const mesh = new InstancedMesh(shape, m, n);
      mesh.customDepthMaterial = d;
      mesh.castShadow = !low;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, COL.set("#fff"));
      this.kinds.push({ mesh, walk, n: 0 });
      this.group.add(mesh);
    }
    // Swimming rings, for when the sea comes to town.
    const r = new Geo();
    r.s = S.plastic;
    r.tube(Array.from({ length: 21 }, (_, q): P3 => [Math.cos((q / 20) * 6.283) * 0.4, 0, Math.sin((q / 20) * 6.283) * 0.4]), 0.15, 9, (q) => (Math.floor(q / 2.5) % 2 ? rgb("#fbf4e4") : [0.9, 0.9, 0.9]));
    this.rings = new InstancedMesh(r.build(), surface({ tint: true, low }), count);
    this.rings.setColorAt(0, COL.set("#fff"));
    this.rings.frustumCulled = false;
    this.group.add(this.rings);
  }

  begin(rings: boolean) {
    for (const k of this.kinds) k.n = 0;
    this.ringCount = 0;
    this.rings.visible = rings;
  }
  add(i: number, x: number, y: number, z: number, heading: number, scale: number, p: Pose, ring: boolean) {
    const look = i % CROWD.length;
    const k = this.kinds[look]!;
    const n = k.n++;
    OBJ.position.set(x, y, z);
    OBJ.rotation.set(0, heading, p.lean, "YXZ");
    OBJ.scale.setScalar(CROWD[look]!.style === "dress" ? scale * 0.76 : scale);
    OBJ.updateMatrix();
    k.mesh.setMatrixAt(n, OBJ.matrix);
    k.mesh.setColorAt(n, COL.set(this.colors[(i * 5 + Math.floor(i / 6)) % this.colors.length]!));
    k.walk.setXYZW(n, p.phase, p.swing, p.arms, 0);
    if (!ring) return;
    OBJ.position.y = y + 0.86;
    OBJ.scale.setScalar(1);
    OBJ.updateMatrix();
    this.rings.setMatrixAt(this.ringCount, OBJ.matrix);
    this.rings.setColorAt(this.ringCount++, COL.set(["#ff4d5e", "#ffb02e", "#2b9bd8", "#ff6fae"][i % 4]!));
  }
  done() {
    for (const { mesh, walk, n } of this.kinds) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = walk.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    this.rings.count = this.ringCount;
    this.rings.instanceMatrix.needsUpdate = true;
    this.rings.instanceColor!.needsUpdate = true;
  }
}

/** One important person: a passenger or the driver. */
export class Actor {
  readonly mesh: InstancedMesh;
  private readonly walk: InstancedBufferAttribute;
  constructor(look: Look, low: boolean, extra?: (g: Geo) => void) {
    const o: SurfaceOptions = { limbs: true, low, keep: true };
    const g = new Geo();
    figure(g, look, 14);
    extra?.(g);
    const shape = g.build({ limb: true });
    this.walk = new InstancedBufferAttribute(new Float32Array(4), 4);
    shape.setAttribute("aWalk", this.walk);
    this.mesh = new InstancedMesh(shape, surface(o), 1);
    this.mesh.customDepthMaterial = shadowOf(o);
    OBJ.position.set(0, 0, 0);
    OBJ.rotation.set(0, 0, 0);
    OBJ.scale.setScalar(1);
    OBJ.updateMatrix();
    this.mesh.setMatrixAt(0, OBJ.matrix);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  pose(p: Partial<Pose> & { sit?: number }) {
    this.walk.setXYZW(0, p.phase ?? 0, p.swing ?? 0, p.arms ?? 0, p.sit ?? 0);
    this.walk.needsUpdate = true;
  }
}
