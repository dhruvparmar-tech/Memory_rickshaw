/** What each passenger leaves behind in your city, for good. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, Points, ShaderMaterial, type Texture } from "three";
import { BLOCK_HEIGHT, CHOWK, WATER_LEVEL } from "../sim/plan";
import type { StoryId } from "../sim/rides";
import { Geo, glow, rgb, S, type P3 } from "./geo";
import { surface, U, WORLD, type WorldId } from "./surfaces";
import { elephant, rocket } from "./vehicles";
import { flags, GULAL, ROCKET, searchlights } from "./worlds";

/** Where the captain's lighthouse stands. It is solid. */
export const LIGHTHOUSE = { x: 204.6, z: 22, r: 1.7 } as const;

const HEAPS = { x: -22, z: 14, r: 1.7 } as const;
const MACHINE = { x: 22, z: 14, r: 1.1 } as const;
const CALF = { x: -10, z: 150, r: 1.2 } as const;
/** Souvenirs you can bump into. */
export const SOLID: Partial<Record<StoryId, { x: number; z: number; r: number }>> = { captain: LIGHTHOUSE, gulabo: HEAPS, zoya: MACHINE, devaki: CALF, meera: ROCKET };

export class Souvenirs {
  readonly group = new Group();
  private readonly parts: Record<StoryId, Group>;
  private readonly duck: Mesh;
  private readonly calf: Mesh;
  private readonly moving: ((t: number, dt: number, p: { x: number; z: number; heading: number; speed: number }) => void)[] = [];

  constructor(dot: Texture, scale: { value: number }, low: boolean) {
    const mat = surface({ clearcoat: 0.6, low });
    const pos: number[] = [], tone: number[] = [];
    const bulbs = ["#ff5a4a", "#ffd23f", "#4adfff", "#7dff6a", "#ff7ae0"].map((c) => rgb(c, 2.2));
    // Fairy lights from the clock tower to the four lamps around it.
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) for (let k = 0; k <= 26; k++) {
      const u = k / 26, c = bulbs[k % 5]!;
      pos.push(CHOWK.x + sx * (2.6 + u * 12.4), 12.2 - u * 7.6 - Math.sin(u * Math.PI) * 1.7, CHOWK.z + sz * (2.6 + u * 12.4));
      tone.push(c[0], c[1], c[2]);
    }
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * 6.283;
      pos.push(CHOWK.x + Math.sin(a) * 4.02, BLOCK_HEIGHT + 0.86, CHOWK.z + Math.cos(a) * 4.02);
      tone.push(3, 1.3, 0.35);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("tone", new BufferAttribute(new Float32Array(tone), 3));
    const lights = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { dot: { value: dot }, scale, uTime: U.uTime },
      vertexShader: "attribute vec3 tone; varying vec3 c; uniform float scale, uTime; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(0.5 * scale / max(0.1, -v.z), 3.0, 60.0); c = tone * (0.8 + 0.2 * sin(uTime * 4.0 + position.x * 9.0)); }",
      fragmentShader: "varying vec3 c; uniform sampler2D dot; void main(){ float a = texture2D(dot, gl_PointCoord).a; gl_FragColor = vec4(c * a * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    }));
    lights.renderOrder = 11;

    const h = new Geo();
    const red = rgb("#d8232f"), white = rgb("#fff6e6"), dark = rgb("#26303a");
    h.s = S.stone;
    h.lathe(0, 0, 0, [[1.7, 0], [1.7, 0.4], [1.45, 0.5]], 20, rgb("#cbb79a"));
    h.s = S.paint;
    for (let k = 0; k < 6; k++) h.lathe(0, 0.5 + k * 1.15, 0, [[1.35 - k * 0.1, 0], [1.25 - k * 0.1, 1.15]], 22, k % 2 ? white : red);
    h.lathe(0, 7.4, 0, [[0.7, 0], [1.15, 0.12], [1.15, 0.24], [0.62, 0.26]], 20, dark);
    h.as(glow(0.6), () => h.lathe(0, 7.66, 0, [[0.52, 0], [0.52, 0.95]], 14, rgb("#ffe9a0")));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283;
      h.tube([[Math.sin(a) * 0.62, 7.66, Math.cos(a) * 0.62], [Math.sin(a) * 0.62, 8.65, Math.cos(a) * 0.62]], 0.035, 5, dark);
      h.tube([[Math.sin(a) * 1.08, 7.62, Math.cos(a) * 1.08], [Math.sin(a) * 1.08, 8.0, Math.cos(a) * 1.08]], 0.022, 5, white);
    }
    h.tube(Array.from({ length: 21 }, (_, i): P3 => [Math.sin((i / 20) * 6.283) * 1.08, 8.0, Math.cos((i / 20) * 6.283) * 1.08]), 0.025, 5, white);
    h.lathe(0, 8.6, 0, [[0.8, 0], [0.72, 0.2], [0.35, 0.62], [0.1, 0.8], [0.12, 0.92], [0.001, 1.05]], 18, red);
    h.as(S.wood, () => h.rbox(0, 1.35, 1.3, 0.75, 1.55, 0.12, 0.05, rgb("#2b6cb8")));
    const house = new Mesh(h.build(), mat);
    house.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
    house.rotation.y = -Math.PI / 2;

    const d = new Geo();
    d.s = S.plastic;
    const y = rgb("#ffd21f");
    d.ball(0, 1.1, -0.1, 1.25, 1.0, 1.7, y, 26);
    d.ball(0, 1.65, -1.6, 0.5, 0.42, 0.7, y, 14);
    d.ball(0, 2.75, 0.85, 0.86, 0.84, 0.84, y, 24);
    d.lathe(0, 2.55, 1.6, [[0.001, -0.06], [0.42, -0.02], [0.4, 0.1], [0.001, 0.2]], 16, rgb("#ff7a1c"), 1, 0.95);
    for (const s of [-1, 1]) {
      d.ball(s * 1.12, 1.25, -0.25, 0.3, 0.55, 1.0, rgb("#ffc000"), 16);
      d.as(S.paint, () => {
        d.ball(s * 0.42, 3.0, 1.52, 0.13, 0.17, 0.08, rgb("#211e26"), 10);
        d.ball(s * 0.39, 3.06, 1.59, 0.04, 0.05, 0.03, white, 6);
      });
    }
    this.duck = new Mesh(d.build(), mat);
    this.duck.scale.setScalar(1.9);

    const l = new Geo();
    l.s = glow(0.09);
    for (let i = 0; i < 14; i++) l.in(222 + ((i * 37) % 90), 9 + ((i * 13) % 22), -110 + ((i * 53) % 220), i, () => {
      l.lathe(0, 0, 0, [[0.42, 0], [0.6, 0.35], [0.66, 0.85], [0.55, 1.35], [0.2, 1.55], [0.001, 1.58]], 10, (r) => rgb("#ff9a3c", 1.8 - r * 0.28));
    }, 1.3);
    const lanterns = new Mesh(l.build(), mat);

    // Gulabo: a table with plates of colour.
    const c = new Geo();
    c.as(S.wood, () => {
      c.cyl(0, 0, 0, 0.9, 0.7, 0.5, 18, rgb("#8a5a35"));
      c.cyl(0, 0.5, 0, 1.65, 1.65, 0.1, 26, rgb("#a3222c"));
    });
    for (let k = 0; k < 7; k++) c.in(k ? Math.sin(k * 1.0472) * 1.05 : 0, k ? 0.6 : 0.72, k ? Math.cos(k * 1.0472) * 1.05 : 0, 0, () => {
      c.as(S.brass, () => c.lathe(0, 0, 0, [[0.2, 0], [0.5, 0.05], [0.54, 0.14], [0.48, 0.1]], 16, rgb("#ffc93a")));
      c.as(S.cloth, () => c.lathe(0, 0.08, 0, [[0.47, 0], [0.34, 0.2], [0.16, 0.48], [0.001, 0.66]], 16, rgb(GULAL[(k + 5) % 6]!)));
    });
    const heaps = new Mesh(c.build(), mat);
    heaps.position.set(HEAPS.x, BLOCK_HEIGHT, HEAPS.z);

    // Pemba: prayer flags from the clock tower to the lamps around it, and between them.
    const f = new Geo();
    for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as const) f.in(CHOWK.x, 5.0, CHOWK.z, 0, () => {
      flags(f, [a[0] * 15, 0, a[1] * 15], [b[0] * 15, 0, b[1] * 15], 1.0);
      flags(f, [a[0] * 2.6, 10.6, a[1] * 2.6], [a[0] * 15, 0, a[1] * 15], 1.4);
    });
    const string = new Mesh(f.build(), mat);

    // Zoya: an arcade machine with a shining screen.
    const q = new Geo();
    const pink = rgb("#ff2f9a"), night = rgb("#2b2450"), teal = rgb("#22e0ff");
    q.s = S.plastic;
    q.rbox(0, 0.62, 0, 1.25, 1.24, 1.0, 0.05, night);
    q.rbox(0, 1.72, -0.16, 1.25, 1.1, 0.68, 0.05, night);
    q.rbox(0, 2.42, -0.04, 1.3, 0.42, 0.92, 0.06, pink);
    for (const s of [-1, 1]) q.rbox(s * 0.63, 1.3, -0.05, 0.05, 2.6, 0.98, 0.02, pink);
    q.rbox(0, 1.27, 0.3, 1.18, 0.09, 0.58, 0.03, rgb("#3a3370"));
    q.as(glow(0.09), () => {
      q.panel(-0.5, 0.5, 1.4, 2.1, 0.19, rgb("#1a3f8f"));
      ["#......#", "##....##", "########", "#o####o#", "###oo###", ".######."].forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && q.box((x - 3.5) * 0.085, 1.94 - y * 0.085, 0.195, 0.078, 0.078, 0.012, rgb("#ffe04a"))));
      for (let k = 0; k < 7; k++) q.box(-0.45 + k * 0.15, 2.37, 0.43, 0.1, 0.1, 0.02, k % 2 ? teal : rgb("#ffe04a"));
    });
    q.tube([[-0.3, 1.3, 0.36], [-0.3, 1.5, 0.36]], 0.025, 7, rgb("#dfe2e8"));
    q.ball(-0.3, 1.53, 0.36, 0.065, 0.065, 0.065, rgb("#e0263a"), 10);
    for (let k = 0; k < 3; k++) q.ball(0.06 + k * 0.17, 1.33, 0.38 - (k % 2) * 0.09, 0.055, 0.03, 0.055, rgb(["#ffd21f", "#43d17a", "#e0263a"][k]!), 10);
    const machine = new Mesh(q.build(), mat);
    machine.position.set(MACHINE.x, BLOCK_HEIGHT, MACHINE.z);
    machine.rotation.y = Math.atan2(CHOWK.x - MACHINE.x, CHOWK.z - MACHINE.z);

    this.calf = new Mesh(elephant(true, rgb("#f08a1c")).build(), mat);
    this.calf.scale.setScalar(0.66);
    const ship = new Mesh(rocket().build(), mat);
    ship.position.set(ROCKET.x, BLOCK_HEIGHT, ROCKET.z);
    ship.rotation.y = Math.PI / 2;
    const beams = searchlights({ moving: this.moving }, [[66, 16, -24, 0], [90, 14, -22, 0], [96, 12, 20, 0]], 0.32);
    beams.visible = false;
    this.group.add(beams);

    const wrap = (o: Mesh | Points) => {
      const q = new Group();
      o.castShadow = o !== lights && o !== lanterns;
      q.add(o);
      q.visible = false;
      this.group.add(q);
      return q;
    };
    this.parts = { dadi: wrap(lights), captain: wrap(house), chintu: wrap(this.duck), gulabo: wrap(heaps), pemba: wrap(string), zoya: wrap(machine), devaki: wrap(this.calf), rosie: beams, meera: wrap(ship), baba: wrap(lanterns) };
  }

  show(done: readonly StoryId[]) {
    this.done = done;
    for (const id of Object.keys(this.parts) as StoryId[]) this.parts[id].visible = done.includes(id);
  }
  private done: readonly StoryId[] = [];
  update(t: number, world: WorldId) {
    // The moon has its own rocket on the same spot.
    this.parts.meera.visible = world !== WORLD.moon && this.done.includes("meera");
    if (this.parts.rosie.visible) for (const f of this.moving) f(t, 0, { x: 0, z: 0, heading: 0, speed: 0 });
    // He walks in a small circle, and lifts his feet when he is happy.
    this.calf.position.set(CALF.x + Math.sin(t * 0.25) * 0.8, BLOCK_HEIGHT + Math.abs(Math.sin(t * 2.6)) * 0.07, CALF.z + Math.cos(t * 0.25) * 0.8);
    this.calf.rotation.set(0, t * 0.25 + Math.PI / 2, Math.sin(t * 2.6) * 0.05);
    this.duck.position.set(228, WATER_LEVEL - 0.35 + Math.sin(t * 0.9) * 0.12, 34);
    this.duck.rotation.set(Math.sin(t * 0.8) * 0.04, -1.9 + Math.sin(t * 0.13) * 0.7, Math.sin(t * 0.7) * 0.06);
    this.parts.baba.position.y = Math.sin(t * 0.35) * 0.9;
  }
}
