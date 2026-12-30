export type Quality = "high" | "medium" | "low";
export type QualityChoice = Quality | "auto";
/** Most pixels to draw per frame, by quality. */
export const PIXELS: Record<Quality, number> = { high: 2_300_000, medium: 1_300_000, low: 700_000 };
