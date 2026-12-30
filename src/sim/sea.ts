/** Height of the sea in the streets. The same sum is used by the physics and by the water shader in sky.ts. */
export function seaWave(x: number, z: number, t: number): number {
  return 0.12 * Math.sin(x * 0.33 + t * 1.1) + 0.1 * Math.sin(z * 0.4 - t * 0.9 + x * 0.1) + 0.05 * Math.sin((x + z) * 0.9 + t * 1.7);
}
/** How high the water stands above the road in the captain's memory. */
export const SEA_LEVEL = 0.78;
