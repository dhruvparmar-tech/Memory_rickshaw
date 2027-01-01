import { describe, expect, it } from "vitest";
import { createPlan } from "../src/sim/plan";
import { crossing, Police, route, WANTED, type PoliceEvent } from "../src/sim/police";
import { Rickshaw, STEP } from "../src/sim/rickshaw";
import { World } from "../src/sim/world";

const plan = createPlan();
const scene = (seed = 1) => {
  const world = new World(plan), p = new Rickshaw(world);
  return { world, p, police: new Police(world, seed) };
};
/** Drives round and round big blocks on the streets. */
function lap(p: Rickshaw, way: [number, number][], state: { k: number }, top = 15) {
  const [x, z] = way[state.k % way.length]!, d = Math.hypot(x - p.x, z - p.z);
  if (d < 9) state.k++;
  const a = Math.atan2(x - p.x, z - p.z) - p.heading, s = Math.atan2(Math.sin(a), Math.cos(a));
  return { steer: Math.max(-1, Math.min(1, -s * 2.4)), throttle: (d < 24 && p.forward > 11) || p.forward > top ? -1 : 1, drift: false };
}

describe("police", () => {
  it("find their way along the streets", () => {
    expect(route([0, 0], [2, 1], "x")).toEqual([[1, 0], [2, 0], [2, 1]]);
    expect(crossing(-40, 50)).toEqual([2, 3]);
  });
  it("come from far away to somebody who stands still, and catch them", () => {
    for (const seed of [1, 2, 3, 4, 5]) for (const [x, z] of [[-45, 0], [110, 80], [190, -120], [-130, 125]] as const) {
      const { p, police } = scene(seed);
      p.place(x, z, 0);
      police.start(1, p);
      let end: PoliceEvent | undefined, t = 0;
      for (; t < 60 && !end; t += STEP) {
        p.step({ steer: 0, throttle: 0, drift: false });
        police.step(p);
        end = police.events.splice(0).find((e) => e.type === "busted" || e.type === "escaped");
      }
      expect(end?.type, `seed ${seed} at ${x},${z} after ${t.toFixed(0)}s, car at ${police.cops[0]?.car.x.toFixed(0)},${police.cops[0]?.car.z.toFixed(0)}`).toBe("busted");
    }
  });
  it("more stars bring more cars, and stars only go away when you escape", () => {
    const { p, police, world } = scene(7), way: [number, number][] = [[-130, -120], [110, -120], [110, 125], [-130, 125]], s = { k: 0 };
    p.place(-45, -120, Math.PI / 2);
    police.start(2, p);
    let top = 2, blocks = 0, escaped = false;
    for (let t = 0; t < 200 && !escaped; t += STEP) {
      world.fences = police.fences;
      p.step(lap(p, way, s, 13.5));
      // This test is about the stars, so nobody is stopped.
      police.grab = 0;
      p.events.length = 0;
      police.step(p);
      for (const e of police.events.splice(0)) {
        if (e.type === "wanted") {
          if (e.level > 2) expect(e.level).toBe(top + 1);
          top = e.level;
        }
        if (e.type === "block") blocks++;
        if (e.type === "escaped" || e.type === "busted") escaped = true;
      }
      if (!escaped) expect(police.cops.length).toBe(WANTED[police.level]!.cops);
      for (const c of police.cops) expect(Number.isFinite(c.car.x + c.car.z)).toBe(true);
    }
    expect(top).toBeGreaterThan(2);
    expect(blocks).toBeGreaterThan(0);
  });
  it("lose you when you hide, and give up after a while", () => {
    const { p, police } = scene(3);
    p.place(-45, 0, 0);
    police.start(2, p);
    for (let t = 0; t < 6; t += STEP) police.step(p);
    // Behind the houses, far away from everybody.
    p.place(-90, 160, 0);
    for (const c of police.cops) c.car.place(190, -190, 0);
    let end = "", most = 0;
    for (let t = 0; t < 40 && !end; t += STEP) {
      police.step(p);
      most = Math.max(most, police.escape);
      end = police.events.splice(0).find((e) => e.type === "escaped" || e.type === "busted")?.type ?? "";
    }
    expect(most).toBeGreaterThan(0.5);
    expect(end).toBe("escaped");
    expect(police.level).toBe(0);
    expect(police.cops).toHaveLength(0);
  });
  it("road blocks always leave a gap", () => {
    const { world, p, police } = scene(9), hit = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
    p.place(-45, -180, 0);
    police.start(5, p);
    for (let n = 0; n < 40 && police.blocks.length < 2; n++) for (let t = 0; t < 2; t += STEP) {
      p.place(-45, -180 + (n % 6) * 30, 0);
      p.vz = 18;
      police.grab = police.escape = 0;
      police.state = "chase";
      for (const c of police.cops) c.car.place(-45, p.z - 26, 0);
      police.step(p);
    }
    expect(police.blocks.length).toBeGreaterThan(0);
    world.fences = police.fences;
    for (const b of police.blocks) {
      const [x, z] = b.along === "x" ? [b.x + b.gap, b.z] : [b.x, b.z + b.gap];
      expect(world.resolve(x, z, 1, 0.05, hit).hit).toBe(false);
    }
  });
  it("one bump is forgiven, many are not", () => {
    const { p, police } = scene(2);
    police.crime(0.35, p);
    expect(police.level).toBe(0);
    for (let t = 0; t < 20; t += STEP) police.step(p);
    expect(police.heat).toBe(0);
    for (let k = 0; k < 3; k++) police.crime(0.35, p);
    expect(police.level).toBe(1);
  });
});
