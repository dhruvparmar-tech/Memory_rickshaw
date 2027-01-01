/** Sky Stunt: joins the rules in sim/sky, the picture in render/sky, the camera, the sound and the words on the screen. */
import { Group, Matrix4, Object3D } from "three";
import type { Sound } from "./audio";
import type { Chase } from "./render/chase";
import type { Movers } from "./render/movers";
import type { RickshawModel } from "./render/rickshaw-model";
import { ghosts } from "./ghosts";
import { GhostView } from "./render/ghost";
import { RickshawModel as Model } from "./render/rickshaw-model";
import { basis } from "./render/sky/road";
import { RIVALS } from "./sim/race";
import type { Ghost } from "./sim/ghost";
import { SkyView, type SkyLook } from "./render/sky/view";
import type { Stage } from "./render/stage";
import type { Settings } from "./save";
import { clamp, STEP } from "./sim/rickshaw";
import { levelOf, type SkyLevel, type SkyLevelId } from "./sim/sky/levels";
import { drawPark, PARK_TASKS, SQUARES, TASK_TIME, type ParkTask } from "./sim/sky/park";
import { SKY, type SkyInput, type SkyTune } from "./sim/sky/rig";
import { arenaOf, COUNTDOWN, SkyRun, type RunEvent } from "./sim/sky/run";
import { turns } from "./sim/stunts";
import { add, dot, len, lerp, mul, sub, unit, type V3 } from "./sim/sky/vec";
import type { Hud } from "./ui/hud";

export type Place = SkyLevelId | "park";
/** What the game does with the things that happen up here: money, records, screens. */
export interface SkyHost {
  coin(kind: "coin" | "marigold", id: string): void;
  finished(level: SkyLevel, run: SkyRun): void;
  lost(level: SkyLevel, run: SkyRun): void;
  task(t: ParkTask): void;
  square(name: string): void;
  tally(run: SkyRun): void;
  /** Put back on the road. */
  back(): void;
}
const LIGHT: Record<SkyLook, "day" | "gold" | "dusk" | "night"> = { day: "day", gold: "gold", dusk: "dusk", night: "night" };
const M = new Matrix4();

export class SkyMode {
  readonly view: SkyView;
  run: SkyRun | null = null;
  place: Place = "park";
  level: SkyLevel | null = null;
  /** The challenge that is running in the park. */
  task: { t: ParkTask; left: number; drift: number } | null = null;
  private was = { p: [0, 0, 0] as V3, fwd: [0, 0, 1] as V3, up: [0, 1, 0] as V3 };
  /** From the wheels to the point the rickshaw turns around in the air. */
  private off: V3 = [0, 0, 0];
  private lean = 0;
  private leanV = 0;
  private dip = 0;
  private dipV = 0;
  private emit = 0;
  private near = "";
  private nitroOn = false;
  private readonly seat = new Object3D();
  private tune: SkyTune | null = null;
  done: string[] = [];
  /** Your own earlier run, and how far behind it you are. */
  ghost: Ghost | null = null;
  gap: number | null = null;
  private readonly ghostView: GhostView;
  private cast: Model[] = [];
  /** Steel body, from the workshop. */
  tough = 0;
  /** My place on the grid of an online race, or undefined. Then there are no rivals and no ghost: the others are real. */
  slot: number | undefined;
  /** How many take part in an online derby, or 0. */
  arena = 0;

  constructor(
    private readonly stage: Stage, private readonly chase: Chase, private readonly model: RickshawModel, private readonly movers: Movers,
    private readonly hud: Hud, private readonly sound: Sound, private readonly settings: () => Settings, private readonly host: SkyHost,
    dot: ConstructorParameters<typeof SkyView>[1], private readonly low: boolean, private readonly art: ConstructorParameters<typeof Model>[0],
  ) {
    this.ghostView = new GhostView(art, low, { id: "", ...RIVALS[0]! });
    this.view = new SkyView(movers.smoke, dot, low);
    stage.add(this.view.group as Group);
    this.view.group.add(this.ghostView.root);
    this.seat.position.set(0, 1.45, 0.13);
    model.body.add(this.seat);
  }

  /** Build a place. The first visit also builds the land, so the caller shows a waiting screen. */
  async open(place: Place, tune: SkyTune, kept: readonly string[], done: readonly string[], soft: () => Promise<void>, slot?: number, many = 0) {
    this.place = place;
    this.slot = slot;
    this.arena = many;
    this.level = place === "park" ? null : levelOf(place);
    this.tune = tune;
    this.done = [...done];
    const look: SkyLook = this.level?.light ?? "day";
    this.run = this.fresh(this.level ? this.level.draw() : drawPark(), tune);
    while (this.cast.length < this.run.rivals.length) {
      const m = new Model(this.art, this.low, { id: "", ...RIVALS[this.cast.length + 1]! }, true);
      this.cast.push(m);
      this.view.group.add(m.root);
    }
    this.stage.reset();
    this.stage.high = true;
    this.stage.light(LIGHT[look], true);
    this.view.open(this.run, look, kept, `${place}:`);
    this.start();
    await soft();
    this.stage.update(0, 0, 0);
    await this.stage.renderer.compileAsync(this.stage.scene, this.chase.camera);
    await soft();
  }
  private fresh(layout: ConstructorParameters<typeof SkyRun>[0], tune: SkyTune) {
    const l = this.level;
    return new SkyRun(layout, tune, !l, { slot: this.slot, rivals: this.slot === undefined ? l?.rivals : 0, size: l?.size, smash: l?.smash, limit: l?.limit, arena: this.arena || undefined, derby: this.arena ? undefined : l?.derby, tough: this.tough });
  }
  private start() {
    const run = this.run!;
    this.ghost = this.level && this.slot === undefined ? ghosts.get(this.place, this.settings().ghost) : null;
    this.gap = null;
    this.model.root.scale.setScalar(run.rig.size);
    this.cast.forEach((m, i) => {
      m.root.visible = i < run.rivals.length;
      m.wreck(0);
    });
    this.model.wreck(0);
    this.task = null;
    this.near = "";
    this.lean = this.leanV = this.dip = this.dipV = 0;
    this.off = [0, 0, 0];
    this.save();
    this.chase.skySnap(run.rig);
    this.hud.sky = { lines: run.layout.ribbons.map((r) => ({ w: r.nodes[0]!.w, flat: r.nodes[0]!.paint === "plaza", p: r.nodes.filter((_, i) => i % 3 === 0 || i === r.nodes.length - 1).map((n) => ({ x: n.p[0], z: n.p[2] })) })) };
    this.view.mark(this.done, null);
    // One step so the coins and gates are in place before the first picture.
    this.view.update(0, run, run.rig.p);
  }
  /** The same place again, without building it again. */
  restart(kept: readonly string[]) {
    if (!this.run || !this.tune) return;
    this.run = this.fresh(this.run.layout, this.tune);
    this.run.layout.coins.forEach((c, i) => {
      if (c.kind === "marigold" && kept.includes(`${this.place}:${i}`)) this.run!.got[i] = true;
    });
    this.view.fresh();
    this.start();
  }
  close() {
    this.run = null;
    this.task = null;
    this.ghost = null;
    this.model.root.scale.setScalar(1);
    this.model.wreck(0);
    this.hud.health(null);
    this.view.close();
    this.hud.sky = null;
    this.stage.high = false;
    this.nitroOn = false;
  }
  /** The light of this place again, after a visit to the garage. */
  relight() {
    this.stage.light(LIGHT[this.level?.light ?? "day"], true);
  }
  /** Challenges that are still open, for the round map. */
  dots() {
    return PARK_TASKS.map((t) => ({ x: (this.task?.t === t && t.to ? t.to : t.at)[0], z: (this.task?.t === t && t.to ? t.to : t.at)[2], color: this.task?.t === t ? "#ffffff" : this.done.includes(t.id) ? "#3f9a5f" : "#ff5fa0", big: !this.done.includes(t.id) }));
  }
  respawn() {
    const run = this.run;
    if (!run || run.clock < 0 || run.finished !== null) return;
    run.respawn();
  }

  private save() {
    const r = this.run!.rig;
    this.was = { p: r.p, fwd: r.fwd, up: r.up };
  }

  step(input: SkyInput) {
    const run = this.run!;
    this.save();
    run.step(input);
    for (const e of run.events.splice(0)) this.on(e);
    for (const e of run.book.events.splice(0)) this.hud.stunt(e, this.sound);
    const r = run.rig;
    if (r.burning && !this.nitroOn) {
      this.sound.nitro();
      this.chase.kick(0.1);
    }
    this.nitroOn = r.burning;
    this.springs(input);
    this.dust();
    if (run.free) this.park();
    else if (this.ghost && run.running && Math.floor(run.time * 60) % 12 === 0) this.gap = this.ghost.gap(run.clock, r.p);
    this.host.tally(run);
  }

  private on(e: RunEvent) {
    const run = this.run!, r = run.rig, hud = this.hud, snd = this.sound;
    switch (e.type) {
      case "count":
        hud.count(String(e.left));
        return snd.count(e.left);
      case "go":
        hud.count("GO!");
        return snd.count(0);
      case "gate": {
        if (run.free) return;
        snd.gate();
        hud.split(e.index + 1, e.total, e.time);
        return this.burst(r.p, ["#2fe0c4", "#ffd23f"], 26);
      }
      case "missed":
        snd.gate(false);
        return hud.say("You missed a gate. Press R to go back.", 3);
      case "coin": {
        const c = run.layout.coins[e.index]!;
        if (e.kind === "coin") snd.coin();
        else {
          snd.flower();
          hud.chapter("Hidden treasure", "Golden marigold!");
        }
        this.burst(c.p, e.kind === "coin" ? ["#ffd23f", "#fff0a8"] : ["#ff8a1c", "#ffd23f"], e.kind === "coin" ? 9 : 40);
        return this.host.coin(e.kind, `${this.place}:${e.index}`);
      }
      case "jump":
        if (e.speed > 18) snd.jump();
        return;
      case "land": {
        const k = Math.min(1, e.landing.force / 26);
        this.dipV -= 1.2 + k * 4.6;
        this.leap = e.landing.distance;
        this.flips = turns(e.landing.flip) + turns(e.landing.roll);
        snd.land(4 + k * 10);
        this.chase.kick(0.05 + k * 0.3);
        this.puff(r.p, r.up, 6 + Math.round(k * 18), 3 + k * 6);
        if (k > 0.45) this.sparks(add(r.p, r.fwd, -1), 10);
        return;
      }
      case "crash":
        snd.crash(12);
        this.chase.kick(0.5);
        this.dipV -= 7;
        this.leanV += (Math.random() - 0.5) * 9;
        this.puff(r.p, r.up, 26, 9);
        this.sparks(r.p, 34);
        return hud.say("Ouch! Land on your wheels.", 2);
      case "hit":
        snd.crash(e.force);
        this.chase.kick(Math.min(0.3, e.force * 0.02));
        this.leanV += (Math.random() - 0.5) * e.force * 0.25;
        return this.sparks(e.at, Math.min(20, 4 + e.force));
      case "knock":
        snd.crash(8 + e.force);
        this.chase.kick(0.35);
        this.leanV += (Math.random() - 0.5) * 6;
        return this.sparks(e.at, 22);
      case "pad":
        snd.boost(2);
        return this.chase.kick(0.08);
      case "charge":
        return snd.charge(e.level);
      case "drift":
        return snd.boost(e.level);
      case "empty":
        return;
      case "fall":
        snd.fall();
        return hud.fade(true);
      case "back":
        hud.fade(false);
        this.save();
        this.off = [0, 0, 0];
        this.host.back();
        return this.chase.skySnap(r);
      case "lost":
        snd.lost();
        return this.host.lost(this.level!, run);
      case "smash": {
        const t = run.layout.toys![e.index]!;
        snd.prop(t.kind === "tree" || t.kind === "stall" ? "crate" : t.kind === "car" || t.kind === "bus" ? "drum" : "pot");
        if (t.kind === "tower") snd.boom(5);
        this.chase.kick(t.kind === "tower" ? 0.3 : 0.1);
        for (let k = 0; k < (this.low ? 6 : 14); k++) this.movers.smoke.emit(t.p[0] + (Math.random() - 0.5) * t.r * 2, t.p[1] + Math.random() * t.h, t.p[2] + (Math.random() - 0.5) * t.r * 2, { vx: (Math.random() - 0.5) * 8, vy: 2 + Math.random() * 5, vz: (Math.random() - 0.5) * 8, size: 1.5, life: 0.9, grow: 1.8, color: "#e6d8c2", alpha: 0.4 });
        return;
      }
      case "place":
        return;
      case "smack": {
        const near = e.to.rival === null || e.by.rival === null, k = Math.min(1, e.force / 32);
        if (near) {
          snd.crash(6 + e.force * 0.5);
          this.chase.kick(0.08 + k * 0.4);
          this.leanV += (Math.random() - 0.5) * 9 * k;
        } else if (len(sub(e.at, r.p)) < 40) snd.crash(4);
        return this.sparks(e.at, 8 + Math.round(k * 26));
      }
      case "wreck": {
        const me = e.who.rival === null;
        snd.boom(me ? 2 : 14);
        this.chase.kick(me ? 0.5 : 0.2);
        this.burst(e.who.rig.p, ["#ff8a1c", "#ffd23f"], 46);
        for (let n = 0; n < 16; n++) this.movers.smoke.emit(e.who.rig.p[0], e.who.rig.p[1] + 1, e.who.rig.p[2], { vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 6, size: 1.6, life: 2, grow: 2.4, color: "#3a3440", alpha: 0.5 });
        return me ? hud.say("You are out!", 2) : hud.chapter(e.by?.rival === null ? "You wrecked" : "Out", e.who.name);
      }
      case "finish": {
        for (let k = 0; k < 4; k++) this.burst(add(r.p, [(k - 1.5) * 4, 5 + k, 0]), [["#ffd23f", "#ff5fa0"], ["#2fe0c4", "#ffffff"]][k % 2] as [string, string], 40);
        return this.host.finished(this.level!, run);
      }
    }
  }

  /** A crash in an online derby. `mine`: I am in it. */
  bang(at: V3, force: number, mine: boolean) {
    const k = Math.min(1, force / 32);
    if (mine) {
      this.sound.crash(6 + force * 0.5);
      this.chase.kick(0.08 + k * 0.4);
      this.leanV += (Math.random() - 0.5) * 9 * k;
    } else if (len(sub(at, this.run!.rig.p)) < 40) this.sound.crash(4);
    this.sparks(at, 8 + Math.round(k * 26));
  }
  boom(p: V3, mine: boolean) {
    this.sound.boom(mine ? 2 : 14);
    this.chase.kick(mine ? 0.5 : 0.2);
    this.burst(p, ["#ff8a1c", "#ffd23f"], 46);
    for (let n = 0; n < 16; n++) this.movers.smoke.emit(p[0], p[1] + 1, p[2], { vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 6, size: 1.6, life: 2, grow: 2, color: "#2b2730", alpha: 0.6 });
  }
  /** Everybody's health in an online derby, me first. Broken rickshaws look and drive like it. */
  brawl(list: readonly { name: string; health: number; me: boolean }[], dt: number) {
    const run = this.run!, mine = list[0]?.health ?? 100, r = run.rig;
    this.hud.health(list.map((f) => ({ ...f, out: f.health <= 0 })), Math.max(0, (this.level!.limit ?? 90) - Math.max(0, run.clock)));
    this.model.wreck(clamp((85 - mine) / 85, 0, 1));
    if (mine < 60 && Math.random() < dt * (mine <= 0 ? 16 : (60 - mine) * 0.35)) this.movers.smoke.emit(r.p[0] + r.fwd[0], r.p[1] + 1.1, r.p[2] + r.fwd[2], { vx: Math.random() - 0.5, vy: 1.6, vz: Math.random() - 0.5, size: 0.6, life: 1.3, grow: 2.4, color: mine < 30 ? "#2b2730" : "#a8a0a0", alpha: 0.45 });
    if (r.grounded && mine > 0 && mine < 45) r.v = mul(r.v, 1 - ((45 - mine) / 45) * 0.0045 * dt * 60);
  }

  /* -------------------------------------------------------------- open park */

  private park() {
    const run = this.run!, r = run.rig, hud = this.hud;
    const sq = SQUARES.find((q) => len(sub(q.p, r.p)) < q.r);
    if (sq && sq.name !== this.near) {
      hud.banner(sq.name);
      this.host.square(sq.name);
    }
    if (sq) this.near = sq.name;
    else if (this.near && r.airTime === 0 && !SQUARES.some((q) => len(sub(q.p, r.p)) < q.r + 20)) this.near = "";
    const now = this.task;
    if (!now) {
      const t = PARK_TASKS.find((q) => len(sub(q.at, r.p)) < 3.6);
      if (!t) return;
      this.task = { t, left: t.kind === "race" ? t.goal : TASK_TIME, drift: 0 };
      hud.chapter(t.text, t.name);
      this.sound.gate();
      this.view.mark(this.done, t.id);
      return;
    }
    const t = now.t;
    now.left -= STEP;
    let won = false;
    if (t.kind === "race") won = len(sub(t.to!, r.p)) < 16;
    else if (t.kind === "speed") won = r.speed * 3.6 >= t.goal;
    else if (t.kind === "drift") {
      now.drift = r.drifting && r.grounded ? now.drift + r.speed * STEP : 0;
      won = now.drift >= t.goal;
    } else if (t.kind === "jump") won = this.leap >= t.goal;
    else won = this.flips >= t.goal;
    this.leap = this.flips = 0;
    if (won) {
      if (!this.done.includes(t.id)) this.done.push(t.id);
      this.burst(add(r.p, r.up, 2), ["#ff5fa0", "#ffd23f"], 60);
      this.host.task(t);
    } else if (now.left <= 0) {
      hud.say("Time is up. Drive into the pink light to try again.", 3.5);
      this.sound.lost();
    } else return;
    this.task = null;
    this.view.mark(this.done, null);
  }
  /** The last landing, for the challenges. */
  leap = 0;
  flips = 0;

  /* ---------------------------------------------------------------- effects */

  private burst(p: V3, c: readonly [string, string] | string[], n: number) {
    for (let k = 0; k < (this.low ? n / 2 : n); k++) {
      const a = Math.random() * 6.283, v = 3 + Math.random() * 7;
      this.movers.smoke.emit(p[0], p[1] + 1, p[2], { vx: Math.cos(a) * v + this.run!.rig.v[0] * 0.4, vy: (Math.random() - 0.2) * 9, vz: Math.sin(a) * v + this.run!.rig.v[2] * 0.4, size: 0.34, life: 0.9, grow: -0.4, fall: 6, color: c[k % 2]!, alpha: 1, glow: 4 });
    }
  }
  private sparks(p: V3, n: number) {
    const v = this.run!.rig.v;
    for (let k = 0; k < n; k++) this.movers.smoke.emit(p[0], p[1] + 0.2, p[2], { vx: v[0] * 0.5 + (Math.random() - 0.5) * 11, vy: v[1] * 0.3 + 1 + Math.random() * 5, vz: v[2] * 0.5 + (Math.random() - 0.5) * 11, size: 0.13, life: 0.5, grow: -0.5, fall: 12, color: "#ffc04a", alpha: 1, glow: 5 });
  }
  private puff(p: V3, up: V3, n: number, spread: number) {
    const v = this.run!.rig.v;
    for (let k = 0; k < n; k++) this.movers.smoke.emit(p[0], p[1] + up[1] * 0.2, p[2], { vx: v[0] * 0.3 + (Math.random() - 0.5) * spread, vy: up[1] * (0.3 + Math.random()), vz: v[2] * 0.3 + (Math.random() - 0.5) * spread, size: 0.6, life: 0.9, grow: 2.4, color: "#e6dfd6", alpha: 0.34 });
  }
  private dust() {
    const r = this.run!.rig, jet = r.burning || (r.turbo > 0 && r.grounded), slide = r.drifting && r.grounded, brake = r.grounded && Math.abs(r.slide) > 4;
    if (!jet && !slide && !brake) return;
    this.emit += STEP * (jet ? 110 : 75) * (this.low ? 0.6 : 1);
    const q = (k: number) => (Math.random() - 0.5) * k;
    while (this.emit > 1) {
      this.emit--;
      const side = Math.random() < 0.5 ? -0.62 : 0.62, back = add(add(add(r.p, r.fwd, -1.2 * r.size), r.right, side * r.size), r.up, 0.12);
      if (jet && (Math.random() < 0.7 || !slide)) {
        const p = add(add(add(r.p, r.fwd, -1.75 * r.size), r.right, side * 0.5 * r.size), r.up, 0.45 * r.size), v = add(mul(r.v, 0.62), r.fwd, -7);
        this.movers.smoke.emit(p[0], p[1], p[2], { vx: v[0] + q(1.6), vy: v[1] + q(1.6), vz: v[2] + q(1.6), size: 0.3 * r.size, life: 0.24, grow: 0.7, drag: 0.6, color: r.burning ? (Math.random() < 0.55 ? "#3f9dff" : "#ff7ae0") : Math.random() < 0.6 ? "#ff8a2c" : "#ffd23f", alpha: 0.9, glow: 3.4 });
      } else {
        const level = r.driftLevel;
        if (Math.random() < 0.62) this.movers.smoke.emit(back[0], back[1], back[2], { vx: r.v[0] * 0.25 + q(1.6), vy: 0.6 + Math.random() * 0.6, vz: r.v[2] * 0.25 + q(1.6), size: 0.5, life: 0.95, grow: 2.8, color: "#ece6e0", alpha: 0.32 });
        else if (slide) this.movers.smoke.emit(back[0], back[1], back[2], { vx: r.v[0] * 0.4 + q(5), vy: 1.5 + Math.random() * 2.5, vz: r.v[2] * 0.4 + q(5), size: 0.13, life: 0.4, grow: -0.5, fall: 11, color: level === 2 ? "#ff5fc0" : level === 1 ? "#ff9a2e" : "#fff0c0", alpha: 1, glow: 5 });
      }
    }
  }
  private springs(input: SkyInput) {
    const r = this.run!.rig, soft = 1 + r.tune.spring * 0.6;
    const side = r.grounded ? clamp((r.yaw * r.forward) / 46, -1.3, 1.3) : 0;
    this.leanV += ((side * 0.2 - this.lean) * 90 - this.leanV * 8.5) * STEP;
    this.lean = clamp(this.lean + this.leanV * STEP, -0.4, 0.4);
    const push = r.grounded ? -Math.max(0, r.road ? r.road.bend * r.forward * r.forward * 0.12 : 0) : 2.2;
    this.dipV += ((-this.dip * 150) / soft - this.dipV * 10 + push + (Math.random() - 0.5) * Math.min(20, Math.abs(r.forward)) * 0.22 * (r.grounded ? 1 : 0)) * STEP;
    this.dip = clamp(this.dip + this.dipV * STEP, -0.17, 0.15);
    void input;
  }

  /* ------------------------------------------------------------------- draw */

  /** Moves the model and the camera. `over`: the run is finished and the results are on the screen. */
  draw(dt: number, k: number, input: SkyInput, over: boolean, hold: boolean) {
    const run = this.run!, r = run.rig, w = this.was, m = this.model;
    const p = lerp(w.p, r.p, k), fwd = unit(lerp(w.fwd, r.fwd, k), r.fwd), up0 = lerp(w.up, r.up, k), up = unit(add(up0, fwd, -dot(up0, fwd)), r.up);
    // In the air the rickshaw turns around its middle, not around its wheels.
    const free = r.grounded ? 0 : clamp(r.airTime * 4, 0, 1), goal: V3 = free ? mul(add(unit(lerp(r.up, [0, 1, 0], free), [0, 1, 0]), up, -1), 0.95 * r.size) : [0, 0, 0];
    this.off = r.grounded ? mul(this.off, Math.exp(-14 * dt)) : add(this.off, sub(goal, this.off), 1 - Math.exp(-20 * dt));
    const at = add(p, this.off);
    basis(M, { t: fwd, n: up, r: [up[2] * fwd[1] - up[1] * fwd[2], up[0] * fwd[2] - up[2] * fwd[0], up[1] * fwd[0] - up[0] * fwd[1]] }, at);
    m.root.position.set(...at);
    m.root.quaternion.setFromRotationMatrix(M);
    m.body.position.y = this.dip;
    m.body.rotation.z = this.lean * 0.62;
    if (hold) return;
    m.update(dt, { forward: r.forward, steer: r.steer, braking: input.throttle < 0 && r.grounded, lean: this.lean, night: this.stage.mood.night, honk: false, pace: r.speed });
    const first = this.settings().camera === "first" && !over && run.clock > -0.9;
    m.inside(first);
    this.others(dt, k, run);
    if (over) this.chase.around(dt, at, r.size);
    else if (run.clock < 0 && !this.chase.calm) this.chase.intro((run.clock + COUNTDOWN) / (COUNTDOWN - 1), at, fwd, up, 7000, r.size);
    else if (first) this.chase.drive(dt, this.seat, { x: at[0], y: at[1], z: at[2], heading: Math.atan2(fwd[0], fwd[2]) }, { speed: r.speed, rush: r.burning || r.turbo > 0, steer: r.grounded ? r.steer : 0 }, true);
    else this.chase.sky(dt, at, r, run.world, run.derby || this.arena ? (p) => this.hem(p) : null);
    this.view.update(dt, run, at);
    this.sound.drive({ speed: Math.min(42, r.speed), throttle: input.throttle, slide: Math.abs(r.slide), grounded: r.grounded, boost: r.turbo > 0 || r.burning, nitro: r.burning, braking: input.throttle < 0 });
  }
  /** Inside the walls of the arena, in front of the crowd. */
  private hem(p: V3): V3 {
    const { c, sides } = arenaOf(this.run!.layout);
    for (const [axis, most] of sides) {
      const u = dot(sub(p, c.p), axis);
      if (Math.abs(u) > most + 0.4) p = add(p, axis, Math.sign(u) * (most + 0.4) - u);
    }
    return p;
  }
  /** Rivals and the ghost. */
  private others(dt: number, k: number, run: SkyRun) {
    if (run.derby) {
      const d = run.derby;
      this.hud.health(d.all.map((f) => ({ name: f.name, health: f.health, out: f.out !== null, me: f.rival === null })), Math.max(0, (this.level!.limit ?? 90) - Math.max(0, run.clock)));
      d.all.forEach((f, i) => {
        (f.rival ? this.cast[i - 1]! : this.model).wreck(clamp((85 - f.health) / 85, 0, 1));
        // The worse it gets, the darker the smoke.
        if (f.health < 60 && Math.random() < dt * (f.out !== null ? 16 : (60 - f.health) * 0.35)) this.movers.smoke.emit(f.rig.p[0] + f.rig.fwd[0], f.rig.p[1] + 1.1, f.rig.p[2] + f.rig.fwd[2], { vx: (Math.random() - 0.5), vy: 1.6, vz: (Math.random() - 0.5), size: 0.6, life: 1.3, grow: 2.4, color: f.health < 30 ? "#2b2730" : "#a8a0a0", alpha: 0.45 });
      });
    }
    run.rivals.forEach((q, i) => {
      const m = this.cast[i]!, r = q.rig, p = lerp(q.was, r.p, k);
      m.root.visible = q.lost <= 0;
      basis(M, { t: r.fwd, n: r.up, r: r.right }, p);
      m.root.position.set(...p);
      m.root.quaternion.setFromRotationMatrix(M);
      m.update(dt, { forward: r.forward, steer: r.steer, braking: run.clock < 0, lean: 0, night: this.stage.mood.night, honk: false });
      if ((r.burning || r.turbo > 0) && r.grounded && Math.random() < dt * 50) this.movers.smoke.emit(p[0] - r.fwd[0] * 1.6, p[1] + 0.45, p[2] - r.fwd[2] * 1.6, { vy: 0.4, size: 0.35, life: 0.28, grow: 0.7, color: "#ff8a2c", alpha: 0.9, glow: 3 });
    });
    const g = this.ghost && run.clock >= 0 && run.clock < this.ghost.time + 0.5 ? this.ghost.at(run.clock) : null;
    this.ghostView.show(g, g ? len(sub(g.p, run.rig.p)) : 0, run.rig.size);
  }

  /** How fast the edges of the picture rush by, 0 to 1. */
  get rush() {
    const r = this.run!.rig;
    return r.burning ? 0.75 : r.turbo > 0 && r.grounded ? 0.5 : clamp((r.speed - SKY.topSpeed * 0.7) / 60, 0, 0.22);
  }
  get seatNode() {
    return this.seat;
  }
}
