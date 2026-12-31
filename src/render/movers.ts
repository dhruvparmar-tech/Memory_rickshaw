/** Everything that moves and comes in numbers: traffic, cows, people, pigeons, things to knock over, dust and sparks. */
import { AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Object3D, OneFactor, OneMinusSrcAlphaFactor, Points, Quaternion, ShaderMaterial, Vector3, type MeshStandardMaterial, type Texture } from "three";
import type { PropKind, PropSpot } from "../sim/plan";
import { Rng } from "../sim/rng";
import { seaWave } from "../sim/sea";
import { VEHICLES, type Traffic, type VehicleKind } from "../sim/traffic";
import type { World } from "../sim/world";
import { Geo, mix, rgb, S, shade, type RGB } from "./geo";
import { Crowd } from "./people";
import { surface, U, WORLD } from "./surfaces";
import { auto, bus, car, deer, elephant, ferry, monster, rover, rowBoat, saucer, sailBoat, scooter, toyBus, toyCar, toyDuck, toyTrain, truck } from "./vehicles";

const BLACK = rgb("#26222b");
const PAINT: RGB = [1, 1, 1];
const TINTS: Record<VehicleKind, string[]> = {
  car: ["#f4efe2", "#b3202c", "#2f6fb8", "#e5a93c", "#2f8f83", "#5c6b78", "#f4efe2", "#1f1c24"],
  auto: ["#1f7a4d", "#1f7a4d", "#26222b", "#1f7a4d", "#2b6cb8", "#1f7a4d", "#26222b", "#1f7a4d"],
  scooter: ["#d8334a", "#4ea6a0", "#f0a51e", "#f4efe2", "#2b6cb8", "#7b3fa0", "#26222b", "#86a650"],
  bus: ["#c4232f", "#2b6cb8", "#c4232f", "#2f8f83", "#c4232f", "#2b6cb8", "#2f8f83", "#c4232f"],
  truck: ["#e8642c", "#f0a51e", "#2f8f83", "#c23b3b", "#e8642c", "#2b6cb8", "#f0a51e", "#c23b3b"],
};
const TOY = ["#ff4d4d", "#ffb800", "#2bb3ff", "#43d17a", "#ff7ac8", "#8f6bff", "#ff8a2b", "#19c7c1"];

const obj = new Object3D();
const col = new Color();
type Set = "today" | "diwali" | "ocean" | "toys" | "arcade" | "jungle" | "moon";
const SHAPES: Record<Set, Partial<Record<VehicleKind, () => Geo>>> = {
  today: { car: () => car(), auto, scooter, bus, truck },
  diwali: { car: () => car(true) },
  ocean: { car: rowBoat, auto: rowBoat, scooter: () => sailBoat(), bus: ferry, truck: () => sailBoat(true) },
  toys: { car: toyCar, auto: toyCar, scooter: toyDuck, bus: toyBus, truck: toyTrain },
  arcade: { car: () => monster(0), auto: () => monster(1), scooter: () => monster(2, 0.6), bus: () => monster(0, 1.7), truck: () => monster(1, 1.5) },
  jungle: { car: () => elephant(), auto: () => elephant(), scooter: deer, bus: () => elephant(), truck: () => elephant() },
  moon: { car: () => rover(), auto: () => rover(0.85), scooter: () => saucer(0.65), bus: () => saucer(1.9), truck: () => rover(1.5) },
};
/** Which vehicles each memory brings. The others keep today's cars, in their own paint. */
const SET: Partial<Record<number, Set>> = { [WORLD.diwali]: "diwali", [WORLD.ocean]: "ocean", [WORLD.toys]: "toys", [WORLD.arcade]: "arcade", [WORLD.jungle]: "jungle", [WORLD.cinema]: "diwali", [WORLD.moon]: "moon" };
/** Elephants come in the size of the vehicle they replace. */
const HERD: Record<VehicleKind, number> = { car: 0.85, auto: 0.7, scooter: 1, bus: 1.45, truck: 1.25 };

/** Is this spot inside the memory right now? */
export function inMemory(x: number, z: number): boolean {
  const w = U.uWipe.value;
  if (view.side === 2) return true;
  const inside = w.w > 0 && Math.hypot(x - w.x, z - w.y) < w.z - 1;
  return view.side === 1 ? !inside : inside;
}
/** For whom `inMemory` answers: 0 the world inside the wave, 1 the world outside that is being left, 2 something both have. */
export const view = { side: 0 };
/** Which world is this place in? */
export function worldAt(x: number, z: number): number {
  return inMemory(x, z) ? U.uWipe.value.w : U.uFrom.value;
}

/** Copies of one model. Only the ones you can see are sent to the graphics card. */
class Herd {
  readonly mesh: InstancedMesh;
  private n = 0;
  constructor(g: Geo, m: MeshStandardMaterial, max: number) {
    this.mesh = many(g, m, max);
    this.mesh.setColorAt(0, col.set("#fff"));
  }
  begin() {
    this.n = 0;
  }
  add(x: number, y: number, z: number, heading: number, scale: number, pitch: number, roll: number, color: string) {
    place(this.mesh, this.n, x, y, z, heading, scale, pitch, roll);
    this.mesh.setColorAt(this.n++, col.set(color));
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

export interface Eye { x: number; z: number; dx: number; dz: number; far: number }
const sees = (e: Eye, x: number, z: number, far: number) => {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  return d < 26 || (d < far && dx * e.dx + dz * e.dz > d * 0.3);
};

export class Movers {
  readonly group = new Group();
  private readonly fleet = new Map<string, Herd>();
  /** Per vehicle: which set it shows, and how far it has popped into view. */
  private readonly shown: { set: Set; pop: number }[] = [];
  private readonly cows: Herd;
  private readonly crowd: Crowd;
  readonly props: Props;
  readonly pigeons: Pigeons;
  readonly puffs: Puffs;
  readonly smoke: Smoke;

  constructor(private readonly traffic: Traffic, spots: PropSpot[], world: World, dot: Texture, low: boolean) {
    const shiny = surface({ tint: true, clearcoat: low ? 0 : 0.7, low });
    const mat = surface({ tint: true, low });
    for (const set of Object.keys(SHAPES) as Set[]) for (const kind of Object.keys(TINTS) as VehicleKind[]) {
      const make = SHAPES[set][kind], count = traffic.vehicles.filter((v) => v.kind === kind).length;
      if (!make || !count) continue;
      const h = new Herd(make(), shiny, count);
      this.fleet.set(set + kind, h);
      this.group.add(h.mesh);
    }
    traffic.vehicles.forEach(() => this.shown.push({ set: "today", pop: 1 }));
    this.cows = new Herd(cow(), mat, traffic.cows.length);
    this.crowd = new Crowd(traffic.people.length, ["#fbf4e4", "#d8334a", "#f0a51e", "#2f8f83", "#7b3fa0", "#2b6cb8", "#e6589b", "#7fb0c9"], low);
    this.props = new Props(spots, world, mat);
    this.pigeons = new Pigeons(mat);
    this.puffs = new Puffs(mat);
    this.smoke = new Smoke(dot, low ? 260 : 700);
    this.group.add(this.pigeons.group, this.cows.mesh, this.crowd.group, this.props.group, this.puffs.mesh, this.smoke.points);
  }

  update(time: number, dt: number, eye: Eye) {
    const w = U.uWipe.value;
    const active = w.w > 0 && w.z > 0;
    const seaAt = (x: number, z: number) => active && worldAt(x, z) === WORLD.ocean;
    const water = U.uWater.value;
    for (const h of this.fleet.values()) h.begin();
    this.traffic.vehicles.forEach((v, n) => {
      const s = this.shown[n]!;
      let want: Set = active ? (SET[worldAt(v.x, v.z)] ?? "today") : "today";
      if (!SHAPES[want][v.kind]) want = "today";
      if (want !== s.set) {
        s.set = want;
        s.pop = 0;
      }
      s.pop = Math.min(1, s.pop + dt * 2.2);
      if (!sees(eye, v.x, v.z, eye.far)) return;
      const u = s.pop - 1, k = Math.max(0.0001, 1 + 2.7 * u * u * u + 1.7 * u * u);
      const lean = -(v.ox * Math.cos(v.heading) - v.oz * Math.sin(v.heading)) * 0.12;
      const h = this.fleet.get(s.set + v.kind)!;
      const color = s.set === "toys" || s.set === "arcade" || s.set === "jungle" ? TOY[(v.tint + n) % 8]! : s.set === "diwali" ? "#1f1c24" : TINTS[v.kind][v.tint]!;
      if (s.set === "ocean") {
        const y = water + seaWave(v.x, v.z, time);
        const big = VEHICLES[v.kind].length * 0.3;
        const f = seaWave(v.x + Math.sin(v.heading) * big, v.z + Math.cos(v.heading) * big, time), b = seaWave(v.x - Math.sin(v.heading) * big, v.z - Math.cos(v.heading) * big, time);
        h.add(v.x, y, v.z, v.heading, k, -Math.atan2(f - b, big * 2), lean + Math.sin(time * 1.3 + n) * 0.05, color);
      } else {
        const go = Math.min(1, v.speed / 4);
        const toy = s.set === "toys" || s.set === "arcade", walk = s.set === "jungle";
        const hop = toy ? Math.abs(Math.sin(time * 9 + n)) * (s.set === "arcade" ? 0.22 : 0.07) * go : walk ? Math.abs(Math.sin(time * 5 + n)) * 0.09 * go : Math.sin(time * 11 + n * 2) * 0.012 * go;
        h.add(v.x, v.y + hop, v.z, v.heading, k * (walk ? HERD[v.kind] : 1), walk ? Math.sin(time * 10 + n) * 0.025 * go : 0, lean + (toy ? Math.sin(time * 9 + n) * 0.035 : walk ? Math.sin(time * 5 + n) * 0.05 * go : 0), color);
      }
    });
    for (const h of this.fleet.values()) h.end();

    const sea = active && (w.w === WORLD.ocean || U.uFrom.value === WORLD.ocean);
    this.cows.begin();
    this.traffic.cows.forEach((c, i) => {
      if (!sees(eye, c.x, c.z, eye.far)) return;
      const walk = c.state === "walk" ? Math.sin(c.walk) : 0;
      const swim = sea && seaAt(c.x, c.z);
      const y = swim ? water + seaWave(c.x, c.z, time) - 0.86 : Math.hypot(c.x - c.homeX, c.z - c.homeZ) > 5 ? 0.1 : 0;
      this.cows.add(c.x, y + Math.abs(walk) * 0.05, c.z, c.heading, 1, 0, walk * 0.045 + (swim ? Math.sin(time * 1.4 + i) * 0.06 : 0), ["#fbf4e4", "#c99a6b", "#d9d2c6"][c.tint]!);
    });
    this.cows.end();

    this.crowd.begin(sea);
    this.traffic.people.forEach((p, i) => {
      if (!sees(eye, p.x, p.z, eye.far * 0.72)) return;
      const swim = sea && seaAt(p.x, p.z);
      const pose = swim
        ? { phase: time * 3 + i, swing: 0.35, arms: 0.55 + Math.sin(time * 2 + i) * 0.2, lean: Math.sin(time * 1.2 + i) * 0.08 }
        : p.y > 0 ? { phase: time * 24, swing: 0.9, arms: 1, lean: Math.sin(time * 20) * 0.08 } : { phase: p.walk, swing: 0.55, arms: 0, lean: Math.sin(p.walk) * 0.025 };
      const y = swim ? water + seaWave(p.x, p.z, time) - 0.92 : 0.1 + p.y + Math.abs(Math.cos(p.walk)) * 0.03;
      this.crowd.add(i, p.x, y, p.z, p.heading, p.tall, pose, swim);
    });
    this.crowd.done();
    this.props.draw(eye);
  }
}

function many(g: Geo, mat: MeshStandardMaterial, n: number): InstancedMesh {
  const m = new InstancedMesh(g.build(), mat, Math.max(1, n));
  m.count = n;
  m.castShadow = true;
  m.receiveShadow = true;
  m.frustumCulled = false;
  for (let i = 0; i < n; i++) place(m, i, 0, -90, 0, 0, 0.0001, 0, 0);
  return m;
}
function place(m: InstancedMesh, i: number, x: number, y: number, z: number, heading: number, scale: number, pitch: number, roll: number) {
  obj.position.set(x, y, z);
  obj.rotation.set(pitch, heading, roll, "YXZ");
  obj.scale.setScalar(scale);
  obj.updateMatrix();
  m.setMatrixAt(i, obj.matrix);
}

/* ------------------------------------------------------- things to knock over */

interface Prop { kind: PropKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; q: Quaternion; ax: Vector3; w: number; live: boolean; gone: number; home: PropSpot; r: number; m: Matrix4 }
const SIZE: Record<PropKind, { r: number; h: number }> = { pot: { r: 0.34, h: 0.6 }, crate: { r: 0.45, h: 0.7 }, cone: { r: 0.28, h: 0.75 }, drum: { r: 0.36, h: 1 }, basket: { r: 0.4, h: 0.5 } };
const turn = new Quaternion();
const one = new Vector3(1, 1, 1);
const point = new Vector3();

export class Props {
  readonly group = new Group();
  private readonly list: Prop[] = [];
  private readonly meshes = new Map<PropKind, InstancedMesh>();
  private readonly rng = new Rng(9);

  constructor(spots: PropSpot[], private readonly world: World, mat: MeshStandardMaterial) {
    for (const kind of Object.keys(SIZE) as PropKind[]) {
      const mine = spots.filter((s) => s.kind === kind);
      if (!mine.length) continue;
      const m = many(propShape(kind), mat, mine.length);
      m.receiveShadow = true;
      mine.forEach((home) => {
        this.list.push({ kind, x: home.x, y: home.y, z: home.z, vx: 0, vy: 0, vz: 0, q: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.rng.range(0, 6)), ax: new Vector3(1, 0, 0), w: 0, live: false, gone: 0, home, r: SIZE[kind].r, m: new Matrix4() });
      });
      this.meshes.set(kind, m);
      this.group.add(m);
    }
    for (const p of this.list) this.write(p);
  }

  /** Returns how many things were hit this step. */
  step(dt: number, player: { x: number; y: number; z: number; vx: number; vz: number; heading: number }, onHit: (kind: PropKind, x: number, y: number, z: number, speed: number) => void) {
    const sp = Math.hypot(player.vx, player.vz);
    for (const p of this.list) {
      const dx = p.x - player.x, dz = p.z - player.z;
      const near = dx * dx + dz * dz;
      if (near < 6 && sp > 0.8 && Math.abs(p.y - player.y) < 1.6) {
        const s = Math.sin(player.heading), c = Math.cos(player.heading);
        const along = dx * s + dz * c, side = dx * c - dz * s;
        if (Math.abs(along) < 1.55 + p.r && Math.abs(side) < 0.78 + p.r && p.gone <= 0) {
          const push = Math.sign(side) || 1;
          const power = Math.min(sp, 24);
          p.vx = player.vx * this.rng.range(0.9, 1.25) + c * push * power * 0.28;
          p.vz = player.vz * this.rng.range(0.9, 1.25) - s * push * power * 0.28;
          p.vy = 2 + power * this.rng.range(0.16, 0.32);
          p.ax.set(p.vz, 0, -p.vx).normalize();
          p.w = 4 + power * 0.55;
          p.gone = 0.35;
          if (!p.live || sp > 5) onHit(p.kind, p.x, p.y + 0.3, p.z, sp);
          p.live = true;
        }
      }
      if (p.gone > 0) p.gone -= dt;
      if (!p.live) continue;
      p.vy -= 22 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const g = Math.max(-2.2, this.world.groundHeight(p.x, p.z, p.y));
      const rest = g + p.r * 0.75;
      const spinning = p.w > 0.3;
      if (p.y < rest) {
        p.y = rest;
        if (p.vy < -2) p.vy *= -0.38;
        else p.vy = 0;
        const f = Math.exp(-3.2 * dt);
        p.vx *= f;
        p.vz *= f;
        p.w = Math.hypot(p.vx, p.vz) / p.r;
      }
      if (spinning) p.q.premultiply(turn.setFromAxisAngle(p.ax, Math.min(p.w, 18) * dt));
      const hit = this.world.resolve(p.x, p.z, p.r, p.y, HIT);
      if (hit.hit) {
        p.x = hit.x;
        p.z = hit.z;
        const into = p.vx * hit.nx + p.vz * hit.nz;
        if (into < 0) {
          p.vx -= hit.nx * into * 1.5;
          p.vz -= hit.nz * into * 1.5;
        }
      }
      if (Math.hypot(p.vx, p.vz) < 0.25 && p.vy === 0) {
        p.vx = p.vz = 0;
        // Tidy up once the player is well away, so there is always something to hit.
        if (near > 70 * 70) {
          p.x = p.home.x;
          p.y = p.home.y;
          p.z = p.home.z;
          p.q.identity();
          p.live = false;
        }
      }
      this.write(p);
    }
  }

  /** Send only the things near the camera to the graphics card. */
  draw(eye: Eye) {
    for (const m of this.meshes.values()) m.count = 0;
    for (const p of this.list) if (sees(eye, p.x, p.z, eye.far * 0.6)) {
      const m = this.meshes.get(p.kind)!;
      m.setMatrixAt(m.count++, p.m);
    }
    for (const m of this.meshes.values()) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  private write(p: Prop) {
    // While standing, y is the foot of the thing; once knocked, it is its middle.
    const h = SIZE[p.kind].h / 2;
    point.set(p.x, p.live ? p.y : p.y + h, p.z);
    p.m.compose(point, p.q, one);
  }
}
const HIT = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };

function propShape(kind: PropKind): Geo {
  const g = new Geo();
  const h = SIZE[kind].h;
  g.in(0, -h / 2, 0, 0, () => {
    switch (kind) {
      case "pot": {
        const c = rgb("#c4643a"), w = rgb("#fbf4e4");
        g.s = S.matte;
        g.lathe(0, 0, 0, [[0.12, 0], [0.24, 0.06], [0.33, 0.2], [0.335, 0.28], [0.27, 0.4], [0.16, 0.46], [0.15, 0.5], [0.22, 0.57], [0.19, 0.58], [0.12, 0.5]], 14, (r, k) => (r === 3 && k % 2 ? w : r === 9 ? rgb("#3a1a10") : c));
        return;
      }
      case "crate": {
        const c = rgb("#c98a4b");
        g.s = S.wood;
        g.box(0, 0.02, 0, 0.66, h - 0.08, 0.66, shade(c, 0.6));
        for (const y of [0.02, 0.25, 0.48]) for (let s = 0; s < 4; s++) g.in(0, 0, 0, (s * Math.PI) / 2, () => g.box(0, y, 0.35, 0.74, 0.17, 0.035, c, { skip: "n" }));
        for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.box(x * 0.34, 0, z * 0.34, 0.06, 0.66, 0.06, shade(c, 0.8), { skip: "b" });
        g.s = S.plastic;
        for (let k = 0; k < 9; k++) g.ball(-0.2 + (k % 3) * 0.2, h - 0.04, -0.2 + Math.floor(k / 3) * 0.2, 0.11, 0.1, 0.11, rgb(k % 2 ? "#ff8a1c" : "#ff9f2e"), 6);
        return;
      }
      case "cone": {
        g.s = S.plastic;
        g.rbox(0, 0.03, 0, 0.52, 0.06, 0.52, 0.02, BLACK);
        g.lathe(0, 0.06, 0, [[0.2, 0], [0.155, 0.2], [0.1, 0.42], [0.045, 0.66], [0.001, 0.68]], 14, (r) => (r === 1 || r === 2 ? rgb("#fbf4e4") : rgb("#ff5a1c")));
        return;
      }
      case "drum": {
        const c = rgb("#2b6cb8");
        g.s = S.paint;
        g.lathe(0, 0, 0, [[0.34, 0], [0.35, 0.02], [0.34, 0.05], [0.34, 0.3], [0.37, 0.33], [0.34, 0.36], [0.34, 0.63], [0.37, 0.66], [0.34, 0.69], [0.34, 0.95], [0.355, 0.98], [0.33, 1.0], [0.32, 0.96], [0.001, 0.96]], 18, (r) => (r > 11 ? shade(c, 0.7) : r === 4 || r === 7 ? rgb("#fbf4e4") : c));
        return;
      }
      case "basket": {
        g.s = S.cloth;
        g.lathe(0, 0, 0, [[0.24, 0], [0.33, 0.1], [0.38, 0.24], [0.41, 0.3], [0.36, 0.28]], 14, (r, k) => shade(rgb("#b98b4e"), (r + k) % 2 ? 1 : 0.78));
        for (let k = 0; k < 16; k++) {
          const a = k * 2.4, r = Math.sqrt(k / 16) * 0.31;
          g.blob(Math.sin(a) * r, 0.34 + (1 - r / 0.31) * 0.13, Math.cos(a) * r, 0.105, 0.085, 0.105, k % 3 ? rgb("#ff8a1c") : rgb("#ffc93a"), { dark: 0.6, wob: 0.2, seed: k });
        }
        return;
      }
    }
  });
  return g;
}

/* ------------------------------------------------------------------- pigeons */

interface Bird { x: number; z: number; fx: number; fz: number; tx: number; tz: number; t: number; time: number; high: number; dir: number; peck: number }
/** Flocks on the clock tower square. They burst into the air when you drive at them. */
export class Pigeons {
  readonly group = new Group();
  private static readonly SPOTS: [number, number][] = [[-19, -16], [18, -19], [21, 15], [-21, 17], [0, 24], [-4, -25]];
  private readonly birds: Bird[] = [];
  private readonly bodies: InstancedMesh;
  private readonly wings: InstancedMesh;
  private readonly rng = new Rng(31);

  constructor(mat: MeshStandardMaterial) {
    for (let i = 0; i < 48; i++) {
      const s = this.near(Pigeons.SPOTS[i % 3]!);
      this.birds.push({ x: s[0], z: s[1], fx: s[0], fz: s[1], tx: s[0], tz: s[1], t: 1, time: 1, high: 0, dir: this.rng.range(0, 6), peck: this.rng.range(0, 6) });
    }
    const b = new Geo();
    const grey = rgb("#8d95a6");
    b.ball(0, 0.13, 0, 0.09, 0.085, 0.16, grey, 8);
    b.ball(0, 0.24, 0.13, 0.055, 0.06, 0.06, rgb("#3f7a70"), 8);
    b.ball(0, 0.18, 0.09, 0.055, 0.075, 0.06, rgb("#5f6f86"), 7);
    b.beam([0, 0.13, -0.12], [0, 0.12, -0.3], 0.07, rgb("#5d6474"));
    b.beam([0, 0.24, 0.17], [0, 0.23, 0.22], 0.025, rgb("#e2895a"));
    const w = new Geo();
    w.sheet([0, 0, 0.09], [0.3, 0.02, 0.02], [0.27, 0.02, -0.1], [0, 0, -0.1], rgb("#a9b1c0"), rgb("#666e80"));
    this.bodies = many(b, mat, this.birds.length);
    this.wings = many(w, mat, this.birds.length * 2);
    this.wings.castShadow = false;
    this.group.add(this.bodies, this.wings);
  }

  /** Returns true when a flock has just taken off. */
  step(dt: number, time: number, player: { x: number; z: number; speed: number }): boolean {
    let startled = false;
    let to: [number, number] | null = null;
    this.birds.forEach((b, i) => {
      if (b.t >= 1) {
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (d < 5 + player.speed * 0.35 && player.speed > 2) {
          to ??= this.far(player);
          const s = this.near(to);
          b.fx = b.x;
          b.fz = b.z;
          [b.tx, b.tz] = s;
          b.t = 0;
          b.time = this.rng.range(3, 4.4);
          b.high = this.rng.range(6, 11);
          startled = true;
        }
      }
      let y = 0.1, flap = 0, pitch = 0;
      if (b.t < 1) {
        b.t = Math.min(1, b.t + dt / b.time);
        // Quick steep take-off, then a gentle glide down.
        const e = b.t * b.t * (3 - 2 * b.t);
        const swing = Math.sin(b.t * Math.PI) * 5;
        const nx = b.fx + (b.tx - b.fx) * e + Math.cos(i) * swing, nz = b.fz + (b.tz - b.fz) * e + Math.sin(i) * swing;
        if (Math.hypot(nx - b.x, nz - b.z) > 1e-4) b.dir = Math.atan2(nx - b.x, nz - b.z);
        b.x = nx;
        b.z = nz;
        y = 0.1 + b.high * Math.sin(Math.PI * Math.sqrt(b.t)) ** 1.2;
        if (Number.isNaN(y)) y = 0.1;
        flap = Math.sin(time * 34 + i * 1.7) * (b.t < 0.7 ? 1.05 : 0.35);
        pitch = b.t < 0.25 ? -0.5 : 0;
      } else pitch = Math.max(0, Math.sin(time * 3.2 + b.peck * 7)) ** 6 * 0.9;
      place(this.bodies, i, b.x, y, b.z, b.dir, 1.25, pitch, 0);
      const flying = b.t < 1;
      for (const s of [0, 1]) {
        const c = Math.cos(b.dir), n = Math.sin(b.dir), off = (s ? -1 : 1) * 0.06;
        obj.position.set(b.x + c * off, y + 0.19, b.z - n * off);
        obj.rotation.set(0, b.dir + (flying ? 0 : (s ? -1 : 1) * 1.25), flying ? (s ? -flap : flap) : (s ? 1 : -1) * 0.5, "YXZ");
        obj.scale.set(s ? -1.35 : 1.35, 1.35, 1.35);
        obj.updateMatrix();
        this.wings.setMatrixAt(i * 2 + s, obj.matrix);
      }
    });
    this.bodies.instanceMatrix.needsUpdate = true;
    this.wings.instanceMatrix.needsUpdate = true;
    return startled;
  }
  private near([x, z]: [number, number]): [number, number] {
    const a = this.rng.range(0, 6.28), d = Math.sqrt(this.rng.next()) * 4;
    return [x + Math.sin(a) * d, z + Math.cos(a) * d];
  }
  private far(p: { x: number; z: number }): [number, number] {
    const list = Pigeons.SPOTS.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) > 22);
    return this.rng.pick(list.length ? list : Pigeons.SPOTS);
  }
}

/* ------------------------------------------------------------- dust and petals */

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; fall: number }
export class Puffs {
  private static readonly N = 160;
  readonly mesh: InstancedMesh;
  private readonly list: Puff[] = Array.from({ length: Puffs.N }, () => ({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, grow: 0, fall: 0 }));
  private at = 0;

  constructor(mat: MeshStandardMaterial) {
    const g = new Geo();
    g.s = S.cloth;
    g.sheet([-0.9, -0.5, 0], [0.9, -0.5, 0.3], [0.7, 0.6, 0], [-0.7, 0.6, 0.3], [1, 1, 1]);
    this.mesh = many(g, mat, Puffs.N);
    this.mesh.castShadow = false;
    for (let i = 0; i < Puffs.N; i++) this.mesh.setColorAt(i, col.set("#ffffff"));
  }

  emit(x: number, y: number, z: number, o: { vx?: number; vy?: number; vz?: number; life?: number; size?: number; grow?: number; fall?: number; color: string }) {
    const i = this.at;
    this.at = (this.at + 1) % Puffs.N;
    Object.assign(this.list[i]!, { x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 1, vz: o.vz ?? 0, life: o.life ?? 0.5, max: o.life ?? 0.5, size: o.size ?? 0.2, grow: o.grow ?? 1.5, fall: o.fall ?? 0 });
    this.mesh.setColorAt(i, col.set(o.color));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number) {
    this.list.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= p.fall * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.04, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const t = 1 - Math.max(0, p.life) / p.max;
        const s = p.size * (1 + p.grow * t) * Math.min(1, (1 - t) * 2.2);
        obj.position.set(p.x, p.y, p.z);
        obj.rotation.set(t * 3, i, 0);
        obj.scale.setScalar(Math.max(0.0001, s));
      } else {
        obj.position.set(0, -50, 0);
        obj.scale.setScalar(0.0001);
      }
      obj.updateMatrix();
      this.mesh.setMatrixAt(i, obj.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}


/** Soft smoke, dust, spray and glowing sparks: hundreds of small pictures that always face the camera. */
interface Speck { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; fall: number; drag: number; r: number; g: number; b: number; a: number; add: number }
export class Smoke {
  readonly points: Points;
  private readonly list: Speck[];
  private readonly pos: BufferAttribute;
  private readonly tone: BufferAttribute;
  private readonly look: BufferAttribute;
  private at = 0;
  readonly mat: ShaderMaterial;

  constructor(dot: Texture, private readonly n: number) {
    this.list = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, grow: 0, fall: 0, drag: 0, r: 1, g: 1, b: 1, a: 0, add: 0 }));
    const g = new BufferGeometry();
    this.pos = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage) as BufferAttribute;
    this.tone = new BufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage) as BufferAttribute;
    this.look = new BufferAttribute(new Float32Array(n * 2), 2).setUsage(DynamicDrawUsage) as BufferAttribute;
    g.setAttribute("position", this.pos);
    g.setAttribute("tone", this.tone);
    g.setAttribute("look", this.look);
    this.mat = new ShaderMaterial({
      uniforms: { dot: { value: dot }, scale: { value: 600 } }, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: "attribute vec4 tone; attribute vec2 look; varying vec4 vTone; varying float vAdd; uniform float scale; void main(){ vTone = tone; vAdd = look.y; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = min(look.x * scale / max(0.1, -v.z), 420.0); }",
      fragmentShader: `varying vec4 vTone; varying float vAdd; uniform sampler2D dot;
        void main(){ float a = texture2D(dot, gl_PointCoord).a * vTone.a; if (a < 0.003) discard; gl_FragColor = vec4(vTone.rgb * a, a * (1.0 - vAdd));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.points = new Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 12;
  }
  emit(x: number, y: number, z: number, o: { vx?: number; vy?: number; vz?: number; life?: number; size?: number; grow?: number; fall?: number; drag?: number; color: string; alpha?: number; glow?: number }) {
    const p = this.list[this.at]!;
    this.at = (this.at + 1) % this.n;
    const c = rgb(o.color), k = o.glow ? o.glow : 1;
    p.x = x; p.y = y; p.z = z; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0.6; p.vz = o.vz ?? 0;
    p.life = p.max = o.life ?? 0.8; p.size = o.size ?? 0.5; p.grow = o.grow ?? 1.5; p.fall = o.fall ?? 0; p.drag = o.drag ?? 1.5;
    p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k; p.a = o.alpha ?? 0.4; p.add = o.glow ? 1 : 0;
  }
  update(dt: number, height: number, fov: number) {
    this.mat.uniforms.scale!.value = height / (2 * Math.tan((fov * Math.PI) / 360));
    for (let i = 0; i < this.n; i++) {
      const p = this.list[i]!;
      if (p.life <= 0) {
        this.look.setX(i, 0);
        this.tone.setW(i, 0);
        this.pos.setY(i, -99);
        continue;
      }
      p.life -= dt;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f; p.vz *= f;
      p.vy = p.vy * f - p.fall * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = 1 - Math.max(0, p.life) / p.max;
      this.pos.setXYZ(i, p.x, p.y, p.z);
      this.tone.setXYZW(i, p.r, p.g, p.b, p.a * (p.add ? 1 - t * t : Math.min(1, t * 6) * (1 - t)));
      this.look.setXY(i, p.size * (1 + p.grow * t), p.add);
    }
    this.pos.needsUpdate = this.tone.needsUpdate = this.look.needsUpdate = true;
  }
}

/** Gentle humped cow with flowers around her neck. */
function cow(): Geo {
  const g = new Geo();
  g.s = S.cloth;
  g.hull([{ z: 0.86, w: 0.08, lo: 1.0, hi: 1.18, sq: 2 }, { z: 0.78, w: 0.2, lo: 0.86, hi: 1.3, sq: 2.2 }, { z: 0.6, w: 0.32, lo: 0.72, hi: 1.42, sq: 2.3 }, { z: 0.2, w: 0.38, lo: 0.62, hi: 1.42, sq: 2.3 }, { z: -0.3, w: 0.42, lo: 0.6, hi: 1.36, sq: 2.3 }, { z: -0.75, w: 0.36, lo: 0.68, hi: 1.36, sq: 2.3 }, { z: -0.96, w: 0.25, lo: 0.82, hi: 1.3, sq: 2.2 }, { z: -1.07, w: 0.12, lo: 0.95, hi: 1.2, sq: 2 }, { z: -1.1, w: 0.02, lo: 1.05, hi: 1.1, sq: 2 }], 16, PAINT);
  g.ball(0, 1.42, 0.36, 0.17, 0.2, 0.26, PAINT, 12);
  g.tube([[0, 1.12, 0.62], [0, 1.3, 0.85], [0, 1.46, 1.02]], [0.24, 0.19, 0.15], 12, PAINT);
  g.ball(0, 1.5, 1.12, 0.155, 0.16, 0.2, PAINT, 12);
  g.ball(0, 1.42, 1.31, 0.105, 0.095, 0.14, mix(PAINT, rgb("#c98f86"), 0.5), 10);
  g.ball(0, 1.4, 1.41, 0.085, 0.07, 0.06, rgb("#b77a78"), 9);
  for (const [x, z] of [[-0.22, 0.48], [0.22, 0.48], [-0.24, -0.72], [0.24, -0.72]] as const) {
    g.tube([[x, 0.85, z], [x, 0.46, z + 0.02], [x, 0.08, z]], [0.13, 0.075, 0.065], 9, PAINT);
    g.as(S.rubber, () => g.cyl(x, 0, z, 0.08, 0.07, 0.1, 9, BLACK));
  }
  for (const s of [-1, 1]) {
    g.ball(s * 0.25, 1.52, 1.0, 0.13, 0.045, 0.075, PAINT, 9);
    g.as(S.paint, () => {
      g.tube([[s * 0.1, 1.62, 1.03], [s * 0.2, 1.74, 1.0], [s * 0.2, 1.93, 1.02]], [0.045, 0.036, 0.008], 8, s > 0 ? rgb("#d8334a") : rgb("#2b6cb8"));
      g.ball(s * 0.135, 1.55, 1.22, 0.026, 0.032, 0.028, BLACK, 8);
      g.ball(s * 0.147, 1.562, 1.236, 0.008, 0.009, 0.008, [0.99, 1, 0.98], 5);
    });
  }
  g.tube([[0, 1.26, -0.98], [0.02, 1.0, -1.08], [0.05, 0.62, -1.06]], [0.035, 0.025, 0.02], 6, PAINT);
  g.ball(0.05, 0.55, -1.06, 0.055, 0.11, 0.055, BLACK, 8);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    g.blob(Math.sin(a) * 0.235, 1.22 + Math.cos(a) * 0.235, 0.77 - Math.cos(a) * 0.12, 0.052, 0.052, 0.052, rgb(k % 2 ? "#ff8a1c" : "#ffc93a"), { dark: 0.75 });
  }
  g.as(S.brass, () => g.lathe(0, 0.84, 0.88, [[0.075, 0], [0.06, 0.04], [0.04, 0.12], [0.001, 0.14]], 10, rgb("#f2b632")));
  return g;
}
