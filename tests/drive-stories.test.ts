/** A simple robot drives every story from start to end with the real physics: every ride can be finished, and in time. */
import { describe, expect, it } from "vitest";
import { createPlan, ROAD_X, ROAD_Z } from "../src/sim/plan";
import { clamp, Rickshaw, STEP, STREET, wrap, type Rules } from "../src/sim/rickshaw";
import { MOON_PADS, PADS, Rides, STORIES, STORY_ORDER, type MemoryWorld } from "../src/sim/rides";
import { World } from "../src/sim/world";

const plan = createPlan(), world = new World(plan);
type P = { x: number; z: number };
const RULES: Partial<Record<MemoryWorld, Rules>> = {
  2: { sea: true, gravity: 24, bounce: 1.4, pads: [] }, 3: { sea: false, gravity: 16, bounce: 1.75, pads: PADS },
  6: { sea: false, gravity: 24, bounce: 1.35, pads: [], grip: 0.26 }, 10: { sea: false, gravity: 9, bounce: 1.4, pads: MOON_PADS, lift: 10.4, grip: 0.7 },
};
const far = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);

/** Shortest way along the streets. */
function route(from: P, to: P): P[] {
  const points: P[] = [from, to, ...ROAD_X.flatMap((x) => ROAD_Z.map((z) => ({ x, z })))];
  const same = (a: P, b: P) => ROAD_X.some((x) => Math.abs(a.x - x) < 12 && Math.abs(b.x - x) < 12) || ROAD_Z.some((z) => Math.abs(a.z - z) < 9 && Math.abs(b.z - z) < 9);
  // The road under the flyover has walls: only its two ends are used.
  const open = (a: P, b: P) => !(Math.abs(a.z - 45) < 9 && Math.abs(b.z - 45) < 9 && Math.min(a.x, b.x) < 105 && Math.max(a.x, b.x) > -121);
  const cost = points.map(() => 1e9), back = points.map(() => -1), left = new Set(points.keys());
  cost[0] = 0;
  while (left.size) {
    const i = [...left].reduce((a, b) => (cost[b]! < cost[a]! ? b : a));
    left.delete(i);
    if (i === 1) break;
    for (const j of left) if (same(points[i]!, points[j]!) && open(points[i]!, points[j]!)) {
      const c = cost[i]! + far(points[i]!, points[j]!) + 6;
      if (c < cost[j]!) [cost[j], back[j]] = [c, i];
    }
  }
  const out: P[] = [];
  for (let i = 1; i > 0; i = back[i]!) out.unshift(points[i]!);
  return out;
}

function drive(id: (typeof STORY_ORDER)[number]) {
  const s = STORIES[id], car = new Rickshaw(world), rides = new Rides(plan, { done: [], fares: 0 }, 1);
  rides.waiting = [{ key: id, story: s, look: 0, from: s.from, to: s.to }];
  const first = route(s.from, s.pieces[0]!)[0]!;
  car.place(s.from.x, s.from.z, Math.atan2(first.x - s.from.x, first.z - s.from.z));
  let way: P[] = [], goal = "", bumps = 0;
  for (let t = 0; t < 400; t += STEP) {
    rides.step(STEP, { x: car.x, y: car.y, z: car.z, speed: Math.hypot(car.vx, car.vz) });
    const done = rides.events.splice(0).find((e) => e.type === "done");
    if (done?.type === "done") return { time: done.result.time, stars: done.result.stars, bumps };
    if (!rides.ride || rides.state !== "riding") {
      car.step({ steer: 0, throttle: 0, drift: false });
      continue;
    }
    car.rules = RULES[s.world] ?? STREET;
    const n = rides.ride.got.filter(Boolean).length, to = rides.target(car)!;
    if (goal !== `${n}`) {
      goal = `${n}`;
      way = route(car, to);
    }
    if (s.pieces[n]?.run && way.length < 2) way = [to];
    while (way.length > 1 && far(car, way[0]!) < 9) way.shift();
    const q = way[0] ?? to, turn = wrap(Math.atan2(q.x - car.x, q.z - car.z) - car.heading), d = far(car, q);
    // Slow down for corners, for a sharp turn, and at the end of the ride.
    const last = rides.ready && way.length <= 1;
    const want = last ? (d < 3 ? 0 : clamp(d * 0.55, 3, 20)) : Math.abs(turn) > 0.5 ? 7 : way.length > 1 ? clamp(6 + d * 0.38, 9, 20) : 20;
    car.step({ steer: clamp(-turn * 2.6, -1, 1), throttle: car.forward < want ? 1 : car.forward > want + 1.5 ? -1 : 0, drift: false });
    for (const e of car.events.splice(0)) if (e.type === "hit") {
      rides.bump(e.force);
      bumps++;
    } else if (e.type === "boost") car.turbo(0);
  }
  return null;
}

describe("a robot can finish every story", () => {
  it.each(STORY_ORDER)("%s", (id) => {
    const r = drive(id);
    expect(r, "the ride never ended").not.toBeNull();
    expect(r!.stars).toBe(3);
    expect(r!.time).toBeLessThan(STORIES[id].par * 1.35);
  });
});
