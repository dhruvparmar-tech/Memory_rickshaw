/** Turns the ribbons of a sky world into roads: painted deck, barriers, girders, towers and the balloons that hold them up. */
import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Uint8BufferAttribute, Vector3, type MeshStandardMaterial } from "three";
import { hillHeight } from "../../sim/hills";
import { Rng } from "../../sim/rng";
import type { Layout, Node, Paint } from "../../sim/sky/track";
import { add, cross, mul, unit, type V3 } from "../../sim/sky/vec";
import { Geo, glow, mix, rgb, S, shade, type RGB, type Surf } from "../geo";

const WHAT: Record<Paint, number> = { road: 0, arrows: 1, land: 2, plaza: 3, wood: 4, roof: 5, mat: 7 };
/** The deck, painted in surfaces.ts. */
const DECK: Surf = [9, 210, 0, 0];

export interface RoadLook { kerb: string; board: string; board2: string; girder: string; balloon: readonly string[] }
export const LOOKS: Record<"day" | "gold" | "dusk" | "night", RoadLook> = {
  day: { kerb: "#c8202f", board: "#c8202f", board2: "#fff1cf", girder: "#22707a", balloon: ["#d8334a", "#f7b71d", "#2b8fb8", "#2f9d6b", "#e6589b"] },
  gold: { kerb: "#a3222c", board: "#f0a51e", board2: "#fff1cf", girder: "#8c2a34", balloon: ["#f0731a", "#d8334a", "#f7d774", "#19a38c"] },
  dusk: { kerb: "#b8296f", board: "#7b3fa0", board2: "#ffd23f", girder: "#4b1f7a", balloon: ["#e6589b", "#7b3fa0", "#f0a51e", "#2fc9b0"] },
  night: { kerb: "#22104a", board: "#2a1258", board2: "#1f7fd6", girder: "#1b1440", balloon: ["#c04dff", "#22c0ff", "#ff3f94", "#ffd23f"] },
};

/** Collects strips that run along a road. */
class Strip {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  sur: number[] = [];
  deck: number[] = [];
  idx: number[] = [];
  vert(p: V3, n: V3, c: RGB, s: Surf, d: readonly [number, number, number, number] = [0, 0, 1, 0]): number {
    this.pos.push(...p);
    this.nor.push(...n);
    this.col.push(...c);
    this.sur.push(...s);
    this.deck.push(...d);
    return this.pos.length / 3 - 1;
  }
  /** Joins two rows of points. Seen from outside, `a` to `b` goes forward and the points go to the left. */
  join(a: number, b: number, n: number) {
    for (let k = 0; k < n - 1; k++) this.idx.push(a + k, b + k, b + k + 1, a + k, b + k + 1, a + k + 1);
  }
  /** A box that stands on the road: middle of its foot, and its size to the right, up and along. */
  box(f: { t: V3; n: V3; r: V3 }, at: V3, w: number, h: number, d: number, c: RGB, s: Surf) {
    const x = mul(f.r, w / 2), y = mul(f.n, h), z = mul(f.t, d / 2);
    const P = (i: number, j: number, k: number): V3 => add(add(add(at, x, i), y, j), z, k);
    const face = (n: V3, q: readonly [V3, V3, V3, V3]) => {
      const i = q.map((p) => this.vert(p, n, c, s))[0]!;
      this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    const back = (a: V3) => mul(a, -1);
    // The right hand of the road is at -x when you look along +z, so the corners run the other way round.
    face(f.t, [P(1, 0, 1), P(-1, 0, 1), P(-1, 1, 1), P(1, 1, 1)]);
    face(back(f.t), [P(-1, 0, -1), P(1, 0, -1), P(1, 1, -1), P(-1, 1, -1)]);
    face(f.r, [P(1, 0, -1), P(1, 0, 1), P(1, 1, 1), P(1, 1, -1)]);
    face(back(f.r), [P(-1, 0, 1), P(-1, 0, -1), P(-1, 1, -1), P(-1, 1, 1)]);
    face(f.n, [P(1, 1, 1), P(-1, 1, 1), P(-1, 1, -1), P(1, 1, -1)]);
    face(back(f.n), [P(-1, 0, 1), P(1, 0, 1), P(1, 0, -1), P(-1, 0, -1)]);
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute("surf", new Uint8BufferAttribute(new Uint8Array(this.sur), 4, true));
    g.setAttribute("deck", new BufferAttribute(new Float32Array(this.deck), 4));
    g.setIndex(this.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

function ribbon(g: Strip, nodes: readonly Node[], look: RoadLook, o: { solid: boolean; night: boolean }) {
  const kerb = rgb(look.kerb), A = rgb(look.board), B = rgb(look.board2), steel = rgb(look.girder), gold = rgb("#f2b632");
  const plaza = nodes[0]!.paint === "plaza" || nodes[0]!.paint === "mat", middle = plaza ? nodes[nodes.length - 1]!.s / 2 : 0;
  const thick = plaza ? 2.2 : nodes[0]!.paint === "wood" ? 0.5 : 1.15;
  // Top.
  const across = [1, 0.5, 0, -0.5, -1];
  let last = -1;
  nodes.forEach((q, i) => {
    const row = (what: Paint) => across.map((k) => g.vert(add(q.p, q.r, k * q.w), q.n, kerb, DECK, [k * q.w, q.s - middle, q.w, WHAT[what]]))[0]!;
    const before = nodes[i - 1];
    // Where the paint changes, the old paint ends at the same line where the new one starts.
    if (before && before.paint !== q.paint) {
      g.join(last, row(before.paint), 5);
      last = row(q.paint);
      return;
    }
    const now = row(q.paint);
    if (last >= 0) g.join(last, now, 5);
    last = now;
  });
  // Painted side boards and the steel below. Each part: [from, to] as metres out from the edge and down.
  const parts: [[number, number], [number, number], (i: number) => RGB, Surf][] = [
    [[0, 0], [0.16, 0.14], () => gold, S.paint],
    [[0.16, 0.14], [0.1, thick], (i) => (Math.floor(i / 2) % 2 ? A : mix(A, B, 0.85)), S.paint],
    [[0.1, thick], [-0.8, thick + (plaza ? 1 : 0.5)], () => shade(steel, 0.8), S.plastic],
  ];
  if (!o.solid) for (const side of [1, -1]) for (const [a, b, color, s] of parts) {
    let before = -1;
    nodes.forEach((q, i) => {
      const at = ([out, down]: readonly [number, number]) => add(add(q.p, q.r, side * (q.w + out)), q.n, -down);
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      const n = unit(add(mul(q.r, (side * dy) / l), q.n, dx / l));
      const two = side > 0 ? [at(b), at(a)] : [at(a), at(b)];
      // Stripes have sharp edges: the old colour ends exactly where the next one starts.
      if (before >= 0) g.join(before, two.map((p) => g.vert(p, n, color(i - 1), s))[0]!, 2);
      before = two.map((p) => g.vert(p, n, color(i), s))[0]!;
    });
  }
  // Underside.
  if (!o.solid) {
    let before = -1;
    nodes.forEach((q, i) => {
      const down = thick + (plaza ? 1 : 0.5), c = shade(steel, i % 4 < 2 ? 0.55 : 0.7);
      const now = [-1, 1].map((k) => g.vert(add(add(q.p, q.r, k * (q.w - 0.8)), q.n, -down), mul(q.n, -1), c, S.plastic))[0]!;
      if (before >= 0) g.join(before, now, 2);
      before = now;
    });
    // A pipe under the middle keeps the road together.
    if (!plaza && nodes[0]!.paint !== "wood") for (let i = 2; i < nodes.length - 2; i += 3) g.box(nodes[i]!, add(nodes[i]!.p, nodes[i]!.n, -thick - 1.25), nodes[i]!.w * 1.1, 0.5, 0.5, steel, S.paint);
  } else {
    // A kicker is a full wedge of wood.
    const foot = nodes[0]!.p[1] - 0.05;
    for (const side of [1, -1]) {
      let before = -1;
      nodes.forEach((q, i) => {
        const top = add(q.p, q.r, side * q.w), low: V3 = [top[0], foot, top[2]];
        const two = side > 0 ? [low, top] : [top, low];
        const row = (k: number) => two.map((p) => g.vert(p, mul(q.r, side), k % 2 ? A : B, S.wood))[0]!;
        if (before >= 0) g.join(before, row(i - 1), 2);
        before = row(i);
      });
    }
    const e = nodes[nodes.length - 1]!, h = e.p[1] - foot;
    g.box({ t: unit([e.t[0], 0, e.t[2]]), n: [0, 1, 0], r: e.r }, [e.p[0], foot, e.p[2]], e.w * 2, h - 0.03, 0.12, A, S.wood);
  }
  // The ends of a road in the air get a face, so you never look into it.
  if (!o.solid) for (const [q, way] of [[nodes[0]!, -1], [nodes[nodes.length - 1]!, 1]] as const) {
    const P = (k: number, d: number) => add(add(q.p, q.r, k * q.w), q.n, -d), n = mul(q.t, way);
    const c = [P(1, 0), P(-1, 0), P(-1, thick), P(1, thick)].map((p) => g.vert(p, n, mix(A, B, 0.2), S.paint))[0]!;
    if (way > 0) g.idx.push(c, c + 2, c + 1, c, c + 3, c + 2);
    else g.idx.push(c, c + 1, c + 2, c, c + 2, c + 3);
  }
  // Barriers: posts, a striped board and a rail of light at night.
  for (const side of [1, -1]) {
    let strips: number[] = [];
    nodes.forEach((q, i) => {
      if (!(side > 0 ? q.railR : q.railL)) return void (strips = []);
      const base = add(q.p, q.r, side * (q.w - 0.12)), tone = (k: number) => (Math.floor(k / 2) % 2 ? A : B);
      const P = (out: number, h: number) => add(add(base, q.r, side * out), q.n, h);
      const inn = mul(q.r, -side), out = mul(q.r, side);
      const faces: [V3, V3, V3, RGB, Surf][] = [[P(0, 0.34), P(0, 0.86), inn, A, S.paint], [P(0.1, 0.86), P(0.1, 0.34), out, A, S.paint], [P(0, 0.86), P(0.1, 0.86), q.n, gold, o.night ? glow(0.35) : S.paint]];
      const row = (c: RGB) => faces.map(([a, b, n, color, s], j) => (side > 0 ? [b, a] : [a, b]).map((p) => g.vert(p, n, j < 2 ? c : color, s))[0]!);
      if (strips.length) row(tone(i - 1)).forEach((k, j) => g.join(strips[j]!, k, 2));
      strips = row(tone(i));
      if (i % 3 === 0) g.box(q, add(base, q.r, side * 0.14), 0.14, 0.92, 0.14, gold, S.paint);
    });
  }
}

const M = new Matrix4(), Q = new Quaternion(), P3 = new Vector3(), K = new Vector3(), tone = new Color();
export const basis = (out: Matrix4, f: { t: V3; n: V3; r: V3 }, p: V3) => out.set(-f.r[0], f.n[0], f.t[0], p[0], -f.r[1], f.n[1], f.t[1], p[1], -f.r[2], f.n[2], f.t[2], p[2], 0, 0, 0, 1);

/** A house under every roof, down to the ground. */
function houses(g: Strip, nodes: readonly Node[], seed: number) {
  const walls = ["#c98f5a", "#b9705a", "#7f9aa8", "#d3b88a", "#8fa08a", "#a8808f", "#c2a070"], top = (q: Node) => q.paint === "roof" || q.paint === "arrows" || q.paint === "land";
  for (let i = 0, run = seed; i < nodes.length; i++) {
    if (!top(nodes[i]!)) continue;
    let j = i;
    while (j + 1 < nodes.length && top(nodes[j + 1]!)) j++;
    const part = nodes.slice(i, j + 1), c = rgb(walls[run++ % walls.length]!), down = Math.min(...part.map((q) => hillHeight(q.p[0], q.p[2]))) - 6;
    i = j;
    if (part.length < 2) continue;
    const wall = (a: V3, b: V3, n: V3, s0: number, s1: number) => {
      // Seen from outside: a is on the left, b on the right.
      const k = g.vert([a[0], down, a[2]], n, shade(c, 0.6), DECK, [s0, down, 1, 6]);
      g.vert([b[0], down, b[2]], n, shade(c, 0.6), DECK, [s1, down, 1, 6]);
      g.vert(b, n, c, DECK, [s1, b[1], 1, 6]);
      g.vert(a, n, c, DECK, [s0, a[1], 1, 6]);
      g.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const edge = (q: Node, side: number) => add(add(q.p, q.r, side * (q.w - 0.1)), q.n, -0.2);
    for (let k = 0; k < part.length - 1; k++) {
      const a = part[k]!, b = part[k + 1]!;
      wall(edge(a, 1), edge(b, 1), a.r, a.s, b.s);
      wall(edge(b, -1), edge(a, -1), mul(a.r, -1), b.s, a.s);
    }
    const a = part[0]!, b = part[part.length - 1]!;
    wall(edge(a, -1), edge(a, 1), mul(a.t, -1), 0, a.w * 2);
    wall(edge(b, 1), edge(b, -1), b.t, 0, b.w * 2);
  }
}

/** Everything that never moves: roads, towers, balloons. */
export function buildRoads(layout: Layout, mats: { track: MeshStandardMaterial; plain: MeshStandardMaterial; tint: MeshStandardMaterial }, light: keyof typeof LOOKS, low: boolean): Group {
  const look = LOOKS[light], group = new Group();
  layout.ribbons.forEach((r, k) => {
    const g = new Strip();
    ribbon(g, r.nodes, look, { solid: r.solid, night: light === "night" });
    if (!r.move && r.nodes.some((q) => q.paint === "roof")) houses(g, r.nodes, k * 2);
    const m = new Mesh(g.build(), mats.track);
    // The view moves sliding platforms.
    m.userData.ribbon = k;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  });

  // What holds it up: steel towers outside the city, balloons above it.
  const all = layout.ribbons.flatMap((r) => (r.solid ? [] : r.nodes.filter((_, i) => i % 3 === 0)));
  const towers: [number, number, number, number][] = [], balloons: { top: V3; foot: V3; size: number; c: number }[] = [];
  const rng = new Rng(7);
  let n = 0;
  for (const r of layout.ribbons) {
    if (r.solid || r.move || r.nodes.some((q) => q.paint === "roof" || q.paint === "mat")) continue;
    let since = 60;
    r.nodes.forEach((q, i) => {
      since += i ? q.s - r.nodes[i - 1]!.s : 0;
      if (since < (low ? 130 : 84) || q.n[1] < 0.84 || i < 3 || i > r.nodes.length - 4) return;
      const [x, y, z] = q.p, ground = hillHeight(x, z), city = Math.abs(x) < 216 && Math.abs(z) < 216;
      const clear = all.every((o) => o.p[1] > y - 3 || Math.hypot(o.p[0] - x, o.p[2] - z) > o.w + 7);
      since = 0;
      if (!city && clear && x < 205) return void towers.push([x, z, ground, y - 2.2]);
      for (const side of [1, -1]) {
        const foot = add(q.p, q.r, side * (q.w + 0.1)), top = add(add(q.p, q.r, side * (q.w + 7 + rng.range(0, 4))), [0, 1, 0], rng.range(20, 30));
        if (all.every((o) => Math.hypot(o.p[0] - top[0], o.p[1] - top[1], o.p[2] - top[2]) > o.w + 9)) balloons.push({ top, foot, size: rng.range(0.85, 1.25), c: n++ });
      }
    });
  }
  // Free balloons, near and far, so the air has depth.
  for (let i = 0; i < (low ? 14 : 34); i++) {
    const a = rng.range(0, 6.28), d = rng.range(200, 900), c = rng.pick(all).p;
    const top: V3 = [c[0] * 0.4 + Math.cos(a) * d, c[1] + rng.range(-60, 90), c[2] * 0.4 + Math.sin(a) * d];
    if (all.every((o) => Math.hypot(o.p[0] - top[0], o.p[1] - top[1], o.p[2] - top[2]) > o.w + 26)) balloons.push({ top, foot: top, size: rng.range(1.3, 2.6), c: n++ });
  }

  const SEG = 16;
  const tower = new Geo(), steel = rgb(look.girder), gold = rgb("#d9a52a");
  tower.s = S.paint;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    tower.beam([a * 2.6, 0, b * 2.6], [a * 2.6, SEG, b * 2.6], 0.5, steel);
    const [c, d] = [-b, a];
    tower.beam([a * 2.6, 0, b * 2.6], [c * 2.6, SEG / 2, d * 2.6], 0.22, gold);
    tower.beam([c * 2.6, SEG / 2, d * 2.6], [a * 2.6, SEG, b * 2.6], 0.22, gold);
    tower.beam([a * 2.6, SEG, b * 2.6], [c * 2.6, SEG, d * 2.6], 0.3, steel);
  }
  const pieces: [number, number, number, number][] = [];
  for (const [x, z, lo, hi] of towers) for (let y = hi - SEG; y > lo - SEG; y -= SEG) pieces.push([x, y, z, hi]);
  const t = new InstancedMesh(tower.build(), mats.plain, Math.max(1, pieces.length));
  t.count = pieces.length;
  pieces.forEach(([x, y, z], i) => t.setMatrixAt(i, M.makeTranslation(x, y, z)));
  t.castShadow = true;
  t.frustumCulled = false;

  const ball = new Geo(), grey: RGB = [0.8, 0.8, 0.8], cream = rgb("#fff1cf"), seg = low ? 12 : 20;
  ball.s = S.cloth;
  ball.lathe(0, 0, 0, [[0.7, 0], [1.4, 1.1], [2.7, 3], [3.7, 5.2], [4, 7.2], [3.6, 9.2], [2.4, 10.8], [1.1, 11.5], [0.001, 11.7]], seg, (_, k) => (k % 4 < 2 ? grey : cream));
  ball.as(S.wood, () => ball.box(0, -3.1, 0, 1.5, 1.1, 1.5, rgb("#8a5a35"), { ao: 0.7 }));
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) ball.beam([a * 0.7, -2, b * 0.7], [a * 0.5, 0.1, b * 0.5], 0.06, rgb("#6b5a45"));
  ball.as(glow(light === "night" || light === "dusk" ? 0.3 : 0.08), () => ball.ball(0, 0.3, 0, 0.5, 0.35, 0.5, rgb("#ffb04a"), 8));
  const b = new InstancedMesh(ball.build(), mats.tint, Math.max(1, balloons.length));
  b.count = balloons.length;
  const rope = new Geo();
  rope.box(0, 0, 0, 0.09, 1, 0.09, rgb("#4a3a30"));
  const held = balloons.filter((q) => q.top !== q.foot);
  const ropes = new InstancedMesh(rope.build(), mats.plain, Math.max(1, held.length));
  ropes.count = held.length;
  balloons.forEach((q, i) => {
    b.setMatrixAt(i, M.compose(P3.set(...q.top), Q.setFromAxisAngle(K.set(0, 1, 0), i * 1.7), K.setScalar(q.size)));
    b.setColorAt(i, tone.set(look.balloon[q.c % look.balloon.length]!));
  });
  held.forEach((q, i) => {
    const d = add(add(q.top, [0, -3, 0]), q.foot, -1), l = Math.hypot(...d), n = unit(d), side = unit(cross(n, [0, 0, 1]));
    basis(M, { n, t: cross(side, n), r: mul(side, -1) }, q.foot);
    ropes.setMatrixAt(i, M.scale(K.set(1, l, 1)));
  });
  for (const m of [b, ropes]) m.frustumCulled = false;
  group.add(t, b, ropes);
  return group;
}
