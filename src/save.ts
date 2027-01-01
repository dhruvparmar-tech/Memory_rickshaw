/** What the game remembers between visits. Kept in this browser, or in the CrazyGames account. */
import type { Paint } from "./render/rickshaw-model";
import { STORY_ORDER, type StoryId } from "./sim/rides";
import { LEVELS, PARTS, STOCK, type CupId, type Workshop } from "./sim/race";
import { ALL_LEVELS, type SkyLevelId } from "./sim/sky/levels";
import type { GhostChoice } from "./ghosts";
import type { Count, Row } from "./progress";
import type { QualityChoice } from "./quality";
import { storage } from "./portal";
import { ownKey, PLAIN_LOOK, SHELVES, VEHICLES, type Look, type VehicleId } from "./vehicles";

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
  { id: "sky", name: "Sky Runner", body: "#1f8fd6", roof: "#fff6e2", trim: "#ff7a1c", seat: "#123a5a", price: 3000 },
  { id: "film", name: "Silver Screen", body: "#b9bec8", roof: "#26222b", trim: "#e4e7ec", seat: "#3a3440", price: 3500 },
  { id: "neon", name: "Night Market", body: "#1b0f3a", roof: "#ff3f9f", trim: "#22e0ff", seat: "#3a1458", price: 6000 },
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

  /* New in version 2. */
  /** Which shape of save this is. Saves from before races had no number: they count as 1. */
  version: number;
  xp: number;
  vehicle: VehicleId;
  vehicles: VehicleId[];
  look: Look;
  sky: {
    /** Best time, most points and best medal (3 is gold) of every finished level. */
    best: Partial<Record<SkyLevelId, { time: number; score: number; medal: number }>>;
    /** Golden marigolds: "level:number". */
    flowers: string[];
    /** Finished challenges and visited squares in the open park. */
    tasks: string[];
    squares: string[];
  };
  records: { combo: number; jump: number; air: number; speed: number };
  total: Record<Count, number>;
  daily: { day: string; counts: Partial<Record<Count, number>>; paid: string[]; /** Coins found in the city today. */ city: number[] };
  /** Best time of every police case, and how often you got away. */
  chase: { best: Record<number, number>; escapes: number };
  /** What you played last, for the Continue button: "drive", "world", "taxi", "chase", "cup:..." or "sky:...". */
  last: string;
  /** Districts you have been to. */
  places: string[];
  /** Playing with others: your name there, and the last races that were paid. */
  online: { name: string; races: number; wins: number; paid: string[] };
  /** The taxi company. */
  taxi: { level: number; jobs: number; earned: number; perfect: number };
  badges: string[];
  boards: Record<string, Row[]>;
  settings: Settings;
}
export type CityLight = "cycle" | "morning" | "day" | "sunset" | "night";
export type CityWeather = "changing" | "clear" | "rain" | "fog" | "storm";
export type Speech = "hinglish" | "hindi" | "off";
export interface Settings {
  camera: "third" | "first";
  /** How far the camera stays behind: 0 near, 1 normal, 2 far. */
  distance: 0 | 1 | 2;
  sound: number;
  music: number;
  /** Camera shake and speed blur. */
  shake: boolean;
  city: CityLight;
  /** Which earlier run drives along. */
  ghost: GhostChoice;
  weather: CityWeather;
  /** How passengers comment on your driving, and if the browser reads it out. */
  speech: Speech;
  voice: boolean;
}
export const VERSION = 2;
const KEY = "memory-rickshaw:save";
/** The save as it was before an update or a problem, so nothing is ever lost for good. */
export const BACKUP = "memory-rickshaw:save:backup";
const noCounts = (): Record<Count, number> => ({ races: 0, jumps: 0, points: 0, drift: 0, coins: 0, flips: 0, perfect: 0, rides: 0, stunts: 0, near: 0, jobs: 0, escapes: 0 });
const fresh = (): Save => ({
  money: 0, done: [], stars: {}, fares: 0, paint: "classic", horn: "city", owned: ["classic", "city"], quality: "auto", tune: { ...STOCK }, cups: {}, races: 0,
  version: VERSION, xp: 0, vehicle: "classic", vehicles: ["classic"], look: { ...PLAIN_LOOK }, sky: { best: {}, flowers: [], tasks: [], squares: [] },
  records: { combo: 0, jump: 0, air: 0, speed: 0 }, total: noCounts(), daily: { day: "", counts: {}, paid: [], city: [] }, chase: { best: {}, escapes: 0 }, last: "", places: [], online: { name: "", races: 0, wins: 0, paid: [] }, taxi: { level: 1, jobs: 0, earned: 0, perfect: 0 }, badges: [], boards: {},
  settings: { camera: "third", distance: 1, sound: 1, music: 1, shake: true, city: "cycle", ghost: "best", weather: "changing", speech: "hinglish", voice: false },
});

const isBox = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, least = 0, most = 1e12, other = least) => (typeof v === "number" && Number.isFinite(v) ? Math.max(least, Math.min(most, v)) : other);
const oneOf = <T extends string>(v: unknown, all: readonly [T, ...T[]]): T => all.find((q) => q === v) ?? all[0];
const words = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((q): q is string => typeof q === "string"))] : []);

/** Fill in everything that came with version 2, from whatever is there. Experience for old deeds is paid once. */
function second(s: Save, raw: Record<string, unknown>) {
  const old = num(raw.version, 1, 999, 1) < 2;
  s.version = VERSION;
  s.xp = Math.floor(num(raw.xp));
  if (old) s.xp = s.done.length * 90 + Math.min(40, s.fares) * 10 + Object.values(s.cups).filter((p) => num(p, 1, 9, 9) <= 3).length * 120;
  s.vehicles = VEHICLES.filter((v) => v.id === "classic" || words(raw.vehicles).includes(v.id)).map((v) => v.id);
  s.vehicle = s.vehicles.includes(raw.vehicle as VehicleId) ? (raw.vehicle as VehicleId) : "classic";
  const look = isBox(raw.look) ? raw.look : {};
  s.look = { ...PLAIN_LOOK };
  for (const k of Object.keys(SHELVES) as (keyof Look)[]) {
    const id = look[k], item = SHELVES[k].find((q) => q.id === id);
    if (item && (item.price === 0 || s.owned.includes(ownKey(k, item.id)))) s.look[k] = item.id;
  }
  const sky = isBox(raw.sky) ? raw.sky : {}, best = isBox(sky.best) ? sky.best : {};
  s.sky = { best: {}, flowers: words(sky.flowers), tasks: words(sky.tasks), squares: words(sky.squares) };
  for (const l of ALL_LEVELS) {
    const b = best[l.id];
    if (isBox(b) && num(b.time) > 0) s.sky.best[l.id] = { time: num(b.time), score: Math.floor(num(b.score)), medal: Math.floor(num(b.medal, 0, 3)) };
  }
  const rec = isBox(raw.records) ? raw.records : {};
  s.records = { combo: num(rec.combo), jump: num(rec.jump), air: num(rec.air), speed: num(rec.speed) };
  const total = isBox(raw.total) ? raw.total : {};
  s.total = noCounts();
  for (const k of Object.keys(s.total) as Count[]) s.total[k] = num(total[k]);
  if (old) {
    s.total.rides = s.done.length + s.fares;
    s.total.races = s.races;
  }
  const d = isBox(raw.daily) ? raw.daily : {}, counts = isBox(d.counts) ? d.counts : {};
  s.daily = { day: typeof d.day === "string" ? d.day : "", counts: {}, paid: words(d.paid), city: Array.isArray(d.city) ? d.city.filter((q): q is number => Number.isInteger(q)) : [] };
  for (const k of Object.keys(s.total) as Count[]) if (num(counts[k])) s.daily.counts[k] = num(counts[k]);
  const ch = isBox(raw.chase) ? raw.chase : {}, tx = isBox(raw.taxi) ? raw.taxi : {};
  s.chase = { best: {}, escapes: Math.floor(num(ch.escapes)) };
  for (const [k, v] of Object.entries(isBox(ch.best) ? ch.best : {})) if (/^[0-4]$/.test(k) && num(v) > 0) s.chase.best[Number(k)] = num(v);
  s.taxi = { level: Math.floor(num(tx.level, 1, 6, 1)), jobs: Math.floor(num(tx.jobs)), earned: Math.floor(num(tx.earned)), perfect: Math.floor(num(tx.perfect)) };
  s.last = typeof raw.last === "string" ? raw.last.slice(0, 40) : "";
  s.places = words(raw.places);
  const on = isBox(raw.online) ? raw.online : {};
  s.online = { name: typeof on.name === "string" ? on.name.slice(0, 32) : "", races: Math.floor(num(on.races)), wins: Math.floor(num(on.wins)), paid: words(on.paid).slice(-30) };
  s.badges = words(raw.badges);
  s.boards = {};
  for (const [k, list] of Object.entries(isBox(raw.boards) ? raw.boards : {})) if (Array.isArray(list)) s.boards[k] = list.filter((q): q is Row => isBox(q) && typeof q.value === "number" && Number.isFinite(q.value) && typeof q.on === "string").slice(0, 5);
  const q = isBox(raw.settings) ? raw.settings : {};
  s.settings = {
    camera: q.camera === "first" ? "first" : "third", distance: q.distance === 0 || q.distance === 2 ? q.distance : 1, sound: num(q.sound, 0, 1, 1), music: num(q.music, 0, 1, 1),
    shake: q.shake !== false, city: oneOf(q.city, ["cycle", "morning", "day", "sunset", "night"]), weather: oneOf(q.weather, ["changing", "clear", "rain", "fog", "storm"]), speech: oneOf(q.speech, ["hinglish", "hindi", "off"]), voice: q.voice === true, ghost: q.ghost === "last" || q.ghost === "off" ? q.ghost : "best",
  };
}

export function load(): Save {
  const text = storage.get(KEY);
  try {
    const raw = JSON.parse(text ?? "null") as Partial<Save> | null;
    if (!isBox(raw)) {
      if (text && raw) storage.set(BACKUP, text);
      return fresh();
    }
    // Before a save changes its shape, the old one is put aside. That also helps if a newer game wrote it.
    if (text && raw.version !== VERSION) storage.set(BACKUP, text);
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
    second(s, raw);
    return s;
  } catch {
    // Damaged beyond reading: keep what is left, and start again.
    if (text) storage.set(BACKUP, text);
    return fresh();
  }
}
export function store(s: Save) {
  storage.set(KEY, JSON.stringify(s));
}
/** A new story. Settings are about the player's device, so they stay. */
export function wipe(settings?: Settings): Save {
  const s = fresh();
  if (settings) s.settings = settings;
  store(s);
  return s;
}
