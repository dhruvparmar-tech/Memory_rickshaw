/** Pictures made in code: surface grain, dirt, cracks, leaves. Nothing is downloaded. */
import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType, type Texture } from "three";
import type { CityPlan } from "../sim/plan";
import { Rng } from "../sim/rng";

/** Noise that repeats without a seam. */
function noise(size: number, cells: number, rng: Rng): Float32Array {
  const g = Float32Array.from({ length: cells * cells }, () => rng.next());
  const out = new Float32Array(size * size);
  const k = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const a = (y0 % cells) * cells, b = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < size; x++) {
      const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const i = x0 % cells, j = (x0 + 1) % cells;
      const p = g[a + i]! + (g[a + j]! - g[a + i]!) * sx, q = g[b + i]! + (g[b + j]! - g[b + i]!) * sx;
      out[y * size + x] = p + (q - p) * sy;
    }
  }
  return out;
}
function layered(size: number, cells: number, octaves: number, rng: Rng): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = noise(size, Math.min(size / 2, cells * 2 ** o), rng);
    for (let i = 0; i < out.length; i++) out[i]! += n[i]! * amp;
    sum += amp;
    amp *= 0.55;
  }
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < out.length; i++) {
    out[i]! /= sum;
    lo = Math.min(lo, out[i]!);
    hi = Math.max(hi, out[i]!);
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! - lo) / (hi - lo);
  return out;
}
/** Thin lines between cells: cracks in old paint and roads. */
function cracks(size: number, cells: number, rng: Rng): Float32Array {
  const px = Array.from({ length: cells * cells }, () => [rng.next(), rng.next()] as const);
  const bend = layered(size, 12, 3, rng);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const w = (bend[y * size + x]! - 0.5) * 0.7;
    const fx = (x / size) * cells + w, fy = (y / size) * cells + w;
    const cx = Math.floor(fx), cy = Math.floor(fy);
    let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = px[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)]!;
      const d = Math.hypot(cx + i + p[0] - fx, cy + j + p[1] - fy);
      if (d < a) {
        b = a;
        a = d;
      } else if (d < b) b = d;
    }
    out[y * size + x] = Math.min(1, (b - a) * 7);
  }
  return out;
}

/** R: fine grit. G: big soft blotches. B: cracks. A: streaks running down. */
export function detailMap(): DataTexture {
  const n = 512;
  const r = new Rng(17);
  const grit = layered(n, 64, 3, r), blot = layered(n, 4, 5, r), crack = cracks(n, 9, r);
  const wide = noise(n, 96, r), tall = noise(n, 6, r);
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    d[i * 4] = grit[i]! * 255;
    d[i * 4 + 1] = blot[i]! * 255;
    d[i * 4 + 2] = crack[i]! * 255;
    d[i * 4 + 3] = wide[((y >> 4) % n) * n + x]! * 0.65 * 255 + tall[i]! * 0.35 * 255;
  }
  const t = new DataTexture(d, n, n, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** The area that world-aligned pictures cover: from -MAP_HALF to +MAP_HALF metres. */
export const MAP_HALF = 260;

/** How far every spot is from the nearest wall (0 to 8 m). Used for soft shadows at walls and for foam. */
export function wallDistance(plan: CityPlan, size: number): DataTexture {
  const d = new Uint8Array(size * size).fill(255);
  const k = size / (MAP_HALF * 2);
  const reach = 8;
  for (const b of plan.boxes) {
    if (b.y1 < 2.5 || b.y0 > 1) continue;
    const x0 = Math.max(0, Math.floor((b.x0 - reach + MAP_HALF) * k)), x1 = Math.min(size - 1, Math.ceil((b.x1 + reach + MAP_HALF) * k));
    const z0 = Math.max(0, Math.floor((b.z0 - reach + MAP_HALF) * k)), z1 = Math.min(size - 1, Math.ceil((b.z1 + reach + MAP_HALF) * k));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const x = (i + 0.5) / k - MAP_HALF, z = (j + 0.5) / k - MAP_HALF;
      const v = Math.min(255, (Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) / reach) * 255);
      const at = j * size + i;
      if (v < d[at]!) d[at] = v;
    }
  }
  const t = new DataTexture(d, size, size, RedFormat, UnsignedByteType);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

export interface Lamp { x: number; z: number; r: number; color: readonly [number, number, number]; power: number }
/** Light that lamps throw on the ground and walls around them, baked into one picture of the city. */
export function lampMap(lamps: readonly Lamp[], size: number): DataTexture {
  const f = new Float32Array(size * size * 3);
  const k = size / (MAP_HALF * 2);
  for (const l of lamps) {
    const cx = (l.x + MAP_HALF) * k, cz = (l.z + MAP_HALF) * k, r = l.r * k;
    for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(size - 1, Math.ceil(cz + r)); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(size - 1, Math.ceil(cx + r)); i++) {
      const q = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / r;
      if (q >= 1) continue;
      const v = (1 - q * q) ** 2 * l.power;
      const at = (j * size + i) * 3;
      f[at]! += v * l.color[0];
      f[at + 1]! += v * l.color[1];
      f[at + 2]! += v * l.color[2];
    }
  }
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) d[i * 4 + c] = 255 * (1 - Math.exp(-f[i * 3 + c]!));
  const t = new DataTexture(d, size, size, RGBAFormat, UnsignedByteType);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

/** Four pictures in one: [leaves, flowers] over [palm leaf, grass]. Mostly grey, so each plant gets its own colour. */
export function leafAtlas(): Texture {
  const n = 512;
  const [c, g] = canvas(n * 2, n * 2);
  const r = new Rng(8);
  const leaf = (x: number, y: number, len: number, wide: number, a: number, light: number, warm = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const v = Math.round(light * 255);
    const f = g.createLinearGradient(0, 0, len, 0);
    f.addColorStop(0, `rgb(${v * 0.62},${v * 0.66},${v * 0.6})`);
    f.addColorStop(1, `rgb(${Math.min(255, v * (1 + warm))},${v},${v * 0.86})`);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.4, -wide, len, 0);
    g.quadraticCurveTo(len * 0.4, wide, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(255,255,230,${0.12 + light * 0.14})`;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(len * 0.92, 0);
    g.stroke();
    g.restore();
  };
  // A bunch of leaves: dark ones behind, bright ones in front.
  for (let k = 0; k < 170; k++) {
    const t = k / 170;
    const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * 178 * (1 - t * 0.25);
    leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, r.range(48, 82), r.range(13, 21), a + r.range(-0.9, 0.9), 0.4 + t * 0.52 + r.range(-0.07, 0.07), 0.05);
  }
  // Bunch of flowers with a few leaves.
  for (let k = 0; k < 40; k++) {
    const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * 180;
    leaf(n + 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, r.range(50, 74), 15, a, r.range(0.3, 0.45));
  }
  for (let k = 0; k < 74; k++) {
    const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * 196;
    const x = n + 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, s = r.range(15, 25), v = r.range(0.75, 1);
    for (let p = 0; p < 5; p++) {
      const q = (p / 5) * 6.28 + k;
      g.fillStyle = `rgb(${255 * v},${245 * v},${245 * v})`;
      g.beginPath();
      g.ellipse(x + Math.cos(q) * s * 0.62, y + Math.sin(q) * s * 0.62, s * 0.62, s * 0.4, q, 0, 6.29);
      g.fill();
    }
    g.fillStyle = "#fff6b8";
    g.beginPath();
    g.arc(x, y, s * 0.26, 0, 6.29);
    g.fill();
  }
  // Palm leaf, from its stem on the left to its tip on the right.
  for (let k = 0; k < 46; k++) {
    const t = k / 46, x = 14 + t * 470, len = 150 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.18)) + 12;
    for (const s of [-1, 1]) leaf(x, n + 256 - Math.sin(t * 3) * 10, len, 9, s * (1.15 - t * 0.55), 0.55 + (s < 0 ? 0.32 : 0.12) + r.range(-0.05, 0.05), 0.06);
  }
  g.strokeStyle = "#cfc88e";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(6, n + 256);
  g.quadraticCurveTo(240, n + 232, 500, n + 258);
  g.stroke();
  // Grass.
  for (let k = 0; k < 90; k++) {
    const x = n + r.range(40, 470), h = r.range(180, 460), lean = r.range(-70, 70), v = r.range(0.45, 1);
    const f = g.createLinearGradient(0, n * 2, 0, n * 2 - h);
    f.addColorStop(0, `rgb(${70 * v},${80 * v},${60 * v})`);
    f.addColorStop(1, `rgb(${235 * v},${245 * v},${190 * v})`);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(x - 6, n * 2);
    g.quadraticCurveTo(x - 3 + lean * 0.3, n * 2 - h * 0.6, x + lean, n * 2 - h);
    g.quadraticCurveTo(x + 5 + lean * 0.3, n * 2 - h * 0.6, x + 6, n * 2);
    g.fill();
  }
  // Spread colour under the transparent edges, so leaves never get a dark or white rim.
  const [, g2] = canvas(n * 2, n * 2);
  g2.filter = "blur(7px)";
  g2.drawImage(c, 0, 0);
  g2.filter = "none";
  const under = g2.getImageData(0, 0, n * 2, n * 2), over = g.getImageData(0, 0, n * 2, n * 2);
  for (let i = 0; i < over.data.length; i += 4) if (over.data[i + 3]! < 250) {
    const a = over.data[i + 3]! / 255;
    for (let k = 0; k < 3; k++) over.data[i + k] = over.data[i + k]! * a + (under.data[i + 3]! > 8 ? under.data[i + k]! : 110) * (1 - a);
  }
  const t = new DataTexture(new Uint8Array(over.data.buffer), n * 2, n * 2, RGBAFormat, UnsignedByteType);
  t.flipY = false;
  t.colorSpace = SRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Soft round puff, for smoke and glows. */
export function softDot(): Texture {
  const [c, g] = canvas(128, 128);
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, "rgba(255,255,255,1)");
  f.addColorStop(0.25, "rgba(255,255,255,.62)");
  f.addColorStop(0.6, "rgba(255,255,255,.16)");
  f.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}
