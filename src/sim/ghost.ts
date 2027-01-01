/**
 * Ghosts: a run written down ten times a second, small enough for the browser's memory, and played back smoothly.
 * They belong to this device. Nobody else's times are ever shown as if they were a world record.
 */
import { add, lerp, sub, unit, type V3 } from "./sky/vec";

const EVERY = 0.1, POS = 20, VERSION = 1, BYTES = 12;
export interface GhostFile { v: number; time: number; on: string; /** Place, for which vehicle it was, and the packed numbers. */ vehicle: string; data: string }
export interface Pose { p: V3; fwd: V3; up: V3 }

export class Recorder {
  private readonly list: Pose[] = [];
  private next = 0;
  /** Call in every step; it only writes when the time has come. Half an hour is enough for anybody. */
  add(time: number, q: Pose) {
    if (time < this.next || this.list.length > 18000) return;
    this.next += EVERY;
    this.list.push({ p: q.p, fwd: q.fwd, up: q.up });
  }
  pack(time: number, on: string, vehicle: string): GhostFile {
    const bytes = new Uint8Array(this.list.length * BYTES), view = new DataView(bytes.buffer);
    this.list.forEach((q, i) => {
      for (let k = 0; k < 3; k++) {
        view.setInt16(i * BYTES + k * 2, Math.max(-32768, Math.min(32767, Math.round(q.p[k]! * POS))));
        view.setInt8(i * BYTES + 6 + k, Math.round(q.fwd[k]! * 127));
        view.setInt8(i * BYTES + 9 + k, Math.round(q.up[k]! * 127));
      }
    });
    let text = "";
    for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
    return { v: VERSION, time: Math.round(time * 100) / 100, on, vehicle, data: btoa(text) };
  }
}

export class Ghost {
  private readonly list: Pose[] = [];
  private near = 0;
  private constructor(readonly file: GhostFile) {}

  /** Null for anything that is not a complete ghost. */
  static read(file: unknown): Ghost | null {
    const f = file as Partial<GhostFile> | null;
    if (!f || typeof f !== "object" || f.v !== VERSION || typeof f.data !== "string" || !(Number(f.time) > 0)) return null;
    try {
      const text = atob(f.data), bytes = Uint8Array.from(text, (c) => c.charCodeAt(0)), view = new DataView(bytes.buffer), n = Math.floor(bytes.length / BYTES);
      if (n < 2) return null;
      const g = new Ghost({ v: VERSION, time: Number(f.time), on: String(f.on ?? ""), vehicle: String(f.vehicle ?? "classic"), data: f.data });
      for (let i = 0; i < n; i++) {
        const P = (k: number) => view.getInt16(i * BYTES + k * 2) / POS, F = (k: number) => view.getInt8(i * BYTES + k) / 127;
        g.list.push({ p: [P(0), P(1), P(2)], fwd: unit([F(6), F(7), F(8)], [0, 0, 1]), up: unit([F(9), F(10), F(11)], [0, 1, 0]) });
      }
      return g;
    } catch {
      return null;
    }
  }
  get time() {
    return this.file.time;
  }
  at(time: number): Pose {
    const f = Math.max(0, Math.min(this.list.length - 1, time / EVERY)), i = Math.min(this.list.length - 2, Math.floor(f)), t = f - i, a = this.list[i]!, b = this.list[i + 1]!;
    // A fall and the way back are a cut, not a flight.
    if (Math.hypot(...sub(a.p, b.p)) > 14) return t < 0.5 ? a : b;
    return { p: lerp(a.p, b.p, t), fwd: unit(lerp(a.fwd, b.fwd, t), a.fwd), up: unit(lerp(a.up, b.up, t), a.up) };
  }
  /**
   * How far behind (+) or ahead (-) of the ghost somebody at this place is, in seconds: the time now, minus the time when
   * the ghost was here. It only looks near the last answer, so roads that cross do not confuse it.
   */
  gap(time: number, p: V3): number | null {
    let best = 1e9, at = this.near;
    for (let i = Math.max(0, this.near - 25); i < Math.min(this.list.length, this.near + 90); i++) {
      const d = Math.hypot(...sub(this.list[i]!.p, p));
      if (d < best) [best, at] = [d, i];
    }
    if (best > 45) return null;
    this.near = at;
    return time - at * EVERY;
  }
  rewind() {
    this.near = 0;
  }
}
/** A point a little above the ground, for the name over a ghost. */
export const over = (q: Pose, h: number): V3 => add(q.p, [0, 1, 0], h);
