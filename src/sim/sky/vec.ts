/** Small 3D vector helpers for the sky roads, where "up" can point anywhere. */
export type V3 = readonly [number, number, number];
export const v = (x: number, y: number, z: number): V3 => [x, y, z];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3, other: V3 = [0, 1, 0]): V3 => {
  const l = len(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : other;
};
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** `a` without its part along `n`. */
export const flat = (a: V3, n: V3): V3 => add(a, n, -dot(a, n));
/** Turn `a` around the unit axis `k`. */
export function turn(a: V3, k: V3, angle: number): V3 {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(a, k) * (1 - c), q = cross(k, a);
  return [a[0] * c + q[0] * s + k[0] * d, a[1] * c + q[1] * s + k[1] * d, a[2] * c + q[2] * s + k[2] * d];
}
