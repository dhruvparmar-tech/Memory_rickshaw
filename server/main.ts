/**
 * The multiplayer server of Memory Rickshaw. One small program: it keeps the rooms in memory and talks WebSocket.
 * It needs no database and no passwords. Settings come from the environment, see server/README.md.
 */
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { cleanCode, isDerby, newCode, PROTOCOL, RATE, readMessage, type Course, type Mode, type Person, type ToClient, type ToServer } from "../src/net/protocol";
import { Room, type Link } from "../src/net/room";

const number = (name: string, or: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : or;
};
const PORT = number("PORT", 8787), MAX_PLAYERS = number("MAX_PLAYERS", 300), PER_ADDRESS = number("MAX_PER_ADDRESS", 12);
/** Websites that may connect, with commas between them. Empty: every website, which is only right for trying things out. */
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
/** Only behind a proxy of the hosting company: then the real address of a player is in a header. */
const PROXY = process.env.TRUST_PROXY === "1";

const rooms = new Map<string, Room>();
const addresses = new Map<string, number>();
const random = () => randomBytes(4).readUInt32BE() / 2 ** 32;
const key = () => randomBytes(18).toString("base64url");
const log = (text: string) => console.log(`${new Date().toISOString()} ${text}`);

const http = createServer((q, a) => {
  const ok = q.method === "GET" && (q.url === "/" || q.url === "/health");
  a.writeHead(ok ? 200 : 404, { "content-type": "application/json", "cache-control": "no-store" });
  a.end(JSON.stringify(ok ? { ok: true, protocol: PROTOCOL, players: wss.clients.size, rooms: rooms.size } : { ok: false }));
});
const wss = new WebSocketServer({
  server: http, maxPayload: 2048, perMessageDeflate: false,
  verifyClient: ({ origin }: { origin?: string }) => !ORIGINS.length || ORIGINS.includes((origin ?? "").replace(/\/$/, "")),
});
const addressOf = (q: IncomingMessage) => (PROXY && String(q.headers["x-forwarded-for"] ?? "").split(",").at(-1)?.trim()) || q.socket.remoteAddress || "?";

class Player implements Link {
  who: Person | null = null;
  room: Room | null = null;
  id = 0;
  alive = true;
  /** Messages somebody may still send; fills up with time. */
  private budget = 80;
  private last = Date.now();
  constructor(private readonly ws: WebSocket, readonly address: string) {}

  send(m: ToClient) {
    if (this.ws.readyState !== WebSocket.OPEN) return;
    // Somebody whose line is full gets no more positions, only the important things.
    if (m.t === "s" && this.ws.bufferedAmount > 64_000) return;
    this.ws.send(JSON.stringify(m));
    // The same person came back on another line.
    if (m.t === "out") {
      this.room = null;
      this.ws.close(4001, "replaced");
    }
  }
  drop(code: number, why: string) {
    this.ws.close(code, why);
  }
  hear(text: string) {
    const now = Date.now();
    this.budget = Math.min(80, this.budget + ((now - this.last) / 1000) * 40);
    this.last = now;
    if (--this.budget < 0) return this.drop(4008, "too many messages");
    const m = readMessage(text);
    if (!m) return this.drop(4007, "not understood");
    if (m.t === "ping") return this.send({ t: "pong", c: m.c, s: now });
    if (m.t === "hi") {
      if (m.v !== PROTOCOL) {
        this.send({ t: "no", why: "The game was updated. Please load the page again." });
        return this.drop(4005, "old version");
      }
      this.who = m.who;
      this.room?.dress(this.id, m.who);
      return this.send({ t: "hi", v: PROTOCOL, rooms: [...rooms.values()].filter((r) => r.inviting).slice(0, 12).map((r) => r.brief) });
    }
    if (!this.who) return;
    this.act(m, now);
  }
  private act(m: ToServer, now: number) {
    switch (m.t) {
      case "make":
        return this.enter(make(m.mode, m.course, m.open), now);
      case "quick":
        // The fullest room first, so people really meet.
        return this.enter([...rooms.values()].filter((r) => r.inviting && r.mode === m.mode && (m.mode === "roam" || isDerby(r.brief.course) === !!m.derby)).sort((a, b) => b.size - a.size)[0] ?? make(m.mode, m.derby ? "derby-mela" : "chowk", true), now);
      case "join": {
        const r = rooms.get(cleanCode(m.code));
        return r ? this.enter(r, now) : this.send({ t: "no", why: "There is no room with this code." });
      }
      case "again": {
        this.exit(now);
        const r = rooms.get(m.code), id = r?.again(this, m.key) ?? null;
        if (!r || id === null) return this.send({ t: "no", why: "The room is closed now." });
        [this.room, this.id] = [r, id];
        return;
      }
      case "bye":
        return this.exit(now);
      default:
        if (this.room && !this.room.hear(this.id, m, now)) {
          log(`removed a player with impossible positions from ${this.room.code}`);
          this.exit(now);
          this.drop(4003, "impossible positions");
        }
    }
  }
  private enter(r: Room | null, now: number) {
    this.exit(now);
    const id = r?.join(this, this.who!, now) ?? null;
    if (!r || id === null) return this.send({ t: "no", why: r ? "This room is full." : "The server is full. Please try again later." });
    [this.room, this.id] = [r, id];
  }
  private exit(now: number) {
    this.room?.leave(this.id, now);
    this.room = null;
  }
  lost() {
    this.room?.lose(this.id, this, Date.now());
  }
}
function make(mode: Mode, course: Course, open: boolean): Room | null {
  if (rooms.size >= MAX_PLAYERS) return null;
  let code = newCode(random);
  while (rooms.has(code)) code = newCode(random);
  const r = new Room(code, mode, course, open, key);
  rooms.set(code, r);
  return r;
}

const players = new Map<WebSocket, Player>();
wss.on("connection", (ws, q) => {
  const address = addressOf(q), n = addresses.get(address) ?? 0;
  if (players.size >= MAX_PLAYERS || n >= PER_ADDRESS) return ws.close(4009, "full");
  addresses.set(address, n + 1);
  const p = new Player(ws, address);
  players.set(ws, p);
  ws.on("message", (data, binary) => (binary ? p.drop(4007, "not understood") : p.hear(String(data))));
  ws.on("pong", () => (p.alive = true));
  ws.on("error", () => ws.terminate());
  ws.on("close", () => {
    players.delete(ws);
    const left = (addresses.get(address) ?? 1) - 1;
    if (left > 0) addresses.set(address, left);
    else addresses.delete(address);
    p.lost();
  });
});

const beat = setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    r.tick(now);
    if (r.empty) rooms.delete(code);
  }
}, 1000 / RATE / 2);
// Lines that are dead without telling us.
const pulse = setInterval(() => {
  for (const [ws, p] of players) {
    if (!p.alive) ws.terminate();
    p.alive = false;
    if (ws.readyState === WebSocket.OPEN) ws.ping();
  }
}, 8000);

http.listen(PORT, () => log(`Memory Rickshaw server on port ${PORT}${ORIGINS.length ? `, for ${ORIGINS.join(" ")}` : ", open for every website"}`));
for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => {
  clearInterval(beat);
  clearInterval(pulse);
  for (const ws of wss.clients) ws.close(1012, "restart");
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
});
