/** Work on the streets: running from the police and driving for the taxi company. Joins the rules with picture, sound and words. */
import type { Sound } from "./audio";
import type { Chase } from "./render/chase";
import { Patrol, Spot } from "./render/patrol";
import { count } from "./progress";
import type { Save } from "./save";
import { CASES, Police } from "./sim/police";
import type { Cause } from "./sim/reactions";
import { STEP, type Rickshaw } from "./sim/rickshaw";
import type { Stop } from "./sim/rides";
import { Rng } from "./sim/rng";
import { bill, COMPANY, KINDS, offers, Taxi, type Bill, type Job } from "./sim/taxi";
import type { World } from "./sim/world";
import { clock2, type Dot, type Hud, type Report } from "./ui/hud";

export interface JobHost {
  save(): Save;
  earn(money: number, xp: number): void;
  remark(cause: Cause): void;
  /** Somebody sits down in the back, or a parcel. Null: the seat is free again. */
  seat(job: Job | null): void;
  mood(): number;
  report(r: Report, next: (() => void) | null, again: () => void, list: () => void): void;
  /** Go to the list of cases or of jobs. */
  list(what: "chase" | "taxi"): void;
  after(t: number, run: () => void): void;
}

export class CityJobs {
  readonly police: Police;
  readonly patrol: Patrol;
  private readonly spot: Spot;
  taxi: Taxi | null = null;
  /** Number of the police case that is running, or null for trouble you found by yourself. */
  caseNo: number | null = null;
  offers: Job[] = [];
  private readonly rng = new Rng(Date.now());
  private rammed = 0;

  constructor(private readonly world: World, private readonly player: Rickshaw, private readonly hud: Hud, private readonly sound: Sound, private readonly chase: Chase, private readonly stops: () => readonly Stop[], private readonly host: JobHost, low: boolean) {
    this.police = new Police(world);
    this.patrol = new Patrol(low);
    this.spot = new Spot("#ff9a2c", low);
    this.patrol.group.add(this.spot.group);
  }
  get busy() {
    return !!this.taxi || this.caseNo !== null;
  }

  /* ----------------------------------------------------------------- police */

  startCase(n: number) {
    this.stop();
    this.caseNo = n;
    const c = CASES[n]!;
    this.police.start(c.level, this.player);
    this.police.events.length = 0;
    this.patrol.save(this.police);
    this.hud.chapter(c.name, "Get away!");
    this.hud.say("Break the line of sight and stay hidden. Lanes and yards help.", 5);
    this.sound.music.play("arcade");
    this.sound.music.energy = 1;
  }
  /** Bumps in traffic, close to the law. Only in the free city. */
  trouble(k: number) {
    if (this.caseNo === null && this.host.save().done.length) this.police.crime(k, this.player);
  }
  stop() {
    this.police.stop();
    this.world.fences = [];
    this.caseNo = null;
    if (this.taxi) this.host.seat(null);
    this.taxi = null;
    this.spot.show(null);
    this.hud.wanted(null);
    this.hud.setGoal("");
  }

  step(speed: number) {
    const o = this.police, p = this.player;
    this.patrol.save(o);
    const was = o.level;
    o.step(p);
    this.world.fences = o.fences;
    this.rammed = Math.max(0, this.rammed - STEP);
    for (const e of o.events.splice(0)) {
      if (e.type === "wanted") {
        this.sound.badge();
        this.hud.banner(`Wanted: ${"★".repeat(e.level)}`);
        this.host.remark("police");
        if (e.level === 1 && was === 0 && this.caseNo === null) this.hud.say("The police are after you! Get out of their sight.", 4);
      } else if (e.type === "hidden") this.hud.say("They lost you. Stay hidden!", 2.5);
      else if (e.type === "seen") this.hud.say("They see you!", 1.6);
      else if (e.type === "block") this.hud.say("Road block ahead! There is a gap.", 2.6);
      else if (e.type === "ram" && this.rammed <= 0) {
        this.rammed = 0.4;
        this.sound.crash(e.force);
        this.chase.kick(Math.min(0.35, e.force * 0.025));
      } else if (e.type === "escaped") this.escaped(e.level, e.time);
      else if (e.type === "busted") this.busted(e.level);
    }
    const t = this.taxi;
    if (!t) return;
    t.step(STEP, { x: p.x, z: p.z, speed });
    for (const e of t.events.splice(0)) {
      if (e.type === "stop") {
        if (e.index === 0) {
          this.host.seat(t.job);
          this.sound.piece(1);
          this.hud.say(KINDS[t.job.kind].goods ? "Loaded. Off you go!" : `${t.job.who} is in. Off you go!`, 2.4);
        } else {
          this.sound.piece(Math.min(8, e.index + 2));
          if (!e.last) this.hud.say("Next stop!", 1.8);
        }
      } else this.finished(e.type);
    }
  }

  private escaped(level: number, time: number) {
    const s = this.host.save(), n = this.caseNo;
    s.chase.escapes++;
    count(s, "escapes", 1);
    this.sound.fanfare(3);
    if (n === null) {
      this.host.earn(level * 20, level * 25);
      this.hud.chapter("You got away", `+ ₹${level * 20}`);
      return;
    }
    const c = CASES[n]!, old = s.chase.best[n], gold = time <= c.gold, first = old === undefined, pay = Math.round((first ? c.pay : c.pay / 3) * (gold ? 1.25 : 1)), xp = first ? c.xp : Math.round(c.xp / 3);
    s.chase.best[n] = Math.min(old ?? 1e9, Math.round(time * 100) / 100);
    this.caseNo = null;
    this.hud.chapter("Escaped!", c.name);
    this.host.after(1.6, () => {
      this.stop();
      const next = CASES[n + 1] ? n + 1 : null;
      this.host.report({
        title: "You got away!", medal: gold ? 3 : 2, medalText: gold ? "Like the wind: gold" : `Gold under ${c.gold} seconds`,
        rows: [["Case", c.name], ["Time", clock2(time), first || time < old], ["Best time", clock2(s.chase.best[n]!)], ["Stars", "★".repeat(level)]], pay, xp, news: first && next !== null ? [`New case: ${CASES[next]!.name}`] : [], next: next !== null ? CASES[next]!.name : null,
      }, next !== null ? () => this.startCase(next) : null, () => this.startCase(n), () => this.host.list("chase"));
      this.host.earn(pay, xp);
    });
  }
  private busted(level: number) {
    const s = this.host.save(), n = this.caseNo;
    this.sound.lost();
    this.chase.kick(0.3);
    const fine = Math.min(s.money, level * 15);
    if (n === null) {
      s.money -= fine;
      this.host.earn(0, 0);
      this.hud.chapter("Caught!", fine ? `Fine: ₹${fine}` : "A stern look");
      return;
    }
    this.caseNo = null;
    this.hud.chapter("Caught!", "Not this time");
    this.host.after(1.6, () => {
      this.stop();
      this.host.report({ title: "Caught!", medal: 0, medalText: "The inspector smiles under his moustache.", rows: [["Case", CASES[n]!.name], ["Stars", "★".repeat(level)]], pay: 0, xp: 0, news: ["Tip: turn into a lane right after a corner"], next: null }, null, () => this.startCase(n), () => this.host.list("chase"));
    });
  }

  /* ------------------------------------------------------------------- taxi */

  refresh() {
    this.offers = offers(this.stops(), this.host.save().taxi.level, this.player, this.rng);
  }
  take(job: Job) {
    this.stop();
    this.taxi = new Taxi(job);
    this.hud.chapter(KINDS[job.kind].name, `₹${job.pay}`);
    this.hud.say(`Drive to ${job.stops[0]!.name}`, 3);
  }
  bump(force: number) {
    this.taxi?.bump(force);
  }
  private finished(how: "done" | "late" | "broken") {
    const t = this.taxi!, job = t.job, s = this.host.save(), mood = this.host.mood(), b: Bill | null = how === "done" ? bill(job, t.time, mood, t.bumps) : null;
    const xp = b ? job.xp + b.stars * 4 : 4;
    if (b) {
      s.taxi.jobs++;
      count(s, "jobs", 1);
      s.taxi.earned += b.total;
      if (b.stars === 3) s.taxi.perfect++;
      this.sound.fanfare(b.stars);
    } else this.sound.lost();
    this.stop();
    const line = (n: number) => `${n < 0 ? "−" : "+"} ₹${Math.abs(n)}`;
    const rows: Report["rows"] = b ? [["Fare", `₹${b.base}`], ["Time", line(b.time), b.time > 0], ...(KINDS[job.kind].goods ? [] : [["Mood", `${Math.round(mood)} %  ${line(b.mood)}`, mood >= 70] as const]), ["Bumps", b.bumps ? line(b.bumps) : "None", !b.bumps]] : [["Job", KINDS[job.kind].name], ["Bumps", String(t.bumps)]];
    this.host.earn(b?.total ?? 0, xp);
    this.host.after(0.9, () => this.host.report({
      title: b ? "Job done!" : how === "late" ? "Too late" : "Everything broke", medal: b ? b.stars : 0, medalText: b ? "★".repeat(b.stars) + "☆".repeat(3 - b.stars) : how === "late" ? "They took another rickshaw." : "That was a lot of glass.", rows, pay: b?.total ?? 0, xp, news: [`${COMPANY[s.taxi.level - 1]!.name}: ${s.taxi.jobs} jobs, ₹${s.taxi.earned.toLocaleString("en-IN")}`], next: "More jobs",
    }, () => this.host.list("taxi"), () => this.take({ ...job }), () => this.host.list("taxi")));
  }

  /* ------------------------------------------------------------------- show */

  /** Where the arrow points. */
  get aim(): { x: number; z: number } | null {
    return this.taxi && !this.taxi.over ? this.taxi.target : null;
  }
  dots(): Dot[] {
    const out: Dot[] = this.police.cops.map((c, i) => ({ x: c.car.x, z: c.car.z, color: Math.sin(this.police.time * 9 + i) > 0 ? "#ff3b3b" : "#2f6bff" }));
    for (const b of this.police.blocks) out.push({ x: b.x, z: b.z, color: "#fff1cf" });
    const a = this.aim;
    if (a) out.push({ ...a, color: "#ff9a2c", big: true });
    return out;
  }
  /** 0 to 1. */
  get siren() {
    return this.police.cops.reduce((m, c) => Math.max(m, 1 - Math.hypot(c.car.x - this.player.x, c.car.z - this.player.z) / 110), 0);
  }
  draw(dt: number, k: number) {
    const o = this.police, t = this.taxi, a = this.aim;
    this.patrol.update(dt, k, o);
    this.spot.show(a ? { x: a.x, y: this.world.groundHeight(a.x, a.z, 0.5), z: a.z } : null, t?.load ?? 0);
    this.hud.wanted(o.level ? { level: o.level, state: o.state, escape: o.escape, grab: o.grab } : null);
    if (t) {
      const last = t.at === t.job.stops.length - 1, words = t.at === 0 ? `Pick up at ${t.target.name}` : `${last ? "Deliver to" : "Stop at"} ${t.target.name}`;
      this.hud.setGoal(t.job.limit && t.at > 0 ? `${words} · ${Math.ceil(t.left)} s` : words, t.job.stops.length > 2 ? t.at : 0, t.job.stops.length > 2 ? t.job.stops.length : 0);
    } else if (this.caseNo !== null) this.hud.setGoal(CASES[this.caseNo]!.name);
  }
}
