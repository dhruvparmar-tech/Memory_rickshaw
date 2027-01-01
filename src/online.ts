/** Playing with other people: joins the connection in net/, their rickshaws in render/friends.ts and the screens. */
import { Net, type NetEvent, type NetState } from "./net/client";
import { Brawl } from "./net/brawl";
import { cleanName, courseOf, isDerby, packPose, type Course, type Person, type Pose, type Result, type RoomInfo, type ToServer } from "./net/protocol";
import type { Friend, Friends } from "./render/friends";
import { Rickshaw } from "./sim/rickshaw";
import type { SkyRun } from "./sim/sky/run";
import type { V3 } from "./sim/sky/vec";

/** Where the server is. Without an address there is no multiplayer button: see server/README.md. */
export const SERVER: string = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? "ws://localhost:8787" : "");

/** What the game does for us. */
export interface OnlineHost {
  person(): Person;
  /** Draw the lobby again, if it is open. */
  refresh(): void;
  /** In a free roam room: go and drive. */
  enter(): void;
  /** `slot`: my place on the grid. */
  race(course: Course, slot: number, others: readonly { id: number; name: string }[]): void;
  /** The server puts me back to where it saw me last. */
  fix(done: number): void;
  home(id: number, name: string, time: number): void;
  end(list: readonly Result[], match: string): void;
  horn(at: readonly [number, number, number]): void;
  /** Derby: a crash that I see or feel, and somebody who is out. */
  bang(at: V3, force: number, mine: boolean): void;
  wreck(at: V3 | null, name: string, mine: boolean, byMe: boolean): void;
  say(text: string): void;
  closed(why: string): void;
}
export interface Match { id: string; course: Course; at: number; times: Map<number, number>; /** Is my race already on the screen? */ ready: boolean; fix: number | null; brawl: Brawl | null; out: boolean }

export class Online {
  private net: Net | null = null;
  match: Match | null = null;
  note = "";
  rooms: { code: string; mode: string; course: Course; n: number }[] = [];
  private look: ReturnType<typeof setInterval> | null = null;

  constructor(readonly view: Friends, private readonly host: OnlineHost) {}

  get state(): NetState {
    return this.net?.state ?? "off";
  }
  get room(): RoomInfo | null {
    return this.net?.room ?? null;
  }
  get me() {
    return this.net?.me ?? 0;
  }
  get seat() {
    return this.net?.seat ?? null;
  }
  get roaming() {
    return this.room?.mode === "roam";
  }
  get racing() {
    return !!this.match;
  }
  get ping() {
    return Math.round(this.net?.ping ?? 0);
  }

  /** While the door is open, the list of rooms stays fresh. */
  door(open: boolean) {
    if (this.look) clearInterval(this.look);
    this.look = null;
    if (!open) return;
    this.note = "";
    this.go(null);
    this.look = setInterval(() => !this.room && this.state === "on" && this.go(null), 4000);
  }
  /** Connect if needed, and ask for something. */
  go(first: ToServer | null) {
    const p = this.host.person(), who = { ...p, name: cleanName(p.name) };
    this.net ??= new Net(SERVER, who, (e) => this.hear(e));
    if (first) this.note = "";
    this.net.open(who, first);
    this.host.refresh();
  }
  send(m: ToServer) {
    this.net?.send(m);
  }
  leave() {
    this.match = null;
    if (!this.room && this.state !== "lost") return;
    if (this.state === "lost") this.net!.close();
    else this.net!.leave();
    this.host.refresh();
  }
  /** Out of the room and off the line. */
  close() {
    this.door(false);
    this.match = null;
    if (this.state !== "off") this.net!.close();
  }

  private hear(e: NetEvent) {
    switch (e.type) {
      case "state":
        if (e.state === "lost") this.host.say("Connection lost. Trying again…");
        else if (e.state === "on" && this.room) this.host.say("Back online!");
        return this.host.refresh();
      case "rooms":
        this.rooms = e.rooms;
        return this.host.refresh();
      case "room": {
        const was = e.was;
        if (was && e.room.mode === "roam") {
          for (const s of e.room.seats) if (!was.seats.some((q) => q.id === s.id)) this.host.say(`${s.name} is here!`);
          for (const s of was.seats) if (!e.room.seats.some((q) => q.id === s.id)) this.host.say(`${s.name} went home.`);
        }
        if (!was && e.room.mode === "roam") this.host.enter();
        return this.host.refresh();
      }
      case "start": {
        // After a broken line the server tells us again about the race we are in.
        if (this.match?.id === e.match) return;
        const room = this.room!, others = e.grid.filter((id) => id !== this.me).map((id) => ({ id, name: room.seats.find((s) => s.id === id)?.name ?? "?" }));
        this.match = { id: e.match, course: e.course, at: e.at, times: new Map(), ready: false, fix: null, brawl: isDerby(e.course) ? new Brawl() : null, out: false };
        return this.host.race(e.course, e.grid.indexOf(this.me), others);
      }
      case "fix":
        if (!this.match) return;
        if (this.match.ready) this.host.fix(e.done);
        else this.match.fix = e.done;
        return;
      case "done": {
        this.match?.times.set(e.id, e.time);
        return this.host.home(e.id, this.room?.seats.find((s) => s.id === e.id)?.name ?? "?", e.time);
      }
      case "end": {
        const on = !!this.match;
        this.match = null;
        if (on) this.host.end(e.list, e.match);
        return;
      }
      case "horn": {
        const q = this.net!.where(e.id);
        if (q) this.host.horn(q.p);
        return;
      }
      case "smack":
        return this.smack(e);
      case "wreck": {
        const mine = e.id === this.me, m = this.match;
        if (mine && m) m.out = true;
        return this.host.wreck(this.net!.where(e.id)?.p ?? null, this.room?.seats.find((s) => s.id === e.id)?.name ?? "?", mine, e.by === this.me);
      }
      case "no":
        this.note = e.why;
        return this.host.refresh();
      case "closed": {
        this.match = null;
        this.note = e.why;
        return this.host.closed(e.why);
      }
    }
  }

  /** The race is built. Anything the server said in the meantime counts now. */
  ready() {
    const m = this.match;
    if (!m) return;
    m.ready = true;
    if (m.fix !== null && m.fix > 0) this.host.fix(m.fix);
    m.fix = null;
  }
  /** Seconds since "go" on the server's clock. */
  get clock() {
    return this.match && this.net ? (this.net.now - this.match.at) / 1000 : 0;
  }
  done(id: number) {
    return this.net?.done.get(id) ?? 0;
  }
  back() {
    if (this.match) this.net?.back();
  }
  pose(p: readonly number[], fwd: readonly number[], up: readonly number[], speed: number, steer: number, flags: number, gates = 0) {
    if (this.roaming || this.match) this.net?.pose((): Pose => packPose(p, fwd, up, speed, steer, flags), gates);
  }

  /* ------------------------------------------------------------------- derby */

  private run: SkyRun | null = null;
  get fighting() {
    return !!this.match?.brawl;
  }
  /** Call after every step of a derby. */
  fight(run: SkyRun) {
    const m = this.match;
    this.run = run;
    if (!m?.brawl || run.clock < 0) return;
    if (m.out) run.over = true;
    else for (const r of m.brawl.touch(run.rig, this.friends(), performance.now())) {
      this.send({ t: "ram", id: r.id, c: Math.round(this.net!.now), n: r.n });
      this.host.bang(r.at, r.force, true);
    }
    run.walls();
  }
  private smack(e: Extract<NetEvent, { type: "smack" }>) {
    const m = this.match, run = this.run;
    if (!m?.brawl || !m.ready || !run) return;
    // My own crash was on the screen already, when it happened.
    if (e.a === this.me) return;
    if (e.b === this.me) {
      if (m.brawl.struck(run.rig, e.a, e.n, e.push, e.f, e.d[1] > e.d[0], performance.now())) this.host.bang(run.rig.p, e.f, true);
      return;
    }
    const q = this.net!.where(e.a);
    if (q) this.host.bang(q.p, e.f, false);
  }
  /** Me first, then the others. */
  healths() {
    const all = (this.room?.seats ?? []).filter((s) => s.racing), of = (id: number) => this.net?.done.get(id) ?? 100;
    return [...all.filter((s) => s.id === this.me), ...all.filter((s) => s.id !== this.me)].map((s) => ({ name: s.id === this.me ? "You" : s.name, health: of(s.id), me: s.id === this.me }));
  }

  /** The others, where they should be drawn now. */
  friends(): Friend[] {
    const room = this.room;
    if (!room || (!this.match && room.mode === "race")) return [];
    return room.seats.filter((s) => s.id !== this.me && (room.mode === "roam" || s.racing)).map((s) => ({ ...s, at: this.net!.where(s.id), health: this.fighting ? this.done(s.id) || (this.net!.done.has(s.id) ? 0 : 100) : undefined }));
  }
  /** Others are solid, but soft: only I am pushed, they feel it on their own screen. */
  push(p: Rickshaw, hit: (force: number, x: number, z: number) => void) {
    for (const f of this.friends()) {
      const q = f.at;
      if (!q || Math.abs(q.p[0] - p.x) > 4 || Math.abs(q.p[2] - p.z) > 4 || Math.abs(q.p[1] - p.y) > 1.8) continue;
      const h = Math.atan2(q.fwd[0], q.fwd[2]);
      for (const a of [0.75, -0.75]) for (const b of [0.75, -0.75]) {
        const ax = p.x + Math.sin(p.heading) * a, az = p.z + Math.cos(p.heading) * a, dx = ax - q.p[0] - Math.sin(h) * b, dz = az - q.p[2] - Math.cos(h) * b, d = Math.hypot(dx, dz) || 0.01, depth = 1.66 - d;
        if (depth <= 0) continue;
        const force = p.shove(dx / d, dz / d, depth / 2, q.v[0], q.v[2], 0.2);
        if (force > 2.5) hit(force, ax, az);
      }
    }
  }
  nameOf(course: Course) {
    return courseOf(course)?.name ?? "";
  }
}
