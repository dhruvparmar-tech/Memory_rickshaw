import { describe, expect, it } from "vitest";
import { BLOCK_HEIGHT, createPlan, FLYOVER, LAKE_X, SPAWN } from "../src/sim/plan";
import { Rickshaw, STEP, TUNE, type DriveInput } from "../src/sim/rickshaw";
import { Rng } from "../src/sim/rng";
import { Traffic } from "../src/sim/traffic";
import { World } from "../src/sim/world";

const plan = createPlan();
const world = new World(plan);
const go: DriveInput = { steer: 0, throttle: 1, drift: false };
const drive = (r: Rickshaw, s: number, input: DriveInput) => {
  for (let i = 0; i < s / STEP; i++) r.step(input);
};
/** Deepest overlap between the rickshaw's middle and any solid box. */
const buried = (r: Rickshaw) =>
  plan.boxes.some((b) => r.y < b.y1 - 0.3 && r.y + 1.9 > b.y0 && r.x > b.x0 + 0.05 && r.x < b.x1 - 0.05 && r.z > b.z0 + 0.05 && r.z < b.z1 - 0.05);

describe("driving", () => {
  it("reaches top speed in a few seconds and stops again", () => {
    const r = new Rickshaw(world);
    r.place(SPAWN.x, -110, 0);
    drive(r, 1, go);
    expect(r.forward).toBeGreaterThan(9);
    drive(r, 2.5, go);
    expect(r.forward).toBeGreaterThan(TUNE.topSpeed * 0.9);
    expect(r.forward).toBeLessThanOrEqual(TUNE.topSpeed + 0.01);
    drive(r, 1, { steer: 0, throttle: -1, drift: false });
    expect(r.forward).toBeLessThan(1);
  });

  it("turns right when you steer right and left when you steer left", () => {
    for (const steer of [1, -1]) {
      const r = new Rickshaw(world);
      r.place(12, 16, Math.PI); // facing north (-z): right is +x
      drive(r, 0.8, { steer, throttle: 1, drift: false });
      expect(Math.sign(r.x - 12)).toBe(steer);
    }
  });

  it("drives backwards", () => {
    const r = new Rickshaw(world);
    drive(r, 2, { steer: 0, throttle: -1, drift: false });
    expect(r.forward).toBeLessThan(-5);
  });

  it("a long drift gives a boost faster than top speed", () => {
    const r = new Rickshaw(world);
    r.place(-20, 20, Math.PI / 2);
    drive(r, 1.2, go);
    drive(r, 2.1, { steer: 1, throttle: 1, drift: true });
    expect(r.drifting).toBe(true);
    expect(Math.abs(r.slide)).toBeGreaterThan(1.5);
    const before = r.forward;
    drive(r, STEP, go);
    expect(r.events.some((e) => e.type === "boost")).toBe(true);
    drive(r, 0.35, go);
    expect(r.forward).toBeGreaterThan(before);
  });

  it("climbs the flyover, crosses it and comes down", () => {
    const r = new Rickshaw(world);
    r.place(-121, FLYOVER.z, Math.PI / 2);
    let top = 0;
    for (let i = 0; i < 14 / STEP; i++) {
      r.step({ steer: 0, throttle: 0.9, drift: false });
      top = Math.max(top, r.y);
      if (r.x > 106) break;
    }
    expect(top).toBeCloseTo(FLYOVER.height, 0);
    expect(r.x).toBeGreaterThan(104);
    expect(r.y).toBeLessThan(0.5);
  });

  it("drives under the flyover without being lifted onto it", () => {
    const r = new Rickshaw(world);
    r.place(-41, 25, 0);
    drive(r, 3.5, go);
    expect(r.z).toBeGreaterThan(60);
    expect(r.y).toBeLessThan(0.3);
  });

  it("flies off a jump ramp", () => {
    const yard = plan.blocks.find((b) => b.kind === "yard")!;
    const cx = (yard.x0 + yard.x1) / 2;
    const r = new Rickshaw(world);
    r.place(cx - 1, yard.z0 - 3, 0);
    r.vz = 17;
    let air = 0;
    for (let i = 0; i < 2 / STEP; i++) {
      r.step(go);
      air = Math.max(air, r.airTime);
    }
    expect(air).toBeGreaterThan(0.4);
  });

  it("falls in the lake and comes back on the road", () => {
    const r = new Rickshaw(world);
    r.place(190, 0, Math.PI / 2);
    r.safe = { x: 190, z: 0, heading: 0 };
    for (let i = 0; i < 6 / STEP && !r.events.some((e) => e.type === "splash"); i++) r.step(go);
    expect(r.events.some((e) => e.type === "splash")).toBe(true);
    expect(r.x).toBeLessThan(LAKE_X);
  });

  it("can steer free after driving straight into a wall", () => {
    // Into the closed gate at the south end of one road, and into the houses at the end of two others.
    for (const start of [-45, 45, 110]) for (const steer of [1, -1]) {
      const r = new Rickshaw(world);
      r.place(start, 180, 0);
      drive(r, 4, go);
      expect(Math.abs(r.forward)).toBeLessThan(1);
      const x = r.x, z = r.z;
      drive(r, 2.5, { steer, throttle: 1, drift: false });
      // Full lock is a circle, so sideways distance alone may come back to nothing.
      expect(Math.hypot(r.x - x, r.z - z)).toBeGreaterThan(5);
    }
  });

  it("always moves again after a crash, forwards or backwards", () => {
    const rng = new Rng(8);
    for (let n = 0; n < 60; n++) {
      const r = new Rickshaw(world);
      r.place(rng.pick([-130, -45, 110]), rng.range(-170, 170), rng.range(-3, 3));
      drive(r, 3, { steer: rng.range(-1, 1), throttle: 1, drift: false });
      const x = r.x, z = r.z;
      let moved = 0;
      for (const throttle of [-1, 1]) for (let i = 0; i < 1.5 / STEP; i++) {
        r.step({ steer: 0.6, throttle, drift: false });
        moved = Math.max(moved, Math.hypot(r.x - x, r.z - z));
      }
      expect(moved).toBeGreaterThan(2);
    }
  });

  it("never gets inside a building or out of the city, however wildly you drive", () => {
    const rng = new Rng(5);
    for (let run = 0; run < 40; run++) {
      const r = new Rickshaw(world);
      const line = rng.pick([-200, -130, -45, 110, 190]);
      r.place(line, rng.range(-180, 180), rng.range(-3, 3));
      let input = go;
      for (let i = 0; i < 40 / STEP; i++) {
        if (i % 25 === 0) input = { steer: rng.range(-1, 1), throttle: rng.chance(0.85) ? 1 : -1, drift: rng.chance(0.35) };
        if (rng.chance(0.002)) r.boost = 1.3;
        r.step(input);
        if (buried(r) || !Number.isFinite(r.x + r.y + r.z)) throw new Error(`run ${run} inside a wall at ${r.x.toFixed(1)},${r.y.toFixed(1)},${r.z.toFixed(1)}`);
        if (r.x < -212 || r.z < -202 || r.z > 207 || r.y > 14 || r.y < -2) throw new Error(`run ${run} left the city at ${r.x.toFixed(1)},${r.y.toFixed(1)},${r.z.toFixed(1)}`);
      }
      r.events.length = 0;
    }
  });
});

describe("the city", () => {
  it("is the same every time", () => {
    expect(JSON.stringify(createPlan())).toBe(JSON.stringify(plan));
  });

  it("has nothing solid where the traffic drives", () => {
    const t = new Traffic(plan, 0, 0);
    expect(t.vehicles).toHaveLength(0);
    const probe = new Traffic(plan, 26, 0);
    const out = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
    for (let i = 0; i < 90 / STEP; i++) {
      probe.step(STEP, { x: 999, y: 0, z: 999, speed: 0 });
      if (i % 6) continue;
      for (const v of probe.vehicles) {
        world.resolve(v.x, v.z, v.kind === "bus" ? 1.25 : 0.9, 0.05, out);
        if (out.hit) throw new Error(`${v.kind} touches a wall at ${v.x.toFixed(1)},${v.z.toFixed(1)}`);
      }
    }
  });

  it("keeps props and trees out of buildings", () => {
    for (const p of [...plan.props, ...plan.decor]) {
      const b = plan.boxes.find((q) => q.y1 > 1.5 && q.y0 < 1 && p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1);
      if (b) throw new Error(`${p.kind} is inside a wall at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    }
  });
});

describe("traffic", () => {
  it("keeps moving for five minutes without a jam", () => {
    const t = new Traffic(plan, 26, 40);
    for (let i = 0; i < 300 / STEP; i++) t.step(STEP, { x: 999, y: 0, z: 999, speed: 0 });
    const start = t.vehicles.map((v) => [v.x, v.z]);
    for (let i = 0; i < 30 / STEP; i++) t.step(STEP, { x: 999, y: 0, z: 999, speed: 0 });
    const moved = t.vehicles.filter((v, i) => Math.hypot(v.x - start[i]![0]!, v.z - start[i]![1]!) > 5).length;
    expect(moved).toBeGreaterThan(20);
  });

  it("cows walk away when you honk", () => {
    const t = new Traffic(plan, 0, 0);
    const c = t.cows[0]!;
    const x = c.x;
    expect(t.honk(c.x, c.z - 8, 0)).toBeGreaterThan(0);
    for (let i = 0; i < 8 / STEP; i++) t.step(STEP, { x: c.x, y: 0, z: c.z - 8, speed: 0 });
    expect(Math.abs(c.x - x)).toBeGreaterThan(7);
  });

  it("people jump and land on their feet", () => {
    const t = new Traffic(plan, 0, 1);
    const p = t.people[0]!;
    t.step(STEP, { x: 999, y: 0, z: 999, speed: 0 });
    t.step(STEP, { x: p.x, y: BLOCK_HEIGHT, z: p.z, speed: 15 });
    expect(p.vy).toBeGreaterThan(5);
    for (let i = 0; i < 3 / STEP; i++) t.step(STEP, { x: 999, y: 0, z: 999, speed: 0 });
    expect(p.y).toBe(0);
  });
});
