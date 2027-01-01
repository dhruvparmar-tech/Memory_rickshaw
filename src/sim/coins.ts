/** Coins hidden in the city: in yards, gardens and lanes behind the houses. The same places every day; each can be found once a day. */
import type { CityPlan } from "./plan";
import { Rng } from "./rng";
import type { World } from "./world";

export const CITY_COIN = 5;
export function cityCoins(plan: CityPlan, world: World, count = 32): { x: number; z: number }[] {
  const rng = new Rng(77), out: { x: number; z: number }[] = [], hit = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
  const free = (x: number, z: number, r: number) => !world.resolve(x, z, r, 0.1, hit).hit;
  for (let tries = 0; tries < 6000 && out.length < count; tries++) {
    const b = rng.pick(plan.blocks), x = rng.range(b.x0 + 3.5, b.x1 - 3.5), z = rng.range(b.z0 + 3.5, b.z1 - 3.5);
    if (!free(x, z, 1.7) || out.some((c) => Math.hypot(c.x - x, c.z - z) < 30)) continue;
    // There must be a straight way in from one of the four streets.
    const ways = [[b.x0 - 2, z], [b.x1 + 2, z], [x, b.z0 - 2], [x, b.z1 + 2]] as const;
    if (ways.some(([wx, wz]) => {
      const n = Math.ceil(Math.hypot(wx - x, wz - z));
      for (let i = 0; i <= n; i++) if (!free(x + ((wx - x) * i) / n, z + ((wz - z) * i) / n, 1.25)) return false;
      return true;
    })) out.push({ x, z });
  }
  return out;
}
