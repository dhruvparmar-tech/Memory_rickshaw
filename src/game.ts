import { Group, InstancedMesh, Mesh, Object3D } from "three";
import { Sound } from "./audio";
import { Input } from "./input";
import { portal } from "./portal";
import { count, gainXp, levelFrom, levelPrize, LIST, localBoard, settle, today, type Count } from "./progress";
import type { Quality } from "./quality";
import { CityJobs } from "./city-jobs";
import { Chase } from "./render/chase";
import { Markers } from "./render/markers";
import { Memories } from "./render/memories";
import { coinShape } from "./render/sky/view";
import { buildWorkshop, WORKSHOP } from "./render/workshop";
import { ghosts } from "./ghosts";
import { GhostView } from "./render/ghost";
import { Movers, worldAt } from "./render/movers";
import type { Actor } from "./render/people";
import { RaceView } from "./render/race";
import { Rain } from "./render/rain";
import { RickshawModel } from "./render/rickshaw-model";
import { rickshawArt } from "./render/signs";
import { Skids } from "./render/skids";
import { SOLID, Souvenirs } from "./render/souvenirs";
import { Stage } from "./render/stage";
import { surface, U, WORLD } from "./render/surfaces";
import { softDot } from "./render/textures";
import { HORNS, load, PAINTS, store, wipe, type HornId, type Save } from "./save";
import { CHOWK, createPlan, OPENINGS, SPAWN } from "./sim/plan";
import { CASES } from "./sim/police";
import { COMPANY, KINDS, type Job } from "./sim/taxi";
import { Cruise, CRUISER } from "./sim/cruise";
import { earth } from "./sim/hills";
import { barrierAt, districtAt, DISTRICTS, inTown, Land, RAIL, trainAt } from "./sim/land";
import { Country } from "./render/country";
import { Friends } from "./render/friends";
import { Online, SERVER } from "./online";
import { cleanCode, FLAG, isDerby, isSky, type Course, type Result as Placed } from "./net/protocol";
import { CITY_COIN, cityCoins } from "./sim/coins";
import { CUPS, isOpen, PARTS, prizeFor, Race, raceRules, RIVALS, type Cup, type CupId, type PartId, type RaceEvent } from "./sim/race";
import { clamp, ORDINARY, Rickshaw, STEP, STREET, TUNE, wrap, type DriveEvent, type DriveInput, type Rules, type Tune } from "./sim/rickshaw";
import { CHAPTERS, FARES, MOON_PADS, PADS, Rides, STORIES, STORY_ORDER, type MemoryWorld, type PieceKind, type Result, type RideEvent, type StoryId, type Waiting } from "./sim/rides";
import { Passenger, type Cause } from "./sim/reactions";
import { Traffic, VEHICLES } from "./sim/traffic";
import { clockText, SKY_NAME, Weather, type Sky } from "./sim/weather";
import { World } from "./sim/world";
import { ALL_LEVELS, levelOpen, listOf, medalFor, type SkyLevel, type SkyLevelId } from "./sim/sky/levels";
import { PLAIN, SKY, type SkyInput, type SkyTune } from "./sim/sky/rig";
import type { SkyRun } from "./sim/sky/run";
import { Recorder, type Ghost } from "./sim/ghost";
import { StuntBook } from "./sim/stunts";
import { SkyMode, type Place } from "./sky-mode";
import { LIGHTS, ownKey, raceTune, SHELVES, skyTune, tankSize, toughness, vehicleOf, type Look, type VehicleId } from "./vehicles";
import { GULAL, powder } from "./render/worlds";
import { Geo, rgb, S } from "./render/geo";
import { clock2, Hud, type Dot, type Shelf } from "./ui/hud";

type Mode = "title" | "play" | "pause" | "garage" | "result" | "wait" | "race" | "podium" | "sky" | "skyend" | "board" | "settings" | "atlas" | "online";
const IDLE: SkyInput = { steer: 0, throttle: 0, drift: false, nitro: false };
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
  readonly land = new Land();
  readonly world = new World(this.plan, this.land);
  readonly player = new Rickshaw(this.world);
  readonly traffic: Traffic;
  readonly stage: Stage;
  save: Save = load();
  rides: Rides;
  mode: Mode = "title";
  private readonly chase = new Chase(this.world);
  private readonly model: RickshawModel;
  private readonly movers: Movers;
  private readonly memories: Memories;
  private readonly markers: Markers;
  private readonly souvenirs: Souvenirs;
  private readonly skids = new Skids();
  private readonly raceView: RaceView;
  private race: Race | null = null;
  private readonly hud = new Hud(this.plan, this.land);
  private readonly cruise: Cruise;
  private readonly country: Country;
  private railTime = 0;
  private readonly online: Online;
  /** The results on the screen came from the server. */
  private placed = false;
  private place = "";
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
  readonly sky: SkyMode;
  private readonly workshop: Group;
  /** Points for stunts on the ground. */
  private book = new StuntBook();
  /** Nitro in the city and in races, 0 to 1. */
  private tank = 1;
  private burning = false;
  private dry = false;
  private air = { on: false, x: 0, z: 0, t: 0 };
  private readonly spots;
  private readonly cityCoins: InstancedMesh;
  /** Where the settings, the challenges and the garage were opened from. */
  private behind: Mode = "title";
  private saving = 0;
  readonly weather = new Weather();
  private readonly rain: Rain;
  /** Who sits in the back and has an opinion. */
  private passenger: Passenger | null = null;
  private hasty = 0;
  /** Your own earlier race on the same cup. */
  private readonly raceGhost: GhostView;
  private ghost: { run: Ghost | null; tape: Recorder; gap: number | null } = { run: null, tape: new Recorder(), gap: null };
  /** Which list of levels is open: sky, roofs or the giant ones. */
  private shelf: "sky" | "roof" | "giant" | "derby" = "sky";
  readonly jobs: CityJobs;
  /** What the buttons on the results screen do. */
  private ending: { next: (() => void) | null; again: () => void; list: () => void } | null = null;
  private readonly parcel: Mesh;

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas, this.plan, this.small);
    const paint = PAINTS.find((p) => p.id === this.save.paint)!;
    const art = rickshawArt();
    this.model = new RickshawModel(art, this.small, paint);
    this.worn = paint.id;
    this.traffic = new Traffic(this.plan, this.small ? 22 : 30, this.small ? 40 : 76);
    const dot = softDot();
    this.movers = new Movers(this.traffic, this.plan.props, this.world, dot, this.small);
    this.memories = new Memories(this.plan, this.movers.smoke, dot, this.small);
    this.markers = new Markers(this.world, this.movers.smoke, this.small);
    this.souvenirs = new Souvenirs(dot, this.memories.pointScale, this.small);
    this.raceView = new RaceView(this.world, this.movers.smoke, art, this.small);
    const loose = new Group();
    loose.add(this.model.root, this.skids.mesh);
    this.sky = new SkyMode(this.stage, this.chase, this.model, this.movers, this.hud, this.sound, () => this.save.settings, {
      coin: (kind, id) => this.skyCoin(kind, id), finished: (l, r) => this.skyDone(l, r), lost: (l, r) => this.skyLost(l, r), back: () => this.online.back(),
      task: (t) => {
        const first = !this.save.sky.tasks.includes(t.id);
        if (first) this.save.sky.tasks.push(t.id);
        const pay = first ? t.pay : Math.round(t.pay / 4);
        this.hud.chapter("Challenge done", `${t.name}  ₹${pay}`);
        this.sound.fanfare(3);
        this.earn(pay, first ? t.xp : t.xp / 4);
      },
      square: (name) => {
        if (this.save.sky.squares.includes(name)) return;
        this.save.sky.squares.push(name);
        this.earn(0, 25);
      },
      tally: (r) => this.skyTally(r),
    }, dot, this.small, art);
    this.raceGhost = new GhostView(art, this.small, { id: "", ...RIVALS[0]! });
    earth.height = (x, z) => this.land.height(x, z);
    this.cruise = new Cruise(this.land, this.small ? 10 : 22);
    this.country = new Country(this.land, this.plan, this.cruise, this.small);
    this.parcel = new Mesh(parcels().build(), surface({ low: this.small, keep: true }));
    this.parcel.visible = false;
    this.model.seat.add(this.parcel);
    this.jobs = new CityJobs(this.world, this.player, this.hud, this.sound, this.chase, () => [...this.rides.stops, ...this.land.stops(this.save.taxi.level)], {
      save: () => this.save, earn: (m, x) => this.earn(m, x), remark: (c) => this.remark(c), seat: (j) => this.seat(j), mood: () => this.passenger?.mood ?? 75,
      report: (r, next, again, list) => {
        this.ending = { next, again, list };
        this.hud.report(r);
        this.go("skyend");
      },
      list: (w) => (w === "chase" ? this.openChase() : this.openTaxi()), after: (t, f) => this.after(t, f),
    }, this.small);
    this.rain = new Rain(this.small);
    this.stage.scene.add(this.rain.lines);
    this.workshop = buildWorkshop(this.small);
    this.spots = cityCoins(this.plan, this.world);
    this.cityCoins = new InstancedMesh(coinShape().build(), surface({ low: this.small, keep: true }), this.spots.length);
    this.cityCoins.frustumCulled = false;
    this.cityCoins.castShadow = true;
    this.online = new Online(new Friends(art, this.movers.smoke, this.small), {
      person: () => ({ name: this.save.online.name, paint: this.save.paint, vehicle: this.save.vehicle }),
      refresh: () => this.lobby(),
      enter: () => {
        this.toTitle(false);
        this.play();
        this.hud.say(`You are in room ${this.online.room!.code}. Others drive here too.`, 6);
      },
      race: (course, slot, others) => void this.onlineRace(course, slot, others),
      fix: (done) => this.fixed(done),
      home: (id, name, time) => {
        if (id === this.online.me) {
          if (this.race) this.race.me.time = time;
          return this.hud.say("You are home! Waiting for the others…", 5);
        }
        this.hud.say(`${name} is home: ${clock2(time)}`, 3);
      },
      end: (list, match) => this.onlineEnd(list, match),
      horn: (at) => Math.hypot(at[0] - this.chase.camera.position.x, at[2] - this.chase.camera.position.z) < 90 && this.sound.horn("bulb"),
      bang: (at, force, mine) => this.sky.run && this.sky.bang(at, force, mine),
      wreck: (at, name, mine, byMe) => {
        if (!this.sky.run) return;
        this.sky.boom(mine ? this.sky.run.rig.p : at ?? this.sky.run.rig.p, mine);
        if (mine) this.hud.say("You are out! Watch how it ends.", 5);
        else this.hud.chapter(byMe ? "You wrecked" : "Out", name);
      },
      say: (text) => this.hud.say(text, 3),
      closed: (why) => this.onlineClosed(why),
    });
    loose.add(this.online.view.group, this.country.group, this.jobs.patrol.group, this.raceGhost.root, this.workshop, this.cityCoins);
    this.stage.add(this.movers.group, this.memories.group, this.markers.group, this.souvenirs.group, this.raceView.group, loose);
    this.rides = new Rides(this.plan, this.save);
    this.keepsakes();
    this.markers.takePhotos(this.stage.renderer, this.stage.scene.environment);

    this.input = new Input(this.hud, {
      horn: () => this.horn(),
      recover: () => this.recover(),
      pause: () => (["garage", "race", "sky", "board", "settings", "atlas", "online"].includes(this.mode) ? this.back() : this.togglePause()),
      mute: () => {
        this.hud.say(this.sound.toggle() ? "Sound off" : "Sound on", 1.5);
        if (this.mode === "settings") this.rows();
      },
      camera: () => this.camera(),
      map: () => this.openMap(),
      touch: () => this.hud.touch(),
      keys: () => this.hud.isTouch && this.hud.touch(false),
      enter: () => {
        if (this.mode === "title") this.carryOn();
        else if (this.mode === "pause") this.togglePause();
        else if (["garage", "race", "sky", "board", "settings", "atlas", "online"].includes(this.mode)) this.back();
        else if (this.mode === "skyend") this.skyNext();
        else if (this.mode === "result") this.driveOn();
        else if (this.mode === "podium") this.again();
      },
    });
    this.level = this.startLevel();
    this.buttons();
    portal.onMute((on) => this.sound.silence("site", on));
    this.apply(true);
    this.dress();
    this.hud.again(this.lastName());
    this.hud.driver(this.save);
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
    // Somebody followed the link of a friend.
    const code = cleanCode(new URLSearchParams(location.search).get("room"));
    if (code && SERVER) this.openOnline(code);
    this.stage.renderer.setAnimationLoop((now) => this.frame(now));
  }

  /* ------------------------------------------------------------------ screens */

  private buttons() {
    const on = (id: string, f: () => void) => document.getElementById(id)!.addEventListener("click", f);
    on("drive", () => {
      this.remember("drive");
      this.play();
    });
    on("open-world-1", () => this.openWorld());
    on("continue", () => this.carryOn());
    on("p-controls", () => this.hud.controls(!document.getElementById("pause")!.classList.contains("keys-open")));
    on("resume", () => this.togglePause());
    on("menu", () => this.togglePause());
    on("back", () => this.recover());
    for (const n of [1, 2]) {
      on(`open-garage-${n}`, () => this.openGarage());
      on(`open-race-${n}`, () => this.openRaces());
      on(`open-taxi-${n}`, () => this.openTaxi());
      on(`open-board-${n}`, () => this.openBoard());
      on(`open-settings-${n}`, () => this.openSettings());
    }
    on("open-sky-1", () => this.openSky("sky"));
    on("open-roof-1", () => this.openSky("roof"));
    on("open-giant-1", () => this.openSky("giant"));
    on("open-derby-1", () => this.openSky("derby"));
    on("open-chase-1", () => this.openChase());
    on("open-online-1", () => this.openOnline());
    this.hud.show("open-online-1", !!SERVER);
    on("on-race", () => this.online.go({ t: "quick", mode: "race" }));
    on("on-derby", () => this.online.go({ t: "quick", mode: "race", derby: true }));
    on("on-make-derby", () => this.online.go({ t: "make", mode: "race", course: "derby-mela", open: false }));
    on("on-roam", () => this.online.go({ t: "quick", mode: "roam" }));
    on("on-make-race", () => this.online.go({ t: "make", mode: "race", course: "chowk", open: false }));
    on("on-make-roam", () => this.online.go({ t: "make", mode: "roam", course: "chowk", open: false }));
    on("on-ready", () => {
      this.sound.click();
      this.online.send({ t: "ready", on: !this.online.seat?.ready });
    });
    on("on-copy", () => void this.copyRoom());
    document.getElementById("on-course")!.addEventListener("change", (e) => this.online.send({ t: "course", course: (e.target as HTMLSelectElement).value as Course }));
    document.getElementById("on-join")!.addEventListener("submit", (e) => {
      e.preventDefault();
      const code = cleanCode((document.getElementById("on-code") as HTMLInputElement).value);
      if (code) this.online.go({ t: "join", code });
    });
    document.getElementById("on-name")!.addEventListener("input", (e) => {
      this.save.online.name = (e.target as HTMLInputElement).value;
      store(this.save);
    });
    on("quit-online", () => {
      this.online.leave();
      if (this.race || this.sky.run) return this.toTitle();
      this.togglePause();
    });
    on("open-map", () => this.openMap());
    on("map", () => this.openMap());
    on("quit-job", () => {
      this.jobs.stop();
      this.sound.music.play("today");
      this.togglePause();
    });
    for (const id of ["g-ok", "race-ok", "sky-ok", "board-ok", "settings-ok", "atlas-ok", "online-ok"]) on(id, () => this.back());
    on("cam", () => this.camera());
    on("p-camera", () => this.camera());
    on("to-title", () => this.toTitle());
    on("quit-sky", () => {
      this.endSky();
      this.togglePause();
    });
    on("se-next", () => this.skyNext());
    on("se-again", () => (this.ending ? this.ending.again() : this.skyAgain()));
    on("se-levels", () => {
      if (this.ending) return this.ending.list();
      this.endSky();
      this.behind = "title";
      this.openSky(this.shelf);
    });
    on("se-title-btn", () => this.toTitle());
    on("p-again", () => this.again());
    on("p-shop", () => this.afterRace(() => {
      this.behind = "play";
      this.openRaces();
    }));
    on("p-city", () => {
      if (!this.placed) return this.afterRace(() => this.go("play"));
      this.online.leave();
      this.toTitle();
    });
    on("quit-race", () => {
      this.endRace();
      this.togglePause();
    });
    on("r-ok", () => this.driveOn());
    on("restart", () => {
      if (this.sky.run) {
        this.skyAgain();
        return;
      }
      if (this.race) {
        const id = this.race.cup.id;
        return this.startRace(id);
      }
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
      const was = this.behind;
      this.endSky();
      this.endRace();
      this.endRide();
      const quality = this.save.quality;
      this.save = { ...wipe(this.save.settings), quality };
      store(this.save);
      this.rides = new Rides(this.plan, this.save);
      this.dress();
      this.keepsakes();
      this.hud.driver(this.save);
      this.hud.album(this.save, this.markers.portraits);
      this.player.place(SPAWN.x, SPAWN.z, SPAWN.heading);
      this.savePose();
      this.chase.snap(this.player);
      this.unwipe();
      this.go(was === "title" ? "title" : "pause");
    });
  }

  private remember(what: string) {
    this.save.last = what;
    store(this.save);
  }
  /** What the Continue button would do, in words. Null for somebody who has not played yet. */
  private lastName(): string | null {
    const [kind, id] = this.save.last.split(":");
    if (kind === "sky") return id === "park" ? "Sky Park" : ALL_LEVELS.find((l) => l.id === id)?.name ?? null;
    if (kind === "cup") return CUPS.find((c) => c.id === id)?.name ?? null;
    return { drive: "Drive", world: "Open World", taxi: "Taxi", chase: "Police" }[kind!] ?? (this.save.done.length ? "Drive" : null);
  }
  private carryOn() {
    const [kind, id] = this.save.last.split(":");
    if (this.lastName() && kind === "sky") return void this.startSky(id as Place);
    if (this.lastName() && kind === "cup") return this.startRace(id as CupId);
    if (kind === "taxi") return this.openTaxi();
    if (kind === "chase") return this.openChase();
    if (kind === "world") return this.openWorld();
    this.play();
  }
  /** Out through the Gaon Gate. Whoever is outside already goes on from there. */
  private openWorld() {
    this.remember("world");
    this.play();
    const p = this.player;
    if (inTown(p.x, p.z)) {
      p.place(-238, -45, -Math.PI / 2);
      this.savePose();
      this.chase.snap(p);
    }
    this.hud.say(this.hud.isTouch ? "Twelve places to find. Tap the round map for the big one." : "Twelve places to find. N opens the map.", 6);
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
    this.hud.say(touch ? "Hold GO. Slide your left thumb to steer." : "Arrow keys or W A S D to drive. Shift is nitro, C changes the camera.", 5);
    if (!this.save.done.length) this.after(5.6, () => this.hud.say("Follow the golden arrow. Someone is waiting for you.", 6));
  }
  private go(mode: Mode) {
    this.mode = mode;
    this.workshop.visible = mode === "garage";
    if (mode === "title") {
      this.hud.again(this.lastName());
      this.hud.driver(this.save);
      this.hud.album(this.save, this.markers.portraits);
    }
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
    const sky = !!this.sky.run;
    this.hud.show("leave", this.rides.state === "riding" && !sky);
    const live = this.online.racing;
    this.hud.show("quit-online", !!this.online.room);
    this.hud.show("restart", !live);
    this.hud.show("quit-race", !!this.race && !live);
    this.hud.show("quit-job", this.jobs.busy && !sky);
    this.hud.show("quit-sky", sky && !live);
    this.hud.controls(false);
    this.hud.show("keys-road", !sky);
    this.hud.show("keys-sky", sky);
    this.hud.label("restart", sky ? "Restart" : this.race ? "Restart race" : "Clock tower");
    this.cameraLabel();
    this.sound.pause(this.mode === "pause");
  }
  /** Open one of the menus. It closes back to where you were. */
  private menu(mode: Mode) {
    this.sound.start();
    this.sound.pause(false);
    if (this.mode === "title" || this.mode === "pause") this.behind = this.mode;
    this.go(mode);
    this.sound.click();
  }
  private back() {
    this.unwipe();
    this.asking = null;
    if (this.mode === "garage") {
      this.trying = null;
      this.dress();
      if (!this.sky.run) this.cityLight(true);
      else this.sky.relight();
    }
    store(this.save);
    this.prizes();
    if (this.mode === "online") {
      // The same button leaves the room first, and then the lobby.
      if (this.online.room) return this.online.leave();
      this.online.close();
      return this.go("title");
    }
    // The others should see the new paint too.
    if (this.online.room) this.online.go(null);
    if (this.behind === "title") return this.go("title");
    // From a pause menu, go straight on driving.
    this.go("play");
    if (!this.race && !this.sky.run) this.chase.snap(this.player);
  }
  private unwipe() {
    this.wiping = false;
    this.hud.label("wipe", "Start the whole story again");
  }
  /** Leave everything and show the title. */
  private toTitle(leave = true) {
    if (leave) this.online.close();
    this.placed = false;
    this.endSky();
    this.endRace();
    this.endRide();
    this.jobs.stop();
    this.ending = null;
    this.sound.pause(false);
    this.sound.music.play("today");
    this.chase.snap(this.player);
    store(this.save);
    this.behind = "title";
    this.go("title");
  }

  private openGarage() {
    this.stage.light("day", true);
    this.menu("garage");
    this.shelves();
  }
  /** Something from the shelf that is only being looked at, not paid for. */
  private trying: (Partial<Look> & { vehicle?: VehicleId; paint?: string }) | null = null;
  /** Tapped once. The second tap buys it. */
  private asking: string | null = null;
  private worn = "";
  private dress() {
    const s = this.save, { vehicle = s.vehicle, paint = s.paint, ...look } = this.trying ?? {};
    if (paint !== this.worn) {
      this.worn = paint;
      this.model.setPaint(PAINTS.find((q) => q.id === paint)!);
    }
    this.model.dress(vehicle, { ...s.look, ...look });
  }
  private shelves() {
    this.hud.garage(this.save, (kind, id) => this.pick(kind, id), this.asking);
  }
  /** True when this was the second tap. The first one only shows how it looks. */
  private sure(key: string, show: typeof this.trying): boolean {
    if (this.asking === key) {
      this.asking = null;
      return true;
    }
    this.asking = key;
    this.trying = show;
    this.dress();
    this.sound.click();
    return false;
  }
  private pick(kind: Shelf, id: string) {
    const s = this.save;
    // Another shelf: take off what was only tried on.
    if (!id) {
      this.asking = this.trying = null;
      this.dress();
      return this.shelves();
    }
    const pay = (price: number) => {
      if (s.money < price) {
        this.sound.crash(3);
        return false;
      }
      s.money -= price;
      if (price) this.sound.coin();
      return true;
    };
    if (kind === "parts") return this.buyPart(id as PartId);
    if (kind === "vehicle") {
      const v = vehicleOf(id as typeof s.vehicle);
      if (!s.vehicles.includes(v.id)) {
        if (levelFrom(s.xp).level < v.level) return;
        if (!this.sure(`vehicle:${id}`, { vehicle: v.id })) return this.shelves();
        if (!pay(v.price)) return;
        s.vehicles.push(v.id);
        this.sound.fanfare(2);
      }
      s.vehicle = v.id;
    } else if (kind === "paint" || kind === "horn") {
      const item = (kind === "paint" ? PAINTS : HORNS).find((q) => q.id === id)!;
      if (!s.owned.includes(id)) {
        if (!this.sure(`${kind}:${id}`, kind === "paint" ? { paint: id } : null)) {
          if (kind === "horn") this.sound.horn(id as HornId);
          return this.shelves();
        }
        if (!pay(item.price)) return;
        s.owned.push(id);
      }
      if (kind === "paint") s.paint = id;
      else {
        s.horn = id as HornId;
        this.sound.horn(s.horn);
      }
    } else {
      const item = SHELVES[kind].find((q) => q.id === id)!, key = ownKey(kind, id);
      if (item.price && !s.owned.includes(key)) {
        if (!this.sure(`${kind}:${id}`, { [kind]: id })) return this.shelves();
        if (!pay(item.price)) return;
        s.owned.push(key);
      }
      s.look[kind] = id;
    }
    this.asking = this.trying = null;
    this.dress();
    this.sound.click();
    store(s);
    this.shelves();
  }

  private openSettings() {
    this.menu("settings");
    this.rows();
  }
  private rows() {
    this.hud.settings(this.save, (f) => {
      const q = this.save.quality, slide = document.activeElement instanceof HTMLInputElement;
      f(this.save.settings, this.save);
      if (q !== this.save.quality) {
        this.level = this.startLevel();
        this.slow = { n: 0, ms: 0, wait: 2 };
        this.resize();
      }
      this.apply();
      store(this.save);
      // A slider must stay under the finger.
      if (!slide) this.rows();
    }, this.sound.muted, () => {
      this.sound.toggle();
      this.rows();
    });
  }
  /** Use what is written in the settings. */
  private apply(atOnce = false) {
    const q = this.save.settings;
    this.sound.volumes(q.sound, q.music);
    this.chase.away = [0.78, 1, 1.32][q.distance]!;
    this.chase.shaking = q.shake;
    if (!this.sky.run) this.cityLight(atOnce);
    this.cameraLabel();
  }
  private cityLight(atOnce: boolean) {
    const c = this.save.settings.city;
    if (c === "cycle") this.stage.hour(this.weather.hour);
    else this.stage.light(c, atOnce);
  }
  /** The day goes on and the weather changes, but only in the city of today: races and memories have their own sky. */
  private outside(dt: number) {
    const q = this.save.settings, w = this.weather, fixed: Partial<Record<typeof q.weather, Sky>> = { clear: "clear", rain: "rain", fog: "fog", storm: "storm" };
    const want = this.race ? "clear" : fixed[q.weather];
    if (want && w.now !== want) w.set(want);
    w.step(dt, !want, q.city === "cycle" && !this.race);
    const today = this.stage.world === WORLD.today ? 1 : 1 - this.stage.depth, a = this.stage.air;
    a.cloud = w.air.cloud;
    a.rain = w.air.rain;
    a.fog = w.air.fog;
    a.flash = w.flash > 0 && !this.chase.calm ? Math.abs(Math.sin(w.flash * 26)) * Math.min(1, w.flash * 3) : 0;
    this.world.wet = U.uWet.value = this.race ? 0 : w.air.wet * today;
    if (q.city === "cycle") this.stage.hour(w.hour);
    this.stage.refresh();
    this.rain.update(this.chase.camera.position, w.air.rain * today, w.air.wind, this.stage.mood.night);
    if (w.thunder && today > 0.5) this.sound.thunder(Math.random());
    this.sound.around(w.air.rain * today, this.siren);
    this.hud.air(this.race ? "" : `${q.city === "cycle" ? `${clockText(w.hour)} · ` : ""}${SKY_NAME[w.now]}`);
    if (w.air.rain > 0.3 && today > 0.5 && this.player.grounded && Math.abs(this.player.forward) > 7 && Math.random() < dt * 30) {
      const p = this.player, s = Math.sin(p.heading), c = Math.cos(p.heading), side = Math.random() < 0.5 ? -0.7 : 0.7;
      this.movers.smoke.emit(p.x - s + c * side, p.y + 0.1, p.z - c - s * side, { vx: c * side * 3 - p.vx * 0.1, vy: 1.6, vz: -s * side * 3 - p.vz * 0.1, size: 0.4, life: 0.5, grow: 1.6, fall: 6, color: "#dfe8f0", alpha: 0.3 });
    }
  }
  /** How loud the police are, 0 to 1. */
  private siren = 0;

  /** Something happened while somebody sits in the back. */
  remark(cause: Cause) {
    const q = this.save.settings;
    const line = this.passenger?.on(cause, q.speech === "hindi") ?? null;
    if (line) this.comment(line);
  }
  private comment(line: string) {
    const g = this.guest, q = this.save.settings;
    if (!g || g.at !== "seat" || q.speech === "off") return;
    const who = g.who, name = who.story ? who.story.name : FARES[who.look]!.name;
    this.hud.speak(name, line, this.markers.portraitOf(who));
    if (!q.voice || !this.aloud(line, who)) this.sound.talk(line, who.story ? VOICE[who.story.id] : FARE_VOICE[who.look]!);
  }
  /** The browser's own voice, if it has one for Hindi or Indian English. */
  private aloud(line: string, who: Waiting): boolean {
    if (!("speechSynthesis" in window) || this.sound.muted) return false;
    const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith("hi")) ?? speechSynthesis.getVoices().find((v) => v.lang === "en-IN");
    if (!voice) return false;
    const u = new SpeechSynthesisUtterance(line);
    u.voice = voice;
    u.lang = voice.lang;
    u.volume = this.save.settings.sound;
    u.rate = 1.08;
    u.pitch = Math.max(0.6, Math.min(1.6, (who.story ? VOICE[who.story.id] : FARE_VOICE[who.look]!) / 260));
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    return true;
  }

  private cameraLabel() {
    this.hud.label("p-camera", this.save.settings.camera === "first" ? "View: driver" : "View: behind");
  }
  private camera() {
    const q = this.save.settings;
    q.camera = q.camera === "first" ? "third" : "first";
    store(this.save);
    this.cameraLabel();
    if (this.mode !== "play") return;
    const at = this.model.root.position;
    this.chase.switch(at);
    this.hud.say(q.camera === "first" ? "Driver's seat" : "Behind the rickshaw", 1.2);
  }

  private openBoard() {
    this.prizes();
    this.hud.board(this.save);
    this.menu("board");
  }

  /* --------------------------------------------------------------- progress */

  /** Money and experience, and everything that follows from them. */
  private earn(money: number, xp: number) {
    const s = this.save;
    s.money += money;
    const up = gainXp(s, xp);
    if (up) this.hud.prize(levelPrize(s, up));
    this.prizes();
    this.hud.purse(s.money);
    store(s);
  }
  private prizes(): string[] {
    const won = settle(this.save);
    won.forEach((p, i) => this.after(i * 0.5, () => {
      this.hud.prize(p);
      this.sound.badge();
    }));
    if (won.length) {
      this.hud.purse(this.save.money);
      store(this.save);
    }
    return won.map((p) => (p.kind === "daily" ? p.text : p.name));
  }
  private add(what: Count, n: number) {
    count(this.save, what, n);
  }
  /** Look for prizes and write the save now and then, never in every frame. */
  private keep(dt: number) {
    this.saving += dt;
    if (this.saving < 2.5) return;
    this.saving = 0;
    this.prizes();
    store(this.save);
  }

  /* -------------------------------------------------------------- sky stunt */

  /* ------------------------------------------------------------ multiplayer */

  private openOnline(code = "") {
    const name = document.getElementById("on-name") as HTMLInputElement;
    name.value = this.save.online.name;
    if (code) (document.getElementById("on-code") as HTMLInputElement).value = code;
    this.behind = "title";
    this.menu("online");
    this.online.door(true);
  }
  private lobby() {
    if (this.mode !== "online") return;
    const o = this.online;
    this.hud.online({ state: o.state, note: o.note, room: o.room, me: o.me, rooms: o.rooms, join: (code) => o.go({ t: "join", code }) });
  }
  private async copyRoom() {
    const code = this.online.room?.code;
    if (!code) return;
    const link = `${location.origin}${location.pathname}?room=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      this.hud.label("on-copy", "Copied!");
    } catch {
      this.hud.label("on-copy", `Code: ${code}`);
    }
    setTimeout(() => this.hud.label("on-copy", "Copy the link"), 1800);
  }
  private async onlineRace(course: Course, slot: number, others: readonly { id: number; name: string }[]) {
    this.online.door(false);
    this.placed = false;
    this.endSky();
    if (isSky(course)) await this.climb(course as SkyLevelId, PLAIN, slot, isDerby(course) ? others.length + 1 : 0);
    else this.begin(CUPS.find((c) => c.id === course)!, { ...ORDINARY }, undefined, { slot, others });
    // Somebody may have left while the road was being built.
    if (!this.online.racing) return;
    this.online.ready();
  }
  /** The server's clock is the only one that counts. */
  private tickOnline(r: { clock: number }) {
    const d = this.online.clock - r.clock;
    if (Math.abs(d) > 0.2) r.clock += d;
    else if (r.clock > 0.1) r.clock += d * 0.05;
  }
  private fixed(done: number) {
    if (this.sky.run) return this.sky.run.rewind(Math.round(done));
    const r = this.race;
    if (!r) return;
    r.me.total = done;
    r.me.time = null;
    r.put(r.me);
    this.online.back();
    this.savePose();
    this.chase.snap(this.player);
  }
  private onlineEnd(list: readonly Placed[], match: string) {
    const s = this.save, me = list.find((r) => r.id === this.online.me);
    if (!this.race && !this.sky.run) return;
    const fresh = !!me && !s.online.paid.includes(match), xp = me?.time != null ? [80, 60, 45, 30, 25, 20][me.place - 1] ?? 20 : 10;
    if (fresh) {
      s.online.paid = [...s.online.paid, match].slice(-30);
      if (me.time !== null) {
        s.online.races++;
        if (me.place === 1) s.online.wins++;
        this.add("races", 1);
      }
      this.earn(me.prize, xp);
    }
    this.later = [];
    this.book.bank();
    this.placed = true;
    this.hud.fade(false);
    this.hud.standings(list, this.online.me, this.online.nameOf(this.online.room?.course ?? "chowk"), `+ ${xp} XP · Online wins: ${s.online.wins}`);
    this.go("podium");
    if (me?.time != null && me.place <= 3) this.sound.fanfare(4 - me.place);
    else this.sound.lost();
  }
  private toLobby() {
    this.toTitle(false);
    if (!this.online.room) this.openOnline();
    else {
      this.behind = "title";
      this.menu("online");
      this.lobby();
    }
  }
  private onlineClosed(why: string) {
    if (this.mode === "online") return this.lobby();
    if (this.race?.online || this.sky.slot !== undefined) {
      this.toTitle();
      this.openOnline();
      this.online.note = why;
      return this.lobby();
    }
    this.hud.say(`${why} You drive alone now.`, 5);
  }
  /** Where others see me. */
  private showMe(input: SkyInput) {
    const p = this.player, t = this.tilt, s = Math.sin(p.heading), c = Math.cos(p.heading);
    this.online.pose([p.x, p.y, p.z], [s * Math.cos(t), -Math.sin(t), c * Math.cos(t)], [s * Math.sin(t), Math.cos(t), c * Math.sin(t)], p.forward, p.steer,
      (p.boost > 0 ? FLAG.boost : 0) | (Math.abs(p.slide) > 3 && p.grounded ? FLAG.slide : 0) | (input.throttle < 0 ? FLAG.brake : 0) | (p.grounded ? 0 : FLAG.air));
  }
  /** Others on the road, in the race list and on the map. */
  private follow() {
    const r = this.race;
    if (!r?.online) return;
    const all = this.online.friends(), times = this.online.match?.times;
    for (const q of r.racers) {
      if (q.far === undefined) continue;
      const f = all.find((o) => o.id === q.far);
      q.total = this.online.done(q.far);
      q.time = times?.get(q.far) ?? null;
      if (f?.at) [q.car.x, q.car.y, q.car.z] = f.at.p;
    }
  }
  private netLine() {
    const o = this.online, n = o.room?.seats.length ?? 0;
    this.hud.net(!o.room ? null : o.state === "lost" ? "Reconnecting…" : `${o.room.code} · ${n} ${n === 1 ? "driver" : "drivers"} · ${o.ping} ms`, o.state === "lost");
  }

  /* ------------------------------------------------------------- open world */

  private openMap() {
    if (this.sky.run || this.race || (this.mode !== "play" && this.mode !== "pause")) return;
    const p = this.player, busy = this.jobs.busy || this.rides.state !== "free" || this.jobs.police.level > 0;
    this.hud.atlas(this.save, p, this.dots(), (id) => {
      const d = DISTRICTS.find((q) => q.id === id)!;
      if (busy) return this.sound.crash(3);
      p.place(...d.at);
      this.savePose();
      this.chase.snap(p);
      this.back();
      this.hud.banner(d.name);
    });
    this.behind = "pause";
    this.menu("atlas");
  }
  /** Gates, trains, country traffic and the places you find. */
  private outdoors() {
    const p = this.player, story = !!this.rides.ride?.story, want = !!this.race || story || this.stage.world !== WORLD.today;
    // Never close a gate while somebody stands in it.
    if (this.world.closed !== want && (!want || inTown(p.x, p.z) && OPENINGS.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 12))) this.world.shut(want);
    this.railTime += STEP;
    this.cruise.step(STEP, p, barrierAt(this.railTime));
    if (this.race || inTown(p.x, p.z)) {
      if (!this.race) this.find();
      return;
    }
    for (const c of this.cruise.list) {
      if (Math.abs(c.x - p.x) > 9 || Math.abs(c.z - p.z) > 9 || Math.abs(c.y - p.y) > 3) continue;
      const s = Math.sin(c.heading), q = Math.cos(c.heading), spec = CRUISER[c.kind], reach = Math.max(0, spec.length / 2 - spec.radius);
      for (const b of Rickshaw.circles(p.x, p.z, p.heading)) {
        const along = clamp((b.x - c.x) * s + (b.z - c.z) * q, -reach, reach), dx = b.x - c.x - s * along, dz = b.z - c.z - q * along, d = Math.hypot(dx, dz) || 0.01, depth = b.r + spec.radius - d;
        if (depth <= 0 && depth > -0.8 && Math.hypot(p.vx - s * c.speed, p.vz - q * c.speed) > 14 && this.book.near(c)) this.add("near", 1);
        if (depth <= 0) continue;
        this.book.touched(c);
        const force = p.shove(dx / d, dz / d, depth, s * c.speed, q * c.speed, 0.35);
        if (force > 0.6) c.speed *= 0.4;
        if (force > 2.5) this.hit(force, b.x - (dx / d) * b.r, b.z - (dz / d) * b.r);
      }
    }
    const front = trainAt(this.railTime);
    if (front !== null && p.x < front + 1.5 && p.x > front - RAIL.length && Math.abs(p.z - RAIL.z) < 2.9) {
      // The train does not stop, but it is polite: it only pushes you off the rails.
      const side = Math.sign(p.z - RAIL.z) || 1, force = p.shove(0, side, 2.9 - Math.abs(p.z - RAIL.z), 0, side * 9, 0.6);
      if (force > 1) {
        this.hit(14, p.x, p.z);
        this.sound.boom(4);
      }
    }
    this.find();
  }
  private find() {
    const d = districtAt(this.player.x, this.player.z);
    if (!d || d.id === this.place) return;
    this.place = d.id;
    if (this.save.places.includes(d.id)) return;
    this.save.places.push(d.id);
    this.hud.chapter("New place", d.name);
    this.sound.flower();
    this.earn(25, 40);
  }

  /* ------------------------------------------------------- police and taxi */

  /** A free street somewhere in the middle of the city. */
  private toCity(x: number, z: number, heading: number) {
    this.endSky();
    this.endRace();
    this.endRide();
    this.jobs.stop();
    this.ending = null;
    this.sound.start();
    this.sound.pause(false);
    if (Number.isFinite(x)) this.player.place(x, z, heading);
    this.savePose();
    this.chase.snap(this.player);
    this.go("play");
  }
  private openChase() {
    const best = this.save.chase.best;
    this.hud.cards("Police Chase", CASES.map((c, i) => {
      const open = i === 0 || best[i - 1] !== undefined, mine = best[i];
      return {
        name: c.name, about: open ? c.about : `Get away in ${CASES[i - 1]!.name} first.`, tone: (["day", "gold", "gold", "dusk", "night"] as const)[i]!, hard: c.level, locked: !open, badge: "★", medal: mine === undefined ? undefined : mine <= c.gold ? 3 : 2,
        foot: mine !== undefined ? clock2(mine) : open ? `₹${c.pay} · gold under ${c.gold} s` : "Locked",
        go: () => {
          this.remember("chase");
          this.toCity(-45, -80, 0);
          this.jobs.startCase(i);
        },
      };
    }));
    this.hud.purse(this.save.money);
    this.menu("sky");
  }
  private openTaxi() {
    const t = this.save.taxi, next = COMPANY[t.level], now = COMPANY[t.level - 1]!;
    this.jobs.refresh();
    const opens = (Object.keys(KINDS) as (keyof typeof KINDS)[]).filter((k) => KINDS[k].level === t.level + 1).map((k) => KINDS[k].name.toLowerCase());
    this.hud.cards("Taxi Company", this.jobs.offers.map((j) => ({
      name: KINDS[j.kind].name, about: `${KINDS[j.kind].text}. ${j.stops[0]!.name} to ${j.stops.slice(1).map((s) => s.name).join(", then ")}.`, tone: j.limit ? "dusk" as const : KINDS[j.kind].level > 3 ? "gold" as const : "day" as const, badge: "₹",
      foot: `₹${j.pay} · ${j.metres} m${j.limit ? ` · ${j.limit} s` : ""}`,
      go: () => {
        this.remember("taxi");
        const here = !this.sky.run && !this.race;
        this.toCity(here ? NaN : SPAWN.x, SPAWN.z, SPAWN.heading);
        this.jobs.take(j);
      },
    })), next ? { name: now.name, text: `Grow to “${next.name}” for ₹${next.cost.toLocaleString("en-IN")}: better pay${opens.length ? ` and new work: ${opens.join(", ")}` : ""}.`, foot: `${t.jobs} jobs · ₹${t.earned.toLocaleString("en-IN")} earned`, off: this.save.money < next.cost, go: () => {
      if (this.save.money < next.cost) return;
      this.save.money -= next.cost;
      t.level++;
      this.sound.fanfare(3);
      this.earn(0, 60);
      this.openTaxi();
    } } : { name: now.name, text: "The biggest taxi company in the city. Every customer calls you first.", foot: `${t.jobs} jobs · ₹${t.earned.toLocaleString("en-IN")} earned`, off: true, go: () => {} });
    this.hud.purse(this.save.money);
    this.menu("sky");
  }
  /** Who or what is in the back for a taxi job. */
  private seat(job: Job | null) {
    this.parcel.visible = false;
    this.dropGuest();
    this.passenger = null;
    if (!job) return;
    if (KINDS[job.kind].goods) return void (this.parcel.visible = true);
    const who: Waiting = { key: "", story: null, look: job.look, from: job.stops[0]!, to: job.stops[1]! }, actor = this.markers.actorOf(who), m = actor.mesh;
    this.markers.busy = actor;
    this.guest = { actor, who, at: "seat", t: 0 };
    m.visible = true;
    this.model.seat.add(m);
    m.position.set(0, 0.9 - 0.78 * m.scale.x, 0.06);
    m.rotation.set(0, 0, 0);
    actor.pose({ sit: 1 });
    this.passenger = new Passenger(job.look % 2 === 1);
  }

  private openSky(shelf: "sky" | "roof" | "giant" | "derby") {
    this.shelf = shelf;
    this.hud.levels(this.save, shelf, (id) => void this.startSky(id));
    this.menu("sky");
  }
  async startSky(place: Place) {
    const s = this.save;
    if (place !== "park" && !levelOpen(place, Object.keys(s.sky.best))) return;
    this.online.close();
    this.remember(`sky:${place}`);
    await this.climb(place, skyTune(s.vehicle, s.tune));
  }
  private async climb(place: Place, tune: SkyTune, slot?: number, arena = 0) {
    const s = this.save;
    this.ending = null;
    this.jobs.stop();
    this.sky.tough = toughness(s.vehicle, s.tune);
    this.endSky();
    this.endRace();
    this.endRide();
    this.later = [];
    this.sound.start();
    this.sound.pause(false);
    this.hud.label("wait-text", place === "park" || listOf(place)[0]!.id === "highway" ? "Climbing into the sky…" : listOf(place)[0]!.rivals ? "Climbing onto the roof…" : listOf(place)[0]!.derby ? "Opening the arena…" : "Blowing up the tyres…");
    this.go("wait");
    const soft = () => new Promise<void>((r) => setTimeout(r, 30));
    await soft();
    this.markers.update(0, this.rides, { x: 0, y: 0, z: 0, heading: 0, speed: 0 }, false, false, { x: 0, z: 0 });
    this.skids.mesh.visible = this.cityCoins.visible = false;
    await this.sky.open(place, tune, s.sky.flowers, s.sky.tasks, soft, slot, arena);
    if (slot !== undefined && !this.online.racing) return this.endSky();
    this.hud.label("wait-text", "One moment…");
    this.beginSky();
  }
  private beginSky() {
    const park = !this.sky.level, touch = this.hud.isTouch;
    this.said = { jumps: 0, flips: 0, rolls: 0, drift: 0, perfect: 0, near: 0, score: 0 };
    this.later = [];
    this.hud.setGoal("");
    this.hud.hush();
    this.hud.fade(false);
    this.sound.pause(false);
    this.sound.music.play(this.sky.level?.light === "night" ? "arcade" : "sky");
    this.sound.music.energy = 1;
    this.go("play");
    this.hud.banner(park ? "Sky Park" : this.sky.level!.name);
    if (park) this.hud.say(this.save.sky.tasks.length ? "Pink lights are challenges. Marigolds are hidden." : "Drive anywhere. Pink lights start a challenge.", 6);
    else if (this.sky.level!.derby) this.after(3.6, () => this.hud.say("Hit them in the side. Protect your own!", 4));
    else if (this.sky.level!.smash) this.after(3.6, () => this.hud.say(`Knock over ${this.sky.level!.smash} toys!`, 4));
    else if (!this.save.total.flips && !this.sky.level!.size) this.after(4.6, () => this.hud.say(touch ? "In the air: let go of GO and press it again for a flip. DRIFT and steer for a roll." : "In the air: S or a fresh W for a flip, Space and A or D for a roll.", 7));
  }
  private skyAgain() {
    this.sky.restart(this.save.sky.flowers);
    this.beginSky();
  }
  private skyNext() {
    if (this.ending) return (this.ending.next ?? this.ending.list)();
    const list = listOf(this.sky.place), i = list.findIndex((l) => l.id === this.sky.place), next = this.sky.run?.over ? null : list[i + 1];
    if (this.sky.run?.over) return this.skyAgain();
    if (next) void this.startSky(next.id);
    else this.toTitle();
  }
  private endSky() {
    if (!this.sky.run) return;
    store(this.save);
    this.later = [];
    this.sky.close();
    this.skids.mesh.visible = this.cityCoins.visible = true;
    this.hud.skyBar(null);
    this.hud.combo(null);
    this.hud.fade(false);
    this.hud.setGoal("");
    this.cityLight(true);
    this.model.inside(false);
    this.savePose();
    this.chase.snap(this.player);
    this.sound.music.play("today");
    this.sound.music.energy = 0.3 + 0.7 * (this.save.done.length / STORY_ORDER.length);
    this.hud.purse(this.save.money);
  }
  /** What was already added to the long counters. */
  private said = { jumps: 0, flips: 0, rolls: 0, drift: 0, perfect: 0, near: 0, score: 0 };
  private skyTally(r: SkyRun) {
    const t = r.tally, q = this.said, rec = this.save.records, best = r.book.best;
    this.add("jumps", t.jumps - q.jumps);
    this.add("flips", t.flips + t.rolls - q.flips - q.rolls);
    this.add("drift", t.drift - q.drift);
    this.add("perfect", t.perfect - q.perfect);
    this.add("near", t.near - q.near);
    this.add("points", r.book.score - q.score);
    // In the park every banked combo counts at once; a level counts at its finish.
    if (r.free && r.book.score > q.score) {
      localBoard(this.save).add(LIST.combo, r.book.score - q.score, false);
      this.earn(Math.floor((r.book.score - q.score) / 400), (r.book.score - q.score) / 120);
    }
    Object.assign(q, { ...t, score: r.book.score });
    rec.combo = Math.max(rec.combo, best.combo);
    rec.jump = Math.max(rec.jump, best.jump);
    rec.air = Math.max(rec.air, best.air);
    rec.speed = Math.max(rec.speed, t.top);
  }
  private skyCoin(kind: "coin" | "marigold", id: string) {
    const s = this.save;
    if (kind === "coin") {
      this.add("coins", 1);
      s.money += this.sky.level ? 1 : 2;
      return this.hud.purse(s.money);
    }
    if (s.sky.flowers.includes(id)) return;
    s.sky.flowers.push(id);
    this.earn(40, 50);
  }
  private skyLost(l: SkyLevel, r: SkyRun) {
    const old = this.save.sky.best[l.id];
    this.after(1.4, () => {
      this.hud.skyEnd({ level: l, time: r.clock, best: old?.time ?? null, record: false, medal: 0, place: r.place, rivals: r.rivals.length, lost: true, score: r.book.score, bestScore: old?.score ?? 0, combo: r.book.best.combo, falls: r.falls, coins: r.coins, money: 0, xp: 0, news: l.smash ? [`${r.smashed} of ${l.smash} toys`] : [`${r.derby?.you.wrecks ?? 0} wrecked, ${Math.round(r.derby?.you.dealt ?? 0)} damage dealt`], next: null });
      this.go("skyend");
    });
  }
  private skyDone(l: SkyLevel, r: SkyRun) {
    if (this.sky.slot !== undefined) return;
    const newGhost = !l.derby && ghosts.put(l.id, r.tape.pack(r.finished!, new Date().toISOString().slice(0, 10), this.save.vehicle));
    const s = this.save, time = r.finished!, medal = l.derby ? Math.max(0, 4 - r.place) : medalFor(l, time), old = s.sky.best[l.id], score = r.book.score;
    const first = !old, better = Math.max(0, medal - (old?.medal ?? 0));
    s.sky.best[l.id] = { time: Math.min(old?.time ?? 1e9, time), score: Math.max(old?.score ?? 0, score), medal: Math.max(old?.medal ?? 0, medal) };
    const board = localBoard(s);
    if (!l.derby) board.add(LIST.time(l.id), time, true);
    if (score) board.add(LIST.score(l.id), score, false);
    if (r.book.best.combo) board.add(LIST.combo, r.book.best.combo, false);
    // The winner of a race gets more.
    const win = l.derby ? [0.4, 0, -0.4][r.place - 1] ?? -0.8 : l.rivals ? [0.5, 0.25, 0.1][r.place - 1] ?? 0 : 0;
    const money = Math.round((first ? l.pay : l.pay / 3) * (1 + win) + better * l.pay * 0.25 + score / 250), xp = Math.round((first ? l.xp : l.xp / 3) + better * 30 + score / 100);
    const level = levelFrom(s.xp).level, list = listOf(l.id), next = list[list.indexOf(l) + 1] ?? null;
    this.add("stunts", 1);
    this.skyTally(r);
    s.money += money;
    const up = gainXp(s, xp), news: string[] = [];
    if (up) levelPrize(s, up);
    if (first && next) news.push(`New level open: ${next.name}`);
    if (newGhost && !first) news.push("Your ghost drives faster now");
    news.push(...settle(s).filter((p) => p.kind !== "level").map((p) => (p.kind === "badge" ? `Achievement: ${p.name}` : `Challenge: ${p.text}`)));
    const now = levelFrom(s.xp).level;
    if (now > level) news.push(`You are level ${now}`);
    store(s);
    this.sound.music.energy = 0.4;
    for (let k = 0; k < 5; k++) this.after(0.2 + k * 0.3, () => {
      const p = r.rig.p;
      this.memories.firework(p[0] + (Math.random() - 0.5) * 60, p[1] + 18 + Math.random() * 16, p[2] + (Math.random() - 0.5) * 60, 0.9);
      this.sound.boom(30);
    });
    this.after(1.9, () => {
      this.hud.skyEnd({ level: l, time, best: s.sky.best[l.id]!.time, record: !old || time < old.time, medal, place: r.place, rivals: r.rivals.length, score, bestScore: s.sky.best[l.id]!.score, combo: r.book.best.combo, falls: r.falls, coins: r.coins, money, xp, news, next });
      this.go("skyend");
      this.sound.fanfare(Math.max(1, medal));
      this.hud.purse(s.money);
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
    this.cups();
    this.menu("race");
  }
  private cups() {
    this.hud.races(this.save, (id) => this.startRace(id), (id) => this.buyPart(id), this.asking);
  }
  private buyPart(id: PartId) {
    const s = this.save, price = PARTS.find((p) => p.id === id)!.prices[s.tune[id]];
    if (!price || s.money < price) return this.sound.crash(3);
    if (!this.sure(`parts:${id}`, null)) return this.mode === "garage" ? this.shelves() : this.cups();
    s.money -= price;
    s.tune[id]++;
    store(s);
    this.sound.coin();
    this.sound.boost(2);
    if (this.mode === "garage") this.shelves();
    else this.cups();
  }

  startRace(id: CupId, seed?: number) {
    if (!isOpen(id, this.save.cups)) return;
    this.online.close();
    this.remember(`cup:${id}`);
    this.begin(CUPS.find((c) => c.id === id)!, raceTune(this.save.vehicle, this.save.tune), seed);
  }
  private begin(cup: Cup, tune: Tune, seed?: number, online: Race["online"] = null) {
    const id = cup.id;
    this.endSky();
    this.endRace();
    this.endRide();
    this.jobs.stop();
    this.ending = null;
    this.later = [];
    this.sound.start();
    this.sound.pause(false);
    this.traffic.clear(true);
    this.player.rules = STREET;
    // The racing engine is only in the rickshaw while a race is on.
    this.race = new Race(cup, this.world, this.player, tune, seed, true, online);
    this.tank = 1;
    this.book = new StuntBook();
    this.world.fences = this.race.track.barriers;
    this.raceView.open(this.race);
    this.ghost = { run: online ? null : ghosts.get(`cup-${id}`, this.save.settings.ghost), tape: new Recorder(), gap: null };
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
    if (!this.save.races && !online) this.hud.say("Follow the arrow through the gates. Finish in the first three to win money!", 6);
  }
  /** Back to an ordinary day in the city. */
  private endRace() {
    if (!this.race) return;
    this.race = null;
    this.raceGhost.show(null, 0);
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
    if (this.mode === "podium" && this.placed) return this.toLobby();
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
        this.online.back();
        this.savePose();
        this.chase.snap(p);
        return this.hud.say("Back on the track!", 2);
      case "finish": {
        // Online only the server knows who won.
        if (r.online) return;
        const s = this.save, prize = prizeFor(r.cup, e.place), was = CUPS.filter((c) => isOpen(c.id, s.cups)).length;
        s.races++;
        s.money += prize;
        s.cups[r.cup.id] = Math.min(s.cups[r.cup.id] ?? 9, e.place);
        this.add("races", 1);
        this.book.bank();
        ghosts.put(`cup-${r.cup.id}`, this.ghost.tape.pack(e.time, new Date().toISOString().slice(0, 10), s.vehicle));
        const place = localBoard(s).add(LIST.race(r.cup.id), e.time, true), best = localBoard(s).top(LIST.race(r.cup.id))[0]!.value;
        const xp = [150, 110, 80, 50, 40, 30, 25][e.place - 1] ?? 25;
        this.earn(0, xp);
        const opened = CUPS.filter((c) => isOpen(c.id, s.cups))[was];
        for (let k = 0; k < (e.place <= 3 ? 6 : 0); k++) this.after(k * 0.28, () => {
          this.memories.firework(p.x + Math.sin(p.heading) * 40 + (Math.random() - 0.5) * 50, 26 + Math.random() * 14, p.z + Math.cos(p.heading) * 40 + (Math.random() - 0.5) * 50, 0.9);
          this.sound.boom(30);
        });
        this.after(1.6, () => {
          this.hud.podium(r, prize, opened ? `New cup open: ${opened.name}!` : "", `${place === 1 ? "New best time" : "Your best time"} ${clock2(best)} · + ${xp} XP`);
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
    if (this.sky.run) return this.sky.respawn();
    if (this.race) {
      this.race.put(this.race.me);
      this.online.back();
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
    this.passenger = null;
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
    this.passenger?.hush(7);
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
        // Children, captains and arcade queens are not afraid of anything.
        this.passenger = new Passenger(e.ride.story ? ["chintu", "zoya", "captain", "meera"].includes(e.ride.story.id) : e.ride.look % 2 === 1);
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
        this.cheer = this.passenger?.mood ?? 75;
        this.passenger = null;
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

  /** How much the last passenger liked the ride, 0 to 100. A happy one tips more. */
  private cheer = 75;
  private finish(r: Result) {
    const s = this.save, happy = r.story ? 0 : Math.round((r.fare * Math.max(0, this.cheer - 60)) / 100 / 5) * 5;
    r = { ...r, tip: r.tip + happy };
    s.money += r.fare + r.tip;
    if (r.story) s.stars[r.story.id] = Math.max(s.stars[r.story.id] ?? 0, r.stars);
    this.add("rides", 1);
    this.earn(0, r.story ? (r.firstTime ? 90 : 40) : 15);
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
  advance(dt: number, forced?: SkyInput) {
    this.time += dt;
    if (this.mode !== "pause" && this.mode !== "wait" && !(this.behind !== "title" && (this.mode === "settings" || this.mode === "board" || this.mode === "atlas"))) {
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

  private step(raw: SkyInput) {
    const p = this.player;
    if (this.sky.run) {
      if (this.mode !== "play" && this.mode !== "skyend") return;
      const run = this.sky.run;
      if (this.sky.slot !== undefined && this.online.racing) {
        this.tickOnline(run);
        // Platforms and hammers stand where the others see them.
        run.time = this.online.clock + 3.4;
      }
      this.sky.step(this.mode === "play" ? raw : IDLE);
      if (this.online.fighting) this.online.fight(run);
      if (this.sky.slot !== undefined && run.clock > -1) this.online.pose(run.rig.p, run.rig.fwd, run.rig.up, run.rig.speed, run.rig.steer, (run.rig.turbo > 0 || run.rig.burning ? FLAG.boost : 0) | (run.rig.drifting ? FLAG.slide : 0) | (run.rig.grounded ? 0 : FLAG.air), run.passed);
      this.traffic.step(STEP, { x: 9999, y: 0, z: 9999, speed: 0 });
      this.keep(STEP);
      return;
    }
    const race = this.race;
    const still = (race && !race.running) || this.rides.state === "boarding" || this.rides.state === "leaving" || this.mode !== "play";
    const input = still ? IDLE : raw;
    if (this.mode === "play" || this.mode === "result" || this.mode === "podium" || (this.mode === "garage" && !race)) {
      this.nitro(input);
      if (still) {
        p.vx *= 0.86;
        p.vz *= 0.86;
        p.boost = 0;
      }
      p.step(input);
      this.bumpInto();
      this.outdoors();
      this.online.push(p, (f, x, z) => this.hit(f, x, z));
      this.showMe(input);
      this.react(p.events);
      p.events.length = 0;
      this.stunts();
    }
    if (race && (this.mode === "play" || this.mode === "podium")) {
      this.raceView.save(race);
      if (race.online && this.online.racing) this.tickOnline(race);
      this.follow();
      race.step((x, z) => raceRules(worldAt(x, z) as MemoryWorld | 0));
      p.rules = raceRules(worldAt(p.x, p.z) as MemoryWorld | 0);
      if (race.running && race.me.time === null && !race.online) {
        const q = { p: [p.x, p.y, p.z] as const, fwd: [Math.sin(p.heading), 0, Math.cos(p.heading)] as const, up: [0, 1, 0] as const };
        this.ghost.tape.add(race.clock, q);
        if (this.ghost.run && Math.floor(race.clock * 60) % 12 === 0) this.ghost.gap = this.ghost.run.gap(race.clock, q.p);
      }
      for (const e of race.events.splice(0)) this.onRace(e);
    } else if (this.mode === "play") {
      this.jobs.step(Math.hypot(p.vx, p.vz));
      if (!this.jobs.busy) this.rides.step(STEP, { x: p.x, y: p.y, z: p.z, speed: Math.hypot(p.vx, p.vz) });
      for (const e of this.rides.events.splice(0)) this.onRide(e);
      this.help(input);
    }
    if (this.mode === "play") this.keep(STEP);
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

  /** Nitro on the streets: the same turbo that a long drift gives, for as long as the tank lasts. */
  private nitro(input: SkyInput) {
    const p = this.player;
    if (!input.nitro) this.dry = false;
    const was = this.burning;
    this.burning = input.nitro && !this.dry && this.tank > 0 && p.forward > -1 && (p.grounded || was);
    if (this.burning) {
      p.boost = Math.max(p.boost, STEP * 2);
      this.tank = Math.max(0, this.tank - STEP / (SKY.nitro * 0.8 * (this.race?.online ? 1 : tankSize(this.save.tune) * vehicleOf(this.save.vehicle).nitro)));
      this.dry = this.tank === 0;
      if (!was) {
        this.sound.nitro();
        this.chase.kick(0.08);
        this.remark("nitro");
      }
    } else if (!input.nitro) this.tank = Math.min(1, this.tank + STEP * 0.11);
  }
  /** Jumps, drifts and close calls on the ground give points, experience and a little nitro. */
  private stunts() {
    const p = this.player, b = this.book, slide = p.drifting && p.grounded && !p.floating;
    if (!p.grounded) {
      if (!this.air.on) this.air = { on: true, x: p.x, z: p.z, t: 0 };
      this.air.t += STEP;
    } else if (this.air.on) {
      const t = this.air.t, d = Math.hypot(p.x - this.air.x, p.z - this.air.z);
      this.air.on = false;
      if (t > 0.5 && d < 200) {
        b.land({ force: 0, flat: 1, straight: 1, air: t, distance: d, flip: 0, roll: 0, spin: 0 }, t > 0.7 && Math.abs(p.slide) < 2);
        this.add("jumps", 1);
        this.remark(t > 1.1 ? "stunt" : "jump");
        if (t > 0.7 && Math.abs(p.slide) < 2) this.add("perfect", 1);
        this.tank = Math.min(1, this.tank + 0.1);
      }
    }
    this.add("drift", b.slide(slide, slide ? Math.hypot(p.vx, p.vz) * STEP : 0));
    if (this.passenger && this.mode === "play") {
      const v = Math.hypot(p.vx, p.vz), line = this.passenger.step(STEP, v > 5, this.save.settings.speech === "hindi");
      if (line) this.comment(line);
      if (slide && p.driftTime > 0.9 && p.driftTime < 0.9 + STEP * 2) this.remark("drift");
      this.hasty = v > 19 ? this.hasty + STEP : 0;
      if (this.hasty > 3) {
        this.hasty = -4;
        this.remark("fast");
      }
      if (Math.floor(this.time) % 40 === 0 && this.time % 1 < STEP) {
        if (this.weather.air.rain > 0.3 && this.stage.world === WORLD.today) this.remark("rain");
        else if (this.stage.mood.night > 0.7) this.remark("night");
      }
      if (this.traffic.cows.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 6)) this.remark("cow");
      const ride = this.rides.ride;
      if (ride && !ride.story && ride.time > ride.limit) this.remark("late");
    }
    b.step(STEP, slide || !p.grounded);
    for (const e of b.events.splice(0)) {
      this.hud.stunt(e, this.sound);
      if (e.type !== "bank") continue;
      this.add("points", e.points);
      this.save.records.combo = Math.max(this.save.records.combo, e.points);
      this.tank = Math.min(1, this.tank + Math.min(0.3, e.points / 2500));
      if (e.points >= 120) gainXp(this.save, e.points / 120);
    }
    if (this.mode !== "play") return;
    this.save.records.speed = Math.max(this.save.records.speed, Math.hypot(p.vx, p.vz));
    today(this.save);
    this.spots.forEach((c, i) => {
      if (Math.abs(c.x - p.x) > 2.2 || Math.abs(c.z - p.z) > 2.2 || p.y > 2 || this.save.daily.city.includes(i)) return;
      this.save.daily.city.push(i);
      this.add("coins", 1);
      this.sound.coin();
      for (let k = 0; k < 14; k++) this.movers.smoke.emit(c.x, p.y + 1.2, c.z, { vx: (Math.random() - 0.5) * 7, vy: 1 + Math.random() * 5, vz: (Math.random() - 0.5) * 7, size: 0.26, life: 0.7, grow: -0.4, fall: 7, color: k % 2 ? "#ffd23f" : "#fff0a8", alpha: 1, glow: 4 });
      this.earn(CITY_COIN, 4);
      this.hud.say(`Hidden coin! ${this.save.daily.city.length} of ${this.spots.length} today`, 2);
    });
  }
  private readonly coinAt = new Object3D();
  private spinCoins() {
    const o = this.coinAt, city = this.save.daily.city;
    this.spots.forEach((c, i) => {
      const gone = city.includes(i);
      o.position.set(c.x, this.world.groundHeight(c.x, c.z, 0.5) + 1.15 + Math.sin(this.time * 2 + i) * 0.1, c.z);
      o.rotation.y = this.time * 2.4 + i;
      o.scale.setScalar(gone ? 0.0001 : 1);
      o.updateMatrix();
      this.cityCoins.setMatrixAt(i, o.matrix);
    });
    this.cityCoins.instanceMatrix.needsUpdate = true;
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
        if (depth <= 0 && depth > -0.75 && v.speed + Math.hypot(p.vx, p.vz) > 15 && Math.hypot(p.vx - vx, p.vz - vz) > 11 && this.book.near(v)) {
          this.add("near", 1);
          this.remark("near");
          this.tank = Math.min(1, this.tank + 0.12);
        }
        if (depth <= 0) continue;
        this.book.touched(v);
        const nx = d > 1e-4 ? dx / d : c, nz = d > 1e-4 ? dz / d : -s;
        const force = p.shove(nx, nz, depth * 0.9, vx, vz, 0.35);
        if (force > 0.6) {
          this.traffic.bump(v, -nx, -nz, force, along > 0 ? 0.35 : -0.35);
          if (force > 4.5 && !this.race && !this.rides.ride?.story) this.jobs.trouble(0.24);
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
        if (this.race) {
          this.race.put(this.race.me);
          this.online.back();
        }
        this.spray(this.prev.x, -1.1, this.prev.z, 40, 8);
        this.savePose();
        this.chase.snap(p);
        this.hud.say("Splash! Rickshaws can't swim yet.");
      }
    }
  }

  private hit(force: number, x: number, z: number) {
    this.rides.bump(force);
    this.jobs.bump(force);
    if (force > 5) this.remark("crash");
    if (force > 7) this.book.crash();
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
    const m = this.model, cam = this.chase.camera, still = this.mode === "pause" || this.mode === "wait" || this.mode === "settings" || this.mode === "board" || this.mode === "atlas";
    if (this.mode === "garage") return this.showroom(dt);
    if (this.sky.run) return this.drawSky(dt, k, still);
    m.root.position.set(pose.x, pose.y, pose.z);
    // In fast corners the inside rear wheel lifts off the road.
    const lift = Math.max(0, Math.abs(this.lean) - 0.17) * 0.9;
    m.root.rotation.set(this.tilt, pose.heading, Math.sign(this.lean) * lift, "YXZ");
    m.body.position.y = this.dip + (p.forward < 0.5 ? Math.sin(this.time * 55) * 0.003 : 0);
    m.body.rotation.z = this.lean * 0.62;
    if (!still || this.behind === "title") {
      const input = this.input.read();
      const first = this.save.settings.camera === "first" && this.mode === "play" && !(this.race && this.race.clock < -0.9) && this.rides.state !== "boarding" && this.rides.state !== "leaving" && !this.filming;
      m.inside(first);
      this.spinCoins();
      const speed = Math.hypot(p.vx, p.vz);
      m.update(dt, { forward: p.forward, steer: p.steer, braking: input.throttle < 0 || this.rides.state === "boarding", lean: this.lean, night: this.stage.mood.night, honk: false, pace: speed });
      this.moveGuest(dt, pose);
      this.markers.update(dt, this.rides, { ...pose, speed }, !this.race && !this.jobs.busy && (this.mode === "play" || this.mode === "result"), this.mode === "play" && this.race?.me.time == null && this.jobs.caseNo === null, cam.position, this.race ? this.race.track.at(this.race.me.total + 24) : this.jobs.aim);
      this.jobs.draw(dt, k);
      this.country.update(this.railTime, cam.position, this.world.closed, false);
      this.online.view.update(dt, this.online.friends(), this.stage.mood.night, cam.position);
      this.netLine();
      this.siren = this.mode === "play" ? this.jobs.siren : 0;
      if (this.race) {
        this.raceView.update(dt, k, this.race, this.stage.mood.night, cam.position);
        const g = this.ghost.run && this.race.clock >= 0 && this.race.clock < this.ghost.run.time + 0.5 ? this.ghost.run.at(this.race.clock) : null;
        this.raceGhost.show(g, g ? Math.hypot(g.p[0] - pose.x, g.p[2] - pose.z) : 0);
      }
      const l = Math.hypot(pose.x - cam.position.x, pose.z - cam.position.z) || 1;
      this.movers.update(this.time, dt, { x: cam.position.x, z: cam.position.z, dx: (pose.x - cam.position.x) / l, dz: (pose.z - cam.position.z) / l, far: this.small ? 130 : 190 });
      this.movers.puffs.update(dt);
      this.movers.smoke.update(dt, this.stage.pixels, cam.fov);
      this.memories.pointScale.value = this.stage.pixels / (2 * Math.tan((cam.fov * Math.PI) / 360));
      this.memories.update(this.stage.world, this.stage.from, this.stage.depth, dt, { x: pose.x, z: pose.z, heading: pose.heading, speed });
      this.souvenirs.update(this.time, this.stage.world);
      this.stage.update(dt, pose.x, pose.z);
      this.outside(dt);
      this.sound.drive({ speed: Math.abs(p.forward), throttle: input.throttle, slide: Math.abs(p.slide), grounded: p.grounded, boost: p.boost > 0, nitro: this.burning, braking: input.throttle < 0 && p.forward > 4 });

      if (this.mode !== "play" && this.mode !== "result" && this.mode !== "podium") this.chase.title(this.time, pose);
      else if (this.race && this.race.clock < -0.6 && !this.chase.calm) this.chase.intro((this.race.clock + 3.6) / 2.8, [pose.x, pose.y, pose.z], [Math.sin(pose.heading), 0, Math.cos(pose.heading)], [0, 1, 0], 1600);
      else if (first) this.chase.drive(dt, this.sky.seatNode, pose, { speed, rush: p.boost > 0, steer: p.steer });
      else if (this.mode === "result" || this.mode === "podium" || this.rides.state === "boarding" || this.rides.state === "leaving" || this.filming) {
        const s = this.guest && this.guest.at !== "seat" ? (this.guest.at === "road" ? this.guest.who.from : this.guest.who.to) : null;
        // Look from the road side, so the passenger is always in the picture.
        const side = s ? Math.sign((s.px - pose.x) * Math.cos(pose.heading) - (s.pz - pose.z) * Math.sin(pose.heading)) || 1 : 1;
        this.chase.scene(dt, pose, -side * 0.62);
      } else this.chase.follow(dt, pose, p);
      if (this.mode === "play") this.hud.update(dt, {
        x: pose.x, z: pose.z, heading: pose.heading, speed, drift: p.driftTime / TUNE.charge[1], level: p.driftLevel, drifting: p.drifting, boosting: p.boost > 0, tank: this.tank, burning: this.burning,
      }, this.dots(), !this.race);
      if (this.mode === "play") this.hud.combo(this.book);
      if (this.race) this.hud.raceBar(this.race, this.ghost.gap);
    }
    this.stage.render(cam, this.chase.calm ? 0 : p.boost > 0 ? 1 : clamp((Math.abs(p.forward) - 14) / 30, 0, 0.18));
  }

  /** A story passenger says goodbye: the film camera keeps both in the picture. */
  private get filming() {
    return this.guest?.at === "bye" && this.rides.state === "free" && this.later.length > 0 && !!this.guest.who.story;
  }
  /** The workshop: the real rickshaw on a turntable. */
  private showroom(dt: number) {
    this.rain.lines.visible = false;
    Object.assign(this.stage.air, { cloud: 0, rain: 0, fog: 0, flash: 0 });
    this.sound.around(0, 0);
    const m = this.model, glow = LIGHTS.find((l) => l.id === (this.trying?.lights ?? this.save.look.lights))?.color;
    m.root.position.set(WORKSHOP.x, WORKSHOP.y, WORKSHOP.z);
    m.root.rotation.set(0, 2.5 + (this.chase.calm ? 0 : this.time * 0.42), 0, "YXZ");
    m.body.position.y = Math.sin(this.time * 55) * 0.002;
    m.body.rotation.z = 0;
    m.inside(false);
    m.update(dt, { forward: 0, steer: Math.sin(this.time * 0.5) * 0.3, braking: false, lean: 0, night: glow ? 0.25 : 0, honk: false });
    this.movers.puffs.update(dt);
    this.movers.smoke.update(dt, this.stage.pixels, this.chase.camera.fov);
    this.stage.update(dt, this.player.x, this.player.z);
    this.chase.workshop(this.time, WORKSHOP);
    this.sound.drive({ speed: 0, throttle: 0, slide: 0, grounded: true, boost: false });
    this.stage.render(this.chase.camera, 0);
  }
  private drawSky(dt: number, k: number, still: boolean) {
    const sky = this.sky, run = sky.run!, r = run.rig, cam = this.chase.camera, over = run.finished !== null;
    this.rain.lines.visible = false;
    Object.assign(this.stage.air, { cloud: 0, rain: 0, fog: 0, flash: 0 });
    U.uWet.value = 0;
    this.sound.around(0, 0);
    this.hud.air("");
    sky.draw(dt, k, this.input.read(), over, still);
    if (this.online.fighting && !still) sky.brawl(this.online.healths(), dt);
    if (!still) {
      this.movers.update(this.time, dt, { x: 0, z: 0, dx: 0, dz: 0, far: this.small ? 0 : 400 });
      this.movers.puffs.update(dt);
      this.movers.smoke.update(dt, this.stage.pixels, cam.fov);
      this.memories.update(this.stage.world, this.stage.from, this.stage.depth, dt, { x: 0, z: 0, heading: 0, speed: 0 });
      this.souvenirs.update(this.time, this.stage.world);
      this.stage.update(dt, r.p[0], r.p[2]);
      this.railTime += dt;
      this.cruise.step(Math.min(dt, 0.05), { x: 9999, z: 9999 }, barrierAt(this.railTime));
      this.country.update(this.railTime, cam.position, false, true);
      this.online.view.update(dt, this.online.friends(), this.stage.mood.night, cam.position);
      this.netLine();
    }
    if (this.mode === "play") {
      const next = run.next, dots: Dot[] = next ? [{ x: next.p[0], z: next.p[2], color: "#2fe0c4", big: true }] : run.free ? sky.dots() : [];
      for (const q of run.rivals) dots.push({ x: q.rig.p[0], z: q.rig.p[2], color: "#ff5fa0" });
      const live = this.online.friends(), times = this.online.match?.times, mine = times?.get(this.online.me) ?? 1e9;
      for (const f of live) if (f.at) dots.push({ x: f.at.p[0], z: f.at.p[2], color: "#ff5fa0" });
      const gap = (p: readonly number[]) => (next ? Math.hypot(p[0]! - next.p[0], p[1]! - next.p[1], p[2]! - next.p[2]) : 0);
      const ahead = live.filter((f) => (times?.get(f.id) ?? 1e9) < mine || (mine === 1e9 && (this.online.done(f.id) > run.passed || (this.online.done(f.id) === run.passed && f.at && gap(f.at.p) < gap(r.p))))).length;
      if (sky.level?.smash) run.layout.toys!.forEach((t, i) => !run.tumbles[i] && dots.push({ x: t.p[0], z: t.p[2], color: "#ffb52e" }));
      this.hud.update(dt, { x: r.p[0], z: r.p[2], heading: Math.atan2(r.v[0] + r.fwd[0], r.v[2] + r.fwd[2]), speed: r.speed, drift: r.driftCharge, level: r.driftLevel, drifting: r.drifting, boosting: r.turbo > 0, tank: r.tank, burning: r.burning }, dots, false);
      const t = sky.task;
      if (run.free) this.hud.setGoal(t ? `${t.t.text} · ${Math.ceil(t.left)} s` : "");
      this.hud.skyBar({ name: sky.level?.name ?? "Sky Park", time: run.free ? "" : clock2(Math.max(0, run.finished ?? run.clock)), gates: run.free ? `${this.save.sky.tasks.length} / 7 challenges` : sky.level!.smash ? `${run.smashed} / ${run.checks} toys` : `Gate ${run.passed} / ${run.checks}`, score: run.book.score, place: live.length ? `${ahead + 1} / ${live.length + 1}` : run.rivals.length ? `${run.place} / ${run.rivals.length + 1}` : "", ghost: sky.gap });
      this.hud.combo(run.book);
    }
    this.stage.render(cam, this.chase.calm ? 0 : sky.rush);
  }

  /** What the round map shows. */
  private dots(): Dot[] {
    const others = this.online.friends().filter((f) => f.at).map((f) => ({ x: f.at!.p[0], z: f.at!.p[2], color: "#ff5fa0", big: true }));
    if (this.race?.online) return others;
    if (this.race) return this.race.racers.filter((r) => r.bot).map((r, i) => ({ x: r.car.x, z: r.car.z, color: RIVALS[i]!.body }));
    const more = [...this.jobs.dots(), ...others];
    if (this.jobs.busy) return more;
    const r = this.rides.ride;
    if (r) {
      const out: Dot[] = r.story ? r.spots.filter((_, i) => !r.got[i]).map((q) => ({ x: q.x, z: q.z, color: "#ffd23f" })) : [];
      if (this.rides.ready) out.push({ x: r.to.x, z: r.to.z, color: "#ff5fa0", big: true });
      return [...out, ...more];
    }
    return [...this.rides.waiting.map((w) => ({ x: w.from.x, z: w.from.z, color: w.story ? "#ffb52e" : "#2fc9b0", big: !!w.story })), ...more];
  }

  private startLevel(): number {
    const q = this.save.quality;
    return q === "high" ? 0 : q === "medium" ? 2 : q === "low" ? 4 : this.small ? 2 : 0;
  }
  private resize() {
    const [q, k] = LEVELS[this.level]!;
    this.stage.resize(innerWidth, innerHeight, devicePixelRatio, q, k);
    this.chase.resize(innerWidth, innerHeight);
  }
  /** On slow devices, lower the picture quality step by step until driving is smooth. */
  private watchSpeed(ms: number) {
    if (this.save.quality !== "auto" || document.hidden || this.mode === "pause" || this.mode === "wait" || this.mode === "garage" || ms >= 100 || this.level >= LEVELS.length - 1) return;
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

/** Boxes and a sack, tied with a rope, for jobs without a passenger. */
function parcels(): Geo {
  const g = new Geo();
  g.s = S.wood;
  g.rbox(-0.26, 1.12, 0, 0.5, 0.4, 0.5, 0.03, rgb("#b98a5a"));
  g.rbox(0.3, 1.06, 0.02, 0.44, 0.3, 0.46, 0.03, rgb("#c9a06a"));
  g.rbox(-0.14, 1.42, 0, 0.42, 0.22, 0.4, 0.03, rgb("#a3222c"));
  g.s = S.cloth;
  g.blob(0.3, 1.38, 0, 0.24, 0.22, 0.2, rgb("#e6d8c2"), { fine: true, wob: 0.2, seed: 2 });
  for (const x of [-0.26, 0.3]) g.rbox(x, 1.13, 0, 0.04, 0.44, 0.53, 0.01, rgb("#f2b632"));
  return g;
}
