/** Stands full of people, banners and floodlights around the derby arena. */
import type { Ribbon } from "../../sim/sky/track";
import { Rng } from "../../sim/rng";
import { Geo, glow, rgb, S } from "../geo";

export function stadium(r: Ribbon, light: string, low: boolean): Geo {
  const g = new Geo(), rng = new Rng(3), a = r.nodes[0]!.p, b = r.nodes[r.nodes.length - 1]!.p, cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2, y = a[1], w = r.nodes[0]!.w, l = r.length / 2;
  const cloth = ["#d8334a", "#f0a51e", "#2f8f83", "#7b3fa0", "#fbf4e4", "#2b6cb8", "#e6589b", "#e8642c"], skin = ["#9a6240", "#7a4a30", "#b9805a"];
  const night = light === "night";
  for (const [x, z, turn, long] of [[w + 1.5, 0, Math.PI / 2, l * 2], [-w - 1.5, 0, -Math.PI / 2, l * 2], [0, l + 1.5, 0, w * 2], [0, -l - 1.5, Math.PI, w * 2]] as const) g.in(cx + x, y, cz + z, turn, () => {
    // A painted wall, then rows of steps. Here +z leads away from the arena.
    g.s = S.paint;
    g.box(0, -1.2, -0.9, long + 3, 1.15, 2.6, rgb("#8c3a2a"));
    const n = Math.round(long / 3);
    for (let i = 0; i < n; i++) g.box(-long / 2 + (i + 0.5) * (long / n), -1, 0.2, long / n, 3.1, 0.4, rgb(i % 2 ? "#a3222c" : "#ffd23f"));
    for (let k = 0; k < 5; k++) {
      g.s = S.stone;
      g.box(0, -3, 2 + k * 2.1, long + k * 4, 4.6 + k * 1.25, 2.1, rgb(k % 2 ? "#c9a06a" : "#b98a5a"));
      const m = Math.floor((long + k * 4) / (low ? 3.2 : 1.5));
      for (let i = 0; i < m; i++) {
        if (rng.chance(0.18)) continue;
        const px = -(long + k * 4) / 2 + (i + 0.5) * ((long + k * 4) / m), py = 1.6 + k * 1.25, pz = 1.7 + k * 2.1;
        g.s = S.cloth;
        g.blob(px, py + 0.42, pz, 0.27, 0.46, 0.22, rgb(rng.pick(cloth)), { dark: 0.6 });
        g.s = S.skin;
        g.blob(px, py + 1.02, pz, 0.16, 0.18, 0.16, rgb(rng.pick(skin)), { dark: 0.7 });
        if (rng.chance(0.2)) g.as(S.cloth, () => g.sheet([px + 0.3, py + 1.2, pz], [px + 0.9, py + 1.25, pz], [px + 0.9, py + 1.65, pz], [px + 0.3, py + 1.6, pz], rgb(rng.pick(cloth))));
      }
    }
    // Poles with flags and floodlights.
    for (const s of [-1, 1]) {
      const px = (s * long) / 2.4;
      g.as(S.chrome, () => g.cyl(px, 0, 13.4, 0.3, 0.2, 19, 8, rgb("#9aa2ad")));
      g.as(S.plastic, () => g.rbox(px, 19, 12.8, 5, 2.4, 0.5, 0.15, rgb("#2b2733")));
      g.as(glow(night ? 0.75 : 0.25), () => {
        for (let i = 0; i < 4; i++) for (const q of [-0.55, 0.55]) g.ball(px - 1.8 + i * 1.2, 19 + q, 12.5, 0.42, 0.42, 0.14, rgb("#fff6dd"), 10);
      });
    }
    for (let i = 0; i < 14; i++) g.as(S.cloth, () => g.tri([-long / 2 + i * (long / 14), 9.3, 12.3], [-long / 2 + (i + 0.8) * (long / 14), 9.3, 12.3], [-long / 2 + (i + 0.4) * (long / 14), 7.6, 12.1], rgb(cloth[i % 8]!), true));
  });
  return g;
}
