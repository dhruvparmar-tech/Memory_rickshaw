/**
 * How the rickshaw drives in the sky: on roads that loop and stand up like walls, and through the air in between.
 * On a road it follows the surface exactly, so it can never fall through or shake itself to pieces. In the air it is free:
 * it turns, flips and rolls, and how it comes down decides if that was a stunt or a crash. The city has its own driving
 * (rickshaw.ts), which this file does not touch.
 */
import { clamp, STEP, type DriveInput } from "../rickshaw";
import { GRAVITY, type SkyWorld, type Under } from "./track";
import { add, cross, dot, flat, len, mul, sub, turn, unit, type V3 } from "./vec";

export const SKY = {
  topSpeed: 38,
  nitroSpeed: 53,
  reverseSpeed: 9,
  engine: 21,
  brake: 36,
  coast: 3,
  grip: 9,
  driftGrip: 2,
  turnRadius: 5,
  maxYaw: 2.3,
  topSpeedYaw: 1.2,
  /** Holds the wheels on the road over small crests and at the top of a loop. */
  glue: 8,
  /** Full tank of nitro, in seconds, and how fast it fills again. */
  nitro: 2.6,
  refill: 0.16,
} as const;

/** What the vehicle and the workshop change. All 1 (and `spring` 0) for the Classic without parts. */
export interface SkyTune { top: number; power: number; grip: number; brake: number; /** Softer springs forgive worse landings, 0 to 1. */ spring: number; nitro: number; /** How quickly it turns in the air. */ air: number }
export const PLAIN: Readonly<SkyTune> = { top: 1, power: 1, grip: 1, brake: 1, spring: 0, nitro: 1, air: 1 };

export interface SkyInput extends DriveInput { nitro: boolean }

export interface Landing {
  /** Speed into the road. */
  force: number;
  /** 1: wheels flat on the road. */
  flat: number;
  /** 1: nose exactly where you were going. */
  straight: number;
  air: number;
  distance: number;
  /** Turns in radians since the take-off: + is a front flip, a roll to the right, a spin to the right. */
  flip: number;
  roll: number;
  spin: number;
}
export type SkyEvent =
  | { type: "hit"; force: number; at: V3 }
  | { type: "jump"; speed: number }
  | { type: "land"; landing: Landing; perfect: boolean }
  | { type: "crash"; force: number }
  | { type: "pad" }
  | { type: "charge"; level: 1 | 2 }
  | { type: "drift"; level: 1 | 2 }
  | { type: "empty" };

const DRIFT = [0.8, 1.8] as const;
/** Height of the body's middle over the wheels, and from the middle to its side. */
const MIDDLE = 0.85, SIDE = 0.85;

export class Rig {
  p: V3 = [0, 0, 0];
  v: V3 = [0, 0, 0];
  /** Nose and roof direction, always at a right angle. */
  fwd: V3 = [0, 0, 1];
  up: V3 = [0, 1, 0];
  steer = 0;
  yaw = 0;
  grounded = true;
  road: Under | null = null;
  forward = 0;
  slide = 0;
  drifting = false;
  driftSide = 0;
  driftTime = 0;
  /** Turbo from arrows on the road: seconds left, and the speed it gives. */
  turbo = 0;
  turboSpeed = 0;
  /** Nitro in the tank, 0 to 1. */
  tank = 1;
  burning = false;
  private dry = false;
  airTime = 0;
  /** Seconds left of a tumble after a bad landing. */
  crashed = 0;
  /** Turning speed in the air. */
  spin = { flip: 0, roll: 0, yaw: 0 };
  turned = { flip: 0, roll: 0, yaw: 0 };
  private from: V3 = [0, 0, 0];
  /** The pedal was already down at the take-off: that is driving, not a wish for a front flip. */
  private old = { go: false, back: false };
  private straighten = 0;
  tune: SkyTune = { ...PLAIN };
  events: SkyEvent[] = [];

  /** `size`: 1 is the ordinary rickshaw. A giant one is wider, turns in bigger circles and needs more time for everything. */
  constructor(readonly world: SkyWorld, readonly size = 1) {}

  place(f: { p: V3; t: V3; n: V3 }, speed = 0) {
    this.p = f.p;
    this.up = f.n;
    this.fwd = f.t;
    this.v = mul(f.t, speed);
    this.forward = speed;
    this.slide = this.yaw = this.steer = this.airTime = this.crashed = this.turbo = this.driftTime = this.straighten = 0;
    this.drifting = this.burning = false;
    this.grounded = true;
    this.spin = { flip: 0, roll: 0, yaw: 0 };
    this.turned = { flip: 0, roll: 0, yaw: 0 };
    this.road = this.world.under(f.p, 1, 1);
  }
  get speed() {
    return len(this.v);
  }
  get right(): V3 {
    return cross(this.fwd, this.up);
  }
  get middle(): V3 {
    return add(this.p, this.up, MIDDLE * this.size);
  }
  get driftLevel(): 0 | 1 | 2 {
    return this.driftTime >= DRIFT[1] ? 2 : this.driftTime >= DRIFT[0] ? 1 : 0;
  }
  get driftCharge() {
    return Math.min(1, this.driftTime / DRIFT[1]);
  }
  /** Fill the tank: for stunts, drifts and close calls. */
  refuel(k: number) {
    this.tank = Math.min(1, this.tank + k);
  }
  arrows(speed: number, hold: number) {
    this.turbo = hold;
    this.turboSpeed = speed;
    this.events.push({ type: "pad" });
  }
  /** Pushed by something solid that moves. Returns how hard it was. */
  knock(n: V3, depth: number, speed: V3): number {
    this.p = add(this.p, n, depth);
    const into = dot(sub(this.v, speed), n);
    if (into >= 0) return 0;
    this.v = add(this.v, n, -into * 1.35);
    this.turbo = 0;
    return -into;
  }

  /** Thrown into the air by somebody else. */
  toss(up: V3, roll: number) {
    this.v = add(this.v, up);
    if (!this.grounded) return;
    this.leave(0);
    this.events.pop();
    this.p = add(this.p, this.up, 0.05);
    this.spin.roll = roll;
  }

  step(input: SkyInput) {
    const dt = STEP;
    this.crashed = Math.max(0, this.crashed - dt);
    if (this.crashed > 0) input = { steer: 0, throttle: 0, drift: false, nitro: false };
    this.steer += (input.steer - this.steer) * Math.min(1, (Math.abs(input.steer) > Math.abs(this.steer) ? 9 : 13) * dt);
    this.turbo = Math.max(0, this.turbo - dt);
    this.burn(input, dt);
    if (this.grounded) this.drive(input, dt);
    else this.fly(input, dt);
    this.forward = dot(this.v, this.fwd);
    this.slide = dot(this.v, this.right);
  }

  /** Holding the key burns the tank. When it is empty you must let go first. */
  private burn(input: SkyInput, dt: number) {
    if (!input.nitro) this.dry = false;
    this.burning = input.nitro && !this.dry && this.tank > 0 && this.forward > -1;
    if (this.burning) {
      this.tank = Math.max(0, this.tank - dt / (SKY.nitro * this.tune.nitro));
      if (!this.tank) {
        this.dry = true;
        this.events.push({ type: "empty" });
      }
    } else if (!input.nitro) this.tank = Math.min(1, this.tank + SKY.refill * dt);
  }

  private drive(input: SkyInput, dt: number) {
    const q = this.road ?? this.world.under(this.p, 1.2, 1.2);
    if (!q) return this.leave(dt);
    let n = q.n;
    this.fwd = unit(flat(this.fwd, n), q.t);
    let r = cross(this.fwd, n);
    let f = dot(this.v, this.fwd), side = dot(this.v, r);
    this.updateDrift(input, f);

    const t = this.tune, top = SKY.topSpeed * t.top;
    const fast = this.burning ? SKY.nitroSpeed * (0.5 + 0.5 * t.top) : top;
    const goal = this.turbo > 0 ? Math.max(this.turboSpeed, fast) : fast;
    if ((this.turbo > 0 || this.burning) && input.throttle > -0.5) {
      if (f < goal) f = Math.min(goal, f + (this.turbo > 0 ? 75 : 34) * dt);
    } else if (input.throttle > 0.02) {
      if (f < -0.05) f = Math.min(0, f + SKY.brake * t.brake * dt);
      else if (f < top) f = Math.min(top, f + SKY.engine * t.power * input.throttle * (1 - (f / top) ** 2 * 0.72) * dt);
    } else if (input.throttle < -0.02) {
      if (f > 0.05) f = Math.max(0, f + SKY.brake * t.brake * input.throttle * dt);
      else f = Math.max(-SKY.reverseSpeed, f + 12 * input.throttle * dt);
    } else f = f > 0 ? Math.max(0, f - SKY.coast * dt) : Math.min(0, f + SKY.coast * dt);
    if (f > goal) f = Math.max(goal, f - 7 * dt);
    // The handbrake on its own just slows you down.
    if (input.drift && !this.drifting && f > 0) f *= Math.exp(-1.1 * dt);

    // The slope pulls, but the engine is strong; tyres hold on a banked road as long as you keep moving.
    const pull = flat([0, -GRAVITY, 0], n), steep = n[1] < 0.75, hold = clamp((Math.abs(f) - 9) / 8, 0, 1);
    f += dot(pull, this.fwd) * (this.turbo > 0 ? 0 : 0.5) * dt;
    side += dot(pull, r) * (steep ? 1 - 0.9 * hold : 0.12 * (1 - hold)) * dt;

    const before = Math.abs(side);
    side *= Math.exp(-(this.drifting ? SKY.driftGrip : SKY.grip) * t.grip * dt);
    if (f > 1) f = Math.min(Math.max(f, goal), f + (before - Math.abs(side)) * (this.drifting ? 0.8 : 0.3));

    const speed = Math.abs(f), quick = Math.min(1, speed / SKY.topSpeed);
    const limit = Math.min(speed / (SKY.turnRadius * (0.45 + 0.55 * this.size)), (SKY.maxYaw + (SKY.topSpeedYaw - SKY.maxYaw) * quick) * (0.7 + 0.3 * t.grip) / (1 + 0.18 * (this.size - 1)));
    let want = this.steer * limit * Math.sign(f || 1);
    if (this.drifting) want = this.driftSide * limit * 1.35 * (0.62 + 0.42 * this.steer * this.driftSide);
    this.yaw += (want - this.yaw) * Math.min(1, 11 * dt);
    this.v = add(mul(this.fwd, f), r, side);
    this.fwd = unit(turn(this.fwd, n, -this.yaw * dt));
    if (this.straighten > 0) {
      // After a crooked landing the nose swings round to where we are going.
      this.straighten -= dt;
      const way = unit(flat(this.v, n), this.fwd);
      this.fwd = unit(add(this.fwd, add(way, this.fwd, -1), Math.min(1, 9 * dt)), this.fwd);
      this.fwd = unit(flat(this.fwd, n));
    }

    // Does the road still carry us? In a loop speed presses us on; over a crest it lifts us off.
    const along = dot(this.v, q.t);
    const need = q.bend * along * along, free = -GRAVITY * n[1];
    const glue = n[1] < 0.3 ? (Math.abs(f) > 12 ? SKY.glue * 1.6 : 0) : SKY.glue;
    if (free > need + glue) return this.leave(dt);

    const carried = this.world.speedOf(q.ribbon);
    const next = add(this.p, carried ? add(this.v, carried) : this.v, dt);
    const u = this.world.under(next, 0.9, 0.9);
    if (!u) return this.leave(dt);
    const v0 = len(this.v);
    n = u.n;
    this.p = add(next, n, -u.h);
    this.v = mul(unit(flat(this.v, n), this.fwd), v0);
    if (v0 < 1e-6) this.v = [0, 0, 0];
    this.fwd = unit(flat(this.fwd, n), u.t);
    this.up = unit(add(this.up, sub(n, this.up), Math.min(1, 22 * dt)), n);
    this.fwd = unit(flat(this.fwd, this.up), u.t);
    r = cross(this.fwd, n);
    this.road = u;
    this.walls(u);
    this.airTime = 0;
  }

  /** Barriers at the edge, and the sides of kicker ramps. */
  private walls(u: Under) {
    const body = SIDE * this.size, room = u.w - body, side = Math.sign(u.u) || 1;
    if (Math.abs(u.u) > room && (side > 0 ? u.railR : u.railL) && !this.world.open(add(u === this.road ? this.p : this.p, u.r, side * 1.6), u.ribbon)) this.scrape(mul(u.r, -side), Math.abs(u.u) - room);
    const rib = this.world.layout.ribbons[u.ribbon]!;
    if (rib.box) {
      const nose = body * 1.5;
      if (u.s < nose) this.scrape(u.t, nose - u.s);
      else if (u.s > rib.length - nose) this.scrape(mul(u.t, -1), u.s - rib.length + nose);
    }
    this.world.near(this.p, (q) => {
      if (!this.world.layout.ribbons[q.ribbon]!.solid || q.ribbon === u.ribbon || q.h > -0.8 * this.size || q.h < -6 * this.size || Math.abs(q.u) > q.w + body - 0.15) return;
      const s = Math.sign(q.u) || 1;
      this.scrape(mul(q.r, s), q.w + body - 0.15 - Math.abs(q.u));
    });
  }
  private scrape(n: V3, depth: number) {
    this.p = add(this.p, n, depth);
    const into = dot(this.v, n);
    if (into >= 0) return;
    this.v = mul(add(this.v, n, -into * 1.15), 0.992);
    const facing = -dot(this.fwd, n);
    // Turn the nose along the wall, like in the city.
    if (facing > 0.02) this.fwd = unit(add(this.fwd, n, Math.min(facing, 0.05 + -into * 0.01)));
    if (-into > 3) this.events.push({ type: "hit", force: -into, at: add(add(this.p, n, -0.9 * this.size), this.up, 0.5) });
  }

  private leave(dt: number) {
    this.grounded = false;
    this.road = null;
    this.airTime = 0;
    this.from = this.p;
    this.spin = { flip: 0, roll: 0, yaw: this.yaw * 0.4 };
    this.turned = { flip: 0, roll: 0, yaw: 0 };
    this.old = { go: true, back: true };
    this.events.push({ type: "jump", speed: len(this.v) });
    this.move(dt);
  }

  private fly(input: SkyInput, dt: number) {
    const t = this.tune, s = this.spin;
    if (input.throttle < 0.02) this.old.go = false;
    if (input.throttle > -0.02) this.old.back = false;
    if (this.drifting && !input.drift) this.drifting = false;
    const tip = input.throttle > 0.02 && !this.old.go ? 1 : input.throttle < -0.02 && !this.old.back ? -1 : 0;
    const roll = input.drift ? this.steer : 0, yaw = input.drift ? 0 : this.steer;
    const settled = this.airTime > 0.12;
    const upright = this.up[1];
    const chase = (now: number, want: number) => now + (want - now) * Math.min(1, 7 * t.air * dt);
    if (settled && tip) s.flip = chase(s.flip, tip * 5.3 * t.air);
    // Past half way without a key: the turn finishes by itself, and then the rickshaw levels out.
    else if (upright < 0.1 && Math.abs(s.flip) > 0.9) s.flip = chase(s.flip, Math.sign(s.flip) * 4.6);
    else s.flip *= Math.exp(-6 * dt);
    if (settled && Math.abs(roll) > 0.2) s.roll = chase(s.roll, roll * 6 * t.air);
    else if (upright < 0.1 && Math.abs(s.roll) > 0.9) s.roll = chase(s.roll, Math.sign(s.roll) * 4.8);
    else s.roll *= Math.exp(-6 * dt);
    s.yaw = Math.abs(yaw) > 0.1 ? chase(s.yaw, yaw * 1.5) : s.yaw * Math.exp(-4 * dt);

    const r = this.right;
    this.fwd = turn(this.fwd, r, -s.flip * dt);
    this.up = turn(this.up, r, -s.flip * dt);
    this.up = turn(this.up, this.fwd, s.roll * dt);
    this.fwd = turn(this.fwd, this.up, -s.yaw * dt);
    this.turned.flip += s.flip * dt;
    this.turned.roll += s.roll * dt;
    this.turned.yaw += s.yaw * dt;

    const turning = upright < 0.1 && (Math.abs(s.flip) > 0.9 || Math.abs(s.roll) > 0.9);
    if (!tip && Math.abs(roll) < 0.2 && !turning && upright > -0.35 && this.airTime > 0.1) {
      // Hands off: the nose follows the flight, so the wheels come down first.
      const way = unit(this.v, this.fwd), level = unit(flat([0, 1, 0], way), this.up);
      const k = Math.min(1, 3.4 * dt);
      this.up = unit(add(this.up, sub(level, this.up), k));
      const head = Math.abs(yaw) > 0.1 ? unit(add(this.fwd, [0, way[1] - this.fwd[1], 0])) : way;
      if (dot(head, this.fwd) > -0.2) this.fwd = unit(add(this.fwd, sub(head, this.fwd), k * 0.8));
    }
    this.fwd = unit(this.fwd);
    this.up = unit(flat(this.up, this.fwd));

    // A little steering in the air, and nitro still pushes.
    const across = unit(cross(this.v, [0, 1, 0]), this.right);
    // A roll goes straight on: the trick must not push you past the landing.
    if (!input.drift) this.v = add(this.v, across, this.steer * 7 * t.air * dt);
    if (this.burning) this.v = add(this.v, unit(flat(this.v, [0, 1, 0])), 7 * dt);
    this.airTime += dt;
    this.move(dt);
  }

  private move(dt: number) {
    const was = this.p;
    // What the platform below did in this step counts as its own movement, not ours.
    this.v = [this.v[0], Math.max(-62, this.v[1] - GRAVITY * dt), this.v[2]];
    this.p = add(this.p, this.v, dt);
    let down: Under | null = null;
    const bump: Under[] = [];
    this.world.near(this.p, (q) => {
      const before = q.h - dot(sub(this.p, was), q.n), into = dot(this.v, q.n);
      if (Math.abs(q.u) <= q.w + 0.45) {
        if (into < 0 && before > -0.25 && q.h <= 0.02) {
          if (!down || q.h < down.h) down = q;
        } else if (into > 0 && q.h > -2.1 && q.h < -0.2 && before < q.h && !this.world.layout.ribbons[q.ribbon]!.solid) bump.push(q);
      }
    });
    if (down) return this.land(down);
    for (const q of bump) {
      // Head against the road above.
      const into = dot(this.v, q.n);
      this.v = add(this.v, q.n, -into * 1.3);
      this.p = add(this.p, q.n, -2.1 - q.h);
      if (into > 3) this.events.push({ type: "hit", force: into, at: add(this.p, q.n, 2) });
    }
    this.world.near(this.p, (q) => {
      // Flying low over the edge: the barrier still stops you.
      if (q.h < 0 || q.h > 0.9 || Math.abs(Math.abs(q.u) - q.w) > 0.85) return;
      const s = Math.sign(q.u), inside = Math.abs(q.u) < q.w;
      if (!(s > 0 ? q.railR : q.railL)) return;
      this.scrape(mul(q.r, inside ? -s : s), inside ? Math.abs(q.u) - q.w + 0.85 : q.w + 0.85 - Math.abs(q.u));
    });
  }

  private land(q: Under) {
    const n = q.n, force = Math.max(0, -dot(this.v, n)), level = dot(this.up, n);
    const way = flat(this.v, n), speed = len(way), nose = unit(flat(this.fwd, n), q.t);
    const straight = speed > 4 ? dot(nose, unit(way)) : 1;
    const landing: Landing = { force, flat: level, straight, air: this.airTime, distance: Math.hypot(this.p[0] - this.from[0], this.p[2] - this.from[2]), flip: this.turned.flip, roll: this.turned.roll, spin: this.turned.yaw };
    this.p = add(this.p, n, -q.h);
    this.grounded = true;
    this.road = q;
    this.fwd = nose;
    this.v = way;
    const limit = Math.cos((52 + 16 * this.tune.spring) * (Math.PI / 180));
    if (level < limit || force > 44 + 12 * this.tune.spring) {
      this.crashed = 1.15;
      this.v = mul(way, 0.3);
      this.turbo = 0;
      this.drifting = false;
      this.straighten = 0.9;
      this.up = level > 0 ? this.up : unit(add(this.up, n, 1.02 - level));
      this.events.push({ type: "crash", force });
    } else {
      if (straight < 0.94) this.straighten = 0.5;
      // A kerb is not a landing.
      if (landing.air > 0.22) this.events.push({ type: "land", landing, perfect: level > 0.93 && straight > 0.95 });
    }
    this.up = unit(flat(this.up, this.fwd), n);
    this.airTime = 0;
  }

  private updateDrift(input: SkyInput, f: number) {
    if (this.drifting) {
      if (input.drift && f > 7) {
        const before = this.driftLevel;
        this.driftTime += STEP * (0.75 + 0.5 * Math.max(0, this.steer * this.driftSide));
        const now = this.driftLevel;
        if (now > before) this.events.push({ type: "charge", level: now as 1 | 2 });
        return;
      }
      const level = this.driftLevel;
      this.drifting = false;
      this.driftTime = 0;
      if (level > 0 && f > 6) {
        this.turbo = [0.7, 1.2][level - 1]!;
        this.turboSpeed = SKY.nitroSpeed * 0.92;
        this.refuel(level * 0.12);
        this.events.push({ type: "drift", level: level as 1 | 2 });
      }
    } else if (input.drift && f > 9 && Math.abs(input.steer) > 0.25) {
      this.drifting = true;
      this.driftSide = Math.sign(input.steer);
      this.driftTime = 0;
    }
  }
}
