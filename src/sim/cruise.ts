/** Traffic outside the city: cars, buses and trucks that follow a country road, turn round at its end, and brake for you. */
import type { Land, Road } from "./land";
import { Rng } from "./rng";

export type CruiserKind = "car" | "bus" | "truck";
export const CRUISER: Record<CruiserKind, { length: number; radius: number; speed: number }> = { car: { length: 3.8, radius: 0.95, speed: 15 }, bus: { length: 8.2, radius: 1.3, speed: 12 }, truck: { length: 6.2, radius: 1.2, speed: 11 } };
export interface Cruiser { kind: CruiserKind; road: Road; s: number; way: 1 | -1; speed: number; x: number; y: number; z: number; heading: number; pitch: number; tint: number; i: number; push: number }

export class Cruise {
  readonly list: Cruiser[] = [];
  constructor(land: Land, count: number) {
    const rng = new Rng(31), roads = land.roads.filter((r) => r.length > 260 && r.kind !== "hill");
    for (let n = 0; n < count; n++) {
      // Most of them use the highway.
      const road = n % 2 ? roads.find((r) => r.kind === "highway")! : rng.pick(roads), kind = road.half > 6.5 ? rng.pick(["car", "car", "truck", "bus"] as const) : "car";
      this.list.push({ kind, road, s: rng.range(20, road.length - 20), way: rng.chance(0.5) ? 1 : -1, speed: 0, x: 0, y: -99, z: 0, heading: 0, pitch: 0, tint: rng.int(0, 7), i: 0, push: 0 });
    }
    for (const c of this.list) this.put(c);
  }
  private put(c: Cruiser) {
    const q = c.road.spots;
    while (c.i < q.length - 2 && q[c.i + 1]!.s < c.s) c.i++;
    while (c.i > 0 && q[c.i]!.s > c.s) c.i--;
    const a = q[c.i]!, b = q[c.i + 1]!, t = Math.max(0, Math.min(1, (c.s - a.s) / Math.max(0.1, b.s - a.s))), lane = c.road.half * 0.46 * c.way, tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
    // India drives on the left.
    c.x = a.x + (b.x - a.x) * t + tz * (lane + c.push);
    c.z = a.z + (b.z - a.z) * t - tx * (lane + c.push);
    c.y = a.y + (b.y - a.y) * t;
    c.heading = Math.atan2(tx * c.way, tz * c.way);
    c.pitch = -Math.atan2((b.y - a.y) * c.way, Math.max(0.1, b.s - a.s));
  }
  /** `shut`: how far the barrier at the railway is down. */
  step(dt: number, p: { x: number; z: number }, shut: number) {
    for (const c of this.list) {
      const sin = Math.sin(c.heading), cos = Math.cos(c.heading);
      let gap = 99;
      const see = (x: number, z: number, size: number) => {
        const dx = x - c.x, dz = z - c.z, along = dx * sin + dz * cos;
        if (along > 0 && along < 34 && Math.abs(dx * cos - dz * sin) < 2.1) gap = Math.min(gap, along - size - CRUISER[c.kind].length / 2);
      };
      see(p.x, p.z, 1.6);
      for (const o of this.list) if (o !== c && o.road === c.road && o.way === c.way) see(o.x, o.z, CRUISER[o.kind].length / 2);
      if (shut > 0.2 && Math.abs(c.x - 45) < 9 && Math.abs(c.z + 262) < 40 && Math.abs(c.z + 262) > 8) see(c.x, -262 + Math.sign(c.z + 262) * 8, 1);
      const want = Math.min(CRUISER[c.kind].speed * (c.road.kind === "track" ? 0.6 : c.road.kind === "street" ? 0.7 : 1), Math.max(0, (gap - 2) * 1.1));
      c.speed += Math.max(-18 * dt, Math.min(5 * dt, want - c.speed));
      c.push *= Math.exp(-2 * dt);
      c.s += c.speed * c.way * dt;
      if (c.s < 14 || c.s > c.road.length - 14) {
        c.way = c.s < 14 ? 1 : -1;
        c.s = Math.max(14, Math.min(c.road.length - 14, c.s));
      }
      this.put(c);
    }
  }
}
