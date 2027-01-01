/** Experience, levels, daily challenges, achievements and the records of this device. No graphics, and no fake players. */
import type { Save } from "./save";
import { CUPS, type CupId } from "./sim/race";
import { STORY_ORDER } from "./sim/rides";
import { LEVELS as SKY_LEVELS, type SkyLevelId } from "./sim/sky/levels";
import { DERBIES } from "./sim/sky/derby";
import { GIANTS } from "./sim/sky/giant";
import { ROOFS } from "./sim/sky/roofs";

/* ------------------------------------------------------------------- levels */

/** Experience needed for the step from one level to the next: 150, 210, 270… */
export const stepXp = (level: number) => 90 + level * 60;
export function levelFrom(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  while (xp >= stepXp(level) && level < 99) xp -= stepXp(level++);
  return { level, into: xp, need: stepXp(level) };
}
/** Adds experience. Returns the new level if one was reached. */
export function gainXp(s: Save, xp: number): number | null {
  const before = levelFrom(s.xp).level;
  s.xp = Math.max(0, Math.round(s.xp + xp));
  const now = levelFrom(s.xp).level;
  return now > before ? now : null;
}

/* ------------------------------------------------------------ what you have done */

/** Everything that is counted. Daily challenges look at today's numbers, achievements at all of them. */
export type Count = "races" | "jumps" | "points" | "drift" | "coins" | "flips" | "perfect" | "rides" | "stunts" | "near" | "jobs" | "escapes";

export interface DailyTask { id: string; text: string; count: Count; goal: number; money: number; xp: number }
const POOL: readonly DailyTask[] = [
  { id: "race", text: "Finish a race", count: "races", goal: 1, money: 60, xp: 60 },
  { id: "jumps", text: "Make 12 jumps", count: "jumps", goal: 12, money: 50, xp: 50 },
  { id: "points", text: "Earn 8,000 stunt points", count: "points", goal: 8000, money: 80, xp: 80 },
  { id: "drift", text: "Drift 400 metres", count: "drift", goal: 400, money: 50, xp: 50 },
  { id: "coins", text: "Collect 30 coins", count: "coins", goal: 30, money: 50, xp: 50 },
  { id: "flips", text: "Land 5 flips or rolls", count: "flips", goal: 5, money: 80, xp: 80 },
  { id: "perfect", text: "Land perfectly 6 times", count: "perfect", goal: 6, money: 60, xp: 60 },
  { id: "rides", text: "Drive 3 passengers", count: "rides", goal: 3, money: 60, xp: 60 },
  { id: "stunts", text: "Finish 2 stunt levels", count: "stunts", goal: 2, money: 80, xp: 80 },
  { id: "jobs", text: "Finish 3 taxi jobs", count: "jobs", goal: 3, money: 70, xp: 70 },
  { id: "escapes", text: "Escape from the police twice", count: "escapes", goal: 2, money: 80, xp: 80 },
  { id: "near", text: "Have 8 close calls", count: "near", goal: 8, money: 50, xp: 50 },
];
/** The player's own calendar day. */
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Three tasks for a day: the same for everybody, different every day. */
export function dailyTasks(day: string): DailyTask[] {
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const left = [...POOL], out: DailyTask[] = [];
  for (let i = 0; i < 3; i++) {
    h = (Math.imul(h ^ (h >>> 15), 2246822519) + 1013904223) >>> 0;
    out.push(left.splice(h % left.length, 1)[0]!);
  }
  return out;
}

export interface Badge { id: string; name: string; text: string; money: number; xp: number; won(s: Save): boolean }
export const BADGES: readonly Badge[] = [
  { id: "first-jump", name: "First Jump", text: "Leave the ground", money: 20, xp: 30, won: (s) => s.total.jumps >= 1 },
  { id: "perfect", name: "Perfect Landing", text: "Land with all three wheels at once", money: 30, xp: 40, won: (s) => s.total.perfect >= 1 },
  { id: "explorer", name: "Sky Explorer", text: "Visit every square in the sky park", money: 100, xp: 120, won: (s) => s.sky.squares.length >= 4 },
  { id: "drifter", name: "Master Drifter", text: "Drift 3 kilometres in total", money: 120, xp: 120, won: (s) => s.total.drift >= 3000 },
  { id: "champion", name: "Stunt Champion", text: "Finish all eight stunt levels", money: 500, xp: 500, won: (s) => SKY_LEVELS.every((l) => s.sky.best[l.id]) },
  { id: "speed", name: "Speed Demon", text: "Drive faster than 220 km/h", money: 80, xp: 80, won: (s) => s.records.speed >= 220 / 3.6 },
  { id: "mega", name: "Mega Jump", text: "Fly 200 metres in one jump", money: 150, xp: 150, won: (s) => s.records.jump >= 200 },
  { id: "flips", name: "Upside Down", text: "Land 50 flips and rolls", money: 200, xp: 200, won: (s) => s.total.flips >= 50 },
  { id: "combo", name: "Combo King", text: "Bank 10,000 points in one combo", money: 150, xp: 150, won: (s) => s.records.combo >= 10000 },
  { id: "gold", name: "All That Glitters", text: "Win a gold medal in every stunt level", money: 800, xp: 800, won: (s) => SKY_LEVELS.every((l) => s.sky.best[l.id]?.medal === 3) },
  { id: "roofs", name: "Roof Runner", text: "Finish all three rooftop races", money: 200, xp: 200, won: (s) => ROOFS.every((l) => s.sky.best[l.id]) },
  { id: "giant", name: "Big Wheels", text: "Finish all giant rickshaw challenges", money: 250, xp: 250, won: (s) => GIANTS.every((l) => s.sky.best[l.id]) },
  { id: "derby", name: "Derby Champion", text: "Win every destruction derby", money: 300, xp: 300, won: (s) => DERBIES.every((l) => s.sky.best[l.id]?.medal === 3) },
  { id: "escape", name: "Gone Like the Wind", text: "Get away from the police", money: 60, xp: 80, won: (s) => s.chase.escapes >= 1 },
  { id: "wanted", name: "Most Wanted", text: "Solve all five police cases by running", money: 300, xp: 300, won: (s) => Object.keys(s.chase.best).length >= 5 },
  { id: "delivery", name: "Perfect Delivery", text: "Finish a taxi job with three stars", money: 60, xp: 80, won: (s) => s.taxi.perfect >= 1 },
  { id: "company", name: "Memory Cabs", text: "Build the biggest taxi company", money: 500, xp: 400, won: (s) => s.taxi.level >= 6 },
  { id: "traveller", name: "Bharat Darshan", text: "Visit all twelve districts", money: 250, xp: 300, won: (s) => s.places.length >= 12 },
  { id: "online", name: "Good Company", text: "Finish a race against real people", money: 80, xp: 100, won: (s) => s.online.races >= 1 },
  { id: "online-win", name: "Talk of the Town", text: "Win 5 online races", money: 250, xp: 250, won: (s) => s.online.wins >= 5 },
  { id: "flowers", name: "Flower Seller", text: "Find 10 golden marigolds", money: 200, xp: 200, won: (s) => s.sky.flowers.length >= 10 },
  { id: "cups", name: "Cup Collector", text: "Win all three racing cups", money: 300, xp: 300, won: (s) => CUPS.every((c) => s.cups[c.id] === 1) },
  { id: "stories", name: "Keeper of Memories", text: "Help all ten passengers", money: 300, xp: 300, won: (s) => STORY_ORDER.every((id) => s.done.includes(id)) },
];

export type Prize = { kind: "badge" | "daily" | "level"; name: string; text: string; money: number; xp: number };

/** Look at everything that could have been won, pay for it, and say what is new. */
export function settle(s: Save, day = dayOf()): Prize[] {
  const out: Prize[] = [];
  today(s, day);
  for (const t of dailyTasks(day)) {
    if (s.daily.paid.includes(t.id) || (s.daily.counts[t.count] ?? 0) < t.goal) continue;
    s.daily.paid.push(t.id);
    out.push({ kind: "daily", name: "Daily challenge", text: t.text, money: t.money, xp: t.xp });
  }
  for (const b of BADGES) {
    if (s.badges.includes(b.id) || !b.won(s)) continue;
    s.badges.push(b.id);
    out.push({ kind: "badge", name: b.name, text: b.text, money: b.money, xp: b.xp });
  }
  for (const p of out) {
    s.money += p.money;
    const up = gainXp(s, p.xp);
    if (up) out.push(levelPrize(s, up));
  }
  return out;
}
export function levelPrize(s: Save, level: number): Prize {
  const money = 25 + level * 10;
  s.money += money;
  return { kind: "level", name: `Level ${level}`, text: "You are getting better and better", money, xp: 0 };
}
/** A new day starts with empty counters. */
export function today(s: Save, day = dayOf()) {
  if (s.daily.day !== day) s.daily = { day, counts: {}, paid: [], city: [] };
}
export function count(s: Save, what: Count, n: number, day = dayOf()) {
  if (!(n > 0)) return;
  today(s, day);
  s.total[what] += n;
  s.daily.counts[what] = (s.daily.counts[what] ?? 0) + n;
}

/* ------------------------------------------------------------------ records */

export interface Row { value: number; /** Day it happened. */ on: string }
/**
 * One list of records. The game only talks to this interface, so an online list can take the place of the local one later:
 * give `board` another implementation that asks a server.
 */
export interface Board {
  /** Best first. */
  top(list: string): readonly Row[];
  /** Returns the place (from 1), or null if it was not good enough. */
  add(list: string, value: number, least: boolean): number | null;
}
const KEEP = 5;
/** Records kept in the save on this device. */
export function localBoard(s: Save, day = dayOf): Board {
  return {
    top: (list) => s.boards[list] ?? [],
    add(list, value, least) {
      const row: Row = { value: Math.round(value * 100) / 100, on: day() };
      const all = [...(s.boards[list] ?? []), row].sort((a, b) => (least ? a.value - b.value : b.value - a.value)).slice(0, KEEP);
      s.boards[list] = all;
      const place = all.indexOf(row) + 1;
      return place || null;
    },
  };
}
export const LIST = {
  race: (id: CupId) => `race:${id}`,
  time: (id: SkyLevelId) => `sky-time:${id}`,
  score: (id: SkyLevelId) => `sky-score:${id}`,
  combo: "combo",
  park: "park",
};
/** All best stunt scores together. */
export const totalScore = (s: Save) => SKY_LEVELS.reduce((n, l) => n + (s.sky.best[l.id]?.score ?? 0), 0);
