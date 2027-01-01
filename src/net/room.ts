/** One room on the server: who is in it, who is ready, and the race. No sockets here, so it can be tested without a network. */
import { GRACE, isDerby, LEAD, PRIZES, RATE, SEATS, type Course, type Mode, type Person, type Pose, type Result, type RoomInfo, type ToClient, type ToServer } from "./protocol";
import type { DerbyId } from "../sim/sky/levels";
import { Arena } from "./arena";
import { judgeFor, Purse, type Judge, type Standing } from "./referee";

export interface Link { send(m: ToClient): void }
interface Member extends Person {
  id: number;
  key: string;
  link: Link | null;
  /** When the connection was lost. */
  gone: number;
  ready: boolean;
  racing: boolean;
  pose: Pose | null;
  stamp: number;
  epoch: number;
  purse: Purse;
  standing: Standing;
  time: number | null;
  /** The game says it is further than we saw: since when. */
  ahead: number;
  horn: number;
  /** How often something impossible arrived. */
  odd: number;
}
/** Seconds the others have after the first one is home, and the longest race. */
const TAIL = 60, LONGEST = 600;
/** A position may be this old, in ms. Older ones count as just arrived. */
const LATE = 500;

export class Room {
  private readonly members: Member[] = [];
  private state: "lobby" | "race" = "lobby";
  private next = 1;
  private judge: Judge | null = null;
  private arena: Arena | null = null;
  private start = 0;
  private match = "";
  private firstHome = 0;
  /** Names and times of everybody who started, also of those who left. */
  private starters: Member[] = [];
  private sent = 0;
  private dirty = false;

  constructor(readonly code: string, readonly mode: Mode, private course: Course, readonly open: boolean, private readonly newKey: () => string) {}

  get size() {
    return this.members.length;
  }
  get empty() {
    return !this.members.length;
  }
  /** Somebody new can join and play soon. */
  get inviting() {
    return this.open && this.size > 0 && this.size < SEATS && (this.mode === "roam" || this.state === "lobby");
  }
  get brief() {
    return { code: this.code, mode: this.mode, course: this.course, n: this.size };
  }
  info(): RoomInfo {
    return {
      code: this.code, open: this.open, mode: this.mode, course: this.course, state: this.state, host: this.members[0]?.id ?? 0,
      seats: this.members.map((m) => ({ id: m.id, name: m.name, paint: m.paint, vehicle: m.vehicle, ready: m.ready, here: !!m.link, racing: m.racing })),
    };
  }

  join(link: Link, who: Person, now: number): number | null {
    if (this.size >= SEATS) return null;
    // Two people with one name would be confusing on the road.
    let name = who.name;
    for (let n = 2; this.members.some((m) => m.name === name); n++) name = `${[...who.name].slice(0, 14).join("")} ${n}`;
    const m: Member = { ...who, name, id: this.next++, key: this.newKey(), link, gone: 0, ready: false, racing: false, pose: null, stamp: 0, epoch: 0, purse: new Purse(99, now), standing: { done: 0, at: [0, 0, 0] }, time: null, ahead: 0, horn: 0, odd: 0 };
    this.members.push(m);
    link.send({ t: "in", you: m.id, key: m.key });
    this.tell();
    return m.id;
  }
  /** Other paint, other vehicle. The name stays, so nobody can pretend to be somebody else in the middle of a game. */
  dress(id: number, who: Person) {
    const m = this.members.find((q) => q.id === id);
    if (!m || (m.paint === who.paint && m.vehicle === who.vehicle)) return;
    [m.paint, m.vehicle] = [who.paint, who.vehicle];
    this.tell();
  }
  /** Back after a lost connection. */
  again(link: Link, key: string): number | null {
    const m = this.members.find((q) => q.key === key);
    if (!m) return null;
    // The old connection may not have noticed yet that it is dead.
    m.link?.send({ t: "out" });
    m.link = link;
    link.send({ t: "in", you: m.id, key: m.key });
    this.tell();
    if (this.state === "race" && m.racing) {
      link.send({ t: "start", at: this.start, course: this.course, match: this.match, grid: this.starters.map((s) => s.id) });
      if (m.time === null) this.fix(m);
    }
    return m.id;
  }
  /** The connection is gone; the seat stays for a while. */
  lose(id: number, link: Link, now: number) {
    const m = this.members.find((q) => q.id === id);
    if (!m || m.link !== link) return;
    m.link = null;
    m.gone = now;
    m.ready = false;
    this.tell();
  }
  leave(id: number, now: number) {
    const i = this.members.findIndex((q) => q.id === id);
    if (i < 0) return;
    this.members.splice(i, 1);
    this.tell();
    if (this.state === "race") this.maybeEnd(now);
    else this.maybeStart(now);
  }

  /** False when this person sends nonsense and should be shown the door. */
  hear(id: number, m: ToServer, now: number): boolean {
    const me = this.members.find((q) => q.id === id);
    if (!me) return true;
    switch (m.t) {
      case "ready":
        if (this.mode !== "race" || this.state !== "lobby") return true;
        me.ready = m.on;
        this.tell();
        this.maybeStart(now);
        return true;
      case "course":
        if (me !== this.members[0] || this.mode !== "race" || this.state !== "lobby" || m.course === this.course) return true;
        this.course = m.course;
        // Nobody should be surprised by a road they did not say yes to.
        for (const q of this.members) q.ready = false;
        this.tell();
        return true;
      case "horn":
        if (now - me.horn < 400) return true;
        me.horn = now;
        this.all({ t: "horn", id }, me);
        return true;
      case "back":
        this.putBack(me, m.e);
        return true;
      case "ram":
        if (this.arena && me.racing && now >= this.start) this.show(this.arena.ram(id, m.id, Math.min(now, Math.max(now - LATE, m.c)), m.n, now));
        return true;
      case "p":
        return this.position(me, m, now);
      default:
        return true;
    }
  }

  private putBack(me: Member, epoch: number) {
    me.epoch = Math.max(me.epoch, epoch);
    this.judge?.place(me.standing);
    if (this.arena) {
      me.standing.at = this.arena.home(me.id);
      this.arena.forget(me.id);
    }
    me.pose = null;
  }
  private fix(me: Member) {
    me.ahead = 0;
    this.putBack(me, me.epoch + 1);
    me.link?.send({ t: "fix", e: me.epoch, done: Math.round(me.standing.done * 100) / 100 });
  }
  private position(me: Member, m: Extract<ToServer, { t: "p" }>, now: number): boolean {
    if (m.e !== me.epoch) return true;
    const stamp = m.c > now || m.c < now - LATE ? now : m.c;
    if (this.mode === "roam") {
      // No prizes here, so anybody may also travel by map.
      me.pose = m.p;
      me.stamp = Math.max(me.stamp, stamp);
      return true;
    }
    if (this.state !== "race" || !me.racing || me.time !== null) {
      if (me.time !== null) [me.pose, me.stamp] = [m.p, Math.max(me.stamp, stamp)];
      return true;
    }
    const at = me.standing.at, far = Math.hypot(m.p[0] - at[0], m.p[1] - at[1], m.p[2] - at[2]);
    if (!me.purse.spend(far, now)) {
      this.fix(me);
      return ++me.odd < 25;
    }
    const before = Math.min(stamp, Math.max(me.stamp, this.start));
    me.pose = m.p;
    me.stamp = Math.max(me.stamp, stamp);
    if (this.arena) {
      me.standing.at = [m.p[0], m.p[1], m.p[2]];
      if (!this.arena.inside(me.standing.at)) {
        this.fix(me);
        return ++me.odd < 25;
      }
      this.show(this.arena.pose(me.id, me.stamp, m.p, now >= this.start ? (me.stamp - this.start) / 1000 : null));
      return true;
    }
    // Before "go" nobody gets anywhere.
    if (now < this.start) return true;
    const home = this.judge!.move(me.standing, m.p);
    if (home !== null) return this.home(me, (before + (me.stamp - before) * home - this.start) / 1000, now), true;
    // In the sky a game may have seen a gate that we have not: after a moment, our word counts.
    if (m.g <= me.standing.done || me.standing.done < 0) me.ahead = 0;
    else if (!me.ahead) me.ahead = now;
    else if (now - me.ahead > 1500) this.fix(me);
    return true;
  }

  private maybeStart(now: number) {
    if (this.mode !== "race" || this.state !== "lobby" || this.members.length < 2 || !this.members.every((m) => m.ready && m.link)) return;
    this.state = "race";
    this.start = now + LEAD * 1000;
    this.arena = isDerby(this.course) ? new Arena(this.course as DerbyId, this.members.map((m) => m.id), this.start) : null;
    this.judge = judgeFor(this.course);
    this.match = this.newKey().slice(0, 12);
    this.firstHome = 0;
    this.starters = [...this.members];
    this.starters.forEach((m, i) => {
      m.racing = true;
      m.ready = false;
      m.time = null;
      m.pose = null;
      m.stamp = m.ahead = m.odd = 0;
      m.epoch++;
      m.standing = this.judge!.begin(i);
      if (this.arena) m.standing.at = this.arena.home(m.id);
      m.purse = new Purse(this.judge!.limit, now);
    });
    this.tell();
    for (const m of this.starters) m.link?.send({ t: "start", at: this.start, course: this.course, match: this.match, grid: this.starters.map((q) => q.id) });
    for (const m of this.starters) m.link?.send({ t: "fix", e: m.epoch, done: Math.round(m.standing.done * 100) / 100 });
  }
  private home(me: Member, time: number, now: number) {
    me.time = Math.max(1, Math.round(time * 1000) / 1000);
    this.firstHome ||= now;
    this.all({ t: "done", id: me.id, time: me.time });
    this.maybeEnd(now);
  }
  /** Tell everybody about crashes and wrecks. */
  private show(list: readonly ToClient[]) {
    for (const m of list) this.all(m);
  }
  private maybeEnd(now: number) {
    if (this.state !== "race") return;
    if (this.arena) {
      const a = this.arena;
      for (const m of this.starters) if (!this.members.includes(m)) this.show(a.quit(m.id, now));
      if (!a.over(now)) return;
      return this.finish(a.order().map((f, i) => {
        const m = this.starters.find((q) => q.id === f.id)!, stayed = this.members.includes(m);
        return { id: f.id, name: m.name, place: i + 1, time: stayed ? Math.round(a.lasted(f, now) * 10) / 10 : null, prize: stayed ? PRIZES[i] ?? 0 : 0, derby: { health: Math.ceil(f.health), dealt: Math.round(f.dealt), wrecks: f.wrecks } };
      }));
    }
    const busy = this.starters.some((m) => m.time === null && this.members.includes(m));
    if (busy && !(this.firstHome && now - this.firstHome > TAIL * 1000) && now - this.start < LONGEST * 1000) return;
    const order = [...this.starters].sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.standing.done - a.standing.done);
    const list: Result[] = order.map((m, i) => ({ id: m.id, name: m.name, place: i + 1, time: m.time, prize: m.time !== null && this.starters.length > 1 ? PRIZES[i] ?? 0 : 0 }));
    this.finish(list);
  }
  private finish(list: Result[]) {
    this.state = "lobby";
    this.arena = null;
    for (const m of this.members) m.racing = m.ready = false;
    this.starters = [];
    this.judge = null;
    this.all({ t: "end", match: this.match, list });
    this.tell();
  }

  /** Call often. Sends the positions and forgets people who do not come back. */
  tick(now: number) {
    for (const m of [...this.members]) if (!m.link && now - m.gone > GRACE * 1000) this.leave(m.id, now);
    this.maybeEnd(now);
    if (this.dirty) {
      this.dirty = false;
      this.all({ t: "room", room: this.info() });
    }
    if (now - this.sent < 1000 / RATE - 2 || (this.mode === "race" && this.state !== "race")) return;
    this.sent = now;
    const r = this.members.filter((m) => m.pose).map((m): [number, number, number, Pose] => [m.id, this.arena ? Math.ceil(this.arena.health(m.id)) : Math.round(m.standing.done * 10) / 10, Math.round(m.stamp), m.pose!]);
    if (r.length) this.all({ t: "s", n: now, r });
  }
  private tell() {
    this.dirty = true;
  }
  private all(m: ToClient, but?: Member) {
    for (const q of this.members) if (q !== but) q.link?.send(m);
  }
}
