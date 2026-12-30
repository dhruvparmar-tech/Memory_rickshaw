/** The camera: follows behind, swings out in a drift, and never hides inside a building. */
import { PerspectiveCamera, Vector3 } from "three";
import { wrap, type Rickshaw } from "../sim/rickshaw";
import type { World } from "../sim/world";

export class Chase {
  readonly camera = new PerspectiveCamera(62, 1, 0.3, 1600);
  private yaw = 0;
  private y = 0;
  private reach = 1;
  private shake = 0;
  private fov = 62;
  private readonly look = new Vector3();
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private readonly world: World) {}

  snap(p: Rickshaw) {
    this.yaw = p.heading;
    this.y = p.y;
    this.reach = 1;
  }
  kick(amount: number) {
    if (!this.calm) this.shake = Math.min(0.5, this.shake + amount);
  }
  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  follow(dt: number, p: { x: number; y: number; z: number; heading: number }, s: { forward: number; slide: number; boost: number; grounded: boolean }) {
    const speed = Math.abs(s.forward);
    const tall = this.camera.aspect < 1;
    // Look a little towards where we are really going, not only where the nose points.
    const drift = s.forward > 3 ? Math.atan2(s.slide, s.forward) : 0;
    const goal = p.heading - drift * 0.55;
    this.yaw = wrap(this.yaw + wrap(goal - this.yaw) * (1 - Math.exp(-6.5 * dt)));
    this.y += (p.y - this.y) * (1 - Math.exp(-(s.grounded ? 9 : 5) * dt));

    const back = (tall ? 7.6 : 5.9) + Math.min(speed, 29) * 0.075;
    const up = (tall ? 3.7 : 2.75) + Math.min(speed, 29) * 0.02;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const cx = p.x - sin * back, cz = p.z - cos * back, cy = this.y + up;
    const free = this.world.sight(p.x, this.y + 1.7, p.z, cx, cy, cz, 0.45);
    const reach = Math.max(0.3, free);
    // Come closer at once when a wall is in the way, ease back out afterwards.
    this.reach = reach < this.reach ? this.reach + (reach - this.reach) * (1 - Math.exp(-22 * dt)) : this.reach + (reach - this.reach) * (1 - Math.exp(-3 * dt));
    const r = this.reach;
    this.shake *= Math.exp(-7 * dt);
    const j = () => (Math.random() - 0.5) * this.shake;
    this.filming = false;
    this.camera.position.set(p.x + (cx - p.x) * r + j(), cy + (1 - r) * 0.9 + j(), p.z + (cz - p.z) * r + j());
    this.look.set(p.x + sin * 4.2, this.y + 1.25, p.z + cos * 4.2);
    this.camera.lookAt(this.look);

    const fov = (tall ? 72 : 60) + (this.calm ? 0 : Math.min(speed, 20) * 0.45 + (s.boost > 0 ? 9 : 0));
    this.fov += (fov - this.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.02) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Slow opening view: the painted back of the rickshaw with the clock tower behind it. */
  title(time: number, p: { x: number; y: number; z: number }) {
    const tall = this.camera.aspect < 1;
    const a = 0.93 + Math.sin(time * 0.16) * (this.calm ? 0 : 0.1);
    const d = tall ? 8.2 : 6.1;
    this.camera.position.set(p.x - Math.sin(a) * d, p.y + 1.55 + Math.sin(time * 0.23) * 0.12, p.z - Math.cos(a) * d);
    // Keep the rickshaw to the right on wide screens, low on tall ones, so the title has room.
    const side = tall ? 0 : 2.3;
    this.look.set(p.x - Math.cos(a) * -side, p.y + (tall ? 3.1 : 2.35), p.z + Math.sin(a) * -side);
    this.aim(tall ? 66 : 52);
  }

  /** Turning view for the garage, with room for the shelf. */
  showroom(time: number, p: { x: number; y: number; z: number; heading: number }) {
    const tall = this.camera.aspect < 1;
    const a = p.heading + 2.6 + (this.calm ? 0.5 : time * 0.32);
    const d = tall ? 9 : 6.6;
    this.camera.position.set(p.x + Math.sin(a) * d, p.y + 2.1, p.z + Math.cos(a) * d);
    const side = tall ? 0 : 1.9;
    this.look.set(p.x + Math.cos(a) * side, p.y + (tall ? -1.7 : 0.95), p.z - Math.sin(a) * side);
    this.aim(tall ? 58 : 46);
  }

  /**
   * The rickshaw from the front, while someone gets in or out, or when a ride is finished.
   * Like in a film, the picture cuts to a fixed place on the road side and then moves in slowly.
   */
  scene(dt: number, p: { x: number; y: number; z: number; heading: number }, side: number) {
    const tall = this.camera.aspect < 1;
    this.sceneTime = this.filming ? this.sceneTime + dt : 0;
    this.filming = true;
    const slow = this.calm ? 0 : Math.min(1, this.sceneTime / 9);
    const a = p.heading + side * (1 - slow * 0.35);
    const d = (tall ? 8.6 : 6.9) - slow * 0.9;
    const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, y = p.y + 2.3;
    // Stay clear of walls and of the cloth shades in front of the shops.
    const free = Math.max(0.45, this.world.sight(p.x, p.y + 1.6, p.z, x, y, z, 1.75));
    this.camera.position.set(p.x + (x - p.x) * free, y, p.z + (z - p.z) * free);
    this.look.set(p.x, p.y + (tall ? 0.5 : 0.95), p.z);
    this.aim(tall ? 62 : 52);
    this.yaw = p.heading;
    this.y = p.y;
    this.reach = 1;
  }
  private filming = false;
  private sceneTime = 0;

  private aim(fov: number) {
    this.camera.lookAt(this.look);
    this.camera.fov = this.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
