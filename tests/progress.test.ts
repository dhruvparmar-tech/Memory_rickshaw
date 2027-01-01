import { beforeEach, describe, expect, it, vi } from "vitest";
import { BADGES, count, dailyTasks, gainXp, levelFrom, LIST, localBoard, settle, stepXp } from "../src/progress";
import { BACKUP, load, PAINTS, store, VERSION, wipe } from "../src/save";
import { LEVELS as PART_LEVELS, PARTS, Race, CUPS, raceRules } from "../src/sim/race";
import { createPlan } from "../src/sim/plan";
import { Rickshaw, STEP, STREET } from "../src/sim/rickshaw";
import { cityCoins } from "../src/sim/coins";
import { ALL_LEVELS } from "../src/sim/sky/levels";
import { World } from "../src/sim/world";
import { raceTune, SHELVES, skyTune, toughness, VEHICLES } from "../src/vehicles";

const KEY = "memory-rickshaw:save";
let disk: Map<string, string>;
beforeEach(() => {
  disk = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
});
/** Exactly what the game wrote before version 2. */
const OLD = { money: 1234, done: ["dadi", "captain"], stars: { dadi: 3, captain: 2 }, fares: 7, paint: "bombay", horn: "bulb", owned: ["classic", "city", "bombay", "bulb"], quality: "medium", tune: { engine: 2, gears: 1, tyres: 0 }, cups: { chowk: 2 }, races: 4 };

describe("saves", () => {
  it("an old save keeps everything, gets the new parts, and is put aside first", () => {
    const text = JSON.stringify(OLD);
    disk.set(KEY, text);
    const s = load();
    for (const k of ["money", "done", "stars", "fares", "paint", "horn", "owned", "quality", "cups", "races"] as const) expect(s[k], k).toEqual(OLD[k]);
    expect(s.tune).toMatchObject(OLD.tune);
    expect(s.tune.nitro).toBe(0);
    expect(s.version).toBe(VERSION);
    expect(s.vehicle).toBe("classic");
    expect(s.xp).toBeGreaterThan(200);
    expect(disk.get(BACKUP)).toBe(text);
    // The experience for old deeds is paid once, not at every visit.
    store(s);
    expect(load()).toEqual(s);
  });
  it("damaged and strange saves never stop the game", () => {
    for (const text of ["{", "null", "7", "[]", '"x"', "{}", JSON.stringify({ money: -5, done: 3, owned: "x", tune: [], sky: 4, look: { wheels: "gold", decal: 9 }, records: null, daily: [], boards: { a: [1, { value: "x" }] }, settings: { sound: 9, music: "loud", camera: 1, distance: 7 }, vehicles: ["monster", "tank"], vehicle: "tank", xp: "lots", version: 99 })]) {
      disk.clear();
      disk.set(KEY, text);
      const s = load();
      expect(s.money).toBe(0);
      expect(s.vehicle).toBe("classic");
      expect(s.look.wheels).toBe("chrome");
      expect(s.settings.sound).toBeLessThanOrEqual(1);
      expect(s.boards.a ?? []).toEqual([]);
      expect(Number.isFinite(s.xp)).toBe(true);
      settle(s);
      if (text === "{") expect(disk.get(BACKUP)).toBe("{");
    }
  });
  it("a save from 2.0 keeps its look and gets seats, places and the online part", () => {
    disk.set(KEY, JSON.stringify({ ...OLD, version: 2, xp: 900, owned: [...OLD.owned, "wheels:gold"], look: { wheels: "gold", decal: "none", topper: "none", lights: "none" } }));
    const s = load();
    expect([s.money, s.xp, s.look.wheels, s.look.seats, s.last]).toEqual([1234, 900, "gold", "paint", ""]);
    expect(s.places).toEqual([]);
    expect(s.online).toEqual({ name: "", races: 0, wins: 0, paid: [] });
    Object.assign(s, { last: "sky:highway", places: ["village"], online: { name: "Rani", races: 2, wins: 1, paid: ["m1"] } });
    s.owned.push("seats:teal");
    s.look.seats = "teal";
    store(s);
    expect(load()).toEqual(s);
    // A seat nobody paid for does not appear.
    disk.set(KEY, JSON.stringify({ ...s, owned: [], look: { ...s.look, seats: "night" }, online: 5, last: 7, places: "all" }));
    const odd = load();
    expect([odd.look.seats, odd.last, odd.places, odd.online.races]).toEqual(["paint", "", [], 0]);
  });
  it("a new story keeps the settings", () => {
    const s = load();
    s.settings.camera = "first";
    expect(wipe(s.settings).settings.camera).toBe("first");
    expect(load().settings.camera).toBe("first");
  });
});

describe("progress", () => {
  it("levels need more and more experience", () => {
    expect(levelFrom(0)).toEqual({ level: 1, into: 0, need: stepXp(1) });
    const s = load();
    expect(gainXp(s, stepXp(1) - 1)).toBeNull();
    expect(gainXp(s, 1)).toBe(2);
    expect(levelFrom(1e9).level).toBe(99);
  });
  it("three different challenges a day, the same all day, paid once, and new ones tomorrow", () => {
    const a = dailyTasks("2027-01-01");
    expect(new Set(a.map((t) => t.id)).size).toBe(3);
    expect(dailyTasks("2027-01-01")).toEqual(a);
    expect(new Set(Array.from({ length: 30 }, (_, i) => dailyTasks(`2027-02-${i}`).map((t) => t.id).join())).size).toBeGreaterThan(10);
    const s = load(), day = "2027-01-01";
    for (const t of a) count(s, t.count, t.goal, day);
    const won = settle(s, day).filter((p) => p.kind === "daily");
    expect(won).toHaveLength(3);
    expect(settle(s, day).filter((p) => p.kind === "daily")).toHaveLength(0);
    settle(s, "2027-01-02");
    expect(s.daily.paid).toEqual([]);
  });
  it("achievements can be won and are paid once", () => {
    const s = load();
    expect(settle(s)).toEqual([]);
    for (const l of ALL_LEVELS) s.sky.best[l.id] = { time: 1, score: 1, medal: 3 };
    Object.assign(s.records, { speed: 70, jump: 250, combo: 20000 });
    for (const k of Object.keys(s.total) as (keyof typeof s.total)[]) s.total[k] = 99999;
    s.sky.squares = ["a", "b", "c", "d"];
    s.sky.flowers = Array.from({ length: 10 }, (_, i) => `x:${i}`);
    s.cups = { chowk: 1, lake: 1, memory: 1 };
    s.chase = { best: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }, escapes: 3 };
    s.places = Array.from({ length: 12 }, (_, i) => `p${i}`);
    s.online = { name: "", races: 9, wins: 9, paid: [] };
    s.taxi = { level: 6, jobs: 9, earned: 9, perfect: 1 };
    s.done = ["dadi", "captain", "chintu", "gulabo", "pemba", "zoya", "devaki", "rosie", "meera", "baba"];
    settle(s);
    expect(s.badges.sort()).toEqual(BADGES.map((b) => b.id).sort());
    const money = s.money;
    settle(s);
    expect(s.money).toBe(money);
  });
  it("records keep the best five, in the right direction", () => {
    const b = localBoard(load(), () => "2027-01-01");
    for (const t of [50, 40, 60, 30, 70, 20]) b.add(LIST.time("loop"), t, true);
    expect(b.top(LIST.time("loop")).map((r) => r.value)).toEqual([20, 30, 40, 50, 60]);
    expect(b.add(LIST.time("loop"), 99, true)).toBeNull();
    expect(b.add(LIST.combo, 10, false)).toBe(1);
    expect(b.add(LIST.combo, 20, false)).toBe(1);
  });
});

const stock = { engine: 0, gears: 0, tyres: 0, brakes: 0, springs: 0, nitro: 0, body: 0 };
describe("garage", () => {
  it("every part changes something, in races or in the sky", () => {
    for (const p of PARTS) {
      const w = { ...stock, [p.id]: PART_LEVELS };
      expect(JSON.stringify([raceTune("classic", w), skyTune("classic", w), toughness("classic", w)]), p.id).not.toBe(JSON.stringify([raceTune("classic", stock), skyTune("classic", stock), toughness("classic", stock)]));
    }
  });
  it("the classic without parts is exactly the ordinary rickshaw, and every vehicle is different", () => {
    expect(raceTune("classic", stock)).toEqual({ top: 1, power: 1, grip: 1, brake: 1, spring: 0 });
    expect(new Set(VEHICLES.map((v) => JSON.stringify(skyTune(v.id, stock)))).size).toBe(VEHICLES.length);
  });
  it("names on the shelves are unique", () => {
    for (const list of [...Object.values(SHELVES), PAINTS]) expect(new Set(list.map((q) => q.id)).size).toBe(list.length);
  });
});

describe("the city", () => {
  const plan = createPlan();
  it("hides coins where you can reach them", () => {
    const w = new World(plan), coins = cityCoins(plan, w);
    expect(coins.length).toBeGreaterThan(20);
    expect(cityCoins(plan, w)).toEqual(coins);
  });
  it("rivals use nitro only when you have it too", () => {
    const bursts = (nitro: boolean) => {
      const w = new World(plan), race = new Race(CUPS[0]!, w, new Rickshaw(w), raceTune("classic", stock), 5, nitro);
      let n = 0;
      const before = race.racers.map(() => 0);
      for (let t = 0; t < 45; t += STEP) {
        race.step(() => raceRules(0));
        race.events.length = 0;
        race.racers.forEach((r, i) => {
          // The strips on the road give exactly 0.75 seconds.
          if (r.bot && r.car.boost > before[i]! + 0.3 && Math.abs(r.car.boost - 0.75) > 0.001) n++;
          before[i] = r.car.boost;
        });
      }
      return n;
    };
    expect(bursts(false)).toBe(0);
    expect(bursts(true)).toBeGreaterThan(3);
  });
  it("brakes and springs work on the ground", () => {
    const w = new World(plan);
    const stop = (brake: number) => {
      const r = new Rickshaw(w);
      r.tune.brake = brake;
      r.place(-45, -110, 0);
      r.vz = 20;
      for (let t = 0; t < 0.5; t += STEP) r.step({ steer: 0, throttle: -1, drift: false });
      return r.forward;
    };
    expect(stop(1.5)).toBeLessThan(stop(1) - 2);
    expect(STREET.sea).toBe(false);
  });
});
