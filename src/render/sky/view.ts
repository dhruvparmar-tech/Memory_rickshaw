/** What you see in the sky besides the roads: gates, turbo arrows, coins, marigolds and things that swing across. */
import { AdditiveBlending, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, type Material, type Object3D, type Texture } from "three";
import { movingAt, type SkyRun } from "../../sim/sky/run";
import type { Gate, Moving } from "../../sim/sky/track";
import { PARK_TASKS, type ParkTaskId } from "../../sim/sky/park";
import { add, mul } from "../../sim/sky/vec";
import { Geo, glow, rgb, S, type P3 } from "../geo";
import type { Smoke } from "../movers";
import { surface, U } from "../surfaces";
import { basis, buildRoads, LOOKS } from "./road";
import { buildScape } from "./scape";

export type SkyLook = keyof typeof LOOKS;
const NEON: Record<SkyLook, [string, number, string]> = { day: ["#ffd23f", 0.12, "#ff7a1c"], gold: ["#ffb52e", 0.25, "#ff6a1c"], dusk: ["#ff4fa0", 1.3, "#ffb52e"], night: ["#1fd0ff", 2.6, "#ff3fb0"] };
const M = new Matrix4(), T = new Matrix4();

export class SkyView {
  readonly group = new Group();
  private scape: Group | null = null;
  private set = new Group();
  private gates: { group: Group; veil: ShaderMaterial; gate: Gate }[] = [];
  private coins: InstancedMesh | null = null;
  private flowers: InstancedMesh | null = null;
  private moving: { m: Moving; body: Object3D }[] = [];
  private tasks: { id: ParkTaskId; veil: ShaderMaterial; group: Group }[] = [];
  private readonly mats;
  private readonly bright;
  /** Coins that were just taken shrink away. */
  private taken = new Map<number, number>();

  constructor(private readonly smoke: Smoke, private readonly dot: Texture, private readonly low: boolean) {
    this.mats = { track: surface({ track: true, low, keep: true }), plain: surface({ low }), tint: surface({ low, tint: true }) };
    this.bright = surface({ low, keep: true });
    this.group.visible = false;
    this.group.add(this.set);
  }

  open(run: SkyRun, light: SkyLook, kept: readonly string[], prefix: string) {
    this.clear();
    if (!this.scape) this.group.add((this.scape = buildScape(this.mats, this.dot, this.low).group));
    const [edge, k, arrow] = NEON[light];
    U.uNeon.value.set(edge).multiplyScalar(k);
    U.uNeon2.value.set(arrow);
    this.set.add(buildRoads(run.layout, this.mats, light, this.low));
    this.pads(run);
    for (const gate of run.free ? [] : run.layout.gates) this.gate(gate, light);
    this.loot(run, kept, prefix);
    for (const m of run.layout.moving) this.obstacle(m, light);
    if (run.free) for (const t of PARK_TASKS) {
      const veil = curtain("#ff5fa0"), g = new Group(), ring = new Geo();
      ring.s = glow(0.3);
      ring.tube(Array.from({ length: 33 }, (_, i): P3 => [Math.cos((i / 32) * 6.283) * 3.4, 0.12, Math.sin((i / 32) * 6.283) * 3.4]), 0.13, 6, rgb("#ff5fa0"));
      const beam = new Mesh(new PlaneGeometry(6.4, 12).translate(0, 6, 0), veil);
      const cross = beam.clone();
      cross.rotation.y = Math.PI / 2;
      for (const b of [beam, cross]) b.renderOrder = 8;
      g.add(new Mesh(ring.build(), this.bright), beam, cross);
      g.position.set(...t.at);
      this.tasks.push({ id: t.id, veil, group: g });
      this.set.add(g);
    }
    this.group.visible = true;
  }
  close() {
    this.group.visible = false;
    this.clear();
  }
  private clear() {
    const shared = new Set<Material>([...Object.values(this.mats), this.bright]);
    this.set.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      if (o instanceof InstancedMesh) o.dispose();
      for (const m of [o.material].flat() as Material[]) if (!shared.has(m)) m.dispose();
    });
    this.set.clear();
    this.gates = [];
    this.moving = [];
    this.tasks = [];
    this.coins = this.flowers = null;
    this.taken.clear();
  }

  private mesh(g: Geo) {
    const m = new Mesh(g.build(), this.bright);
    m.castShadow = true;
    return m;
  }
  private stand(o: Object3D, f: { p: P3; t: P3; n: P3; r: P3 }, up = 0) {
    o.matrixAutoUpdate = false;
    basis(o.matrix, f, add(f.p, f.n, up));
  }

  private pads(run: SkyRun) {
    if (!run.layout.pads.length) return;
    const g = new Geo();
    for (let k = 0; k < 6; k++) for (const w of [-1, 1]) {
      const z = -3 + k * 1.1, c = rgb(k % 2 ? "#ffd23f" : "#ff6a1c"), q: [P3, P3, P3, P3] = [[0, 0, z + 1.1], [w * 4.6, 0, z], [w * 4.6, 0, z + 0.55], [0, 0, z + 1.65]];
      g.s = glow(0.3);
      if (w > 0) g.quad(q[0], q[1], q[2], q[3], c);
      else g.quad(q[3], q[2], q[1], q[0], c);
    }
    const m = new InstancedMesh(g.build(), this.bright, run.layout.pads.length);
    run.layout.pads.forEach((p, i) => m.setMatrixAt(i, basis(M, p, add(p.p, p.n, 0.05))));
    m.frustumCulled = false;
    this.set.add(m);
  }

  private gate(gate: Gate, light: SkyLook) {
    const end = gate.kind !== "check", w = gate.w + 0.9, high = end ? 9 : 7, g = new Geo();
    const red = rgb("#a3222c"), gold = rgb("#ffd23f"), white = rgb("#fff6e2"), black = rgb("#1f1c24"), c = rgb(end ? "#ffd23f" : light === "night" ? "#22e0ff" : "#2fe0c4");
    g.s = S.paint;
    for (const s of [-1, 1]) {
      g.tube([[s * w, -1.2, 0], [s * w, high, 0]], 0.28, 10, (k) => (k ? gold : red));
      g.ball(s * w, high + 0.3, 0, 0.46, 0.46, 0.46, gold, 12);
      for (let k = 0; k < 7; k++) g.ball(s * w, 1 + k * 0.9, 0, 0.36, 0.36, 0.36, rgb(k % 2 ? "#ff8a1c" : "#ffc53a"), 8);
    }
    g.box(0, high - 1.7, 0, w * 2, 1.5, 0.24, red);
    const n = Math.round(w * 2 / 0.75);
    if (end) for (const z of [-0.14, 0.14]) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) g.box(-w + (i + 0.5) * ((w * 2) / n), high - 1.45 + k * 0.5, z, (w * 2) / n, 0.5, 0.05, (i + k) % 2 ? white : black);
    else g.as(glow(0.25), () => {
      for (const z of [-0.14, 0.14]) for (let i = -3; i <= 3; i++) g.ball(i * (w / 4), high - 0.95, z, 0.34, 0.34, 0.08, i % 2 ? gold : c, 10);
    });
    g.as(glow(0.35), () => g.tube([[-w + 0.3, 0.1, 0], [-w + 0.3, high - 1.8, 0], [w - 0.3, high - 1.8, 0], [w - 0.3, 0.1, 0]], 0.1, 6, c));
    const group = new Group(), veil = curtain(end ? "#ffd23f" : "#2fe0c4");
    const sheet = new Mesh(new PlaneGeometry(w * 2 - 0.6, high - 1.8).translate(0, (high - 1.8) / 2, 0), veil);
    sheet.renderOrder = 8;
    sheet.visible = gate.kind !== "start";
    group.add(this.mesh(g), sheet);
    this.stand(group, gate);
    this.gates.push({ group, veil, gate });
    this.set.add(group);
  }

  private loot(run: SkyRun, kept: readonly string[], prefix: string) {
    const flower = new Geo();
    flower.s = glow(0.16);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 12 - k * 3; i++) {
      const a = (i / (12 - k * 3)) * 6.283 + k, r = 0.72 - k * 0.24;
      flower.blob(Math.cos(a) * r, Math.sin(a) * r, k * 0.14, 0.27, 0.27, 0.16, rgb(k % 2 ? "#ffd23f" : "#ff8a1c"), { dark: 0.8, fine: true });
    }
    flower.ball(0, 0, 0.3, 0.3, 0.3, 0.2, rgb("#ffe98a"), 10);
    const all = run.layout.coins, coins = all.filter((c) => c.kind === "coin").length;
    this.coins = new InstancedMesh(coinShape().build(), this.bright, Math.max(1, coins));
    this.flowers = new InstancedMesh(flower.build(), this.bright, Math.max(1, all.length - coins));
    this.coins.count = coins;
    this.flowers.count = all.length - coins;
    for (const m of [this.coins, this.flowers]) {
      m.frustumCulled = false;
      m.castShadow = true;
      this.set.add(m);
    }
    // Marigolds you already have do not come back.
    all.forEach((c, i) => {
      if (c.kind === "marigold" && kept.includes(prefix + i)) run.got[i] = true;
    });
  }

  private obstacle(m: Moving, light: SkyLook) {
    const red = rgb("#d8232f"), white = rgb("#fff6e2"), gold = rgb("#ffd23f"), steel = rgb("#3a3440"), neon = light === "night";
    const body = new Group(), g = new Geo();
    if (m.kind === "hammer") {
      const frame = new Geo(), w = m.at.w + 3.4;
      frame.s = S.paint;
      for (const s of [-1, 1]) for (const z of [-1.4, 1.4]) frame.beam([s * (w + 0.6), -1.5, z], [s * w, 10, 0], 0.3, rgb("#22707a"));
      for (const s of [-1, 1]) frame.beam([s * (w + 0.6), -1.5, -1.4], [s * (w + 0.6), -1.5, 1.4], 0.4, rgb("#22707a"));
      for (const s of [-1, 1]) frame.beam([s * (w + 0.6), -1.5, 0], [s * (m.at.w - 0.4), -0.9, 0], 0.5, rgb("#22707a"));
      frame.beam([-w, 10, 0], [w, 10, 0], 0.45, gold);
      const f = this.mesh(frame);
      this.stand(f, m.at);
      this.set.add(f);
      // A dhol: the big wedding drum, on two ropes.
      g.s = S.wood;
      g.hull([{ z: -1.25, w: 0.8, lo: -0.8, hi: 0.8, sq: 2 }, { z: -0.6, w: 1.2, lo: -1.2, hi: 1.2, sq: 2 }, { z: 0, w: 1.32, lo: -1.32, hi: 1.32, sq: 2 }, { z: 0.6, w: 1.2, lo: -1.2, hi: 1.2, sq: 2 }, { z: 1.25, w: 0.8, lo: -0.8, hi: 0.8, sq: 2 }], 20, (_, r) => (r % 2 ? red : gold));
      for (const z of [-0.7, 0.7]) g.as(neon ? glow(0.4) : S.paint, () => g.tube(Array.from({ length: 25 }, (_, i): P3 => [Math.cos((i / 24) * 6.283) * 1.2, Math.sin((i / 24) * 6.283) * 1.2, z]), 0.09, 6, neon ? rgb("#ff3fb0") : white));
      for (const z of [-0.5, 0.5]) g.beam([0, 1.1, z], [0, 7.9, 0], 0.1, rgb("#c9b28a"));
    } else if (m.kind === "slider") {
      const r = m.r;
      g.s = S.wood;
      g.rbox(0, 0, 0, r * 2, r * 2, r * 2, 0.12, rgb("#c9702a"));
      for (const z of [-1, 1]) for (let i = 0; i < 4; i++) g.as(neon ? glow(0.35) : S.paint, () => g.box(-r + (i + 0.5) * (r / 2), -r * 0.35, z * (r + 0.01), r / 2, r * 0.7, 0.05, i % 2 ? (neon ? rgb("#22e0ff") : white) : red));
      for (const x of [-1, 1]) for (const y of [-1, 1]) g.as(S.brass, () => g.rbox(x * r * 0.86, y * r * 0.86, 0, 0.2, 0.2, r * 2.06, 0.05, gold));
      const rail = new Geo();
      rail.s = S.rubber;
      rail.box(0, 0.01, 0, m.reach * 2 + r * 2, 0.05, 0.5, steel);
      const f = this.mesh(rail);
      this.stand(f, m.at);
      this.set.add(f);
    } else {
      g.s = S.paint;
      const n = 9;
      for (let i = 0; i < n; i++) {
        const z0 = -m.reach + (i / n) * m.reach * 2, z1 = z0 + (m.reach * 2) / n;
        g.as(neon ? glow(i % 2 ? 0.3 : 0.5) : S.paint, () => g.tube([[0, 0, z0], [0, 0, z1]], m.r, 12, i % 2 ? white : neon ? rgb("#ff3fb0") : red));
      }
      for (const s of [-1, 1]) g.ball(0, 0, s * m.reach, m.r * 1.3, m.r * 1.3, m.r * 1.3, gold, 12);
      const post = new Geo();
      post.s = S.paint;
      post.lathe(0, 0, 0, [[1.1, 0], [1.0, 0.3], [0.5, 0.4], [0.5, 1.5], [0.75, 1.6], [0.001, 1.95]], 16, (r) => (r < 2 ? steel : gold));
      const f = this.mesh(post);
      this.stand(f, m.at);
      this.set.add(f);
    }
    body.add(this.mesh(g));
    body.matrixAutoUpdate = false;
    this.moving.push({ m, body });
    this.set.add(body);
  }

  /** The same place from the start: every coin is back. */
  fresh() {
    this.taken.clear();
  }

  /** Show which park challenges are still waiting, done, or running. */
  mark(done: readonly string[], now: string | null) {
    for (const t of this.tasks) {
      t.group.visible = t.id !== now;
      (t.veil.uniforms.c!.value as Color).set(done.includes(t.id) ? "#3f9a5f" : "#ff5fa0");
    }
  }

  update(dt: number, run: SkyRun, eye: P3) {
    const t = U.uTime.value;
    for (const { m, body } of this.moving) {
      const q = movingAt(m, run.time), w = run.time * m.rate + m.phase, f = m.at;
      if (m.kind === "slider") basis(body.matrix, f, q.a);
      else if (m.kind === "hammer") {
        const a = Math.sin(w) * 0.85, c = Math.cos(a), s = Math.sin(a), n = add(mul(f.n, c), f.r, -s), r = add(mul(f.r, c), f.n, s);
        basis(body.matrix, { t: f.t, n, r }, q.a);
      } else {
        const d = add(mul(f.t, Math.cos(w)), f.r, Math.sin(w)), r = add(mul(f.r, Math.cos(w)), f.t, -Math.sin(w));
        basis(body.matrix, { t: d, n: f.n, r }, add(f.p, f.n, 0.75));
      }
      body.matrixWorldNeedsUpdate = true;
    }
    this.gates.forEach(({ veil, gate }) => {
      const i = run.gates.indexOf(gate), next = i === run.passed, done = i < run.passed;
      veil.uniforms.power!.value = next ? 1 : done ? 0 : 0.28;
    });
    if (!this.coins || !this.flowers) return;
    let a = 0, b = 0;
    run.layout.coins.forEach((c, i) => {
      const coin = c.kind === "coin", k = coin ? a++ : b++;
      let size = coin ? 1 : 1.1 + Math.sin(t * 2.4 + i) * 0.08;
      if (run.got[i]) {
        const left = (this.taken.get(i) ?? (this.taken.size || run.time > 0.1 ? 0.22 : 0)) - dt;
        this.taken.set(i, left);
        size *= Math.max(0, left / 0.22);
      } else if (!coin && Math.random() < dt * 9 && Math.hypot(c.p[0] - eye[0], c.p[2] - eye[2]) < 160) this.smoke.emit(c.p[0] + (Math.random() - 0.5) * 2, c.p[1] + (Math.random() - 0.5) * 2, c.p[2] + (Math.random() - 0.5) * 2, { vy: 0.8, size: 0.24, life: 1, grow: 0, color: "#ffd98a", alpha: 1, glow: 4 });
      if (size <= 0.001) M.makeScale(0, 0, 0);
      else {
        basis(M, c, c.p);
        M.multiply(T.makeRotationY(t * (coin ? 2.6 : 1.2) + i * 0.4));
        M.multiply(T.makeScale(size, size, size));
      }
      (coin ? this.coins! : this.flowers!).setMatrixAt(k, M);
    });
    this.coins.instanceMatrix.needsUpdate = this.flowers.instanceMatrix.needsUpdate = true;
  }
}

/** A thin sheet of moving light. */
function curtain(color: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { c: { value: new Color(color) }, power: { value: 1 }, uTime: U.uTime },
    vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 u; uniform vec3 c; uniform float uTime, power;
      void main(){ float e = pow(abs(u.x - 0.5) * 2.0, 6.0) + pow(u.y, 8.0) * 0.5; float a = 0.5 + 0.5 * sin(u.x * 15.0 + sin(u.y * 6.0 + uTime * 2.0) * 1.5), b = 0.5 + 0.5 * sin(u.y * 12.0 - uTime * 3.4);
        gl_FragColor = vec4(c * power * (0.07 + 0.3 * pow(a * b, 1.7) + 0.5 * e) * smoothstep(1.0, 0.85, u.y + 0.1), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** A thick gold coin with the sign of the rupee. */
export function coinShape(): Geo {
  const coin = new Geo(), gold = rgb("#ffc93a"), pale = rgb("#fff0a8");
  coin.s = S.brass;
  coin.in(0, 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      const ring = (r: number, z: number): P3[] => Array.from({ length: 21 }, (_, i) => [Math.cos((i / 20) * 6.283) * r, Math.sin((i / 20) * 6.283) * r, s * z]);
      const rows = [ring(0.001, 0.08), ring(0.5, 0.08), ring(0.56, 0.13), ring(0.68, 0.13), ring(0.74, 0)];
      coin.skin(s > 0 ? rows.map((q) => q.reverse()) : rows, (k) => (k < 2 ? pale : gold));
    }
    coin.as(glow(0.12), () => {
      for (const s of [-1, 1]) {
        for (const y of [0.25, 0.1]) coin.box(0, y - 0.035, s * 0.1, 0.5, 0.07, 0.03, rgb("#c8202f"));
        for (const [a, b] of [[[-0.12, 0.28], [0.06, 0.25]], [[0.06, 0.25], [0.12, 0.12]], [[0.12, 0.12], [0.04, -0.03]], [[0.04, -0.03], [-0.2, -0.05]], [[-0.2, -0.05], [0.14, -0.36]]] as const) coin.beam([a[0] * s, a[1], s * 0.115], [b[0] * s, b[1], s * 0.115], 0.07, rgb("#c8202f"));
      }
    });
  });
  return coin;
}
