/** Everything on the glass: map, money, goals, speech, results, garage, title and pause screens. */
import { HORNS, PAINTS, type Save } from "../save";
import { CHOWK, HALF_X, HALF_Z, LAKE_X, ROAD_X, ROAD_Z, type CityPlan } from "../sim/plan";
import { CUPS, isOpen, LEVELS, PARTS, type CupId, type PartId, type Race } from "../sim/race";
import { STORIES, STORY_ORDER, type Result } from "../sim/rides";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export type ScreenName = "loading" | "title" | "play" | "pause" | "garage" | "result" | "wait" | "race" | "podium";
export interface Dot { x: number; z: number; color: string; big?: boolean }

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

  constructor(private readonly plan: CityPlan) {
    this.mapImage = drawMap(plan);
  }

  screen(name: ScreenName) {
    document.body.dataset.screen = name;
    for (const id of ["title", "pause", "garage", "result", "race", "podium"]) $(id).toggleAttribute("inert", name !== id);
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
  muted(on: boolean) {
    for (const b of document.querySelectorAll<HTMLElement>("[data-mute] span")) b.textContent = on ? "Sound: off" : "Sound: on";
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
    $("money").textContent = $("g-money").textContent = $("race-money").textContent = money.toLocaleString("en-IN");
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

  result(r: Result, face: string) {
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

  garage(save: Save, pick: (kind: "paint" | "horn", id: string) => void) {
    const shelf = (id: string, kind: "paint" | "horn", list: readonly { id: string; name: string; price: number; body?: string; roof?: string }[], now: string) => $(id).replaceChildren(...list.map((q) => {
      const b = document.createElement("button");
      const owned = save.owned.includes(q.id);
      b.setAttribute("aria-pressed", String(q.id === now));
      if (q.body) {
        const dot = document.createElement("i");
        dot.style.background = `linear-gradient(${q.roof} 50%, ${q.body} 50%)`;
        b.append(dot);
      }
      const t = document.createElement("span"), p = document.createElement("small");
      t.textContent = q.name;
      p.textContent = q.id === now ? "In use" : owned ? "Yours" : `₹${q.price.toLocaleString("en-IN")}`;
      t.append(p);
      b.append(t);
      b.addEventListener("click", () => pick(kind, q.id));
      return b;
    }));
    shelf("paints", "paint", PAINTS, save.paint);
    shelf("horns", "horn", HORNS, save.horn);
    this.purse(save.money);
  }

  /* ------------------------------------------------------------------ races */

  /** The line of the race on the round map. */
  track: readonly { x: number; z: number }[] | null = null;

  races(save: Save, go: (id: CupId) => void, buy: (id: PartId) => void) {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", name = "") => {
      const e = document.createElement(tag);
      e.textContent = text;
      if (name) e.className = name;
      return e;
    };
    const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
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
    $("parts").replaceChildren(...PARTS.map((p) => {
      const level = save.tune[p.id], price = p.prices[level];
      const box = el("article"), text = el("div"), dots = el("span", "", "dots");
      dots.append(...Array.from({ length: LEVELS }, (_, i) => el("i", "", i < level ? "on" : "")));
      dots.setAttribute("role", "img");
      dots.setAttribute("aria-label", `Level ${level} of ${LEVELS}`);
      text.append(el("b", p.name), el("small", p.about), dots);
      const b = el("button", price ? rupees(price) : "Best", "plain solid");
      b.disabled = !price || save.money < price;
      b.setAttribute("aria-label", price ? `${p.name} level ${level + 1} for ${rupees(price)}` : `${p.name}: best level`);
      b.addEventListener("click", () => buy(p.id));
      box.append(text, b);
      return box;
    }));
    this.purse(save.money);
  }
  raceBar(r: Race | null) {
    $("racebar").hidden = !r;
    document.body.classList.toggle("racing", !!r);
    if (!r) return;
    const t = Math.max(0, r.me.time ?? r.clock);
    set("rb-place", String(r.place));
    set("rb-lap", r.cup.laps > 1 ? `Lap ${r.lapNow}/${r.cup.laps}` : `${Math.max(0, Math.min(99, Math.floor((r.me.total / r.distance) * 100)))}%`);
    set("rb-time", clock(t));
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
  podium(r: Race, prize: number, opened: string) {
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
    this.screen("podium");
  }

  update(dt: number, p: { x: number; z: number; heading: number; speed: number; drift: number; level: 0 | 1 | 2; drifting: boolean; boosting: boolean }, dots: readonly Dot[], city = true) {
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
    if (this.tipTimer > 0 && (this.tipTimer -= dt) <= 0) this.tip.classList.remove("on");
    if (this.speechTimer > 0 && (this.speechTimer -= dt) <= 0) this.speech.classList.remove("on");
    if (city) this.whereAmI(dt, p.x, p.z);
    this.mapTimer -= dt;
    if (this.mapTimer <= 0) {
      this.mapTimer = 1 / 20;
      this.drawMini(p.x, p.z, p.heading, dots);
    }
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
    const k = s / 190;
    g.translate(s / 2, s * 0.6);
    g.scale(k, k);
    // The map turns, so "up" is always the way you are facing.
    g.rotate(heading + Math.PI);
    g.drawImage(this.mapImage, -x - 260, -z - 260, 520, 520);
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
      const sx = dx * ca - dz * sa, sy = dx * sa + dz * ca + 19;
      const l = Math.hypot(sx, sy), m = 84;
      if (l > m) {
        const ex = (sx / l) * m, ey = (sy / l) * m - 19;
        dx = ex * ca + ey * sa;
        dz = -ex * sa + ey * ca;
      }
      g.beginPath();
      g.arc(dx, dz, d.big ? 7.5 : 5, 0, Math.PI * 2);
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
