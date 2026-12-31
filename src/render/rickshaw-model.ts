/** The star of the game: a proud, painted, flower-covered auto-rickshaw. */
import { Color, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PointLight, SpotLight, DoubleSide, type Texture } from "three";
import { Geo, glow, rgb, S, shade, type P3, type RGB } from "./geo";
import { Actor } from "./people";
import { surface } from "./surfaces";

export interface Paint { id: string; name: string; body: string; roof: string; trim: string; seat: string }
const BLACK = rgb("#1f1c24"), CHROME = rgb("#e4e7ec"), GOLD = rgb("#f2b632"), CREAM = rgb("#fbf4e4"), RED = rgb("#d8142c");

export class RickshawModel {
  readonly root = new Group();
  /** Leans and bounces; the wheels stay on the road. */
  readonly body = new Group();
  /** Where a passenger sits. */
  readonly seat = new Group();
  private readonly shellSpot = new Group();
  private readonly front = new Group();
  private frontWheel!: Mesh;
  private readonly rearWheels: Mesh[] = [];
  private readonly driver: Actor;
  private readonly bars = new Group();
  private readonly tassels: Mesh[] = [];
  private readonly brake: MeshBasicMaterial;
  private readonly lampGlow: MeshBasicMaterial;
  readonly beam: SpotLight;
  /** Soft light from behind at night, so the painting can always be seen. */
  private readonly lift = new PointLight("#ffd9a8", 0, 9, 1.4);
  private readonly glossy;
  private readonly soft;
  private spin = 0;
  private swing = 0;
  private swingV = 0;

  constructor(private readonly art: { back: Texture; side: Texture; flap: Texture }, private readonly low: boolean, paint: Paint, rival = false) {
    this.glossy = surface({ clearcoat: 1, low, keep: true });
    this.soft = surface({ low, keep: true });
    this.body.add(this.shellSpot);
    this.setPaint(paint);

    const glass = new Geo();
    glass.skin([[[0.5, 1.13, 1.0], [0.2, 1.14, 1.09], [-0.2, 1.14, 1.09], [-0.5, 1.13, 1.0]], [[0.56, 1.7, 0.76], [0.22, 1.72, 0.84], [-0.22, 1.72, 0.84], [-0.56, 1.7, 0.76]]].map((r) => r.map((p): P3 => [-p[0]!, p[1]!, p[2]!])), () => CREAM);
    const pane = new Mesh(glass.build(), new MeshPhysicalMaterial({ color: "#dff3f7", transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0, clearcoat: 1, side: DoubleSide, depthWrite: false }));
    pane.renderOrder = 3;
    this.body.add(pane);

    this.brake = new MeshBasicMaterial({ color: "#7d1220" });
    const lamps = new Geo();
    for (const x of [-0.6, 0.6]) lamps.rbox(x, 0.66, -1.452, 0.1, 0.2, 0.05, 0.02, [1, 1, 1]);
    this.body.add(new Mesh(lamps.build(), this.brake));
    this.lampGlow = new MeshBasicMaterial({ color: "#fff0bd" });
    const head = new Geo();
    head.ball(0, 0.86, 1.455, 0.125, 0.125, 0.055, [1, 1, 1], 16);
    this.body.add(new Mesh(head.build(), this.lampGlow));
    this.beam = new SpotLight("#ffdfa8", 0, 34, 0.5, 0.75, 1.3);
    this.beam.position.set(0, 1.0, 1.5);
    this.beam.target.position.set(0, -0.4, 11);
    // Rivals have no real lights: every light would slow down the whole city.
    if (!rival) this.body.add(this.beam, this.beam.target);

    // Tassels hanging at the back corners swing as you turn.
    for (const x of [-0.7, 0.7]) {
      const g = new Geo();
      g.s = S.cloth;
      g.ball(0, -0.05, 0, 0.055, 0.055, 0.055, GOLD, 9);
      g.lathe(0, -0.42, 0, [[0.085, 0], [0.08, 0.08], [0.05, 0.26], [0.02, 0.34]], 9, (r) => (r === 0 ? GOLD : rgb("#d8334a")));
      g.ball(0, -0.44, 0, 0.045, 0.045, 0.045, rgb("#2f8f83"), 8);
      const t = new Mesh(g.build(), this.soft);
      t.castShadow = true;
      t.position.set(x, 1.68, -1.3);
      this.tassels.push(t);
      this.body.add(t);
    }

    this.driver = new Actor(rival ? { style: "shirt", skin: "#a86f48", hair: "turban", hairColor: "#1d1618", main: paint.trim, second: "#3a3440", trim: paint.body } : { style: "kurta", skin: "#9a6240", hair: "cap", hairColor: "#1d1618", main: "#c98f4a", second: "#6b5a45", trim: "#8c1c2c", moustache: "#1d1618" }, low, (g) => {
      // Checked scarf.
      g.s = S.cloth;
      g.lathe(0, 1.32, 0, [[0.13, 0], [0.125, 0.045], [0.075, 0.085]], 12, (_, i) => (i % 2 ? RED : CREAM));
      g.tube([[0.08, 1.33, 0.1], [0.11, 1.15, 0.165], [0.1, 0.98, 0.17]], [0.035, 0.032, 0.03], 7, (k) => (k % 2 ? CREAM : RED));
    });
    this.driver.mesh.position.set(0, -0.08, 0.2);
    this.driver.pose({ arms: 0.46 });
    this.body.add(this.driver.mesh);

    const h = new Geo();
    h.s = S.chrome;
    h.tube([[-0.36, 0.02, -0.06], [-0.2, 0.03, 0], [0.2, 0.03, 0], [0.36, 0.02, -0.06]], 0.018, 8, CHROME);
    h.tube([[0, 0.02, 0], [0, -0.42, 0.2]], 0.03, 8, CHROME);
    h.as(S.rubber, () => {
      for (const s of [-1, 1]) h.tube([[s * 0.25, 0.028, -0.02], [s * 0.37, 0.02, -0.065]], 0.028, 8, BLACK);
    });
    this.bars.add(new Mesh(h.build(), this.soft));
    this.bars.position.set(0, 1.1, 0.68);
    this.body.add(this.bars);
    this.seat.position.set(0, 0.0, -0.66);
    this.body.add(this.seat);
    this.lift.position.set(0, 2.6, -3.4);
    this.root.add(this.body, this.front);
    if (!rival) this.root.add(this.lift);
  }

  setPaint(p: Paint) {
    for (const g of [this.shellSpot, this.front]) {
      for (const o of [...g.children]) {
        if (o instanceof Mesh) o.geometry.dispose();
        g.remove(o);
      }
    }
    for (const w of this.rearWheels.splice(0)) this.root.remove(w);
    const body = rgb(p.body), roof = rgb(p.roof), trim = rgb(p.trim), seat = rgb(p.seat);
    const add = (g: Geo, m: Mesh["material"], to: Group, uv = false) => {
      const o = new Mesh(g.build({ uv }), m);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
    add(shell(body, roof, trim), this.glossy, this.shellSpot);
    add(cabin(roof, trim, seat), this.soft, this.shellSpot);

    // Hand-painted boards: one on the back, one on each side, and the mud flaps.
    const board = (tex: Texture, draw: (g: Geo) => void) => {
      const g = new Geo();
      g.s = S.plastic;
      draw(g);
      add(g, surface({ map: tex, clearcoat: 0.8, low: this.low, keep: true }), this.shellSpot, true);
    };
    const W: RGB = [1, 1, 1];
    board(this.art.back, (g) => g.quad([0.5, 0.5, -1.475], [-0.5, 0.5, -1.475], [-0.5, 1.0, -1.475], [0.5, 1.0, -1.475], W));
    board(this.art.side, (g) => {
      g.quad([0.722, 0.78, -0.46], [0.722, 0.78, -1.3], [0.722, 1.06, -1.3], [0.722, 1.06, -0.46], W);
      g.quad([-0.722, 0.78, -1.3], [-0.722, 0.78, -0.46], [-0.722, 1.06, -0.46], [-0.722, 1.06, -1.3], W);
    });
    board(this.art.flap, (g) => {
      for (const x of [-0.5, 0.5]) g.sheet([x + 0.16, 0.05, -1.46], [x - 0.16, 0.05, -1.46], [x - 0.16, 0.34, -1.44], [x + 0.16, 0.34, -1.44], W);
    });

    const w = new Geo();
    w.wheel(0, 0, 0, 0.3, 0.15, 24, BLACK, CHROME);
    w.as(S.paint, () => {
      for (const s of [-1, 1]) w.tube(Array.from({ length: 19 }, (_, i): P3 => [s * 0.071, Math.cos((i / 18) * 6.283) * 0.225, Math.sin((i / 18) * 6.283) * 0.225]), 0.013, 5, CREAM);
    });
    const wheel = w.build();
    const make = () => {
      const m = new Mesh(wheel, this.soft);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    this.frontWheel = make();
    this.front.position.set(0, 0.3, 1.14);
    const fork = new Geo();
    fork.s = S.chrome;
    for (const x of [-0.11, 0.11]) fork.tube([[x, 0, 0], [x * 0.95, 0.24, -0.02], [x * 0.7, 0.5, -0.1]], [0.028, 0.032, 0.036], 8, CHROME);
    fork.s = S.paint;
    fork.shell(Array.from({ length: 12 }, (_, k): P3[] => {
      const a = -1.05 + (k / 11) * 2.0;
      return [-1, -0.6, 0, 0.6, 1].map((u): P3 => [-u * 0.13, Math.cos(a) * (0.37 + 0.03 * (1 - u * u)), Math.sin(a) * (0.37 + 0.03 * (1 - u * u))]);
    }), (_, k) => (k === 0 || k === 4 ? trim : body), 0.4);
    this.front.add(this.frontWheel);
    add(fork, this.glossy, this.front);
    for (const x of [-0.63, 0.63]) {
      const m = make();
      m.position.set(x, 0.3, -0.88);
      this.rearWheels.push(m);
      this.root.add(m);
    }
  }

  update(dt: number, s: { forward: number; steer: number; braking: boolean; lean: number; night: number; honk: boolean }) {
    this.spin = (this.spin + (s.forward * dt) / 0.3) % (Math.PI * 2);
    this.frontWheel.rotation.x = this.spin;
    for (const w of this.rearWheels) w.rotation.x = this.spin;
    this.front.rotation.y = -s.steer * 0.5;
    this.bars.rotation.y = -s.steer * 0.55;
    this.driver.mesh.rotation.z = -s.lean * 0.6;
    this.driver.mesh.rotation.y = -s.steer * 0.12;
    this.swingV += (-60 * this.swing - 4 * this.swingV - s.lean * 90) * dt;
    this.swing += this.swingV * dt;
    for (const t of this.tassels) {
      t.rotation.z = Math.max(-1.1, Math.min(1.1, this.swing * 0.55));
      t.rotation.x = Math.max(-0.2, Math.min(0.8, s.forward * 0.028));
    }
    this.brake.color.copy(s.braking ? BRIGHT : DIM).multiplyScalar(s.braking ? 5 : 0.6 + s.night * 1.6);
    this.lampGlow.color.copy(LAMP).multiplyScalar(0.8 + s.night * 6);
    this.beam.intensity = s.night * 260;
    this.lift.intensity = s.night * 15;
  }
}
const BRIGHT = new Color("#ff2f2f"), DIM = new Color("#a01524"), LAMP = new Color("#ffe3a6");

/** Painted, polished body panels. */
function shell(body: RGB, roof: RGB, trim: RGB): Geo {
  const g = new Geo();
  g.s = S.paint;
  g.hull([{ z: -1.47, w: 0.6, lo: 0.43, hi: 1.05, sq: 6 }, { z: -1.44, w: 0.66, lo: 0.38, hi: 1.09, sq: 7 }, { z: -1.34, w: 0.7, lo: 0.34, hi: 1.12, sq: 8 }, { z: -0.44, w: 0.71, lo: 0.34, hi: 1.12, sq: 9 }, { z: -0.36, w: 0.69, lo: 0.36, hi: 1.1, sq: 8 }], 36, body);
  const nose = [{ z: 0.42, w: 0.665, lo: 0.34, hi: 1.08, sq: 6 }, { z: 0.6, w: 0.67, lo: 0.34, hi: 1.12, sq: 5 }, { z: 0.85, w: 0.635, lo: 0.37, hi: 1.15, sq: 4 }, { z: 1.08, w: 0.53, lo: 0.43, hi: 1.13, sq: 3.4 }, { z: 1.27, w: 0.38, lo: 0.5, hi: 1.06, sq: 3 }, { z: 1.39, w: 0.24, lo: 0.6, hi: 0.99, sq: 2.6 }, { z: 1.43, w: 0.14, lo: 0.68, hi: 0.94, sq: 2.4 }];
  g.hull(nose, 40, (a) => (a > 96 && a < 264 ? body : roof));
  // Pin stripes, painted by hand.
  for (const s of [-1, 1]) {
    g.tube(nose.map((n): P3 => [s * (n.w + 0.006), (n.lo + n.hi) / 2 - 0.05, n.z]), 0.016, 6, trim);
    g.rbox(s * 0.712, 0.71, -0.89, 0.022, 0.07, 1.02, 0.01, trim);
    g.rbox(s * 0.708, 0.45, -0.89, 0.018, 0.03, 0.98, 0.008, GOLD);
    g.rbox(s * 0.66, 0.38, 0.04, 0.06, 0.12, 0.84, 0.03, body);
    // Wheel arches.
    g.shell(Array.from({ length: 13 }, (_, k): P3[] => {
      const a = -0.25 + (k / 12) * 3.64;
      const p = (r: number, x: number): P3 => [s * x, 0.3 + Math.sin(a) * r, -0.88 + Math.cos(a) * r];
      return s > 0 ? [p(0.36, 0.69), p(0.4, 0.745), p(0.45, 0.745), p(0.48, 0.7)] : [p(0.48, 0.7), p(0.45, 0.745), p(0.4, 0.745), p(0.36, 0.69)];
    }).reverse(), () => trim, 0.4);
  }
  g.as(S.chrome, () => {
    g.tube([[-0.68, 0.42, -1.44], [-0.6, 0.4, -1.52], [0.6, 0.4, -1.52], [0.68, 0.42, -1.44]], 0.04, 10, CHROME);
    // Ring around the big lamp, badge and bumper.
    g.tube(Array.from({ length: 25 }, (_, i): P3 => [Math.cos((i / 24) * 6.283) * 0.135, 0.86 + Math.sin((i / 24) * 6.283) * 0.135, 1.44]), 0.024, 8, CHROME);
    g.tube([[-0.3, 0.5, 1.3], [-0.22, 0.47, 1.42], [0.22, 0.47, 1.42], [0.3, 0.5, 1.3]], 0.024, 8, CHROME);
    for (const s of [-1, 1]) {
      g.tube([[s * 0.52, 1.1, 0.98], [s * 0.57, 1.72, 0.76]], 0.02, 8, CHROME);
      g.tube([[s * 0.63, 1.1, 0.5], [s * 0.655, 1.76, 0.56]], 0.018, 8, CHROME);
      g.tube([[s * 0.66, 1.08, -0.4], [s * 0.67, 1.78, -0.42]], 0.018, 8, CHROME);
      g.tube([[s * 0.6, 1.1, 0.86], [s * 0.74, 1.2, 0.93], [s * 0.86, 1.3, 0.93]], 0.013, 6, CHROME);
      g.ball(s * 0.9, 1.34, 0.93, 0.085, 0.105, 0.035, CHROME, 14);
    }
    g.tube([[-0.56, 1.72, 0.765], [0, 1.75, 0.85], [0.56, 1.72, 0.765]], 0.018, 8, CHROME);
    g.rbox(0, 1.02, 1.28, 0.16, 0.05, 0.05, 0.02, GOLD);
  });
  g.as(S.plastic, () => {
    g.rbox(0, 0.41, -1.565, 0.42, 0.1, 0.02, 0.01, CREAM);
    g.rbox(0.0, 0.57, 1.43, 0.34, 0.09, 0.02, 0.01, CREAM);
  });
  // Brass bulb horn.
  g.as(S.brass, () => {
    g.tube([[0.56, 1.16, 0.78], [0.7, 1.13, 0.92], [0.74, 1.12, 1.06]], 0.018, 8, GOLD);
    g.tube([[0.74, 1.12, 1.04], [0.745, 1.12, 1.14], [0.75, 1.12, 1.24]], [0.02, 0.035, 0.085], 14, GOLD);
  });
  g.as(S.rubber, () => g.ball(0.52, 1.16, 0.7, 0.055, 0.055, 0.07, BLACK, 10));
  return g;
}

/** Cloth hood, seats, floor, flowers and lights. */
function cabin(roof: RGB, trim: RGB, seat: RGB): Geo {
  const g = new Geo();
  g.s = S.cloth;
  const across = 18;
  const lift = (u: number) => 0.15 * (1 - u * u) - Math.abs(u) ** 6 * 0.11;
  const along: [number, number, number][] = [[0.92, 1.67, 0.6], [0.88, 1.72, 0.625], [0.7, 1.78, 0.68], [0.2, 1.83, 0.715], [-0.3, 1.84, 0.72], [-0.8, 1.83, 0.72], [-1.15, 1.8, 0.715], [-1.32, 1.74, 0.71], [-1.41, 1.64, 0.705]];
  const rows = along.map(([z, y, w]): P3[] => Array.from({ length: across + 1 }, (_, k) => {
    const u = (k / across) * 2 - 1;
    return [u * w, y + lift(u), z];
  }));
  g.shell(rows, (r, k) => (r < 2 ? trim : k === 0 || k === across ? shade(roof, 0.85) : roof), 0.3);
  // Ribs under the cloth.
  for (const [z, y, w] of along.slice(3, 7)) g.tube(Array.from({ length: 13 }, (_, k): P3 => {
    const u = 1 - (k / 12) * 2;
    return [u * w * 1.004, y + lift(u) + 0.006, z];
  }), 0.013, 6, shade(roof, 0.8));
  // Back of the hood with a wide window, so you can see who is riding with you.
  const z = -1.412;
  for (let k = 0; k < across; k++) {
    const u0 = 1 - (k / across) * 2, u1 = 1 - ((k + 1) / across) * 2;
    const x0 = u0 * 0.7, x1 = u1 * 0.7;
    const strip = (a: number, b0: number, b1: number) => {
      g.quad([x0, a, z], [x1, a, z], [x1, b1, z], [x0, b0, z], roof);
      g.quad([x1, a, z + 0.012], [x0, a, z + 0.012], [x0, b0, z + 0.012], [x1, b1, z + 0.012], shade(roof, 0.3));
    };
    const top0 = 1.64 + lift(u0), top1 = 1.64 + lift(u1);
    if (k >= 3 && k < across - 3) strip(1.6, top0, top1);
    else strip(1.08, top0, top1);
  }
  for (const [x, y, w, h] of [[0, 1.6, 1.0, 0.035], [-0.475, 1.35, 0.035, 0.52], [0.475, 1.35, 0.035, 0.52]] as const) g.rbox(x, y, z - 0.006, w, h, 0.035, 0.012, trim);
  for (const s of [-1, 1]) {
    const a: P3 = [s * 0.705, 1.1, -1.4], b: P3 = [s * 0.705, 1.1, -0.95], c: P3 = [s * 0.715, 1.78, -0.62], d: P3 = [s * 0.7, 1.64, -1.4];
    if (s > 0) g.sheet(b, a, d, c, shade(roof, 0.9), roof);
    else g.sheet(a, b, c, d, shade(roof, 0.9), roof);
    g.tube([b, c], 0.016, 6, trim);
  }
  // Little cloth triangles along the front and sides.
  for (let k = 0; k < 11; k++) {
    const u = ((k + 0.5) / 11) * 2 - 1;
    const x = u * 0.6, y = 1.67 + lift(u);
    g.tri([x + 0.052, y, 0.925], [x - 0.052, y, 0.925], [x, y - 0.1, 0.935], [RED, GOLD, rgb("#2f8f83")][k % 3]!, true);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 14; k++) {
    const q = 0.72 - k * 0.147;
    g.tri([s * 0.722, 1.72, q + 0.06], [s * 0.722, 1.72, q - 0.06], [s * 0.73, 1.63, q], [GOLD, RED, rgb("#2b6cb8")][k % 3]!, true);
  }
  // Fairy lights along the roof edge.
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) g.as(glow(0.2), () => g.ball(s * 0.735, 1.745, 0.66 - k * 0.235, 0.022, 0.026, 0.022, rgb(["#ff5a5a", "#ffd23f", "#5ad6ff", "#8dff7a"][k % 4]!), 7));

  // Floor and padded seats.
  g.s = S.rubber;
  g.rbox(0, 0.31, 0.02, 1.26, 0.08, 1.3, 0.03, BLACK);
  g.s = S.cloth;
  g.rbox(0, 0.85, -0.7, 1.26, 0.16, 0.62, 0.07, seat);
  g.rbox(0, 0.62, -0.42, 1.24, 0.34, 0.08, 0.03, shade(seat, 0.6));
  for (let k = 0; k < 4; k++) g.rbox(-0.465 + k * 0.31, 1.07, -1.08, 0.3, 0.42, 0.14, 0.06, k % 2 ? shade(seat, 0.88) : seat);
  g.rbox(0, 0.7, 0.14, 0.56, 0.12, 0.42, 0.05, seat);
  g.rbox(0, 0.5, 0.12, 0.44, 0.32, 0.34, 0.04, BLACK);
  // Dashboard with a tiny shrine light, and marigolds across the window.
  g.as(S.wood, () => g.rbox(0, 1.1, 0.74, 1.1, 0.06, 0.2, 0.02, rgb("#6b3f2a")));
  g.as(S.brass, () => g.lathe(0.26, 1.13, 0.76, [[0.05, 0], [0.055, 0.03], [0.02, 0.05], [0.035, 0.09], [0.001, 0.12]], 10, GOLD));
  g.as(glow(0.6), () => g.ball(0.14, 1.155, 0.78, 0.014, 0.024, 0.014, rgb("#ffb04a"), 7));
  const flower = (x: number, y: number, q: number, k: number, r = 0.05) => g.blob(x, y, q, r, r, r, rgb(k % 2 ? "#ff8a1c" : "#ffc53a"), { dark: 0.7, fine: true, wob: 0.18, seed: k });
  for (let k = 0; k <= 16; k++) {
    const u = k / 16 - 0.5;
    flower(u * 1.12, 1.68 - (0.25 - u * u) * 0.46, 0.93 + (0.25 - u * u) * 0.3, k, 0.048);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) flower(s * 0.56, 1.63 - k * 0.08, 0.93, k, 0.042);
  // Garland around the back window.
  for (let k = 0; k <= 12; k++) {
    const u = k / 12 - 0.5;
    flower(u * 0.96, 1.64 + (0.25 - u * u) * 0.1, -1.44, k, 0.04);
  }
  g.as(S.plastic, () => {
    g.ball(0, 0.62, 1.5, 0.036, 0.045, 0.036, rgb("#f4e04d"), 8);
    for (let k = 0; k < 3; k++) g.tube([[-0.045 + k * 0.045, 0.58, 1.5], [-0.05 + k * 0.05, 0.47, 1.51]], [0.014, 0.005], 5, rgb("#3f8f3a"));
  });
  return g;
}
