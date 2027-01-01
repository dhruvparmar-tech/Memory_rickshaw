import { describe, expect, it } from "vitest";
import { Ghost } from "../src/sim/ghost";
import { hillHeight } from "../src/sim/hills";
import { STEP } from "../src/sim/rickshaw";
import { ALL_LEVELS, type SkyLevel } from "../src/sim/sky/levels";
import { GIANTS } from "../src/sim/sky/giant";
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
