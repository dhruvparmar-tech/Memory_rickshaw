/** Builds one big mesh out of many shapes, so the whole city needs very few draw calls. */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Uint8BufferAttribute } from "three";

export type RGB = readonly [number, number, number];
const cache = new Map<string, RGB>();
/** Hex colour to the linear values three.js wants, with an optional brightness. */
export function rgb(hex: string, k = 1): RGB {
  const id = `${hex}|${k}`;
  let c = cache.get(id);
  if (!c) {
    const col = new Color(hex);
    c = [col.r * k, col.g * k, col.b * k];
    if (cache.size < 4000) cache.set(id, c);
  }
  return c;
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** What something is made of: [kind, roughness, metalness, glow], each 0-255. The kinds are painted in surfaces.ts. */
export type Surf = readonly [number, number, number, number];
export const S = {
  matte: [0, 215, 0, 0],
  plaster: [1, 225, 0, 0],
  paint: [3, 60, 25, 0],
  chrome: [3, 45, 235, 0],
  brass: [3, 80, 220, 0],
  rubber: [0, 200, 0, 0],
  plastic: [3, 95, 0, 0],
  wood: [4, 190, 0, 0],
  cloth: [5, 235, 0, 0],
  skin: [0, 150, 0, 0],
  stone: [7, 205, 0, 0],
  leaf: [8, 170, 0, 0],
  road: [10, 210, 0, 0],
  tiles: [11, 200, 0, 0],
  dirt: [12, 245, 0, 0],
  grass: [13, 240, 0, 0],
  plaza: [14, 205, 0, 0],
  line: [15, 170, 0, 0],
} as const satisfies Record<string, Surf>;
/** Window glass. Each window has its own number, which decides when its light goes on. */
export const glass = (random: number): Surf => [2, 22, 90, Math.max(1, Math.min(254, Math.round(random * 255)))];
/** Something that shines by itself, 0 to 1. */
export const glow = (k: number): Surf => [6, 200, 0, Math.round(Math.min(1, k) * 255)];

export type P3 = readonly [number, number, number];
interface Frame { x: number; y: number; z: number; s: number; c: number; k: number }

const ico = [sphere(0), sphere(1)] as const;
function sphere(detail: number) {
  const g = new IcosahedronGeometry(1, detail);
  const p = g.getAttribute("position");
  const points: P3[] = [];
  const index: number[] = [];
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const v: P3 = [p.getX(i), p.getY(i), p.getZ(i)];
    const id = v.map((n) => n.toFixed(3)).join();
    let at = seen.get(id);
    if (at === undefined) {
      at = points.push(v) - 1;
      seen.set(id, at);
    }
    index.push(at);
  }
  return { points, index };
}

export class Geo {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uvs: number[] = [];
  private sur: number[] = [];
  private piv: number[] = [];
  private lim: number[] = [];
  private idx: number[] = [];
  private f: Frame = { x: 0, y: 0, z: 0, s: 0, c: 1, k: 1 };
  private stack: Frame[] = [];
  /** Current material for everything drawn next. */
  s: Surf = S.matte;
  /** Current limb number (people only): 1-2 legs, 3-4 arms. */
  limb = 0;
  /** Where the current thing stands, so it can grow out of the ground or shrink away. */
  private pivot: P3 = [0, 0, 0];

  /** Work inside a moved, turned and scaled local space. */
  in(x: number, y: number, z: number, rot: number, draw: () => void, scale = 1) {
    this.stack.push(this.f);
    const p = this.point([x, y, z]);
    const s = Math.sin(rot);
    const c = Math.cos(rot);
    const f = this.f;
    this.f = { x: p[0], y: p[1], z: p[2], s: f.s * c + f.c * s, c: f.c * c - f.s * s, k: f.k * scale };
    draw();
    this.f = this.stack.pop()!;
  }
  /** Like `in`, and the thing drawn becomes one object that can grow or shrink. */
  thing(x: number, y: number, z: number, rot: number, draw: () => void, scale = 1) {
    const before = this.pivot;
    this.pivot = this.point([x, y, z]);
    this.in(x, y, z, rot, draw, scale);
    this.pivot = before;
  }
  /** Tiny details go into this second mesh, which is only shown near the camera. */
  tiny: Geo | null = null;
  small(draw: (g: Geo) => void) {
    const t = this.tiny ?? this;
    const f = t.f, s = t.s;
    t.f = this.f;
    t.s = this.s;
    draw(t);
    t.f = f;
    t.s = s;
  }
  /** Draw with another material, then go back. */
  as(s: Surf, draw: () => void) {
    const before = this.s;
    this.s = s;
    draw();
    this.s = before;
  }

  private point(p: P3): P3 {
    const { x, y, z, s, c, k } = this.f;
    return [x + (p[0] * c + p[2] * s) * k, y + p[1] * k, z + (p[2] * c - p[0] * s) * k];
  }

  private vert(p: P3, n: P3, c: RGB, u = 0, v = 0): number {
    const q = this.point(p);
    this.pos.push(q[0], q[1], q[2]);
    this.nor.push(n[0] * this.f.c + n[2] * this.f.s, n[1], n[2] * this.f.c - n[0] * this.f.s);
    this.col.push(c[0], c[1], c[2]);
    this.uvs.push(u, v);
    this.sur.push(this.s[0], this.s[1], this.s[2], this.s[3]);
    this.piv.push(this.pivot[0], this.pivot[1], this.pivot[2]);
    this.lim.push(this.limb);
    return this.pos.length / 3 - 1;
  }

  /** Four corners, anti-clockwise when seen from outside. The first two use `c`, the last two `top`. */
  quad(a: P3, b: P3, d: P3, e: P3, c: RGB, top: RGB = c, uv?: readonly [number, number, number, number]) {
    const n = normal(a, b, d);
    const [u0, v0, u1, v1] = uv ?? [0, 0, 1, 1];
    const i = this.vert(a, n, c, u0, v0);
    this.vert(b, n, c, u1, v0);
    this.vert(d, n, top, u1, v1);
    this.vert(e, n, top, u0, v1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  sheet(a: P3, b: P3, d: P3, e: P3, c: RGB, top: RGB = c) {
    this.quad(a, b, d, e, c, top);
    this.quad(b, a, e, d, c, top);
  }
  tri(a: P3, b: P3, d: P3, c: RGB, both = false) {
    const n = normal(a, b, d);
    const i = this.vert(a, n, c);
    this.vert(b, n, c);
    this.vert(d, n, c);
    this.idx.push(i, i + 1, i + 2);
    if (both) this.tri(a, d, b, c);
  }
  /** Flat rectangle on the ground, facing up. */
  floor(x0: number, x1: number, z0: number, z1: number, y: number, c: RGB) {
    const n: P3 = [0, 1, 0];
    const i = this.vert([x0, y, z1], n, c, 0, 0);
    this.vert([x1, y, z1], n, c, 1, 0);
    this.vert([x1, y, z0], n, c, 1, 1);
    this.vert([x0, y, z0], n, c, 0, 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Rectangle on a wall that faces +z. */
  panel(x0: number, x1: number, y0: number, y1: number, z: number, c: RGB, top: RGB = c, uv?: readonly [number, number, number, number]) {
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c, top, uv);
  }

  /** Box standing at height y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, o: { ao?: number; top?: RGB; skip?: string } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const low = shade(c, o.ao ?? 1);
    const skip = o.skip ?? "";
    if (!skip.includes("s")) this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], low, c);
    if (!skip.includes("n")) this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], low, c);
    if (!skip.includes("e")) this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], low, c);
    if (!skip.includes("w")) this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], low, c);
    if (!skip.includes("t")) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o.top ?? c);
    if (!skip.includes("b")) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], shade(c, 0.6));
  }
  /** Box with soft rounded edges: catches the light like real things do. (x, y, z) is the middle. */
  rbox(x: number, y: number, z: number, w: number, h: number, d: number, r: number, c: RGB) {
    const H = [w / 2, h / 2, d / 2];
    const R = Math.min(r, ...H);
    const line = (k: number) => [-H[k]!, -H[k]! + R, H[k]! - R, H[k]!];
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      const U = line(u), V = line(v);
      const base = this.pos.length / 3;
      for (const b of V) for (const a of U) {
        const p = [0, 0, 0];
        p[axis] = side * H[axis]!;
        p[u] = a;
        p[v] = b;
        const q = p.map((t, k) => Math.max(-H[k]! + R, Math.min(H[k]! - R, t)));
        const n = scaleTo([p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!], 1);
        this.vert([x + q[0]! + n[0] * R, y + q[1]! + n[1] * R, z + q[2]! + n[2] * R], n, c);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const a = base + j * 4 + i;
        if (side > 0) this.idx.push(a, a + 1, a + 5, a, a + 5, a + 4);
        else this.idx.push(a, a + 5, a + 1, a, a + 4, a + 5);
      }
    }
  }

  /** Upright cylinder or cone. */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, c: RGB, o: { ao?: number; cap?: RGB | null } = {}) {
    const low = shade(c, o.ao ?? 1);
    const slope = (r0 - r1) / Math.max(h, 0.001);
    const base = this.pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const nx = Math.sin(a), nz = Math.cos(a);
      const l = Math.hypot(1, slope);
      const n: P3 = [nx / l, slope / l, nz / l];
      this.vert([x + nx * r0, y, z + nz * r0], n, low);
      this.vert([x + nx * r1, y + h, z + nz * r1], n, c);
    }
    for (let i = 0; i < seg; i++) {
      const p = base + i * 2;
      this.idx.push(p, p + 2, p + 3, p, p + 3, p + 1);
    }
    if (o.cap !== null && r1 > 0.001) this.disc(x, y + h, z, r1, seg, o.cap ?? c);
  }
  disc(x: number, y: number, z: number, r: number, seg: number, c: RGB, edge: RGB = c) {
    const m = this.vert([x, y, z], [0, 1, 0], c, 0.5, 0.5);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      this.vert([x + Math.sin(a) * r, y, z + Math.cos(a) * r], [0, 1, 0], edge, 0.5 + Math.sin(a) / 2, 0.5 + Math.cos(a) / 2);
    }
    for (let i = 1; i <= seg; i++) this.idx.push(m, m + i, m + i + 1);
  }
  /** Shape turned on a potter's wheel: a list of [radius, height], bottom to top. */
  lathe(x: number, y: number, z: number, profile: readonly (readonly [number, number])[], seg: number, color: RGB | ((row: number, k: number) => RGB), rx = 1, rz = 1) {
    const base = this.pos.length / 3;
    const c = (r: number, k: number) => (typeof color === "function" ? color(r, k) : color);
    profile.forEach(([r, h], n) => {
      const a = profile[Math.max(0, n - 1)]!, b = profile[Math.min(profile.length - 1, n + 1)]!;
      const dr = b[0] - a[0], dh = b[1] - a[1];
      const l = Math.hypot(dr, dh) || 1;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const sx = Math.sin(t), cz = Math.cos(t);
        this.vert([x + sx * r * rx, y + h, z + cz * r * rz], scaleTo([(sx * dh) / l / rx, -dr / l, (cz * dh) / l / rz], 1), c(n, i));
      }
    });
    const w = seg + 1;
    for (let n = 0; n < profile.length - 1; n++) for (let i = 0; i < seg; i++) {
      const p = base + n * w + i;
      this.idx.push(p, p + 1, p + w + 1, p, p + w + 1, p + w);
    }
  }
  /** Smooth ball or egg. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, c: RGB, seg = 12, from = 0, to = 1) {
    const rows = Math.max(4, Math.round(seg * 0.6));
    const base = this.pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const b = Math.PI * (1 - (from + ((to - from) * j) / rows));
      const sy = Math.sin(b), cy = Math.cos(b);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const p: P3 = [Math.sin(a) * sy, cy, Math.cos(a) * sy];
        this.vert([x + p[0] * rx, y + p[1] * ry, z + p[2] * rz], scaleTo([p[0] / rx, p[1] / ry, p[2] / rz], 1), c);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const p = base + j * (seg + 1) + i;
      this.idx.push(p, p + 1, p + seg + 2, p, p + seg + 2, p + seg + 1);
    }
  }
  /** Rounded limb between two points. */
  limbo(a: P3, b: P3, ra: number, rb: number, c: RGB, seg = 8) {
    this.tube([a, b], [ra, rb], seg, c);
    this.ball(a[0], a[1], a[2], ra, ra, ra, c, seg);
    this.ball(b[0], b[1], b[2], rb, rb, rb, c, seg);
  }
  /** Smooth pipe through a list of points. */
  tube(path: readonly P3[], r: number | readonly number[], seg: number, c: RGB | ((k: number) => RGB)) {
    const base = this.pos.length / 3;
    let last: P3 = [0, 0, 0];
    path.forEach((p, n) => {
      const a = path[Math.max(0, n - 1)]!, b = path[Math.min(path.length - 1, n + 1)]!;
      const d = scaleTo([b[0] - a[0], b[1] - a[1], b[2] - a[2]], 1);
      // Carry the direction along the pipe, so it never twists or pinches at a bend.
      const up: P3 = Math.abs(d[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
      const k = last[0] * d[0] + last[1] * d[1] + last[2] * d[2];
      const carried: P3 = [last[0] - d[0] * k, last[1] - d[1] * k, last[2] - d[2] * k];
      const s = scaleTo(n > 0 && Math.hypot(...carried) > 0.1 ? carried : cross(d, up), 1);
      last = s;
      const u = cross(s, d);
      const R = typeof r === "number" ? r : r[n]!;
      const cc = typeof c === "function" ? c(n) : c;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const x = Math.cos(t), y = Math.sin(t);
        const nn: P3 = [s[0] * x + u[0] * y, s[1] * x + u[1] * y, s[2] * x + u[2] * y];
        this.vert([p[0] + nn[0] * R, p[1] + nn[1] * R, p[2] + nn[2] * R], nn, cc);
      }
    });
    for (let n = 0; n < path.length - 1; n++) for (let i = 0; i < seg; i++) {
      const p = base + n * (seg + 1) + i;
      this.idx.push(p, p + seg + 2, p + 1, p, p + seg + 1, p + seg + 2);
    }
  }
  /**
   * Smooth body made of rounded cross-sections along z, for cars, boats and animals.
   * Each section: z, half width, bottom, top, and how square it is (2 = oval, 6 = almost a box).
   */
  hull(sections: readonly { z: number; w: number; lo: number; hi: number; sq?: number }[], seg: number, color: RGB | ((angle: number, row: number) => RGB)) {
    const rows = sections.map((s) => {
      const n = 2 / (s.sq ?? 3);
      const cy = (s.lo + s.hi) / 2, h = (s.hi - s.lo) / 2;
      return Array.from({ length: seg + 1 }, (_, i): P3 => {
        const a = (i / seg) * Math.PI * 2;
        const x = Math.sin(a), y = Math.cos(a);
        return [Math.sign(x) * Math.abs(x) ** n * s.w, cy + Math.sign(y) * Math.abs(y) ** n * h, s.z];
      });
    });
    const base = this.pos.length / 3;
    rows.forEach((row, r) => row.forEach((p, k) => {
      const a = row[k === 0 ? seg - 1 : k - 1]!, b = row[k === seg ? 1 : k + 1]!;
      const e = rows[Math.max(0, r - 1)]![k]!, f = rows[Math.min(rows.length - 1, r + 1)]![k]!;
      const n = scaleTo(cross([f[0] - e[0], f[1] - e[1], f[2] - e[2]], [b[0] - a[0], b[1] - a[1], b[2] - a[2]]), 1);
      this.vert(p, n, typeof color === "function" ? color((k / seg) * 360, r) : color);
    }));
    const w = seg + 1;
    // Sections may be listed front to back or back to front.
    const flip = sections[sections.length - 1]!.z < sections[0]!.z;
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < seg; k++) {
      const i = base + r * w + k;
      if (flip) this.idx.push(i, i + 1, i + w + 1, i, i + w + 1, i + w);
      else this.idx.push(i, i + w + 1, i + 1, i, i + w, i + w + 1);
    }
    if (flip) for (let i = base; i < this.pos.length / 3; i++) for (let k = 0; k < 3; k++) this.nor[i * 3 + k] = -this.nor[i * 3 + k]!;
    for (const [row, s, end] of [[rows[0]!, sections[0]!, 0], [rows[rows.length - 1]!, sections[sections.length - 1]!, rows.length - 1]] as const) {
      const out = (end === 0) === flip ? 1 : -1;
      const c = typeof color === "function" ? color(0, end) : color;
      const m = this.vert([0, (s.lo + s.hi) / 2, s.z], [0, 0, out], c);
      row.forEach((p) => this.vert(p, [0, 0, out], c));
      for (let k = 1; k <= seg; k++) this.idx.push(m, ...(out > 0 ? [m + k + 1, m + k] : [m + k, m + k + 1]));
    }
  }
  /** Wheel with a rounded tyre and a shaped hub, axle along x. */
  wheel(x: number, y: number, z: number, r: number, w: number, seg: number, tyre: RGB, hub: RGB) {
    const ring = (profile: readonly (readonly [number, number])[], c: RGB, side: number) => {
      const base = this.pos.length / 3;
      profile.forEach(([rad, off], n) => {
        const a = profile[Math.max(0, n - 1)]!, b = profile[Math.min(profile.length - 1, n + 1)]!;
        const dr = b[0] - a[0], dx = (b[1] - a[1]) * side;
        const l = Math.hypot(dr, dx) || 1;
        for (let i = 0; i <= seg; i++) {
          const t = (i / seg) * Math.PI * 2;
          const cy = Math.cos(t), cz = Math.sin(t);
          this.vert([x + off * side, y + cy * rad, z + cz * rad], [(-dr / l) * side, (cy * dx * side) / l, (cz * dx * side) / l], c);
        }
      });
      const q = seg + 1;
      for (let n = 0; n < profile.length - 1; n++) for (let i = 0; i < seg; i++) {
        const p = base + n * q + i;
        if (side > 0) this.idx.push(p, p + 1, p + q + 1, p, p + q + 1, p + q);
        else this.idx.push(p, p + q + 1, p + 1, p, p + q, p + q + 1);
      }
    };
    const h = w / 2;
    for (const side of [-1, 1]) {
      this.as(S.rubber, () => ring([[r, 0], [r, h * 0.55], [r * 0.95, h * 0.92], [r * 0.82, h], [r * 0.66, h * 0.9]], tyre, side));
      this.as(S.chrome, () => ring([[r * 0.67, h * 0.86], [r * 0.6, h * 0.6], [r * 0.34, h * 0.66], [r * 0.26, h * 1.02], [0.001, h * 1.12]], hub, side));
      this.as(S.rubber, () => {
        // Holes in the hub, so you can see it turning.
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2, b = a + 0.5, m = x + side * (h * 0.67 + 0.004);
          const p = (t: number, q: number): P3 => [m, y + Math.cos(t) * r * q, z + Math.sin(t) * r * q];
          const q: [P3, P3, P3, P3] = [p(a, 0.4), p(a, 0.56), p(b, 0.56), p(b, 0.4)];
          if (side > 0) this.quad(q[3], q[2], q[1], q[0], tyre);
          else this.quad(q[0], q[1], q[2], q[3], tyre);
        }
      });
    }
  }
  /** Small simple lump (flowers, fruit). */
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, c: RGB, o: { wob?: number; dark?: number; seed?: number; fine?: boolean } = {}) {
    const base = this.pos.length / 3;
    const wob = o.wob ?? 0;
    const dark = o.dark ?? 0.62;
    // Tiny things use a much simpler ball: nobody can tell, and phones thank us.
    const ball = ico[!o.fine && Math.max(rx, ry, rz) * this.f.k < 0.27 ? 0 : 1];
    ball.points.forEach((p, i) => {
      const k = 1 + wob * (Math.sin((o.seed ?? 1) * 12.9 + i * 78.2) * 0.5);
      this.vert([x + p[0] * rx * k, y + p[1] * ry * k, z + p[2] * rz * k], p, shade(c, dark + (1 - dark) * (p[1] * 0.5 + 0.5)));
    });
    for (const i of ball.index) this.idx.push(base + i);
  }
  /** Picture card with its own light direction (leaves look round and soft that way). */
  card(p: P3, u: P3, v: P3, n: P3, c: RGB, uv: readonly [number, number, number, number]) {
    const at = (a: number, b: number): P3 => [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b, p[2] + u[2] * a + v[2] * b];
    const i = this.vert(at(-1, -1), n, c, uv[0], uv[3]);
    this.vert(at(1, -1), n, c, uv[2], uv[3]);
    this.vert(at(1, 1), n, c, uv[2], uv[1]);
    this.vert(at(-1, 1), n, c, uv[0], uv[1]);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Thin square beam between two points. */
  beam(a: P3, b: P3, t: number, c: RGB) {
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const n = scaleTo(d, 1);
    const up: P3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = scaleTo(cross(n, up), t / 2);
    const u = scaleTo(cross(s, n), t / 2);
    const q = (p: P3, i: number, j: number): P3 => [p[0] + s[0] * i + u[0] * j, p[1] + s[1] * i + u[1] * j, p[2] + s[2] * i + u[2] * j];
    const ring: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) {
      const [i0, j0] = ring[k]!;
      const [i1, j1] = ring[(k + 1) % 4]!;
      this.quad(q(a, i1, j1), q(a, i0, j0), q(b, i0, j0), q(b, i1, j1), c);
    }
  }
  /** Softly rounded skin through a grid of points. */
  skin(rows: P3[][], color: (row: number, col: number) => RGB) {
    const w = rows[0]!.length;
    const base = this.pos.length / 3;
    rows.forEach((row, r) => row.forEach((p, k) => {
      const a = rows[r]![Math.max(0, k - 1)]!, b = rows[r]![Math.min(w - 1, k + 1)]!;
      const c = rows[Math.max(0, r - 1)]![k]!, d = rows[Math.min(rows.length - 1, r + 1)]![k]!;
      this.vert(p, scaleTo(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]), 1), color(r, k), k / (w - 1), r / (rows.length - 1));
    }));
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < w - 1; k++) {
      const i = base + r * w + k;
      this.idx.push(i, i + 1, i + w + 1, i, i + w + 1, i + w);
    }
  }
  /** Skin with a darker inside. */
  shell(rows: P3[][], color: (row: number, col: number) => RGB, inside = 0.4) {
    this.skin(rows, color);
    const w = rows[0]!.length - 1;
    this.skin(rows.map((r) => [...r].reverse()), (r, k) => shade(color(r, w - k), inside));
  }

  /** Add everything from another shape, at the current place. */
  join(o: Geo) {
    const base = this.vertices, before = this.s;
    for (let i = 0; i < o.pos.length / 3; i++) {
      this.s = [o.sur[i * 4]!, o.sur[i * 4 + 1]!, o.sur[i * 4 + 2]!, o.sur[i * 4 + 3]!];
      this.vert([o.pos[i * 3]!, o.pos[i * 3 + 1]!, o.pos[i * 3 + 2]!], [o.nor[i * 3]!, o.nor[i * 3 + 1]!, o.nor[i * 3 + 2]!], [o.col[i * 3]!, o.col[i * 3 + 1]!, o.col[i * 3 + 2]!]);
    }
    for (const i of o.idx) this.idx.push(base + i);
    this.s = before;
  }

  get vertices() {
    return this.pos.length / 3;
  }
  build(o: { uv?: boolean; pivot?: boolean; limb?: boolean } = {}): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute("surf", new Uint8BufferAttribute(new Uint8Array(this.sur), 4, true));
    if (o.uv) g.setAttribute("uv", new BufferAttribute(new Float32Array(this.uvs), 2));
    if (o.pivot) g.setAttribute("pivot", new BufferAttribute(new Float32Array(this.piv), 3));
    if (o.limb) g.setAttribute("limb", new BufferAttribute(new Float32Array(this.lim), 1));
    g.setIndex(this.vertices > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

function cross(a: P3, b: P3): P3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function scaleTo(a: P3, len: number): P3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [(a[0] / l) * len, (a[1] / l) * len, (a[2] / l) * len];
}
function normal(a: P3, b: P3, c: P3): P3 {
  return scaleTo(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]), 1);
}
