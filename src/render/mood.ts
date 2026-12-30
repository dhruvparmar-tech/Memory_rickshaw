/** Light, air and colour of each world. A memory slowly turns one mood into another. */
import { Color, Vector3 } from "three";
import type { Grade } from "./post";
import type { WorldId } from "./surfaces";

export interface Mood {
  top: Color; mid: Color; low: Color; glow: Color; cloud: Color; cloudShade: Color;
  sunDir: Vector3; sun: Color; sunPower: number; env: number;
  fog: Color; fogSun: Color; thick: number; thin: number;
  stars: number; clouds: number;
  water: Color; shallow: Color;
  /** Extra light on the rickshaw's headlamp at night. */
  night: number;
  grade: Grade;
}
const c = (h: string, k = 1) => new Color(h).multiplyScalar(k);
const dir = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();
const grade = (o: Partial<Record<"bloom" | "rays" | "saturation" | "contrast" | "exposure" | "vignette", number>> & { tint?: string; shadow?: string } = {}): Grade => ({
  bloom: o.bloom ?? 0.42, rays: o.rays ?? 0.55, saturation: o.saturation ?? 1.12, contrast: o.contrast ?? 0.24, exposure: o.exposure ?? 1.0, vignette: o.vignette ?? 0.34,
  tint: new Color().setRGB(...hex(o.tint ?? "#fffaf2")), shadow: new Color().setRGB(...hex(o.shadow ?? "#fff3e6")),
});
/** Grading colours are used as plain multipliers, so they skip colour conversion. */
function hex(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const MOODS: Record<WorldId, Mood> = {
  // Late afternoon: gold light, long shadows.
  0: {
    top: c("#3a78c0"), mid: c("#93bcdc"), low: c("#f7cf94", 1.05), glow: c("#ffb45e", 1.3), cloud: c("#fff3df", 1.25), cloudShade: c("#b9a6b4"),
    sunDir: dir(-0.66, 0.56, 0.46), sun: c("#ffcf95"), sunPower: 5.0, env: 2.1,
    fog: c("#d9c3ae"), fogSun: c("#ffcf8f", 1.1), thick: 0.0029, thin: 0.012, stars: 0, clouds: 0.66,
    water: c("#12566b"), shallow: c("#4fb3ad"), night: 0, grade: grade(),
  },
  // Diwali night, 1970: deep blue sky, a warm glow over the roofs.
  1: {
    top: c("#050a2c"), mid: c("#152866"), low: c("#64508c", 0.72), glow: c("#ff8a3c", 0.4), cloud: c("#6a4a86", 0.5), cloudShade: c("#1a1740"),
    sunDir: dir(0.45, 0.62, -0.5), sun: c("#8fa8ff"), sunPower: 1.5, env: 2.7,
    fog: c("#22244f", 0.75), fogSun: c("#3a3a78", 0.75), thick: 0.0032, thin: 0.02, stars: 1, clouds: 0.35,
    water: c("#0a1540"), shallow: c("#27306e"), night: 1, grade: grade({ bloom: 0.85, rays: 0, exposure: 1.28, saturation: 1.16, contrast: 0.16, vignette: 0.46, tint: "#fff3e2", shadow: "#eaeeff" }),
  },
  // The sea in the streets: clear turquoise light from high above.
  2: {
    top: c("#0a7fc8"), mid: c("#56cfe4"), low: c("#d6fbee", 1.02), glow: c("#fffbe0", 0.9), cloud: c("#ffffff", 1.2), cloudShade: c("#8fd0dc"),
    sunDir: dir(-0.42, 0.82, 0.38), sun: c("#fff4d8"), sunPower: 4.4, env: 1.9,
    fog: c("#a8ece8"), fogSun: c("#eafff0"), thick: 0.0028, thin: 0.014, stars: 0, clouds: 0.5,
    water: c("#0592ac"), shallow: c("#6ff0dc"), night: 0, grade: grade({ bloom: 0.5, rays: 0.7, exposure: 0.9, saturation: 1.16, contrast: 0.2, vignette: 0.28, tint: "#f6fffb", shadow: "#e2f6ff" }),
  },
  // Toy town: a bright playroom afternoon.
  3: {
    top: c("#2f8fe8"), mid: c("#86cdf6"), low: c("#ffe9c9", 1.05), glow: c("#fff2c0", 0.9), cloud: c("#ffffff", 1.4), cloudShade: c("#cfdcf2"),
    sunDir: dir(-0.5, 0.74, 0.5), sun: c("#fff0cf"), sunPower: 3.7, env: 1.45,
    fog: c("#ffe2c4"), fogSun: c("#fff3d2"), thick: 0.0016, thin: 0.012, stars: 0, clouds: 0.85,
    water: c("#2aa3e0"), shallow: c("#8fe3ff"), night: 0, grade: grade({ bloom: 0.36, rays: 0.3, exposure: 0.86, saturation: 1.2, contrast: 0.2, vignette: 0.2, tint: "#fffdf7", shadow: "#f3f2ff" }),
  },
  // The way home: the last minutes of a pink sunset, with every memory glowing.
  4: {
    top: c("#2b2f7e"), mid: c("#c2618e"), low: c("#ffae62", 1.25), glow: c("#ff8c42", 1.8), cloud: c("#ffb59a", 1.3), cloudShade: c("#7b4a86"),
    sunDir: dir(0.86, 0.3, 0.12), sun: c("#ff9f5c"), sunPower: 4.8, env: 1.9,
    fog: c("#c9839a"), fogSun: c("#ffb06a", 1.2), thick: 0.002, thin: 0.012, stars: 0.35, clouds: 0.8,
    water: c("#4a3a78"), shallow: c("#d987a0"), night: 0.45, grade: grade({ bloom: 0.55, rays: 0.42, exposure: 0.95, saturation: 1.14, contrast: 0.2, vignette: 0.38, tint: "#fff6ec", shadow: "#eeeaff" }),
  },
  // Holi: a clear spring noon over a white city.
  5: {
    top: c("#2f7fd0"), mid: c("#8fc9ee"), low: c("#ffd9e6", 1.02), glow: c("#ffe2b0", 0.9), cloud: c("#ffffff", 1.3), cloudShade: c("#e3b9d6"),
    sunDir: dir(-0.5, 0.72, 0.48), sun: c("#fff0d6"), sunPower: 3.6, env: 1.5,
    fog: c("#f3cfe0"), fogSun: c("#ffe6cf"), thick: 0.0022, thin: 0.012, stars: 0, clouds: 0.7,
    water: c("#2a7fc4"), shallow: c("#8fd6ee"), night: 0, grade: grade({ bloom: 0.34, rays: 0.3, exposure: 0.88, saturation: 1.24, contrast: 0.22, vignette: 0.24 }),
  },
  // The snow pass: blue evening, pink peaks, warm windows.
  6: {
    top: c("#1d3a78"), mid: c("#6f97cc"), low: c("#f5c3c0", 0.95), glow: c("#ffab7a", 0.8), cloud: c("#e9d3e4", 0.95), cloudShade: c("#6f7fae"),
    sunDir: dir(-0.7, 0.36, 0.5), sun: c("#ffc9a8"), sunPower: 2.5, env: 1.7,
    fog: c("#a9bfe0", 0.85), fogSun: c("#f3c9c4", 0.9), thick: 0.0042, thin: 0.016, stars: 0.25, clouds: 0.6,
    water: c("#6f9cc4"), shallow: c("#d3ebf7"), night: 0.4, grade: grade({ bloom: 0.55, rays: 0.3, exposure: 0.95, saturation: 1.14, contrast: 0.2, vignette: 0.36, tint: "#f6f9ff", shadow: "#e2ebff" }),
  },
  // Inside the arcade: a black screen and neon lines.
  7: {
    top: c("#04020e"), mid: c("#1a0740"), low: c("#ff2f92", 0.5), glow: c("#ff6a2a", 0.7), cloud: c("#5a1f8f", 0.5), cloudShade: c("#12062e"),
    sunDir: dir(0.3, 0.42, -0.86), sun: c("#a98cff"), sunPower: 0.9, env: 1.7,
    fog: c("#2a0b52", 0.7), fogSun: c("#7a1f6e", 0.7), thick: 0.0036, thin: 0.02, stars: 0.75, clouds: 0.2,
    water: c("#0a0630"), shallow: c("#3a1a8a"), night: 0.8, grade: grade({ bloom: 0.8, rays: 0, exposure: 1.12, saturation: 1.18, contrast: 0.2, vignette: 0.42, tint: "#fff6ff", shadow: "#eee6ff" }),
  },
  // The elephant road: gold light through green mist.
  8: {
    top: c("#3f8fa8"), mid: c("#a3d6b4"), low: c("#f6eeae", 1.02), glow: c("#ffe58a", 1.2), cloud: c("#fffbe0", 1.1), cloudShade: c("#8fbf9c"),
    sunDir: dir(-0.6, 0.6, 0.5), sun: c("#ffe39a"), sunPower: 4.4, env: 1.9,
    fog: c("#9cc796"), fogSun: c("#f6e79a", 1.1), thick: 0.0048, thin: 0.018, stars: 0, clouds: 0.5,
    water: c("#1f6b5a"), shallow: c("#7fd0a0"), night: 0, grade: grade({ bloom: 0.5, rays: 0.8, exposure: 0.96, saturation: 1.18, contrast: 0.22, vignette: 0.36, tint: "#fffdf0", shadow: "#eefbea" }),
  },
  // The first film: silver light. Colour arrives with the last reel.
  9: {
    top: c("#4f4f52"), mid: c("#a3a3a3"), low: c("#dedcd6"), glow: c("#fff8e8", 0.6), cloud: c("#f2f0ea", 1.2), cloudShade: c("#7d7d80"),
    sunDir: dir(-0.66, 0.5, 0.46), sun: c("#fff6e6"), sunPower: 4.6, env: 1.6,
    fog: c("#b9b8b4"), fogSun: c("#e6e2d8"), thick: 0.0036, thin: 0.012, stars: 0, clouds: 0.6,
    water: c("#3a3a3d"), shallow: c("#9a9a98"), night: 0, grade: grade({ bloom: 0.6, rays: 0.6, exposure: 0.95, saturation: 1.1, contrast: 0.34, vignette: 0.6 }),
  },
  // The moon: hard white sun, black sky.
  10: {
    top: c("#05070f"), mid: c("#0b1330"), low: c("#3d5296", 0.9), glow: c("#8fa8ff", 0.3), cloud: c("#0a1024"), cloudShade: c("#04060f"),
    sunDir: dir(-0.6, 0.5, 0.42), sun: c("#fff8ee"), sunPower: 4.4, env: 5.5,
    fog: c("#1c2850"), fogSun: c("#2c3c70"), thick: 0.0016, thin: 0.02, stars: 1, clouds: 0,
    water: c("#05070f"), shallow: c("#1c2744"), night: 0.7, grade: grade({ bloom: 0.55, rays: 0, exposure: 1.02, saturation: 1.14, contrast: 0.24, vignette: 0.4, tint: "#fbfcff", shadow: "#e9eeff" }),
  },
};

export function copyMood(m: Mood): Mood {
  const out = { ...m, grade: { ...m.grade } } as Mood;
  for (const k of COLORS) out[k] = m[k].clone();
  out.sunDir = m.sunDir.clone();
  out.grade.tint = m.grade.tint.clone();
  out.grade.shadow = m.grade.shadow.clone();
  return out;
}
const COLORS = ["top", "mid", "low", "glow", "cloud", "cloudShade", "sun", "fog", "fogSun", "water", "shallow"] as const;
const NUMBERS = ["sunPower", "env", "thick", "thin", "stars", "clouds", "night"] as const;
const GRADES = ["bloom", "rays", "saturation", "contrast", "exposure", "vignette"] as const;
export function mixMood(out: Mood, a: Mood, b: Mood, t: number) {
  for (const k of COLORS) out[k].lerpColors(a[k], b[k], t);
  for (const k of NUMBERS) out[k] = a[k] + (b[k] - a[k]) * t;
  for (const k of GRADES) out.grade[k] = a.grade[k] + (b.grade[k] - a.grade[k]) * t;
  out.grade.tint.lerpColors(a.grade.tint, b.grade.tint, t);
  out.grade.shadow.lerpColors(a.grade.shadow, b.grade.shadow, t);
  out.sunDir.lerpVectors(a.sunDir, b.sunDir, t).normalize();
}
