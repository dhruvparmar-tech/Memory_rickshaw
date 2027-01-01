/** The game's end of the line: connects, comes back by itself when the line breaks, knows the server's clock, and keeps the others moving smoothly. */
import { courseOf, GRACE, PROTOCOL, RATE, type Course, type Mode, type Person, type Pose, type Result, type RoomInfo, type ToClient, type ToServer } from "./protocol";
import { BEHIND, Smooth, type Shown } from "./smooth";

export type NetState = "off" | "connecting" | "on" | "lost";
export type NetEvent =
  | { type: "state"; state: NetState }
  | { type: "rooms"; rooms: { code: string; mode: Mode; course: Course; n: number }[] }
  | { type: "room"; room: RoomInfo; was: RoomInfo | null }
  | { type: "start"; at: number; course: Course; match: string; grid: number[] }
  | { type: "fix"; done: number }
  | { type: "done"; id: number; time: number }
  | { type: "end"; match: string; list: Result[] }
  | { type: "horn"; id: number }
  /** Derby: a crash, as the server saw it, and the end of somebody. */
  | { type: "smack"; a: number; b: number; f: number; n: [x: number, z: number]; push: number; d: [a: number, b: number] }
  | { type: "wreck"; id: number; by: number }
  /** Something did not work, in words for people. */
  | { type: "no"; why: string }
  /** Out of the room, and not coming back. */
  | { type: "closed"; why: string };

export class Net {
  state: NetState = "off";
  room: RoomInfo | null = null;
  me = 0;
  /** Milliseconds there and back. */
  ping = 0;
  /** How far everybody is, in the server's eyes. */
  readonly done = new Map<number, number>();
  private readonly smooth = new Map<number, Smooth>();
  private ws: WebSocket | null = null;
  private key = "";
  private epoch = 0;
  private offset = 0;
  private best = 1e9;
  private sent = 0;
  private asked = 0;
  private brokeAt = 0;
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private pings: ReturnType<typeof setInterval> | null = null;
  private first: ToServer | null = null;

  constructor(private readonly url: string, private who: Person, private readonly tell: (e: NetEvent) => void, private readonly clock: () => number = () => performance.now()) {}

  /** The server's clock, in ms. */
  get now() {
    return this.clock() + this.offset;
  }
  get seat() {
    return this.room?.seats.find((s) => s.id === this.me) ?? null;
  }

  /** `first` is sent as soon as the line is open. */
  open(who: Person, first: ToServer | null = null) {
    this.who = who;
    this.first = first;
    if (this.state === "on") {
      this.send({ t: "hi", v: PROTOCOL, who });
      if (first) this.send(first);
      this.first = null;
      return;
    }
    if (this.state === "connecting") return;
    this.set("connecting");
    this.dial();
  }
  close() {
    this.send({ t: "bye" });
    this.quit();
    this.set("off");
  }
  leave() {
    this.send({ t: "bye" });
    this.forget();
  }
  send(m: ToServer) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  /** Call in every step; it sends only as often as needed. */
  pose(make: () => Pose, gates = 0) {
    const t = this.clock();
    if (!this.room || this.state !== "on" || t - this.sent < 1000 / RATE - 3) return;
    this.sent = t;
    this.send({ t: "p", c: Math.round(this.now), e: this.epoch, g: gates, p: make() });
  }
  /** I was put back on the road: my next positions are a new beginning. */
  back() {
    this.send({ t: "back", e: ++this.epoch });
  }
  /** Where somebody is now, or null while nothing is known. */
  where(id: number): Shown | null {
    return this.smooth.get(id)?.at(this.now - BEHIND) ?? null;
  }

  private dial() {
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      return this.failed("The address of the server is wrong.");
    }
    this.ws = ws;
    // Free servers sleep and need up to a minute to wake up, so only the very first call may be this patient.
    const late = setTimeout(() => ws.close(), this.room ? 5000 : 60_000);
    ws.onopen = () => {
      clearTimeout(late);
      this.best = 1e9;
      this.send({ t: "hi", v: PROTOCOL, who: this.who });
      if (this.room) this.send({ t: "again", code: this.room.code, key: this.key });
      else if (this.first) this.send(this.first);
      this.first = null;
      this.beat();
      this.pings ??= setInterval(() => this.beat(), 2000);
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      try {
        this.hear(JSON.parse(String(e.data)) as ToClient);
      } catch (x) {
        console.warn("A message from the server was not understood", x);
      }
    };
    ws.onclose = (e) => {
      clearTimeout(late);
      if (this.ws !== ws) return;
      this.ws = null;
      if (e.code === 4001) return this.failed("You joined from another window.");
      if (e.code === 4003) return this.failed("The server could not follow your driving.");
      if (e.code === 4005) return this.failed("The game was updated. Please load the page again.");
      if (e.code === 4009) return this.failed("The server is full. Please try again later.");
      if (!this.room) return this.failed(this.state === "on" ? "The connection was lost." : "The server does not answer. Please try again later.");
      this.again();
    };
  }
  /** The line broke in the middle of a room: try again until the seat is gone. */
  private again() {
    if (this.state !== "lost") {
      this.brokeAt = this.clock();
      this.tries = 0;
      this.set("lost");
    }
    if (this.clock() - this.brokeAt > GRACE * 1000) return this.failed("The connection was lost.");
    this.retry = setTimeout(() => this.dial(), Math.min(4000, 400 * 2 ** this.tries++));
  }
  private beat() {
    // No answer for a long time: the line is dead, even if nobody said so.
    if (this.asked && this.clock() - this.asked > 9000) {
      this.asked = 0;
      const ws = this.ws;
      if (ws) {
        ws.onclose?.({ code: 1006 } as CloseEvent);
        ws.close();
      }
      return;
    }
    this.asked ||= this.clock();
    this.send({ t: "ping", c: this.clock() });
  }

  private hear(m: ToClient) {
    switch (m.t) {
      case "hi":
        if (!this.room) this.set("on");
        return this.tell({ type: "rooms", rooms: m.rooms.filter((r) => courseOf(r.course)) });
      case "pong": {
        const t = this.clock(), trip = t - m.c;
        this.asked = 0;
        this.ping = this.ping ? this.ping * 0.7 + trip * 0.3 : trip;
        // The quickest answer tells the time best. Old answers slowly lose their weight, because clocks drift.
        this.best += 1;
        if (trip <= this.best) {
          this.best = trip;
          this.offset = m.s + trip / 2 - t;
        }
        return;
      }
      case "in":
        this.me = m.you;
        this.key = m.key;
        this.set("on");
        return;
      case "room": {
        const was = this.room;
        this.room = m.room;
        for (const id of this.smooth.keys()) if (!m.room.seats.some((s) => s.id === id)) this.smooth.delete(id);
        return this.tell({ type: "room", room: m.room, was });
      }
      case "start":
        for (const s of this.smooth.values()) s.clear();
        this.done.clear();
        return this.tell({ type: "start", at: m.at, course: m.course, match: m.match, grid: m.grid });
      case "s":
        for (const [id, done, stamp, pose] of m.r) {
          this.done.set(id, done);
          if (id === this.me) continue;
          let s = this.smooth.get(id);
          if (!s) this.smooth.set(id, (s = new Smooth()));
          s.add(stamp, pose);
        }
        return;
      case "fix":
        this.epoch = m.e;
        return this.tell({ type: "fix", done: m.done });
      case "done":
        return this.tell({ type: "done", id: m.id, time: m.time });
      case "end":
        return this.tell({ type: "end", match: m.match, list: m.list });
      case "horn":
        return this.tell({ type: "horn", id: m.id });
      case "smack":
        return this.tell({ type: "smack", a: m.a, b: m.b, f: m.f, n: m.n, push: m.push, d: m.d });
      case "wreck":
        return this.tell({ type: "wreck", id: m.id, by: m.by });
      case "no":
        // While coming back, "no" means the seat is gone.
        if (this.state === "lost") return this.failed(m.why);
        return this.tell({ type: "no", why: m.why });
      case "out":
        return;
    }
  }
  private failed(why: string) {
    const inside = !!this.room;
    this.quit();
    this.set("off");
    this.tell(inside ? { type: "closed", why } : { type: "no", why });
  }
  private quit() {
    if (this.retry) clearTimeout(this.retry);
    if (this.pings) clearInterval(this.pings);
    this.retry = this.pings = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.asked = 0;
    this.forget();
  }
  private forget() {
    this.room = null;
    this.key = "";
    this.me = this.epoch = 0;
    this.smooth.clear();
    this.done.clear();
  }
  private set(state: NetState) {
    if (state === this.state) return;
    this.state = state;
    this.tell({ type: "state", state });
  }
}
