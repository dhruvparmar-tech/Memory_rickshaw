/** The giant rickshaw: the same old three wheels, but as tall as a house, in a town that is suddenly very small. */
import { Rng } from "../rng";
import type { SkyLevel } from "./levels";
import { Pen, type Layout, type Toy } from "./track";

export const GIANT = 4.5;
const X = 0, Y = 300, Z = 0;
/** The play mat: one huge floor with walls around it. */
function mat(half: number, length: number): Pen {
  const p = new Pen().set({ rail: "both", paint: "mat", half }).start(X, Y, Z - length / 2, 0, half);
  p.straight(length);
  return p;
}
const SIZE: Record<Toy["kind"], [r: number, h: number]> = { house: [4.4, 7], shop: [4, 5], tree: [2.6, 6], car: [1.7, 1.6], bus: [3, 3.2], stall: [1.8, 2.8], tower: [4.5, 16] };
const toy = (kind: Toy["kind"], x: number, z: number, rot = 0, tint = 0, drive?: Toy["drive"]): Toy => ({ kind, p: [X + x, Y, Z + z], rot, r: SIZE[kind][0], h: SIZE[kind][1], tint, ...(drive ? { drive } : {}) });
/** Streets with houses on both sides, as far as `keep` says the place is free. */
function town(w: number, l: number, free: (x: number, z: number) => boolean, seed: number, step = 21): Toy[] {
  const rng = new Rng(seed), out: Toy[] = [];
  for (let x = -w; x <= w; x += step) for (let z = -l; z <= l; z += step) {
    if (!free(x, z) || rng.chance(0.16)) continue;
    const kind = rng.pick(["house", "house", "shop", "tree", "stall", "tower"] as const);
    out.push(toy(kind, x + rng.range(-2, 2), z + rng.range(-2, 2), Math.round(rng.range(0, 3)) * 1.5708, rng.int(0, 7)));
  }
  for (let k = 0; k < 14; k++) {
    const a = rng.range(0, 6.28), d = rng.range(20, w * 0.8);
    out.push(toy(rng.chance(0.25) ? "bus" : "car", Math.cos(a) * d * 0.7, Math.sin(a) * d, 0, rng.int(0, 7), { r: rng.range(8, 24), rate: rng.range(0.16, 0.3) * (rng.chance(0.5) ? 1 : -1) }));
  }
  return out;
}
const solid = (p: Pen, x: number, z: number, heading: number, up: number, half: number, size: number, top = 8) =>
  p.set({ rail: "none", paint: "arrows" }).start(X + x, Y + 0.02, Z + z, heading, half).slope(up, size).straight(top).flush(true);
/** A gate that stands on the mat. */
function gates(out: Layout, list: readonly (readonly [x: number, z: number, heading: number])[]) {
  list.forEach(([x, z, h], i) => {
    const a = (h * Math.PI) / 180, t = [Math.sin(a), 0, Math.cos(a)] as const;
    out.gates.push({ p: [X + x, Y, Z + z], t, n: [0, 1, 0], r: [-t[2], 0, t[0]], w: 11, ribbon: 0, s: Math.max(1, out.ribbons[0]!.length / 2 + z), kind: i === list.length - 1 ? "finish" : "check" });
  });
}
const start = (out: Layout, z: number) => {
  out.gates.unshift({ p: [X, Y, Z + z + 24], t: [0, 0, 1], n: [0, 1, 0], r: [-1, 0, 0], w: 14, ribbon: 0, s: out.ribbons[0]!.length / 2 + z + 24, kind: "start" });
  return out;
};
const coins = (out: Layout, x0: number, z0: number, x1: number, z1: number, n: number) => {
  for (let i = 0; i < n; i++) out.coins.push({ p: [X + x0 + ((x1 - x0) * i) / (n - 1), Y + 3, Z + z0 + ((z1 - z0) * i) / (n - 1)], t: [0, 0, 1], n: [0, 1, 0], r: [-1, 0, 0], w: 1, kind: "coin" });
};

export const GIANTS: readonly SkyLevel[] = [
  {
    id: "giant-town", name: "Tiny Town Tour", about: "You are as tall as a house. Drive a lap through the toy town.", hard: 1, light: "day", times: [38, 44, 59], pay: 130, xp: 140, size: GIANT,
    draw: () => {
      const out = mat(130, 320).flush(false, { box: true }).done();
      // The lap leaves a wide street free; everything else may be knocked over.
      const lap = [[0, -60, 0], [0, 20, 0], [50, 90, 60], [92, 40, 180], [92, -50, 180], [40, -110, 270], [-60, -110, 270], [-95, -40, 0], [-95, 60, 0], [-40, 112, 90]] as const;
      gates(out, lap);
      const way = [[0, -130], ...lap.map(([x, z]) => [x, z]), [0, 120]] as [number, number][];
      const near = (x: number, z: number) => way.some(([ax, az], i) => {
        const [bx, bz] = way[i + 1] ?? way[i]!, l = Math.hypot(bx - ax, bz - az) || 1, k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l)));
        return Math.hypot(ax + (bx - ax) * k - x, az + (bz - az) * k - z) < 15;
      });
      out.toys = town(118, 148, (x, z) => !near(x, z), 5);
      coins(out, 0, -50, 0, 10, 6);
      coins(out, 92, 30, 92, -40, 6);
      coins(out, -95, -30, -95, 50, 6);
      return start(out, -140);
    },
  },
  {
    id: "giant-smash", name: "Toy Box Tumble", about: "Knock over 60 toys before the clock stops. Nobody lives in them, promise.", hard: 2, light: "gold", times: [53, 62, 82], pay: 170, xp: 180, size: GIANT, smash: 60, limit: 90,
    draw: () => {
      const out = mat(105, 250).flush(false, { box: true }).done();
      out.toys = town(95, 112, (x, z) => Math.abs(x) > 12 || z > -60, 9, 17);
      return start(out, -110);
    },
  },
  {
    id: "giant-leap", name: "Giant Leap", about: "Big ramps, big wheels, big air. Jump over whole streets.", hard: 3, light: "dusk", times: [26, 31, 41], pay: 240, xp: 240, size: GIANT,
    draw: () => {
      const p = mat(70, 760).flush(false, { box: true });
      for (const [z, up, size, s] of [[-230, 12, 60, 42], [-60, 15, 64, 46], [130, 18, 66, 50]] as const) {
        solid(p, 0, z, 0, up, 14, size, 6);
        p.out.pads.push({ p: [X, Y, Z + z - 16], t: [0, 0, 1], n: [0, 1, 0], r: [-1, 0, 0], w: 14, ribbon: 0, s: 380 + z - 16, u: 0, speed: s, hold: 2.4 });
      }
      const out = p.done();
      out.toys = [];
      const rng = new Rng(4);
      // A street full of houses behind every ramp.
      for (const z of [-178, 2, 196]) for (let x = -56; x <= 56; x += 12) for (const d of [0, 16]) out.toys.push(toy(rng.pick(["house", "shop", "tree"] as const), x, z + d, 0, rng.int(0, 7)));
      gates(out, [[0, -120, 0], [0, 64, 0], [0, 270, 0], [0, 335, 0]]);
      coins(out, 0, -290, 0, -250, 5);
      return start(out, -350);
    },
  },
  {
    id: "giant-maze", name: "Cupboard Course", about: "Around the building blocks, past the spinning tops, and out by the door.", hard: 4, light: "night", times: [47, 55, 73], pay: 300, xp: 300, size: GIANT,
    draw: () => {
      const p = mat(80, 560).flush(false, { box: true });
      const side = [-1, 1, -1, 1] as const;
      const out = p.done(), F = (x: number, z: number) => ({ p: [X + x, Y, Z + z] as const, t: [0, 0, 1] as const, n: [0, 1, 0] as const, r: [-1, 0, 0] as const, w: 30 });
      out.toys = [];
      // Walls of towers leave a door on one side, then on the other.
      side.forEach((s, k) => {
        const z = -140 + k * 105;
        for (let x = -74; x <= 74; x += 10) if (s * x < 24) out.toys!.push(toy("tower", x, z, 0, (k * 3 + x) & 7));
      });
      out.moving.push({ kind: "spinner", at: F(0, -88), reach: 20, rate: 0.7, phase: 0, r: 2 }, { kind: "spinner", at: F(0, 18), reach: 20, rate: -0.8, phase: 1, r: 2 }, { kind: "slider", at: F(0, 124), reach: 44, rate: 0.7, phase: 0, r: 5 });
      gates(out, [[50, -140, 0], [-50, -35, 0], [50, 70, 0], [-50, 175, 0], [0, 240, 0]]);
      return start(out, -250);
    },
  },
];
