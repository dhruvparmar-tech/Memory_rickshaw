import { Group } from "three";
import { Sound } from "./audio";
import { Input } from "./input";
import { portal } from "./portal";
import type { Quality } from "./quality";
import { Chase } from "./render/chase";
import { Markers } from "./render/markers";
import { Memories } from "./render/memories";
import { Movers, worldAt } from "./render/movers";
import type { Actor } from "./render/people";
import { RaceView } from "./render/race";
import { RickshawModel } from "./render/rickshaw-model";
import { rickshawArt } from "./render/signs";
import { Skids } from "./render/skids";
import { SOLID, Souvenirs } from "./render/souvenirs";
import { Stage } from "./render/stage";
import { WORLD } from "./render/surfaces";
import { softDot } from "./render/textures";
import { HORNS, load, PAINTS, store, wipe, type HornId, type Save } from "./save";
import { CHOWK, createPlan, SPAWN } from "./sim/plan";
import { CUPS, isOpen, PARTS, prizeFor, Race, raceRules, RIVALS, tuned, type CupId, type PartId, type RaceEvent } from "./sim/race";
import { clamp, ORDINARY, Rickshaw, STEP, STREET, TUNE, wrap, type DriveEvent, type DriveInput, type Rules } from "./sim/rickshaw";
import { CHAPTERS, FARES, MOON_PADS, PADS, Rides, STORIES, STORY_ORDER, type MemoryWorld, type PieceKind, type Result, type RideEvent, type StoryId, type Waiting } from "./sim/rides";
import { Traffic, VEHICLES } from "./sim/traffic";
import { World } from "./sim/world";
import { GULAL, powder } from "./render/worlds";
import { Hud, type Dot } from "./ui/hud";

type Mode = "title" | "play" | "pause" | "garage" | "result" | "wait" | "race" | "podium";
const IDLE: DriveInput = { steer: 0, throttle: 0, drift: false };
const RULES: Record<MemoryWorld, Rules> = {
  1: STREET,
  2: { sea: true, gravity: 24, bounce: 1.4, pads: [] },
  3: { sea: false, gravity: 16, bounce: 1.75, pads: PADS },
  4: STREET,
  5: STREET,
  6: { sea: false, gravity: 24, bounce: 1.35, pads: [], grip: 0.26 },
  7: STREET,
  8: STREET,
  9: STREET,
  10: { sea: false, gravity: 9, bounce: 1.4, pads: MOON_PADS, lift: 10.4, grip: 0.7 },
};
const TUNES = { 1: "diwali", 2: "ocean", 3: "toys", 4: "home", 5: "holi", 6: "snow", 7: "arcade", 8: "jungle", 9: "cinema", 10: "moon" } as const;
const VOICE: Record<StoryId, number> = { dadi: 330, captain: 150, chintu: 520, gulabo: 345, pemba: 165, zoya: 470, devaki: 270, rosie: 390, meera: 300, baba: 185 };
/** Sparks when a piece is found. */
const SPARKS: Record<PieceKind, readonly [string, string]> = {
  diya: ["#ffb03a", "#ffe08a"], bottle: ["#8ff6e0", "#ffffff"], star: ["#ffd21f", "#ff8fd0"], paint: ["#ffffff", "#ffd21f"], bell: ["#ffd98a", "#ffffff"],
  coin: ["#ffe04a", "#22e0ff"], calf: ["#ff8fb0", "#ffe08a"], reel: ["#ffffff", "#ffc93a"], satellite: ["#5fe0ff", "#ffffff"],
};
/** The name of every world, shown when a race drives into it. */
const TITLES = Object.fromEntries(STORY_ORDER.map((id) => [STORIES[id].world, STORIES[id].title])) as Record<MemoryWorld, string>;
const FARE_VOICE = [310, 190, 210, 280, 170, 430];
/** From best picture to fastest picture. "auto" walks down this list on slow devices. */
const LEVELS: readonly [Quality, number][] = [["high", 1], ["high", 0.8], ["medium", 1], ["medium", 0.8], ["low", 1], ["low", 0.75]];

export class Game {
  readonly plan = createPlan();
  readonly world = new World(this.plan);
  readonly player = new Rickshaw(this.world);
  readonly traffic: Traffic;
  readonly stage: Stage;
  save: Save = load();
  rides: Rides;
  mode: Mode = "title";
  private from: Mode = "title";
  private readonly chase = new Chase(this.world);
  private readonly model: RickshawModel;
  private readonly movers: Movers;
  private readonly memories: Memories;
  private readonly markers: Markers;
  private readonly souvenirs: Souvenirs;
  private readonly skids = new Skids();
  private readonly raceView: RaceView;
  private race: Race | null = null;
  private readonly hud = new Hud(this.plan);
  private readonly sound = new Sound();
  private readonly input: Input;
  private readonly small = portal.isPhone();
  private prev = { x: 0, y: 0, z: 0, heading: 0 };
  private left = 0;
  private last = 0;
  private time = 0;
  private lean = 0;
  private leanV = 0;
  private dip = 0;
  private dipV = 0;
  private tilt = 0;
  private emit = 0;
  private stuck = 0;
  private hornAt = -9;
  private level: number;
  private slow = { n: 0, ms: 0, wait: 3 };
  private taught = { drift: false, cow: false, fare: false, all: false };
  /** Things that happen a little later: speech after a wave, the result card. */
  private later: { t: number; run: () => void }[] = [];
  /** Whoever is getting in, sitting in the back, or saying goodbye. */
  private guest: { actor: Actor; who: Waiting; at: "road" | "seat" | "bye"; t: number } | null = null;
  private wiping = false;

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas, this.plan, this.small);
    const paint = PAINTS.find((p) => p.id === this.save.paint)!;
    const art = rickshawArt();
    this.model = new RickshawModel(art, this.small, paint);
    this.traffic = new Traffic(this.plan, this.small ? 22 : 30, this.small ? 40 : 76);
    const dot = softDot();
    this.movers = new Movers(this.traffic, this.plan.props, this.world, dot, this.small);
    this.memories = new Memories(this.plan, this.movers.smoke, dot, this.small);
    this.markers = new Markers(this.world, this.movers.smoke, this.small);
    this.souvenirs = new Souvenirs(dot, this.memories.pointScale, this.small);
    this.raceView = new RaceView(this.world, this.movers.smoke, art, this.small);
    const loose = new Group();
    loose.add(this.model.root, this.skids.mesh);
    this.stage.add(this.movers.group, this.memories.group, this.markers.group, this.souvenirs.group, this.raceView.group, loose);
    this.rides = new Rides(this.plan, this.save);
    this.keepsakes();
    this.markers.takePhotos(this.stage.renderer, this.stage.scene.environment);

    this.input = new Input(this.hud, {
      horn: () => this.horn(),
      recover: () => this.recover(),
      pause: () => (this.mode === "garage" ? this.closeGarage() : this.mode === "race" ? this.closeRaces() : this.togglePause()),
      mute: () => this.hud.muted(this.sound.toggle()),
      touch: () => this.hud.touch(),
      keys: () => this.hud.isTouch && this.hud.touch(false),
      enter: () => {
        if (this.mode === "title") this.play();
        else if (this.mode === "pause") this.togglePause();
        else if (this.mode === "garage") this.closeGarage();
        else if (this.mode === "result") this.driveOn();
        else if (this.mode === "podium") this.again();
      },
    });
    this.level = this.startLevel();
    this.buttons();
    this.hud.muted(this.sound.muted);
    portal.onMute((on) => this.sound.silence("site", on));
    this.hud.label("music", this.sound.music.on ? "Music: on" : "Music: off");
    this.hud.purse(this.save.money);
    if (this.small) this.hud.touch();
    addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.mode === "play") this.togglePause();
    });
    this.resize();
    this.savePose();
  }

  /** Prepare every world once while loading, so nothing stutters when a memory opens. */
  async prepare() {
    const cam = this.chase.camera;
    this.chase.title(0, this.player);
    cam.updateMatrixWorld();
    this.movers.update(0, 0, { x: cam.position.x, z: cam.position.z, dx: 0, dz: 1, far: 999 });
    await this.stage.prepare(cam, () => new Promise((r) => setTimeout(r)));
  }

  start() {
    this.traffic.step(STEP, { ...this.player, speed: 0 });
    this.hud.album(this.save, this.markers.portraits);
    this.hud.screen("title");
    portal.loaded();
    this.stage.renderer.setAnimationLoop((now) => this.frame(now));
  }

  /* ------------------------------------------------------------------ screens */

  private buttons() {
    const on = (id: string, f: () => void) => document.getElementById(id)!.addEventListener("click", f);
    on("drive", () => this.play());
    on("resume", () => this.togglePause());
    on("menu", () => this.togglePause());
    on("back", () => this.recover());
    on("open-garage-1", () => this.openGarage());
    on("open-garage-2", () => this.openGarage());
    on("g-ok", () => this.closeGarage());
    on("open-race-1", () => this.openRaces());
    on("open-race-2", () => this.openRaces());
    on("race-ok", () => this.closeRaces());
    on("p-again", () => this.again());
    on("p-shop", () => this.afterRace(() => this.openRaces()));
    on("p-city", () => this.afterRace(() => this.go("play")));
    on("quit-race", () => {
      this.endRace();
      this.togglePause();
    });
    on("r-ok", () => this.driveOn());
    on("music", () => this.hud.label("music", this.sound.music.toggle() ? "Music: on" : "Music: off"));
    on("quality", () => {
      const list = ["auto", "high", "medium", "low"] as const;
      this.save.quality = list[(list.indexOf(this.save.quality) + 1) % 4]!;
      store(this.save);
      this.level = this.startLevel();
      this.slow = { n: 0, ms: 0, wait: 2 };
      this.resize();
    });
    on("restart", () => {
      this.endRace();
      this.endRide();
      this.player.place(SPAWN.x, SPAWN.z, SPAWN.heading);
      this.savePose();
      this.chase.snap(this.player);
      this.togglePause();
    });
    on("leave", () => {
      this.endRide();
      this.togglePause();
    });
    on("wipe", () => {
      // Two taps, so nobody loses their story by accident.
      if (!this.wiping) {
        this.wiping = true;
        this.hud.label("wipe", "Tap again to erase everything");
        return;
      }
      this.endRace();
      this.endRide();
      const quality = this.save.quality;
      this.save = { ...wipe(), quality };
      store(this.save);
      this.rides = new Rides(this.plan, this.save);
      this.model.setPaint(PAINTS[0]!);
      this.keepsakes();
      this.hud.purse(0);
      this.player.place(SPAWN.x, SPAWN.z, SPAWN.heading);
      this.savePose();
      this.chase.snap(this.player);
      this.togglePause();
    });
    document.querySelectorAll("[data-mute]").forEach((b) => b.addEventListener("click", () => this.hud.muted(this.sound.toggle())));
  }

  play() {
    this.sound.start();
    this.sound.music.play("today");
    this.go("play");
    // First-time players start facing the way to Dadi, so the arrow points ahead.
    if (!this.save.done.length) {
      this.player.place(-49, -30, Math.PI);
      this.savePose();
    }
    this.chase.snap(this.player);
    const touch = this.hud.isTouch;
    this.hud.say(touch ? "Hold GO. Slide your left thumb to steer." : "Arrow keys or W A S D to drive.", 5);
    if (!this.save.done.length) this.after(5.6, () => this.hud.say("Follow the golden arrow. Someone is waiting for you.", 6));
  }
  private go(mode: Mode) {
    this.mode = mode;
    this.input.enabled = mode === "play";
    if (mode !== "play") this.input.release();
    this.hud.screen(mode);
    // CrazyGames notices by itself when the player looks at another tab.
    if (mode === "play" || !document.hidden) portal.play(mode === "play");
    this.left = 0;
  }
  togglePause() {
    if (this.mode !== "play" && this.mode !== "pause") return;
    this.go(this.mode === "play" ? "pause" : "play");
    this.wiping = false;
    this.hud.label("wipe", "Start the whole story again");
    this.hud.show("leave", this.rides.state === "riding");
    this.hud.show("quit-race", !!this.race);
    this.hud.show("open-race-2", !this.race);
    this.sound.pause(this.mode === "pause");
  }
  private openGarage() {
    this.sound.start();
    this.sound.pause(false);
    this.from = this.mode;
    this.shelves();
    this.go("garage");
  }
  private closeGarage() {
    if (this.mode !== "garage") return;
    this.go(this.from === "title" ? "title" : "play");
  }
  private shelves() {
    this.hud.garage(this.save, (kind, id) => {
      const s = this.save;
      const item = (kind === "paint" ? PAINTS : HORNS).find((q) => q.id === id)!;
      if (!s.owned.includes(id)) {
        if (s.money < item.price) return this.sound.crash(3);
        s.money -= item.price;
        s.owned.push(id);
        this.sound.coin();
      }
      if (kind === "paint") {
        s.paint = id;
        this.model.setPaint(PAINTS.find((q) => q.id === id)!);
      } else {
        s.horn = id as HornId;
        this.sound.horn(s.horn);
      }
      store(s);
      this.shelves();
    });
  }
  private driveOn() {
    if (this.mode !== "result") return;
    // Room for an ad between two stories, but never after the very first ones.
    if (this.save.done.length < 3) return this.nextRide();
    this.shortBreak(() => this.nextRide());
  }
  /** Room for an ad. CrazyGames decides if there is one. */
  private shortBreak(next: () => void) {
    this.go("wait");
    portal.pauseForAd((on) => {
      this.sound.silence("ad", on);
      // A very late ad: do not let anyone drive behind it.
      if (on && this.mode === "play") this.togglePause();
    }, next);
  }
  private nextRide() {
    this.go("play");
    if (!this.taught.fare && this.save.done.length === 1) {
      this.taught.fare = true;
      this.hud.say("More people are waiting. Gold rings are stories, green rings are quick fares.", 7);
    } else if (this.save.done.length < STORY_ORDER.length) {
      const now = this.rides.openStories();
      // Only when a whole new group has just come out.
      if (CHAPTERS.some((c) => c.length === now.length && c[0] === now[0])) this.hud.say(now.length > 1 ? `${now.length} new story passengers are waiting. Look for gold on the map.` : "Someone special is waiting at the clock tower.", 6);
    } else if (!this.taught.all && (this.taught.all = true)) this.hud.say("The city is yours now. Every passenger can ride again.", 6);
  }

  /* ------------------------------------------------------------------- races */

  private openRaces() {
    this.sound.start();
    this.sound.pause(false);
    if (this.mode !== "race") this.from = this.mode === "title" ? "title" : "play";
    this.cups();
    this.go("race");
  }
  private closeRaces() {
    if (this.mode === "race") this.go(this.from === "title" ? "title" : "play");
  }
  private cups() {
    this.hud.races(this.save, (id) => this.startRace(id), (id) => this.buyPart(id));
  }
  private buyPart(id: PartId) {
    const s = this.save, price = PARTS.find((p) => p.id === id)!.prices[s.tune[id]];
    if (!price || s.money < price) return this.sound.crash(3);
    s.money -= price;
    s.tune[id]++;
    store(s);
    this.sound.coin();
    this.sound.boost(2);
    this.cups();
  }

  startRace(id: CupId, seed?: number) {
    if (!isOpen(id, this.save.cups)) return;
    this.endRace();
    this.endRide();
    this.later = [];
    this.sound.start();
    this.sound.pause(false);
    const cup = CUPS.find((c) => c.id === id)!;
    this.traffic.clear(true);
    this.player.rules = STREET;
    // The racing engine is only in the rickshaw while a race is on.
    this.race = new Race(cup, this.world, this.player, tuned(this.save.tune), seed);
    this.world.fences = this.race.track.barriers;
    this.raceView.open(this.race);
    this.hud.track = this.race.track.spots;
    this.savePose();
    this.chase.snap(this.player);
    this.go("play");
    this.hud.setGoal("");
    this.hud.hush();
    this.hud.raceBar(this.race);
    this.hud.banner(cup.name);
    this.sound.music.play("today");
    this.sound.music.energy = 1;
    if (!this.save.races) this.hud.say("Follow the arrow through the gates. Finish in the first three to win money!", 6);
  }
  /** Back to an ordinary day in the city. */
  private endRace() {
    if (!this.race) return;
    this.race = null;
    this.later = [];
    this.traffic.clear(false);
    this.world.fences = [];
    this.raceView.close();
    this.player.tune = { ...ORDINARY };
    this.player.rules = STREET;
    this.player.boost = 0;
    this.hud.track = null;
    this.hud.raceBar(null);
    this.hud.purse(this.save.money);
    this.stage.close(this.player.x, this.player.z);
    this.solid();
    this.sound.music.play("today");
    this.sound.music.energy = 0.3 + 0.7 * (this.save.done.length / STORY_ORDER.length);
  }
  private again() {
    if (this.mode !== "podium" || !this.race) return;
    const id = this.race.cup.id;
    this.afterRace(() => this.startRace(id));
  }
  private afterRace(next: () => void) {
    if (this.mode !== "podium") return;
    this.endRace();
    if (this.save.races < 2) next();
    else this.shortBreak(next);
  }

  private onRace(e: RaceEvent) {
    const p = this.player, r = this.race!;
    switch (e.type) {
      case "count":
        this.hud.count(String(e.left));
        this.sound.count(e.left);
        if (e.left === 1) this.after(1, () => {
          this.hud.count("GO!");
          this.sound.count(0);
        });
        return;
      case "gate": {
        // Straight from one world into the next, without stopping.
        this.stage.open(e.world, p.x, p.z);
        if (e.world === WORLD.holi) this.stage.paint = 1;
        this.solid();
        this.sound.wave();
        this.sound.music.play(TUNES[e.world]);
        this.chase.kick(0.2);
        this.hud.banner(TITLES[e.world]);
        return;
      }
      case "strip":
        if (!e.me) return;
        this.sound.boost(1);
        return;
      case "bump":
        return this.hit(e.force, e.x, e.z);
      case "lap":
        this.sound.piece(4);
        return this.hud.say(e.lap === r.cup.laps ? "Last lap!" : `Lap ${e.lap}`, 2);
      case "place":
        return;
      case "back":
        this.savePose();
        this.chase.snap(p);
        return this.hud.say("Back on the track!", 2);
      case "finish": {
        const s = this.save, prize = prizeFor(r.cup, e.place), was = CUPS.filter((c) => isOpen(c.id, s.cups)).length;
        s.races++;
        s.money += prize;
        s.cups[r.cup.id] = Math.min(s.cups[r.cup.id] ?? 9, e.place);
        store(s);
        const opened = CUPS.filter((c) => isOpen(c.id, s.cups))[was];
        for (let k = 0; k < (e.place <= 3 ? 6 : 0); k++) this.after(k * 0.28, () => {
          this.memories.firework(p.x + Math.sin(p.heading) * 40 + (Math.random() - 0.5) * 50, 26 + Math.random() * 14, p.z + Math.cos(p.heading) * 40 + (Math.random() - 0.5) * 50, 0.9);
          this.sound.boom(30);
        });
        this.after(1.6, () => {
          this.hud.podium(r, prize, opened ? `New cup open: ${opened.name}!` : "");
          this.go("podium");
          if (e.place <= 3) this.sound.fanfare(4 - e.place);
          else this.sound.lost();
          if (prize) this.after(0.6, () => {
            this.sound.coin();
            this.hud.purse(s.money);
          });
        });
      }
    }
  }

  private recover() {
    if (this.race) {
      this.race.put(this.race.me);
      this.savePose();
      return this.chase.snap(this.player);
    }
    if (this.rides.state === "boarding" || this.rides.state === "leaving") return;
    this.player.recover();
    this.savePose();
    this.chase.snap(this.player);
    this.stuck = 0;
  }
  private horn() {
    if (this.time - this.hornAt < 0.35) return;
    this.hornAt = this.time;
    this.sound.horn(this.save.horn);
    const p = this.player;
    if (this.traffic.honk(p.x, p.z, p.heading) > 0) this.sound.moo();
  }
  private after(t: number, run: () => void) {
    this.later.push({ t, run });
  }

  /* -------------------------------------------------------------------- rides */

  private keepsakes() {
    this.souvenirs.show(this.save.done);
    this.solid();
  }
  /** Solid things that come and go: the lighthouse, and toy blocks in toy town. */
  private solid() {
    this.world.extras = [];
    for (const id of STORY_ORDER) {
      const s = SOLID[id];
      if (s && this.save.done.includes(id)) this.world.extras.push({ ...s, y0: -2, y1: 9 });
    }
    // The rocket stands on the moon before you own one.
    if (this.stage.world === WORLD.moon && !this.save.done.includes("meera")) this.world.extras.push({ ...SOLID.meera!, y0: -2, y1: 9 });
    if (this.stage.world === WORLD.toys) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) this.world.extras.push({ x: CHOWK.x + sx * 30, z: CHOWK.z + sz * 28, r: 2.7, y0: -1, y1: 6 });
  }

  private endRide() {
    this.later = [];
    if (this.rides.state === "free") return;
    this.rides.cancel(this.player);
    this.dropGuest();
    this.player.rules = STREET;
    this.stage.close(this.player.x, this.player.z);
    this.sound.music.play("today");
    this.sound.music.energy = 0.3;
    this.hud.setGoal("");
    this.hud.hush();
    this.solid();
  }
  private dropGuest() {
    if (!this.guest) return;
    this.guest.actor.mesh.visible = false;
    this.markers.group.add(this.guest.actor.mesh);
    this.markers.busy = null;
    this.guest = null;
  }

  private speak(who: Waiting, text: string): number {
    const story = who.story;
    this.sound.talk(text, story ? VOICE[story.id] : FARE_VOICE[who.look]!);
    return this.hud.speak(story ? story.name : FARES[who.look]!.name, text, this.markers.portraitOf(who));
  }

  private onRide(e: RideEvent) {
    const p = this.player;
    switch (e.type) {
      case "board": {
        this.dropGuest();
        const actor = this.markers.actorOf(e.who);
        this.markers.busy = actor;
        this.guest = { actor, who: e.who, at: "road", t: 0 };
        actor.mesh.visible = true;
        this.speak(e.who, e.who.story ? e.who.story.lines.hello : FARES[e.who.look]!.hello);
        return;
      }
      case "start": {
        const g = this.guest!;
        g.at = "seat";
        this.model.seat.add(g.actor.mesh);
        const k = g.actor.mesh.scale.x;
        g.actor.mesh.position.set(0, 0.9 - 0.78 * k, 0.06);
        g.actor.mesh.rotation.set(0, 0, 0);
        g.actor.pose({ sit: 1 });
        const s = e.ride.story;
        if (!s) {
          this.hud.setGoal(`Take ${FARES[e.ride.look]!.name} to ${e.ride.to.name}`);
          return;
        }
        // The magic moment: the memory runs out of the rickshaw and through the whole city.
        this.after(0.5, () => {
          this.stage.open(s.world, p.x, p.z);
          this.solid();
          p.rules = RULES[s.world];
          this.sound.wave();
          this.sound.music.play(TUNES[s.world]);
          this.sound.music.energy = 0.3;
          this.chase.kick(0.3);
          this.hud.chapter(`${s.name} remembers`, s.title);
        });
        this.after(3.4, () => this.speak(e.ride, s.lines.start));
        this.after(1.2, () => this.hud.setGoal(s.goal, 0, s.pieces.length));
        return;
      }
      case "piece": {
        const s = e.ride.story!, q = { ...s.pieces[e.index]!, ...e.ride.spots[e.index]! };
        this.markers.collect(e.index);
        this.sound.piece(e.count);
        this.sound.music.energy = 0.3 + (0.7 * e.count) / e.total;
        this.hud.setGoal(s.piece, e.count, e.total);
        const c = SPARKS[q.kind];
        this.special(q, e);
        for (let k = 0; k < 34; k++) {
          const a = (k / 34) * 6.283, v = 3 + Math.random() * 5;
          this.movers.smoke.emit(q.x, p.y + 1.4 + (q.y > 3 ? 1 : 0), q.z, { vx: Math.cos(a) * v, vy: 2 + Math.random() * 5, vz: Math.sin(a) * v, size: 0.3, life: 0.9, grow: -0.4, fall: 7, color: c[k % 2]!, alpha: 1, glow: 4 });
        }
        if (q.kind === "diya") this.after(0.35, () => {
          const d = p.heading + (Math.random() - 0.5) * 0.9;
          this.memories.firework(p.x + Math.sin(d) * 62, 42, p.z + Math.cos(d) * 62, 1.1);
          this.sound.boom(50);
        });
        if (e.count === 1) this.after(0.9, () => this.speak(e.ride, s.lines.first));
        else if (e.count === Math.ceil(e.total / 2)) this.after(0.7, () => this.speak(e.ride, s.lines.half));
        return;
      }
      case "ready": {
        const s = e.ride.story!;
        this.after(1, () => {
          this.speak(e.ride, s.lines.last);
          this.hud.setGoal(`Now drive to ${s.to.name}`);
          // The last reel: colour comes to the cinema.
          if (this.stage.world === WORLD.cinema) {
            this.stage.paint = 1;
            this.sound.wave();
          }
        });
        return;
      }
      case "arrive": {
        const g = this.guest!;
        g.at = "bye";
        g.t = 0;
        this.hud.setGoal("");
        if (e.ride.story) {
          if (this.stage.world === WORLD.moon) {
            this.memories.launch();
            this.sound.rocket();
          } else if (this.stage.world === WORLD.jungle) this.sound.trumpet(0.8);
          this.speak(e.ride, e.ride.story.lines.arrive);
          for (let k = 0; k < 5; k++) this.after(k * 0.32, () => {
            this.memories.firework(p.x + (Math.random() - 0.5) * 70, 34 + Math.random() * 16, p.z + (Math.random() - 0.5) * 70, 0.9);
            this.sound.boom(30);
          });
        }
        return;
      }
      case "done":
        return this.finish(e.result);
    }
  }

  /** Every memory answers in its own way when something is found. */
  private special(q: { x: number; z: number; kind: PieceKind }, e: { index: number; count: number; total: number }) {
    const p = this.player, world = this.stage.world;
    if (q.kind === "paint") {
      // The pot bursts, and more of the city gets its colour back.
      if (world === WORLD.holi) this.stage.paint = e.count / e.total;
      for (let k = 0; k < 3; k++) powder(this.movers, q.x, p.y + 1.4 + k, q.z, GULAL[(e.index + k) % GULAL.length]!, this.small ? 5 : 12, 4 + k * 1.6);
      for (let k = 0; k < 10; k++) this.shard(q.x, 0.8, q.z, { spread: 8, up: 5, size: 0.12, life: 0.9, fall: 12, color: "#c4643a" });
      this.sound.burstPot();
    } else if (q.kind === "bell") this.sound.bell(e.count);
    else if (q.kind === "coin") {
      if (world === WORLD.arcade) p.turbo(1.5);
      this.sound.arcade();
      this.chase.kick(0.12);
    } else if (q.kind === "calf") this.sound.trumpet(1.5);
    else if (q.kind === "satellite") this.sound.beep();
    else if (q.kind === "reel") this.sound.clap();
  }

  private finish(r: Result) {
    const s = this.save;
    s.money += r.fare + r.tip;
    if (r.story) s.stars[r.story.id] = Math.max(s.stars[r.story.id] ?? 0, r.stars);
    store(s);
    const face = this.guest ? this.markers.portraitOf(this.guest.who) : "";
    if (!r.story) {
      // Quick fares never stop the drive.
      this.sound.coin();
      this.hud.purse(s.money);
      this.hud.speak(r.name, r.bye, face);
      this.hud.say(`${"★".repeat(r.stars)}  ₹${r.fare + r.tip}${r.tip ? " with tip" : ""}`, 4);
      return;
    }
    if (r.firstTime) {
      portal.progress(s.done.length / STORY_ORDER.length);
      if (s.done.length === STORY_ORDER.length) this.after(1.8, () => portal.celebrate());
    }
    this.after(1.3, () => {
      this.hud.hush();
      this.hud.result(r, face);
      this.go("result");
      this.sound.fanfare(r.stars);
      this.after(0.5, () => {
        this.sound.coin();
        this.hud.purse(s.money);
      });
    });
    // The memory folds back into the rickshaw, but it leaves something in the city.
    this.after(2.1, () => {
      this.stage.close(this.player.x, this.player.z);
      this.player.rules = STREET;
      this.sound.wave();
      this.sound.music.play("today");
      this.sound.music.energy = 0.3 + 0.7 * (s.done.length / STORY_ORDER.length);
      this.keepsakes();
    });
  }

  /** Moves the passenger between the footpath and the seat. */
  private moveGuest(dt: number, pose: { x: number; y: number; z: number; heading: number }) {
    const g = this.guest;
    if (!g) return;
    g.t += dt;
    const m = g.actor.mesh;
    if (g.at === "seat") {
      const cheer = this.time - this.hornAt < 0.8 || this.player.airTime > 0.25;
      g.actor.pose({ sit: 1, arms: cheer ? 0.9 : 0 });
      m.rotation.z = -this.lean * 0.5;
      m.rotation.y = Math.sin(this.time * 0.6) * 0.35;
      return;
    }
    const sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
    const seat = { x: pose.x - sin * 0.6, y: pose.y + 0.9 - 0.78 * m.scale.x, z: pose.z - cos * 0.6 };
    const stop = g.at === "road" ? g.who.from : g.who.to;
    const ground = { x: stop.px, y: this.world.groundHeight(stop.px, stop.pz, 0.5), z: stop.pz };
    if (g.at === "bye" && m.parent !== this.markers.group) this.markers.group.add(m);
    const k = clamp(g.at === "road" ? g.t / 1.2 : 1 - g.t / 1.25, 0, 1);
    // Run to the rickshaw, then hop in with a small jump.
    const run = Math.min(1, k / 0.6), hop = clamp((k - 0.6) / 0.4, 0, 1);
    const side = Math.sign((ground.x - pose.x) * cos - (ground.z - pose.z) * sin) || 1;
    const step = { x: seat.x + cos * side * 1.7, z: seat.z - sin * side * 1.7 };
    const x = ground.x + (step.x - ground.x) * run, z = ground.z + (step.z - ground.z) * run;
    m.position.set(x + (seat.x - x) * hop, ground.y + (seat.y - ground.y) * hop + Math.sin(hop * Math.PI) * 0.1 + (run < 1 ? Math.abs(Math.sin(g.t * 13)) * 0.06 : 0), z + (seat.z - z) * hop);
    const away = g.at === "bye";
    const idle = away && k <= 0;
    m.rotation.set(0, idle ? Math.atan2(pose.x - x, pose.z - z) : Math.atan2(step.x - ground.x, step.z - ground.z) + (away ? Math.PI : 0), 0);
    g.actor.pose(idle ? { arms: 1, phase: this.time * 4, swing: 0.08 } : { phase: g.t * 13, swing: hop > 0 ? 0.2 : 0.8, sit: hop, arms: hop > 0 && hop < 1 ? 0.5 : 0 });
    // Wave until the player drives away.
    if (away && this.rides.state !== "leaving" && this.mode === "play" && Math.hypot(pose.x - m.position.x, pose.z - m.position.z) > 28) this.dropGuest();
  }

  /* --------------------------------------------------------------------- loop */

  private frame(now: number) {
    const ms = Math.min(100, now - (this.last || now));
    this.last = now;
    this.advance(ms / 1000);
    this.watchSpeed(ms);
  }

  /** Move the game forward by `dt` seconds and draw it. */
  advance(dt: number, forced?: DriveInput) {
    this.time += dt;
    if (this.mode !== "pause" && this.mode !== "wait") {
      for (const l of [...this.later]) {
        if ((l.t -= dt) > 0) continue;
        this.later.splice(this.later.indexOf(l), 1);
        l.run();
      }
      this.left += dt;
      while (this.left >= STEP) {
        this.left -= STEP;
        this.savePose();
        this.step(forced ?? this.input.read());
      }
    }
    this.draw(dt, this.left / STEP);
  }

  private step(raw: DriveInput) {
    const p = this.player;
    const race = this.race;
    const still = (race && !race.running) || this.rides.state === "boarding" || this.rides.state === "leaving" || this.mode !== "play";
    const input = still ? IDLE : raw;
    if (this.mode === "play" || this.mode === "result" || this.mode === "podium" || (this.mode === "garage" && !race)) {
      if (still) {
        p.vx *= 0.86;
        p.vz *= 0.86;
        p.boost = 0;
      }
      p.step(input);
      this.bumpInto();
      this.react(p.events);
      p.events.length = 0;
    }
    if (race && (this.mode === "play" || this.mode === "podium")) {
      this.raceView.save(race);
      race.step((x, z) => raceRules(worldAt(x, z) as MemoryWorld | 0));
      p.rules = raceRules(worldAt(p.x, p.z) as MemoryWorld | 0);
      for (const e of race.events.splice(0)) this.onRace(e);
    } else if (this.mode === "play") {
      this.rides.step(STEP, { x: p.x, y: p.y, z: p.z, speed: Math.hypot(p.vx, p.vz) });
      for (const e of this.rides.events.splice(0)) this.onRide(e);
      this.help(input);
    }
    const speed = Math.hypot(p.vx, p.vz);
    this.traffic.step(STEP, { x: p.x, y: p.y, z: p.z, speed });
    this.movers.props.step(STEP, p, (kind, x, y, z, sp) => {
      this.sound.prop(kind);
      const colors = { pot: ["#c4643a", "#e2895a"], crate: ["#f08a1c", "#c98a4b"], cone: ["#e8642c"], drum: ["#5e97c9"], basket: ["#f08a1c", "#ffc93a"] }[kind];
      const n = kind === "basket" ? 16 : kind === "pot" ? 12 : 4;
      for (let k = 0; k < n; k++) this.shard(x, y, z, { spread: 3 + sp * 0.18, up: 2 + Math.random() * 4, size: 0.07 + Math.random() * 0.07, life: 0.9, fall: 12, color: colors[k % colors.length]! });
      if (kind === "pot") this.dustAt(x, y, z, "#d8a37c", 5);
    });
    if (this.movers.pigeons.step(STEP, this.time, { x: p.x, z: p.z, speed: this.mode === "play" ? speed : 0 })) this.sound.flutter();
    this.dust();
    this.springs(input);
    this.skids.mark(p.grounded && !p.floating && Math.abs(p.slide) > 2 && p.y > -0.05, p.x, p.y, p.z, p.heading);
  }

  /** Traffic and cows: soft bumps, nobody is ever hurt. */
  private bumpInto() {
    const p = this.player;
    if (p.y >= 3) return;
    for (const v of this.traffic.vehicles) {
      if (Math.abs(v.x - p.x) > 8 || Math.abs(v.z - p.z) > 8) continue;
      const spec = VEHICLES[v.kind];
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      const reach = Math.max(0, spec.length / 2 - spec.radius);
      const vx = s * v.speed + v.ovx, vz = c * v.speed + v.ovz;
      for (const body of Rickshaw.circles(p.x, p.z, p.heading)) {
        // Nearest point on the vehicle's middle line.
        const along = clamp((body.x - v.x) * s + (body.z - v.z) * c, -reach, reach);
        const dx = body.x - (v.x + s * along), dz = body.z - (v.z + c * along);
        const d = Math.hypot(dx, dz);
        const depth = body.r + spec.radius - d;
        if (depth <= 0) continue;
        const nx = d > 1e-4 ? dx / d : c, nz = d > 1e-4 ? dz / d : -s;
        const force = p.shove(nx, nz, depth * 0.9, vx, vz, 0.35);
        if (force > 0.6) {
          this.traffic.bump(v, -nx, -nz, force, along > 0 ? 0.35 : -0.35);
          if (force > 2.5) this.hit(force, body.x - nx * body.r, body.z - nz * body.r);
        }
      }
    }
    for (const cow of this.traffic.cows) {
      const dx = p.x - cow.x, dz = p.z - cow.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.9 || d < 1e-4) continue;
      const force = p.shove(dx / d, dz / d, 1.9 - d, 0, 0, 0.55);
      if (force > 2.5) {
        this.hit(force * 0.6, cow.x, cow.z);
        if (this.time - this.hornAt > 1.5) {
          this.hornAt = this.time;
          this.sound.moo();
        }
      }
    }
  }

  private react(events: DriveEvent[]) {
    const p = this.player;
    for (const e of events) {
      if (e.type === "hit") this.hit(e.force, e.x, e.z);
      else if (e.type === "land") {
        this.dipV -= Math.min(5, e.force * 0.42);
        this.sound.land(e.force);
        this.chase.kick(Math.min(0.28, e.force * 0.02));
        if (p.floating) this.spray(p.x, p.y + 0.3, p.z, 16, 4);
        else this.dustAt(p.x, p.y + 0.1, p.z, "#d8bd94", Math.min(14, e.force * 1.2));
      } else if (e.type === "charge") this.sound.charge(e.level);
      else if (e.type === "boost") {
        this.sound.boost(e.level);
        this.taught.drift = true;
      } else if (e.type === "pad") {
        this.sound.bounce();
        for (let k = 0; k < 14; k++) this.shard(p.x, 0.5, p.z, { spread: 7, up: 5, size: 0.1, life: 0.9, fall: 9, color: ["#ff4d4d", "#ffd21f", "#2bb3ff", "#43d17a"][k % 4]! });
      } else if (e.type === "splash") {
        this.sound.splash();
        if (this.race) this.race.put(this.race.me);
        this.spray(this.prev.x, -1.1, this.prev.z, 40, 8);
        this.savePose();
        this.chase.snap(p);
        this.hud.say("Splash! Rickshaws can't swim yet.");
      }
    }
  }

  private hit(force: number, x: number, z: number) {
    this.rides.bump(force);
    this.sound.crash(force);
    this.chase.kick(Math.min(0.35, force * 0.022));
    this.leanV += (Math.random() - 0.5) * force * 0.25;
    for (let k = 0; k < Math.min(12, force); k++) this.movers.smoke.emit(x, this.player.y + 0.6, z, { vx: (Math.random() - 0.5) * 7, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 7, size: 0.14, life: 0.45, grow: -0.5, fall: 9, color: "#ffc04a", alpha: 1, glow: 5 });
    this.dustAt(x, this.player.y + 0.5, z, "#d9c9ae", 4);
  }

  /** Small hints, shown only when they are useful. */
  private help(input: DriveInput) {
    const p = this.player, touch = this.hud.isTouch;
    if (!this.taught.drift && this.time > 40 && Math.abs(p.steer) > 0.8 && p.forward > 11 && !p.drifting) {
      this.taught.drift = true;
      this.hud.say(touch ? "Slide to DRIFT in a corner, then let go for a boost." : "Hold Space in a corner to drift. Let go for a boost.", 5);
    }
    if (!this.taught.cow && this.rides.state === "free" && this.traffic.cows.some((c) => c.state === "stand" && Math.hypot(c.x - p.x, c.z - p.z) < 14)) {
      this.taught.cow = true;
      this.hud.say(touch ? "A cow! Try the horn." : "A cow! Press H for the horn.", 4);
    }
    this.stuck = Math.abs(input.throttle) > 0.5 && Math.hypot(p.vx, p.vz) < 0.6 ? this.stuck + STEP : 0;
    if (this.stuck > 2.5) {
      this.stuck = 0;
      this.hud.say(touch ? "Stuck? Tap the road button at the top." : "Stuck? Press R to go back to the road.", 4);
    }
  }

  private dust() {
    const p = this.player;
    const boost = p.boost > 0, fast = Math.abs(p.forward);
    if (p.floating && fast > 3) {
      // Bow wave and wake.
      this.emit += STEP * (12 + fast * 2.2);
      const s = Math.sin(p.heading), c = Math.cos(p.heading);
      while (this.emit > 1) {
        this.emit--;
        const side = Math.random() < 0.5 ? -1 : 1, front = Math.random() < 0.5 ? 1.1 : -1;
        this.movers.smoke.emit(p.x + s * front + c * side * 0.7, p.y + 0.35, p.z + c * front - s * side * 0.7, { vx: c * side * (1.2 + fast * 0.13) + p.vx * 0.35, vy: 1 + Math.random() * fast * 0.13, vz: -s * side * (1.2 + fast * 0.13) + p.vz * 0.35, size: 0.35, life: 0.65, grow: 1.6, fall: 6, color: "#eafffb", alpha: 0.42 });
      }
      if (!boost) return;
    }
    const loose = p.grounded && !p.floating && (p.ground === "dirt" || p.ground === "grass") && fast > 5;
    if (!p.drifting && !boost && !loose) return;
    this.emit += STEP * (boost ? 90 : p.drifting ? 80 : 30);
    const s = Math.sin(p.heading), c = Math.cos(p.heading);
    while (this.emit > 1) {
      this.emit--;
      const side = Math.random() < 0.5 ? -0.63 : 0.63;
      const x = p.x - s * 1.1 + c * side, z = p.z - c * 1.1 - s * side;
      const r = (k: number) => (Math.random() - 0.5) * k;
      if (boost && Math.random() < 0.6) this.shard(x, p.y + 0.3, z, { spread: 2.4, up: 1.8, size: 0.09, life: 0.9, fall: 3, color: ["#ff8a1c", "#ffc93a", "#e6589b", "#fff1cf"][Math.floor(Math.random() * 4)]! });
      else if (boost) this.movers.smoke.emit(x, p.y + 0.35, z, { vx: r(1.5) - p.vx * 0.05, vy: 0.5, vz: r(1.5) - p.vz * 0.05, size: 0.4, life: 0.35, grow: 0.6, color: "#ff9a3c", alpha: 0.8, glow: 2.4 });
      else if (p.drifting && p.grounded) {
        const level = p.driftLevel;
        if (Math.random() < 0.6) this.movers.smoke.emit(x, p.y + 0.12, z, { vx: r(1.4), vy: 0.5 + Math.random() * 0.5, vz: r(1.4), size: 0.42, life: 0.95, grow: 2.6, color: p.ground === "road" ? "#e9e4de" : "#dcc39c", alpha: 0.3 });
        else this.movers.smoke.emit(x, p.y + 0.12, z, { vx: r(5), vy: 1.5 + Math.random() * 2.5, vz: r(5), size: 0.13, life: 0.4, grow: -0.5, fall: 11, color: level === 2 ? "#ff5fc0" : level === 1 ? "#ff9a2e" : "#fff0c0", alpha: 1, glow: 5 });
      } else if (loose) this.movers.smoke.emit(x, p.y + 0.1, z, { vx: r(1.4), vy: 0.6, vz: r(1.4), size: 0.4, life: 1, grow: 2.8, color: p.ground === "grass" ? "#c9cf9a" : "#dcb888", alpha: 0.26 });
    }
  }
  private dustAt(x: number, y: number, z: number, color: string, n: number) {
    for (let k = 0; k < n; k++) this.movers.smoke.emit(x, y, z, { vx: (Math.random() - 0.5) * 4, vy: 0.4 + Math.random(), vz: (Math.random() - 0.5) * 4, size: 0.5, life: 0.9, grow: 2.2, color, alpha: 0.34 });
  }
  private spray(x: number, y: number, z: number, n: number, up: number) {
    for (let k = 0; k < n; k++) this.movers.smoke.emit(x, y, z, { vx: (Math.random() - 0.5) * 7, vy: up * (0.3 + Math.random()), vz: (Math.random() - 0.5) * 7, size: 0.45, life: 1.1, grow: 1, fall: 11, color: "#eafffb", alpha: 0.55 });
  }
  /** Small tumbling pieces: broken pottery, petals, confetti. */
  private shard(x: number, y: number, z: number, o: { spread: number; up: number; size: number; life: number; fall: number; color: string }) {
    const r = () => (Math.random() - 0.5) * o.spread;
    this.movers.puffs.emit(x, y, z, { vx: r(), vy: o.up * (0.5 + Math.random() * 0.7), vz: r(), size: o.size, life: o.life * (0.7 + Math.random() * 0.6), grow: 0, fall: o.fall, color: o.color });
  }

  /** The body rolls in corners and bobs on its springs: three wheels are never quite stable. */
  private springs(input: DriveInput) {
    const p = this.player;
    const side = p.grounded ? clamp((-p.yaw * p.forward) / 22, -1.4, 1.4) : 0;
    const wave = p.floating ? Math.sin(this.time * 1.7) * 0.05 : 0;
    this.leanV += ((side * 0.2 + wave - this.lean) * 95 - this.leanV * 9) * STEP;
    this.lean = clamp(this.lean + this.leanV * STEP, -0.42, 0.42);
    const bumpy = p.floating ? 0 : p.grounded && p.ground !== "road" && p.ground !== "wood" ? 0.9 : 0.25;
    this.dipV += (-this.dip * 170 - this.dipV * 12 + (Math.random() - 0.5) * Math.abs(p.forward) * bumpy) * STEP;
    this.dip = clamp(this.dip + this.dipV * STEP, -0.13, 0.14);
    const s = Math.sin(p.heading), c = Math.cos(p.heading);
    let pitch = 0;
    if (p.floating) pitch = Math.sin(this.time * 1.3 + 1) * 0.045 - clamp(p.forward * 0.004, 0, 0.09);
    else if (p.grounded) {
      const a = this.world.groundHeight(p.x + s, p.z + c, p.y), b = this.world.groundHeight(p.x - s, p.z - c, p.y);
      if (Math.abs(a - b) < 2) pitch = -Math.atan2(a - b, 2);
    } else pitch = clamp(-p.vy * 0.028, -0.3, 0.38);
    const push = p.grounded ? (p.boost > 0 ? -0.06 : -input.throttle * 0.022 * (p.forward > 0 ? 1 : -1)) : 0;
    this.tilt += (pitch + push - this.tilt) * Math.min(1, 12 * STEP);
  }

  /* --------------------------------------------------------------------- draw */

  private savePose() {
    const p = this.player;
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.z = p.z;
    this.prev.heading = p.heading;
  }

  private draw(dt: number, k: number) {
    const p = this.player, o = this.prev;
    const pose = { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k, z: o.z + (p.z - o.z) * k, heading: wrap(o.heading + wrap(p.heading - o.heading) * k) };
    const m = this.model, cam = this.chase.camera;
    m.root.position.set(pose.x, pose.y, pose.z);
    // In fast corners the inside rear wheel lifts off the road.
    const lift = Math.max(0, Math.abs(this.lean) - 0.17) * 0.9;
    m.root.rotation.set(this.tilt, pose.heading, Math.sign(this.lean) * lift, "YXZ");
    m.body.position.y = this.dip + (p.forward < 0.5 ? Math.sin(this.time * 55) * 0.003 : 0);
    m.body.rotation.z = this.lean * 0.62;
    if (this.mode !== "pause" && this.mode !== "wait") {
      const input = this.input.read();
      const speed = Math.hypot(p.vx, p.vz);
      m.update(dt, { forward: p.forward, steer: p.steer, braking: input.throttle < 0 || this.rides.state === "boarding", lean: this.lean, night: this.stage.mood.night, honk: false });
      this.moveGuest(dt, pose);
      this.markers.update(dt, this.rides, { ...pose, speed }, !this.race && (this.mode === "play" || this.mode === "result"), this.mode === "play" && this.race?.me.time == null, cam.position, this.race ? this.race.track.at(this.race.me.total + 24) : null);
      if (this.race) this.raceView.update(dt, k, this.race, this.stage.mood.night, cam.position);
      const l = Math.hypot(pose.x - cam.position.x, pose.z - cam.position.z) || 1;
      this.movers.update(this.time, dt, { x: cam.position.x, z: cam.position.z, dx: (pose.x - cam.position.x) / l, dz: (pose.z - cam.position.z) / l, far: this.small ? 130 : 190 });
      this.movers.puffs.update(dt);
      this.movers.smoke.update(dt, this.stage.pixels, cam.fov);
      this.memories.pointScale.value = this.stage.pixels / (2 * Math.tan((cam.fov * Math.PI) / 360));
      this.memories.update(this.stage.world, this.stage.from, this.stage.depth, dt, { x: pose.x, z: pose.z, heading: pose.heading, speed });
      this.souvenirs.update(this.time, this.stage.world);
      this.stage.update(dt, pose.x, pose.z);
      this.sound.drive({ speed: Math.abs(p.forward), throttle: input.throttle, slide: Math.abs(p.slide), grounded: p.grounded, boost: p.boost > 0 });

      if (this.mode === "title") this.chase.title(this.time, pose);
      else if (this.mode === "garage") this.chase.showroom(this.time, pose);
      else if (this.mode === "result" || this.mode === "podium" || this.rides.state === "boarding" || this.rides.state === "leaving" || (this.guest?.at === "bye" && this.rides.state === "free" && this.later.length > 0 && this.guest.who.story)) {
        const s = this.guest && this.guest.at !== "seat" ? (this.guest.at === "road" ? this.guest.who.from : this.guest.who.to) : null;
        // Look from the road side, so the passenger is always in the picture.
        const side = s ? Math.sign((s.px - pose.x) * Math.cos(pose.heading) - (s.pz - pose.z) * Math.sin(pose.heading)) || 1 : 1;
        this.chase.scene(dt, pose, -side * 0.62);
      } else this.chase.follow(dt, pose, p);
      if (this.mode === "play") this.hud.update(dt, {
        x: pose.x, z: pose.z, heading: pose.heading, speed, drift: p.driftTime / TUNE.charge[1], level: p.driftLevel, drifting: p.drifting, boosting: p.boost > 0,
      }, this.dots(), !this.race);
      if (this.race) this.hud.raceBar(this.race);
    }
    this.stage.render(cam, this.chase.calm ? 0 : p.boost > 0 ? 1 : clamp((Math.abs(p.forward) - 14) / 30, 0, 0.18));
  }

  /** What the round map shows. */
  private dots(): Dot[] {
    if (this.race) return this.race.racers.filter((r) => r.bot).map((r, i) => ({ x: r.car.x, z: r.car.z, color: RIVALS[i]!.body }));
    const r = this.rides.ride;
    if (r) {
      const out: Dot[] = r.story ? r.spots.filter((_, i) => !r.got[i]).map((q) => ({ x: q.x, z: q.z, color: "#ffd23f" })) : [];
      if (this.rides.ready) out.push({ x: r.to.x, z: r.to.z, color: "#ff5fa0", big: true });
      return out;
    }
    return this.rides.waiting.map((w) => ({ x: w.from.x, z: w.from.z, color: w.story ? "#ffb52e" : "#2fc9b0", big: !!w.story }));
  }

  private startLevel(): number {
    const q = this.save.quality;
    this.hud.label("quality", `Graphics: ${q}`);
    return q === "high" ? 0 : q === "medium" ? 2 : q === "low" ? 4 : this.small ? 2 : 0;
  }
  private resize() {
    const [q, k] = LEVELS[this.level]!;
    this.stage.resize(innerWidth, innerHeight, devicePixelRatio, q, k);
    this.chase.resize(innerWidth, innerHeight);
  }
  /** On slow devices, lower the picture quality step by step until driving is smooth. */
  private watchSpeed(ms: number) {
    if (this.save.quality !== "auto" || document.hidden || this.mode === "pause" || this.mode === "wait" || ms >= 100 || this.level >= LEVELS.length - 1) return;
    if (this.slow.wait > 0) return void (this.slow.wait -= ms / 1000);
    this.slow.n++;
    this.slow.ms += ms;
    if (this.slow.n < 70) return;
    const avg = this.slow.ms / this.slow.n;
    this.slow.n = this.slow.ms = 0;
    if (avg < 22) return;
    this.level++;
    this.slow.wait = 1.5;
    this.resize();
  }

  /** Numbers for checking performance while developing. */
  get stats() {
    const i = this.stage.renderer.info.render;
    return { calls: i.calls, triangles: i.triangles, level: this.level, world: this.stage.world, ride: this.rides.state };
  }
}
