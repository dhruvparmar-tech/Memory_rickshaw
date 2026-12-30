import { describe, expect, it } from "vitest";
import { createPlan, FLYOVER } from "../src/sim/plan";
import { Rickshaw, STEP, type DriveInput } from "../src/sim/rickshaw";
import { CHAPTERS, FARES, MOON_PADS, PADS, RING, Rides, STORIES, STORY_ORDER, type Progress, type RideEvent, type StoryId } from "../src/sim/rides";
import { World } from "../src/sim/world";

const plan = createPlan();
const world = new World(plan);
const out = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
const free = (x: number, z: number, r: number, what: string) => {
  world.resolve(x, z, r, 0.1, out);
  if (out.hit) throw new Error(`${what} is blocked at ${x},${z}`);
};
const at = (p: { x: number; z: number }, y = 0, speed = 0) => ({ x: p.x, z: p.z, y, speed });
const wait = (r: Rides, s: number, p: { x: number; z: number; y: number; speed: number }) => {
  const e: RideEvent[] = [];
  for (let i = 0; i < s / STEP; i++) {
    r.step(STEP, p);
    e.push(...r.events.splice(0));
  }
  return e;
};
/** Plays one story from start to end by standing in the right places. */
function play(r: Rides, id: StoryId, slow = 0) {
  const s = STORIES[id];
  wait(r, 1.6, at(s.from));
  expect(r.state).toBe("riding");
  s.pieces.forEach((q, i) => wait(r, 0.1 + slow, at({ ...r.ride!.spots[i]! }, q.y > 3 ? 3 : 0, 10)));
  expect(r.ready).toBe(true);
  return wait(r, 2, at(s.to));
}

describe("places", () => {
  it("every stop is on open road and every person stands clear of walls", () => {
    const rides = new Rides(plan, { done: [], fares: 0 }, 1);
    for (const s of [...rides.stops, ...STORY_ORDER.flatMap((id) => [STORIES[id].from, STORIES[id].to])]) {
      free(s.x, s.z, 1.1, `ring ${s.name}`);
      free(s.px, s.pz, 0.35, `person at ${s.name}`);
      expect(Math.hypot(s.x - s.px, s.z - s.pz)).toBeLessThan(11);
    }
    expect(rides.stops.length).toBeGreaterThan(25);
  });

  it("every memory piece can be driven through", () => {
    for (const id of STORY_ORDER) for (const q of STORIES[id].pieces) for (let k = 0; k <= 20; k++) {
      const u = q.run ? k / 20 : 0;
      free(q.x + ((q.run?.x ?? q.x) - q.x) * u, q.z + ((q.run?.z ?? q.z) - q.z) * u, 1.6, `${id} piece`);
    }
  });

  it("story passengers never wait on top of each other", () => {
    for (const a of STORY_ORDER) for (const b of STORY_ORDER) if (a !== b) expect(Math.hypot(STORIES[a].from.x - STORIES[b].from.x, STORIES[a].from.z - STORIES[b].from.z), `${a} ${b}`).toBeGreaterThan(20);
  });

  it("the last ride holds one thing from every memory", () => {
    const kinds = new Set(STORIES.baba.pieces.map((q) => q.kind));
    for (const id of STORY_ORDER) expect(kinds.has(STORIES[id].pieces[0]!.kind), id).toBe(true);
  });

  it("no goal hides behind the flyover wall, where the arrow would point through it", () => {
    for (const id of STORY_ORDER) for (const q of [...STORIES[id].pieces, STORIES[id].from, STORIES[id].to]) {
      expect(q.x > FLYOVER.x0 - 4 && q.x < FLYOVER.x3 + 4 && Math.abs(q.z - FLYOVER.z) < 13 && (q.x < FLYOVER.x1 || q.x > FLYOVER.x2), `${id} ${q.x},${q.z}`).toBe(false);
    }
  });

  it("no goal lies on top of another", () => {
    for (const id of STORY_ORDER) {
      const s = STORIES[id];
      for (const q of s.pieces) for (const e of [s.from, s.to]) expect(Math.hypot(q.x - e.x, q.z - e.z)).toBeGreaterThan(RING + 5);
    }
  });
});

describe("rides", () => {
  it("Dadi is the only one waiting at first, then the city opens up", () => {
    const p: Progress = { done: [], fares: 0 };
    const r = new Rides(plan, p, 3);
    expect(r.waiting.map((w) => w.key)).toEqual(["dadi"]);
    play(r, "dadi");
    expect(p.done).toEqual(["dadi"]);
    expect(r.waiting.filter((w) => w.story).map((w) => w.key).sort()).toEqual(["captain", "chintu", "gulabo"]);
    expect(r.waiting.filter((w) => !w.story)).toHaveLength(4);
    play(r, "chintu");
    expect(r.openStories()).toEqual(["captain", "gulabo"]);
    play(r, "captain");
    play(r, "gulabo");
    for (const group of CHAPTERS.slice(2, -1)) {
      expect(r.openStories()).toEqual(group);
      for (const id of group) play(r, id);
    }
    expect(r.openStories()).toEqual(["baba"]);
    const end = play(r, "baba").find((e) => e.type === "done");
    expect(end?.type === "done" && end.result.firstTime).toBe(true);
    expect(r.openStories()).toEqual([...STORY_ORDER]);
  });

  it("a passenger at the place where the last ride ended waits a moment, then gets in", () => {
    const r = new Rides(plan, { done: [], fares: 0 }, 3);
    play(r, "dadi");
    const here = STORIES.dadi.to;
    r.waiting.push({ key: "x", story: null, look: 0, from: here, to: STORIES.dadi.from });
    wait(r, 2, at(here));
    expect(r.state).toBe("free");
    wait(r, 4, at(here));
    expect(r.state).not.toBe("free");
  });

  it("players who finished the first version of the game only see the new passengers", () => {
    const r = new Rides(plan, { done: ["dadi", "captain", "chintu", "baba"], fares: 3 }, 3);
    expect(r.openStories()).toEqual(["gulabo"]);
  });

  it("film reels roll away along the street, and can be caught where they are now", () => {
    const r = new Rides(plan, { done: ["dadi"], fares: 0 }, 3);
    r.waiting.push({ key: "rosie", story: STORIES.rosie, look: 0, from: STORIES.rosie.from, to: STORIES.rosie.to });
    wait(r, 1.6, at(STORIES.rosie.from));
    const before = { ...r.ride!.spots[0]! };
    wait(r, 3, at({ x: 0, z: 0 }, 0, 9));
    const now = { ...r.ride!.spots[0]! };
    expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeGreaterThan(8);
    expect(r.target({ x: 0, z: 0 })).toMatchObject(now);
    wait(r, 0.05, at(now, 0, 9));
    expect(r.ride!.got[0]).toBe(true);
  });

  it("you must stop to pick someone up", () => {
    const r = new Rides(plan, { done: [], fares: 0 }, 3);
    wait(r, 3, at(STORIES.dadi.from, 0, 12));
    expect(r.state).toBe("free");
  });

  it("the ride does not end before every piece is found", () => {
    const r = new Rides(plan, { done: [], fares: 0 }, 3);
    wait(r, 1.6, at(STORIES.dadi.from));
    wait(r, 3, at(STORIES.dadi.to));
    expect(r.state).toBe("riding");
  });

  it("high stars need a jump", () => {
    const r = new Rides(plan, { done: ["dadi"], fares: 0 }, 3);
    wait(r, 1.6, at(STORIES.chintu.from));
    expect(r.ride?.story?.id).toBe("chintu");
    const i = STORIES.chintu.pieces.findIndex((q) => q.y > 3), q = STORIES.chintu.pieces[i]!;
    wait(r, 0.5, at(q, 0, 10));
    expect(r.ride!.got[i]).toBe(false);
    wait(r, 0.1, at(q, 3, 10));
    expect(r.ride!.got[i]).toBe(true);
  });

  it("quick and smooth rides earn three stars and a tip; slow, bumpy ones earn one", () => {
    for (const [slow, bumps, stars] of [[0, 0, 3], [12, 6, 1]] as const) {
      const r = new Rides(plan, { done: [], fares: 0 }, 3);
      wait(r, 1.6, at(STORIES.dadi.from));
      for (let k = 0; k < bumps; k++) r.bump(9);
      for (const q of STORIES.dadi.pieces) wait(r, 0.1 + slow, at(q, 0, 10));
      const e = wait(r, 2, at(STORIES.dadi.to)).find((q) => q.type === "done")!;
      if (e.type !== "done") throw new Error();
      expect(e.result.stars).toBe(stars);
      expect(e.result.tip > 0).toBe(stars === 3);
    }
  });

  it("quick fares never end, and always go somewhere else", () => {
    const p: Progress = { done: ["dadi"], fares: 0 };
    const r = new Rides(plan, p, 9);
    for (let n = 0; n < 40; n++) {
      const w = r.waiting.find((q) => !q.story)!;
      expect(Math.hypot(w.from.x - w.to.x, w.from.z - w.to.z)).toBeGreaterThan(100);
      expect(FARES[w.look]).toBeDefined();
      wait(r, 0.05, at({ x: 999, z: 999 }, 0, 9)); // Drive away from the last stop first.
      wait(r, 1.6, at(w.from));
      const e = wait(r, 2, at(w.to)).find((q) => q.type === "done")!;
      expect(e.type === "done" && e.result.fare).toBeGreaterThanOrEqual(20);
      expect(new Set(r.waiting.map((q) => `${q.from.x},${q.from.z}`)).size).toBe(r.waiting.length);
    }
    expect(p.fares).toBe(40);
  });
});

describe("driving inside a memory", () => {
  const go: DriveInput = { steer: 0, throttle: 1, drift: false };
  it("floats in the sea and never sinks or leaves the city", () => {
    const r = new Rickshaw(world);
    r.rules = { sea: true, gravity: 24, bounce: 1.4, pads: [] };
    r.place(190, -100, Math.PI / 2);
    for (let i = 0; i < 12 / STEP; i++) {
      r.step(go);
      expect(r.y).toBeGreaterThan(-0.05);
      expect(r.x).toBeLessThanOrEqual(236);
    }
    expect(r.floating).toBe(true);
    expect(r.events.some((e) => e.type === "splash")).toBe(false);
  });

  it("ice is slippery, and the rickshaw still gets round the corner", () => {
    const slide = [1, 0.26].map((grip) => {
      const r = new Rickshaw(world);
      r.rules = { sea: false, gravity: 24, bounce: 1.35, pads: [], grip };
      r.place(0, 20, 0);
      r.vz = 0;
      r.vx = 12;
      for (let i = 0; i < 0.3 / STEP; i++) r.step({ steer: 0, throttle: 0, drift: false });
      return Math.abs(r.slide);
    });
    expect(slide[1]).toBeGreaterThan(slide[0]! * 4);
  });

  it("a turbo gate makes the rickshaw faster than its engine can", () => {
    const r = new Rickshaw(world);
    r.place(110, 0, Math.PI);
    r.turbo(1.5);
    for (let i = 0; i < 1.2 / STEP; i++) r.step(go);
    expect(Math.hypot(r.vx, r.vz)).toBeGreaterThan(24);
  });

  it.each([["trampoline", { sea: false, gravity: 16, bounce: 1.75, pads: PADS }, 4.6], ["moon pad", { sea: false, gravity: 9, bounce: 1.4, pads: MOON_PADS, lift: 10.4, grip: 0.7 }, 6]] as const)("every %s throws the rickshaw high enough to reach its goal, but not over the houses", (_, rules, high) => {
    expect(rules.pads.length).toBeGreaterThan(2);
    for (const pad of rules.pads) {
      const r = new Rickshaw(world);
      r.rules = rules;
      let reached = false;
      for (const h of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        r.place(pad.x - Math.sin(h) * 14, pad.z - Math.cos(h) * 14, h);
        r.vx = Math.sin(h) * 13;
        r.vz = Math.cos(h) * 13;
        for (let i = 0; i < 2 / STEP; i++) {
          r.step(go);
          if (Math.hypot(r.x - pad.x, r.z - pad.z) < 4.6 && r.y > high - 3.1) reached = true;
          expect(r.y).toBeLessThan(7);
        }
      }
      expect(reached).toBe(true);
    }
  });
});
