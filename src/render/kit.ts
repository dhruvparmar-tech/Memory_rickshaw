/** Body kits, roof pictures and accessories for the rickshaws. Everything is drawn in code, like the rest of the game. */
import { CanvasTexture, SRGBColorSpace } from "three";
import type { VehicleId } from "../vehicles";
import { Geo, glow, rgb, S, type P3, type RGB } from "./geo";
import { chhatri } from "./sky";

const BLACK = rgb("#1f1c24"), CHROME = rgb("#e4e7ec"), GOLD = rgb("#f2b632"), CREAM = rgb("#fbf4e4"), DARK = rgb("#2b2733");

export interface Kit {
  /** Wheel radius and width, for the front and for the back. */
  front: readonly [number, number];
  rear: readonly [number, number];
  /** Half the distance between the back wheels. */
  track: number;
  /** How much higher the body sits. */
  lift: number;
  draw(g: Geo, c: { body: RGB; roof: RGB; trim: RGB }): void;
}
const exhaust = (g: Geo, x: number, y: number, z: number, r = 0.055) => g.as(S.chrome, () => {
  g.tube([[x, y, z + 0.4], [x, y, z]], r, 12, CHROME);
  g.ball(x, y, z + 0.02, r * 0.82, r * 0.82, 0.02, BLACK, 10);
});
export const KITS: Record<VehicleId, Kit> = {
  classic: { front: [0.3, 0.15], rear: [0.3, 0.15], track: 0.63, lift: 0, draw() {} },
  racing: {
    front: [0.29, 0.2], rear: [0.31, 0.26], track: 0.68, lift: -0.03,
    draw(g, c) {
      g.s = S.paint;
      // Wing at the back, low skirts and a splitter under the nose.
      for (const s of [-1, 1]) {
        g.rbox(s * 0.52, 1.99, -1.3, 0.05, 0.34, 0.2, 0.02, DARK);
        g.rbox(s * 0.74, 0.3, 0.02, 0.06, 0.1, 1.1, 0.03, c.trim);
        g.rbox(s * 0.79, 2.2, -1.36, 0.04, 0.26, 0.42, 0.015, c.trim);
        exhaust(g, s * 0.34, 0.34, -1.72);
      }
      g.rbox(0, 2.17, -1.36, 1.58, 0.045, 0.36, 0.02, c.body);
      g.rbox(0, 0.36, 1.36, 0.72, 0.04, 0.34, 0.02, DARK);
      // Number plate on the nose: 7, for luck.
      g.as(S.plastic, () => {
        g.ball(0, 1.085, 1.1, 0.17, 0.05, 0.17, CREAM, 18);
        g.beam([-0.06, 1.136, 1.17], [0.06, 1.136, 1.17], 0.03, BLACK);
        g.beam([0.06, 1.136, 1.17], [-0.02, 1.136, 1.02], 0.03, BLACK);
      });
    },
  },
  sports: {
    front: [0.3, 0.22], rear: [0.33, 0.3], track: 0.7, lift: -0.02,
    draw(g, c) {
      g.s = S.paint;
      for (const s of [-1, 1]) {
        // Air scoops behind the doors, and fins.
        g.in(s * 0.74, 0, 0, 0, () => g.hull([{ z: -1.05, w: 0.02, lo: 0.52, hi: 0.66, sq: 3 }, { z: -0.72, w: 0.08, lo: 0.5, hi: 0.76, sq: 4 }, { z: -0.46, w: 0.1, lo: 0.48, hi: 0.78, sq: 5 }], 14, (_, r) => (r === 2 ? BLACK : c.trim)));
        g.tri([s * 0.66, 1.8, -0.7], [s * 0.66, 1.78, -1.42], [s * 0.7, 2.16, -1.5], c.body, true);
        g.rbox(s * 0.73, 0.3, 0.02, 0.07, 0.08, 1.16, 0.03, DARK);
        for (const k of [0, 1]) exhaust(g, s * (0.2 + k * 0.15), 0.33, -1.7, 0.048);
      }
      g.rbox(0, 1.94, -1.48, 1.34, 0.04, 0.24, 0.02, c.trim);
      g.rbox(0, 0.37, 1.4, 0.6, 0.05, 0.28, 0.02, c.trim);
      g.as(glow(0.45), () => {
        for (const s of [-1, 1]) g.beam([s * 0.12, 0.98, 1.37], [s * 0.34, 1.05, 1.2], 0.03, rgb("#dff6ff"));
      });
    },
  },
  monster: {
    front: [0.52, 0.34], rear: [0.58, 0.42], track: 0.88, lift: 0.46,
    draw(g, c) {
      // Long springs and steel between the body and the wheels.
      for (const s of [-1, 1]) {
        g.as(S.chrome, () => {
          g.tube([[s * 0.8, 0.14, -0.88], [s * 0.5, 0.5, -0.78]], 0.045, 8, CHROME);
          g.tube([[s * 0.72, 0.12, -0.7], [s * 0.46, 0.4, 0.1]], 0.04, 8, DARK);
        });
        g.as(S.paint, () => {
          for (let k = 0; k < 6; k++) g.ball(s * (0.77 - k * 0.045), 0.18 + k * 0.054, -0.875 + k * 0.014, 0.085, 0.022, 0.085, c.trim, 12);
        });
        // Chimneys.
        g.as(S.chrome, () => {
          g.tube([[s * 0.8, 0.7, -0.52], [s * 0.82, 1.3, -0.52], [s * 0.82, 2.25, -0.56], [s * 0.82, 2.36, -0.68]], 0.07, 12, CHROME);
          for (let k = 0; k < 5; k++) g.rbox(s * 0.9, 1.05 + k * 0.12, -0.52, 0.02, 0.05, 0.1, 0.01, BLACK);
        });
      }
      g.as(S.chrome, () => {
        // Bull bar and roof lamps.
        for (const y of [0.55, 0.8, 1.05]) g.tube([[-0.42, y, 1.36], [-0.3, y, 1.66], [0.3, y, 1.66], [0.42, y, 1.36]], 0.035, 8, CHROME);
        for (const x of [-0.3, 0.3]) g.tube([[x, 0.45, 1.62], [x, 1.15, 1.66]], 0.035, 8, CHROME);
        g.tube([[-0.6, 1.9, 0.5], [0.6, 1.9, 0.5]], 0.03, 8, DARK);
        for (let k = -1.5; k < 2; k++) g.ball(k * 0.32, 2.04, 0.5, 0.12, 0.12, 0.08, DARK, 12);
      });
      g.as(glow(0.5), () => {
        for (let k = -1.5; k < 2; k++) g.ball(k * 0.32, 2.04, 0.565, 0.095, 0.095, 0.03, rgb("#fff0bd"), 12);
      });
    },
  },
  stunt: {
    front: [0.34, 0.22], rear: [0.36, 0.28], track: 0.72, lift: 0.1,
    draw(g, c) {
      g.as(S.paint, () => {
        // A cage around the cabin, small wings, and a tail.
        for (const s of [-1, 1]) {
          g.tube([[s * 0.76, 0.5, -1.3], [s * 0.78, 1.3, -1.32], [s * 0.72, 2.06, -1.1], [s * 0.68, 2.1, 0.5], [s * 0.66, 1.5, 1.0], [s * 0.5, 0.7, 1.3]], 0.035, 8, c.trim);
          g.tube([[s * 0.78, 1.25, -1.3], [s * 0.7, 2.08, -0.2]], 0.026, 8, c.trim);
          g.skin(s > 0 ? [[[0.72, 0.62, -0.5], [0.72, 0.6, 0.1]], [[1.16, 0.74, -0.62], [1.16, 0.72, -0.3]]] : [[[-1.16, 0.74, -0.62], [-1.16, 0.72, -0.3]], [[-0.72, 0.62, -0.5], [-0.72, 0.6, 0.1]]], () => c.body);
          g.rbox(s * 1.17, 0.8, -0.46, 0.04, 0.26, 0.42, 0.015, c.trim);
        }
        for (const z of [-1.1, 0.5]) g.tube([[-0.7, 2.08, z], [0.7, 2.08, z]], 0.032, 8, c.trim);
        g.sheet([0, 2.0, -0.9], [0, 2.0, -1.5], [0, 2.52, -1.75], [0, 2.46, -1.4], c.body);
      });
      // Two nitro bottles and the rocket they feed.
      for (const s of [-1, 1]) g.as(S.paint, () => {
        g.tube([[s * 0.36, 1.22, -1.54], [s * 0.36, 0.72, -1.54]], 0.11, 14, rgb("#1f6fd6"));
        g.ball(s * 0.36, 1.22, -1.54, 0.11, 0.09, 0.11, CHROME, 12);
        g.ball(s * 0.36, 0.72, -1.54, 0.11, 0.06, 0.11, CHROME, 12);
      });
      g.as(S.chrome, () => {
        g.in(0, 0.5, -1.58, Math.PI, () => g.hull([{ z: 0, w: 0.1, lo: -0.1, hi: 0.1, sq: 2 }, { z: 0.16, w: 0.15, lo: -0.15, hi: 0.15, sq: 2 }, { z: 0.34, w: 0.2, lo: -0.2, hi: 0.2, sq: 2 }], 18, (_, r) => (r === 2 ? DARK : CHROME)));
      });
      g.as(glow(0.4), () => g.ball(0, 0.5, -1.93, 0.13, 0.13, 0.02, rgb("#ff8a3c"), 14));
    },
  },
};

/* ------------------------------------------------------------------- on top */

export const TOPS: Record<string, (g: Geo) => void> = {
  none() {},
  marigold(g) {
    const flower = (x: number, y: number, z: number, k: number, r: number) => g.blob(x, y, z, r, r * 0.8, r, rgb(k % 2 ? "#ff8a1c" : "#ffc53a"), { dark: 0.7, fine: r > 0.07, wob: 0.18, seed: k });
    g.s = S.cloth;
    for (const z of [0.55, 0.05, -0.45, -0.95]) for (let k = 0; k <= 14; k++) {
      const u = (k / 14) * 2 - 1;
      flower(u * 0.72, 1.87 + 0.15 * (1 - u * u) - Math.abs(u) ** 6 * 0.11, z + Math.sin(k * 0.9) * 0.05, k, 0.055);
    }
    for (let i = 0; i < 16; i++) flower(Math.cos(i * 0.785) * (i < 8 ? 0.24 : 0.12), 2.03 + (i < 8 ? 0 : 0.05), -0.2 + Math.sin(i * 0.785) * (i < 8 ? 0.24 : 0.12), i < 8 ? 1 : 0, 0.1);
    g.ball(0, 2.1, -0.2, 0.08, 0.06, 0.08, rgb("#a3222c"), 10);
  },
  speaker(g) {
    g.s = S.chrome;
    g.tube([[-0.5, 2.02, 0.1], [0.5, 2.02, 0.1]], 0.03, 8, DARK);
    for (const s of [-1, 1]) {
      g.tube([[s * 0.32, 1.95, 0.1], [s * 0.32, 2.2, 0.1]], 0.026, 8, CHROME);
      g.in(s * 0.32, 2.28, 0.05, s * 0.22, () => {
        g.hull([{ z: -0.3, w: 0.07, lo: -0.07, hi: 0.07, sq: 2 }, { z: -0.1, w: 0.08, lo: -0.08, hi: 0.08, sq: 2 }, { z: 0.1, w: 0.13, lo: -0.13, hi: 0.13, sq: 2 }, { z: 0.28, w: 0.23, lo: -0.23, hi: 0.23, sq: 2 }, { z: 0.34, w: 0.28, lo: -0.28, hi: 0.28, sq: 2 }], 20, (_, r) => (r === 4 ? GOLD : rgb("#c9ccd2")));
        g.ball(0, 0, 0.345, 0.22, 0.22, 0.015, BLACK, 18);
        g.ball(0, 0, 0.35, 0.07, 0.07, 0.03, CHROME, 12);
      });
    }
  },
  luggage(g) {
    g.s = S.chrome;
    for (const s of [-1, 1]) {
      g.tube([[s * 0.55, 1.9, 0.4], [s * 0.55, 2.12, 0.42], [s * 0.55, 2.12, -1.0], [s * 0.55, 1.9, -1.0]], 0.02, 7, CHROME);
      for (const z of [0.1, -0.3, -0.7]) g.tube([[s * 0.55, 1.92, z], [s * 0.55, 2.12, z]], 0.014, 6, CHROME);
    }
    for (const z of [0.4, -0.05, -0.5, -1.0]) g.tube([[-0.55, 2.04, z], [0.55, 2.04, z]], 0.018, 7, CHROME);
    g.s = S.cloth;
    g.rbox(-0.2, 2.2, -0.62, 0.62, 0.28, 0.5, 0.06, rgb("#8c3a2a"));
    g.rbox(0.28, 2.17, -0.1, 0.44, 0.22, 0.6, 0.05, rgb("#2f6b5e"));
    g.tube([[-0.5, 2.16, 0.1], [0.02, 2.16, 0.16]], 0.13, 14, rgb("#d8437e"));
    for (const x of [-0.5, 0.02]) g.ball(x, 2.16, 0.13, 0.03, 0.12, 0.12, CREAM, 12);
    g.as(S.brass, () => {
      for (const x of [-0.38, -0.02]) g.rbox(x, 2.2, -0.36, 0.05, 0.3, 0.03, 0.01, GOLD);
      g.lathe(0.34, 2.28, -0.72, [[0.02, 0], [0.13, 0.02], [0.15, 0.12], [0.08, 0.22], [0.1, 0.26]], 14, GOLD);
    });
  },
  feathers(g) {
    g.as(S.brass, () => g.lathe(0, 1.9, -1.1, [[0.2, 0], [0.16, 0.1], [0.07, 0.16], [0.001, 0.2]], 14, GOLD));
    for (let k = 0; k < 11; k++) {
      const a = ((k - 5) / 5) * 1.05, l = 1.15 - Math.abs(k - 5) * 0.045, tip: P3 = [Math.sin(a) * l, 2 + Math.cos(a) * l, -1.3];
      g.as(S.leaf, () => {
        g.tube([[0, 2.0, -1.1], [Math.sin(a) * l * 0.5, 2 + Math.cos(a) * l * 0.5, -1.18], tip], [0.016, 0.012, 0.008], 5, rgb("#c9a94e"));
        for (let q = 0; q < 7; q++) {
          const t = 0.45 + q * 0.08, w = 0.05 + q * 0.016, x = Math.sin(a) * l * t, y = 2 + Math.cos(a) * l * t;
          g.sheet([x - Math.cos(a) * w, y + Math.sin(a) * w, -1.2 - t * 0.1], [x + Math.cos(a) * w, y - Math.sin(a) * w, -1.2 - t * 0.1], [x + Math.sin(a) * 0.09 + Math.cos(a) * w, y + Math.cos(a) * 0.09 - Math.sin(a) * w, -1.21 - t * 0.1], [x + Math.sin(a) * 0.09 - Math.cos(a) * w, y + Math.cos(a) * 0.09 + Math.sin(a) * w, -1.21 - t * 0.1], rgb(q % 2 ? "#1f9d6b" : "#157a58"));
        }
      });
      g.as(S.paint, () => {
        g.ball(tip[0], tip[1], tip[2], 0.13, 0.15, 0.025, rgb("#1f9d6b"), 12);
        g.ball(tip[0], tip[1] + 0.01, tip[2], 0.085, 0.1, 0.034, rgb("#f2b632"), 12);
        g.ball(tip[0], tip[1] + 0.02, tip[2], 0.055, 0.065, 0.042, rgb("#123a9a"), 10);
      });
    }
  },
  dome(g) {
    chhatri(g, 0, 1.96, -0.2, 0.36, rgb("#fff3df"), rgb("#19a38c"), 18);
    for (const [x, z] of [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.95], [0.5, -0.95]] as const) g.as(S.brass, () => g.lathe(x, 1.9, z, [[0.09, 0], [0.1, 0.06], [0.05, 0.12], [0.07, 0.17], [0.001, 0.28]], 10, GOLD));
  },
};

/* ------------------------------------------------------------- roof pictures */

const DRAW: Record<string, (g: CanvasRenderingContext2D) => void> = {
  lotus(g) {
    const petal = (a: number, l: number, w: number, c: string) => {
      g.save();
      g.translate(256, 256);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(w, -l * 0.55, 0, -l);
      g.quadraticCurveTo(-w, -l * 0.55, 0, 0);
      g.fillStyle = c;
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = "#a3222c";
      g.stroke();
      g.restore();
    };
    for (let k = 0; k < 12; k++) petal((k / 12) * 6.283, 220, 74, "#f7a8b8");
    for (let k = 0; k < 8; k++) petal((k / 8) * 6.283 + 0.2, 150, 62, "#ff5f8f");
    for (let k = 0; k < 6; k++) petal((k / 6) * 6.283, 84, 40, "#fff1cf");
    g.fillStyle = "#ffd23f";
    g.beginPath();
    g.arc(256, 256, 30, 0, 6.3);
    g.fill();
  },
  stripes(g) {
    g.fillStyle = "#fff6e2";
    g.fillRect(168, 0, 62, 512);
    g.fillRect(282, 0, 62, 512);
    g.fillStyle = "#d8232f";
    g.fillRect(236, 0, 40, 512);
    g.fillRect(150, 0, 10, 512);
    g.fillRect(352, 0, 10, 512);
  },
  flames(g) {
    for (const [c, k] of [["#d8232f", 1], ["#f08a1c", 0.74], ["#ffd23f", 0.46]] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(20, 512);
      for (let i = 0; i <= 8; i++) {
        const x = 20 + i * 59, h = (i % 2 ? 470 : 250) * k * (1 - Math.abs(i - 4) * 0.07);
        g.quadraticCurveTo(x - 46, 512 - h * 0.35, x - 6 + (i % 2 ? 12 : -12), 512 - h);
        g.quadraticCurveTo(x + 8, 512 - h * 0.45, x + 26, 512 - 110 * k);
      }
      g.lineTo(492, 512);
      g.fill();
    }
  },
  stars(g) {
    const star = (x: number, y: number, r: number, c: string) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283 - 1.57, q = i % 2 ? r * 0.44 : r;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.closePath();
      g.fillStyle = c;
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = "#5a0f16";
      g.stroke();
    };
    star(256, 250, 150, "#ffd23f");
    for (const [x, y, r, c] of [[80, 90, 56, "#fff1cf"], [430, 100, 60, "#ff5fa0"], [92, 420, 62, "#2fc9b0"], [424, 420, 54, "#fff1cf"], [256, 60, 34, "#2fc9b0"], [256, 456, 36, "#ff5fa0"]] as const) star(x, y, r, c);
  },
  tiger(g) {
    g.strokeStyle = "#1b1720";
    g.lineCap = "round";
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      g.beginPath();
      const y = 30 + i * 56;
      g.moveTo(256 + s * 250, y - 8);
      g.quadraticCurveTo(256 + s * 150, y + 36, 256 + s * (i % 2 ? 56 : 24), y + 8);
      g.lineWidth = i % 2 ? 26 : 18;
      g.stroke();
    }
    g.fillStyle = "#fff1cf";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(256 + s * 64, 256, 40, 22, s * 0.3, 0, 6.3);
      g.fill();
    }
    g.fillStyle = "#1f7a4d";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(256 + s * 62, 256, 15, 0, 6.3);
      g.fill();
    }
  },
};
const ART = new Map<string, CanvasTexture>();
export function roofArt(id: string): CanvasTexture | null {
  const draw = DRAW[id];
  if (!draw) return null;
  let t = ART.get(id);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    draw(c.getContext("2d")!);
    t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    ART.set(id, t);
  }
  return t;
}
/** The curve of the cloth roof, a finger above it. Same numbers as the hood in rickshaw-model.ts. */
export function roofPatch(g: Geo) {
  const lift = (u: number) => 0.15 * (1 - u * u) - Math.abs(u) ** 6 * 0.11;
  const along: [number, number, number][] = [[0.72, 1.775, 0.68], [0.2, 1.83, 0.715], [-0.3, 1.84, 0.72], [-0.8, 1.83, 0.72], [-1.14, 1.8, 0.715]];
  g.skin(along.map(([z, y, w]): P3[] => Array.from({ length: 15 }, (_, k) => {
    const u = ((k / 14) * 2 - 1) * 0.86;
    return [u * w, y + lift(u) + 0.016, z];
  })), () => [1, 1, 1]);
}

/** The round speedometer you see from the driver's seat. */
export function dialArt(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff3d6";
  g.beginPath();
  g.arc(128, 128, 126, 0, 6.3);
  g.fill();
  g.strokeStyle = "#a3222c";
  g.lineWidth = 9;
  g.stroke();
  g.fillStyle = "#4d0b12";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = '700 27px "Baloo 2", sans-serif';
  for (let k = 0; k <= 10; k++) {
    const a = dialAngle(k / 10) + Math.PI / 2, r = k % 2 ? 100 : 94;
    g.save();
    g.translate(128 - Math.cos(a) * r, 128 - Math.sin(a) * r);
    g.rotate(a);
    g.fillRect(-10, -2.5, k % 2 ? 12 : 20, 5);
    g.restore();
    if (k % 2 === 0) g.fillText(String(k * 25), 128 - Math.cos(a) * 70, 128 - Math.sin(a) * 70);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
/** Turn of the needle for 0 to 250 km/h. 0 points straight up. */
export const dialAngle = (k: number) => (Math.max(0, Math.min(1, k)) - 0.5) * 4.3;
