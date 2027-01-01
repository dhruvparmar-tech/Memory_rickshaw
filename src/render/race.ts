/** What you see in a race: the rivals, the barriers, turbo strips, the start line and the gates between the worlds. */
import { AdditiveBlending, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, type Object3D } from "three";
import { FLYOVER } from "../sim/plan";
import type { MemoryWorld } from "../sim/rides";
import { RIVALS, type Race, type Track } from "../sim/race";
import { SEA_LEVEL, seaWave } from "../sim/sea";
import type { World } from "../sim/world";
import { Geo, glow, rgb, S, type P3 } from "./geo";
import { worldAt, type Smoke } from "./movers";
import { RickshawModel } from "./rickshaw-model";
import { surface, U, WORLD } from "./surfaces";

/** The light of every gate, in the colour of the world behind it. */
const GATE: Record<MemoryWorld, string> = { 1: "#ffa53a", 2: "#3fe0e8", 3: "#ffd21f", 4: "#ff7a5a", 5: "#ff3f94", 6: "#bfe0ff", 7: "#c04dff", 8: "#6fe04a", 9: "#fff4d8", 10: "#7f9bff" };
type Pose = { x: number; y: number; z: number; h: number };

export class RaceView {
  readonly group = new Group();
  private models: { model: RickshawModel; was: Pose; lean: number }[] = [];
  private set = new Group();
  private strips: { mesh: Mesh; x: number; z: number; y: number }[] = [];
  private gates: Group[] = [];
  private readonly bright;

  constructor(private readonly world: World, private readonly smoke: Smoke, private readonly art: ConstructorParameters<typeof RickshawModel>[0], private readonly low: boolean) {
    this.bright = surface({ low, keep: true });
    this.group.visible = false;
    this.group.add(this.set);
  }

  open(race: Race) {
    // The rivals are built the first time somebody wants to race.
    if (!this.models.length && !race.online) this.models = RIVALS.map((r) => {
      const model = new RickshawModel(this.art, this.low, { id: "", ...r }, true);
      this.group.add(model.root);
      return { model, was: { x: 0, y: 0, z: 0, h: 0 }, lean: 0 };
    });
    this.clear();
    const t = race.track;
    const g = new Geo();
    this.barriers(g, t);
    this.start(g, t);
    const m = new Mesh(g.build(), this.bright);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    this.set.add(m);

    const s = new Geo();
    s.s = glow(0.22);
    for (let k = 0; k < 4; k++) for (const w of [-1, 1]) {
      const z = -1.7 + k * 0.95, q: [P3, P3, P3, P3] = [[0, 0, z + 0.55], [w * 1.3, 0, z], [w * 1.3, 0, z + 0.42], [0, 0, z + 0.97]];
      const c = rgb(k % 2 ? "#ffd23f" : "#ff7a1c");
      if (w > 0) s.quad(q[0], q[1], q[2], q[3], c);
      else s.quad(q[3], q[2], q[1], q[0], c);
    }
    const shape = s.build();
    for (const q of t.strips) {
      const p = t.beside(q.at, q.side), mesh = new Mesh(shape, this.bright);
      const y = this.floor(p.x, p.z, t);
      mesh.position.set(p.x, y + 0.05, p.z);
      mesh.rotation.y = p.h;
      this.strips.push({ mesh, x: p.x, z: p.z, y });
      this.set.add(mesh);
    }
    t.gates.forEach((q) => {
      const p = t.at(q.at), gate = this.gate(GATE[q.world]);
      gate.position.set(p.x, this.floor(p.x, p.z, t), p.z);
      gate.rotation.y = p.h;
      gate.visible = false;
      this.gates.push(gate);
      this.set.add(gate);
    });
    this.group.visible = true;
    this.save(race);
  }
  close() {
    this.group.visible = false;
    this.clear();
  }
  private clear() {
    this.set.traverse((o: Object3D) => o instanceof Mesh && o.geometry.dispose());
    this.set.clear();
    this.strips = [];
    this.gates = [];
  }

  /** Remember where everybody was, so they move smoothly on every screen. */
  save(race: Race) {
    if (!race.online) this.models.forEach(({ was }, i) => {
      const c = race.racers[i]!.car;
      was.x = c.x;
      was.y = c.y;
      was.z = c.z;
      was.h = c.heading;
    });
  }

  update(dt: number, k: number, race: Race, night: number, eye: { x: number; z: number }) {
    const t = U.uTime.value;
    // Online the others are drawn by friends.ts.
    if (race.online) for (const m of this.models) m.model.root.visible = false;
    else this.models.forEach((m, i) => {
      const c = race.racers[i]!.car, w = m.was, root = m.model.root;
      const jump = Math.hypot(c.x - w.x, c.z - w.z) > 6;
      const f = jump ? 1 : k, turn = Math.atan2(Math.sin(c.heading - w.h), Math.cos(c.heading - w.h));
      root.position.set(w.x + (c.x - w.x) * f, w.y + (c.y - w.y) * f, w.z + (c.z - w.z) * f);
      root.visible = Math.hypot(root.position.x - eye.x, root.position.z - eye.z) < (this.low ? 120 : 220);
      if (!root.visible) return;
      m.lean += (Math.max(-0.35, Math.min(0.35, (-c.yaw * c.forward) / 70)) - m.lean) * Math.min(1, dt * 7);
      root.rotation.set(c.grounded ? 0 : -c.vy * 0.02, w.h + turn * f, 0, "YXZ");
      m.model.body.rotation.z = m.lean * 0.8;
      m.model.body.position.y = c.floating ? Math.sin(t * 1.7 + i) * 0.05 : Math.sin(t * 40 + i * 2) * 0.004;
      m.model.update(dt, { forward: c.forward, steer: c.steer, braking: c.forward < 2 || race.clock < 0, lean: m.lean, night, honk: false });
      if (c.boost > 0 && Math.random() < dt * 40) this.smoke.emit(root.position.x - Math.sin(c.heading) * 1.4, c.y + 0.35, root.position.z - Math.cos(c.heading) * 1.4, { vy: 0.5, size: 0.4, life: 0.35, grow: 0.6, color: "#ff9a3c", alpha: 0.8, glow: 2.4 });
      else if (Math.abs(c.slide) > 3 && c.grounded && !c.floating && Math.random() < dt * 25) this.smoke.emit(root.position.x, c.y + 0.12, root.position.z, { vy: 0.5, size: 0.42, life: 0.9, grow: 2.4, color: "#e9e4de", alpha: 0.28 });
    });
    for (const s of this.strips) {
      const sea = worldAt(s.x, s.z) === WORLD.ocean;
      s.mesh.position.y = sea ? Math.max(s.y, SEA_LEVEL + seaWave(s.x, s.z, t)) + 0.09 : s.y + 0.05;
    }
    this.gates.forEach((g, i) => {
      g.visible = i >= race.gate && i <= race.gate + 1;
    });
  }

  private floor(x: number, z: number, t: Track) {
    return this.world.groundHeight(x, z, t.high && Math.abs(z - FLYOVER.z) < 2 ? 9 : 0.5);
  }

  /** Tyres and striped boards. At a bend, glowing arrows show the way. */
  private barriers(g: Geo, t: Track) {
    const red = rgb("#d8232f"), white = rgb("#fff6e2"), tyre = rgb("#25222b"), gold = rgb("#ffd23f");
    for (const b of t.barriers) {
      const half = (b.along === "x" ? b.x1 - b.x0 : b.z1 - b.z0) / 2;
      // Turn the board so that its face looks at the race.
      let near = t.spots[0]!, d = 1e9;
      for (const s of t.spots) {
        const q = Math.hypot(s.x - b.x, s.z - b.z);
        if (q < d) [near, d] = [s, q];
      }
      const face = b.along === "x" ? (near.z > b.z ? 0 : Math.PI) : near.x > b.x ? Math.PI / 2 : -Math.PI / 2;
      // Which way does the road go on? Look at it from the board: its own right hand is +x.
      const bend = t.spots.find((s) => s.bend && Math.hypot(s.x - b.x, s.z - b.z) < 26);
      const after = bend ? t.at((t.spots.indexOf(bend) + 9) * 2).h : 0;
      const way = bend ? Math.sin(after) * Math.cos(face) - Math.cos(after) * Math.sin(face) : 0;
      g.in(b.x, 0, b.z, face, () => {
        g.s = S.rubber;
        const n = Math.max(3, Math.round((half * 2) / 0.72));
        for (let i = 0; i < n; i++) for (let y = 0; y < 2; y++) g.lathe(-half + ((i + 0.5) / n) * half * 2, y * 0.27, 0, [[0.2, 0], [0.35, 0.05], [0.36, 0.2], [0.2, 0.26]], 9, i % 2 ? white : tyre);
        g.s = S.plastic;
        const k = Math.max(4, Math.round(half));
        for (let i = 0; i < k; i++) g.box(-half + ((i + 0.5) / k) * half * 2, 0.62, 0, (half * 2) / k, 0.62, 0.14, i % 2 ? white : red);
        if (Math.abs(way) < 0.5) return;
        const s = Math.sign(way);
        g.as(glow(0.2), () => {
          for (let i = -1; i <= 1; i++) for (const v of [-1, 1]) {
            const x = i * 2.1, p: [P3, P3, P3, P3] = [[x + s * 0.7, 1.95, 0.02], [x - s * 0.35, 1.95 + v * 0.75, 0.02], [x - s * 0.9, 1.95 + v * 0.75, 0.02], [x + s * 0.15, 1.95, 0.02]];
            g.sheet(p[0], p[1], p[2], p[3], gold);
          }
        });
        g.as(S.paint, () => {
          g.box(0, 1.08, -0.08, 6.8, 1.75, 0.08, rgb("#5a0f16"));
          for (const x of [-3, 3]) g.box(x, 0, -0.14, 0.14, 1.2, 0.1, tyre);
        });
      });
    }
  }

  /** Chequered line and a painted arch. */
  private start(g: Geo, t: Track) {
    const p = t.at(0), white = rgb("#fff6e2"), black = rgb("#1f1c24"), red = rgb("#a3222c"), gold = rgb("#ffd23f");
    g.in(p.x, 0, p.z, p.h, () => {
      g.s = S.matte;
      for (let i = -9; i < 9; i++) for (let k = 0; k < 3; k++) g.floor(i * 0.75, i * 0.75 + 0.75, k * 0.75, k * 0.75 + 0.75, 0.035, (i + k) % 2 ? white : black);
      g.s = S.paint;
      for (const s of [-1, 1]) {
        g.tube([[s * 7.6, 0, 1], [s * 7.6, 6, 1]], 0.2, 10, (k) => (k ? gold : red));
        g.ball(s * 7.6, 6.2, 1, 0.34, 0.34, 0.34, gold, 12);
      }
      g.box(0, 5.0, 1, 15.2, 1.25, 0.16, red);
      for (const z of [0.9, 1.1]) for (let i = -10; i < 10; i++) for (let k = 0; k < 2; k++) g.box(i * 0.75 + 0.375, 5.25 + k * 0.38, z, 0.74, 0.37, 0.03, (i + k) % 2 ? white : black);
      g.as(glow(0.25), () => {
        for (let i = -9; i <= 9; i++) for (const z of [0.86, 1.14]) g.ball(i * 0.8, 5.02, z, 0.09, 0.09, 0.05, i % 2 ? gold : white, 7);
      });
    });
  }

  /** A ring of light with a thin curtain: behind it lies another world. */
  private gate(color: string): Group {
    const g = new Geo(), c = rgb(color), w = 5.3, high = 5.4;
    g.s = glow(0.24);
    const path: P3[] = [[-w, 0, 0], [-w, 2.6, 0], ...Array.from({ length: 15 }, (_, i): P3 => [-Math.cos((i / 14) * Math.PI) * w, 2.6 + Math.sin((i / 14) * Math.PI) * (high - 2.6), 0]), [w, 2.6, 0], [w, 0, 0]];
    g.tube(path, 0.17, 9, (k) => (k % 2 ? rgb("#fffaf0") : c));
    for (const s of [-1, 1]) g.as(S.paint, () => g.rbox(s * w, 0.3, 0, 0.9, 0.7, 0.9, 0.12, rgb("#2b2430")));
    const out = new Group();
    const arch = new Mesh(g.build(), this.bright);
    const veil = new Mesh(new PlaneGeometry(w * 2, high).translate(0, high / 2, 0), new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { c: { value: new Color(color) }, uTime: U.uTime },
      vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 u; uniform vec3 c; uniform float uTime;
        void main(){ vec2 p = vec2((u.x - 0.5) * 2.0, u.y * 1.02); float top = p.y < 0.48 ? abs(p.x) : length(vec2(p.x, (p.y - 0.48) / 0.52)); if (top > 0.98) discard;
          float a = 0.5 + 0.5 * sin(p.x * 7.0 + sin(p.y * 6.0 + uTime * 2.2) * 1.6 + uTime * 1.3), b = 0.5 + 0.5 * sin(p.y * 11.0 - uTime * 3.1 + sin(p.x * 5.0) * 2.0);
          gl_FragColor = vec4(c * (0.1 + 0.3 * pow(a * b, 1.6) + 0.55 * pow(top, 9.0)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    veil.renderOrder = 8;
    out.add(arch, veil);
    return out;
  }
}
