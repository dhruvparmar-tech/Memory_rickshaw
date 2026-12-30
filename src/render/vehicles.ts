/** Traffic for every world: old saloon cars, buses and trucks; boats for the sea; wind-up toys for toy town. */
import { Geo, glow, rgb, S, shade, type P3, type RGB } from "./geo";
import { figure } from "./people";

const BLACK = rgb("#211e26"), CHROME = rgb("#dfe2e8"), GLASS = rgb("#24343d"), CREAM = rgb("#fbf4e4"), YELLOW = rgb("#f7b71d"), WOOD = rgb("#8a5a35"), RED = rgb("#e0202c"), GOLD = rgb("#f2b632");
/** Neutral paint: each copy gets its own colour. */
const PAINT: RGB = [1, 1, 1];
const pane = [2, 14, 120, 2] as const;

function lamp(g: Geo, x: number, y: number, z: number, r: number) {
  g.as(S.chrome, () => g.ball(x, y, z - 0.03, r * 1.18, r * 1.18, 0.07, CHROME, 12));
  g.as(glow(0.07), () => g.ball(x, y, z + 0.02, r * 0.95, r * 0.95, 0.045, rgb("#fff0c4"), 12));
}
function tail(g: Geo, x: number, y: number, z: number, w = 0.09, h = 0.11) {
  g.as(glow(0.05), () => g.rbox(x, y, z, w, h, 0.05, 0.02, RED));
}
function person(g: Geo, x: number, y: number, z: number, look: Parameters<typeof figure>[1], s = 0.94) {
  g.in(x, y, z, 0, () => {
    figure(g, look, 6);
    g.limb = 0;
  }, s);
}
const DRIVER = { style: "shirt", skin: "#9a6240", hair: "short", hairColor: "#1d1618", main: "#c79a5b", second: "#6b5a45", trim: "#d8334a", moustache: "#1d1618" } as const;

/** Round-shouldered old Indian saloon car. */
export function car(taxi = false): Geo {
  const g = new Geo();
  for (const z of [1.18, -1.2]) for (const x of [-0.7, 0.7]) g.wheel(x, 0.33, z, 0.33, 0.2, 16, BLACK, CHROME);
  g.s = S.paint;
  g.hull([
    { z: 1.98, w: 0.5, lo: 0.36, hi: 0.72, sq: 4 }, { z: 1.9, w: 0.68, lo: 0.3, hi: 0.86, sq: 4 }, { z: 1.6, w: 0.78, lo: 0.27, hi: 0.95, sq: 4 }, { z: 0.9, w: 0.82, lo: 0.26, hi: 1.0, sq: 5 },
    { z: 0, w: 0.84, lo: 0.26, hi: 0.98, sq: 6 }, { z: -0.9, w: 0.83, lo: 0.26, hi: 0.99, sq: 5 }, { z: -1.55, w: 0.77, lo: 0.29, hi: 0.95, sq: 4 }, { z: -1.88, w: 0.64, lo: 0.34, hi: 0.82, sq: 4 }, { z: -1.97, w: 0.46, lo: 0.4, hi: 0.72, sq: 4 },
  ], 24, PAINT);
  // Bulging wings over the wheels.
  for (const x of [-0.72, 0.72]) for (const z of [1.2, -1.2]) g.ball(x, 0.56, z, 0.17, 0.34, 0.52, PAINT, 12);
  g.as(pane, () => g.hull([{ z: 0.92, w: 0.5, lo: 0.9, hi: 0.98 }, { z: 0.5, w: 0.655, lo: 0.9, hi: 1.38, sq: 4 }, { z: -0.2, w: 0.68, lo: 0.9, hi: 1.46, sq: 4 }, { z: -0.85, w: 0.65, lo: 0.9, hi: 1.38, sq: 4 }, { z: -1.3, w: 0.5, lo: 0.9, hi: 0.99 }], 20, GLASS));
  g.hull([{ z: 0.56, w: 0.5, lo: 1.35, hi: 1.4, sq: 3 }, { z: 0.38, w: 0.63, lo: 1.34, hi: 1.475, sq: 3 }, { z: -0.2, w: 0.665, lo: 1.36, hi: 1.535, sq: 3 }, { z: -0.76, w: 0.63, lo: 1.34, hi: 1.475, sq: 3 }, { z: -0.95, w: 0.5, lo: 1.35, hi: 1.4, sq: 3 }], 18, taxi ? YELLOW : PAINT);
  for (const s of [-1, 1]) for (const [z0, z1] of [[0.95, 0.5], [0.0, -0.02], [-1.22, -0.82]] as const) g.tube([[s * 0.71, 0.94, z0], [s * 0.655, 1.4, z1]], 0.032, 6, PAINT);
  g.as(S.chrome, () => {
    for (const z of [2.0, -2.0]) g.tube([[-0.8, 0.46, z * 0.93], [-0.55, 0.45, z], [0.55, 0.45, z], [0.8, 0.46, z * 0.93]], 0.055, 8, CHROME);
    for (let k = 0; k < 7; k++) g.rbox(0, 0.54 + k * 0.042, 1.965 - k * 0.006, 0.62 - Math.abs(k - 3) * 0.03, 0.018, 0.04, 0.008, CHROME);
    for (const s of [-1, 1]) {
      g.tube([[s * 0.845, 0.72, 0.9], [s * 0.855, 0.72, 0], [s * 0.845, 0.72, -0.9]], 0.014, 5, CHROME);
      g.rbox(s * 0.86, 0.84, 0.18, 0.03, 0.03, 0.14, 0.01, CHROME);
      g.ball(s * 0.84, 1.03, 0.78, 0.07, 0.05, 0.04, CHROME, 8);
    }
  });
  for (const s of [-1, 1]) {
    lamp(g, s * 0.56, 0.72, 1.9, 0.125);
    tail(g, s * 0.58, 0.68, -1.9);
  }
  if (taxi) {
    g.as(glow(0.35), () => g.rbox(0, 1.6, 0, 0.4, 0.13, 0.14, 0.03, rgb("#ffd76a")));
    g.as(S.wood, () => {
      for (const [z, w, c] of [[-0.35, 0.8, "#8a5a35"], [-0.62, 0.5, "#a3222c"]] as const) g.rbox(0, 1.68, z, w, 0.24, 0.3, 0.04, rgb(c));
    });
  }
  return g;
}

/** A simpler cousin of the player's rickshaw. */
export function auto(): Geo {
  const g = new Geo();
  g.wheel(0, 0.28, 1.05, 0.28, 0.13, 14, BLACK, CHROME);
  for (const x of [-0.58, 0.58]) g.wheel(x, 0.28, -0.82, 0.28, 0.13, 14, BLACK, CHROME);
  g.s = S.paint;
  g.hull([{ z: -1.36, w: 0.6, lo: 0.4, hi: 1.02, sq: 6 }, { z: -1.27, w: 0.66, lo: 0.33, hi: 1.07, sq: 7 }, { z: -0.36, w: 0.66, lo: 0.33, hi: 1.07, sq: 7 }], 24, PAINT);
  g.hull([{ z: 0.46, w: 0.62, lo: 0.34, hi: 1.06, sq: 5 }, { z: 0.8, w: 0.58, lo: 0.37, hi: 1.1, sq: 4 }, { z: 1.08, w: 0.45, lo: 0.44, hi: 1.06, sq: 3.4 }, { z: 1.28, w: 0.28, lo: 0.54, hi: 0.96, sq: 3 }, { z: 1.37, w: 0.12, lo: 0.64, hi: 0.86, sq: 2.6 }], 24, (a) => (a > 100 && a < 260 ? PAINT : YELLOW));
  g.rbox(0, 0.3, 0.05, 1.2, 0.09, 1.1, 0.03, BLACK);
  for (const s of [-1, 1]) g.rbox(s * 0.67, 0.72, -0.82, 0.03, 0.06, 0.92, 0.012, YELLOW);
  g.s = S.cloth;
  const roof: P3[][] = ([[0.78, 1.66, 0.58], [0.5, 1.75, 0.64], [-0.3, 1.77, 0.66], [-1.05, 1.73, 0.66], [-1.28, 1.6, 0.65], [-1.34, 1.05, 0.64]] as const).map(([z, y, w]) => Array.from({ length: 9 }, (_, k): P3 => {
    const u = (k / 8) * 2 - 1;
    return [u * w, y + 0.12 * (1 - u * u) - Math.abs(u) ** 6 * 0.08, z];
  }));
  g.shell(roof, () => YELLOW, 0.35);
  g.as(pane, () => g.quad([0.3, 1.2, -1.345], [-0.3, 1.2, -1.345], [-0.3, 1.46, -1.33], [0.3, 1.46, -1.33], GLASS));
  g.as(S.chrome, () => {
    for (const s of [-1, 1]) g.tube([[s * 0.56, 1.05, 0.7], [s * 0.57, 1.68, 0.6]], 0.022, 6, BLACK);
    g.tube([[-0.55, 0.37, -1.4], [0.55, 0.37, -1.4]], 0.04, 7, CHROME);
  });
  for (const s of [-1, 1]) tail(g, s * 0.5, 0.62, -1.37);
  lamp(g, 0, 0.8, 1.36, 0.11);
  g.as(S.cloth, () => g.rbox(0, 0.78, -0.5, 1.1, 0.13, 0.5, 0.05, rgb("#8c1c2c")));
  g.in(0, 0.02, 0.2, 0, () => person(g, 0, 0, 0, DRIVER, 0.9));
  return g;
}

export function scooter(): Geo {
  const g = new Geo();
  g.wheel(0, 0.26, 0.68, 0.26, 0.11, 14, BLACK, CHROME);
  g.wheel(0, 0.26, -0.56, 0.26, 0.11, 14, BLACK, CHROME);
  g.s = S.paint;
  g.rbox(0, 0.28, 0.1, 0.38, 0.07, 0.72, 0.03, PAINT);
  for (const s of [-1, 1]) g.ball(s * 0.13, 0.5, -0.5, 0.15, 0.23, 0.42, PAINT, 12);
  g.ball(0, 0.56, -0.5, 0.18, 0.2, 0.46, PAINT, 12);
  g.shell([[[0.24, 0.28, 0.44], [0, 0.26, 0.54], [-0.24, 0.28, 0.44]], [[0.21, 0.6, 0.42], [0, 0.6, 0.53], [-0.21, 0.6, 0.42]], [[0.12, 0.96, 0.36], [0, 0.98, 0.44], [-0.12, 0.96, 0.36]]].map((r) => r.map((p): P3 => [-p[0]!, p[1]!, p[2]!])), () => PAINT, 0.6);
  g.ball(0, 0.42, 0.7, 0.1, 0.16, 0.3, PAINT, 10);
  g.ball(0, 1.02, 0.4, 0.13, 0.1, 0.12, PAINT, 10);
  lamp(g, 0, 1.03, 0.5, 0.07);
  g.as(S.cloth, () => g.rbox(0, 0.76, -0.42, 0.29, 0.1, 0.78, 0.04, BLACK));
  g.as(S.chrome, () => {
    g.tube([[-0.34, 1.08, 0.3], [-0.16, 1.05, 0.38], [0.16, 1.05, 0.38], [0.34, 1.08, 0.3]], 0.02, 6, CHROME);
    for (const s of [-1, 1]) {
      g.tube([[s * 0.24, 1.07, 0.35], [s * 0.3, 1.24, 0.34]], 0.008, 4, CHROME);
      g.ball(s * 0.31, 1.27, 0.34, 0.06, 0.05, 0.02, CHROME, 8);
    }
  });
  tail(g, 0, 0.6, -0.96, 0.13, 0.07);
  // Rider with a helmet, and a friend sitting behind.
  const ride = (z: number, look: Parameters<typeof figure>[1], helmet: string | null) => g.in(0, 0.03, z, 0, () => {
    figure(g, look, 6);
    g.limb = 0;
    if (helmet) g.as(S.paint, () => g.ball(0, 1.6, 0, 0.185, 0.18, 0.2, rgb(helmet), 10, 0.22));
  }, 0.9);
  ride(-0.14, { ...DRIVER, main: "#fbf4e4", second: "#3f5573" }, "#c4232f");
  ride(-0.56, { style: "sari", skin: "#a86f48", hair: "long", hairColor: "#1d1618", main: "#7b3fa0", second: "#f2c14e", trim: "#f2b632", bindi: true }, null);
  return g;
}

export function bus(): Geo {
  const g = new Geo();
  for (const z of [2.7, -2.4]) for (const x of [-1.02, 1.02]) g.wheel(x, 0.5, z, 0.5, 0.3, 16, BLACK, CHROME);
  g.s = S.paint;
  g.hull([{ z: 4.16, w: 1.06, lo: 0.6, hi: 2.7, sq: 9 }, { z: 4.04, w: 1.2, lo: 0.5, hi: 2.9, sq: 11 }, { z: 0, w: 1.22, lo: 0.48, hi: 2.95, sq: 12 }, { z: -4.0, w: 1.2, lo: 0.5, hi: 2.9, sq: 11 }, { z: -4.14, w: 1.08, lo: 0.6, hi: 2.74, sq: 9 }], 40, (a) => (a < 46 || a > 314 ? CREAM : PAINT));
  g.as(S.paint, () => {
    for (const s of [-1, 1]) {
      g.rbox(s * 1.225, 1.52, 0, 0.04, 0.12, 8.0, 0.015, YELLOW);
      g.rbox(s * 1.225, 0.95, 0, 0.03, 0.06, 8.0, 0.012, CREAM);
    }
  });
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
    g.as(pane, () => g.rbox(s * 1.215, 2.05, -3.1 + k * 1.0, 0.03, 0.72, 0.84, 0.012, GLASS));
    if (k % 2) g.as(S.skin, () => g.ball(s * 1.12, 2.0, -3.05 + k, 0.13, 0.17, 0.14, rgb("#9a6240"), 8));
  }
  g.as(pane, () => {
    g.rbox(0, 2.02, 4.13, 2.0, 0.86, 0.06, 0.03, GLASS);
    g.rbox(0, 2.05, -4.12, 1.7, 0.66, 0.05, 0.03, GLASS);
  });
  g.as(glow(0.2), () => g.rbox(0, 2.62, 4.14, 1.3, 0.2, 0.05, 0.02, rgb("#ffb347")));
  g.as(S.chrome, () => {
    for (const z of [4.2, -4.2]) g.tube([[-1.1, 0.6, z * 0.985], [1.1, 0.6, z * 0.985]], 0.07, 8, CHROME);
    for (let k = 0; k < 6; k++) g.rbox(0, 0.9 + k * 0.075, 4.17, 1.0, 0.03, 0.04, 0.012, CHROME);
    for (const s of [-1, 1]) g.tube([[s * 0.85, 3.0, -3.2], [s * 0.85, 3.12, -3.1], [s * 0.85, 3.12, 1.9], [s * 0.85, 3.0, 2.0]], 0.03, 6, CHROME);
  });
  ["#8a5a35", "#2f8f83", "#d8334a", "#5e97c9", "#c79a5b"].forEach((c, k) => g.as(k % 2 ? S.cloth : S.wood, () => g.rbox(-0.42 + (k % 2) * 0.86, 3.2 + (k % 3) * 0.05, -2.6 + k * 0.95, 0.85, 0.46 + (k % 3) * 0.1, 0.74, 0.08, rgb(c))));
  for (const s of [-1, 1]) {
    lamp(g, s * 0.84, 0.98, 4.14, 0.15);
    tail(g, s * 0.95, 0.98, -4.12, 0.16, 0.28);
  }
  return g;
}

/** Painted truck: the pride of every Indian highway. */
export function truck(): Geo {
  const g = new Geo();
  for (const z of [2.1, -1.8]) for (const x of [-0.92, 0.92]) g.wheel(x, 0.48, z, 0.48, 0.3, 16, BLACK, CHROME);
  g.s = S.paint;
  g.rbox(0, 0.62, 0, 1.6, 0.25, 6, 0.04, BLACK);
  g.hull([{ z: 3.1, w: 0.92, lo: 0.62, hi: 1.7, sq: 7 }, { z: 2.96, w: 1.05, lo: 0.56, hi: 1.95, sq: 8 }, { z: 2.6, w: 1.08, lo: 0.55, hi: 2.72, sq: 9 }, { z: 1.36, w: 1.08, lo: 0.55, hi: 2.78, sq: 10 }], 36, PAINT);
  g.as(pane, () => {
    g.quad([-0.9, 1.98, 3.0], [0.9, 1.98, 3.0], [0.86, 2.58, 2.72], [-0.86, 2.58, 2.72], GLASS);
    for (const s of [-1, 1]) g.rbox(s * 1.075, 2.18, 2.1, 0.03, 0.6, 0.8, 0.01, GLASS);
  });
  // Crown over the cab.
  g.rbox(0, 3.0, 2.3, 2.2, 0.5, 0.3, 0.08, YELLOW);
  for (let k = 0; k < 7; k++) {
    g.ball(-0.93 + k * 0.31, 3.28, 2.3, 0.12, 0.12, 0.1, k % 2 ? RED : rgb("#2f8f83"), 9);
    g.as(glow(0.25), () => g.ball(-0.93 + k * 0.31, 3.0, 2.47, 0.055, 0.055, 0.03, rgb(["#ff5a5a", "#ffd23f", "#5ad6ff"][k % 3]!), 7));
  }
  g.as(S.wood, () => g.rbox(0, 0.86, -0.95, 2.25, 0.18, 4.2, 0.04, WOOD));
  for (const s of [-1, 1]) {
    g.rbox(s * 1.1, 1.48, -0.95, 0.1, 1.15, 4.2, 0.03, YELLOW);
    for (let k = 0; k < 6; k++) {
      const z = -2.75 + k * 0.72;
      g.rbox(s * 1.165, 1.48, z, 0.05, 0.98, 0.58, 0.02, k % 2 ? PAINT : rgb("#2f8f83"));
      g.as(S.paint, () => {
        for (let q = 0; q < 6; q++) g.ball(s * 1.2, 1.48 + Math.sin(q * 1.047) * 0.17, z + Math.cos(q * 1.047) * 0.17, 0.02, 0.085, 0.085, q % 2 ? CREAM : rgb("#ff8fb0"), 7);
        g.ball(s * 1.21, 1.48, z, 0.03, 0.08, 0.08, YELLOW, 8);
      });
    }
    lamp(g, s * 0.74, 0.98, 3.06, 0.14);
    tail(g, s * 0.95, 0.86, -3.08, 0.2, 0.16);
  }
  g.rbox(0, 1.48, -3.03, 2.2, 1.15, 0.1, 0.03, PAINT);
  g.rbox(0, 1.6, -3.09, 1.5, 0.4, 0.04, 0.02, YELLOW);
  g.s = S.cloth;
  for (let k = 0; k < 7; k++) g.ball(-0.65 + (k % 3) * 0.65, 1.98, -2.3 + Math.floor(k / 3) * 1.1, 0.5, 0.36, 0.56, rgb(k % 2 ? "#e6d3a8" : "#cfae72"), 9);
  g.as(S.chrome, () => {
    g.tube([[-1.05, 0.62, 3.14], [1.05, 0.62, 3.14]], 0.08, 8, CHROME);
    for (let k = 0; k < 6; k++) g.rbox(0, 1.1 + k * 0.1, 3.08 - k * 0.012, 0.9, 0.035, 0.05, 0.012, CHROME);
  });
  for (const s of [-0.5, 0.5]) g.as(S.cloth, () => g.lathe(s, 0.36, -3.14, [[0.09, 0], [0.05, 0.3], [0.02, 0.36]], 7, BLACK));
  return g;
}

/* ------------------------------------------------------------- the sea world */

const hullRows = (len: number, wide: number, deep: number): P3[][] => ([[-1, 0.05, 1.5], [-0.8, 0.52, 1.12], [-0.4, 0.92, 0.9], [0, 1, 0.84], [0.4, 0.92, 0.9], [0.8, 0.5, 1.16], [1, 0.05, 1.62]] as const).map(([z, w, y]) => {
  const W = w * wide, Y = y * deep;
  const row: P3[] = [[W, Y, z * len], [W * 0.95, Y - deep * 0.25, z * len], [W * 0.7, Y - deep * 0.7, z * len], [W * 0.25, -deep * 0.35, z * len], [-W * 0.25, -deep * 0.35, z * len], [-W * 0.7, Y - deep * 0.7, z * len], [-W * 0.95, Y - deep * 0.25, z * len], [-W, Y, z * len]];
  return row.reverse();
});
export function rowBoat(): Geo {
  const g = new Geo();
  g.s = S.paint;
  g.shell(hullRows(1.9, 0.72, 0.5), (_, k) => (k === 0 || k === 7 ? CREAM : PAINT), 0.55);
  g.as(S.wood, () => {
    for (const z of [-0.7, 0.3]) g.rbox(0, 0.26, z, 1.2, 0.07, 0.3, 0.02, WOOD);
    for (const s of [-1, 1]) g.tube([[s * 0.4, 0.6, 0.1], [s * 1.5, -0.1, -0.3]], 0.03, 6, WOOD);
  });
  person(g, 0, -0.42, -0.25, { ...DRIVER, hair: "turban", trim: "#e8642c" }, 0.92);
  return g;
}
/** Little sailing boat with a striped sail. */
export function sailBoat(big = false): Geo {
  const g = new Geo();
  const k = big ? 1.7 : 1;
  g.in(0, 0, 0, 0, () => {
    g.s = S.paint;
    g.shell(hullRows(2.1, 0.85, 0.7), (_, q) => (q === 0 || q === 7 ? YELLOW : q === 1 || q === 6 ? CREAM : PAINT), 0.55);
    g.s = S.wood;
    g.rbox(0, 0.4, 0, 1.4, 0.07, 2.6, 0.02, WOOD);
    g.tube([[0, 0.3, 0.2], [0, 4.2, 0.2]], [0.06, 0.035], 8, WOOD);
    g.tube([[0, 0.95, 0.2], [0, 1.02, -1.7]], 0.035, 6, WOOD);
    g.s = S.cloth;
    const n = 8;
    g.shell(Array.from({ length: n + 1 }, (_, r): P3[] => {
      const t = r / n, y = 1.05 + t * 3;
      const w = (1 - t) * 1.85;
      return [[0, y, 0.18], [0.24 * (1 - t), y, 0.18 - w * 0.5], [0.06, y, 0.18 - w]];
    }), (r) => (r % 2 ? CREAM : PAINT), 0.85);
    g.tri([0, 4.2, 0.24], [0, 4.0, 0.24], [0, 4.1, 0.8], RED, true);
    person(g, 0, 0.02, -0.9, { ...DRIVER, main: "#fbf4e4", hair: "sailor" }, 0.9);
  }, k);
  return g;
}
export function ferry(): Geo {
  const g = new Geo();
  g.s = S.paint;
  g.shell(hullRows(4.3, 1.35, 1.0), (_, k) => (k === 0 || k === 7 ? CREAM : k === 1 || k === 6 ? PAINT : shade(PAINT, 0.75)), 0.55);
  g.as(S.wood, () => g.rbox(0, 0.62, 0, 2.3, 0.1, 6.4, 0.03, WOOD));
  g.rbox(0, 1.5, -0.4, 1.9, 1.6, 4, 0.12, CREAM);
  g.rbox(0, 2.42, -0.4, 2.3, 0.14, 4.6, 0.05, PAINT);
  g.rbox(0, 2.95, 0.7, 1.3, 0.9, 1.3, 0.12, CREAM);
  g.as(pane, () => {
    g.rbox(0, 3.05, 1.37, 1.0, 0.4, 0.04, 0.01, GLASS);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.as([2, 14, 120, 200], () => g.ball(s * 0.95, 1.65, -1.7 + k * 0.95, 0.03, 0.24, 0.24, GLASS, 12));
  });
  g.lathe(0, 2.45, -1.2, [[0.36, 0], [0.33, 0.7], [0.36, 0.72], [0.35, 1.0], [0.38, 1.02], [0.38, 1.18], [0.3, 1.18]], 14, (r) => (r < 2 ? RED : r < 4 ? CREAM : BLACK));
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.as(S.plastic, () => g.tube(Array.from({ length: 13 }, (_, i): P3 => [s * 1.0, 1.1 + Math.sin((i / 12) * 6.283) * 0.2, -1.3 + k * 1.1 + Math.cos((i / 12) * 6.283) * 0.2]), 0.055, 6, (i) => (Math.floor(i / 1.6) % 2 ? RED : CREAM)));
  return g;
}

/* -------------------------------------------------------------- the toy world */

/** Wind-up key turning on the back of a toy. */
function key(g: Geo, y: number, z: number) {
  g.as(S.brass, () => {
    const c = rgb("#f7c948");
    g.tube([[0, y, z], [0, y, z - 0.42]], 0.05, 8, c);
    for (const s of [-1, 1]) g.tube(Array.from({ length: 11 }, (_, i): P3 => [s * (0.24 + Math.cos((i / 10) * 6.283) * 0.2), y + Math.sin((i / 10) * 6.283) * 0.17, z - 0.45]), 0.05, 7, c);
  });
}
const toyWheel = (g: Geo, x: number, z: number, r: number, c: RGB) => g.as(S.plastic, () => {
  g.wheel(x, r, z, r, 0.26, 16, c, CREAM);
});
export function toyCar(): Geo {
  const g = new Geo();
  for (const z of [0.95, -0.95]) for (const x of [-0.72, 0.72]) toyWheel(g, x, z, 0.42, BLACK);
  g.s = S.plastic;
  g.hull([{ z: 1.7, w: 0.5, lo: 0.4, hi: 0.9, sq: 3 }, { z: 1.45, w: 0.72, lo: 0.32, hi: 1.08, sq: 3 }, { z: 0.3, w: 0.8, lo: 0.3, hi: 1.16, sq: 3.4 }, { z: -1.2, w: 0.76, lo: 0.32, hi: 1.14, sq: 3 }, { z: -1.6, w: 0.5, lo: 0.42, hi: 0.96, sq: 3 }], 24, PAINT);
  g.as(pane, () => g.ball(0, 1.12, -0.15, 0.6, 0.62, 0.78, GLASS, 18));
  g.ball(0, 1.38, -0.15, 0.62, 0.42, 0.7, PAINT, 18, 0.45);
  for (const s of [-1, 1]) {
    g.as(S.paint, () => {
      g.ball(s * 0.34, 0.95, 1.5, 0.21, 0.23, 0.13, CREAM, 14);
      g.ball(s * 0.33, 0.96, 1.6, 0.1, 0.12, 0.06, BLACK, 10);
      g.ball(s * 0.3, 1.0, 1.65, 0.035, 0.04, 0.02, CREAM, 6);
    });
  }
  g.tube([[-0.28, 0.62, 1.63], [0, 0.55, 1.7], [0.28, 0.62, 1.63]], 0.035, 7, BLACK);
  key(g, 0.95, -1.5);
  return g;
}
export function toyDuck(): Geo {
  const g = new Geo();
  for (const z of [0.4, -0.4]) for (const x of [-0.34, 0.34]) toyWheel(g, x, z, 0.2, RED);
  g.s = S.plastic;
  const y = rgb("#ffd21f");
  g.ball(0, 0.62, -0.05, 0.4, 0.36, 0.58, y, 16);
  g.ball(0, 0.74, -0.55, 0.16, 0.14, 0.24, y, 10);
  g.ball(0, 1.12, 0.32, 0.27, 0.27, 0.27, y, 14);
  g.ball(0, 1.06, 0.6, 0.15, 0.05, 0.16, rgb("#f0641e"), 10);
  for (const s of [-1, 1]) {
    g.ball(s * 0.36, 0.66, -0.12, 0.1, 0.2, 0.34, rgb("#ffb800"), 10);
    g.as(S.paint, () => g.ball(s * 0.13, 1.18, 0.54, 0.045, 0.055, 0.035, BLACK, 8));
  }
  return g;
}
export function toyBus(): Geo {
  const g = new Geo();
  for (const z of [2.4, 0, -2.4]) for (const x of [-1.05, 1.05]) toyWheel(g, x, z, 0.55, rgb("#2b6cb8"));
  g.s = S.plastic;
  g.rbox(0, 1.7, 0, 2.3, 2.2, 7.6, 0.32, PAINT);
  g.rbox(0, 2.95, 0, 2.1, 0.45, 7.1, 0.2, CREAM);
  const kids = ["#ff6b6b", "#ffd23f", "#4ecdc4", "#a78bfa", "#ff9f43"];
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    const z = -2.8 + k * 1.35;
    g.as(S.paint, () => g.ball(s * 1.14, 2.0, z, 0.05, 0.42, 0.42, CREAM, 16));
    g.as(S.skin, () => g.ball(s * 1.12, 1.95, z, 0.14, 0.27, 0.27, rgb("#e8b88a"), 12));
    g.as(S.plastic, () => g.ball(s * 1.12, 2.1, z, 0.15, 0.2, 0.28, rgb(kids[k]!), 12, 0.4));
  }
  g.as(pane, () => g.rbox(0, 2.05, 3.8, 1.8, 0.8, 0.05, 0.02, GLASS));
  for (const s of [-1, 1]) lamp(g, s * 0.75, 1.1, 3.82, 0.2);
  key(g, 1.6, -3.7);
  return g;
}
/** Wooden train engine. */
export function toyTrain(): Geo {
  const g = new Geo();
  for (const z of [1.7, 0.4, -1.1, -2.2]) for (const x of [-0.85, 0.85]) toyWheel(g, x, z, 0.46, rgb("#d8334a"));
  g.s = S.plastic;
  g.rbox(0, 0.82, -0.2, 1.7, 0.34, 5.6, 0.1, rgb("#2b6cb8"));
  g.hull([{ z: 2.5, w: 0.62, lo: 0.95, hi: 2.2, sq: 2 }, { z: 2.4, w: 0.7, lo: 0.9, hi: 2.3, sq: 2 }, { z: -0.6, w: 0.7, lo: 0.9, hi: 2.3, sq: 2 }], 22, PAINT);
  for (const z of [1.6, 0.4]) g.hull([{ z: z + 0.1, w: 0.74, lo: 0.86, hi: 2.34, sq: 2 }, { z: z - 0.1, w: 0.74, lo: 0.86, hi: 2.34, sq: 2 }], 22, YELLOW);
  g.lathe(0, 2.2, 1.8, [[0.2, 0], [0.18, 0.5], [0.34, 0.85], [0.34, 0.95], [0.22, 0.95]], 14, BLACK);
  g.rbox(0, 2.0, -1.6, 1.8, 2.2, 1.9, 0.14, YELLOW);
  g.rbox(0, 3.2, -1.6, 2.2, 0.2, 2.3, 0.09, rgb("#d8334a"));
  g.as(pane, () => {
    for (const s of [-1, 1]) g.rbox(s * 0.91, 2.3, -1.6, 0.04, 0.8, 1.0, 0.01, GLASS);
  });
  lamp(g, 0, 1.6, 2.52, 0.24);
  return g;
}

/* ------------------------------------------------ the other six memories */

/** A friendly elephant with a painted blanket. */
export function elephant(baby = false, blanket: RGB = PAINT): Geo {
  const g = new Geo();
  const skin = rgb(baby ? "#9d97a8" : "#86808f"), pink = rgb("#d9a3a3");
  g.s = S.skin;
  g.ball(0, 1.62, -0.1, 0.86, 0.82, 1.3, skin, 20);
  for (const s of [-1, 1]) for (const z of [0.72, -0.85]) {
    g.tube([[s * 0.46, 1.4, z], [s * 0.48, 0.7, z], [s * 0.48, 0.05, z]], [0.36, 0.29, 0.31], 12, skin);
    for (let k = -1; k < 2; k++) g.ball(s * 0.48 + k * 0.13, 0.08, z + 0.27, 0.06, 0.07, 0.05, CREAM, 6);
  }
  const big = baby ? 1.28 : 1;
  g.in(0, 2.0, 1.25, 0, () => {
    g.ball(0, 0.1, 0.1, 0.56, 0.62, 0.56, skin, 18);
    g.tube([[0, 0, 0.5], [0, -0.35, 0.82], [0, -0.85, 0.93], [0, -1.25, 0.98], [0, -1.42, 1.18], [0, -1.32, 1.36]], [0.27, 0.23, 0.18, 0.14, 0.12, 0.1], 12, skin);
    for (const s of [-1, 1]) {
      g.ball(s * 0.72, 0.08, -0.08, 0.44, 0.56, 0.1, skin, 16);
      g.ball(s * 0.74, 0.04, -0.01, 0.31, 0.42, 0.08, pink, 14);
      g.as(S.paint, () => {
        g.ball(s * 0.37, 0.2, 0.5, 0.07, 0.09, 0.06, BLACK, 9);
        g.ball(s * 0.365, 0.235, 0.55, 0.024, 0.03, 0.02, CREAM, 6);
      });
      if (!baby) g.as(S.plastic, () => g.tube([[s * 0.24, -0.25, 0.5], [s * 0.32, -0.6, 0.86], [s * 0.3, -0.62, 1.2]], [0.085, 0.07, 0.015], 9, CREAM));
    }
    // Painted forehead, as for a festival.
    g.as(S.cloth, () => {
      g.ball(0, 0.42, 0.32, 0.36, 0.32, 0.36, RED, 12);
      for (let k = -2; k < 3; k++) g.ball(k * 0.12, 0.3 - Math.abs(k) * 0.03, 0.66 - Math.abs(k) * 0.05, 0.045, 0.045, 0.03, GOLD, 7);
    });
  }, big);
  g.as(S.cloth, () => {
    g.ball(0, 1.67, -0.2, 0.92, 0.86, 0.82, blanket, 20, 0.42);
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * 6.283;
      g.ball(Math.sin(a) * 0.93, 1.5, -0.2 + Math.cos(a) * 0.83, 0.075, 0.09, 0.075, GOLD, 6);
    }
  });
  g.tube([[0, 1.8, -1.36], [0.04, 1.4, -1.58], [0, 0.95, -1.6]], [0.07, 0.045, 0.03], 7, skin);
  g.ball(0, 0.88, -1.6, 0.06, 0.13, 0.06, BLACK, 7);
  return g;
}

/** Spotted forest deer. */
export function deer(): Geo {
  const g = new Geo();
  const c = rgb("#b5713a"), pale = rgb("#f3e2c4"), dark = rgb("#5a3a22");
  g.s = S.skin;
  g.ball(0, 0.98, -0.05, 0.25, 0.28, 0.58, c, 14);
  g.ball(0, 0.88, -0.05, 0.2, 0.22, 0.5, pale, 12);
  for (const s of [-1, 1]) {
    for (const z of [0.36, -0.42]) g.tube([[s * 0.14, 0.9, z], [s * 0.15, 0.45, z - 0.03], [s * 0.15, 0.02, z]], [0.08, 0.045, 0.04], 7, c);
    for (let k = 0; k < 6; k++) g.ball(s * (0.2 + (k % 2) * 0.03), 1.08 + (k % 2) * 0.08, 0.3 - k * 0.14, 0.03, 0.03, 0.03, CREAM, 5);
    g.ball(s * 0.16, 1.7, 0.56, 0.12, 0.05, 0.05, c, 7);
    g.as(S.paint, () => g.ball(s * 0.095, 1.62, 0.76, 0.028, 0.035, 0.025, BLACK, 7));
    g.as(S.wood, () => {
      g.tube([[s * 0.06, 1.74, 0.6], [s * 0.2, 2.0, 0.5], [s * 0.18, 2.3, 0.58]], [0.03, 0.025, 0.012], 6, dark);
      g.tube([[s * 0.19, 2.0, 0.5], [s * 0.32, 2.16, 0.56]], [0.022, 0.01], 5, dark);
    });
  }
  g.tube([[0, 1.1, 0.4], [0, 1.38, 0.58], [0, 1.58, 0.63]], [0.17, 0.12, 0.11], 10, c);
  g.ball(0, 1.62, 0.7, 0.12, 0.13, 0.17, c, 11);
  g.ball(0, 1.56, 0.86, 0.075, 0.07, 0.11, pale, 9);
  g.ball(0, 1.58, 0.96, 0.03, 0.025, 0.02, BLACK, 6);
  g.ball(0, 1.08, -0.62, 0.06, 0.11, 0.06, CREAM, 7);
  return g;
}

const SPRITES = [
  ["#......#", "##....##", "########", "#o####o#", "###oo###", ".######."],
  ["...##...", "..####..", "#######.", "#o##o###", "########", ".##..##."],
  [".##..##.", "########", "#o####o#", "########", "..####..", ".#....#."],
];
/** Blocky creature from a video game that never existed. */
export function monster(kind = 0, k = 1): Geo {
  const g = new Geo();
  const p = 0.26 * k, rows = SPRITES[kind % SPRITES.length]!;
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    const at = [(x - 3.5) * p, (rows.length - 1 - y) * p + 0.25, 0] as const;
    g.as(glow(0.1), () => g.box(at[0], at[1], 0, p * 0.94, p * 0.94, p * 3, PAINT));
    if (ch === "o") g.as(S.paint, () => g.box(at[0], at[1], p * 1.5, p * 0.7, p * 0.9, p * 0.2, BLACK));
  }));
  return g;
}

/** Six wheels, gold foil and a dish. */
export function rover(k = 1): Geo {
  const g = new Geo();
  g.in(0, 0, 0, 0, () => {
    for (const z of [1.2, 0, -1.2]) for (const x of [-0.85, 0.85]) g.wheel(x, 0.38, z, 0.38, 0.32, 14, rgb("#5b616b"), CHROME);
    g.as(S.chrome, () => {
      for (const x of [-0.62, 0.62]) g.tube([[x, 0.45, 1.2], [x, 0.75, 0.6], [x, 0.45, 0], [x, 0.75, -0.6], [x, 0.45, -1.2]], 0.05, 6, CHROME);
    });
    g.as(S.brass, () => g.rbox(0, 0.95, -0.1, 1.2, 0.5, 2.3, 0.12, GOLD));
    g.as(S.paint, () => {
      g.rbox(0, 1.3, -0.35, 1.35, 0.1, 1.7, 0.04, PAINT);
      g.tube([[0.35, 1.3, 0.75], [0.35, 1.95, 0.8]], 0.05, 7, CHROME);
      g.rbox(0.35, 2.02, 0.85, 0.5, 0.26, 0.24, 0.06, PAINT);
      for (const s of [-1, 1]) g.ball(0.35 + s * 0.12, 2.02, 0.98, 0.075, 0.075, 0.04, BLACK, 9);
      g.lathe(-0.35, 1.7, -0.6, [[0.05, 0], [0.3, 0.1], [0.46, 0.28], [0.42, 0.28], [0.05, 0.08]], 16, CREAM);
      g.tube([[-0.35, 1.3, -0.6], [-0.35, 1.75, -0.6]], 0.04, 6, CHROME);
    });
  }, k);
  return g;
}

/** Hovering saucer with a glass dome and a small green driver. */
export function saucer(k = 1): Geo {
  const g = new Geo();
  g.in(0, 0.5, 0, 0, () => {
    g.as(S.chrome, () => g.lathe(0, 0, 0, [[0.2, 0], [0.7, 0.08], [1.25, 0.34], [1.3, 0.42], [1.2, 0.5], [0.6, 0.7]], 26, PAINT));
    g.as(S.skin, () => {
      g.ball(0, 0.92, 0, 0.27, 0.3, 0.26, rgb("#7ed957"), 12);
      for (const s of [-1, 1]) {
        g.as(S.paint, () => g.ball(s * 0.11, 0.98, 0.21, 0.08, 0.1, 0.06, BLACK, 9));
        g.tube([[s * 0.1, 1.15, 0], [s * 0.2, 1.36, 0]], 0.02, 5, rgb("#7ed957"));
        g.ball(s * 0.2, 1.38, 0, 0.05, 0.05, 0.05, rgb("#7ed957"), 6);
      }
    });
    g.as(S.chrome, () => g.tube(Array.from({ length: 21 }, (_, i): [number, number, number] => [Math.cos((i / 20) * 6.283) * 0.6, 0.72, Math.sin((i / 20) * 6.283) * 0.6]), 0.05, 7, CHROME));
    for (let i = 0; i < 10; i++) g.as(glow(0.22), () => g.ball(Math.sin(i * 0.628) * 1.16, 0.33, Math.cos(i * 0.628) * 1.16, 0.09, 0.09, 0.09, rgb(i % 2 ? "#ffd23f" : "#ff5fa0"), 7));
    g.as(glow(0.2), () => g.lathe(0, -0.04, 0, [[0.001, 0], [0.42, 0.0], [0.2, 0.05]], 14, rgb("#8fe8ff")));
  }, k);
  return g;
}

/** A small, proud rocket, about 13 m tall. */
export function rocket(): Geo {
  const g = new Geo();
  const white = rgb("#fff6e6"), red = rgb("#e0522a"), dark = rgb("#30343c");
  g.s = S.paint;
  g.lathe(0, 0.9, 0, [[0.55, 0], [0.8, -0.35], [0.7, -0.35], [0.5, 0.1]], 16, dark);
  g.lathe(0, 1, 0, [[0.9, 0], [1.15, 0.8], [1.25, 2.6], [1.25, 6.2], [1.1, 7.8], [0.75, 9.4], [0.3, 10.7], [0.001, 11.4]], 24, (r) => (r < 1 || r > 4 ? red : white));
  for (const y of [3.4, 5.6]) g.lathe(0, y, 0, [[1.262, 0], [1.262, 0.3]], 24, y < 4 ? rgb("#2f8f4d") : rgb("#f08a1c"));
  for (let k = 0; k < 4; k++) g.in(0, 0, 0, k * 1.5708 + 0.785, () => {
    g.sheet([0, 1.2, 1.05], [0, 0.0, 2.3], [0, 1.6, 2.2], [0, 4.0, 1.22], red);
    g.ball(0, 0.12, 2.3, 0.14, 0.14, 0.14, dark, 8);
  });
  g.as(S.chrome, () => g.tube(Array.from({ length: 19 }, (_, i): [number, number, number] => [Math.cos((i / 18) * 6.283) * 0.42, 6.9 + Math.sin((i / 18) * 6.283) * 0.42, 1.18]), 0.08, 8, CHROME));
  g.as(glow(0.12), () => g.ball(0, 6.9, 1.12, 0.38, 0.38, 0.1, rgb("#8fe8ff"), 12));
  return g;
}
