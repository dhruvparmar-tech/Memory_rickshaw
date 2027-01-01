import { describe, expect, it } from "vitest";
import { barrierAt, DISTRICTS, districtAt, GATES, inTown, Land, trainAt } from "../src/sim/land";
import { createPlan } from "../src/sim/plan";
import { Rickshaw, STEP } from "../src/sim/rickshaw";
import { Rng } from "../src/sim/rng";
import { World } from "../src/sim/world";

const plan = createPlan(), t0 = Date.now(), land = new Land(), took = Date.now() - t0, world = new World(plan, land);
/** Drives along a list of places. */
function follow(r: Rickshaw, way: readonly { x: number; z: number }[], most = 400, top = 17) {
  let k = 0, t = 0;
  for (; t < most && k < way.length; t += STEP) {
    const q = way[k]!, d = Math.hypot(q.x - r.x, q.z - r.z);
    if (d < 7) k++;
    const a = Math.atan2(q.x - r.x, q.z - r.z) - r.heading, s = Math.atan2(Math.sin(a), Math.cos(a));
    r.step({ steer: Math.max(-1, Math.min(1, -s * 2.4)), throttle: r.forward > (Math.abs(s) > 0.5 ? 9 : top) ? -0.3 : 1, drift: false });
    if (r.events.some((e) => e.type === "splash")) throw new Error(`in the water near ${q.x.toFixed()},${q.z.toFixed()}`);
    r.events.length = 0;
    if (!Number.isFinite(r.x + r.y + r.z)) throw new Error("not a number");
  }
  return { done: k === way.length, k, t };
}

describe("the land outside the city", () => {
  it("is ready quickly", () => expect(took).toBeLessThan(1500));
  it("every road can be driven from one end to the other, both ways", () => {
    land.roads.forEach((road, i) => {
      for (const list of [road.spots, [...road.spots].reverse()]) {
        const way = list.filter((_, k) => k % 3 === 0), r = new Rickshaw(world), a = way[0]!, b = way[2]!;
        r.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z));
        const { done, k } = follow(r, way);
        expect(done, `road ${i} (${road.kind}) stops at ${r.x.toFixed()},${r.z.toFixed()} y ${r.y.toFixed(1)}, point ${k} of ${way.length}`).toBe(true);
      }
    });
  });
  it("roads are free, smooth and never too steep", () => {
    const hit = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
    for (const r of land.roads) r.spots.forEach((q, i) => {
      if (inTown(q.x, q.z)) return;
      for (const u of [-0.6, 0, 0.6]) {
        const x = q.x - q.tz * q.w * u, z = q.z + q.tx * q.w * u;
        world.resolve(x, z, 0.9, world.groundHeight(x, z, q.y), hit);
        expect(hit.hit, `${r.kind} at ${x.toFixed()},${z.toFixed()}`).toBe(false);
      }
      const n = r.spots[i + 1];
      if (n) expect(Math.abs(n.y - q.y) / Math.max(0.5, n.s - q.s)).toBeLessThan(0.3);
      // The land lies under the road, never on it.
      expect(land.height(q.x, q.z)).toBeLessThan(q.y + 0.25);
    });
  });
  it("you can leave the city through every gate and come back", () => {
    for (const g of GATES) {
      const r = new Rickshaw(world), dx = g.out === "w" ? -1 : 0, dz = g.out === "n" ? -1 : g.out === "s" ? 1 : 0;
      r.place(g.x - dx * 16, g.z - dz * 16, Math.atan2(dx, dz));
      const out = { x: g.x + dx * 30, z: g.z + dz * 30 }, back = { x: g.x - dx * 16, z: g.z - dz * 16 };
      expect(follow(r, [out], 20).done, g.name).toBe(true);
      expect(inTown(r.x, r.z)).toBe(false);
      r.place(out.x, out.z, Math.atan2(-dx, -dz));
      expect(follow(r, [back], 20).done, g.name + " back").toBe(true);
      expect(inTown(r.x, r.z)).toBe(true);
    }
  });
  it("every district has a place to arrive, and you are really there", () => {
    expect(DISTRICTS).toHaveLength(12);
    for (const d of DISTRICTS) {
      const r = new Rickshaw(world), [x, z, h] = d.at;
      r.place(x, z, h);
      const from = { x: r.x, z: r.z };
      for (let t = 0; t < 1.5; t += STEP) r.step({ steer: 0, throttle: 1, drift: false });
      expect(Math.hypot(r.x - from.x, r.z - from.z), d.name).toBeGreaterThan(6);
      if (d.r > 50) expect(districtAt(d.x, d.z)?.id).toBe(d.id);
    }
  });
  it("wild driving never leaves the map or falls through it", () => {
    const rng = new Rng(6);
    for (let n = 0; n < 24; n++) {
      const d = DISTRICTS[n % 12]!, r = new Rickshaw(world);
      r.place(...d.at);
      let input = { steer: 0, throttle: 1, drift: false };
      for (let t = 0; t < 40; t += STEP) {
        if (rng.chance(0.03)) input = { steer: rng.range(-1, 1), throttle: rng.chance(0.85) ? 1 : -1, drift: rng.chance(0.25) };
        if (rng.chance(0.003)) r.boost = 1.3;
        r.step(input);
        r.events.length = 0;
        if (!Number.isFinite(r.x + r.y + r.z) || r.x < -906 || r.x > 262 || Math.abs(r.z) > 804 || r.y > 190 || r.y < -3) throw new Error(`run ${n} from ${d.name}: ${r.x.toFixed()},${r.y.toFixed()},${r.z.toFixed()}`);
        if (!inTown(r.x, r.z) && r.x < 205 && r.y < land.height(r.x, r.z) - 0.6) throw new Error(`under the ground near ${r.x.toFixed()},${r.z.toFixed()}`);
      }
    }
  });
  it("the barrier is down whenever the train is at the crossing", () => {
    for (let t = 0; t < 120; t += 0.2) {
      const x = trainAt(t);
      if (x !== null && x > 35 && x - 92 < 55) expect(barrierAt(t)).toBeGreaterThan(0.9);
    }
    expect(Array.from({ length: 460 }, (_, i) => barrierAt(i / 10)).filter((b) => b === 0).length).toBeGreaterThan(100);
  });
  it("taxi customers outside stand beside the road", () => {
    expect(land.stops(1)).toHaveLength(0);
    for (const s of land.stops(6)) {
      expect(land.road(s.x, s.z), s.name).not.toBeNull();
      expect(land.road(s.px, s.pz), s.name).toBeNull();
    }
  });
});
