/** The five rickshaws and everything you can put on them. Shapes are drawn in render/rickshaw-model.ts. */
import type { Workshop } from "./sim/race";
import { tuned } from "./sim/race";
import type { Tune } from "./sim/rickshaw";
import { PLAIN, type SkyTune } from "./sim/sky/rig";

export type VehicleId = "classic" | "racing" | "sports" | "monster" | "stunt";
export interface Vehicle {
  id: VehicleId;
  name: string;
  about: string;
  /** Player level that opens it, and its price. */
  level: number;
  price: number;
  /** Compared with the Classic, which is 1 everywhere. */
  top: number;
  power: number;
  grip: number;
  brake: number;
  spring: number;
  nitro: number;
  air: number;
}
export const VEHICLES: readonly Vehicle[] = [
  { id: "classic", name: "Classic", about: "The one and only. Good at everything.", level: 1, price: 0, top: 1, power: 1, grip: 1, brake: 1, spring: 0, nitro: 1, air: 1 },
  { id: "racing", name: "Racing", about: "Low, loud and quick out of corners.", level: 3, price: 1500, top: 1.06, power: 1.16, grip: 1.12, brake: 1.15, spring: 0, nitro: 1, air: 0.95 },
  { id: "sports", name: "Sports", about: "The fastest on a long straight.", level: 6, price: 3500, top: 1.12, power: 1.08, grip: 1.06, brake: 1.1, spring: 0.1, nitro: 1.15, air: 1 },
  { id: "monster", name: "Monster", about: "Huge wheels. Lands on anything, stops for nothing.", level: 9, price: 6000, top: 0.97, power: 1.28, grip: 1.15, brake: 1.05, spring: 0.7, nitro: 1, air: 0.85 },
  { id: "stunt", name: "Extreme Stunt", about: "Born to fly: spins quickly, with a very big nitro tank.", level: 12, price: 9000, top: 1.08, power: 1.15, grip: 1.05, brake: 1.1, spring: 0.4, nitro: 1.5, air: 1.35 },
];
export const vehicleOf = (id: VehicleId) => VEHICLES.find((v) => v.id === id) ?? VEHICLES[0]!;

/** In a race the vehicles differ less: the cups were balanced for the Classic, and skill should decide. */
export function raceTune(id: VehicleId, w: Workshop): Tune {
  const v = vehicleOf(id), t = tuned(w), half = (k: number) => 1 + (k - 1) * 0.5;
  return { top: t.top * half(v.top), power: t.power * half(v.power), grip: t.grip * half(v.grip), brake: t.brake * v.brake, spring: Math.min(1, t.spring + v.spring) };
}
export function skyTune(id: VehicleId, w: Workshop): SkyTune {
  const v = vehicleOf(id);
  return {
    top: v.top * (1 + w.engine * 0.022), power: v.power * (1 + w.gears * 0.07), grip: v.grip * (1 + w.tyres * 0.05), brake: v.brake * (1 + w.brakes * 0.12),
    spring: Math.min(1, v.spring + w.springs * 0.14), nitro: v.nitro * tankSize(w), air: PLAIN.air * v.air,
  };
}
/** How much of every hit the body swallows, 0 to 1. */
export const toughness = (id: VehicleId, w: Workshop) => w.body * 0.08 + (id === "monster" ? 0.15 : 0);
export const tankSize = (w: Workshop) => 1 + w.nitro * 0.16;

/* ----------------------------------------------------------------- dressing up */

export interface Extra { id: string; name: string; price: number; color?: string }
export const WHEELS: readonly Extra[] = [
  { id: "chrome", name: "Chrome", price: 0, color: "#e4e7ec" }, { id: "gold", name: "Gold", price: 500, color: "#f2b632" }, { id: "black", name: "Midnight", price: 700, color: "#2b2733" },
  { id: "red", name: "Racing red", price: 900, color: "#d8232f" }, { id: "neon", name: "Neon", price: 1800, color: "#22d8ff" },
];
export const DECALS: readonly Extra[] = [
  { id: "none", name: "Plain", price: 0 }, { id: "lotus", name: "Lotus", price: 300 }, { id: "stripes", name: "Racing stripes", price: 450 }, { id: "flames", name: "Flames", price: 700 }, { id: "stars", name: "Filmi stars", price: 900 }, { id: "tiger", name: "Tiger", price: 1400 },
];
export const TOPPERS: readonly Extra[] = [
  { id: "none", name: "Nothing", price: 0 }, { id: "marigold", name: "Flower roof", price: 350 }, { id: "speaker", name: "Wedding speakers", price: 600 }, { id: "luggage", name: "Luggage rack", price: 750 }, { id: "feathers", name: "Peacock feathers", price: 1200 }, { id: "dome", name: "Palace dome", price: 2200 },
];
export const LIGHTS: readonly Extra[] = [
  { id: "none", name: "No lights", price: 0 }, { id: "gold", name: "Gold glow", price: 400, color: "#ffb52e" }, { id: "blue", name: "Blue glow", price: 600, color: "#1fb8ff" }, { id: "pink", name: "Pink glow", price: 600, color: "#ff3f9f" }, { id: "green", name: "Green glow", price: 800, color: "#4dff88" },
];
/** Seat covers. "Matching" takes the colour that belongs to the paint. */
export const SEATS: readonly Extra[] = [
  { id: "paint", name: "Matching", price: 0 }, { id: "cream", name: "Cream", price: 200, color: "#f3e3c0" }, { id: "wine", name: "Wine velvet", price: 350, color: "#7a1230" }, { id: "teal", name: "Peacock silk", price: 450, color: "#0f8a86" },
  { id: "saffron", name: "Saffron", price: 450, color: "#f08a1a" }, { id: "night", name: "Black leather", price: 800, color: "#25222b" },
];
export interface Look { wheels: string; decal: string; topper: string; lights: string; seats: string }
export const SHELVES = { wheels: WHEELS, decal: DECALS, topper: TOPPERS, lights: LIGHTS, seats: SEATS } as const;
export const PLAIN_LOOK: Look = { wheels: "chrome", decal: "none", topper: "none", lights: "none", seats: "paint" };
/** How something you own is written in the save. */
export const ownKey = (kind: keyof Look, id: string) => `${kind}:${id}`;
