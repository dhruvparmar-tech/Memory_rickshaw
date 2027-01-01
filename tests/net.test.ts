import { describe, expect, it } from "vitest";
import { cleanCode, cleanName, COURSES, GRACE, packPose, RATE, readMessage, readPose, SEATS, type Pose, type Result, type ToClient } from "../src/net/protocol";
import { judgeFor, Purse } from "../src/net/referee";
import { Room, type Link } from "../src/net/room";
import { Smooth } from "../src/net/smooth";
import { createPlan } from "../src/sim/plan";
import { CUPS, Race } from "../src/sim/race";
import { ORDINARY, Rickshaw, STEP, STREET } from "../src/sim/rickshaw";
import { levelOf, type SkyLevelId } from "../src/sim/sky/levels";
import { PLAIN } from "../src/sim/sky/rig";
import { robot, SkyRun } from "../src/sim/sky/run";
import { World } from "../src/sim/world";

const world = new World(createPlan());
const poseOf = (c: Rickshaw): Pose => packPose([c.x, c.y, c.z], [Math.sin(c.heading), 0, Math.cos(c.heading)], [0, 1, 0], c.forward, 0, 0);
const at = (x: number, y: number, z: number): Pose => packPose([x, y, z], [0, 0, 1], [0, 1, 0], 10, 0, 0);

describe("messages", () => {
  it("throws nonsense away", () => {
    for (const t of ["", "{", "null", "[]", "5", '{"t":"win"}', '{"t":"p","c":1,"e":0,"g":0,"p":[1,2]}', '{"t":"make","mode":"race","course":"nowhere"}', '{"t":"p","c":1,"e":-1,"g":0,"p":[0,0,0,0,0,1,0,1,0,0,0,0]}']) expect(readMessage(t), t).toBeNull();
    expect(readMessage('{"t":"p","c":1,"e":0,"g":0,"p":[0,0,0,0,0,1,0,1,0,0,0,0]}')).not.toBeNull();
    expect(readPose([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0])).toBeNull();
    expect(readPose([1e9, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0])).toBeNull();
  });
  it("cleans names and codes, in every language", () => {
    expect(cleanName("  Rani \u202e <b>  ")).toBe("Rani b");
    expect(cleanName("चाय वाला")).toBe("चाय वाला");
    expect(cleanName("")).toBe("Driver");
    expect([...cleanName("x".repeat(90))].length).toBe(16);
    expect(cleanCode(" ab c-2 3xyz")).toBe("ABC23");
  });
});

describe("the referee", () => {
  it("agrees with an honest race in the city, at 15 positions a second", () => {
    for (const cup of CUPS) {
      const race = new Race(cup, world, new Rickshaw(world), ORDINARY, 5), r = race.racers[4]!, judge = judgeFor(cup.id), s = judge.begin(1), purse = new Purse(judge.limit, 0);
      s.at = [r.car.x, r.car.y, r.car.z];
      s.done = r.total;
      let time: number | null = null, last = 0, ms = 0;
      for (let i = 0; i < 60 * 300 && time === null; i++) {
        race.step(() => STREET);
        ms += STEP * 1000;
        if (i % 4 || !race.running) continue;
        const p = poseOf(r.car), far = Math.hypot(p[0] - s.at[0], p[1] - s.at[1], p[2] - s.at[2]);
        expect(purse.spend(far, ms), `${cup.id} ${race.clock}`).toBe(true);
        const home = judge.move(s, p);
        if (home !== null) time = last + (race.clock - last) * home;
        last = race.clock;
      }
      expect(time, cup.id).not.toBeNull();
      expect(Math.abs(time! - r.time!), cup.id).toBeLessThan(0.15);
    }
  }, 60_000);

  it("agrees with an honest run on every rooftop and sky level", () => {
    for (const c of COURSES.filter((q) => q.sky && q.group !== "Derby")) {
      const run = new SkyRun(levelOf(c.id as SkyLevelId).draw(), PLAIN, false, { seed: 1 }), judge = judgeFor(c.id), s = judge.begin(0), purse = new Purse(judge.limit, 0);
      let time: number | null = null, last = 0, ms = 0;
      for (let i = 0; i < 60 * 200 && time === null; i++) {
        run.step(robot(run));
        ms += STEP * 1000;
        if (i % 4 || run.clock < 0) continue;
        const g = run.rig, p = packPose(g.p, g.fwd, g.up, g.speed, 0, 0), far = Math.hypot(p[0] - s.at[0], p[1] - s.at[1], p[2] - s.at[2]), clock = run.clock + (run.finished === null ? 0 : (i % 4) * STEP);
        expect(purse.spend(far, ms), `${c.id} at ${clock.toFixed(1)}: ${far.toFixed(1)} m`).toBe(true);
        const home = judge.move(s, p);
        if (home !== null) time = last + (1 / 15) * home;
        last = clock;
      }
      expect(time, c.id).not.toBeNull();
      expect(Math.abs(time! - run.finished!), c.id).toBeLessThan(0.15);
    }
  }, 60_000);
});

/* -------------------------------------------------------------------- rooms */

class Guest implements Link {
  got: ToClient[] = [];
  id = 0;
  key = "";
  epoch = 0;
  send(m: ToClient) {
    this.got.push(m);
    if (m.t === "in") [this.id, this.key] = [m.you, m.key];
    if (m.t === "fix") this.epoch = m.e;
  }
  last<T extends ToClient["t"]>(t: T) {
    return this.got.filter((m): m is Extract<ToClient, { t: T }> => m.t === t).at(-1);
  }
}
const who = (name: string) => ({ name, paint: "classic", vehicle: "classic" });
let n = 0;
const room = (mode: "race" | "roam" = "race", course: "chowk" | "highway" = "chowk") => new Room("ABCDE", mode, course, true, () => `key-${++n}-and-some-more`);
function two(course: "chowk" | "highway" = "chowk") {
  const r = room("race", course), a = new Guest(), b = new Guest();
  r.join(a, who("Asha"), 0);
  r.join(b, who("Bablu"), 0);
  r.hear(a.id, { t: "ready", on: true }, 10);
  r.hear(b.id, { t: "ready", on: true }, 20);
  r.tick(30);
  return { r, a, b, start: a.last("start")!.at };
}
/** Drives along the middle of the track, honestly, at a steady speed. */
function drive(r: Room, g: Guest, from: number, to: number, speed: number, s0: number) {
  const track = new Race(CUPS[0]!, world, new Rickshaw(world), ORDINARY, 1).track;
  let s = s0;
  for (let t = from; t < to; t += 1000 / RATE) {
    s += speed / RATE;
    const p = track.at(s);
    r.hear(g.id, { t: "p", c: t, e: g.epoch, g: 0, p: at(p.x, 0, p.z) }, t);
  }
  return s;
}

describe("a room", () => {
  it("starts only when two people are there and all are ready", () => {
    const r = room(), a = new Guest(), b = new Guest();
    r.join(a, who("Asha"), 0);
    r.hear(a.id, { t: "ready", on: true }, 1);
    r.tick(2);
    expect(a.last("start")).toBeUndefined();
    r.join(b, who("Asha"), 3);
    r.tick(4);
    expect(a.last("room")!.room.seats.map((s) => s.name)).toEqual(["Asha", "Asha 2"]);
    r.hear(b.id, { t: "ready", on: true }, 5);
    expect(a.last("start")!.at).toBe(b.last("start")!.at);
    expect(a.last("start")!.grid).toEqual([a.id, b.id]);
  });
  it("is full at some point, and only the host chooses the road", () => {
    const r = room(), all = Array.from({ length: SEATS }, () => new Guest());
    for (const g of all) expect(r.join(g, who("X"), 0)).not.toBeNull();
    expect(r.join(new Guest(), who("X"), 0)).toBeNull();
    r.hear(all[1]!.id, { t: "course", course: "lake" }, 1);
    expect(r.info().course).toBe("chowk");
    r.hear(all[1]!.id, { t: "ready", on: true }, 1);
    r.hear(all[0]!.id, { t: "course", course: "lake" }, 1);
    expect(r.info().course).toBe("lake");
    expect(r.info().seats[1]!.ready).toBe(false);
  });
  it("decides the places itself and tells everybody the same", () => {
    const { r, a, b, start } = two(), goal = judgeFor("chowk").goal;
    const fast = (goal + 12) / 25, slow = (goal + 12) / 20;
    drive(r, a, start, start + fast * 1000, 25, -5);
    drive(r, b, start, start + slow * 1000, 20, -7);
    const ends = [a, b].map((g) => g.last("end")!);
    expect(ends[0]).toEqual(ends[1]);
    expect(ends[0]!.list.map((q: Result) => [q.name, q.place, q.prize])).toEqual([["Asha", 1, 120], ["Bablu", 2, 70]]);
    expect(ends[0]!.list[0]!.time!).toBeCloseTo((goal + 5) / 25, 0);
    r.tick(start + 1e5);
    expect(r.info().state).toBe("lobby");
  });
  it("does not believe a jump to the finish, a start before the start, or many small jumps", () => {
    const { r, a, start } = two(), t = new Race(CUPS[0]!, world, new Rickshaw(world), ORDINARY, 1).track;
    // Driving before "go" does not count.
    drive(r, a, start - 3000, start - 100, 20, -5);
    const near = t.at(-5);
    r.hear(a.id, { t: "p", c: start, e: a.epoch, g: 0, p: at(near.x, 0, near.z) }, start);
    const q = t.at(200), before = a.epoch;
    r.hear(a.id, { t: "p", c: start + 50, e: a.epoch, g: 0, p: at(q.x, 0, q.z) }, start + 50);
    expect(a.epoch).toBe(before + 1);
    expect(a.last("fix")!.done).toBeLessThan(5);
    // "Put me back" and a hop forward, again and again: no faster than driving.
    let s = a.last("fix")!.done, e = a.epoch;
    for (let i = 1; i <= 100; i++) {
      const now = start + 50 + i * 30, p = t.at(s + 25);
      r.hear(a.id, { t: "back", e: ++e }, now);
      r.hear(a.id, { t: "p", c: now, e, g: 0, p: at(p.x, 0, p.z) }, now);
      if (a.epoch > e) [e, s] = [a.epoch, a.last("fix")!.done];
      else s += 25;
    }
    r.tick(start + 4000);
    expect(s).toBeLessThan(36 * 3.05 + 75);
    expect(a.last("end")).toBeUndefined();
  });
  it("shows the door to somebody who only sends impossible positions", () => {
    const { r, a, start } = two();
    let ok = true;
    for (let i = 0; i < 40 && ok; i++) ok = r.hear(a.id, { t: "p", c: start, e: a.epoch, g: 0, p: at(i % 2 ? 900 : -900, 0, 900) }, start + i);
    expect(ok).toBe(false);
  });
  it("sends a game back that skipped a gate in the sky", () => {
    const { r, a, start } = two("highway"), g = levelOf("highway").draw().gates.find((q) => q.kind === "start")!;
    for (let t = start; t < start + 3000; t += 66) r.hear(a.id, { t: "p", c: t, e: a.epoch, g: 2, p: at(...g.p) }, t);
    expect(a.last("fix")!.done).toBe(0);
    expect(a.got.filter((m) => m.t === "fix").length).toBeGreaterThan(1);
  });
  it("keeps a seat for a while when the line breaks, and the race goes on", () => {
    const { r, a, b, start } = two();
    const s = drive(r, a, start, start + 4000, 20, -5);
    r.lose(a.id, a, start + 4000);
    r.tick(start + 5000);
    expect(b.last("room")!.room.seats[0]!.here).toBe(false);
    const a2 = new Guest();
    expect(r.again(a2, "wrong")).toBeNull();
    expect(r.again(a2, a.key)).toBe(a.id);
    expect(a2.last("start")!.at).toBe(start);
    expect(a2.last("fix")!.done).toBeCloseTo(s, -1);
    r.lose(a2.id, a2, start + 8000);
    r.tick(start + 8000 + GRACE * 1000 + 50);
    expect(r.size).toBe(1);
    // The other one can still finish, and the one who left is in the list without a time.
    const goal = judgeFor("chowk").goal;
    drive(r, b, start, start + ((goal + 12) / 20) * 1000, 20, -7);
    expect(b.last("end")!.list.map((q) => [q.name, q.time === null])).toEqual([["Bablu", false], ["Asha", true]]);
  });
  it("shows everybody where the others are in free roam", () => {
    const r = room("roam"), a = new Guest(), b = new Guest();
    r.join(a, who("Asha"), 0);
    r.join(b, who("Bablu"), 0);
    r.hear(a.id, { t: "p", c: 100, e: 0, g: 0, p: at(12, 0, 30) }, 100);
    r.tick(200);
    expect(b.last("s")!.r).toEqual([[a.id, 0, 100, at(12, 0, 30)]]);
  });
});

describe("smooth", () => {
  it("moves evenly between two positions, guesses for a moment and then stops", () => {
    const s = new Smooth();
    s.add(0, at(0, 0, 0));
    s.add(100, at(0, 0, 2));
    s.add(50, at(9, 9, 9));
    expect(s.at(50)!.p[2]).toBeCloseTo(1);
    expect(s.at(200)!.p[2]).toBeCloseTo(4);
    expect(s.at(5000)!.p[2]).toBeCloseTo(2 + 20 * 0.28);
  });
  it("does not fly across the map after somebody was put back", () => {
    const s = new Smooth();
    s.add(0, at(0, 0, 0));
    s.add(66, at(0, 0, 90));
    expect(s.at(33)!.p[2]).toBe(0);
    expect(s.at(70)!.p[2]).toBe(90);
  });
});
