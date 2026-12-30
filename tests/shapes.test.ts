import { describe, expect, it } from "vitest";
import { Geo, rgb } from "../src/render/geo";
import * as vehicles from "../src/render/vehicles";
import { figure } from "../src/render/people";
import { FARE_LOOKS, LOOKS } from "../src/render/markers";

/** Share of triangles whose light direction agrees with the side they are seen from. */
function agree(g: Geo): number {
  const b = g.build(), p = b.getAttribute("position").array, n = b.getAttribute("normal").array, i = b.index!.array;
  let ok = 0, all = 0;
  for (let t = 0; t < i.length; t += 3) {
    const [a, c, d] = [i[t]! * 3, i[t + 1]! * 3, i[t + 2]! * 3] as [number, number, number];
    const u = [0, 1, 2].map((k) => p[c + k]! - p[a + k]!) as [number, number, number], v = [0, 1, 2].map((k) => p[d + k]! - p[a + k]!) as [number, number, number];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...f) < 1e-7) continue;
    const q = [0, 1, 2].reduce((s, k) => s + f[k]! * (n[a + k]! + n[c + k]! + n[d + k]!), 0);
    all++;
    if (q > 0) ok++;
  }
  return ok / all;
}
const W = rgb("#ffffff");

describe("shapes face the right way (otherwise they look black or invisible)", () => {
  it("basic shapes", () => {
    const list: Record<string, (g: Geo) => void> = {
      box: (g) => g.box(0, 0, 0, 1, 1, 1, W), rbox: (g) => g.rbox(0, 0, 0, 1, 1, 1, 0.1, W), cyl: (g) => g.cyl(0, 0, 0, 1, 1, 1, 9, W), ball: (g) => g.ball(0, 0, 0, 1, 2, 1, W, 12),
      lathe: (g) => g.lathe(0, 0, 0, [[1, 0], [1.2, 1], [0.4, 2]], 12, W), tube: (g) => g.tube([[0, 0, 0], [0, 1, 0], [1, 2, 0], [1, 2, 3]], 0.2, 8, W), wheel: (g) => g.wheel(0, 0, 0, 1, 0.4, 12, W, W),
      hull: (g) => g.hull([{ z: 1, w: 1, lo: 0, hi: 1 }, { z: -1, w: 1, lo: 0, hi: 1 }], 16, W), hullBack: (g) => g.hull([{ z: -1, w: 1, lo: 0, hi: 1 }, { z: 1, w: 1, lo: 0, hi: 1 }], 16, W),
    };
    for (const [name, draw] of Object.entries(list)) {
      const g = new Geo();
      draw(g);
      expect(agree(g), name).toBeGreaterThan(0.985);
    }
  });
  it("vehicles and people", () => {
    for (const [name, make] of Object.entries(vehicles)) if (typeof make === "function") expect(agree((make as () => Geo)()), name).toBeGreaterThan(0.97);
    for (const l of [...Object.values(LOOKS), ...FARE_LOOKS]) {
      const g = new Geo();
      figure(g, l);
      expect(agree(g)).toBeGreaterThan(0.97);
    }
  });
});
