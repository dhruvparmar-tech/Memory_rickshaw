/** The camera: follows behind, swings out in a drift, and never hides inside a building. */
import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { wrap, type Rickshaw } from "../sim/rickshaw";
import type { Rig } from "../sim/sky/rig";
import type { SkyWorld } from "../sim/sky/track";
import { add, cross, flat, sub, unit, type V3 } from "../sim/sky/vec";
import { inTown } from "../sim/land";
import type { World } from "../sim/world";

const HALF_TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class Chase {
  readonly camera = new PerspectiveCamera(62, 1, 0.3, 1600);
  private yaw = 0;
  private y = 0;
  private reach = 1;
  private shake = 0;
  private fov = 62;
  private readonly look = new Vector3();
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  calm = this.still;
  /** From the settings: how far behind, compared with normal. */
  away = 1;
  /** In the sky "up" and "forward" follow the road. */
  private up: V3 = [0, 1, 0];
  private ahead: V3 = [0, 0, 1];
  private lifted = 0;
  private turning = 2.4;
  private readonly eye = { at: new Vector3(), q: new Quaternion() };
  private first = false;
  /** A change of view glides from the old place to the new one. */
  private readonly glide = { t: 1, at: new Vector3(), q: new Quaternion(), fov: 60 };
  private readonly place = new Vector3();
  private readonly turned = new Quaternion();

  constructor(private readonly world: World) {}

  snap(p: Rickshaw) {
    this.yaw = p.heading;
    this.y = p.y;
    this.reach = 1;
  }
  set shaking(on: boolean) {
    this.calm = this.still || !on;
  }
  /** Start of a glide to another view. The old place moves along with the rickshaw. */
  switch(from: { x: number; y: number; z: number }) {
    const g = this.glide, c = this.camera;
    g.t = 0;
    g.at.set(c.position.x - from.x, c.position.y - from.y, c.position.z - from.z);
    g.q.copy(c.quaternion);
    g.fov = c.fov;
  }
  private gliding(dt: number, p: { x: number; y: number; z: number }) {
    const g = this.glide;
    if (g.t >= 1) return;
    g.t = Math.min(1, g.t + dt / 0.55);
    const k = g.t * g.t * (3 - 2 * g.t), c = this.camera;
    c.position.lerpVectors(this.look.set(p.x + g.at.x, p.y + g.at.y, p.z + g.at.z), this.place.copy(c.position), k);
    c.quaternion.slerpQuaternions(g.q, this.turned.copy(c.quaternion), k);
    c.fov = g.fov + (this.fov - g.fov) * k;
    c.updateProjectionMatrix();
  }
  /** Near and far edge of the picture: very near in the driver's seat, very far in the sky. */
  private range(near: number, far: number) {
    const c = this.camera;
    if (c.near === near && c.far === far) return;
    c.near = near;
    c.far = far;
    c.updateProjectionMatrix();
  }
  kick(amount: number) {
    if (!this.calm) this.shake = Math.min(0.5, this.shake + amount);
  }
  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * From the driver's seat. `seat` is a point inside the rickshaw, so the view leans and bounces with it, a little softer.
   */
  drive(dt: number, seat: Object3D, p: { x: number; y: number; z: number; heading: number }, s: { speed: number; rush: boolean; steer: number }, sky = false) {
    seat.updateWorldMatrix(true, false);
    const e = this.eye, c = this.camera;
    seat.getWorldPosition(e.at);
    seat.getWorldQuaternion(this.turned).multiply(HALF_TURN);
    if (!this.first) e.q.copy(this.turned);
    this.first = true;
    e.q.slerp(this.turned, ease(this.calm ? 30 : 17, dt));
    this.range(0.07, sky ? 7000 : 1600);
    this.shake *= Math.exp(-7 * dt);
    const j = () => (Math.random() - 0.5) * this.shake * 0.28;
    c.position.set(e.at.x + j(), e.at.y + j(), e.at.z + j());
    c.quaternion.copy(e.q);
    // Look a little into the bend.
    c.rotateY(-s.steer * 0.07);
    this.fov += ((c.aspect < 1 ? 86 : 72) + (this.calm ? 0 : Math.min(s.speed, 50) * 0.2 + (s.rush ? 7 : 0)) - this.fov) * ease(5, dt);
    c.fov = this.fov;
    c.updateProjectionMatrix();
    this.yaw = p.heading;
    this.y = p.y;
    this.reach = 1;
    this.filming = false;
    this.gliding(dt, p);
  }

  /** Put the sky camera behind the rickshaw at once. */
  skySnap(r: Rig) {
    this.up = r.up;
    this.ahead = r.fwd;
    this.lifted = 0;
    this.glide.t = 1;
  }
  /** Behind the rickshaw on roads that loop. In the air it looks where you fly, however often you turn over. */
  /** `hem`: keeps the camera inside the walls of an arena. */
  sky(dt: number, at: V3, r: Rig, world: SkyWorld, hem: ((p: V3) => V3) | null = null) {
    const c = this.camera, tall = c.aspect < 1, speed = Math.min(60, r.speed), way = unit(r.v, r.fwd);
    const goal = r.grounded ? unit(add(r.fwd, way, r.forward > 6 ? 0.9 : 0)) : way;
    const up: V3 = r.grounded && r.road ? r.road.n : [0, 1, 0];
    this.up = unit(add(this.up, sub(up, this.up), ease(r.grounded ? 6.5 : 2.6, dt)), up);
    this.ahead = unit(add(this.ahead, sub(goal, this.ahead), ease(r.grounded ? 7.5 : 4, dt)), goal);
    const f = unit(flat(this.ahead, this.up), this.ahead);
    this.lifted += (Math.min(1.6, r.grounded ? 0 : r.airTime) - this.lifted) * ease(r.grounded ? 3 : 1.6, dt);
    const big = 0.12 + 0.88 * r.size, back = ((tall ? 8 : 6.4) + speed * 0.055 + this.lifted * 3) * this.away * big, high = ((tall ? 3.9 : 2.9) + speed * 0.012 + this.lifted * 0.9) * big;
    let p = add(add(at, this.ahead, -back), this.up, high);
    // Stay out of other roads: come up through them, or duck below.
    world.near(p, (q) => {
      if (Math.abs(q.u) > q.w + 0.6 || q.h > 0.9 || q.h < -3.2) return;
      p = add(p, q.n, q.h > -1.2 ? 0.9 - q.h : -3.2 - q.h);
    });
    if (hem) {
      const q = hem(p);
      // Closer means higher, so the rickshaw does not hide everything.
      p = add(q, [0, 1, 0], Math.min(2.5, Math.hypot(q[0] - p[0], q[2] - p[2]) * 0.4));
    }
    this.shake *= Math.exp(-6 * dt);
    const rumble = this.calm ? 0 : Math.max(0, speed - 40) * 0.0016, j = () => (Math.random() - 0.5) * (this.shake + rumble);
    this.range(0.3, 7000);
    this.first = this.filming = false;
    c.position.set(p[0] + j(), p[1] + j(), p[2] + j());
    c.up.set(...this.up);
    c.lookAt(this.look.set(...add(add(at, f, 5 * big), this.up, (1.2 - this.lifted * 0.5) * big)));
    c.up.set(0, 1, 0);
    // The picture leans a little into a bend.
    if (!this.calm && r.grounded) c.rotateZ(-r.yaw * 0.022);
    this.fov += ((tall ? 74 : 60) + (this.calm ? 0 : speed * 0.3 + (r.burning || r.turbo > 0 ? 8 : 0)) - this.fov) * ease(4.5, dt);
    c.fov = this.fov;
    c.updateProjectionMatrix();
    this.gliding(dt, { x: at[0], y: at[1], z: at[2] });
  }
  /** Before a start the camera flies once around the rickshaw and stops behind it. `k` goes from 0 to 1. */
  intro(k: number, at: V3, fwd: V3, up: V3, far = 7000, size = 1) {
    const q = 1 - (1 - Math.max(0, Math.min(1, k))) ** 3, a = (1 - q) * 2.5, d = (15 - 8 * q) * size, r = cross(fwd, up), c = this.camera;
    const p = add(add(add(at, fwd, -Math.cos(a) * d), r, Math.sin(a) * d), up, (5.4 - 2.3 * q) * size);
    this.range(0.3, far);
    c.position.set(...p);
    c.up.set(...up);
    c.lookAt(this.look.set(...add(add(at, fwd, 5 * q * size), up, 1.2 * size)));
    c.up.set(0, 1, 0);
    c.fov = this.fov = c.aspect < 1 ? 74 : 60;
    c.updateProjectionMatrix();
    this.up = up;
    this.ahead = fwd;
    this.yaw = Math.atan2(fwd[0], fwd[2]);
    this.y = at[1];
    this.reach = 1;
  }
  /** Turns slowly around a finished run. */
  around(dt: number, at: V3, size = 1) {
    this.turning += dt * (this.calm ? 0 : 0.24);
    const c = this.camera, d = (c.aspect < 1 ? 12 : 10.5) * size;
    this.range(0.3, 7000);
    c.position.set(at[0] + Math.sin(this.turning) * d, at[1] + 3.1 * size, at[2] + Math.cos(this.turning) * d);
    c.lookAt(this.look.set(at[0], at[1] + (c.aspect < 1 ? -2.4 : -1.9) * size, at[2]));
    c.fov = this.fov = 56;
    c.updateProjectionMatrix();
    this.first = false;
  }
  /** In front of the workshop wall, with room for the shelf. */
  workshop(time: number, p: { x: number; y: number; z: number }) {
    const c = this.camera, tall = c.aspect < 1, sway = this.calm ? 0 : Math.sin(time * 0.25) * 0.35;
    this.aim(tall ? 62 : 46);
    c.position.set(p.x + sway, p.y + (tall ? 2.6 : 1.75), p.z + (tall ? 8.8 : 7.2));
    c.lookAt(this.look.set(p.x + (tall ? 0 : 1.75), p.y + (tall ? -1.5 : 1.15), p.z));
  }

  follow(dt: number, p: { x: number; y: number; z: number; heading: number }, s: { forward: number; slide: number; boost: number; grounded: boolean }) {
    const speed = Math.abs(s.forward);
    const tall = this.camera.aspect < 1;
    // Look a little towards where we are really going, not only where the nose points.
    const drift = s.forward > 3 ? Math.atan2(s.slide, s.forward) : 0;
    const goal = p.heading - drift * 0.55;
    this.yaw = wrap(this.yaw + wrap(goal - this.yaw) * (1 - Math.exp(-6.5 * dt)));
    this.y += (p.y - this.y) * (1 - Math.exp(-(s.grounded ? 9 : 5) * dt));

    this.range(0.3, 1600);
    this.first = false;
    const back = ((tall ? 7.6 : 5.9) + Math.min(speed, 29) * 0.075) * this.away;
    const up = (tall ? 3.7 : 2.75) + Math.min(speed, 29) * 0.02;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const cx = p.x - sin * back, cz = p.z - cos * back, cy = this.y + up;
    const free = this.world.sight(p.x, this.y + 1.7, p.z, cx, cy, cz, 0.45);
    const reach = Math.max(0.3, free);
    // Come closer at once when a wall is in the way, ease back out afterwards.
    this.reach = reach < this.reach ? this.reach + (reach - this.reach) * (1 - Math.exp(-22 * dt)) : this.reach + (reach - this.reach) * (1 - Math.exp(-3 * dt));
    const r = this.reach;
    // On a hillside the land behind us may be higher than the camera.
    const land = this.world.land, px = p.x + (cx - p.x) * r, pz = p.z + (cz - p.z) * r, lift = land && !inTown(px, pz) ? Math.max(0, land.height(px, pz) + 1.3 - cy) : 0;
    this.shake *= Math.exp(-7 * dt);
    const j = () => (Math.random() - 0.5) * this.shake;
    this.filming = false;
    this.camera.position.set(p.x + (cx - p.x) * r + j(), cy + lift + (1 - r) * 0.9 + j(), p.z + (cz - p.z) * r + j());
    this.look.set(p.x + sin * 4.2, this.y + 1.25, p.z + cos * 4.2);
    this.camera.lookAt(this.look);

    const fov = (tall ? 72 : 60) + (this.calm ? 0 : Math.min(speed, 20) * 0.45 + (s.boost > 0 ? 9 : 0));
    this.fov += (fov - this.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.02) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
    this.gliding(dt, p);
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
    this.range(0.3, 1600);
    this.first = false;
    this.glide.t = 1;
    this.camera.lookAt(this.look);
    this.camera.fov = this.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
