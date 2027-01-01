/** Police cars with turning lights, road blocks, and the glowing places where jobs begin and end. */
import { AdditiveBlending, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial } from "three";
import type { Block, Police } from "../sim/police";
import { Geo, glow, rgb, S, type P3 } from "./geo";
import { surface, U } from "./surfaces";
import { car } from "./vehicles";

interface Unit { root: Group; lights: [MeshBasicMaterial, MeshBasicMaterial]; was: { x: number; y: number; z: number; h: number }; lean: number }
export class Patrol {
  readonly group = new Group();
  private readonly mat;
  private readonly keep;
  private readonly units: Unit[] = [];
  private readonly walls = new Map<Block, Mesh>();
  private shape: ReturnType<Geo["build"]> | null = null;
  private bulb: ReturnType<Geo["build"]> | null = null;

  constructor(low: boolean) {
    this.mat = surface({ low, tint: true, clearcoat: low ? 0 : 0.7 });
    this.keep = surface({ low, keep: true });
  }
  private unit(): Unit {
    if (!this.shape) {
      const g = car(), blue = rgb("#1b3f9a"), white = rgb("#f4f5f8"), dark = rgb("#1f1c24");
      g.s = S.paint;
      // White car, blue belt, khaki roof rack: nobody mistakes it.
      for (const s of [-1, 1]) g.rbox(s * 0.845, 0.66, 0, 0.03, 0.2, 2.7, 0.01, blue);
      g.rbox(0, 0.99, 1.35, 1.1, 0.03, 0.66, 0.01, white);
      g.rbox(0, 1.6, -0.2, 1.14, 0.06, 0.34, 0.02, dark);
      g.as(S.chrome, () => {
        for (const y of [0.5, 0.72]) g.tube([[-0.6, y, 2.02], [-0.45, y, 2.14], [0.45, y, 2.14], [0.6, y, 2.02]], 0.03, 7, rgb("#c9ccd2"));
      });
      this.shape = g.build();
      const b = new Geo();
      b.rbox(0, 1.7, -0.2, 0.46, 0.15, 0.24, 0.05, [1, 1, 1]);
      this.bulb = b.build();
    }
    const root = new Group(), body = new Mesh(this.shape, this.mat);
    body.castShadow = body.receiveShadow = true;
    const lights = [new MeshBasicMaterial(), new MeshBasicMaterial()] as [MeshBasicMaterial, MeshBasicMaterial];
    lights.forEach((m, i) => {
      const l = new Mesh(this.bulb!, m);
      l.position.x = i ? 0.3 : -0.3;
      root.add(l);
    });
    root.add(body);
    this.group.add(root);
    return { root, lights, was: { x: 0, y: -50, z: 0, h: 0 }, lean: 0 };
  }
  save(p: Police) {
    p.cops.forEach((c, i) => {
      const u = (this.units[i] ??= this.unit());
      Object.assign(u.was, { x: c.car.x, y: c.car.y, z: c.car.z, h: c.car.heading });
    });
  }
  update(dt: number, k: number, p: Police) {
    const t = U.uTime.value;
    this.units.forEach((u, i) => {
      const c = p.cops[i]?.car;
      u.root.visible = !!c;
      if (!c) return;
      const w = u.was, far = Math.hypot(c.x - w.x, c.z - w.z) > 6, f = far ? 1 : k, turn = Math.atan2(Math.sin(c.heading - w.h), Math.cos(c.heading - w.h));
      u.root.position.set(w.x + (c.x - w.x) * f, w.y + (c.y - w.y) * f, w.z + (c.z - w.z) * f);
      u.lean += (Math.max(-0.16, Math.min(0.16, (-c.yaw * c.forward) / 130)) - u.lean) * Math.min(1, dt * 7);
      u.root.rotation.set(0, w.h + turn * f, u.lean, "YXZ");
      const on = Math.sin(t * 13 + i) > 0;
      u.lights[0].color.set("#ff1f2f").multiplyScalar(on ? 7 : 0.4);
      u.lights[1].color.set("#1f5fff").multiplyScalar(on ? 0.4 : 9);
    });
    for (const [b, m] of this.walls) if (!p.blocks.includes(b)) {
      m.geometry.dispose();
      this.group.remove(m);
      this.walls.delete(b);
    }
    for (const b of p.blocks) if (!this.walls.has(b)) {
      const m = new Mesh(wall(b), this.keep);
      m.castShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
      this.walls.set(b, m);
    }
  }
}
function wall(b: Block) {
  const g = new Geo(), red = rgb("#d8232f"), white = rgb("#fff6e2"), blue = rgb("#1b3f9a");
  for (const q of b.boxes) {
    const long = b.along === "x" ? q.x1 - q.x0 : q.z1 - q.z0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, n = Math.max(1, Math.round(long / 0.8));
    g.in(cx, 0, cz, b.along === "x" ? 0 : Math.PI / 2, () => {
      g.s = S.plastic;
      for (let i = 0; i < n; i++) for (const z of [-0.7, 0.7]) {
        g.box(-long / 2 + (i + 0.5) * (long / n), 0.75, z, long / n, 0.36, 0.1, i % 2 ? white : red);
        if (i % 3 === 0) g.box(-long / 2 + (i + 0.5) * (long / n), 0, z, 0.1, 1.1, 0.1, blue);
      }
      g.as(glow(0.35), () => {
        for (let i = 0; i <= n; i += 2) g.ball(-long / 2 + i * (long / n), 1.22, 0.7, 0.09, 0.09, 0.09, i % 4 ? rgb("#2f6bff") : rgb("#ff2f3f"), 8);
      });
      g.as(S.rubber, () => {
        for (let i = 0; i < n; i++) g.lathe(-long / 2 + (i + 0.5) * (long / n), 0, 0, [[0.2, 0], [0.38, 0.04], [0.38, 0.2], [0.2, 0.24]], 10, rgb("#25222b"));
      });
    });
  }
  return g.build();
}

/** A ring of light on the ground with a beam above it. */
export class Spot {
  readonly group = new Group();
  private readonly veil: ShaderMaterial;
  private readonly fill: Mesh;
  constructor(color: string, low: boolean) {
    const g = new Geo(), c = rgb(color), f = new Geo();
    g.s = glow(0.3);
    g.tube(Array.from({ length: 41 }, (_, i): P3 => [Math.cos((i / 40) * 6.283) * 4.3, 0.1, Math.sin((i / 40) * 6.283) * 4.3]), 0.13, 6, c);
    f.s = glow(0.16);
    f.disc(0, 0, 0, 4.1, 36, c);
    this.fill = new Mesh(f.build(), surface({ low, keep: true }));
    this.fill.position.y = 0.07;
    this.veil = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { c: { value: new Color(color) }, uTime: U.uTime },
      vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 u; uniform vec3 c; uniform float uTime; void main(){ float e = 1.0 - abs(u.x - 0.5) * 2.0; gl_FragColor = vec4(c * pow(1.0 - u.y, 2.0) * (0.16 + 0.12 * sin(u.y * 22.0 - uTime * 4.0)) * smoothstep(0.0, 0.25, e), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    });
    for (let k = 0; k < 3; k++) {
      const m = new Mesh(new PlaneGeometry(8.4, 15).translate(0, 7.5, 0), this.veil);
      m.rotation.y = (k * Math.PI) / 3;
      m.renderOrder = 8;
      this.group.add(m);
    }
    this.group.add(new Mesh(g.build(), surface({ low, keep: true })), this.fill);
    this.group.visible = false;
  }
  /** `load`: how far the work in the ring is, 0 to 1. */
  show(at: { x: number; y: number; z: number } | null, load = 0) {
    this.group.visible = !!at;
    if (!at) return;
    this.group.position.set(at.x, at.y, at.z);
    this.fill.scale.setScalar(Math.max(0.001, load));
  }
}
