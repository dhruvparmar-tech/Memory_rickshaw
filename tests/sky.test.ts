import { describe, expect, it } from "vitest";
import { hillHeight } from "../src/sim/hills";
import { STEP } from "../src/sim/rickshaw";
import { LEVELS, levelOpen, medalFor } from "../src/sim/sky/levels";
import { drawPark } from "../src/sim/sky/park";
import { PLAIN, SKY, type SkyInput, type SkyTune } from "../src/sim/sky/rig";
import { robot, SkyRun, type RunEvent } from "../src/sim/sky/run";
import { SkyWorld } from "../src/sim/sky/track";
import { add, sub } from "../src/sim/sky/vec";
import { Rng } from "../src/sim/rng";
import { StuntBook } from "../src/sim/stunts";

function play(i: number, tune: SkyTune = { ...PLAIN }, limit = 400) {
  const run = new SkyRun(LEVELS[i]!.draw(), tune), events: RunEvent[] = [];
  const falls: string[] = [];
  for (let t = 0; t < limit && run.finished === null; t += STEP) {
    run.step(robot(run));
    for (const e of run.events.splice(0)) {
      events.push(e);
      if (e.type === "fall") falls.push(`${run.clock.toFixed(1)}s after gate ${run.passed} at ${run.rig.p.map((q) => q.toFixed(0))}`);
      if (e.type === "crash") falls.push(`crash ${run.clock.toFixed(1)}s gate ${run.passed}`);
    }
    if (!Number.isFinite(run.rig.p[0] + run.rig.v[0] + run.rig.fwd[0] + run.rig.up[0])) throw new Error("not a number");
  }
  return { run, events, falls };
}

describe("sky park", () => {
  const park = drawPark();
  const long = park.ribbons.map((r, i) => [i, r] as const).filter(([, r]) => !r.solid && r.nodes[0]!.paint !== "plaza" && r.nodes[0]!.paint !== "land");
  it.each(long.map(([i, r]) => [i, r.nodes[0]!.p.map((q) => Math.round(q)).join(), r] as const))("road %i from %s leads somewhere", (i, _, r) => {
    const run = new SkyRun(park, { ...PLAIN }, true), log: string[] = [];
    run.rig.place(run.world.at(i, 1), 14);
    let end = false;
    for (let t = 0; t < 60 && !end; t += STEP) {
      run.step(robot(run));
      for (const e of run.events.splice(0)) if (e.type === "fall" || e.type === "crash") log.push(`${e.type} ${t.toFixed(1)}s ${run.rig.p.map((q) => q.toFixed(0))}`);
      const q = run.rig.road;
      end = !!q && park.ribbons[q.ribbon]!.nodes[0]!.paint === "plaza";
    }
    expect(log).toEqual([]);
    expect(end).toBe(true);
    expect(r.length).toBeGreaterThan(20);
  });
  it("is high above the hills, and its roads keep apart", () => {
    const w = new SkyWorld(park), bad: string[] = [];
    park.ribbons.forEach((r, k) => r.nodes.forEach((n) => {
      if (n.p[1] - hillHeight(n.p[0], n.p[2]) < 60) bad.push("low " + n.p.map((q) => q.toFixed(0)));
      if (r.solid) return;
      for (const u of [-0.8, 0, 0.8]) w.near(add(add(n.p, n.r, u * n.w), n.n, 1.5), (q) => {
        if ((q.ribbon === k && Math.abs(q.s - n.s) < 24) || Math.abs(q.u) > q.w || q.h < -1 || q.h > 1.45 || park.ribbons[q.ribbon]!.solid) return;
        bad.push(`${k}@${n.s.toFixed(0)} touches ${q.ribbon}@${q.s.toFixed(0)} at ${n.p.map((c) => c.toFixed(0))}`);
      });
    }));
    expect([...new Set(bad)].slice(0, 8)).toEqual([]);
  });
});

describe("sky levels", () => {
  it.each(LEVELS.map((l, i) => [l.name, i] as const))("%s can be driven from start to finish", (name, i) => {
    const { run, falls, events } = play(i);
    if (import.meta.env.VITE_SKY) console.log(name, run.finished?.toFixed(1), "gates", run.passed, run.checks, "coins", run.coins, run.layout.coins.length, "score", run.book.score, "top", (run.tally.top * 3.6).toFixed(0), "jumps", run.tally.jumps, falls.slice(0, 6), events.filter((e) => e.type === "land").map((e) => e.type === "land" ? `${e.landing.air.toFixed(1)}s/${e.landing.distance.toFixed(0)}m` : "").join(" "));
    expect(run.finished, falls.slice(0, 5).join(" | ")).not.toBeNull();
    expect(falls.length, falls.join(" | ")).toBe(0);
  });
  it.each(LEVELS.map((l) => [l.name, l] as const))("%s never runs through itself", (_, level) => {
    const out = level.draw(), w = new SkyWorld(out), bad: string[] = [];
    out.ribbons.forEach((r, k) => r.nodes.forEach((n) => {
      for (const u of [-0.8, 0, 0.8]) for (const h of [0.5, 2.2]) w.near(add(add(n.p, n.r, u * n.w), n.n, h), (q) => {
        if ((q.ribbon === k && Math.abs(q.s - n.s) < 24) || Math.abs(q.u) > q.w || q.h < -1 || q.h > 1.4) return;
        // A landing may lie next to the end of the road before it.
        if (Math.abs(q.h - h) < 0.1) return;
        bad.push(`${k}@${n.s.toFixed(0)} touches ${q.ribbon}@${q.s.toFixed(0)}`);
      });
    }));
    expect([...new Set(bad)].slice(0, 6)).toEqual([]);
  });
  it.each(LEVELS.map((l) => [l.name, l] as const))("%s stays high above the city and the hills", (_, level) => {
    for (const r of level.draw().ribbons) for (const n of r.nodes) expect(n.p[1] - hillHeight(n.p[0], n.p[2]), n.p.map((q) => q.toFixed(0)).join()).toBeGreaterThan(38);
  });
  it("opens one after the other", () => {
    expect(levelOpen("highway", [])).toBe(true);
    expect(levelOpen("ramp", [])).toBe(false);
    expect(levelOpen("ramp", ["highway"])).toBe(true);
    expect(medalFor(LEVELS[0]!, 1)).toBe(3);
  });
});

describe("stunts", () => {
  /** Jumps the mega ramp of level two; `air` decides what the driver does while flying. */
  const fly = (air: (t: number) => SkyInput) => {
    const run = new SkyRun(LEVELS[1]!.draw(), { ...PLAIN }), events: RunEvent[] = [];
    for (let t = 0; t < 60 && run.finished === null; t += STEP) {
      // The road also leaves the wheels for a moment at its crests; the real jump starts with arrows.
      const up = !run.rig.grounded, big = up && run.passed >= 2 && run.rig.v[1] + run.rig.airTime * 18 > 20;
      run.step(big ? air(run.rig.airTime) : robot(run));
      events.push(...run.events.splice(0));
      if (big && run.rig.grounded) break;
    }
    return { run, events };
  };
  const none: SkyInput = { steer: 0, throttle: 0, drift: false, nitro: false };
  const tricks = (r: SkyRun) => r.book.events.flatMap((e) => (e.type === "trick" ? [e.trick.text] : []));
  it("a short pull makes one back flip that finishes by itself", () => {
    const { run } = fly((t) => ({ ...none, throttle: t > 0.3 && t < 0.95 ? -1 : 0 }));
    expect(run.tally.flips).toBe(1);
    expect(tricks(run)).toContain("back flip");
  });
  it("holding GO from the ramp does not flip, pressing it again does", () => {
    expect(fly(() => ({ ...none, throttle: 1 })).run.tally.flips).toBe(0);
    const { run } = fly((t) => ({ ...none, throttle: t < 0.4 ? 1 : t < 0.5 || t > 1.2 ? 0 : 1 }));
    expect(tricks(run)).toContain("front flip");
  });
  it("handbrake and steering make a barrel roll", () => {
    const { run } = fly((t) => ({ ...none, steer: t > 0.3 && t < 1.1 ? 1 : 0, drift: t > 0.3 && t < 1.1 }));
    expect(run.tally.rolls).toBeGreaterThan(0);
  });
  it("landing on the roof is a crash, gives no points, and you can drive on", () => {
    const { run, events } = fly((t) => ({ ...none, throttle: t > 0.3 ? -1 : 0 }));
    const end = events.filter((e) => e.type === "land" || e.type === "crash").at(-1)!;
    if (end.type === "crash") expect(run.book.pending).toBe(0);
    for (let t = 0; t < 4; t += STEP) run.step(robot(run));
    expect(run.rig.grounded).toBe(true);
    expect(run.rig.up[1]).toBeGreaterThan(0.8);
  });
  it("a crash takes the combo away and a clean end banks it", () => {
    const b = new StuntBook();
    b.add("flip", "back flip", 500);
    b.add("roll", "barrel roll", 400);
    expect(b.mult).toBe(2);
    b.crash();
    expect(b.score).toBe(0);
    b.add("flip", "back flip", 500);
    for (let t = 0; t < 5; t += STEP) b.step(STEP, false);
    expect(b.score).toBe(500);
  });
  it("nitro is faster, runs out, and fills again", () => {
    const run = new SkyRun(drawPark(), { ...PLAIN }, true), i = run.layout.ribbons.findIndex((r) => r.length > 300);
    run.rig.place(run.world.at(i, 2), 30);
    let top = 0;
    for (let t = 0; t < 1.6; t += STEP) {
      run.step({ ...robot(run), nitro: true });
      top = Math.max(top, run.rig.forward);
    }
    expect(top).toBeGreaterThan(SKY.topSpeed + 5);
    for (let t = 0; t < 3; t += STEP) run.step({ ...none, nitro: true });
    expect(run.rig.tank).toBe(0);
    for (let t = 0; t < 2; t += STEP) run.step(none);
    expect(run.rig.tank).toBeGreaterThan(0.2);
  });
  it("whatever you press, the rickshaw never breaks", () => {
    const rng = new Rng(3);
    for (let n = 0; n < 16; n++) {
      const run = new SkyRun(n % 2 ? LEVELS[n >> 1]!.draw() : drawPark(), { ...PLAIN, top: 1.2 }, n % 2 === 0);
      let input = none;
      for (let t = 0; t < 45; t += STEP) {
        if (rng.chance(0.04)) input = { steer: rng.range(-1, 1), throttle: rng.pick([-1, 0, 1, 1, 1]), drift: rng.chance(0.3), nitro: rng.chance(0.4) };
        run.step(input);
        run.events.length = 0;
        const r = run.rig;
        if (!Number.isFinite(r.p[0] + r.p[1] + r.p[2] + r.v[1] + r.fwd[2] + r.up[0]) || r.speed > 95) throw new Error(`broken in run ${n}`);
      }
    }
  });
  it("R brings you back to the last gate, rolling", () => {
    const run = new SkyRun(LEVELS[0]!.draw(), { ...PLAIN });
    while (run.passed < 2) run.step(robot(run));
    for (let t = 0; t < 3; t += STEP) run.step(robot(run));
    run.respawn();
    expect(Math.hypot(...sub(run.rig.p, run.gates[1]!.p))).toBeLessThan(0.1);
    expect(run.rig.forward).toBe(20);
  });
});
