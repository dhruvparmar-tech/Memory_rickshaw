import { describe, expect, it } from "vitest";
import { Ghost } from "../src/sim/ghost";
import { hillHeight } from "../src/sim/hills";
import { createPlan } from "../src/sim/plan";
import { LINES, Passenger } from "../src/sim/reactions";
import { Rickshaw, STEP } from "../src/sim/rickshaw";
import { Rng } from "../src/sim/rng";
import { Weather } from "../src/sim/weather";
import { World } from "../src/sim/world";
import { ALL_LEVELS, type SkyLevel } from "../src/sim/sky/levels";
import { damage, DERBIES } from "../src/sim/sky/derby";
import { GIANTS } from "../src/sim/sky/giant";
import { Rides } from "../src/sim/rides";
import { bill, COMPANY, KINDS, offers, Taxi, type Job } from "../src/sim/taxi";
import { ROOFS } from "../src/sim/sky/roofs";
import { PLAIN } from "../src/sim/sky/rig";
import { robot, SkyRun } from "../src/sim/sky/run";

const visit = (l: SkyLevel, seed = 1) => new SkyRun(l.draw(), { ...PLAIN }, false, { rivals: l.rivals, size: l.size, smash: l.smash, limit: l.limit, seed });
function drive(l: SkyLevel, seed = 1, more = 0) {
  const run = visit(l, seed), log: string[] = [];
  for (let t = 0; t < 240 && run.finished === null && !run.over; t += STEP) {
    run.step(robot(run));
    for (const e of run.events.splice(0)) if (e.type === "fall" || e.type === "crash" || e.type === "missed") log.push(`${e.type} ${run.clock.toFixed(1)}s gate ${run.passed} at ${run.rig.p.map((q) => q.toFixed(0))}`);
  }
  for (let t = 0; t < more; t += STEP) run.step(robot(run));
  return { run, log };
}
const say = (l: SkyLevel, run: SkyRun, log: string[]) => `${l.id} time ${run.finished?.toFixed(1)} over ${run.over} gates ${run.passed}/${run.checks} falls ${run.falls} smashed ${run.smashed}/${run.layout.toys?.length} place ${run.place} rivals ${run.rivals.map((r) => r.time?.toFixed(1) ?? `g${r.passed}`).join()} | ${log.slice(0, 4).join(" | ")}`;

describe("rooftop races", () => {
  it.each(ROOFS.map((l) => [l.name, l] as const))("%s: the robot and its rivals all arrive", (_, l) => {
    // Alone the track must be clean. With rivals there is pushing, and somebody may fall once or twice.
    const alone = drive({ ...l, rivals: 0 });
    expect(alone.log).toEqual([]);
    expect(alone.run.finished).not.toBeNull();
    const { run, log } = drive(l, 1, 45);
    const text = say(l, run, log) + ` alone ${alone.run.finished!.toFixed(1)}`;
    if (import.meta.env.VITE_SKY) console.log(text);
    expect(run.finished, text).not.toBeNull();
    expect(run.falls, text).toBeLessThan(4);
    expect(run.rivals.every((r) => r.time !== null), text).toBe(true);
  });
  it("stand on the ground, and nobody can fall for ever", () => {
    for (const l of ROOFS) {
      for (const r of l.draw().ribbons) for (const n of r.nodes) expect(n.p[1]).toBeGreaterThan(hillHeight(n.p[0], n.p[2]) + 8);
      const run = visit(l);
      for (let t = 0; t < 14; t += STEP) run.step({ steer: 1, throttle: 1, drift: false, nitro: false });
      expect(run.falls, l.id).toBeGreaterThan(0);
      for (let t = 0; t < 3 && !run.rig.grounded; t += STEP) run.step({ steer: 0, throttle: 0, drift: false, nitro: false });
      expect(run.rig.grounded).toBe(true);
    }
  });
});
describe("giant rickshaw", () => {
  it.each(GIANTS.map((l) => [l.name, l] as const))("%s can be finished", (_, l) => {
    const { run, log } = drive(l);
    const text = say(l, run, log);
    if (import.meta.env.VITE_SKY) console.log(text);
    expect(run.finished, text).not.toBeNull();
  });
  it("is slower to turn than the ordinary one, and stays inside its walls", () => {
    const run = visit(GIANTS[0]!), small = new SkyRun(GIANTS[0]!.draw(), { ...PLAIN });
    for (const r of [run, small]) {
      r.clock = 0;
      for (let t = 0; t < 1.2; t += STEP) r.step({ steer: 1, throttle: 1, drift: false, nitro: false });
    }
    expect(Math.abs(run.rig.yaw)).toBeLessThan(Math.abs(small.rig.yaw) * 0.75);
    for (let t = 0; t < 40; t += STEP) run.step({ steer: Math.sin(t) * 0.3, throttle: 1, drift: false, nitro: true });
    expect(run.falls).toBe(0);
    expect(Math.abs(run.rig.p[0])).toBeLessThan(131);
  });
});
describe("ghosts", () => {
  it("drive the same way again, and know who is ahead", () => {
    const { run } = drive(ROOFS[0]!), file = run.tape.pack(run.finished!, "2027-01-01", "classic");
    expect(file.data.length).toBeLessThan(9000);
    const g = Ghost.read(JSON.parse(JSON.stringify(file)))!;
    const again = visit(ROOFS[0]!);
    let worst = 0, gap = 9;
    while (again.finished === null) {
      again.step(robot(again));
      if (again.clock < 0.2) continue;
      const q = g.at(again.clock);
      worst = Math.max(worst, Math.hypot(...q.p.map((v, i) => v - again.rig.p[i]!)));
      gap = g.gap(again.clock + 2, again.rig.p) ?? gap;
    }
    // Rivals push a little differently each time, so the paths are close and not equal.
    expect(worst).toBeLessThan(12);
    expect(gap).toBeGreaterThan(1.4);
    expect(gap).toBeLessThan(2.6);
  });
  it("damaged files are ignored", () => {
    for (const f of [null, 3, {}, { v: 1, time: 3, data: "%%%" }, { v: 9, time: 3, data: "AAAA" }, { v: 1, time: 3, data: "AAAA" }]) expect(Ghost.read(f)).toBeNull();
  });
});
it("every level has its own name for the save", () => {
  expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(ALL_LEVELS.length);
});

describe("weather", () => {
  it("changes by itself, slowly, and always stays within its limits", () => {
    const w = new Weather(4), seen = new Set<string>();
    let wet = 0, jump = 0;
    for (let t = 0; t < 3600; t += STEP * 3) {
      w.step(STEP * 3, true, true);
      seen.add(w.now);
      jump = Math.max(jump, Math.abs(w.air.wet - wet));
      wet = w.air.wet;
      for (const v of Object.values(w.air)) expect(v >= 0 && v <= 1).toBe(true);
      expect(w.grip).toBeGreaterThanOrEqual(0.7);
    }
    expect(seen.size).toBeGreaterThan(3);
    expect(jump).toBeLessThan(0.02);
    expect(w.hour).toBeGreaterThanOrEqual(0);
    expect(w.hour).toBeLessThan(24);
  });
  it("a wet road makes brakes longer and corners wider, but you can still drive", () => {
    const plan = createPlan(), world = new World(plan);
    const test = (wet: number) => {
      world.wet = wet;
      const r = new Rickshaw(world);
      r.place(-45, -110, 0);
      r.vz = 20;
      let d = 0;
      for (let t = 0; t < 3 && r.forward >= 0 && (t < 0.1 || r.forward > 0.2); t += STEP) {
        r.step({ steer: 0, throttle: -1, drift: false });
        d = r.z + 110;
      }
      return d;
    };
    expect(test(1)).toBeGreaterThan(test(0) * 1.15);
    expect(test(1)).toBeLessThan(test(0) * 1.6);
  });
});
describe("passengers", () => {
  it("do not repeat themselves, and do not talk without a pause", () => {
    const p = new Passenger(false, new Rng(2)), said: [number, string][] = [];
    for (let t = 0; t < 400; t += STEP) {
      const line = p.step(STEP, true) ?? (Math.floor(t * 2) % 7 === 0 ? p.on("drift") : null);
      if (line) said.push([t, line]);
    }
    expect(said.length).toBeGreaterThan(10);
    said.slice(1).forEach(([t, line], i) => {
      expect(t - said[i]![0]).toBeGreaterThan(4);
      expect(line).not.toBe(said[i]![1]);
    });
    const drift = said.map((s) => s[1]).filter((s) => LINES.drift.some((l) => l[0] === s));
    expect(new Set(drift.slice(0, LINES.drift.length)).size).toBe(Math.min(drift.length, LINES.drift.length));
  });
  it("shy ones lose their mood, brave ones like it, and crashes please nobody", () => {
    const shy = new Passenger(false), brave = new Passenger(true);
    for (const p of [shy, brave]) for (const c of ["jump", "drift", "fast"] as const) p.on(c);
    expect(shy.mood).toBeLessThan(65);
    expect(brave.mood).toBeGreaterThan(85);
    brave.on("crash");
    expect(brave.mood).toBeLessThan(82);
  });
  it("every line exists in both languages, and the Hindi is written in Devanagari", () => {
    for (const list of Object.values(LINES)) for (const [a, b] of list) {
      expect(a).toMatch(/^[ -~]+$/);
      expect(b).toMatch(/[ऀ-ॿ]/);
    }
  });
});

describe("destruction derby", () => {
  it.each(DERBIES.map((l) => [l.name, l] as const))("%s: rounds end, somebody wins, and health only goes down", (_, l) => {
    const places: number[] = [];
    for (const seed of [1, 2, 3, 4]) {
      const run = new SkyRun(l.draw(), { ...PLAIN }, false, { derby: l.derby, limit: l.limit, seed });
      const before = run.derby!.all.map(() => 100);
      let hits = 0;
      for (let t = 0; t < 130 && run.finished === null && !run.over; t += STEP) {
        run.step(robot(run));
        for (const e of run.events.splice(0)) if (e.type === "smack") hits++;
        run.derby!.all.forEach((f, i) => {
          expect(f.health).toBeLessThanOrEqual(before[i]!);
          before[i] = f.health;
          expect(Math.abs(f.rig.p[0])).toBeLessThan(60);
          expect(f.rig.p[1]).toBeGreaterThan(299);
        });
      }
      expect(run.finished !== null || run.over).toBe(true);
      expect(hits).toBeGreaterThan(6);
      places.push(run.place);
    }
    expect(Math.min(...places)).toBeLessThanOrEqual(l.derby!);
  });
  it("a hit in the side hurts more than one on the nose", () => {
    const rig = visit(ROOFS[0]!).rig;
    rig.place({ p: [0, 0, 0], t: [0, 0, 1], n: [0, 1, 0] });
    expect(damage(20, rig, [1, 0, 0])).toBeGreaterThan(damage(20, rig, [0, 0, 1]) * 2);
    expect(damage(3, rig, [1, 0, 0])).toBe(0);
  });
});
describe("taxi company", () => {
  const plan = createPlan(), stops = new Rides(plan, { done: [], fares: 0 }, 1).stops;
  it("a bigger company gets more kinds of work, and better paid", () => {
    const kinds = (level: number) => new Set(Array.from({ length: 60 }, (_, i) => offers(stops, level, { x: 0, z: 0 }, new Rng(i + 1))).flat().map((j) => j.kind));
    expect([...kinds(1)].sort()).toEqual(["package", "ride"]);
    expect(kinds(COMPANY.length).size).toBe(Object.keys(KINDS).length);
    for (let i = 1; i < COMPANY.length; i++) expect(COMPANY[i]!.cost).toBeGreaterThan(COMPANY[i - 1]!.cost);
    for (const j of offers(stops, 6, { x: 0, z: 0 }, new Rng(4))) {
      expect(j.pay).toBeGreaterThan(15);
      expect(j.stops.length).toBe(KINDS[j.kind].legs + 1);
    }
  });
  it("a job is done stop by stop; late or broken goods are not paid", () => {
    const go = (j: Job, speed: number, bump = 0) => {
      const t = new Taxi(j), p = { x: 0, z: 0, speed: 0 };
      for (let k = 0; k < bump; k++) t.bump(9);
      for (let s = 0; s < 600 && !t.over; s += 0.1) {
        const q = t.target, d = Math.hypot(q.x - p.x, q.z - p.z), m = Math.min(d, speed * 0.1);
        if (d > 1) {
          p.x += ((q.x - p.x) / d) * m;
          p.z += ((q.z - p.z) / d) * m;
          p.speed = speed;
        } else p.speed = 0;
        t.step(0.1, p);
        if (t.at === 1 && bump) while (bump-- > 0) t.bump(9);
      }
      return t.events.map((e) => e.type);
    };
    const find = (kind: string) => Array.from({ length: 60 }, (_, i) => offers(stops, 6, { x: 0, z: 0 }, new Rng(i + 1))).flat().find((j) => j.kind === kind)!;
    expect(go(find("stops"), 15)).toEqual(["stop", "stop", "stop", "stop", "done"]);
    expect(go(find("medicine"), 3)).toContain("late");
    expect(go(find("medicine"), 19)).toContain("done");
    expect(go(find("safe"), 15, 5)).toContain("broken");
  });
  it("quick, gentle and friendly is worth more", () => {
    const j = offers(stops, 1, { x: 0, z: 0 }, new Rng(2)).find((q) => q.kind === "ride")!;
    const good = bill(j, 20, 95, 0), bad = bill(j, 300, 10, 9);
    expect(good.total).toBeGreaterThan(j.pay);
    expect(bad.total).toBeLessThan(j.pay);
    expect(bad.total).toBeGreaterThan(0);
    expect(good.stars).toBe(3);
  });
});
