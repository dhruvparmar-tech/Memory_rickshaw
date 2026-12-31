import { describe, expect, it } from "vitest";
import { createPlan, FLYOVER } from "../src/sim/plan";
import { ORDINARY, Rickshaw, STEP } from "../src/sim/rickshaw";
import { CUPS, isOpen, LEVELS, PARTS, prizeFor, Race, raceRules, Track, tuned, type RaceEvent } from "../src/sim/race";
import { STORIES, STORY_ORDER } from "../src/sim/rides";
import { World } from "../src/sim/world";

const plan = createPlan();
/** Drives a whole race with a robot in the player's seat. `level` is the workshop, `nerve` how brave it is in corners (10.6 is ordinary). */
function drive(cup: number, seed: number, level: number, nerve = 10.6) {
  const world = new World(plan), car = new Rickshaw(world), tune = tuned({ engine: level, gears: level, tyres: level });
  const race = new Race(CUPS[cup]!, world, car, { ...tune }, seed);
  world.fences = race.track.barriers;
  const mind = { ...race.racers[0]!.bot!, pace: tune.top, nerve: nerve * Math.sqrt(tune.grip), side: 0, sideTo: 0, wake: 0.25 };
  const events: RaceEvent[] = [];
  let rules = raceRules(0);
  for (let t = 0; t < 260 && race.racers.some((r) => r.time === null); t += STEP) {
    if (race.running) {
      car.rules = rules;
      car.step((race as unknown as { drive(a: unknown, b: unknown): Parameters<Rickshaw["step"]>[0] }).drive(race.me, mind));
      if (car.events.some((e) => e.type === "splash")) race.put(race.me);
      car.events.length = 0;
    }
    race.step(() => rules);
    for (const e of race.events.splice(0)) {
      events.push(e);
      if (e.type === "gate") rules = raceRules(e.world);
    }
  }
  return { race, events, place: race.order().indexOf(race.me) + 1 };
}
const places = (cup: number, level: number) => [1, 2, 3, 4, 5, 6].map((seed) => drive(cup, seed, level).place);

describe("tracks", () => {
  it.each(CUPS.map((c) => [c.name, c] as const))("%s: the road is free, and gates and turbo strips lie on straights", (_, cup) => {
    const t = new Track(cup), w = new World(plan), o = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
    w.fences = t.barriers;
    for (let s = 0; s < t.length; s += 2) for (const side of [-2.4, 0, 2.4]) {
      const p = t.beside(s, side), up = t.high && Math.abs(p.z - FLYOVER.z) < 5;
      w.resolve(p.x, p.z, 0.8, w.groundHeight(p.x, p.z, up ? 9 : 0.5), o);
      expect(o.hit, `${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBe(false);
    }
    for (const g of t.gates) expect(t.at(g.at).bend).toBe(0);
    for (const g of t.strips) expect(t.at(g.at).bend).toBe(0);
    const far = t.gates.map((g) => g.at);
    far.slice(1).forEach((g, i) => expect(g - far[i]!).toBeGreaterThan(90));
    expect(far[far.length - 1]).toBeLessThan(t.length * cup.laps - 60);
  });
  it("the last cup goes through all ten worlds", () => {
    expect([...CUPS[2]!.worlds].sort((a, b) => a - b)).toEqual(STORY_ORDER.map((id) => STORIES[id].world).sort((a, b) => a - b));
  });
});

describe("races", () => {
  it("you start last, everybody finishes, and every gate opens its world in order", () => {
    const { race, events } = drive(0, 1, 0);
    expect(race.racers).toHaveLength(7);
    expect(events.filter((e) => e.type === "count").map((e) => e.type === "count" && e.left)).toEqual([3, 2, 1]);
    expect(events.flatMap((e) => (e.type === "gate" ? [e.world] : []))).toEqual(CUPS[0]!.worlds);
    expect(events.filter((e) => e.type === "finish")).toHaveLength(1);
    expect(race.racers.every((r) => r.time !== null)).toBe(true);
  });
  it("rivals are not perfect: they drive every race differently and make mistakes", () => {
    const times = [1, 2, 3].map((seed) => drive(0, seed, 0).race.racers[5]!.time!);
    expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(0.5);
    const { race } = drive(0, 4, 0), best = race.order()[0]!.time!, last = race.order()[6]!.time!;
    expect(last - best).toBeGreaterThan(4);
  });
  it("the first cup can be won with the ordinary engine", () => {
    expect(places(0, 0)).toContain(1);
  });
  it("the last cup cannot, but it can with a tuned one", () => {
    expect(Math.min(...places(2, 0))).toBeGreaterThan(3);
    expect(places(2, LEVELS)).toContain(1);
  });
  it("somebody far off the road is brought back", () => {
    const world = new World(plan), car = new Rickshaw(world), race = new Race(CUPS[0]!, world, car, { ...ORDINARY }, 2);
    for (let t = 0; t < 4; t += STEP) race.step(() => raceRules(0));
    car.place(0, 160, 0);
    for (let t = 0; t < 3; t += STEP) race.step(() => raceRules(0));
    expect(race.events.some((e) => e.type === "back")).toBe(true);
    expect(race.track.find(car.x, car.z, race.me.total).off).toBeLessThan(3);
  });
});

describe("money", () => {
  it("only the first three win money, and medals open the next cup", () => {
    expect([1, 2, 3, 4, 7].map((p) => prizeFor(CUPS[0]!, p))).toEqual([150, 75, 35, 0, 0]);
    expect(CUPS.map((c) => isOpen(c.id, {}))).toEqual([true, false, false]);
    expect(CUPS.map((c) => isOpen(c.id, { chowk: 3, lake: 5 }))).toEqual([true, true, false]);
  });
  it("tuning is expensive: five of the best rides never buy even the cheapest part", () => {
    const best = Math.max(...STORY_ORDER.map((id) => STORIES[id].fare)) * 1.5;
    const ordinary = 90;
    for (const p of PARTS) {
      expect(p.prices).toHaveLength(LEVELS);
      expect(p.prices[0]).toBeGreaterThan(ordinary * 5);
      p.prices.slice(1).forEach((q, i) => expect(q).toBeGreaterThan(p.prices[i]! * 1.4));
    }
    expect(Math.min(...PARTS.map((p) => p.prices[1]!))).toBeGreaterThan(best * 5);
  });
  it("a tuned engine is faster, and an ordinary one stays exactly as it was", () => {
    const top = (level: number) => {
      const car = new Rickshaw(new World(plan));
      car.tune = tuned({ engine: level, gears: level, tyres: level });
      car.place(-200, -180, 0);
      for (let t = 0; t < 6; t += STEP) car.step({ steer: 0, throttle: 1, drift: false });
      return car.forward;
    };
    expect(tuned({ engine: 0, gears: 0, tyres: 0 })).toEqual(ORDINARY);
    expect(top(0)).toBeLessThanOrEqual(20);
    expect(top(LEVELS)).toBeGreaterThan(23);
  });
});
