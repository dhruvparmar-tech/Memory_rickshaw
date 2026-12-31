/** What the game remembers between visits. Kept in this browser, or in the CrazyGames account. */
import type { Paint } from "./render/rickshaw-model";
import { STORY_ORDER, type StoryId } from "./sim/rides";
import { LEVELS, PARTS, STOCK, type CupId, type Workshop } from "./sim/race";
import type { QualityChoice } from "./quality";
import { storage } from "./portal";

/**
 * Prices climb step by step. All ten stories together pay 735 to about 1,100 the first time and a quick fare about 45,
 * so the first paint comes halfway through the story and Royal Purple is something to drive for.
 */
export const PAINTS: readonly (Paint & { price: number })[] = [
  { id: "classic", name: "City Classic", body: "#146b41", roof: "#f7b71d", trim: "#c8202f", seat: "#8c1c2c", price: 0 },
  { id: "bombay", name: "Bombay Black", body: "#17151c", roof: "#f7b71d", trim: "#f7b71d", seat: "#6b3f2a", price: 400 },
  { id: "pink", name: "Jaipur Pink", body: "#d8437e", roof: "#fbe3d0", trim: "#f2b632", seat: "#7b1f4a", price: 800 },
  { id: "peacock", name: "Peacock Blue", body: "#0f5f8a", roof: "#19a38c", trim: "#f2b632", seat: "#123a5a", price: 1500 },
  { id: "marigold", name: "Marigold", body: "#f0731a", roof: "#ffd23f", trim: "#a3222c", seat: "#8c1c2c", price: 2500 },
  { id: "royal", name: "Royal Purple", body: "#4b1f7a", roof: "#f2b632", trim: "#f7d774", seat: "#2b1147", price: 5000 },
];
export const HORNS = [
  { id: "city", name: "City horn", price: 0 },
  { id: "bulb", name: "Brass pom-pom", price: 100 },
  { id: "truck", name: "Highway truck", price: 200 },
  { id: "tune", name: "Wedding tune", price: 350 },
] as const;
export type HornId = (typeof HORNS)[number]["id"];

export interface Save {
  money: number;
  done: StoryId[];
  stars: Partial<Record<StoryId, number>>;
  fares: number;
  paint: string;
  horn: HornId;
  owned: string[];
  quality: QualityChoice;
  /** Levels of the racing engine. Rides never use it. */
  tune: Workshop;
  /** Best place in every cup. */
  cups: Partial<Record<CupId, number>>;
  races: number;
}
const KEY = "memory-rickshaw:save";
const fresh = (): Save => ({ money: 0, done: [], stars: {}, fares: 0, paint: "classic", horn: "city", owned: ["classic", "city"], quality: "auto", tune: { ...STOCK }, cups: {}, races: 0 });

export function load(): Save {
  try {
    const raw = JSON.parse(storage.get(KEY) ?? "null") as Partial<Save> | null;
    if (!raw || typeof raw !== "object") return fresh();
    const s = { ...fresh(), ...raw };
    // Never trust old or damaged data: the game must always start.
    s.done = Array.isArray(s.done) ? STORY_ORDER.filter((id) => s.done.includes(id)) : [];
    s.owned = Array.isArray(s.owned) ? [...new Set(["classic", "city", ...s.owned.filter((o) => typeof o === "string")])] : ["classic", "city"];
    s.money = Number.isFinite(s.money) ? Math.max(0, Math.floor(s.money)) : 0;
    s.fares = Number.isFinite(s.fares) ? s.fares : 0;
    s.stars = s.stars && typeof s.stars === "object" ? s.stars : {};
    const t = (s.tune && typeof s.tune === "object" ? s.tune : {}) as Partial<Workshop>;
    s.tune = Object.fromEntries(PARTS.map((p) => [p.id, Math.max(0, Math.min(LEVELS, Math.floor(Number(t[p.id])) || 0))])) as Workshop;
    s.cups = s.cups && typeof s.cups === "object" ? s.cups : {};
    s.races = Number.isFinite(s.races) ? s.races : 0;
    if (!PAINTS.some((p) => p.id === s.paint) || !s.owned.includes(s.paint)) s.paint = "classic";
    if (!HORNS.some((h) => h.id === s.horn) || !s.owned.includes(s.horn)) s.horn = "city";
    if (!["auto", "high", "medium", "low"].includes(s.quality)) s.quality = "auto";
    return s;
  } catch {
    return fresh();
  }
}
export function store(s: Save) {
  storage.set(KEY, JSON.stringify(s));
}
export function wipe(): Save {
  const s = fresh();
  store(s);
  return s;
}
