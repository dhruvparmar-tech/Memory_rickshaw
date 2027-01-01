/** How the rickshaw drives: quick, a bit wobbly, and happy to slide. Fixed 1/60 s steps. */
import { SPAWN, WATER_LEVEL, type GroundKind } from "./plan";
import { inTown } from "./land";
import { SEA_LEVEL, seaWave } from "./sea";
import type { Hit, World } from "./world";

export const STEP = 1 / 60;

export const TUNE = {
  topSpeed: 20,
  boostSpeed: 29,
  reverseSpeed: 7,
  engine: 13,
  brake: 26,
  coast: 2.6,
  grip: 10,
  driftGrip: 1.9,
  /** Tightest turning circle, in metres. */
  turnRadius: 4.6,
  maxYaw: 2.35,
  topSpeedYaw: 1.45,
  driftYaw: 1.4,
  /** Seconds of drifting for a small and a big boost. */
  charge: [0.75, 1.7] as const,
  boostTime: [0.7, 1.35] as const,
} as const;

export interface DriveInput {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (brake / reverse) to 1 (go). */
  throttle: number;
  drift: boolean;
}

export type DriveEvent =
  | { type: "hit"; force: number; x: number; z: number }
  | { type: "land"; force: number }
  | { type: "jump" }
  | { type: "boost"; level: 1 | 2 }
  | { type: "charge"; level: 1 | 2 }
  | { type: "splash" }
  | { type: "pad" };

/** Every memory has its own rules: the sea floats, toy town bounces. */
export interface Rules { sea: boolean; gravity: number; bounce: number; pads: readonly { x: number; z: number; r: number }[]; /** How hard the pads throw. */ lift?: number; /** Less than 1 is slippery. */ grip?: number }
/** A racing engine. Rides always use the ordinary one: all numbers 1. */
export interface Tune { top: number; power: number; grip: number; brake: number; /** Softer springs: less speed lost on grass and dirt, 0 to 1. */ spring: number }
export const ORDINARY: Readonly<Tune> = { top: 1, power: 1, grip: 1, brake: 1, spring: 0 };
export const STREET: Rules = { sea: false, gravity: 24, bounce: 1.25, pads: [] };

const BODY: readonly { at: number; r: number }[] = [
  { at: 0.95, r: 0.72 },
  { at: 0, r: 0.9 },
  { at: -0.8, r: 0.88 },
];

export class Rickshaw {
  x: number = SPAWN.x;
  y = 0;
  z: number = SPAWN.z;
  heading: number = SPAWN.heading;
  vx = 0;
  vy = 0;
  vz = 0;
  yaw = 0;
  steer = 0;
  grounded = true;
  drifting = false;
  driftSide = 0;
  driftTime = 0;
  boost = 0;
  ground: GroundKind = "road";
  /** Forward speed and sideways slide, refreshed every step. */
  forward = 0;
  slide = 0;
  airTime = 0;
  events: DriveEvent[] = [];
  rules: Rules = STREET;
  tune: Tune = { ...ORDINARY };
  /** Game time, for the waves. */
  time = 0;
  floating = false;
  /** Last safe place on dry land, for falling in the lake or getting stuck. */
  safe = { x: SPAWN.x as number, z: SPAWN.z as number, heading: SPAWN.heading as number };
  private safeTimer = 0;
  /** Counts down after touching a wall. */
  private contact = 0;
  private readonly hit: Hit = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };

  constructor(private readonly world: World) {}

  get driftLevel(): 0 | 1 | 2 {
    return this.driftTime >= TUNE.charge[1] ? 2 : this.driftTime >= TUNE.charge[0] ? 1 : 0;
  }

  place(x: number, z: number, heading: number) {
    this.x = x;
    this.z = z;
    this.y = this.world.groundHeight(x, z, 0.5);
    this.heading = heading;
    this.vx = this.vy = this.vz = this.yaw = this.steer = this.forward = this.slide = 0;
    this.drifting = false;
    this.driftTime = this.boost = this.airTime = 0;
    this.grounded = true;
  }

  /** Stand on the flyover instead of under it. */
  lift() {
    this.y = this.world.groundHeight(this.x, this.z, 9);
  }
  /** A push from a turbo gate. */
  turbo(seconds: number) {
    this.boost = Math.max(this.boost, seconds);
  }

  recover() {
    this.place(this.safe.x, this.safe.z, this.safe.heading);
  }

  step(input: DriveInput) {
    const dt = STEP;
    this.time += dt;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    // Forward is (sin, cos); right is (-cos, sin).
    let f = this.vx * sin + this.vz * cos;
    let r = -this.vx * cos + this.vz * sin;

    const steerRate = Math.abs(input.steer) > Math.abs(this.steer) ? 9 : 13;
    this.steer += (input.steer - this.steer) * Math.min(1, steerRate * dt);

    this.updateDrift(input, f);
    this.boost = Math.max(0, this.boost - dt);

    if (this.grounded) {
      const slow = !this.floating && (this.ground === "grass" || this.ground === "dirt") ? 0.8 + 0.18 * this.tune.spring : 1;
      const top = (this.boost > 0 ? TUNE.boostSpeed : TUNE.topSpeed) * slow * this.tune.top;
      if (this.boost > 0 && f < top) f = Math.min(top, f + 30 * dt);
      else if (input.throttle > 0.02) {
        // Not "f < 0": after a bump, rounding can leave a speed of -0.0000001 and GO would do nothing.
        if (f < -0.05) f = Math.min(0, f + TUNE.brake * dt);
        else if (f < top) f = Math.min(top, f + TUNE.engine * this.tune.power * input.throttle * (1 - (f / top) ** 2 * 0.75) * dt);
      } else if (input.throttle < -0.02) {
        if (f > 0.05) f = Math.max(0, f + TUNE.brake * this.tune.brake * (1 - 0.22 * this.world.wet) * input.throttle * dt);
        else f = Math.max(-TUNE.reverseSpeed, f + 9 * input.throttle * dt);
      } else f = toward(f, 0, TUNE.coast * dt);
      if (f > top) f = Math.max(top, f - 9 * dt);

      // Sideways grip. Part of the slide turns into forward speed so corners don't kill the fun.
      const before = Math.abs(r);
      r *= Math.exp(-(this.drifting ? TUNE.driftGrip : TUNE.grip) * (this.floating ? 0.42 : (this.rules.grip ?? 1) * (1 - 0.3 * this.world.wet)) * this.tune.grip * dt);
      if (f > 1) f = Math.min(Math.max(f, top), f + (before - Math.abs(r)) * (this.drifting ? 0.78 : 0.3));
    }

    // Turning: limited by the turning circle when slow, and calmer at high speed.
    const speed = Math.abs(f);
    const quick = Math.min(1, speed / TUNE.topSpeed);
    let limit = Math.min(speed / TUNE.turnRadius, TUNE.maxYaw + (TUNE.topSpeedYaw - TUNE.maxYaw) * quick);
    // Pressed against a wall: let the player steer free on the spot instead of getting stuck.
    this.contact = Math.max(0, this.contact - dt);
    let way = Math.sign(f || 1);
    if (this.contact > 0 && Math.abs(input.throttle) > 0.1) {
      limit = Math.max(limit, 2.6);
      // Bouncing off the wall flips the speed back and forth; the pedal says which way we mean to go.
      if (speed < 2) way = Math.sign(input.throttle);
    }
    let want = -this.steer * limit * way;
    if (this.drifting) {
      // While sliding, steering opens or tightens the slide instead of ending it.
      const into = this.steer * this.driftSide;
      want = -this.driftSide * limit * TUNE.driftYaw * (0.62 + 0.42 * into);
    }
    this.yaw += (want - this.yaw) * Math.min(1, (this.grounded ? 11 : 2.5) * dt);
    this.heading = wrap(this.heading + this.yaw * dt);

    // Speed stays in the world direction it had; only grip bends it to the new heading.
    this.vx = f * sin - r * cos;
    this.vz = f * cos + r * sin;

    this.moveVertical(dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide();

    const s2 = Math.sin(this.heading);
    const c2 = Math.cos(this.heading);
    this.forward = this.vx * s2 + this.vz * c2;
    this.slide = -this.vx * c2 + this.vz * s2;
    this.ground = this.world.groundKind(this.x, this.z, this.y);

    if (this.rules.sea && this.x > 236) {
      this.x = 236;
      this.vx = Math.min(0, this.vx);
    }
    if (this.y < WATER_LEVEL + 0.25) {
      this.events.push({ type: "splash" });
      this.recover();
    }
    this.rememberSafePlace(dt);
  }

  /** Bounce off something that moves (traffic, a cow). */
  shove(nx: number, nz: number, depth: number, vx: number, vz: number, bounce: number): number {
    this.x += nx * depth;
    this.z += nz * depth;
    const into = (this.vx - vx) * nx + (this.vz - vz) * nz;
    if (into >= 0) return 0;
    this.vx -= nx * into * (1 + bounce);
    this.vz -= nz * into * (1 + bounce);
    return -into;
  }

  static circles(x: number, z: number, heading: number): { x: number; z: number; r: number }[] {
    return BODY.map((c) => ({ x: x + Math.sin(heading) * c.at, z: z + Math.cos(heading) * c.at, r: c.r }));
  }

  private updateDrift(input: DriveInput, f: number) {
    if (this.drifting) {
      const keep = input.drift && f > 5 && (this.grounded || this.airTime < 0.6);
      if (keep) {
        const before = this.driftLevel;
        if (this.grounded) this.driftTime += STEP * (0.75 + 0.5 * Math.max(0, this.steer * this.driftSide));
        const now = this.driftLevel;
        if (now > before) this.events.push({ type: "charge", level: now as 1 | 2 });
        return;
      }
      const level = this.driftLevel;
      this.drifting = false;
      this.driftTime = 0;
      if (level > 0 && f > 4) {
        this.boost = TUNE.boostTime[level === 2 ? 1 : 0]!;
        this.events.push({ type: "boost", level: level as 1 | 2 });
      }
    } else if (input.drift && this.grounded && f > 7 && Math.abs(input.steer) > 0.25) {
      this.drifting = true;
      this.driftSide = Math.sign(input.steer);
      this.driftTime = 0;
    }
  }

  private moveVertical(dt: number) {
    const nx = this.x + this.vx * dt;
    const nz = this.z + this.vz * dt;
    let g = this.world.groundHeight(nx, nz, this.y);
    this.floating = false;
    if (this.rules.sea) {
      const water = SEA_LEVEL + seaWave(nx, nz, this.time) - 0.3;
      if (water > g) {
        g = water;
        this.floating = true;
      }
    }
    if (this.grounded) for (const p of this.rules.pads) if (Math.hypot(nx - p.x, nz - p.z) < p.r && this.y < 1) {
      this.vy = this.rules.lift ?? 12.6;
      this.grounded = false;
      this.y += 0.2;
      this.airTime = 0.01;
      this.events.push({ type: "pad" });
      break;
    }
    this.vy -= this.rules.gravity * dt;
    const y = this.y + this.vy * dt;
    if (y <= g || (this.grounded && y - g < (this.floating ? 0.35 : 0.13))) {
      if (!this.grounded) {
        const force = Math.max(0, -this.vy);
        if (force > 2) this.events.push({ type: "land", force });
      }
      // Remember how fast the slope lifts us, so a ramp throws the rickshaw into the air.
      this.vy = clamp((g - this.y) / dt, -14, 9.5);
      if (this.floating) this.vy = 0;
      else if (Math.abs(g - this.y) < 0.12 && this.world.groundHeight(nx + this.vx * dt, nz + this.vz * dt, g) === g) this.vy = 0;
      this.y = g;
      this.grounded = true;
      this.airTime = 0;
    } else {
      if (this.grounded && this.vy > 2) this.events.push({ type: "jump" });
      this.y = y;
      this.grounded = false;
      this.airTime += dt;
    }
  }

  private collide() {
    for (const c of BODY) {
      const ox = Math.sin(this.heading) * c.at;
      const oz = Math.cos(this.heading) * c.at;
      const h = this.world.resolve(this.x + ox, this.z + oz, c.r, this.y, this.hit);
      if (!h.hit) continue;
      this.contact = 0.3;
      this.x = h.x - ox;
      this.z = h.z - oz;
      const into = this.vx * h.nx + this.vz * h.nz;
      if (into >= 0) continue;
      this.vx -= h.nx * into * this.rules.bounce;
      this.vz -= h.nz * into * this.rules.bounce;
      this.vx *= 0.985;
      this.vz *= 0.985;
      if (-into > 2.5) this.events.push({ type: "hit", force: -into, x: h.x - h.nx * c.r, z: h.z - h.nz * c.r });
      // Turn the nose along the wall, so scraping past a corner never traps the player.
      const sin = Math.sin(this.heading);
      const cos = Math.cos(this.heading);
      const facing = -(sin * h.nx + cos * h.nz);
      if (c.at > 0 && facing > 0.05 && facing < 0.93) {
        const side = Math.sign(h.nx * cos - h.nz * sin) || 1;
        this.heading = wrap(this.heading + side * Math.min(0.09, 0.02 + -into * 0.008));
      }
    }
  }

  private rememberSafePlace(dt: number) {
    this.safeTimer += dt;
    if (this.safeTimer < 1 || !this.grounded) return;
    if (this.world.land && !inTown(this.x, this.z)) {
      // Outside the city every road is a good place to come back to.
      if (!this.world.land.road(this.x, this.z)) return;
      this.safeTimer = 0;
      this.safe = { x: this.x, z: this.z, heading: this.heading };
      return;
    }
    if (this.y > 0.2 || this.y < -0.01) return;
    if (this.world.blockAt(this.x, this.z) || this.x > 196) return;
    this.safeTimer = 0;
    this.safe = { x: this.x, z: this.z, heading: this.heading };
  }
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
