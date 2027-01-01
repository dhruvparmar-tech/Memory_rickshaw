/**
 * Eight stunt levels and the open sky park. Each is drawn with the pen from track.ts. `npm test` sends a robot over every
 * metre with the real physics, so nothing here can be impossible to drive.
 */
import { DERBIES } from "./derby";
import { GIANTS } from "./giant";
import { ROOFS } from "./roofs";
import { Pen, type Layout } from "./track";

export type SkyLevelId = "highway" | "ramp" | "spiral" | "bridge" | "drop" | "loop" | "neon" | "final" | RoofId | GiantId | DerbyId;
export type DerbyId = "derby-mela" | "derby-scrap" | "derby-fort";
export type RoofId = "bazaar-roofs" | "crane-site" | "skyline";
export type GiantId = "giant-town" | "giant-smash" | "giant-leap" | "giant-maze";
export type SkyLight = "day" | "gold" | "dusk" | "night";
export interface SkyLevel {
  id: SkyLevelId;
  name: string;
  about: string;
  /** 1 to 5. */
  hard: number;
  light: SkyLight;
  /** Seconds for a gold, silver and bronze medal. */
  times: readonly [number, number, number];
  /** Money and experience for the first finish; later finishes pay a third. */
  pay: number;
  xp: number;
  /** How many rivals race against you. */
  rivals?: number;
  /** The rickshaw is this many times bigger. */
  size?: number;
  /** Knock over so many small things to finish; there are no gates then. */
  smash?: number;
  /** Destruction derby against so many. The medal is for the place, and `limit` is the length of the round. */
  derby?: number;
  /** Seconds until the level is lost. */
  limit?: number;
  draw(): Layout;
}

export const LEVELS: readonly SkyLevel[] = [
  {
    id: "highway", name: "Sky Highway", about: "Wide roads, easy ramps and your first jumps over the city.", hard: 1, light: "day", times: [41, 47, 63], pay: 100, xp: 120,
    draw: () => new Pen().set({ half: 8 }).start(-420, 235, -230, 90)
      .straight(70).gate("start", 50).coins(8, 30, { wave: 3 })
      .bendBy(-35, 150).straight(60).coins(6, 40)
      .gate("check", 20).pad(44, 2, 4)
      .straight(50).slope(13, 70).set({ paint: "arrows" }).straight(10).jump(44, 4, { half: 9 }).arcCoins().set({ paint: "road" })
      .slope(0, 90).bendBy(75, 130).coins(8, 90, { wave: 3.5 }).straight(40).gate("check", 20)
      .slope(7, 90).straight(70).slope(-6, 90).straight(60).slope(0, 90)
      .marigold(20, -6.3)
      .bendBy(80, 110).straight(30).pad(46, 2.2, 10).gate("check", 24)
      .straight(50).slope(16, 70).set({ paint: "arrows" }).straight(12).jump(46, 8, { half: 9 }).arcCoins().set({ paint: "road" })
      .slope(0, 90).bendBy(-70, 120).coins(8, 80, { wave: 4 }).straight(60).gate("check", 20)
      .slope(-8, 90).straight(80).slope(0, 90).bendBy(-50, 120, { half: 9 })
      .straight(40).set({ half: 12 }).gate("finish", 4).straight(70, { half: 14 }).done(),
  },
  {
    id: "ramp", name: "Mega Ramp", about: "One enormous ramp. Fly across the whole city and land on your wheels.", hard: 2, light: "gold", times: [39, 46, 61], pay: 150, xp: 160,
    draw: () => new Pen().set({ half: 9 }).start(-110, 370, 60, 90)
      .straight(60).gate("start", 40).coins(6, 20)
      .slope(-24, 110).straight(90).coins(8, 80, { wave: 4 }).slope(0, 110).gate("check", 10)
      .pad(50, 2.2, 2).straight(40).slope(18, 80).set({ paint: "arrows" }).straight(14)
      .jump(50, 10, { half: 11 }).arcCoins().set({ paint: "road" }).slope(0, 100)
      .straight(50).bendBy(-90, 90).bendBy(-90, 90).straight(50).gate("check", 20).coins(8, 60)
      .slope(14, 110).straight(70).slope(0, 110).marigold(40, 7.2)
      .straight(50).slope(-30, 120).pad(62, 5, 4).straight(110).slope(0, 130).pad(64, 4, 20).straight(20)
      .slope(32, 110).set({ paint: "arrows" }).straight(26)
      .jump(64, 20, { half: 15, run: 130 }).arcCoins(1, 8).set({ paint: "road" })
      .slope(0, 130).straight(30).gate("finish", 4).straight(80, { half: 16 }).done(),
  },
  {
    id: "spiral", name: "Death Spiral", about: "Round and round, up and down. Too fast and you fly out, too slow and you slide.", hard: 2, light: "day", times: [79, 92, 123], pay: 180, xp: 190,
    draw: () => new Pen().set({ half: 7.5 }).start(-80, 260, -330, 0)
      .straight(70).gate("start", 50).coins(6, 40)
      .slope(7, 90).set({ pace: 31 }).bendBy(720, 58, { bank: 30 }).gate("check", 10).coins(10, 180, { wave: 3 })
      .set({ pace: 0 }).slope(0, 90).straight(50).pad(46, 1.8, 20).slope(14, 80).set({ paint: "arrows" }).straight(10)
      .jump(46, 6, { half: 9 }).arcCoins().set({ paint: "road" }).slope(0, 90).straight(40).gate("check", 10)
      .set({ half: 7, pace: 29 }).slope(-9, 90).bendBy(-900, 50, { bank: 34 }).marigold(300, -5.8).coins(10, 220, { wave: 3 }).gate("check", 20)
      .slope(0, 90).set({ pace: 0 }).straight(60)
      .wall(150, 62, 62).straight(50).gate("check", 10)
      .set({ rail: "none", pace: 27 }).slope(6, 90).bendBy(400, 52, { bank: 26 }).slope(0, 90).set({ rail: "both", pace: 0 })
      .straight(40).gate("finish", 4).straight(60, { half: 14 }).done(),
  },
  {
    id: "bridge", name: "Impossible Bridge", about: "Narrow planks, no barriers, and heavy drums that swing across.", hard: 3, light: "gold", times: [50, 58, 77], pay: 220, xp: 230,
    draw: () => new Pen().set({ half: 7 }).start(-380, 215, 330, 90)
      .straight(60).gate("start", 40)
      .set({ half: 3.4, rail: "none", paint: "wood", pace: 30 }).straight(90, { half: 3.4 }).coins(9, 70)
      .bendBy(35, 90, { bank: 4 }).straight(40).bendBy(-35, 90, { bank: 4 }).straight(30)
      .set({ half: 7, rail: "both", paint: "road", pace: 0 }).straight(40, { half: 7 }).gate("check", 20)
      .pad(42, 1.6, 6).straight(30).slope(10, 70).set({ paint: "arrows" }).straight(8).jump(42, 2, { half: 6 }).arcCoins().set({ paint: "road" }).slope(0, 90)
      .set({ half: 4, rail: "none", paint: "wood", pace: 24 }).straight(50, { half: 4 }).obstacle("hammer", 10, { reach: 7, rate: 1.5 })
      .straight(46).obstacle("hammer", 10, { reach: 7, rate: 1.5, phase: 1.6 }).coins(8, 40).straight(46).obstacle("hammer", 10, { reach: 7, rate: 1.7, phase: 3 })
      .straight(20).set({ half: 7, rail: "both", paint: "road", pace: 0 }).straight(40, { half: 7 }).gate("check", 20)
      .bendBy(-100, 70).straight(30)
      .set({ half: 3, rail: "none", paint: "wood", pace: 24 }).straight(60, { half: 3 }).bendBy(50, 60, { bank: 3 }).bendBy(-50, 60, { bank: 3 }).marigold(30, 0, 3.2).straight(50).coins(8, 45)
      .set({ half: 6.5, rail: "both", paint: "road", pace: 0 }).straight(40, { half: 6.5 }).gate("check", 20)
      .pad(44, 1.6, 6).straight(30).slope(12, 70).set({ paint: "arrows" }).straight(8).jump(44, 0, { half: 5, run: 50 }).arcCoins().set({ paint: "road" }).slope(0, 90)
      .straight(30).pad(44, 1.6, 20).slope(12, 70).set({ paint: "arrows" }).straight(8).jump(44, 0, { half: 5, run: 50 }).arcCoins().set({ paint: "road" }).slope(0, 90)
      .set({ half: 3.2, rail: "none", paint: "wood", pace: 24 }).straight(70, { half: 3.2 }).obstacle("slider", 20, { reach: 1.9, rate: 1.2, r: 0.9 }).straight(40)
      .set({ rail: "both", paint: "road", pace: 0 }).straight(30, { half: 12 }).gate("finish", 4).straight(60, { half: 14 }).done(),
  },
  {
    id: "drop", name: "City Drop", about: "Jump from platform to platform, always further down towards the roofs.", hard: 3, light: "dusk", times: [49, 58, 76], pay: 260, xp: 270,
    draw: () => {
      const p = new Pen().set({ half: 9 }).start(-330, 430, -190, 0).straight(60).gate("start", 40).coins(6, 20);
      const hop = (turn: number, speed: number, down: number, up: number, half: number) => p
        .pad(speed, 1.8, 2).straight(24).slope(up, 60).set({ paint: "arrows" }).straight(8).jump(speed, down, { half, run: 44 }).arcCoins().set({ paint: "road" })
        .slope(0, 80).gate("check", 8).bendBy(turn, 80).straight(16);
      hop(-50, 44, 34, 8, 10);
      hop(-60, 46, 30, 12, 10);
      p.marigold(60, 7.6);
      hop(-45, 48, 42, 10, 9);
      hop(-62, 48, 30, 15, 9);
      hop(-48, 50, 46, 6, 9);
      p.marigold(70, -7.4);
      hop(-64, 48, 30, 16, 8);
      return p.pad(54, 2, 2).straight(24).slope(20, 70).set({ paint: "arrows" }).straight(12).jump(54, 34, { half: 13, run: 80 }).arcCoins().set({ paint: "road" })
        .slope(0, 100).straight(20).gate("finish", 4).straight(70, { half: 15 }).done();
    },
  },
  {
    id: "loop", name: "Extreme Loop", about: "Hit the loops at full speed, or gravity wins.", hard: 4, light: "day", times: [42, 48, 64], pay: 320, xp: 320,
    draw: () => new Pen().set({ half: 7 }).start(-150, 220, 60, 90)
      .straight(70).gate("start", 50).coins(6, 30)
      .pad(46, 2.6, 4).straight(40).loop(17).coins(8, 90, { gap: 7 }).straight(50).gate("check", 14)
      .bendBy(-90, 90).straight(40).pad(48, 3, 10).straight(30).loop(20).straight(14).pad(48, 3, 4).straight(14).loop(20).straight(50).gate("check", 14)
      .wall(-140, 64, 66).straight(40).coins(8, 40, { wave: 4 }).gate("check", 10)
      .pad(50, 3, 2).straight(36).loop(26).straight(24).pad(48, 2, 4).straight(20).slope(14, 70).set({ paint: "arrows" }).straight(10)
      .jump(48, 8, { half: 9, run: 70 }).arcCoins().set({ paint: "road" }).slope(0, 90).marigold(14, 7.6)
      .gate("check", 8).bendBy(-70, 90).straight(40).pad(54, 3.4, 10).straight(40).loop(32, 20).straight(60)
      .gate("finish", 4).straight(80, { half: 15 }).done(),
  },
  {
    id: "neon", name: "Neon Rush", about: "Night. Follow the glowing road between turning bars and sliding blocks.", hard: 4, light: "night", times: [58, 67, 89], pay: 380, xp: 380,
    draw: () => new Pen().set({ half: 7.5 }).start(-260, 250, 330, 130)
      .straight(70).gate("start", 50).coins(6, 30)
      .bendBy(60, 100).straight(50).obstacle("slider", 20, { reach: 4.6, rate: 1.1 }).straight(40).obstacle("slider", 10, { reach: 4.6, rate: 1.3, phase: 2 }).coins(8, 50, { wave: 4 })
      .straight(30).gate("check", 10).pad(46, 1.8, 2).straight(40).slope(14, 70).set({ paint: "arrows" }).straight(10).jump(46, 4, { half: 9 }).arcCoins().set({ paint: "road" }).slope(0, 90)
      .set({ half: 7.5 }).wall(-180, 60, 70).straight(50).gate("check", 10)
      .straight(40, { half: 9 }).obstacle("spinner", 10, { reach: 5.5, rate: 1.1 }).straight(56).obstacle("spinner", 10, { reach: 5.5, rate: -1.3, phase: 1 }).coins(8, 50, { u: 7.2 }).straight(50).obstacle("spinner", 10, { reach: 5.5, rate: 1.5 })
      .straight(40, { half: 7 }).gate("check", 14).pad(50, 3, 2).straight(40).loop(22).straight(40)
      .set({ pace: 30 }).slope(-9, 90).bendBy(450, 54, { bank: 32 }).marigold(160, 6).slope(0, 90).set({ pace: 0 }).straight(40).gate("check", 10)
      .obstacle("hammer", -0, { reach: 7, rate: 1.6 }).straight(44).obstacle("hammer", 6, { reach: 7, rate: 1.6, phase: 1.5 }).straight(40)
      .pad(52, 2.2, 4).straight(40).slope(18, 70).set({ paint: "arrows" }).straight(12).jump(52, 10, { half: 11, run: 70 }).arcCoins().set({ paint: "road" }).slope(0, 100)
      .straight(30).gate("finish", 4).straight(70, { half: 15 }).done(),
  },
  {
    id: "final", name: "Final Mega Stunt", about: "Everything at once, over the whole sky. Only for the best drivers in the city.", hard: 5, light: "dusk", times: [88, 103, 137], pay: 700, xp: 700,
    draw: () => new Pen().set({ half: 8 }).start(-180, 400, -720, 75)
      .straight(70).gate("start", 50).coins(6, 30)
      .slope(-16, 100).straight(60).slope(0, 110).pad(50, 3, 6).straight(30).loop(22).straight(50).gate("check", 14)
      .pad(50, 2, 4).straight(30).slope(18, 70).set({ paint: "arrows" }).straight(12).jump(50, 24, { half: 10, run: 60 }).arcCoins().set({ paint: "road" }).slope(0, 90).gate("check", 8)
      .set({ half: 7, pace: 30 }).bendBy(60, 90).slope(-8, 90).bendBy(540, 54, { bank: 33 }).slope(0, 90).set({ pace: 0 }).straight(40).gate("check", 14).coins(8, 40)
      .set({ half: 3.6, rail: "none", paint: "wood", pace: 26 }).straight(70, { half: 3.6 }).obstacle("hammer", 20, { reach: 7, rate: 1.6 }).bendBy(-40, 70, { bank: 3 }).straight(50).marigold(20, 0, 3.4)
      .set({ half: 7, rail: "both", paint: "road", pace: 0 }).straight(40, { half: 7 }).gate("check", 16)
      .wall(-160, 62, 70).straight(40).gate("check", 10)
      .pad(52, 3, 2).straight(40).loop(24).straight(14).pad(52, 3, 4).straight(14).loop(24).straight(50).gate("check", 14)
      .straight(40, { half: 9 }).obstacle("spinner", 10, { reach: 5.5, rate: 1.4 }).straight(54).obstacle("spinner", 10, { reach: 5.5, rate: -1.6 }).straight(40, { half: 8 }).gate("check", 16)
      .pad(52, 2, 4).straight(30).slope(10, 70).set({ paint: "arrows" }).straight(8).jump(52, 30, { half: 10, run: 50 }).arcCoins().set({ paint: "road" }).slope(0, 90)
      .gate("check", 8).bendBy(80, 100).straight(60).slope(16, 110).straight(90).slope(0, 110).straight(40).gate("check", 20).coins(8, 60)
      .slope(-30, 120).pad(64, 5, 4).straight(110).slope(0, 130).pad(66, 4, 20).straight(20).slope(33, 110).set({ paint: "arrows" }).straight(26)
      .jump(66, 30, { half: 16, run: 140 }).arcCoins(1, 8).set({ paint: "road" }).slope(0, 130).marigold(20, 13)
      .straight(30).gate("finish", 4).straight(90, { half: 17 }).done(),
  },
];
/** Every list of levels, for saves and records. */
export const ALL_LEVELS: readonly SkyLevel[] = [...LEVELS, ...ROOFS, ...GIANTS, ...DERBIES];
export const listOf = (id: string): readonly SkyLevel[] => [LEVELS, ROOFS, GIANTS, DERBIES].find((l) => l.some((q) => q.id === id)) ?? LEVELS;
export const levelOf = (id: SkyLevelId) => ALL_LEVELS.find((l) => l.id === id)!;
/** A level opens when the one before it is finished. */
export const levelOpen = (id: SkyLevelId, done: readonly string[]) => {
  const list = listOf(id), i = list.findIndex((l) => l.id === id);
  return i === 0 || done.includes(list[i - 1]!.id);
};
export const medalFor = (l: SkyLevel, time: number): 0 | 1 | 2 | 3 => (time <= l.times[0] ? 3 : time <= l.times[1] ? 2 : time <= l.times[2] ? 1 : 0);
