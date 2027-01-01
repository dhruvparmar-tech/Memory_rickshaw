// @vitest-environment node
/** The real server and two independent clients, over real sockets. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Net, type NetEvent } from "../src/net/client";
import { packPose, type Pose, type ToServer } from "../src/net/protocol";
import { levelOf } from "../src/sim/sky/levels";
import { PLAIN } from "../src/sim/sky/rig";
import { robot, SkyRun } from "../src/sim/sky/run";

/** Every clock here runs three times as fast, the server's and the clients', so a whole race fits into a few seconds. The sockets are real. */
const FAST = 3, born = Date.now(), clock = () => performance.now() * FAST, zero = clock();
Date.now = () => born + clock() - zero;
const PORT = 18787, URL = `ws://127.0.0.1:${PORT}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(f: () => unknown, ms = 4000) {
  for (const end = performance.now() + ms; !(await f()); await wait(8)) if (performance.now() > end) throw new Error(`waited too long for ${f}`);
}
function client(name: string) {
  const events: NetEvent[] = [], net = new Net(URL, { name, paint: "classic", vehicle: "classic" }, (e) => events.push(e), clock);
  return {
    net, events, open: (first: ToServer) => net.open({ name, paint: "classic", vehicle: "classic" }, first),
    find: <T extends NetEvent["type"]>(t: T) => events.filter((e): e is Extract<NetEvent, { type: T }> => e.type === t).at(-1),
  };
}
type Client = ReturnType<typeof client>;
const clients: Client[] = [], make = (name: string) => (clients.push(client(name)), clients.at(-1)!);

beforeAll(async () => {
  process.env.PORT = String(PORT);
  await import("../server/main");
  await until(async () => (await fetch(`http://127.0.0.1:${PORT}/health`).catch(() => null))?.ok);
});
afterAll(() => clients.forEach((c) => c.net.close()));

describe("the real server", () => {
  it("brings two strangers together, and they see each other move", async () => {
    const a = make("Asha"), b = make("Bablu");
    a.open({ t: "quick", mode: "roam" });
    await until(() => a.net.room);
    b.open({ t: "quick", mode: "roam" });
    await until(() => a.net.room!.seats.length === 2 && b.net.room?.seats.length === 2);
    expect(a.net.room!.code).toBe(b.net.room!.code);
    expect(a.net.me).not.toBe(b.net.me);
    for (let i = 0; i < 30; i++) {
      a.net.pose(() => packPose([i, 0, 5], [1, 0, 0], [0, 1, 0], 15, 0, 0));
      b.net.pose(() => packPose([0, 0, -i], [0, 0, -1], [0, 1, 0], 15, 0, 0));
      await wait(20);
    }
    const seen = b.net.where(a.net.me)!, back = a.net.where(b.net.me)!;
    expect(seen.p[0]).toBeGreaterThan(8);
    expect(seen.p[2]).toBeCloseTo(5);
    expect(back.p[2]).toBeLessThan(-8);
    b.net.send({ t: "horn" });
    await until(() => a.find("horn"));
    a.net.leave();
    await until(() => b.net.room!.seats.length === 1);
    b.net.leave();
  });

  it("says no to a wrong code, and yes to the right one", async () => {
    const a = make("Chotu"), b = make("Dolly");
    b.open({ t: "join", code: "QQQQQ" });
    await until(() => b.find("no"));
    a.open({ t: "make", mode: "race", course: "chowk", open: false });
    await until(() => a.net.room);
    b.open({ t: "join", code: a.net.room!.code.toLowerCase() });
    await until(() => b.net.room?.seats.length === 2);
    // A private room is not in the public list.
    const c = make("Eku");
    c.open({ t: "quick", mode: "race" });
    await until(() => c.net.room);
    expect(c.net.room!.code).not.toBe(a.net.room!.code);
    for (const q of [a, b, c]) q.net.leave();
  });

  it("runs a whole race with the same result for both, also when one line breaks in the middle", async () => {
    // An honest run over the roofs, written down first and then played half as fast again: that is still possible for a rickshaw.
    const run = new SkyRun(levelOf("crane-site").draw(), PLAIN, false, { seed: 1 }), poses: Pose[] = [], gates = [0];
    while (run.finished === null) {
      run.step(robot(run));
      for (const e of run.events.splice(0)) if (e.type === "gate") gates.push(poses.length);
      if (run.clock >= 0) poses.push(packPose(run.rig.p, run.rig.fwd, run.rig.up, run.rig.speed, 0, 0));
    }
    const a = make("Farah"), b = make("Golu");
    a.open({ t: "make", mode: "race", course: "crane-site", open: false });
    await until(() => a.net.room);
    b.open({ t: "join", code: a.net.room!.code });
    await until(() => b.net.room);
    a.net.send({ t: "ready", on: true });
    b.net.send({ t: "ready", on: true });
    await until(() => a.find("start") && b.find("start"));
    const start = a.find("start")!;
    expect(b.find("start")!.at).toBe(start.at);
    // Both clocks agree with the server's.
    expect(Math.abs(a.net.now - b.net.now)).toBeLessThan(40 * FAST);
    const far = new Map<Client, number>([[a, 0], [b, 0]]), line = b.net as unknown as { ws: WebSocket | null };
    let broken = false, last = clock();
    while (!(a.find("end") && b.find("end"))) {
      const dt = (clock() - last) / 1000;
      last = clock();
      for (const [q, pace] of [[a, 1.5], [b, 1.35]] as const) {
        if (a.net.now > start.at && q.net.state === "on") far.set(q, Math.min(poses.length - 1, far.get(q)! + pace * 60 * dt));
        const i = Math.floor(far.get(q)!);
        q.net.pose(() => poses[i]!, gates.filter((g) => g && g <= i).length);
      }
      if (!broken && far.get(b)! > poses.length * 0.45) {
        broken = true;
        b.events.length = 0;
        line.ws!.close();
      }
      // The server says from which gate you go on after a break.
      const fix = broken ? b.events.findIndex((e) => e.type === "fix") : -1;
      if (fix >= 0) {
        far.set(b, gates[(b.events[fix] as Extract<NetEvent, { type: "fix" }>).done]!);
        b.events.splice(0, fix + 1);
      }
      await wait(5);
    }
    expect(broken).toBe(true);
    const list = a.find("end")!.list;
    expect(b.find("end")!.list).toEqual(list);
    expect(a.find("end")!.match).toBe(start.match);
    expect(list.map((r) => [r.name, r.place])).toEqual([["Farah", 1], ["Golu", 2]]);
    expect(list[0]!.time!).toBeCloseTo(run.finished! / 1.5, 0);
    expect(list[1]!.time!).toBeGreaterThan(run.finished! / 1.35);
  }, 60_000);

  it("has separate public rooms for crashing and racing, and tells both about a crash", async () => {
    const a = make("Hari"), b = make("Indu"), c = make("Jaya");
    c.open({ t: "quick", mode: "race" });
    await until(() => c.net.room);
    a.open({ t: "quick", mode: "race", derby: true });
    await until(() => a.net.room);
    b.open({ t: "quick", mode: "race", derby: true });
    await until(() => b.net.room?.seats.length === 2);
    expect(a.net.room!.course).toBe("derby-mela");
    expect(c.net.room!.code).not.toBe(a.net.room!.code);
    a.net.send({ t: "ready", on: true });
    b.net.send({ t: "ready", on: true });
    await until(() => a.find("start") && b.find("start"));
    const go = a.find("start")!.at, place = (x: number) => () => packPose([x, 300, 0], [1, 0, 0], [0, 1, 0], 20, 0, 0);
    for (let x = -24; x < -2.6; await wait(5)) {
      // Hari comes at 20 metres a second, Indu stands across the way.
      x = Math.min(-2.5, -24 + Math.max(0, (a.net.now - go) / 1000) * 20);
      a.net.pose(place(x));
      b.net.pose(() => packPose([0, 300, 0], [0, 0, 1], [0, 1, 0], 0, 0, 0));
    }
    a.net.send({ t: "ram", id: b.net.me, c: Math.round(a.net.now), n: [-1, 0] });
    await until(() => a.find("smack") && b.find("smack"));
    expect(b.find("smack")).toEqual(a.find("smack"));
    expect(b.find("smack")!.d[1]).toBeGreaterThan(5);
    await until(() => (a.net.done.get(b.net.me) ?? 100) < 96);
    expect(a.net.done.get(b.net.me)).toBe(b.net.done.get(b.net.me));
    // Whoever goes home has lost, and the other one gets the prize.
    b.net.leave();
    await until(() => a.find("end"));
    expect(a.find("end")!.list.map((r) => [r.name, r.place, r.prize, r.time === null])).toEqual([["Hari", 1, 120, false], ["Indu", 2, 0, true]]);
    for (const q of [a, c]) q.net.leave();
  }, 20_000);

  it("closes the line for somebody who sends rubbish", async () => {
    const ws = new WebSocket(URL);
    let code = 0;
    ws.onclose = (e) => (code = e.code);
    ws.onopen = () => ws.send("give me money");
    await until(() => code);
    expect(code).toBe(4007);
  });
});
