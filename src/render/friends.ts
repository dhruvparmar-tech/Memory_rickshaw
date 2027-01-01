/** The other people of an online room: their rickshaws, and their names above them. */
import { CanvasTexture, Group, Matrix4, Sprite, SpriteMaterial, SRGBColorSpace, type Vector3 } from "three";
import type { Shown } from "../net/smooth";
import { FLAG } from "../net/protocol";
import { PAINTS } from "../save";
import { cross } from "../sim/sky/vec";
import { PLAIN_LOOK, VEHICLES, type VehicleId } from "../vehicles";
import type { Smoke } from "./movers";
import { RickshawModel } from "./rickshaw-model";
import { basis } from "./sky/road";

export interface Friend { id: number; name: string; paint: string; vehicle: string; here: boolean; at: Shown | null; /** In a derby, 0 to 100. */ health?: number }
interface Body { model: RickshawModel; tag: Sprite; key: string; name: string; lean: number }
const M = new Matrix4();

export class Friends {
  readonly group = new Group();
  private readonly bodies = new Map<number, Body>();
  /** Rickshaws nobody needs at the moment. Building one takes a while, so they are kept. */
  private readonly spare: Body[] = [];

  constructor(private readonly art: ConstructorParameters<typeof RickshawModel>[0], private readonly smoke: Smoke, private readonly low: boolean) {}

  private body(f: Friend): Body {
    let b = this.bodies.get(f.id);
    if (!b) {
      b = this.spare.pop() ?? { model: new RickshawModel(this.art, this.low, PAINTS[0]!, true), tag: new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false })), key: "", name: "", lean: 0 };
      b.model.root.matrixAutoUpdate = false;
      this.bodies.set(f.id, b);
      this.group.add(b.model.root, b.tag);
    }
    const key = `${f.paint}|${f.vehicle}`;
    if (b.key !== key) {
      b.key = key;
      b.model.setPaint(PAINTS.find((p) => p.id === f.paint) ?? PAINTS[0]!);
      b.model.dress((VEHICLES.find((v) => v.id === f.vehicle)?.id ?? "classic") as VehicleId, PLAIN_LOOK);
    }
    const text = f.here ? f.name : `${f.name} …`;
    if (b.name !== text) {
      b.name = text;
      b.tag.material.map?.dispose();
      b.tag.material.map = plate(text);
      b.tag.material.needsUpdate = true;
    }
    return b;
  }

  update(dt: number, list: readonly Friend[], night: number, eye: Vector3) {
    for (const [id, b] of this.bodies) if (!list.some((f) => f.id === id)) {
      this.bodies.delete(id);
      this.group.remove(b.model.root, b.tag);
      this.spare.push(b);
    }
    for (const f of list) {
      const b = this.body(f), q = f.at, root = b.model.root;
      const far = q ? Math.hypot(q.p[0] - eye.x, q.p[1] - eye.y, q.p[2] - eye.z) : 1e9;
      root.visible = b.tag.visible = far < (this.low ? 260 : 600);
      if (!q || !root.visible) continue;
      basis(M, { t: q.fwd, n: q.up, r: cross(q.fwd, q.up) }, q.p);
      root.matrix.copy(M);
      root.matrixWorldNeedsUpdate = true;
      const h = f.health ?? 100;
      b.model.wreck(Math.max(0, Math.min(1, (85 - h) / 85)));
      // The worse it gets, the darker the smoke.
      if (h < 60 && Math.random() < dt * (h <= 0 ? 16 : (60 - h) * 0.35)) this.smoke.emit(q.p[0] + q.fwd[0], q.p[1] + 1.1, q.p[2] + q.fwd[2], { vx: Math.random() - 0.5, vy: 1.6, vz: Math.random() - 0.5, size: 0.6, life: 1.3, grow: 2.4, color: h < 30 ? "#2b2730" : "#a8a0a0", alpha: 0.45 });
      b.lean += (Math.max(-0.3, Math.min(0.3, (-q.steer * q.speed) / 90)) - b.lean) * Math.min(1, dt * 7);
      b.model.body.rotation.z = b.lean * 0.8;
      b.model.update(dt, { forward: q.speed, steer: q.steer, braking: !!(q.flags & FLAG.brake), lean: b.lean, night, honk: false });
      // The name keeps its size on the screen until it is far away.
      const size = Math.max(0.42, Math.min(6, far * 0.042)), map = b.tag.material.map!.image as HTMLCanvasElement;
      b.tag.scale.set((size * map.width) / map.height, size, 1);
      b.tag.position.set(q.p[0] + q.up[0] * 2.6, q.p[1] + q.up[1] * 2.6 + size * 0.6, q.p[2] + q.up[2] * 2.6);
      b.tag.material.opacity = f.here ? 1 : 0.55;
      const back = (k: number, h: number) => [q.p[0] - q.fwd[0] * k + q.up[0] * h, q.p[1] - q.fwd[1] * k + q.up[1] * h, q.p[2] - q.fwd[2] * k + q.up[2] * h] as const;
      if (q.flags & FLAG.boost && Math.random() < dt * 40) this.smoke.emit(...back(1.4, 0.35), { vy: 0.5, size: 0.4, life: 0.35, grow: 0.6, color: "#ff9a3c", alpha: 0.8, glow: 2.4 });
      else if (q.flags & FLAG.slide && Math.random() < dt * 25) this.smoke.emit(...back(0.8, 0.12), { vy: 0.5, size: 0.42, life: 0.9, grow: 2.4, color: "#e9e4de", alpha: 0.28 });
    }
  }
}

function plate(text: string): CanvasTexture {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, font = '700 40px "Baloo 2", sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 44;
  c.height = 64;
  g.font = font;
  g.fillStyle = "rgb(77 11 18 / 0.86)";
  g.beginPath();
  g.roundRect(2, 2, c.width - 4, 60, 14);
  g.fill();
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = "#fff1cf";
  g.fillText(text, c.width / 2, 35);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
