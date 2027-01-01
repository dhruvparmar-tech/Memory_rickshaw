/**
 * The server's own idea of how far everybody is. It uses the same tracks and gates as the game, but believes only positions
 * that are possible: nobody can be faster than a rickshaw, skip a gate, or say "I have won".
 */
import { Race, Track, CUPS, LOST, underBridge } from "../sim/race";
import { levelOf, type SkyLevelId } from "../sim/sky/levels";
import { through } from "../sim/sky/run";
import type { Gate } from "../sim/sky/track";
import { isSky, type Course, type Pose } from "./protocol";

/** Metres somebody may save up while the connection is slow. */
const SLACK = 70;

export interface Judge {
  /** Metres per second nobody can beat. */
  readonly limit: number;
  /** How much there is to do: metres in the city, gates in the sky. */
  readonly goal: number;
  begin(slot: number): Standing;
  /** Stand where this far along the way is. The server says where, never the player. */
  place(s: Standing): void;
  /** Move to a new position. Returns the part of the way (0 to 1) where the finish was crossed, or null. */
  move(s: Standing, p: Pose): number | null;
}
export interface Standing { done: number; at: readonly [number, number, number] }

class CityJudge implements Judge {
  readonly limit = 36;
  readonly goal: number;
  private readonly track: Track;
  constructor(id: Course) {
    this.track = new Track(CUPS.find((c) => c.id === id)!);
    this.goal = this.track.length * this.track.cup.laps;
  }
  begin(slot: number): Standing {
    const done = Race.grid(slot), p = this.track.beside(done, Race.lane(slot));
    return { done, at: [p.x, 0, p.z] };
  }
  place(s: Standing) {
    const p = this.track.at(s.done);
    s.at = [p.x, 0, p.z];
  }
  move(s: Standing, p: Pose) {
    const before = s.done, f = this.track.find(p[0], p[2], s.done);
    s.at = [p[0], p[1], p[2]];
    if (f.off >= LOST || underBridge(this.track, f.s, p[1])) return null;
    s.done = f.s;
    return before < this.goal && s.done >= this.goal ? (this.goal - before) / Math.max(0.01, s.done - before) : null;
  }
}
class SkyJudge implements Judge {
  readonly limit: number;
  readonly goal: number;
  private readonly gates: readonly Gate[];
  private readonly start: Gate;
  constructor(id: SkyLevelId) {
    const l = levelOf(id).draw();
    this.gates = l.gates.filter((g) => g.kind !== "start");
    this.start = l.gates.find((g) => g.kind === "start")!;
    this.goal = this.gates.length;
    this.limit = Math.max(53, ...l.pads.map((p) => p.speed)) * 1.2 + 12;
  }
  begin(): Standing {
    return { done: 0, at: this.start.p };
  }
  place(s: Standing) {
    s.at = (this.gates[s.done - 1] ?? this.start).p;
  }
  move(s: Standing, p: Pose) {
    const was = s.at, now = [p[0], p[1], p[2]] as const, g = this.gates[s.done];
    s.at = now;
    if (!g || !through(g, [...was], [...now])) return null;
    s.done++;
    if (s.done < this.goal) return null;
    const along = (q: readonly [number, number, number]) => (q[0] - g.p[0]) * g.t[0] + (q[1] - g.p[1]) * g.t[1] + (q[2] - g.p[2]) * g.t[2], a = along(was), b = along(now);
    return -a / Math.max(0.001, b - a);
  }
}
export const judgeFor = (c: Course): Judge => (isSky(c) ? new SkyJudge(c as SkyLevelId) : new CityJudge(c));

/** A purse of metres that fills with time. Whoever spends more than there is did not drive there. */
export class Purse {
  private left = SLACK;
  private last: number;
  constructor(private readonly limit: number, now: number) {
    this.last = now;
  }
  spend(metres: number, now: number): boolean {
    this.left = Math.min(SLACK, this.left + ((now - this.last) / 1000) * this.limit);
    this.last = now;
    if (metres > this.left) return false;
    this.left -= metres;
    return true;
  }
}
