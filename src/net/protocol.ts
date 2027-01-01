/**
 * What the game and the server say to each other. Both import this file, so they can never disagree.
 * Nothing that arrives from outside is trusted: `read...` functions turn it into something safe, or null.
 */
import { CUPS } from "../sim/race";
import { LEVELS, type SkyLevelId } from "../sim/sky/levels";
import { DERBIES } from "../sim/sky/derby";
import { ROOFS } from "../sim/sky/roofs";
import type { CupId } from "../sim/race";

export const PROTOCOL = 2;
/** Players in one room. */
export const SEATS = 6;
/** Positions per second. */
export const RATE = 15;
/** Seconds a lost player keeps the seat. */
export const GRACE = 20;
/** Seconds from "everybody is ready" to "go". */
export const LEAD = 4.5;

export type Mode = "roam" | "race";
export type Course = CupId | SkyLevelId;
/** Everything that can be played online: the cups, the sky levels, the rooftops and the derby arenas. */
export const COURSES: readonly { id: Course; name: string; group: string; sky: boolean }[] = [
  ...CUPS.map((c) => ({ id: c.id, name: c.name, group: "City", sky: false })),
  ...ROOFS.map((l) => ({ id: l.id, name: l.name, group: "Rooftops", sky: true })),
  ...LEVELS.map((l) => ({ id: l.id, name: l.name, group: "Sky", sky: true })),
  ...DERBIES.map((l) => ({ id: l.id, name: l.name, group: "Derby", sky: true })),
];
export const courseOf = (id: string) => COURSES.find((c) => c.id === id);
export const isDerby = (id: string) => courseOf(id)?.group === "Derby";
export const isSky = (id: string) => !!courseOf(id)?.sky;
/** Money for a place, if at least two people started. The server decides the place. */
export const PRIZES = [120, 70, 40] as const;

/** Place, forward, up, speed, steering, and flags. 12 numbers, short enough to send often. */
export type Pose = [x: number, y: number, z: number, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, speed: number, steer: number, flags: number];
export const FLAG = { boost: 1, slide: 2, brake: 4, air: 8 } as const;

export interface Person { name: string; paint: string; vehicle: string }
export interface Seat extends Person { id: number; ready: boolean; /** False while the connection is lost. */ here: boolean; /** Drives in the race that is running. */ racing: boolean }
export interface RoomInfo { code: string; open: boolean; mode: Mode; course: Course; state: "lobby" | "race"; host: number; seats: Seat[] }
export interface Result { id: number; name: string; place: number; /** Seconds, or null when somebody did not finish. In a derby: how long they lasted. */ time: number | null; prize: number; derby?: { health: number; dealt: number; wrecks: number } }

export type ToServer =
  | { t: "hi"; v: number; who: Person }
  | { t: "make"; mode: Mode; course: Course; open: boolean }
  /** `derby`: a room that is going to crash, not race. */
  | { t: "quick"; mode: Mode; derby?: boolean }
  | { t: "join"; code: string }
  /** After a lost connection: take the old seat again. */
  | { t: "again"; code: string; key: string }
  | { t: "ready"; on: boolean }
  | { t: "course"; course: Course }
  /** `c`: server time when this was true. `e`: counts jumps, so an old position is never mistaken for a new one. `g`: gates passed. */
  | { t: "p"; c: number; e: number; g: number; p: Pose }
  /** I was put back on the road. */
  | { t: "back"; e: number }
  /** Derby: I drove into `id`. `n`: flat direction from them to me. The server looks up where both really were. */
  | { t: "ram"; id: number; c: number; n: [x: number, z: number] }
  | { t: "horn" }
  | { t: "ping"; c: number }
  | { t: "bye" };
export type ToClient =
  | { t: "hi"; v: number; rooms: { code: string; mode: Mode; course: Course; n: number }[] }
  | { t: "in"; you: number; key: string }
  | { t: "room"; room: RoomInfo }
  /** `at`: server time of "go". `grid`: who stands where. */
  | { t: "start"; at: number; course: Course; match: string; grid: number[] }
  /** Derby: `a` drove into `b` (0: into a drum or beam) at speed `f`. `n` points from b to a, `push` is for b, `d` is the damage of both. */
  | { t: "smack"; a: number; b: number; f: number; n: [x: number, z: number]; push: number; d: [a: number, b: number] }
  | { t: "wreck"; id: number; by: number }
  /** `n`: server time. Every row: id, progress (in a derby: health), age of the pose in ms, pose. */
  | { t: "s"; n: number; r: [id: number, done: number, stamp: number, pose: Pose][] }
  | { t: "fix"; e: number; done: number }
  | { t: "done"; id: number; time: number }
  | { t: "end"; match: string; list: Result[] }
  | { t: "horn"; id: number }
  | { t: "pong"; c: number; s: number }
  | { t: "out" }
  | { t: "no"; why: string };

/* ------------------------------------------------------------------ reading */

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE = 5;
export const newCode = (random: () => number) => Array.from({ length: CODE }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join("");
/** People type codes in small letters and with spaces. */
export const cleanCode = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE);
/** A name is plain text of at most 16 letters, in any language. No invisible or direction-changing characters. */
export const cleanName = (s: unknown) => [...String(s ?? "").normalize("NFC").replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, "").replace(/\s+/g, " ").trim()].slice(0, 16).join("").trim() || "Driver";
const word = (s: unknown) => (typeof s === "string" && /^[a-z0-9-]{1,20}$/.test(s) ? s : "classic");
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const whole = (v: unknown, most: number): v is number => num(v) && Number.isInteger(v) && v >= 0 && v <= most;

export function readPose(v: unknown): Pose | null {
  if (!Array.isArray(v) || v.length !== 12 || !v.every(num)) return null;
  const p = v as unknown as Pose, near = (i: number) => Math.abs(Math.hypot(p[i]!, p[i + 1]!, p[i + 2]!) - 1) < 0.1;
  if (Math.abs(p[0]) > 3000 || Math.abs(p[1]) > 2000 || Math.abs(p[2]) > 3000 || !near(3) || !near(6) || Math.abs(p[9]) > 200 || Math.abs(p[10]) > 1.01 || !whole(p[11], 15)) return null;
  return p;
}
export function readMessage(text: string): ToServer | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const mode = m.mode === "roam" || m.mode === "race" ? m.mode : null, course = typeof m.course === "string" ? courseOf(m.course)?.id : undefined;
  switch (m.t) {
    case "hi": {
      const w = (m.who && typeof m.who === "object" ? m.who : {}) as Record<string, unknown>;
      return num(m.v) ? { t: "hi", v: m.v, who: { name: cleanName(w.name), paint: word(w.paint), vehicle: word(w.vehicle) } } : null;
    }
    case "make": return mode && course ? { t: "make", mode, course, open: m.open === true } : null;
    case "quick": return mode ? { t: "quick", mode, derby: m.derby === true } : null;
    case "join": return { t: "join", code: cleanCode(m.code) };
    case "again": return typeof m.key === "string" && m.key.length < 80 ? { t: "again", code: cleanCode(m.code), key: m.key } : null;
    case "ready": return { t: "ready", on: m.on === true };
    case "course": return course ? { t: "course", course } : null;
    case "p": {
      const p = readPose(m.p);
      return p && num(m.c) && whole(m.e, 1e6) && whole(m.g, 1e4) ? { t: "p", c: m.c, e: m.e, g: m.g, p } : null;
    }
    case "back": return whole(m.e, 1e6) ? { t: "back", e: m.e } : null;
    case "ram": {
      const n = m.n;
      return whole(m.id, 1e6) && num(m.c) && Array.isArray(n) && n.length === 2 && n.every(num) && Math.abs(Math.hypot(n[0], n[1]) - 1) < 0.05 ? { t: "ram", id: m.id, c: m.c, n: [n[0], n[1]] } : null;
    }
    case "horn": return { t: "horn" };
    case "ping": return num(m.c) ? { t: "ping", c: m.c } : null;
    case "bye": return { t: "bye" };
    default: return null;
  }
}
const cut = (v: number, k: number) => Math.round(v * k) / k;
export const packPose = (p: readonly number[], f: readonly number[], u: readonly number[], speed: number, steer: number, flags: number): Pose =>
  [cut(p[0]!, 100), cut(p[1]!, 100), cut(p[2]!, 100), cut(f[0]!, 1000), cut(f[1]!, 1000), cut(f[2]!, 1000), cut(u[0]!, 1000), cut(u[1]!, 1000), cut(u[2]!, 1000), cut(speed, 10), cut(steer, 100), flags];
