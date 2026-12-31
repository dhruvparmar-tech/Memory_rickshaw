/** Everything that only exists inside a memory: lamps and fireworks, whales and coral, giant toys. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, Object3D, Points, ShaderMaterial, SRGBColorSpace, Vector3, type Texture,
} from "three";
import { CHOWK, FLYOVER, LAKE_X, WATER_LEVEL, type CityPlan } from "../sim/plan";
import { PADS } from "../sim/rides";
import { Rng } from "../sim/rng";
import { SEA_LEVEL, seaWave } from "../sim/sea";
import { Geo, glow, rgb, S, scaleTo, shade, type P3, type RGB } from "./geo";
import { inMemory, view, type Smoke } from "./movers";
import { shadowOf, surface, U, WORLD, type SurfaceOptions, type WorldId } from "./surfaces";
import { lampMap, type Lamp } from "./textures";
import { toyTrain } from "./vehicles";
import { addWorlds } from "./worlds";

const OBJ = new Object3D();
const COL = new Color();
const RED = rgb("#e8323c"), CREAM = rgb("#fff6e2"), GOLD = rgb("#ffc93a"), BLACK = rgb("#26222b");

export class Memories {
  readonly group = new Group();
  private readonly parts: Part[] = [];
  private readonly movers: { part: Part; move: Move }[] = [];
  /** Things that move belong to the part that was started last. */
  readonly moving: { push(move: Move): void } = { push: (move) => void this.movers.push({ part: this.parts[this.parts.length - 1]!, move }) };
  private spark = 0;
  readonly rng = new Rng(99);
  /** Sends the rocket up (the moon only). */
  launch: () => void = () => undefined;

  constructor(readonly plan: CityPlan, readonly smoke: Smoke, dot: Texture, readonly low: boolean) {
    this.lamps(dot);
    this.lanterns();
    this.whale();
    this.seaLife();
    this.toys();
    this.train();
    addWorlds(this, dot);
  }

  update(world: WorldId, from: WorldId, depth: number, dt: number, p: Look) {
    for (const g of this.parts) {
      const now = world !== WORLD.today && g.worlds.includes(world), before = from !== WORLD.today && g.worlds.includes(from);
      g.group.visible = now || before;
      g.leaving.value = now ? (before ? 2 : 0) : 1;
    }
    if (world === WORLD.today) return;
    for (const { part, move } of this.movers) {
      view.side = part.leaving.value;
      move(U.uTime.value, dt, p);
    }
    view.side = 0;
    if ((world === WORLD.diwali || world === WORLD.home) && depth > 0.75) {
      this.spark -= dt;
      if (this.spark < 0) {
        this.spark = this.rng.range(0.5, 1.5) * (world === WORLD.home ? 1.6 : 1) * (this.low ? 1.7 : 1);
        const a = p.heading + this.rng.range(-0.9, 0.9), d = this.rng.range(70, 150);
        this.firework(p.x + Math.sin(a) * d, this.rng.range(38, 66), p.z + Math.cos(a) * d);
      }
    }
  }

  /** One big flower of sparks in the sky. */
  firework(x: number, y: number, z: number, size = 1) {
    const colors = this.rng.pick([["#ffd23f", "#ff8a1c"], ["#ff4f8b", "#ffd0e2"], ["#5ad6ff", "#e8fbff"], ["#8dff7a", "#fff6b8"], ["#c77dff", "#ffb3f2"]]);
    const n = (this.low ? 26 : 64) * size;
    const v = this.rng.range(13, 19) * size;
    for (let i = 0; i < n; i++) {
      const q = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - q * q), a = i * 2.39996;
      const k = v * (i % 3 ? 1 : 0.55);
      this.smoke.emit(x, y, z, { vx: Math.cos(a) * r * k, vy: q * k + 2, vz: Math.sin(a) * r * k, life: this.rng.range(1.2, 2), size: this.low ? 3 : 2.1, grow: -0.6, fall: 3.6, drag: 1.25, color: colors[i % 2]!, alpha: 1, glow: 5 });
    }
    this.smoke.emit(x, y, z, { life: 0.5, size: 34, grow: 0.6, color: colors[0]!, alpha: 0.35, glow: 1.2, vy: 0 });
  }

  part(...worlds: WorldId[]): Group {
    const group = new Group();
    group.visible = false;
    this.parts.push({ worlds, group, leaving: { value: 0 } });
    this.group.add(group);
    return group;
  }
  /** For shaders of the part that is being built: see `leaving` in surfaces.ts. */
  get leaving() {
    return this.parts[this.parts.length - 1]!.leaving;
  }
  /** One mesh whose things grow out of the ground as the wave passes. */
  grown(g: Geo, to: Group, o: SurfaceOptions = {}, uv = false) {
    const opt: SurfaceOptions = { role: "memory", pivot: true, low: this.low, leaving: this.leaving, ...o };
    const m = new Mesh(g.build({ pivot: true, uv }), surface(opt));
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = shadowOf(opt);
    m.frustumCulled = false;
    to.add(m);
    return m;
  }
  copies(g: Geo, n: number, to: Group, o: SurfaceOptions = {}, cast = true) {
    const opt: SurfaceOptions = { role: "memory", tint: true, low: this.low, leaving: this.leaving, ...o };
    const m = new InstancedMesh(g.build(), surface(opt), n);
    m.castShadow = cast && !this.low;
    m.receiveShadow = true;
    m.customDepthMaterial = shadowOf(opt);
    m.frustumCulled = false;
    m.setColorAt(0, COL.set("#fff"));
    to.add(m);
    return m;
  }

  /* ------------------------------------------------------- 1: Diwali, 1970 */

  private lamps(dot: Texture) {
    const to = this.part(WORLD.diwali, WORLD.home);
    const r = new Rng(5);
    const pos: number[] = [], tone: number[] = [], look: number[] = [];
    const lamps: Lamp[] = [];
    const point = (x: number, y: number, z: number, c: RGB, size: number, flicker: number) => {
      pos.push(x, y, z);
      tone.push(c[0], c[1], c[2]);
      look.push(size, flicker);
    };
    const flame = (x: number, y: number, z: number, size = 0.62) => point(x, y, z, [3.4, 1.35, 0.3], size, 1);
    const bulbs = ["#ff5a4a", "#ffd23f", "#4adfff", "#7dff6a", "#ff7ae0"].map((c) => rgb(c, 2.4));
    const step = this.low ? 2.4 : 1.25;

    const edge = (x0: number, z0: number, x1: number, z1: number, y: number, gap: number, put: (x: number, y: number, z: number, i: number) => void) => {
      const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(l / gap));
      for (let i = 0; i <= n; i++) put(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, i);
    };
    for (const b of this.plan.buildings) {
      const sides: [number, number, number, number, string][] = [[b.x0, b.z0, b.x1, b.z0, "n"], [b.x0, b.z1, b.x1, b.z1, "s"], [b.x0, b.z0, b.x0, b.z1, "w"], [b.x1, b.z0, b.x1, b.z1, "e"]];
      for (const [x0, z0, x1, z1, s] of sides) {
        const front = s === b.front;
        if (!front && !b.exposed.includes(s as "n")) continue;
        const ox = s === "w" ? -0.16 : s === "e" ? 0.16 : 0, oz = s === "n" ? -0.16 : s === "s" ? 0.16 : 0;
        edge(x0 + ox, z0 + oz, x1 + ox, z1 + oz, b.height + 0.98, step, (x, y, z) => flame(x, y, z, 0.5));
        if (front) {
          const k = r.int(0, 4), mixed = r.chance(0.5);
          edge(x0 + ox * 1.6, z0 + oz * 1.6, x1 + ox * 1.6, z1 + oz * 1.6, b.shop ? 4.35 : 3.28, step * 0.6, (x, y, z, i) => point(x, y - Math.abs(Math.sin(i * 0.52)) * 0.32, z, bulbs[mixed ? i % 5 : k]!, 0.27, 0.35));
          const cx = (x0 + x1) / 2 + ox * 14, cz = (z0 + z1) / 2 + oz * 14;
          lamps.push({ x: cx, z: cz, r: 7.5, color: [1, 0.55, 0.2], power: 0.62 });
        }
      }
    }
    // Little clay lamps along every footpath.
    const bowls: [number, number, number][] = [];
    for (const b of this.plan.blocks) {
      const m = 0.42, y = 0.1, gap = this.low ? 5.2 : 2.6;
      for (const [x0, z0, x1, z1] of [[b.x0 + m, b.z0 + m, b.x1 - m, b.z0 + m], [b.x0 + m, b.z1 - m, b.x1 - m, b.z1 - m], [b.x0 + m, b.z0 + m, b.x0 + m, b.z1 - m], [b.x1 - m, b.z0 + m, b.x1 - m, b.z1 - m]] as const) edge(x0, z0, x1, z1, y, gap, (x, q, z) => {
        flame(x, q + 0.17, z, 0.52);
        bowls.push([x, q, z]);
        lamps.push({ x, z, r: 2.6, color: [1, 0.5, 0.14], power: 0.5 });
      });
    }
    for (let z = -196; z < 198; z += this.low ? 5 : 2.6) for (let k = 0; k < 4; k += 2) {
      flame(LAKE_X + k + 0.5, 0.18 - k * 0.25, z, 0.5);
      if (k === 0) lamps.push({ x: LAKE_X + 1, z, r: 3, color: [1, 0.5, 0.14], power: 0.5 });
    }
    // Lamps floating on the lake.
    for (let i = 0; i < (this.low ? 60 : 190); i++) flame(LAKE_X + 9 + r.next() ** 1.6 * 90, WATER_LEVEL + 0.2, r.range(-170, 170), 0.75);
    // Strings of coloured bulbs across the big roads.
    const string = (x0: number, z0: number, x1: number, z1: number, y: number, k: number) => {
      const n = this.low ? 14 : 30;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        point(x0 + (x1 - x0) * u, y - Math.sin(u * Math.PI) * 1.5, z0 + (z1 - z0) * u, bulbs[(i + k) % 5]!, 0.34, 0.3);
      }
      lamps.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: 9, color: [[1, 0.35, 0.3], [1, 0.75, 0.3], [0.35, 0.7, 1], [0.9, 0.4, 0.85]][k % 4]! as [number, number, number], power: 0.42 });
    };
    let k = 0;
    for (const x of [-45, 45, -130, 110]) for (let z = -176; z < 186; z += 17) if (Math.abs(z - 45) > 16 && Math.abs(z + 45) > 9 && Math.abs(z + 120) > 7 && Math.abs(z - 125) > 7) string(x - 9, z, x + 9, z, 6.6, k++);
    for (const z of [-45, -120, 125]) for (let x = -186; x < 180; x += 17) if ([-130, -45, 45, 110].every((q) => Math.abs(q - x) > 10)) string(x, z - 9, x, z + 9, 6.6, k++);
    // The clock tower and the flyover, drawn in light.
    for (const [w, y] of [[2.85, 5.95], [2.4, 12.85], [2.35, 16.95]] as const) for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) edge(CHOWK.x + ax * w, CHOWK.z + az * w, CHOWK.x + bx * w, CHOWK.z + bz * w, y, 0.55, (x, q, z) => flame(x, q, z, 0.42));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) for (let y = 1; y < 16.5; y += 0.55) point(CHOWK.x + sx * (y < 5.6 ? 2.75 : 2.2), y, CHOWK.z + sz * (y < 5.6 ? 2.75 : 2.2), bulbs[Math.floor(y * 2) % 5]!, 0.3, 0.3);
    lamps.push({ x: CHOWK.x, z: CHOWK.z, r: 20, color: [1, 0.62, 0.28], power: 0.8 });
    for (const s of [-1, 1]) for (let x: number = FLYOVER.x0 + 4; x < FLYOVER.x3 - 4; x += step * 1.3) {
      const h = x < FLYOVER.x1 ? ((x - FLYOVER.x0) / (FLYOVER.x1 - FLYOVER.x0)) * FLYOVER.height : x > FLYOVER.x2 ? ((FLYOVER.x3 - x) / (FLYOVER.x3 - FLYOVER.x2)) * FLYOVER.height : FLYOVER.height;
      flame(x, h + 1.0, FLYOVER.z + s * (FLYOVER.half - 0.15), 0.46);
    }
    for (const d of this.plan.decor) if (d.kind === "lamp") lamps.push({ x: d.x + Math.sin(d.rot) * 0.75, z: d.z + Math.cos(d.rot) * 0.75, r: 9, color: [1, 0.72, 0.38], power: 0.95 });

    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("tone", new BufferAttribute(new Float32Array(tone), 3));
    g.setAttribute("look", new BufferAttribute(new Float32Array(look), 2));
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { dot: { value: dot }, scale: this.pointScale, uWipe: U.uWipe, uTime: U.uTime, uSide: this.leaving },
      vertexShader: `attribute vec3 tone; attribute vec2 look; varying vec3 c; uniform float scale, uTime, uSide; uniform vec4 uWipe;
        void main(){ vec3 p = position; float d = distance(p.xz, uWipe.xy) - uWipe.z; float on = uSide > 1.5 ? 1.0 : smoothstep(0.0, -7.0, uSide > 0.5 ? -d : d);
          float f = 1.0 - look.y * 0.32 * (0.5 + 0.5 * sin(uTime * 11.0 + p.x * 5.0 + sin(uTime * 7.0 + p.z * 4.0) * 2.0));
          vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float s = look.x * 1.5 * on * scale / max(0.1, -v.z);
          float dim = min(1.0, s / 3.0); gl_PointSize = on < 0.01 ? 0.0 : clamp(s, 3.0, 90.0); c = tone * f * dim * dim * exp(v.z * 0.0045) * (0.55 + 0.45 * smoothstep(4.0, 14.0, -v.z)); }`,
      fragmentShader: `varying vec3 c; uniform sampler2D dot; void main(){ float a = texture2D(dot, gl_PointCoord).a; gl_FragColor = vec4(c * a * a * 1.7, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const points = new Points(g, m);
    points.frustumCulled = false;
    points.renderOrder = 11;
    to.add(points);

    const bowl = new Geo();
    bowl.lathe(0, 0, 0, [[0.05, 0], [0.13, 0.05], [0.15, 0.09], [0.12, 0.08], [0.02, 0.04]], 7, rgb("#b5532f"));
    bowl.as(glow(0.5), () => bowl.ball(0, 0.15, 0, 0.026, 0.065, 0.026, rgb("#ffb03a"), 5));
    const bm = this.copies(bowl, bowls.length, to, {}, false);
    bowls.forEach(([x, y, z], i) => {
      OBJ.position.set(x, y, z);
      OBJ.rotation.set(0, 0, 0);
      OBJ.scale.setScalar(1);
      OBJ.updateMatrix();
      bm.setMatrixAt(i, OBJ.matrix);
    });
    U.uLamps.value = lampMap(lamps, this.low ? 512 : 1024);
  }
  readonly pointScale = { value: 600 };

  /** Paper lanterns that rise over the roofs. */
  private lanterns() {
    const to = this.part(WORLD.diwali, WORLD.home);
    const g = new Geo();
    g.s = glow(0.1);
    g.lathe(0, 0, 0, [[0.42, 0], [0.6, 0.35], [0.66, 0.85], [0.55, 1.35], [0.2, 1.55], [0.001, 1.58]], 10, (r) => shade(rgb("#ff9a3c"), 1.9 - r * 0.3));
    g.as(glow(0.7), () => g.ball(0, 0.06, 0, 0.16, 0.12, 0.16, rgb("#ffd27a"), 7));
    const n = this.low ? 26 : 80;
    const m = this.copies(g, n, to, { role: "both", tint: false }, false);
    const r = new Rng(23);
    const at = Array.from({ length: n }, () => ({ x: r.range(-190, 260), z: r.range(-190, 190), s: r.range(0.8, 1.5), p: r.range(0, 90), v: r.range(0.9, 1.7) }));
    this.moving.push((t) => {
      if (!to.visible) return;
      at.forEach((l, i) => {
        const h = (l.p + t * l.v) % 90;
        const x = l.x + Math.sin(t * 0.2 + i) * 4, z = l.z + Math.cos(t * 0.17 + i * 2) * 4;
        OBJ.position.set(x, 9 + h, z);
        OBJ.rotation.set(Math.sin(t + i) * 0.08, i, Math.cos(t * 0.8 + i) * 0.08);
        OBJ.scale.setScalar(inMemory(x, z) ? l.s * Math.min(1, h / 6) * Math.min(1, (90 - h) / 12) : 0.0001);
        OBJ.updateMatrix();
        m.setMatrixAt(i, OBJ.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }

  /* ------------------------------------------------------------ 2: the sea */

  private whale() {
    const to = this.part(WORLD.ocean, WORLD.home);
    const deep = rgb("#1d4f7c"), belly = rgb("#dfeaf0");
    const g = new Geo();
    g.s = S.plastic;
    const sections = [[9.6, 0.5, -0.7, 0.4], [9.0, 1.5, -1.5, 1.1], [7.6, 2.4, -2.3, 1.8], [5, 3.0, -2.8, 2.4], [1.5, 3.1, -2.7, 2.6], [-2, 2.6, -2.1, 2.3], [-5, 1.7, -1.2, 1.7], [-7.6, 0.85, -0.4, 1.15], [-9.4, 0.42, 0.05, 0.75]] as const;
    g.hull(sections.map(([z, w, lo, hi]) => ({ z, w, lo, hi, sq: 2.3 })), 34, (a, row) => (a > 112 && a < 248 && row < 7 ? shade(belly, Math.round(a / 10) % 2 ? 1 : 0.8) : deep));
    for (const s of [-1, 1]) {
      g.as(S.paint, () => {
        g.ball(s * 2.32, -0.35, 7.0, 0.17, 0.2, 0.24, BLACK, 10);
        g.ball(s * 2.44, -0.28, 7.07, 0.05, 0.06, 0.07, CREAM, 6);
      });
      g.tube([[s * 2.1, -0.95, 8.0], [s * 2.52, -1.05, 6.9], [s * 2.75, -0.75, 5.7]], 0.05, 6, shade(deep, 0.5));
      const fin: P3[][] = [[2.6, -1.4, 4.6, 1.5], [4.6, -2.4, 3.6, 1.25], [6.4, -3.1, 2.0, 0.8], [7.6, -3.3, 0.6, 0.2]].map(([x, y, z, w]): P3[] => [[s * x!, y!, z! + w!], [s * x!, y! + 0.16, z!], [s * x!, y!, z! - w!]]);
      g.shell(s > 0 ? fin : fin.map((q) => [...q].reverse()), () => deep, 1.4);
    }
    for (let k = 0; k < 24; k++) g.as(S.plastic, () => g.ball(Math.sin(k * 2.1) * 1.7, 1.75 + Math.cos(k * 1.7) * 0.3, 6.4 - k * 0.42, 0.09, 0.05, 0.09, belly, 5));
    const mat = surface({ clearcoat: 0.4, low: this.low });
    const body = new Mesh(g.build(), mat);
    const f = new Geo();
    f.s = S.plastic;
    f.hull([{ z: 0.4, w: 0.5, lo: 0.0, hi: 0.8, sq: 2.2 }, { z: -1.4, w: 0.3, lo: 0.2, hi: 0.62, sq: 2.2 }, { z: -2.4, w: 0.3, lo: 0.3, hi: 0.5, sq: 2.2 }], 14, deep);
    for (const s of [-1, 1]) {
      const rows: P3[][] = [[0, 0.4, -1.6, 0.9], [1.4, 0.45, -2.2, 0.85], [2.8, 0.6, -3.0, 0.6], [3.7, 0.75, -3.8, 0.12]].map(([x, y, z, w]): P3[] => [[s * x!, y!, z! + w!], [s * x!, y! + 0.12, z!], [s * x!, y!, z! - w!]]);
      f.shell(s > 0 ? rows : rows.map((q) => [...q].reverse()), () => deep, 1.3);
    }
    const tail = new Mesh(f.build(), mat);
    tail.position.set(0, 0, -9.2);
    const w = new Group();
    w.add(body, tail);
    w.traverse((o) => (o.castShadow = true));
    w.scale.setScalar(1.25);
    to.add(w);
    let show = 0;
    this.moving.push((t, dt) => {
      if (!to.visible) return;
      const a = t * 0.075;
      // A wide slow loop over the roofs that dips towards the big square.
      const at = (q: number) => new Vector3(Math.sin(q) * 92, 27 + Math.sin(q * 3) * 6, Math.sin(q * 2) * 74);
      const p = at(a), n = at(a + 0.02);
      show += ((inMemory(p.x, p.z) ? 1 : 0) - show) * Math.min(1, dt * 1.5);
      w.position.copy(p);
      w.rotation.set(-Math.atan2(n.y - p.y, Math.hypot(n.x - p.x, n.z - p.z)) + Math.sin(t * 0.9) * 0.06, Math.atan2(n.x - p.x, n.z - p.z), Math.sin(t * 0.4) * 0.12, "YXZ");
      w.scale.setScalar(Math.max(0.0001, 1.25 * show));
      tail.rotation.x = Math.sin(t * 1.5) * 0.36;
    });
  }

  private seaLife() {
    const to = this.part(WORLD.ocean);
    const r = new Rng(41);
    // Fish swimming between the houses.
    const f = new Geo();
    f.s = S.plastic;
    const P: RGB = [0.95, 0.95, 0.95];
    f.hull([{ z: 0.5, w: 0.03, lo: -0.04, hi: 0.06, sq: 2 }, { z: 0.34, w: 0.09, lo: -0.15, hi: 0.17, sq: 2.1 }, { z: 0.08, w: 0.12, lo: -0.22, hi: 0.24, sq: 2.1 }, { z: -0.22, w: 0.07, lo: -0.12, hi: 0.14, sq: 2.1 }, { z: -0.42, w: 0.03, lo: -0.05, hi: 0.06, sq: 2 }], 10, (_, row) => (row === 2 ? CREAM : P));
    f.sheet([0, 0, -0.38], [0, -0.22, -0.72], [0, 0.0, -0.6], [0, 0.24, -0.72], P);
    f.sheet([0, 0.2, 0.18], [0, 0.18, -0.2], [0, 0.4, -0.22], [0, 0.36, 0.02], P);
    for (const s of [-1, 1]) f.as(S.paint, () => f.ball(s * 0.085, 0.05, 0.33, 0.02, 0.032, 0.032, BLACK, 6));
    const n = this.low ? 70 : 230;
    const fish = this.copies(f, n, to, { role: "both" }, false);
    fish.castShadow = false;
    const roads = [-130, -45, 45, 110], cross = [-120, -45, 45, 125];
    const tints = ["#ff8a1c", "#ffd23f", "#ff5a7a", "#4ad0ff", "#b98cff", "#ff6b3d"];
    const schools = Array.from({ length: Math.ceil(n / 16) }, (_, i) => ({ x: r.pick(roads), z: r.pick(cross), y: r.range(3.2, 9), p: r.range(0, 9), s: r.range(0.8, 1.7), turn: i % 2 ? 1 : -1 }));
    for (let i = 0; i < n; i++) fish.setColorAt(i, COL.set(tints[Math.floor(i / 16) % 6]!));
    this.moving.push((t) => {
      if (!to.visible) return;
      for (let i = 0; i < n; i++) {
        const c = schools[Math.floor(i / 16)]!, k = i % 16;
        const a = c.turn * (t * 0.32 + c.p) + (k % 5) * 0.14 + k * 0.03, rad = 13 + (k % 4) * 1.1;
        const x = c.x + Math.sin(a) * rad, z = c.z + Math.cos(a) * rad;
        OBJ.position.set(x, c.y + Math.sin(t * 0.8 + k) * 0.5 + (k % 3) * 0.55, z);
        OBJ.rotation.set(0, a + (c.turn * Math.PI) / 2 + Math.sin(t * 9 + k * 2) * 0.16, 0);
        OBJ.scale.setScalar(inMemory(x, z) ? c.s : 0.0001);
        OBJ.updateMatrix();
        fish.setMatrixAt(i, OBJ.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;
    });

    // Glowing jellyfish drifting over the streets.
    const j = new Geo();
    j.s = glow(0.05);
    const N: RGB = [0.9, 0.9, 0.9];
    j.lathe(0, 0, 0, [[0.62, 0], [0.8, 0.12], [0.78, 0.4], [0.55, 0.72], [0.25, 0.88], [0.001, 0.92]], 14, (row) => shade(N, row === 0 ? 1.6 : 1));
    j.s = glow(0.09);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283, q = 0.42;
      j.tube(Array.from({ length: 6 }, (_, i): P3 => [Math.cos(a) * q + Math.sin(i * 1.3 + k) * 0.12, 0.05 - i * 0.42, Math.sin(a) * q + Math.cos(i * 1.1 + k) * 0.12]), [0.035, 0.03, 0.026, 0.02, 0.014, 0.004], 4, N);
    }
    const jn = this.low ? 14 : 38;
    const jelly = this.copies(j, jn, to, { role: "both" }, false);
    const js = Array.from({ length: jn }, () => ({ x: r.range(-180, 190), z: r.range(-180, 180), y: r.range(5, 19), s: r.range(0.8, 2), p: r.range(0, 9) }));
    for (let i = 0; i < jn; i++) jelly.setColorAt(i, COL.set(["#ff8fd0", "#8fe8ff", "#c9a0ff", "#ffc48f"][i % 4]!));
    this.moving.push((t) => {
      if (!to.visible) return;
      js.forEach((q, i) => {
        const beat = Math.sin(t * 1.8 + q.p);
        OBJ.position.set(q.x + Math.sin(t * 0.15 + q.p) * 5, q.y + Math.sin(t * 0.5 + q.p) * 1.5 + beat * 0.2, q.z + Math.cos(t * 0.13 + q.p) * 5);
        OBJ.rotation.set(Math.sin(t * 0.4 + i) * 0.2, i, Math.cos(t * 0.35 + i) * 0.2);
        const s = inMemory(q.x, q.z) ? q.s : 0.0001;
        OBJ.scale.set(s * (1 - beat * 0.1), s * (1 + beat * 0.12), s * (1 - beat * 0.1));
        OBJ.updateMatrix();
        jelly.setMatrixAt(i, OBJ.matrix);
      });
      jelly.instanceMatrix.needsUpdate = true;
    });

    // Coral and sea grass at the foot of the houses.
    const coral = [new Geo(), new Geo(), new Geo()] as const;
    coral.forEach((g) => (g.s = S.plastic));
    const branch = (g: Geo, a: P3, d: P3, len: number, rad: number, depth: number) => {
      const b: P3 = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len];
      g.tube([a, [(a[0] + b[0]) / 2 + d[2] * 0.06, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 - d[0] * 0.06], b], [rad, rad * 0.85, rad * 0.7], 6, N);
      if (!depth) return g.ball(b[0], b[1], b[2], rad * 0.95, rad * 0.95, rad * 0.95, N, 6);
      for (let k = 0; k < 3; k++) branch(g, b, scaleTo([d[0] + r.range(-0.8, 0.8), d[1] + r.range(-0.1, 0.4), d[2] + r.range(-0.8, 0.8)], 1), len * 0.72, rad * 0.7, depth - 1);
    };
    for (let k = 0; k < 4; k++) branch(coral[0], [0, 0, 0], scaleTo([Math.cos(k * 1.57) * 0.55, 1, Math.sin(k * 1.57) * 0.55], 1), 0.85, 0.13, this.low ? 1 : 2);
    for (let k = 0; k < 6; k++) coral[1].lathe(Math.cos(k * 2.4) * 0.16 * k, 0, Math.sin(k * 2.4) * 0.16 * k, [[0.16, 0], [0.2, 0.6 + k * 0.14], [0.3, 1.1 + k * 0.17], [0.34, 1.3 + k * 0.18], [0.24, 1.28 + k * 0.18], [0.12, 0.9 + k * 0.1]], 9, N);
    for (let k = 0; k < 7; k++) coral[2].ball(Math.cos(k * 2.1) * 0.42, 0.3 + (k % 3) * 0.22, Math.sin(k * 2.1) * 0.42, 0.42, 0.36, 0.42, shade(N, 0.8 + (k % 3) * 0.12), 9);
    const spots: [number, number][] = [];
    for (const b of this.plan.buildings) {
      const s = b.front === "n" || b.front === "s";
      const n2 = r.chance(0.7) ? 2 : 1;
      for (let k = 0; k < n2; k++) {
        const u = r.range(0.06, 0.94);
        spots.push(s ? [b.x0 + (b.x1 - b.x0) * u, b.front === "n" ? b.z0 - 0.5 : b.z1 + 0.5] : [b.front === "w" ? b.x0 - 0.5 : b.x1 + 0.5, b.z0 + (b.z1 - b.z0) * u]);
      }
    }
    coral.forEach((g, q) => {
      const mine = spots.filter((_, i) => i % 5 === q || (q === 0 && i % 5 === 3));
      const m = this.copies(g, mine.length, to, {}, false);
      mine.forEach(([x, z], i) => {
        OBJ.position.set(x, 0, z);
        OBJ.rotation.set(0, i * 1.7, 0);
        OBJ.scale.setScalar(r.range(0.9, 1.6));
        OBJ.updateMatrix();
        m.setMatrixAt(i, OBJ.matrix);
        m.setColorAt(i, COL.set(["#ff5a7a", "#ff8a3c", "#b05cff", "#ffd23f", "#ff7ac8", "#3fd6b0"][(i + q * 2) % 6]!));
      });
    });
    const kelp = new Geo();
    kelp.s = S.cloth;
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26, x = Math.cos(a) * 0.28, z = Math.sin(a) * 0.28, h = 3.4 + (k % 3) * 1.1;
      kelp.shell(Array.from({ length: 9 }, (_, i): P3[] => {
        const t = i / 8, w = 0.17 * (1 - t * 0.75), o = Math.sin(i * 1.1 + k) * 0.14;
        return [[x - w * Math.cos(a), t * h, z + o - w * Math.sin(a)], [x + w * Math.cos(a), t * h, z + o + w * Math.sin(a)]];
      }), (i) => shade(rgb("#3f9a4f"), 0.65 + i * 0.07), 0.8);
    }
    const ks = spots.filter((_, i) => i % 5 === 4);
    const km = this.copies(kelp, ks.length, to, { sway: 0.09, tint: false }, false);
    ks.forEach(([x, z], i) => {
      OBJ.position.set(x, 0, z);
      OBJ.rotation.set(0, i, 0);
      OBJ.scale.setScalar(r.range(0.8, 1.3));
      OBJ.updateMatrix();
      km.setMatrixAt(i, OBJ.matrix);
    });

    // The clock tower becomes a lighthouse.
    const beam = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { k: { value: 0 } },
      vertexShader: "varying float d; void main(){ d = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float d; uniform float k; void main(){ gl_FragColor = vec4(vec3(1.0, 0.94, 0.7) * pow(max(d, 0.0), 2.2) * 0.34 * k, 1.0); }",
    });
    const turn = new Group();
    turn.position.set(CHOWK.x, 19.1, CHOWK.z);
    for (const s of [0, Math.PI]) {
      const c = new Mesh(new CylinderGeometry(0.5, 11, 120, 20, 1, true).translate(0, -60, 0).rotateX(-Math.PI / 2).rotateY(s), beam);
      c.frustumCulled = false;
      c.renderOrder = 9;
      turn.add(c);
    }
    to.add(turn);
    this.moving.push((t) => {
      turn.rotation.y = t * 0.55;
      beam.uniforms.k!.value = inMemory(CHOWK.x, CHOWK.z) ? 1 : 0;
    });

    // Dolphins jump beside you.
    const d = new Geo();
    d.s = S.plastic;
    const grey = rgb("#5f8fae"), pale = rgb("#e4eef2");
    d.hull([{ z: 1.35, w: 0.05, lo: -0.09, hi: 0.0, sq: 2 }, { z: 1.12, w: 0.1, lo: -0.13, hi: 0.06, sq: 2 }, { z: 0.95, w: 0.2, lo: -0.2, hi: 0.2, sq: 2.1 }, { z: 0.4, w: 0.3, lo: -0.3, hi: 0.32, sq: 2.1 }, { z: -0.3, w: 0.25, lo: -0.22, hi: 0.28, sq: 2.1 }, { z: -0.95, w: 0.12, lo: -0.08, hi: 0.14, sq: 2 }, { z: -1.35, w: 0.05, lo: -0.02, hi: 0.06, sq: 2 }], 16, (a) => (a > 118 && a < 242 ? pale : grey));
    d.sheet([0, 0.28, 0.12], [0, 0.24, -0.3], [0, 0.6, -0.36], [0, 0.58, -0.26], grey);
    for (const s of [-1, 1]) {
      d.sheet([s * 0.24, -0.12, 0.5], [s * 0.24, -0.14, 0.22], [s * 0.66, -0.34, 0.02], [s * 0.6, -0.32, 0.12], grey);
      d.sheet([0, 0.03, -1.22], [0, 0.03, -1.42], [s * 0.5, 0.03, -1.74], [s * 0.42, 0.03, -1.52], grey);
      d.as(S.paint, () => d.ball(s * 0.185, 0.04, 0.93, 0.02, 0.03, 0.03, BLACK, 6));
    }
    const dm = this.copies(d, 3, to, { role: "both", tint: false }, false);
    dm.castShadow = !this.low;
    const jumps = [0, 1, 2].map((i) => ({ t: -1 - i * 1.3, x: 0, z: 0, h: 0, v: 0, s: 1, wet: false }));
    this.moving.push((_, dt, p) => {
      if (!to.visible) return;
      jumps.forEach((q, i) => {
        q.t += dt;
        if (q.t > 1.5) {
          q.t = -this.rng.range(0.5, 2.6);
          q.v = Math.max(5, p.speed + this.rng.range(-1, 2));
          q.h = p.heading;
          const side = (i % 2 ? 1 : -1) * this.rng.range(3.4, 5.5);
          const lead = p.speed * -q.t + this.rng.range(4, 11);
          q.x = p.x + Math.sin(q.h) * lead + Math.cos(q.h) * side;
          q.z = p.z + Math.cos(q.h) * lead - Math.sin(q.h) * side;
          // Only jump where there is open water: never through a house.
          q.s = inMemory(q.x, q.z) && !this.plan.blocks.some((b) => q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1 && b.kind !== "chowk") ? 1 : 0;
          q.wet = false;
        }
        const on = q.t > 0 && q.s > 0;
        const k = Math.max(0, q.t);
        const y = SEA_LEVEL - 0.9 + 6.6 * k - 5 * k * k;
        const x = q.x + Math.sin(q.h) * q.v * k, z = q.z + Math.cos(q.h) * q.v * k;
        OBJ.position.set(x, y, z);
        OBJ.rotation.set(-Math.atan2(6.6 - 10 * k, q.v), q.h, 0, "YXZ");
        OBJ.scale.setScalar(on ? 1.15 : 0.0001);
        OBJ.updateMatrix();
        dm.setMatrixAt(i, OBJ.matrix);
        const wet = on && y < SEA_LEVEL;
        if (on && wet !== q.wet) for (let e = 0; e < 9; e++) this.smoke.emit(x, SEA_LEVEL + 0.1, z, { vx: this.rng.range(-2, 2), vy: this.rng.range(1.5, 4), vz: this.rng.range(-2, 2), size: 0.5, life: 0.7, fall: 9, color: "#eafffb", alpha: 0.6, grow: 1 });
        q.wet = wet;
      });
      dm.instanceMatrix.needsUpdate = true;
      // Bubbles.
      if (this.rng.chance(dt * (this.low ? 4 : 12))) {
        const x = p.x + this.rng.range(-26, 26), z = p.z + this.rng.range(-26, 26);
        if (inMemory(x, z)) this.smoke.emit(x, SEA_LEVEL, z, { vy: this.rng.range(0.8, 2), size: this.rng.range(0.1, 0.35), life: 4, grow: 0.3, drag: 0, color: "#d8fff8", alpha: 0.55 });
      }
      void seaWave;
    });
  }

  /* ------------------------------------------------------------- 3: toy town */

  private toys() {
    const to = this.part(WORLD.toys);
    const r = new Rng(61);
    const bright = ["#ff4d4d", "#ffb800", "#2bb3ff", "#43d17a", "#ff7ac8", "#8f6bff", "#ff8a2b"];
    // Building-block studs on every roof.
    const stud = new Geo();
    stud.s = S.plastic;
    stud.lathe(0, 0, 0, [[0.78, 0], [0.78, 0.5], [0.7, 0.58], [0.001, 0.58]], this.low ? 8 : 14, [0.95, 0.95, 0.95]);
    const list: [number, number, number, string][] = [];
    for (const b of this.plan.buildings) {
      const c = r.pick(bright), nx = Math.max(2, Math.floor((b.x1 - b.x0) / 2.8)), nz = Math.max(2, Math.floor((b.z1 - b.z0) / 2.8));
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) list.push([b.x0 + ((i + 0.5) / nx) * (b.x1 - b.x0), b.height + 0.8, b.z0 + ((k + 0.5) / nz) * (b.z1 - b.z0), c]);
    }
    const sm = this.copies(stud, list.length, to, {}, false);
    list.forEach(([x, y, z, c], i) => {
      OBJ.position.set(x, y, z);
      OBJ.rotation.set(0, 0, 0);
      OBJ.scale.setScalar(1.15);
      OBJ.updateMatrix();
      sm.setMatrixAt(i, OBJ.matrix);
      sm.setColorAt(i, COL.set(c));
    });
    // A lid closes the roof, so the block looks solid.
    const g = new Geo();
    g.s = S.plastic;
    this.plan.buildings.forEach((b, i) => g.thing((b.x0 + b.x1) / 2, b.height + 0.4, (b.z0 + b.z1) / 2, 0, () => g.box(0, 0, 0, b.x1 - b.x0 + 0.1, 0.5, b.z1 - b.z0 + 0.1, rgb(bright[(i * 3) % 7]!), { skip: "b" })));

    // Giant toys on the roofs around the square and the main roads.
    const roof = (x: number, z: number) => {
      const b = [...this.plan.buildings].sort((p, q) => Math.hypot((p.x0 + p.x1) / 2 - x, (p.z0 + p.z1) / 2 - z) - Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z))[0]!;
      return [(b.x0 + b.x1) / 2, b.height + 0.9, (b.z0 + b.z1) / 2] as const;
    };
    const face = (x: number, z: number) => Math.atan2(CHOWK.x - x, CHOWK.z - z);
    const put = (x: number, z: number, scale: number, draw: () => void) => {
      const p = roof(x, z);
      g.thing(p[0], p[1], p[2], face(p[0], p[2]), draw, scale);
    };
    put(-62, 12, 5.4, () => teddy(g, "#c98a4b"));
    put(62, -30, 5, () => robot(g));
    put(20, -62, 4.6, () => rings(g));
    put(-20, 66, 5, () => bunny(g));
    put(-62, -66, 4.4, () => top(g));
    put(62, 66, 4.4, () => ball(g));
    put(122, -40, 5, () => teddy(g, "#f2a7c3"));
    put(-122, -140, 5, () => robot(g));
    put(-122, 110, 5, () => rings(g));
    put(120, 140, 5, () => teddy(g, "#8fbfe8"));
    put(150, 60, 5, () => bunny(g));
    // Crayons instead of electricity poles.
    this.plan.decor.forEach((d, i) => {
      if (d.kind !== "pole") return;
      const c = rgb(bright[i % 7]!);
      g.thing(d.x, 0.1, d.z, 0, () => g.lathe(0, 0, 0, [[0.5, 0], [0.5, 6.4], [0.52, 6.45], [0.52, 7.0], [0.4, 7.1], [0.16, 8.2], [0.1, 8.35], [0.001, 8.35]], 14, (q) => (q > 3 ? shade(c, 0.8) : q > 0 && q < 4 && i % 2 ? shade(c, 0.9) : c)));
    });
    // Trampolines under the high stars.
    for (const p of PADS) g.thing(p.x, 0.02, p.z, 0, () => {
      g.tube(Array.from({ length: 33 }, (_, i): P3 => [Math.cos((i / 32) * 6.283) * p.r, 0.28, Math.sin((i / 32) * 6.283) * p.r]), 0.26, 10, (i) => (Math.floor(i / 2) % 2 ? RED : CREAM));
      for (let i = 0; i < 5; i++) g.lathe(0, 0.3 + i * 0.004, 0, [[p.r * (1 - i * 0.2), 0], [0.001, 0.02]], 32, i % 2 ? CREAM : rgb("#2bb3ff"));
      g.as(glow(0.1), () => {
        for (let i = 0; i < 3; i++) for (const s of [-1, 1]) g.quad([s * 0.1, 0.36, -0.9 + i * 0.75], [s * 1.0, 0.36, -0.35 + i * 0.75], [s * 1.0, 0.36, -0.65 + i * 0.75], [s * 0.1, 0.36, -1.2 + i * 0.75], GOLD);
      });
    });
    this.grown(g, to);

    // Letter blocks in the corners of the square.
    const cubes = new Geo();
    cubes.s = S.plastic;
    const letter = (n: number): [number, number, number, number] => [(n % 4) / 4, 1 - (Math.floor(n / 4) + 1) / 4, (n % 4) / 4 + 0.25, 1 - Math.floor(n / 4) / 4];
    const cube = (x: number, y: number, z: number, s: number, rot: number, n: number) => cubes.in(x, y, z, rot, () => {
      const h = s / 2, W: RGB = [1, 1, 1];
      for (let k = 0; k < 4; k++) cubes.in(0, 0, 0, (k * Math.PI) / 2, () => cubes.quad([-h, 0, h], [h, 0, h], [h, s, h], [-h, s, h], W, W, letter((n + k * 5) % 16)));
      cubes.quad([-h, s, h], [h, s, h], [h, s, -h], [-h, s, -h], W, W, letter((n + 3) % 16));
    });
    for (const [i, [sx, sz]] of ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).entries()) cubes.thing(CHOWK.x + sx * 30, 0.1, CHOWK.z + sz * 28, i, () => {
      cube(-1.3, 0, 0, 2.3, 0.1, i * 3);
      cube(1.35, 0, 0.3, 2.3, -0.2, i * 3 + 1);
      cube(0.1, 2.3, 0.1, 2.3, 0.35, i * 3 + 2);
    });
    this.grown(cubes, to, { map: letters() }, true);

    // Stars, moons and clouds hanging from the ceiling of the sky.
    const hang = [new Geo(), new Geo()] as const;
    hang[0].s = S.plastic;
    puffyStar(hang[0], 1.6, rgb("#ff7ab8"));
    for (const s of [1, -1]) hang[0].in(0, 0, s * 0.16, s > 0 ? 0 : Math.PI, () => puffyStar(hang[0], 1.05, rgb("#ffd21f")));
    hang[1].s = S.cloth;
    for (const [x, y, z, s] of [[0, 0, 0, 1.6], [1.5, -0.2, 0.2, 1.15], [-1.5, -0.25, -0.1, 1.2], [0.6, 0.7, 0, 1.1], [-2.6, -0.5, 0, 0.7], [2.6, -0.45, 0, 0.75]] as const) hang[1].ball(x, y, z, s, s * 0.8, s * 0.7, CREAM, 14);
    hang.forEach((h, q) => {
      h.as(S.cloth, () => h.tube([[0, 1, 0], [0, 46, 0]], 0.035, 4, CREAM));
      const n = this.low ? 14 : q ? 16 : 34;
      const m = this.copies(h, n, to, { tint: false });
      const at = Array.from({ length: n }, () => ({ x: r.range(-190, 190), z: r.range(-190, 190), y: r.range(20, 40), p: r.range(0, 9), s: r.range(0.8, 1.7) }));
      this.moving.push((t) => {
        if (!to.visible) return;
        at.forEach((a, i) => {
          OBJ.position.set(a.x + Math.sin(t * 0.5 + a.p) * 0.9, a.y, a.z);
          OBJ.rotation.set(0, q ? Math.sin(t * 0.3 + a.p) * 0.4 : t * 0.5 + a.p, Math.sin(t * 0.5 + a.p) * 0.05);
          OBJ.scale.setScalar(a.s);
          OBJ.updateMatrix();
          m.setMatrixAt(i, OBJ.matrix);
        });
        m.instanceMatrix.needsUpdate = true;
      });
    });
  }

  /** Little train on a high wooden track around the square. */
  private train() {
    const to = this.part(WORLD.toys);
    const H = 45, C = 9, Y = 10.9;
    const straight = (H - C) * 2, bend = (Math.PI / 2) * C, total = 4 * (straight + bend);
    const path = (s: number): [number, number, number] => {
      let q = ((s % total) + total) % total;
      const side = Math.floor(q / (straight + bend));
      q -= side * (straight + bend);
      let x: number, z: number, a: number;
      if (q < straight) [x, z, a] = [-H + C + q, -H, Math.PI / 2];
      else {
        const t = (q - straight) / C;
        [x, z, a] = [H - C + Math.sin(t) * C, -H + C - Math.cos(t) * C, Math.PI / 2 - t];
      }
      const c = Math.cos(side * Math.PI / 2), n = Math.sin(side * Math.PI / 2);
      return [x * c - z * n, x * n + z * c, a - (side * Math.PI) / 2];
    };
    const g = new Geo();
    g.s = S.wood;
    const n = 150;
    for (let i = 0; i < n; i++) {
      const [x, z, a] = path((i / n) * total);
      const [x2, z2, a2] = path(((i + 1) / n) * total);
      g.thing(x, Y, z, 0, () => {
        g.in(0, 0, 0, a, () => g.box(0, -0.35, 0, 2.6, 0.16, 0.5, rgb("#c98a4b")));
        for (const s of [-0.85, 0.85]) g.beam([Math.cos(a) * s, -0.1, -Math.sin(a) * s], [x2 - x + Math.cos(a2) * s, -0.1, z2 - z - Math.sin(a2) * s], 0.2, rgb(s > 0 ? "#e8323c" : "#ffb800"));
      });
    }
    g.s = S.plastic;
    for (const [px, pz, tx, tz] of [[-36, -20, -45, -20], [-36, 14, -45, 14], [36, -20, 45, -20], [36, 14, 45, 14], [-18, -36, -18, -45], [18, -36, 18, -45], [-18, 32, -18, 45], [18, 32, 18, 45]] as const) g.thing(px, 0.1, pz, 0, () => g.tube([[0, 0, 0], [0, 7, 0], [(tx - px) * 0.25, 9.4, (tz - pz) * 0.25], [(tx - px) * 0.7, 10.3, (tz - pz) * 0.7], [tx - px, Y - 0.5, tz - pz]], [0.42, 0.36, 0.34, 0.32, 0.3], 10, (k) => (k % 2 ? CREAM : rgb("#2bb3ff"))));
    this.grown(g, to);
    const mat = surface({ clearcoat: 0.7, low: this.low, tint: false });
    const cars: Mesh[] = [];
    const engine = toyTrain();
    cars.push(new Mesh(engine.build(), mat));
    for (const c of ["#e8323c", "#ffb800", "#43d17a"]) {
      const w = new Geo();
      for (const z of [1.3, -1.3]) for (const x of [-0.85, 0.85]) w.wheel(x, 0.46, z, 0.46, 0.24, 14, rgb("#d8334a"), CREAM);
      w.s = S.plastic;
      w.rbox(0, 1.25, 0, 1.8, 1.0, 4, 0.14, rgb(c));
      for (let k = 0; k < 6; k++) w.ball((k % 2 ? 1 : -1) * 0.4, 1.95 + (k % 3) * 0.12, -1.4 + k * 0.55, 0.42, 0.42, 0.42, rgb(bright2[k]!), 12);
      cars.push(new Mesh(w.build(), mat));
    }
    cars.forEach((c) => {
      c.castShadow = true;
      to.add(c);
    });
    let puff = 0;
    this.moving.push((t, dt) => {
      if (!to.visible) return;
      puff -= dt;
      cars.forEach((c, i) => {
        const [x, z, a] = path(t * 9 - i * 5.6 - (i ? 0.7 : 0));
        c.position.set(x, Y, z);
        c.rotation.y = a;
        c.scale.setScalar(inMemory(x, z) ? 1 : 0.0001);
        if (!i && puff < 0 && inMemory(x, z)) {
          puff = 0.22;
          this.smoke.emit(x + Math.sin(a) * 1.8, Y + 3.3, z + Math.cos(a) * 1.8, { vy: 2, size: 1.2, life: 1.8, grow: 2.4, color: "#ffffff", alpha: 0.7 });
        }
      });
    });
  }
}
const bright2 = ["#ff7ac8", "#8f6bff", "#ffd21f", "#2bb3ff", "#ff8a2b", "#43d17a"];
type Move = (t: number, dt: number, p: Look) => void;
interface Part { worlds: WorldId[]; group: Group; leaving: { value: number } }
export interface Look { x: number; z: number; heading: number; speed: number }

/* ------------------------------------------------------------- toy shapes */

function teddy(g: Geo, color: string) {
  const c = rgb(color), pale = rgb("#f6e3c4");
  g.s = S.cloth;
  g.ball(0, 0.62, 0, 0.5, 0.58, 0.44, c, 18);
  g.ball(0, 0.6, 0.2, 0.32, 0.4, 0.28, pale, 14);
  g.ball(0, 1.42, 0.05, 0.44, 0.4, 0.4, c, 18);
  g.ball(0, 1.32, 0.38, 0.2, 0.16, 0.16, pale, 12);
  for (const s of [-1, 1]) {
    g.ball(s * 0.34, 1.78, 0, 0.17, 0.17, 0.1, c, 12);
    g.ball(s * 0.34, 1.78, 0.06, 0.1, 0.1, 0.06, pale, 10);
    g.limbo([s * 0.42, 0.95, 0.05], [s * 0.66, 0.52, 0.3], 0.16, 0.15, c, 12);
    g.limbo([s * 0.28, 0.2, 0.2], [s * 0.42, 0.2, 0.74], 0.2, 0.19, c, 12);
    g.ball(s * 0.43, 0.22, 0.9, 0.15, 0.17, 0.06, pale, 12);
    g.as(S.paint, () => g.ball(s * 0.16, 1.5, 0.4, 0.045, 0.055, 0.035, BLACK, 9));
  }
  g.as(S.paint, () => g.ball(0, 1.38, 0.53, 0.065, 0.045, 0.04, BLACK, 9));
  g.as(S.cloth, () => {
    for (const s of [-1, 1]) g.ball(s * 0.15, 1.04, 0.42, 0.15, 0.1, 0.06, RED, 10);
    g.ball(0, 1.04, 0.46, 0.06, 0.06, 0.05, RED, 8);
  });
}
function bunny(g: Geo) {
  const c = rgb("#ffe6ee"), pink = rgb("#ff9fbf");
  g.s = S.cloth;
  g.ball(0, 0.6, 0, 0.46, 0.56, 0.42, c, 16);
  g.ball(0, 1.36, 0.05, 0.38, 0.36, 0.36, c, 16);
  for (const s of [-1, 1]) {
    g.ball(s * 0.16, 2.0, 0, 0.12, 0.46, 0.08, c, 12);
    g.ball(s * 0.16, 2.0, 0.05, 0.07, 0.36, 0.05, pink, 10);
    g.limbo([s * 0.36, 0.9, 0.1], [s * 0.5, 0.55, 0.34], 0.13, 0.13, c, 10);
    g.ball(s * 0.26, 0.14, 0.42, 0.17, 0.14, 0.32, c, 12);
    g.as(S.paint, () => g.ball(s * 0.14, 1.42, 0.36, 0.04, 0.055, 0.03, BLACK, 8));
  }
  g.ball(0, 1.3, 0.42, 0.05, 0.035, 0.03, pink, 8);
}
function robot(g: Geo) {
  const teal = rgb("#2fb8b0"), metal = rgb("#dfe5ea");
  g.s = S.plastic;
  g.rbox(0, 0.86, 0, 0.9, 0.86, 0.6, 0.1, teal);
  g.rbox(0, 1.62, 0, 0.7, 0.52, 0.52, 0.1, metal);
  g.rbox(0, 0.9, 0.31, 0.6, 0.42, 0.04, 0.02, CREAM);
  for (const s of [-1, 1]) {
    g.rbox(s * 0.24, 0.2, 0.04, 0.3, 0.42, 0.44, 0.07, metal);
    g.tube([[s * 0.45, 1.15, 0], [s * 0.7, 1.0, 0.05], [s * 0.72, 0.66, 0.16]], 0.09, 10, metal);
    g.ball(s * 0.72, 0.58, 0.18, 0.13, 0.13, 0.13, RED, 10);
    g.as(glow(0.12), () => g.ball(s * 0.16, 1.68, 0.27, 0.1, 0.1, 0.04, rgb("#8ff6ff"), 12));
    g.lathe(s * 0.38, 1.58, 0, [[0.05, 0], [0.09, 0.05], [0.001, 0.1]], 8, RED);
  }
  for (let k = 0; k < 3; k++) g.as(glow(0.1), () => g.ball(-0.18 + k * 0.18, 0.98, 0.34, 0.055, 0.055, 0.03, rgb(["#ff5a5a", "#ffd23f", "#6aff7a"][k]!), 9));
  g.tube([[0, 1.86, 0], [0, 2.1, 0]], 0.025, 6, metal);
  g.ball(0, 2.14, 0, 0.07, 0.07, 0.07, RED, 9);
  g.rbox(0, 1.47, 0.27, 0.3, 0.05, 0.03, 0.01, BLACK);
}
function rings(g: Geo) {
  g.s = S.plastic;
  g.lathe(0, 0, 0, [[0.8, 0], [0.8, 0.12], [0.7, 0.18], [0.12, 0.2], [0.1, 2.1]], 24, CREAM);
  ["#ff4d4d", "#ff8a2b", "#ffd21f", "#43d17a", "#2bb3ff", "#8f6bff"].forEach((c, i) => {
    const r = 0.62 - i * 0.075;
    g.tube(Array.from({ length: 25 }, (_, k): P3 => [Math.cos((k / 24) * 6.283) * (r - 0.1), 0.36 + i * 0.29, Math.sin((k / 24) * 6.283) * (r - 0.1)]), 0.165, 12, rgb(c));
  });
  g.ball(0, 2.18, 0, 0.2, 0.2, 0.2, RED, 14);
}
function top(g: Geo) {
  g.s = S.plastic;
  g.lathe(0, 0, 0, [[0.02, 0], [0.1, 0.22], [0.5, 0.62], [0.95, 0.95], [1.0, 1.08], [0.9, 1.2], [0.4, 1.42], [0.12, 1.5], [0.09, 1.9], [0.16, 1.98], [0.001, 2.06]], 28, (r, k) => (r > 7 ? CREAM : rgb(["#ff4d4d", "#ffd21f", "#2bb3ff", "#43d17a"][Math.floor(k / 3.5) % 4]!)));
}
function ball(g: Geo) {
  g.s = S.plastic;
  const seg = 24, rows = 14;
  g.lathe(0, 1, 0, Array.from({ length: rows + 1 }, (_, i): [number, number] => {
    const a = Math.PI * (1 - i / rows);
    return [Math.max(0.001, Math.sin(a)), Math.cos(a)];
  }), seg, (_, k) => rgb(["#ff4d4d", "#fff6e2", "#2bb3ff", "#fff6e2", "#ffd21f", "#fff6e2"][Math.floor((k / seg) * 6) % 6]!));
}
/** Soft five-pointed star. */
export function puffyStar(g: Geo, r: number, c: RGB) {
  const n = 10;
  const at = (i: number, k: number, z: number): P3 => {
    const a = (i / n) * 6.2832 + Math.PI / 2, q = (i % 2 ? 0.52 : 1) * r * k;
    return [Math.cos(a) * q, Math.sin(a) * q, z];
  };
  for (const s of [1, -1]) {
    const rows = [[0.001, 0.36], [0.45, 0.3], [0.8, 0.16], [1, 0]].map(([k, z]): P3[] => Array.from({ length: n + 1 }, (_, i) => at(i, k!, s * z! * r)));
    g.skin(s > 0 ? rows.map((q) => [...q].reverse()) : rows, () => c);
  }
}
function letters(): Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const colors = ["#e8323c", "#2b7fd8", "#2fa85a", "#f08a1c", "#8f4bd8", "#e0488f"];
  [..."ABCDअआइईEFGHकखगघ"].forEach((l, i) => {
    const x = (i % 4) * 128, y = Math.floor(i / 4) * 128, k = colors[i % 6]!;
    g.fillStyle = k;
    g.fillRect(x, y, 128, 128);
    g.fillStyle = "#fff4dc";
    g.fillRect(x + 11, y + 11, 106, 106);
    g.fillStyle = k;
    g.font = '84px "Yatra One", serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(l, x + 64, y + 72);
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
