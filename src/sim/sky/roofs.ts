/** Rooftop races: from house to house over planks, cranes and gaps, against rivals. Same pen and same robot test as the sky. */
import type { SkyLevel } from "./levels";
import { Pen } from "./track";
import type { V3 } from "./vec";

/** A flat roof, ready for a jump at its end. */
const roof = (p: Pen, length: number, half: number) => p.set({ rail: "none", paint: "roof", half }).straight(length, { half });
/** Run-up, small ramp, and the next roof where a jump at this speed comes down. */
function leap(p: Pen, speed: number, down: number, o: { up?: number; half?: number; run?: number } = {}) {
  p.straight(18, { half: p.half }).set({ paint: "arrows" }).pad(speed, 1.6, 1).straight(12, { half: p.half }).slope(o.up ?? 9, 40).straight(4).set({ paint: "roof" })
    .jump(speed, down, { half: o.half ?? 12.5, run: o.run ?? 34, tilt: 0, paint: "roof" }).arcCoins(2, 7);
  return p.set({ paint: "roof" });
}
/** Two planks between roofs. */
const plank = (p: Pen, length: number, half = 3) => p.set({ paint: "wood", pace: 27 }).straight(length, { half }).set({ paint: "roof", pace: 0 });
/** A platform that slides across the gap in front of the pen; the road goes on behind it. */
function ferry(p: Pen, gap: number, by: V3, rate: number, phase = 0) {
  const d = gap / 2, [x, y, z] = p.p, h = p.heading, a = (h * Math.PI) / 180;
  p.flush();
  p.set({ rail: "none", paint: "wood" }).start(x + Math.sin(a) * 1.2, y, z + Math.cos(a) * 1.2, h, 6.5).straight(gap - 2.4).flush(false, { move: { by, rate, phase } });
  return p.set({ paint: "roof" }).start(x + Math.sin(a) * d * 2, y, z + Math.cos(a) * d * 2, h, 11);
}

export const ROOFS: readonly SkyLevel[] = [
  {
    id: "bazaar-roofs", name: "Bazaar Roofs", about: "Flat roofs, washing lines and short jumps. Three neighbours race along.", hard: 2, light: "day", times: [25, 30, 39], pay: 140, xp: 150, rivals: 3,
    draw: () => {
      const p = new Pen().set({ half: 12, rail: "none", paint: "roof" }).start(-170, 145, 330, 90, 12);
      roof(p, 60, 12).gate("start", 34).coins(5, 20);
      leap(p, 34, 3);
      roof(p, 10, 11).bendBy(-45, 34, { bank: 0 }).gate("check", 6);
      plank(p, 34).coins(6, 30);
      roof(p, 26, 11);
      leap(p, 36, 5);
      p.bendBy(90, 34, { bank: 0 }).gate("check", 6).coins(5, 30);
      leap(p, 38, -1, { up: 17 });
      p.marigold(6, 9.4);
      plank(p, 40, 2.8).obstacle("hammer", 18, { reach: 7, rate: 1.3 });
      roof(p, 26, 11).bendBy(60, 34, { bank: 0 }).gate("check", 6);
      leap(p, 38, 6);
      leap(p, 38, 6, { run: 40 });
      return p.gate("finish", 4).straight(40, { half: 13 }).done();
    },
  },
  {
    id: "crane-site", name: "Crane Site", about: "Half-built towers, swinging loads and platforms that do not stand still.", hard: 3, light: "gold", times: [23, 26, 35], pay: 220, xp: 230, rivals: 3,
    draw: () => {
      const p = new Pen().set({ half: 11, rail: "none", paint: "roof" }).start(-230, 135, 420, 90, 11);
      roof(p, 60, 11).gate("start", 34).coins(5, 20);
      leap(p, 38, 4);
      plank(p, 30, 2.8).obstacle("hammer", 12, { reach: 7, rate: 1.5 });
      roof(p, 20, 11).gate("check", 6);
      ferry(p, 26, [0, 0, 3.2], 0.9);
      roof(p, 40, 11).obstacle("slider", 14, { reach: 7, rate: 1.1 }).bendBy(-90, 34, { bank: 0 }).gate("check", 6);
      leap(p, 40, 8, { up: 12 });
      p.coins(5, 26, { wave: 4 });
      ferry(p, 24, [3, 0, 0], 1.1, 1);
      roof(p, 30, 11).bendBy(-70, 34, { bank: 0 }).gate("check", 8).marigold(20, -9.6);
      plank(p, 46, 2.6).coins(7, 40).obstacle("hammer", 20, { reach: 7, rate: 1.7, phase: 2 });
      roof(p, 24, 11);
      leap(p, 44, 2, { up: 15, run: 44 });
      return p.gate("finish", 4).straight(40, { half: 13 }).done();
    },
  },
  {
    id: "skyline", name: "Skyline Sprint", about: "Midnight over the tallest towers. Long gaps, narrow planks, fast rivals.", hard: 4, light: "night", times: [28, 33, 44], pay: 340, xp: 340, rivals: 4,
    draw: () => {
      const p = new Pen().set({ half: 11, rail: "none", paint: "roof" }).start(-260, 185, 300, 70, 11);
      roof(p, 60, 11).gate("start", 34).coins(5, 20);
      leap(p, 44, 8, { up: 12 });
      p.bendBy(-50, 34, { bank: 0 }).gate("check", 6);
      plank(p, 50, 2.5).coins(7, 44);
      roof(p, 24, 11);
      leap(p, 48, 14, { up: 14, run: 44 });
      p.gate("check", 2).bendBy(100, 34, { bank: 0 });
      ferry(p, 26, [2.6, 0, 2.6], 1.2);
      roof(p, 40, 11).gate("check", 20).marigold(8, 9.6);
      leap(p, 50, -6, { up: 20, run: 50 });
      plank(p, 44, 2.5).obstacle("hammer", 24, { reach: 7, rate: 1.8 }).obstacle("slider", 8, { reach: 1.4, rate: 1.4, r: 0.8 });
      roof(p, 26, 11).gate("check", 6).bendBy(60, 34, { bank: 0 });
      leap(p, 52, 20, { up: 16, run: 60, half: 12 });
      return p.gate("finish", 6).straight(44, { half: 13 }).done();
    },
  },
];
