/** The taxi company: jobs, what they pay, and how the company grows. No graphics. */
import { Rng } from "./rng";
import { FARES, type Stop } from "./rides";

export type JobKind = "ride" | "package" | "food" | "rush" | "long" | "safe" | "stops" | "cargo" | "vip" | "medicine";
interface Kind {
  name: string;
  text: string;
  /** Company level that brings these customers. */
  level: number;
  /** Compared with an ordinary ride. */
  pay: number;
  /** Metres from the pickup to the (next) stop. */
  far: readonly [number, number];
  legs: number;
  /** Seconds for a metre; 0 has no clock. */
  clock: number;
  /** More bumps than this, and the job is lost. */
  bumps?: number;
  /** Nobody in the back who could complain. */
  goods?: boolean;
}
export const KINDS: Record<JobKind, Kind> = {
  ride: { name: "Passenger", text: "An ordinary ride across town", level: 1, pay: 1, far: [110, 260], legs: 1, clock: 0 },
  package: { name: "Package", text: "A parcel, well tied up", level: 1, pay: 1.05, far: [130, 300], legs: 1, clock: 0, goods: true },
  food: { name: "Hot food", text: "It tastes best while it steams", level: 2, pay: 1.35, far: [120, 260], legs: 1, clock: 0.115, goods: true },
  rush: { name: "In a hurry", text: "The train leaves without waiting", level: 2, pay: 1.45, far: [150, 300], legs: 1, clock: 0.1 },
  long: { name: "Long way", text: "From one end of the map to the other", level: 3, pay: 1.3, far: [300, 900], legs: 1, clock: 0 },
  safe: { name: "Careful, please", text: "Glass bangles. Two bumps at the most", level: 3, pay: 1.6, far: [130, 300], legs: 1, clock: 0, bumps: 2, goods: true },
  stops: { name: "Errands", text: "Three stops, one customer", level: 4, pay: 1.25, far: [90, 200], legs: 3, clock: 0 },
  cargo: { name: "Cargo", text: "Heavy sacks: slow to start, slow to stop", level: 4, pay: 1.7, far: [160, 420], legs: 1, clock: 0, goods: true },
  vip: { name: "Film star", text: "Smooth, quick, and no questions", level: 5, pay: 2.3, far: [180, 420], legs: 1, clock: 0.125, bumps: 3 },
  medicine: { name: "Medicine", text: "The hospital is waiting. Go, go, go!", level: 6, pay: 2.6, far: [180, 420], legs: 1, clock: 0.088, goods: true },
};
export const COMPANY = [
  { name: "One rickshaw", cost: 0 }, { name: "Corner stand", cost: 300 }, { name: "Two phones", cost: 700 }, { name: "Market office", cost: 1400 }, { name: "City company", cost: 2600 }, { name: "Memory Cabs", cost: 4400 },
] as const;

export interface Job {
  kind: JobKind;
  who: string;
  /** Index into FARES for the face; goods have none. */
  look: number;
  /** Pickup first, then every stop. */
  stops: Stop[];
  metres: number;
  /** Seconds after the pickup, or 0. */
  limit: number;
  pay: number;
  xp: number;
}
const dist = (a: Stop, b: Stop) => Math.hypot(a.x - b.x, a.z - b.z);

/** Different offers, as far as the company's customers go. */
export function offers(stops: readonly Stop[], level: number, near: { x: number; z: number }, rng: Rng, count = 4): Job[] {
  const kinds = (Object.keys(KINDS) as JobKind[]).filter((k) => KINDS[k].level <= level), out: Job[] = [];
  // New kinds come a little more often, so a bigger company is felt at once.
  const luck = new Map(kinds.map((k) => [k, KINDS[k].level * 0.5 + rng.range(0, 7)])), pool = [...kinds].sort((a, b) => luck.get(b)! - luck.get(a)!);
  for (let tries = 0; tries < 400 && out.length < count; tries++) {
    const kind = pool[out.length % pool.length]!, k = KINDS[kind], from = rng.pick(stops);
    const d0 = Math.hypot(from.x - near.x, from.z - near.z);
    if (d0 < 35 || (d0 > 230 && tries < 300) || out.some((j) => dist(j.stops[0]!, from) < 20)) continue;
    const list = [from];
    for (let n = 0; n < k.legs; n++) {
      const last = list[list.length - 1]!, fit = stops.filter((s) => dist(s, last) > k.far[0] && dist(s, last) < k.far[1] && !list.includes(s));
      if (!fit.length) break;
      list.push(rng.pick(fit));
    }
    if (list.length < k.legs + 1) continue;
    const metres = list.slice(1).reduce((s, q, i) => s + Math.abs(q.x - list[i]!.x) + Math.abs(q.z - list[i]!.z), 0), look = rng.int(0, FARES.length - 1);
    out.push({
      kind, look, who: k.goods ? k.name : FARES[look]!.name, stops: list, metres: Math.round(metres), limit: k.clock ? Math.round(10 + metres * k.clock) : 0,
      pay: Math.round(((14 + metres * 0.11) * k.pay * (1 + (level - 1) * 0.08)) / 5) * 5, xp: Math.round(14 + metres * 0.05 * k.pay),
    });
  }
  return out;
}

export interface Bill { base: number; time: number; mood: number; bumps: number; total: number; stars: number }
/** What the customer pays in the end. */
export function bill(job: Job, time: number, mood: number, bumps: number): Bill {
  const left = job.limit ? Math.max(0, (job.limit - time) / job.limit) : 0, slow = job.limit ? 0 : Math.max(0, 1 - time / (job.metres * 0.14 + 12));
  const quick = Math.round(job.pay * (job.limit ? left * 0.9 : slow * 0.35)), happy = KINDS[job.kind].goods ? 0 : Math.round((job.pay * (mood - 50)) / 100 * 0.6), fine = -Math.min(Math.round(job.pay * 0.5), bumps * 6);
  const total = Math.max(5, job.pay + quick + happy + fine);
  return { base: job.pay, time: quick, mood: happy, bumps: fine, total, stars: 1 + (bumps <= 1 ? 1 : 0) + ((KINDS[job.kind].goods ? bumps === 0 : mood >= 70) ? 1 : 0) };
}

export type TaxiEvent = { type: "stop"; index: number; last: boolean } | { type: "done" } | { type: "late" } | { type: "broken" };
const RING = 4.6, WAIT = 0.9;
export class Taxi {
  at = 0;
  /** Seconds since the pickup. */
  time = 0;
  bumps = 0;
  over = false;
  /** 0 to 1 while standing in the ring. */
  load = 0;
  readonly events: TaxiEvent[] = [];
  constructor(readonly job: Job) {}
  get target(): Stop {
    return this.job.stops[Math.min(this.at, this.job.stops.length - 1)]!;
  }
  get aboard() {
    return this.at > 0 && !this.over;
  }
  get left() {
    return this.job.limit ? Math.max(0, this.job.limit - this.time) : 0;
  }
  bump(force: number) {
    if (!this.aboard || force <= 4) return;
    this.bumps++;
    const most = KINDS[this.job.kind].bumps;
    if (most !== undefined && this.bumps > most) this.end("broken");
  }
  private end(type: "late" | "broken" | "done") {
    this.over = true;
    this.events.push({ type });
  }
  step(dt: number, p: { x: number; z: number; speed: number }) {
    if (this.over) return;
    if (this.at > 0) this.time += dt;
    if (this.job.limit && this.time > this.job.limit) return this.end("late");
    const t = this.target;
    this.load = Math.hypot(t.x - p.x, t.z - p.z) < RING && p.speed < 2.4 ? this.load + dt / WAIT : 0;
    if (this.load < 1) return;
    this.load = 0;
    this.events.push({ type: "stop", index: this.at, last: this.at === this.job.stops.length - 1 });
    this.at++;
    if (this.at >= this.job.stops.length) this.end("done");
  }
}
