import { describe, expect, it } from "vitest";
import { Brawl } from "../src/net/brawl";
import { packPose, RATE, readMessage, type Result, type ToClient, type ToServer } from "../src/net/protocol";
import { Room, type Link } from "../src/net/room";
import { BEHIND, Smooth } from "../src/net/smooth";
import { clamp, STEP } from "../src/sim/rickshaw";
import { levelOf, type DerbyId } from "../src/sim/sky/levels";
import { PLAIN, type SkyInput } from "../src/sim/sky/rig";
import { COUNTDOWN, SkyRun } from "../src/sim/sky/run";
import { dot, len, sub, type V3 } from "../src/sim/sky/vec";
import { Rng } from "../src/sim/rng";

const who = (name: string) => ({ name, paint: "classic", vehicle: "classic" });
let keys = 0;

/** One computer: its own physics, its own old picture of the others, and a slow line to the server. */
class Computer implements Link {
  id = 0;
  epoch = 0;
  start = 0;
  run: SkyRun;
  out = false;
  end: Result[] | null = null;
  readonly seen = new Map<number, Smooth>();
  readonly smacks: Extract<ToClient, { t: "smack" }>[] = [];
  readonly health = new Map<number, number>();
  fixes = 0;
  rams = 0;
  private readonly brawl = new Brawl();
  private sent = 0;
  private stuck = 0;
  private back = 0;
  readonly box: { at: number; m: ToClient }[] = [];
  readonly mail: { at: number; m: ToServer }[] = [];
  constructor(course: DerbyId, slot: number, many: number, readonly lag: number, private readonly rng: Rng, private readonly time: () => number, readonly lazy = false) {
    this.run = new SkyRun(levelOf(course).draw(), PLAIN, false, { slot, arena: many, seed: 1 });
  }
  send(m: ToClient) {
    // A line never changes the order of things.
    this.box.push({ at: Math.max(this.box.at(-1)?.at ?? 0, this.time() + this.lag + this.rng.range(0, 25)), m });
  }
  private say(m: ToServer) {
    this.mail.push({ at: Math.max(this.mail.at(-1)?.at ?? 0, this.time() + this.lag + this.rng.range(0, 25)), m });
  }
  private hear(m: ToClient) {
    if (m.t === "in") this.id = m.you;
    else if (m.t === "start") this.start = m.at;
    else if (m.t === "fix") {
      this.epoch = m.e;
      this.fixes++;
      if (this.start && this.time() > this.start) this.run.rewind(0);
    } else if (m.t === "s") for (const [id, h, t, p] of m.r) {
      this.health.set(id, h);
      if (id === this.id) continue;
      if (!this.seen.has(id)) this.seen.set(id, new Smooth());
      this.seen.get(id)!.add(t, p);
    } else if (m.t === "smack") {
      this.smacks.push(m);
      if (m.b === this.id) this.brawl.struck(this.run.rig, m.a, m.n, m.push, m.f, m.d[1] > m.d[0], this.time());
    } else if (m.t === "wreck" && m.id === this.id) this.out = this.run.over = true;
    else if (m.t === "end") this.end = m.list;
  }
  private drive(others: { id: number; p: V3 }[]): SkyInput {
    const rig = this.run.rig, none = { steer: 0, throttle: 0, drift: false, nitro: false };
    if (this.lazy || !others.length || !rig.grounded) return none;
    const t = others.reduce((a, b) => (len(sub(a.p, rig.p)) < len(sub(b.p, rig.p)) ? a : b)), to = sub(t.p, rig.p), a = Math.atan2(dot(to, rig.right), dot(to, rig.fwd)), d = len(to);
    this.stuck = Math.abs(rig.forward) < 1.5 ? this.stuck + STEP : 0;
    if (this.stuck > 0.6 || (d < 7 && Math.abs(a) > 1)) [this.back, this.stuck] = [0.9, 0];
    if ((this.back -= STEP) > 0) return { ...none, steer: clamp(-a, -1, 1), throttle: -1 };
    return { ...none, steer: clamp(a * 2.6, -1, 1), throttle: 1, nitro: Math.abs(a) < 0.25 && d > 12 && rig.tank > 0.35 };
  }
  step(room: Room) {
    const now = this.time();
    while (this.box[0] && this.box[0].at <= now) this.hear(this.box.shift()!.m);
    while (this.mail[0] && this.mail[0].at <= now) room.hear(this.id, this.mail.shift()!.m, now);
    if (!this.start || this.end) return;
    const run = this.run, others = [...this.seen].map(([id, s]) => ({ id, at: s.at(now - BEHIND) }));
    run.clock = (now - this.start) / 1000;
    run.time = run.clock + COUNTDOWN;
    run.step(this.drive(others.filter((o) => o.at && (this.health.get(o.id) ?? 1) > 0).map((o) => ({ id: o.id, p: o.at!.p }))));
    run.events.length = 0;
    if (run.clock < 0) return;
    if (!this.out) for (const r of this.brawl.touch(run.rig, others, now)) {
      this.rams++;
      this.say({ t: "ram", id: r.id, c: now, n: r.n });
    }
    run.walls();
    if (now - this.sent < 1000 / RATE) return;
    this.sent = now;
    const g = run.rig;
    this.say({ t: "p", c: Math.round(now), e: this.epoch, g: 0, p: packPose(g.p, g.fwd, g.up, g.speed, 0, 0) });
  }
}
function derby(course: DerbyId, many: number, lag: number, seed: number, lazy: number[] = []) {
  let now = 1000;
  const rng = new Rng(seed), time = () => now, room = new Room("ABCDE", "race", course, true, () => `key-${++keys}-and-some-more`);
  const all = Array.from({ length: many }, (_, i) => new Computer(course, i, many, lag, rng, time, lazy.includes(i)));
  all.forEach((c, i) => (c.id = room.join(c, who(`P${i}`), now)!));
  for (const c of all) room.hear(c.id, { t: "ready", on: true }, now);
  const began = now;
  for (let i = 0; i < 60 * 130 && !all.every((c) => c.end); i++) {
    now += STEP * 1000;
    room.tick(now);
    for (const c of all) c.step(room);
  }
  return { all, room, seconds: (now - began) / 1000 };
}

describe("online derby", () => {
  for (const [course, many, lag] of [["derby-mela", 2, 125], ["derby-mela", 4, 20], ["derby-scrap", 3, 125], ["derby-fort", 6, 125]] as const) it(`${course} with ${many} people and ${lag} ms: what you see counts, and all agree who won`, () => {
    for (const seed of [1, 2, 3]) {
      const { all, seconds } = derby(course, many, lag, seed), list = all[0]!.end;
      expect(list, `seed ${seed}`).not.toBeNull();
      for (const c of all) expect(c.end).toEqual(list);
      const hits = all[0]!.smacks.filter((m) => m.b), rams = all.reduce((n, c) => n + c.rams, 0);
      expect(hits.length).toBeGreaterThan(4);
      // Both games report the same crash, so up to half of the reports are not new. Of the rest only weak bumps may fall away.
      expect(hits.length).toBeGreaterThan(rams * 0.33);
      // Only the one at the start: honest driving is never sent back.
      expect(Math.max(...all.map((c) => c.fixes))).toBe(1);
      expect(seconds).toBeLessThan(120);
    }
  }, 60_000);

  it("does not reward hiding: somebody who never moves does not win on time", () => {
    for (const seed of [4, 5]) {
      const { all } = derby("derby-mela", 4, 60, seed, [2]);
      expect(all[0]!.end![0]!.name).not.toBe("P2");
    }
  }, 60_000);
});

/* ------------------------------------------------------------------ cheating */

class Ear implements Link {
  got: ToClient[] = [];
  id = 0;
  epoch = 0;
  send(m: ToClient) {
    this.got.push(m);
    if (m.t === "in") this.id = m.you;
    if (m.t === "fix") this.epoch = m.e;
  }
  all<T extends ToClient["t"]>(t: T) {
    return this.got.filter((m): m is Extract<ToClient, { t: T }> => m.t === t);
  }
}
function three() {
  const room = new Room("ABCDE", "race", "derby-mela", true, () => `key-${++keys}-and-some-more`), ears = [new Ear(), new Ear(), new Ear()];
  ears.forEach((e, i) => room.join(e, who(`P${i}`), 0));
  for (const e of ears) room.hear(e.id, { t: "ready", on: true }, 0);
  return { room, ears, start: ears[0]!.all("start")[0]!.at };
}
const at = (x: number, z: number, fx: number, fz: number) => packPose([x, 300, z], [fx, 0, fz], [0, 1, 0], 0, 0, 0);
/** Everybody rolls from one place to another in a straight line. */
function roll(room: Room, e: Ear, from: number, ms: number, a: readonly [number, number], b: readonly [number, number]) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  for (let t = 0; t <= ms; t += 66) room.hear(e.id, { t: "p", c: from + t, e: e.epoch, g: 0, p: at(a[0] + ((b[0] - a[0]) * t) / ms, a[1] + ((b[1] - a[1]) * t) / ms, (b[0] - a[0]) / d, (b[1] - a[1]) / d || 1) }, from + t);
}

describe("the derby referee", () => {
  it("counts a real crash once, hurts the side more than the nose, and tells everybody", () => {
    const { room, ears: [a, b, c], start } = three() as { room: Room; ears: [Ear, Ear, Ear]; start: number };
    roll(room, b, start, 990, [0, 0], [0, 0.01]);
    // At 20 metres a second into their left door.
    roll(room, a, start, 990, [-22.5, 0], [-2.7, 0]);
    const t = start + 1000;
    room.hear(a.id, { t: "ram", id: b.id, c: t, n: [-1, 0] }, t);
    room.hear(b.id, { t: "ram", id: a.id, c: t + 200, n: [1, 0] }, t + 200);
    for (const e of [a, b, c]) expect(e.all("smack").length).toBe(1);
    const s = c.all("smack")[0]!;
    expect([s.a, s.b]).toEqual([a.id, b.id]);
    expect(s.f).toBeGreaterThan(17);
    expect(s.d[1]).toBeGreaterThan(s.d[0] * 2);
    expect(s.push).toBeGreaterThan(8);
  });
  it("does not believe a crash that was not there, one without speed, or one before the start", () => {
    const { room, ears: [a, b], start } = three() as { room: Room; ears: [Ear, Ear, Ear]; start: number };
    roll(room, a, start - 2000, 990, [-22.5, 0], [-2.7, 0]);
    roll(room, b, start - 2000, 990, [0, 0], [0, 0.01]);
    room.hear(a.id, { t: "ram", id: b.id, c: start - 1000, n: [-1, 0] }, start - 1000);
    // Far apart.
    roll(room, a, start, 990, [-30, 20], [-12, 20]);
    roll(room, b, start, 990, [0, 0], [0, 0.01]);
    for (let i = 0; i < 20; i++) room.hear(a.id, { t: "ram", id: b.id, c: start + 1000 + i * 30, n: [-1, 0] }, start + 1000 + i * 30);
    // Close, but standing still. And with oneself.
    roll(room, a, start + 2000, 990, [-2.6, 0], [-2.6, 0.01]);
    roll(room, b, start + 2000, 990, [0, 0], [0, 0.01]);
    room.hear(a.id, { t: "ram", id: b.id, c: start + 3000, n: [-1, 0] }, start + 3000);
    room.hear(a.id, { t: "ram", id: a.id, c: start + 3000, n: [-1, 0] }, start + 3000);
    expect(b.all("smack")).toEqual([]);
  });
  it("puts somebody back who leaves the arena, and hears no nonsense", () => {
    const { room, ears: [a], start } = three() as { room: Room; ears: [Ear, Ear, Ear]; start: number };
    const before = a.all("fix").length;
    roll(room, a, start, 2000, [0, 0], [60, 0]);
    expect(a.all("fix").length).toBeGreaterThan(before);
    for (const n of [[0, 0], [5, 0], ["a", 1], [1]]) expect(readMessage(JSON.stringify({ t: "ram", id: 1, c: 1, n }))).toBeNull();
    expect(readMessage('{"t":"ram","id":1,"c":1,"n":[1,0]}')).not.toBeNull();
  });
  it("ends when the others have left, and they get nothing", () => {
    const { room, ears: [a, b, c], start } = three() as { room: Room; ears: [Ear, Ear, Ear]; start: number };
    roll(room, a, start, 990, [0, 0], [5, 0]);
    room.leave(b.id, start + 1000);
    room.tick(start + 1100);
    expect(a.all("end")).toEqual([]);
    room.leave(c.id, start + 1200);
    room.tick(start + 1300);
    expect(a.all("end")).toEqual([]);
    room.tick(start + 3000);
    const list = a.all("end")[0]!.list;
    expect(list.map((r) => [r.name, r.place, r.time === null, r.prize])).toEqual([["P0", 1, false, 120], ["P1", 2, true, 0], ["P2", 3, true, 0]].sort((x, y) => Number(x[1]) - Number(y[1])).map((r) => (r[0] === "P0" ? r : [list[Number(r[1]) - 1]!.name, r[1], true, 0])));
    expect(room.info().state).toBe("lobby");
  });
});
