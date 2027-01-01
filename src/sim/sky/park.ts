/**
 * The open sky park: squares in the air, joined by roads, loops, a spiral tower and one enormous jump. No clock, and no
 * right way round. Small challenges wait at some places, and golden marigolds are hidden where few people look.
 */
import { Pen, type Frame, type Layout } from "./track";
import type { V3 } from "./vec";

export type ParkTaskId = "lap" | "loops" | "mega" | "flip" | "drift" | "planks" | "speed";
export interface ParkTask {
  id: ParkTaskId;
  name: string;
  text: string;
  /** Stand here to start it. */
  at: V3;
  kind: "race" | "jump" | "flip" | "drift" | "speed";
  /** Metres, flips, km/h; for a race the seconds. */
  goal: number;
  /** Where a race ends. */
  to?: V3;
  pay: number;
  xp: number;
}
/** Seconds to do a challenge that is not a race. */
export const TASK_TIME = 45;

export const PARK_TASKS: readonly ParkTask[] = [
  { id: "drift", name: "Sky Drifter", text: "Drift 70 metres in one go", at: [-24, 240, 24], kind: "drift", goal: 70, pay: 60, xp: 70 },
  { id: "lap", name: "Ring Road Rush", text: "Reach the Drum Deck the long way round", at: [0, 241, 62], kind: "race", goal: 48, to: [0, 240, -250], pay: 90, xp: 100 },
  { id: "loops", name: "Loop Alley", text: "Through both loops before the time is up", at: [-62, 240, 0], kind: "race", goal: 20, to: [-360, 245, 160], pay: 90, xp: 100 },
  { id: "flip", name: "Upside Down", text: "Land one flip", at: [430, 262, -30], kind: "flip", goal: 1, pay: 80, xp: 90 },
  { id: "planks", name: "Plank Walk", text: "Cross the planks to the Jump Yard", at: [62, 240, 0], kind: "race", goal: 19, to: [410, 262, -75], pay: 90, xp: 100 },
  { id: "mega", name: "Temple Leap", text: "Fly 190 metres from the Sky Temple", at: [-460, 350, 285], kind: "jump", goal: 190, pay: 140, xp: 160 },
  { id: "speed", name: "Speed of Sound", text: "Reach 200 km/h", at: [22, 240, -232], kind: "speed", goal: 200, pay: 70, xp: 80 },
];

/** Names of the squares, shown when you arrive. */
export const SQUARES: readonly { name: string; p: V3; r: number }[] = [
  { name: "Mela Square", p: [0, 240, 0], r: 48 },
  { name: "Jump Yard", p: [430, 262, -75], r: 56 },
  { name: "Drum Deck", p: [0, 240, -250], r: 44 },
  { name: "Sky Temple", p: [-460, 350, 300], r: 40 },
];

export function drawPark(): Layout {
  const p = new Pen();
  const square = (x: number, y: number, z: number, heading: number, length: number, half: number) => {
    p.set({ rail: "none", paint: "plaza", half }).start(x, y, z, heading, half).straight(length / 2).gate("check").straight(length / 2).flush();
    p.set({ rail: "both", paint: "road", half: 8 });
  };
  // Mela Square, in the middle. Everybody starts here.
  p.set({ rail: "none", paint: "plaza", half: 45 }).start(0, 240, -45, 0, 45).straight(25).gate("start").straight(20).gate("check").straight(45).flush();
  p.set({ rail: "both", paint: "road", half: 8 });
  square(430, 262, -20, 180, 110, 40);
  square(0, 240, -290, 0, 80, 40);
  square(-460, 350, 265, 0, 70, 35);

  // The ring road: Mela Square, Jump Yard, Drum Deck and back.
  p.start(0, 240, 45, 0, 8).coins(6, 0).to(260, 252, 330, 90, { pull: 1.25 }).coins(8, 60, { wave: 4 }).to(430, 262, -20, 180, { pull: 1.15 }).coins(6, 50).flush();
  p.start(430, 262, -130, 180, 8).to(40, 240, -250, 270, { pull: 1.1 }).coins(10, 160, { wave: 4 }).marigold(210, 6.6).flush();
  p.start(0, 240, -210, 0, 8).pad(52, 2).straight(165).coins(8, 90).flush();

  // Loop Alley, the spiral tower and the Sky Temple.
  p.start(-45, 240, 0, 270, 7.5).straight(20).pad(48, 3, 2).straight(40).loop(18).straight(40).pad(54, 3.4, 4).straight(20).loop(25).straight(20)
    .to(-360, 245, 160, 0, { pull: 1.5, half: 7.5 }).gate("check", 16)
    .set({ pace: 30 }).slope(8, 80).bendBy(-630, 60, { bank: 28 }).coins(10, 260, { wave: 3 }).marigold(120, 6.2).slope(0, 80).set({ pace: 0 })
    .to(-425, 350, 300, 270, { pull: 1.3 }).flush();

  // The Temple Leap: down the slope, over the edge, and a very long way through the air.
  p.start(-460, 350, 265, 180, 11).slope(-30, 90).pad(62, 5, 4).straight(70).slope(0, 110).pad(62, 3, 8).slope(30, 90).set({ paint: "arrows" }).straight(20)
    .jump(62, 8, { half: 15, run: 90 }).arcCoins(1, 8).marigold(90, 13).set({ paint: "road" }).slope(0, 110)
    .to(-40, 240, -240, 90, { pull: 1.25, half: 8 }).flush();

  // Planks over nothing, from Mela Square to the Jump Yard.
  p.set({ rail: "none", paint: "wood", half: 4, pace: 30 }).start(45, 240, 0, 90, 4).straight(60).obstacle("hammer", 10, { reach: 7, rate: 1.3 }).coins(6, 40)
    .to(230, 250, -60, 90, { half: 3.4, lean: 0.3 }).marigold(50, 0, 3.4).to(390, 262, -75, 90, { half: 5, lean: 0.3 }).coins(8, 90).flush();
  p.set({ rail: "both", paint: "road", half: 7, pace: 0 });

  // Two big jumps behind the Jump Yard, and the road back.
  p.start(470, 262, -50, 90, 7).pad(48, 2).straight(36).slope(16, 60).set({ paint: "arrows" }).straight(10).jump(48, -4, { half: 10, run: 40 }).arcCoins().set({ paint: "road" }).slope(0, 80).marigold(8, 8.8)
    .bendBy(-90, 50).bendBy(-90, 50).to(470, 262, -108, 270, { half: 7 }).flush();

  // A road that stands up like a wall, round the south side.
  p.start(18, 240, -290, 180, 7).pad(44, 2).straight(30).wall(-180, 70, 70).coins(8, 110).marigold(100, 5.6).to(-40, 240, -276, 90, { pull: 1.2 }).flush();

  // Wooden ramps to play with.
  const kicker = (x: number, y: number, z: number, heading: number, up: number, half: number, size: number) => p.set({ rail: "none", paint: "arrows" }).start(x, y + 0.01, z, heading, half).slope(up, size).straight(3).flush(true);
  kicker(412, 262, -45, 180, 24, 4.5, 24);
  kicker(446, 262, -106, 0, 32, 4.5, 20);
  kicker(430, 262, -66, 180, 16, 6, 30);
  kicker(-22, 240, -28, 0, 20, 4.5, 24);
  kicker(24, 240, 24, 180, 26, 4.5, 22);
  kicker(-20, 240, -268, 0, 20, 4.5, 24);
  p.set({ rail: "both", paint: "road" });

  // Coins on the squares, and a marigold on the temple roof's edge.
  const out = p.done();
  const up = (x: number, y: number, z: number, kind: "coin" | "marigold"): Frame & { kind: typeof kind } => ({ p: [x, y, z], t: [0, 0, 1], n: [0, 1, 0], r: [-1, 0, 0], w: 1, kind });
  for (const s of [0, 2]) {
    const q = [[0, 240, 0], [0, 0, 0], [0, 240, -250]][s]!;
    for (let k = 0; k < 10; k++) out.coins.push(up(q[0]! + Math.cos(k * 0.628) * 30, q[1]! + 1.1, q[2]! + Math.sin(k * 0.628) * 30, "coin"));
  }
  out.coins.push(up(412, 267.5, -63, "marigold"), up(-490, 351.3, 330, "marigold"), up(-41, 241.3, 41, "marigold"));
  return out;
}
