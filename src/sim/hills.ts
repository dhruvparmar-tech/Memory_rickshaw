/** Height of the hills around the city. The sky roads use it too, to stay clear of them. */
/** The real ground, once the land outside the city is known. Towers of the sky roads stand on it. */
export const earth = { height: (x: number, z: number): number => hillHeight(x, z) };
export function hillHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const east = x > 150 ? Math.min(1, (x - 150) / 120) : 0;
  const start = 262 + east * 260;
  const t = Math.max(0, Math.min(1, (r - start) / 210));
  const a = Math.atan2(z, x);
  const n = 0.5 + 0.28 * Math.sin(a * 5 + 1.3) + 0.2 * Math.sin(a * 11 + r * 0.012) + 0.12 * Math.sin(a * 23 - r * 0.02) + 0.08 * Math.sin(a * 41 + r * 0.05);
  return t * t * (3 - 2 * t) * (24 + 105 * Math.max(0.08, n));
}
