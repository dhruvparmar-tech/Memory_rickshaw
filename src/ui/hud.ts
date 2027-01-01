/** Everything on the glass: map, money, goals, speech, results, garage, title and pause screens. */
import type { Sound } from "../audio";
import { ghosts } from "../ghosts";
import { BADGES, dailyTasks, dayOf, levelFrom, LIST, localBoard, totalScore, type Prize } from "../progress";
import { HORNS, PAINTS, type Save, type Settings } from "../save";
import { CHOWK, HALF_X, HALF_Z, LAKE_X, ROAD_X, ROAD_Z, type CityPlan } from "../sim/plan";
import { CUPS, isOpen, LEVELS, PARTS, type CupId, type PartId, type Race } from "../sim/race";
import { districtAt, DISTRICTS, inTown, type Land } from "../sim/land";
import type { NetState } from "../net/client";
import { courseOf, COURSES, isDerby, SEATS, type Course, type Result, type RoomInfo } from "../net/protocol";
import { STORIES, STORY_ORDER, type Result as Ride } from "../sim/rides";
import { GIANTS } from "../sim/sky/giant";
import { ALL_LEVELS, levelOpen, LEVELS as SKY_LEVELS, type SkyLevel, type SkyLevelId } from "../sim/sky/levels";
import { DERBIES } from "../sim/sky/derby";
import { ROOFS } from "../sim/sky/roofs";
import { PARK_TASKS } from "../sim/sky/park";
import type { StuntBook, StuntEvent } from "../sim/stunts";
import { ownKey, SHELVES, VEHICLES, type Look } from "../vehicles";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export type ScreenName = "loading" | "title" | "play" | "pause" | "garage" | "result" | "wait" | "race" | "podium" | "sky" | "skyend" | "board" | "settings" | "atlas" | "online";
export interface Dot { x: number; z: number; color: string; big?: boolean }
export type Shelf = "vehicle" | "paint" | keyof Look | "parts" | "horn";
const TABS: readonly [Shelf, string, string][] = [
  ["vehicle", "Vehicles", "Each one drives differently in races and in the sky."], ["paint", "Paint", ""], ["wheels", "Wheels", ""], ["decal", "Roof art", ""], ["topper", "On top", ""], ["lights", "Lights", ""], ["seats", "Seats", ""],
  ["parts", "Upgrades", "For races and the sky. Rides always use the ordinary engine; only the nitro tank helps everywhere."], ["horn", "Horn", ""],
];
/** What happened, for the results screen of any mode. */
export interface Report { title: string; medal: number; medalText: string; rows: readonly (readonly [name: string, value: string, good?: boolean])[]; pay: number; xp: number; news: readonly string[]; next: string | null }
/** One thing to choose on the big list. */
export interface Card { name: string; about: string; foot: string; tone: "day" | "gold" | "dusk" | "night"; hard?: number; locked?: boolean; badge?: string; medal?: number; go(): void }
/** One finished run, for the results screen. */
export interface SkyEnd { level: SkyLevel; time: number; best: number | null; record: boolean; medal: number; /** Place among the rivals, if there were any. */ place: number; rivals: number; /** The time ran out. */ lost?: boolean; score: number; bestScore: number; combo: number; falls: number; coins: number; money: number; xp: number; news: string[]; next: SkyLevel | null }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", name = "") => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (name) e.className = name;
  return e;
};
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const MEDAL = ["No medal yet", "Bronze", "Silver", "Gold"];

export class Hud {
  readonly pad = $("pad");
  readonly knob = $("knob");
  readonly pedals = $("pedals");
  private readonly speed = $("speed");
  private readonly flowers = [...document.querySelectorAll<HTMLElement>("#charge i")];
  private readonly charge = $("charge");
  private readonly place = $("place");
  private readonly tip = $("tip");
  private readonly speech = $("speech");
  private readonly map = $<HTMLCanvasElement>("map");
  private readonly mapImage: HTMLCanvasElement;
  private street = "";
  private candidate = "";
  private since = 0;
  private tipTimer = 0;
  private speechTimer = 0;
  private mapTimer = 0;
  private shown = -1;
  private lit = "";
  private goal = "";
  private money = 0;
  private tank = -1;
  private readonly tankBar = document.querySelector<HTMLElement>("#nitro u")!;

  constructor(private readonly plan: CityPlan, private readonly land: Land) {
    this.mapImage = drawMap(plan);
  }

  screen(name: ScreenName) {
    document.body.dataset.screen = name;
    for (const id of ["title", "pause", "garage", "result", "race", "podium", "sky", "skyend", "board", "settings", "atlas", "online"]) $(id).toggleAttribute("inert", name !== id);
    // A button that was just pressed must not react to Space or Enter while driving.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  /** Show or hide the buttons for thumbs. */
  touch(on = true) {
    document.body.classList.toggle("touch", on);
  }
  get isTouch() {
    return document.body.classList.contains("touch");
  }
  label(id: string, text: string) {
    $(id).textContent = text;
  }
  show(id: string, on: boolean) {
    $(id).hidden = !on;
  }

  /** Friendly hint in a small red box. */
  say(text: string, seconds = 3.2) {
    this.tip.textContent = text;
    this.tip.classList.add("on");
    this.tipTimer = seconds;
  }
  /** A person speaks. Returns how long the card stays. */
  speak(name: string, text: string, face: string): number {
    $<HTMLImageElement>("face").src = face;
    $("speaker").textContent = name;
    $("words").textContent = text;
    this.speech.classList.add("on");
    this.speechTimer = Math.max(3.4, 1.6 + text.length * 0.058);
    return this.speechTimer;
  }
  hush() {
    this.speechTimer = 0;
    this.speech.classList.remove("on");
  }
  /** Big title when a memory opens. */
  chapter(who: string, name: string) {
    $("chapter-who").textContent = who;
    $("chapter-name").textContent = name;
    replay($("chapter"));
  }
  setGoal(text: string, count = 0, total = 0) {
    const key = `${text}|${count}|${total}`;
    if (key === this.goal) return;
    this.goal = key;
    $("goal").classList.toggle("on", text !== "");
    $("goal-text").textContent = text;
    $("goal-dots").replaceChildren(...Array.from({ length: total }, (_, i) => {
      const d = document.createElement("i");
      d.classList.toggle("on", i < count);
      return d;
    }));
  }
  purse(money: number) {
    const text = money.toLocaleString("en-IN");
    $("money").textContent = text;
    for (const e of document.querySelectorAll("[data-money]")) e.textContent = text;
    if (money > this.money) replay($("purse"), "up");
    this.money = money;
  }

  album(save: Save, faces: Map<string, string>) {
    $("album").replaceChildren(...STORY_ORDER.map((id) => {
      const done = save.done.includes(id);
      const li = document.createElement("li");
      li.classList.toggle("new", !done);
      // Passengers you have not met yet stay a surprise.
      const img = document.createElement(done ? "img" : "i");
      if (img instanceof HTMLImageElement) {
        img.src = faces.get(id) ?? "";
        img.alt = "";
      } else img.textContent = "?";
      const name = document.createElement("span");
      name.textContent = done ? STORIES[id].name : "";
      li.append(img, name);
      if (done) {
        const st = document.createElement("span");
        st.className = "stars";
        st.textContent = "★".repeat(save.stars[id] ?? 1);
        st.setAttribute("aria-label", `${save.stars[id] ?? 1} of 3 stars`);
        li.append(st);
      }
      return li;
    }));
  }

  result(r: Ride, face: string) {
    $<HTMLImageElement>("r-face").src = face;
    $("r-name").textContent = r.name;
    $("r-bye").textContent = `“${r.bye}”`;
    $("r-stars").replaceChildren(...["Arrived", "Quick", "Smooth"].map((text, i) => {
      const li = document.createElement("li");
      li.textContent = text;
      li.style.setProperty("--i", String(r.won.slice(0, i).filter(Boolean).length));
      if (r.won[i]) li.className = "won";
      else li.setAttribute("aria-label", `${text}: not this time`);
      return li;
    }));
    $("r-pay").textContent = r.tip ? `₹${r.fare} fare + ₹${r.tip} tip` : `₹${r.fare} fare`;
    $("r-gift").textContent = r.firstTime && r.story ? `New in your city: ${r.story.souvenir}` : "";
    this.screen("result");
  }

  /** Level and experience on the title screen, and a dot when a challenge of today is still open. */
  driver(save: Save) {
    const l = levelFrom(save.xp);
    for (const e of document.querySelectorAll("[data-level]")) e.textContent = String(l.level);
    for (const e of document.querySelectorAll("[data-xp]")) e.textContent = `${l.into.toLocaleString("en-IN")} / ${l.need.toLocaleString("en-IN")} XP`;
    for (const e of document.querySelectorAll<HTMLElement>("[data-xpbar]")) e.style.width = `${(l.into / l.need) * 100}%`;
    const paid = save.daily.day === dayOf() ? save.daily.paid : [], left = dailyTasks(dayOf()).filter((t) => !paid.includes(t.id)).length;
    $("badge-dot").hidden = !left;
    $("badge-dot").textContent = String(left);
    $("drive-text").textContent = save.done.length < STORY_ORDER.length ? `Passenger ${save.done.length + 1} of ${STORY_ORDER.length}` : "Every story told";
    $("world-text").textContent = save.places.length < DISTRICTS.length ? `${save.places.length} of ${DISTRICTS.length} places found` : "All twelve places found";
    this.purse(save.money);
  }

  /* ------------------------------------------------------------------ garage */

  tab: Shelf = "vehicle";
  /** `asking`: what was tapped once and is being tried on. */
  garage(save: Save, pick: (kind: Shelf, id: string) => void, asking: string | null = null) {
    $("g-tabs").replaceChildren(...TABS.map(([id, name]) => {
      const b = el("button", name);
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(id === this.tab));
      b.addEventListener("click", () => {
        this.tab = id;
        pick(id, "");
        $("garage").querySelector(".plate")!.scrollTop = 0;
      });
      return b;
    }));
    const kind = this.tab;
    $("g-note").textContent = TABS.find((t) => t[0] === kind)![2];
    const level = levelFrom(save.xp).level;
    const item = (q: { id: string; name: string; price: number }, now: boolean, owned: boolean, before?: HTMLElement, after?: HTMLElement) => {
      const b = el("button"), t = el("span", q.name);
      b.setAttribute("aria-pressed", String(now));
      const ask = asking === `${kind}:${q.id}`, short = q.price - save.money;
      t.append(el("small", now ? "In use" : owned ? "Yours" : !ask ? rupees(q.price) : short > 0 ? `${rupees(short)} more needed` : `Tap again to buy for ${rupees(q.price)}`));
      b.classList.toggle("ask", ask);
      if (before) b.append(before);
      b.append(t);
      if (after) b.append(after);
      if (!owned && save.money < q.price) b.classList.add("poor");
      b.addEventListener("click", () => pick(kind, q.id));
      return b;
    };
    const dot = (css: string) => {
      const i = el("i");
      i.style.background = css;
      return i;
    };
    const shelf = $("g-shelf");
    shelf.classList.toggle("wide", kind === "vehicle" || kind === "parts");
    if (kind === "vehicle") shelf.replaceChildren(...VEHICLES.map((q) => {
      const owned = save.vehicles.includes(q.id), locked = !owned && level < q.level, bars = el("span", "", "bars");
      const bar = (name: string, v: number) => {
        const i = el("i"), u = el("u");
        u.style.width = `${Math.max(6, Math.min(100, v))}%`;
        i.append(u);
        bars.append(el("small", name), i);
      };
      bar("Speed", 40 + (q.top - 1) * 420);
      bar("Power", 40 + (q.power - 1) * 200);
      bar("Grip", 40 + (q.grip - 1) * 320);
      bar("Air", 40 + (q.air - 1) * 150);
      bar("Landing", 30 + q.spring * 90);
      const b = item(q, save.vehicle === q.id, owned, undefined, bars);
      b.querySelector("span")!.append(el("em", q.about));
      if (locked) {
        b.disabled = true;
        b.querySelector("small")!.textContent = `Opens at level ${q.level} · ${rupees(q.price)}`;
      }
      return b;
    }));
    else if (kind === "paint") shelf.replaceChildren(...PAINTS.map((q) => item(q, q.id === save.paint, save.owned.includes(q.id), dot(`linear-gradient(${q.roof} 50%, ${q.body} 50%)`))));
    else if (kind === "horn") shelf.replaceChildren(...HORNS.map((q) => item(q, q.id === save.horn, save.owned.includes(q.id))));
    else if (kind === "parts") shelf.replaceChildren(...this.parts(save, (id) => pick("parts", id), asking));
    else shelf.replaceChildren(...SHELVES[kind].map((q) => item(q, save.look[kind] === q.id, q.price === 0 || save.owned.includes(ownKey(kind, q.id)), q.color ? dot(q.color) : undefined)));
    this.purse(save.money);
  }
  private parts(save: Save, buy: (id: PartId) => void, asking: string | null) {
    return PARTS.map((p) => {
      const level = save.tune[p.id], price = p.prices[level];
      const box = el("article"), text = el("div"), dots = el("span", "", "dots");
      dots.append(...Array.from({ length: LEVELS }, (_, i) => el("i", "", i < level ? "on" : "")));
      dots.setAttribute("role", "img");
      dots.setAttribute("aria-label", `Level ${level} of ${LEVELS}`);
      text.append(el("b", p.name), el("small", p.about), dots);
      const b = el("button", !price ? "Best" : asking === `parts:${p.id}` ? `Buy for ${rupees(price)}?` : rupees(price), "plain solid");
      b.disabled = !price || save.money < price;
      b.setAttribute("aria-label", price ? `${p.name} level ${level + 1} for ${rupees(price)}` : `${p.name}: best level`);
      b.addEventListener("click", () => buy(p.id));
      box.append(text, b);
      return box;
    });
  }

  /* ------------------------------------------------------------------ races */

  /** The line of the race on the round map. */
  track: readonly { x: number; z: number }[] | null = null;

  races(save: Save, go: (id: CupId) => void, buy: (id: PartId) => void, asking: string | null = null) {
    $("cups").replaceChildren(...CUPS.map((c, i) => {
      const open = isOpen(c.id, save.cups), best = save.cups[c.id];
      const box = el("article"), b = el("button", open ? "Start" : "Locked", "plain solid");
      b.disabled = !open;
      b.setAttribute("aria-label", `${open ? "Start" : "Locked"}: ${c.name}`);
      b.addEventListener("click", () => go(c.id));
      const text = el("div");
      text.append(el("b", c.name), el("p", open ? c.about : `Finish in the first three in the ${CUPS[i - 1]!.name} to open it.`), el("small", `1st ${rupees(c.prize[0])} · 2nd ${rupees(c.prize[1])} · 3rd ${rupees(c.prize[2])}${best ? ` · Your best: ${nth(best)}` : ""}`));
      box.append(text, b);
      return box;
    }));
    $("parts").replaceChildren(...this.parts(save, buy, asking));
    this.purse(save.money);
  }
  raceBar(r: Race | null, gap: number | null = null) {
    $("racebar").hidden = !r;
    document.body.classList.toggle("racing", !!r);
    if (!r) return;
    const t = Math.max(0, r.me.time ?? r.clock);
    set("rb-place", String(r.place));
    set("rb-of", `/${r.racers.length}`);
    set("rb-lap", r.cup.laps > 1 ? `Lap ${r.lapNow}/${r.cup.laps}` : `${Math.max(0, Math.min(99, Math.floor((r.me.total / r.distance) * 100)))}%`);
    set("rb-time", clock(t) + (gap === null ? "" : `  ${gap > 0 ? "+" : "−"}${Math.abs(gap).toFixed(1)}`));
  }
  count(text: string) {
    $("count").textContent = text;
    replay($("count"));
  }
  /** Short name in the middle of the top, like the names of the streets. */
  banner(text: string) {
    this.place.textContent = text;
    replay(this.place);
  }
  /** `name`: what Continue goes on with, or null when there is nothing yet. */
  again(name: string | null) {
    $("continue").hidden = name === null;
    if (name !== null) $("continue-text").textContent = name;
  }
  controls(open: boolean) {
    $("pause").classList.toggle("keys-open", open);
    $("p-controls").textContent = open ? "Back" : "Controls";
    $("p-controls").setAttribute("aria-expanded", String(open));
  }
  /** The line with the others of your room. */
  net(text: string | null, bad = false) {
    $("net").hidden = text === null;
    $("net").classList.toggle("bad", bad);
    if (text !== null) set("net", text);
  }
  /** The lobby: the door first, then the room. */
  online(o: { state: NetState; note: string; room: RoomInfo | null; me: number; rooms: readonly { code: string; mode: string; course: Course; n: number }[]; join(code: string): void }) {
    const room = o.room, busy = o.state === "connecting";
    $("on-state").textContent = o.note || (busy ? "Calling the server… this can take a minute if it was asleep." : o.state === "lost" ? "Connection lost. Trying again…" : o.state === "on" ? "Connected" : "Not connected");
    $("on-state").classList.toggle("bad", !!o.note || o.state === "lost");
    $("on-door").hidden = !!room;
    $("on-room").hidden = !room;
    $("online-ok").textContent = room ? "Leave the room" : "Back";
    for (const id of ["on-race", "on-derby", "on-roam", "on-make-race", "on-make-derby", "on-make-roam"]) $<HTMLButtonElement>(id).disabled = busy;
    if (!room) {
      $("on-rooms").replaceChildren(...(o.rooms.length ? o.rooms.map((r) => {
        const b = el("button", "", "plain solid"), name = r.mode === "roam" ? "Driving around" : courseOf(r.course)?.name ?? "";
        b.append(el("b", name), el("small", `${r.n} of ${SEATS}`));
        b.addEventListener("click", () => o.join(r.code));
        return b;
      }) : [el("p", o.state === "on" ? "No open rooms at the moment. Open the first one!" : "", "note")]));
      return;
    }
    const mine = room.seats.find((s) => s.id === o.me), host = room.host === o.me, racing = room.state === "race";
    $("on-show").textContent = room.code;
    $("on-seats").replaceChildren(...room.seats.map((s) => {
      const li = el("li", "", s.id === o.me ? "me" : ""), paint = PAINTS.find((p) => p.id === s.paint) ?? PAINTS[0]!, dot = el("i");
      dot.style.background = `linear-gradient(${paint.roof} 45%, ${paint.body} 45%)`;
      li.append(dot, el("span", s.name + (s.id === room.host ? " (host)" : "")), el("small", !s.here ? "reconnecting…" : s.racing ? "racing" : s.ready ? "ready" : "not ready", s.ready ? "ok" : ""));
      return li;
    }));
    const pick = $<HTMLSelectElement>("on-course");
    if (!pick.options.length) for (const group of new Set(COURSES.map((c) => c.group))) {
      const g = document.createElement("optgroup");
      g.label = group;
      g.append(...COURSES.filter((c) => c.group === group).map((c) => new Option(c.name, c.id)));
      pick.append(g);
    }
    pick.value = room.course;
    pick.disabled = !host || racing;
    const alone = room.seats.length < 2;
    $("on-note").textContent = racing ? "A game is on. You are in the next one." : alone ? "Waiting for a second person. Nobody here is a computer, so share the code." : `${host ? "You choose." : "The host chooses."} ${isDerby(room.course) ? "Derby: ram the others in the side. Last one rolling wins." : "Everybody drives the same ordinary engine."}`;
    const ready = $<HTMLButtonElement>("on-ready");
    ready.hidden = racing;
    ready.disabled = o.state !== "on";
    ready.textContent = mine?.ready ? (alone ? "Ready. Waiting for somebody…" : "Ready. Waiting for the others…") : "I am ready";
    ready.setAttribute("aria-pressed", String(!!mine?.ready));
  }
  /** The result of an online race, as the server decided it. */
  standings(list: readonly Result[], me: number, course: string, more: string) {
    const mine = list.find((r) => r.id === me), place = mine?.place ?? list.length, home = mine?.time != null, hits = (r: Result) => `${r.derby!.health > 0 ? `${r.derby!.health} % left` : `out at ${Math.round(r.time ?? 0)} s`} · ${r.derby!.wrecks} wrecked`;
    $("p-title").textContent = !home ? "Out of time" : place === 1 ? "You won!" : `${nth(place)} place!`;
    $("p-text").textContent = course;
    $("p-list").replaceChildren(...list.map((q) => {
      const li = el("li", "", q.id === me ? "me" : "");
      li.append(el("span", q.name), el("span", q.time === null ? (q.derby ? "went home" : "did not finish") : q.derby ? hits(q) : clock(q.time)));
      return li;
    }));
    $("p-prize").textContent = mine?.prize ? `+ ${rupees(mine.prize)}` : "No prize this time";
    $("p-best").textContent = more;
    this.exits("Back to the room", null, "Leave the room");
  }
  private exits(again: string, shop: string | null, city: string) {
    $("p-again").textContent = again;
    $("p-shop").hidden = shop === null;
    $("p-shop").textContent = shop ?? "";
    $("p-city").textContent = city;
  }
  podium(r: Race, prize: number, opened: string, more: string) {
    const place = r.order().indexOf(r.me) + 1;
    $("p-title").textContent = place === 1 ? "You won!" : place <= 3 ? `${nth(place)} place!` : "You lost this one";
    $("p-text").textContent = opened || (place === 1 ? `${r.cup.name} is yours.` : place <= 3 ? "A medal! One more try for the gold?" : "Finish in the first three to win money. A better engine helps.");
    $("p-list").replaceChildren(...r.order().map((q) => {
      const li = document.createElement("li"), n = document.createElement("span"), t = document.createElement("span");
      n.textContent = q.name;
      t.textContent = q.time === null ? "on the road" : clock(q.time);
      if (q === r.me) li.className = "me";
      li.append(n, t);
      return li;
    }));
    $("p-prize").textContent = prize ? `+ ₹${prize.toLocaleString("en-IN")}` : "No prize this time";
    $("p-best").textContent = more;
    this.exits("Race again", "Cups and workshop", "Back to the city");
    this.screen("podium");
  }

  update(dt: number, p: { x: number; z: number; heading: number; speed: number; drift: number; level: 0 | 1 | 2; drifting: boolean; boosting: boolean; tank: number; burning: boolean }, dots: readonly Dot[], city = true) {
    const kmh = Math.round(p.speed * 3.6);
    if (kmh !== this.shown) {
      this.shown = kmh;
      this.speed.textContent = String(kmh);
    }
    const n = p.drifting ? Math.min(10, Math.ceil(p.drift * 10)) : 0;
    const lit = `${n}|${p.level}|${p.boosting}`;
    if (lit !== this.lit) {
      this.lit = lit;
      this.flowers.forEach((f, i) => f.classList.toggle("on", i < n));
      this.charge.dataset.level = String(p.level);
      this.charge.classList.toggle("show", p.drifting);
    }
    const tank = Math.round(p.tank * 100);
    if (tank !== this.tank) {
      this.tank = tank;
      this.tankBar.style.width = `${tank}%`;
    }
    $("nitro").classList.toggle("burn", p.burning);
    if (this.tipTimer > 0 && (this.tipTimer -= dt) <= 0) this.tip.classList.remove("on");
    if (this.speechTimer > 0 && (this.speechTimer -= dt) <= 0) this.speech.classList.remove("on");
    if (city) this.whereAmI(dt, p.x, p.z);
    this.mapTimer -= dt;
    if (this.mapTimer <= 0) {
      this.mapTimer = 1 / 20;
      this.drawMini(p.x, p.z, p.heading, dots);
    }
  }

  /* --------------------------------------------------------------------- sky */

  /** Roads for the round map while you are in the sky. */
  sky: { lines: readonly { w: number; flat: boolean; p: readonly { x: number; z: number }[] }[] } | null = null;

  skyBar(d: { name: string; time: string; gates: string; score: number; place: string; ghost: number | null } | null) {
    $("skybar").hidden = !d;
    document.body.classList.toggle("skying", !!d);
    if (!d) return;
    set("sb-name", d.name);
    set("sb-time", d.time);
    set("sb-gates", d.gates);
    set("sb-place", d.place);
    set("sb-ghost", d.ghost === null ? "" : `${d.ghost > 0 ? "+" : "−"}${Math.abs(d.ghost).toFixed(1)} s ghost`);
    $("sb-ghost").classList.toggle("ahead", (d.ghost ?? 1) <= 0);
    set("sb-score", `${d.score.toLocaleString("en-IN")} pts`);
  }
  /** The big map. Places you have been to can be visited again at once. */
  atlas(save: Save, me: { x: number; z: number; heading: number }, dots: readonly Dot[], go: (id: string) => void) {
    const c = $<HTMLCanvasElement>("atlas-map"), g = c.getContext("2d")!, k = c.width / 1000, X = (x: number) => (x + 760) * k, Z = (z: number) => (z + 640) * k * 0.86;
    g.fillStyle = "#8fa860";
    g.fillRect(0, 0, c.width, c.height);
    // Hills as soft shadows, from the real height map.
    for (let x = -756; x < 240; x += 12) for (let z = -636; z < 730; z += 14) {
      const h = this.land.height(x, z);
      if (h < 5) continue;
      g.fillStyle = `rgb(110 82 48 / ${Math.min(0.62, h / 190)})`;
      g.fillRect(X(x - 6), Z(z - 7), 12.5 * k, 14.5 * k * 0.86);
    }
    g.fillStyle = "#3f9aa3";
    g.beginPath();
    g.moveTo(X(212), 0);
    g.lineTo(c.width, 0);
    g.lineTo(c.width, c.height);
    g.lineTo(X(218), c.height);
    g.fill();
    for (const [color, more] of [["#5a3a22", 9], ["#fff1cf", 3]] as const) for (const r of this.land.roads) {
      g.beginPath();
      r.spots.forEach((q, i) => (i ? g.lineTo(X(q.x), Z(q.z)) : g.moveTo(X(q.x), Z(q.z))));
      g.lineWidth = more + (r.kind === "highway" ? 6 : r.kind === "street" ? 3 : 0);
      g.strokeStyle = color;
      g.lineCap = g.lineJoin = "round";
      g.stroke();
    }
    g.drawImage(this.mapImage, 2 * 38, 2 * 46, 2 * 436, 2 * 434, X(-222), Z(-214), 436 * k, 434 * k * 0.86);
    g.strokeStyle = "#a3222c";
    g.lineWidth = 5;
    g.strokeRect(X(-222), Z(-214), 432 * k, 432 * k * 0.86);
    g.setLineDash([9, 7]);
    g.lineWidth = 4;
    g.strokeStyle = "#2b2430";
    g.beginPath();
    g.moveTo(X(-560), Z(-262));
    g.lineTo(X(190), Z(-262));
    g.stroke();
    g.setLineDash([]);
    g.textAlign = "center";
    for (const d of DISTRICTS) {
      const seen = save.places.includes(d.id);
      g.beginPath();
      g.arc(X(d.x), Z(d.z), 11, 0, 6.3);
      g.fillStyle = seen ? "#ffd23f" : "#8a7a6a";
      g.strokeStyle = "#5a0f16";
      g.lineWidth = 4;
      g.fill();
      g.stroke();
      g.font = '27px "Yatra One", serif';
      g.lineWidth = 7;
      g.strokeStyle = "#5a0f16";
      const text = seen ? d.name : "?", half = g.measureText(text).width / 2 + 10, tx = Math.max(half, Math.min(c.width - half, X(d.x)));
      g.strokeText(text, tx, Z(d.z) - 20);
      g.fillStyle = "#fff6df";
      g.fillText(text, tx, Z(d.z) - 20);
    }
    for (const d of dots) {
      g.beginPath();
      g.arc(X(d.x), Z(d.z), d.big ? 9 : 6, 0, 6.3);
      g.fillStyle = d.color;
      g.lineWidth = 2;
      g.strokeStyle = "#2b2430";
      g.fill();
      g.stroke();
    }
    g.save();
    g.translate(X(me.x), Z(me.z));
    g.rotate(Math.PI - me.heading);
    g.beginPath();
    g.moveTo(0, -22);
    g.lineTo(15, 16);
    g.lineTo(0, 8);
    g.lineTo(-15, 16);
    g.closePath();
    g.fillStyle = "#a3222c";
    g.strokeStyle = "#fff6df";
    g.lineWidth = 5;
    g.stroke();
    g.fill();
    g.restore();
    $("atlas-info").textContent = `${save.places.length} of ${DISTRICTS.length} districts found`;
    $("atlas-list").replaceChildren(...DISTRICTS.map((d) => {
      const seen = save.places.includes(d.id), b = el("button");
      b.disabled = !seen;
      b.append(el("b", seen ? d.name : "Not found yet"), el("small", seen ? d.about : d.x < -300 ? "Somewhere in the west" : d.z < -240 ? "Somewhere in the north" : d.z > 240 ? "Somewhere in the south" : "Inside the city"));
      b.addEventListener("click", () => go(d.id));
      return b;
    }));
  }
  /** Time and weather. */
  air(text: string) {
    set("air", text);
  }
  split(n: number, all: number, time: number) {
    const e = $("split");
    e.firstElementChild!.textContent = clock2(time);
    e.lastElementChild!.textContent = n === all ? "Finish" : `Gate ${n} of ${all}`;
    replay(e);
  }
  fade(on: boolean) {
    $("fade").classList.toggle("on", on);
  }
  /** A trick, a banked combo or a lost one. */
  stunt(e: StuntEvent, sound?: Sound) {
    const list = $("tricks"), p = el("p");
    if (e.type === "trick") {
      p.append(el("b", e.trick.text), el("span", `+${e.trick.points}`));
      if (e.trick.kind === "flip" || e.trick.kind === "roll" || e.trick.points >= 400) p.className = "great";
      if (e.trick.points >= 100) sound?.trick(e.mult);
    } else if (e.type === "bank") {
      if (e.points < 150) return;
      p.append(el("b", e.mult > 1 ? `Combo ×${e.mult}` : "Landed"), el("span", `+${e.points.toLocaleString("en-IN")}`));
      p.className = "bank";
      sound?.bank(e.points > 3000);
    } else {
      p.append(el("b", "Combo lost"), el("span", `−${e.points.toLocaleString("en-IN")}`));
      p.className = "lost";
    }
    list.prepend(p);
    while (list.children.length > 4) list.lastChild!.remove();
    setTimeout(() => p.remove(), 1900);
  }
  combo(b: StuntBook | null) {
    const on = !!b && b.tricks > 0 && b.pending >= 100;
    $("combo").classList.toggle("on", on);
    if (!on) return;
    set("cb-points", b.pending.toLocaleString("en-IN"));
    if ($("cb-mult").textContent !== `×${b.mult}`) {
      set("cb-mult", `×${b.mult}`);
      replay($("cb-mult"));
    }
    $("cb-left").style.width = `${Math.max(0, Math.min(1, b.left / 4)) * 100}%`;
  }
  /** Something was won: a card at the edge that goes away by itself. */
  prize(p: Prize) {
    const box = el("div", "", p.kind), t = el("p"), pay = [p.money ? rupees(p.money) : "", p.xp ? `${p.xp} XP` : ""].filter(Boolean).join(" · ");
    t.append(el("small", p.kind === "badge" ? "Achievement" : p.kind === "daily" ? "Today's challenge" : "Level up"), el("b", p.kind === "daily" ? p.text : p.name), el("span", pay));
    box.append(t);
    $("prizes").append(box);
    setTimeout(() => box.classList.add("gone"), 4200);
    setTimeout(() => box.remove(), 4700);
  }

  /** The big list: levels, cases, jobs or derbies. `top` is a wide button above it. */
  cards(title: string, list: readonly Card[], top: { name: string; text: string; foot: string; go(): void; off?: boolean } | null = null) {
    $("sky-title").textContent = title;
    const t = $<HTMLButtonElement>("sky-park");
    t.hidden = !top;
    if (top) {
      t.replaceChildren(el("b", top.name), el("span", top.text), el("small", top.foot));
      t.disabled = !!top.off;
      t.onclick = top.go;
    }
    $("sky-levels").replaceChildren(...list.map((c, i) => {
      const b = el("button", "", `lv ${c.tone}`), head = el("span", "", "head"), foot = el("small", c.foot);
      b.disabled = !!c.locked;
      head.append(el("i", c.badge ?? String(i + 1)), el("b", c.name));
      b.append(head, el("span", c.about, "about"));
      if (c.hard) {
        const hard = el("span", "", "hard");
        hard.append(...Array.from({ length: 5 }, (_, k) => el("u", "", k < c.hard! ? "on" : "")));
        hard.setAttribute("role", "img");
        hard.setAttribute("aria-label", `Difficulty ${c.hard} of 5`);
        b.append(hard);
      }
      if (c.medal !== undefined) foot.prepend(el("em", MEDAL[c.medal], `medal m${c.medal}`));
      b.append(foot);
      b.addEventListener("click", c.go);
      return b;
    }));
  }
  levels(save: Save, set1: "sky" | "roof" | "giant" | "derby", go: (id: SkyLevelId | "park") => void) {
    const list = { sky: SKY_LEVELS, roof: ROOFS, giant: GIANTS, derby: DERBIES }[set1], done = Object.keys(save.sky.best), derby = set1 === "derby";
    this.cards({ sky: "Sky Stunt", roof: "Rooftop Racing", giant: "Giant Rickshaw", derby: "Destruction Derby" }[set1], list.map((l, i) => {
      const open = levelOpen(l.id, done), best = save.sky.best[l.id], flowers = save.sky.flowers.filter((f) => f.startsWith(`${l.id}:`)).length;
      return {
        name: l.name, about: open ? l.about : `Finish ${list[i - 1]!.name} to open it.`, tone: l.light, hard: l.hard, locked: !open, medal: best?.medal, go: () => go(l.id),
        foot: best ? `${derby ? "" : `${clock2(best.time)} · `}${best.score.toLocaleString("en-IN")} pts${flowers ? ` · ${flowers} ✿` : ""}` : open ? (derby ? `${l.derby} rivals` : `Gold under ${clock2(l.times[0])}`) : "Locked",
      };
    }), set1 === "sky" ? { name: "Sky Park", text: "Drive freely between floating squares, loops and a spiral tower. Seven challenges and hidden marigolds.", foot: `${save.sky.tasks.length} of ${PARK_TASKS.length} challenges · ${save.sky.flowers.filter((f) => f.startsWith("park:")).length} marigolds`, go: () => go("park") } : null);
    this.purse(save.money);
  }

  report(r: Report) {
    $("se-title").textContent = r.title;
    $("se-medal").className = `medal m${r.medal}`;
    $("se-medal").textContent = r.medalText;
    $("se-list").replaceChildren(...r.rows.map(([name, value, good]) => {
      const d = el("div");
      d.append(el("dt", name), el("dd", value, good ? "good" : ""));
      return d;
    }));
    $("se-pay").textContent = r.pay || r.xp ? `+ ${rupees(r.pay)}  ·  + ${r.xp} XP` : "";
    $("se-new").replaceChildren(...r.news.map((n) => el("li", n)));
    $("se-next").hidden = !r.next;
    $("se-next").textContent = r.next ? `Next: ${r.next}` : "";
    this.screen("skyend");
  }
  skyEnd(r: SkyEnd) {
    const derby = r.level.derby, rows: [string, string, boolean?][] = derby ? [["Place", `${nth(r.place)} of ${r.rivals + 1}`, r.place === 1], ["Time", clock2(r.time)]] : [["Time", clock2(r.time), r.record], ["Best time", r.best ? clock2(r.best) : "–"]];
    rows.push(["Stunt score", r.score.toLocaleString("en-IN"), r.score > 0 && r.score >= r.bestScore], ["Best score", r.bestScore.toLocaleString("en-IN")], ["Best combo", r.combo.toLocaleString("en-IN")]);
    if (!derby) rows.push(["Coins", String(r.coins)], ["Falls", String(r.falls)]);
    if (r.rivals && !derby) rows.push(["Place", `${nth(r.place)} of ${r.rivals + 1}`, r.place === 1]);
    this.report({
      title: r.lost ? (derby ? "Wrecked!" : "Time is up!") : r.rivals && r.place === 1 ? "You won!" : `${r.level.name} done!`, medal: r.medal,
      medalText: r.lost ? (derby ? "The mechanic is already laughing. Good as new in a minute." : "So close. Once more?") : r.medal ? `${MEDAL[r.medal]} medal` : derby ? "Only the first three get a medal" : `Bronze needs ${clock2(r.level.times[2])}`,
      rows, pay: r.money, xp: r.xp, news: r.news, next: r.next?.name ?? null,
    });
  }

  /** Stars, and how close you are to getting away or to being caught. */
  wanted(d: { level: number; state: string; escape: number; grab: number } | null) {
    $("wanted").hidden = !d;
    if (!d) return;
    const key = `${d.level}${d.state}${d.grab > 0.05}`;
    if ($("wanted").dataset.key !== key) {
      $("wanted").dataset.key = key;
      $("w-stars").replaceChildren(...Array.from({ length: 5 }, (_, i) => el("i", "★", i < d.level ? "on" : "")));
      $("w-state").textContent = d.grab > 0.05 ? "They have you! Move!" : d.state === "search" ? "Hidden. They are searching" : "They see you";
      $("wanted").className = d.grab > 0.05 ? "grab" : d.state;
    }
    $("w-bar").style.width = `${(d.grab > 0.05 ? d.grab : d.escape) * 100}%`;
  }
  /** How whole everybody is in the derby, you first. */
  health(list: readonly { name: string; health: number; out: boolean; me: boolean }[] | null, left = 0) {
    $("health").hidden = !list;
    if (!list) return;
    const box = $("health");
    if (box.children.length !== list.length + 1) box.replaceChildren(el("p", "", "left"), ...list.map((f) => {
      const d = el("div", "", f.me ? "me" : ""), i = el("i");
      i.append(el("u"));
      d.append(el("span", f.name), i);
      return d;
    }));
    box.firstElementChild!.textContent = `${Math.ceil(left)} s`;
    list.forEach((f, i) => {
      const d = box.children[i + 1]! as HTMLElement;
      d.classList.toggle("out", f.out);
      (d.querySelector("u") as HTMLElement).style.width = `${f.health}%`;
      d.classList.toggle("weak", f.health < 35);
    });
  }

  board(save: Save) {
    const day = dayOf(), here = save.daily.day === day;
    $("b-daily").replaceChildren(...dailyTasks(day).map((t) => {
      const now = here ? Math.min(t.goal, Math.floor(save.daily.counts[t.count] ?? 0)) : 0, paid = here && save.daily.paid.includes(t.id), li = el("li", "", paid ? "done" : ""), bar = el("i"), u = el("u");
      u.style.width = `${(paid ? 1 : now / t.goal) * 100}%`;
      bar.append(u);
      li.append(el("b", t.text), bar, el("small", paid ? "Done" : `${now.toLocaleString("en-IN")} / ${t.goal.toLocaleString("en-IN")} · ${rupees(t.money)} · ${t.xp} XP`));
      return li;
    }));
    $("b-badges").replaceChildren(...BADGES.map((b) => {
      const won = save.badges.includes(b.id), li = el("li", "", won ? "done" : "");
      li.append(el("b", b.name), el("small", won ? b.text : `${b.text} · ${rupees(b.money)}`));
      return li;
    }));
    const pair = (name: string, value: string) => {
      const d = el("div");
      d.append(el("dt", name), el("dd", value));
      return d;
    };
    const t = save.total, r = save.records;
    $("b-total").replaceChildren(pair("All best scores", totalScore(save).toLocaleString("en-IN")), pair("Top speed", `${Math.round(r.speed * 3.6)} km/h`), pair("Longest jump", `${Math.round(r.jump)} m`), pair("Flips and rolls", String(t.flips)), pair("Drift", `${(t.drift / 1000).toFixed(1)} km`), pair("Passengers", String(t.rides)), pair("Marigolds", String(save.sky.flowers.length)));
    const board = localBoard(save), box = $("b-records");
    box.replaceChildren();
    const list = (name: string, key: string, show: (v: number) => string) => {
      const rows = board.top(key);
      if (!rows.length) return;
      const ol = el("ol");
      ol.append(...rows.slice(0, 3).map((q) => {
        const li = el("li");
        li.append(el("span", show(q.value)), el("small", q.on));
        return li;
      }));
      box.append(el("h4", name), ol);
    };
    const points = (v: number) => `${v.toLocaleString("en-IN")} pts`;
    for (const c of CUPS) list(c.name, LIST.race(c.id), clock2);
    list("Best combos", LIST.combo, points);
    for (const l of ALL_LEVELS) {
      list(`${l.name}: time`, LIST.time(l.id), clock2);
      list(`${l.name}: score`, LIST.score(l.id), points);
    }
    if (!box.children.length) box.append(el("p", "Finish a race or a stunt level, and your best results stand here.", "note"));
    this.purse(save.money);
  }

  settings(save: Save, change: (f: (s: Settings, save: Save) => void) => void, muted: boolean, mute: () => void) {
    const q = save.settings, rows: HTMLElement[] = [];
    const row = (name: string, ...body: HTMLElement[]) => {
      const d = el("div", "", "s-row"), b = el("div", "", "s-pick");
      b.append(...body);
      d.append(el("span", name), b);
      rows.push(d);
    };
    const pick = <T extends string | number | boolean>(name: string, now: T, all: readonly (readonly [T, string])[], set1: (v: T) => void) => row(name, ...all.map(([v, text]) => {
      const b = el("button", text);
      b.setAttribute("aria-pressed", String(v === now));
      b.addEventListener("click", () => set1(v));
      return b;
    }));
    const slide = (name: string, now: number, set1: (v: number) => void) => {
      const i = el("input");
      i.type = "range";
      i.min = "0";
      i.max = "100";
      i.step = "5";
      i.value = String(Math.round(now * 100));
      i.setAttribute("aria-label", name);
      i.addEventListener("input", () => set1(Number(i.value) / 100));
      row(name, i);
    };
    pick("Graphics", save.quality, [["auto", "Auto"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]], (v) => change((_, s) => (s.quality = v)));
    pick("Time of day", q.city, [["cycle", "Whole day"], ["morning", "Morning"], ["day", "Noon"], ["sunset", "Sunset"], ["night", "Night"]], (v) => change((s) => (s.city = v)));
    pick("Weather", q.weather, [["changing", "Changing"], ["clear", "Clear"], ["rain", "Rain"], ["fog", "Fog"], ["storm", "Storm"]], (v) => change((s) => (s.weather = v)));
    pick("Passengers", q.speech, [["hinglish", "Hinglish"], ["hindi", "हिंदी"], ["off", "Quiet"]], (v) => change((s) => (s.speech = v)));
    if ("speechSynthesis" in window) pick("Read aloud", q.voice, [[true, "On"], [false, "Off"]], (v) => change((s) => (s.voice = v)));
    pick("Camera", q.camera, [["third", "Behind"], ["first", "Driver's seat"]], (v) => change((s) => (s.camera = v)));
    pick("Distance", q.distance, [[0, "Near"], [1, "Normal"], [2, "Far"]], (v) => change((s) => (s.distance = v)));
    pick("Camera shake", q.shake, [[true, "On"], [false, "Off"]], (v) => change((s) => (s.shake = v)));
    pick("Ghost", q.ghost, [["best", "Best run"], ["last", "Last run"], ["off", "Off"]], (v) => change((s) => (s.ghost = v)));
    pick("Sound", !muted, [[true, "On"], [false, "Off"]], (v) => v === muted && mute());
    slide("Sounds", q.sound, (v) => change((s) => (s.sound = v)));
    slide("Music", q.music, (v) => change((s) => (s.music = v)));
    if (ghosts.count()) {
      const b = el("button", `Forget ${ghosts.count()} ghost${ghosts.count() > 1 ? "s" : ""}`);
      b.addEventListener("click", () => {
        ghosts.clear();
        b.textContent = "Forgotten";
        b.disabled = true;
      });
      row("Saved ghosts", b);
    }
    $("s-rows").replaceChildren(...rows);
  }

  private whereAmI(dt: number, x: number, z: number) {
    let best = "", near = 1e9;
    for (const b of this.plan.blocks) {
      const d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) + Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2) * 0.05;
      if (d < near) {
        near = d;
        best = b.name;
      }
    }
    if (x > ROAD_X[5] + HALF_X[5]) best = "Lake Ghat";
    // Between two districts the old name simply stays.
    if (!inTown(x, z)) best = districtAt(x, z)?.name ?? this.street;
    if (best === this.street) return void (this.since = 0);
    if (best !== this.candidate) {
      this.candidate = best;
      this.since = 0;
    }
    this.since += dt;
    if (this.since < 0.5) return;
    this.street = best;
    this.place.textContent = best;
    replay(this.place);
  }

  private drawMini(x: number, z: number, heading: number, dots: readonly Dot[]) {
    const c = this.map;
    const g = c.getContext("2d")!;
    const s = c.width;
    g.save();
    g.clearRect(0, 0, s, s);
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#c99a66";
    g.fillRect(0, 0, s, s);
    const sky = this.sky, k = s / (sky ? 400 : 190);
    g.translate(s / 2, s * 0.6);
    g.scale(k, k);
    // The map turns, so "up" is always the way you are facing.
    g.rotate(heading + Math.PI);
    g.drawImage(this.mapImage, -x - 260, -z - 260, 520, 520);
    if (!sky) {
      // Country roads near us.
      g.lineJoin = g.lineCap = "round";
      for (const r of this.land.roads) {
        g.beginPath();
        let on = false;
        for (let i = 0; i < r.spots.length; i += 2) {
          const q = r.spots[i]!;
          if (Math.abs(q.x - x) > 130 || Math.abs(q.z - z) > 130) on = false;
          else if (on) g.lineTo(q.x - x, q.z - z);
          else {
            g.moveTo(q.x - x, q.z - z);
            on = true;
          }
        }
        g.strokeStyle = r.kind === "track" || r.kind === "hill" ? "#f0dcae" : "#fff6df";
        g.lineWidth = r.half * 2;
        g.stroke();
      }
    }
    if (sky) {
      // The city is far below; the roads in the sky are bright.
      g.fillStyle = "rgb(60 24 60 / 0.62)";
      g.fillRect(-400, -400, 800, 800);
      for (const [color, more] of [["#a3222c", 5], ["#ffd23f", 0]] as const) for (const l of sky.lines) {
        g.beginPath();
        l.p.forEach((q, i) => (i ? g.lineTo(q.x - x, q.z - z) : g.moveTo(q.x - x, q.z - z)));
        g.strokeStyle = l.flat && !more ? "#f0a51e" : color;
        g.lineWidth = (l.flat ? l.w * 2 : 9) + more;
        g.lineJoin = "round";
        g.stroke();
      }
    }
    if (this.track) {
      g.beginPath();
      this.track.forEach((q, i) => (i ? g.lineTo(q.x - x, q.z - z) : g.moveTo(q.x - x, q.z - z)));
      g.closePath();
      g.lineJoin = "round";
      g.strokeStyle = "#a3222c";
      g.lineWidth = 9;
      g.stroke();
      g.strokeStyle = "#ffd23f";
      g.lineWidth = 5;
      g.stroke();
    }
    for (const d of dots) {
      // Things outside the map are shown at its edge.
      let dx = d.x - x, dz = d.z - z;
      const a = heading + Math.PI, ca = Math.cos(a), sa = Math.sin(a);
      const sx = dx * ca - dz * sa, sy = dx * sa + dz * ca + (sky ? 40 : 19);
      const l = Math.hypot(sx, sy), m = sky ? 176 : 84;
      if (l > m) {
        const ex = (sx / l) * m, ey = (sy / l) * m - (sky ? 40 : 19);
        dx = ex * ca + ey * sa;
        dz = -ex * sa + ey * ca;
      }
      g.beginPath();
      g.arc(dx, dz, (d.big ? 7.5 : 5) * (sky ? 2 : 1), 0, Math.PI * 2);
      g.fillStyle = d.color;
      g.strokeStyle = "#5a0f16";
      g.lineWidth = 2;
      g.fill();
      g.stroke();
    }
    g.restore();
    g.save();
    g.translate(s / 2, s * 0.6);
    g.scale(s / 150, s / 150);
    g.beginPath();
    g.moveTo(0, -10);
    g.lineTo(7.5, 8);
    g.lineTo(0, 4);
    g.lineTo(-7.5, 8);
    g.closePath();
    g.fillStyle = "#a3222c";
    g.strokeStyle = "#fff6df";
    g.lineWidth = 2.5;
    g.stroke();
    g.fill();
    g.restore();
  }
}

const nth = (n: number) => `${n}${["st", "nd", "rd"][n - 1] ?? "th"}`;
/** With hundredths, for records. */
export const clock2 = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
function set(id: string, text: string) {
  const e = $(id);
  if (e.textContent !== text) e.textContent = text;
}

/** Start a CSS animation again from its first frame. */
function replay(el: HTMLElement, name = "on") {
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}

function drawMap(plan: CityPlan): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 1040;
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  g.translate(260, 260);
  const rect = (color: string, x0: number, x1: number, z0: number, z1: number) => {
    g.fillStyle = color;
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
  };
  rect("#c99a66", -260, 260, -260, 260);
  rect("#3f9aa3", LAKE_X + 4, 260, -260, 260);
  rect("#ead7b0", ROAD_X[5]! + 7, LAKE_X + 4, -200, 205);
  ROAD_X.forEach((x, i) => rect("#fff6df", x - HALF_X[i]!, x + HALF_X[i]!, ROAD_Z[0]! - 7, ROAD_Z[5]! + 7));
  ROAD_Z.forEach((z, j) => rect("#fff6df", ROAD_X[0]! - 7, ROAD_X[5]! + 7, z - HALF_Z[j]!, z + HALF_Z[j]!));
  for (const b of plan.blocks) rect(b.kind === "park" ? "#8fb158" : b.kind === "chowk" ? "#f3cf85" : b.kind === "temple" ? "#f0b45e" : b.kind === "yard" ? "#d3a469" : "#e2c08f", b.x0, b.x1, b.z0, b.z1);
  for (const b of plan.buildings) rect("#b98a62", b.x0, b.x1, b.z0, b.z1);
  rect("#f2b632", -118, 102, 40.6, 49.4);
  rect("#fff6df", -118, 102, 41.6, 48.4);
  const dot = (x: number, z: number, color: string, r: number) => {
    g.beginPath();
    g.arc(x, z, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  dot(CHOWK.x, CHOWK.z, "#a3222c", 7);
  const t = plan.blocks.find((b) => b.kind === "temple")!;
  dot((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2 - 4, "#e8642c", 9);
  return c;
}
