/** Puts the picture together: city, light, sky, picture quality, and the memory wave that changes the world. */
import { ACESFilmicToneMapping, Color, Group, NoToneMapping, PCFShadowMap, Scene, SRGBColorSpace, WebGLRenderer, type Object3D, type PerspectiveCamera, type Texture } from "three";
import { SunLight } from "three/addons/lights/SunLight.js";
import { PIXELS, type Quality } from "../quality";
import type { CityPlan } from "../sim/plan";
import { SEA_LEVEL } from "../sim/sea";
import { buildCity, type CityMeshes } from "./city";
import { copyMood, mixMood, MOODS, type Mood } from "./mood";
import { Plants } from "./plants";
import { Post } from "./post";
import { muralAtlas, rangoliArt, signAtlas } from "./signs";
import { applySky, Backdrop, Sea, skyLights } from "./sky";
import { U, WORLD, type WorldId } from "./surfaces";
import { detailMap, leafAtlas, wallDistance } from "./textures";
import { TODAY } from "./theme";

/** The light of an ordinary day, and of the sky levels: a mood, its reflections, lit windows and street lamps. */
export type LightKey = "day" | "gold" | "sunset" | "dusk" | "night" | "morning";
interface Light { mood: Mood; env: WorldId; lit: number; lamps: number }
const gold = copyMood(MOODS[0]);
mixMood(gold, MOODS[0], MOODS[4], 0.38);
gold.sunDir.set(-0.72, 0.42, 0.5).normalize();
const sunset = copyMood(MOODS[4]);
sunset.sunDir.set(-0.8, 0.3, 0.45).normalize();
const night = copyMood(MOODS[1]);
night.top.set("#070d33");
const morning = copyMood(MOODS[0]);
mixMood(morning, MOODS[0], MOODS[6], 0.34);
morning.sunDir.set(0.78, 0.32, 0.4).normalize();
morning.sun.set("#ffd9b0");
morning.low.set("#ffdcc0");
morning.stars = 0;
morning.night = 0;
/** The lights of a whole day, by the hour. Between two of them the picture slowly changes. */
const HOURS: readonly [number, LightKey][] = [[0, "night"], [4.6, "night"], [6.4, "morning"], [8.6, "day"], [15.6, "day"], [17.4, "gold"], [18.6, "sunset"], [20.4, "night"], [24, "night"]];
const LIGHTS: Record<LightKey, Light> = {
  morning: { mood: morning, env: 0, lit: 0.22, lamps: 0 },
  day: { mood: MOODS[0], env: 0, lit: 0.16, lamps: 0 }, gold: { mood: gold, env: 0, lit: 0.3, lamps: 0 }, sunset: { mood: sunset, env: 4, lit: 0.62, lamps: 0.85 },
  dusk: { mood: sunset, env: 4, lit: 0.7, lamps: 0.95 }, night: { mood: night, env: 1, lit: 0.82, lamps: 1.3 },
};

export class Stage {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly sun = new SunLight();
  readonly mood: Mood = copyMood(MOODS[0]);
  readonly backdrop: Backdrop;
  readonly sea = new Sea();
  private readonly city: CityMeshes;
  private readonly post: Post;
  private readonly lights: Record<WorldId, Texture>;
  private quality: Quality = "high";
  private width = 1;
  private height = 1;
  /** The memory that is open, opening or closing. */
  world: WorldId = WORLD.today;
  private wave = { on: false, t: 0, closing: false, from: 0 };
  /** How much colour has come back, 0 to 1 (Holi and the film). It is reached slowly. */
  paint = 0;
  private readonly film = copyMood(MOODS[9]);
  /** The light outside of every memory. It changes slowly when somebody chooses another one. */
  private base = LIGHTS.day;
  private readonly now = copyMood(MOODS[0]);
  private readonly was = copyMood(MOODS[0]);
  private turning = 1;
  /** High above the city: thinner air, no small things in the streets. */
  high = false;
  /** 0 = today, 1 = fully inside the memory. */
  depth = 0;
  time = 0;
  /** Reflections of the light before this one. */
  private old: WorldId = 0;

  constructor(canvas: HTMLCanvasElement, plan: CityPlan, readonly lite: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.post = new Post(this.renderer);

    U.uDetail.value = detailMap();
    U.uWall.value = wallDistance(plan, lite ? 512 : 1024);
    U.uWipe.value.set(0, 0, -100, 0);
    U.uWater.value = -9;
    this.lights = skyLights(this.renderer);

    this.sun.castShadow = true;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.radius = 1.6;
    this.scene.add(this.sun);

    const city = buildCity(plan, TODAY, { signs: signAtlas(lite), murals: muralAtlas(lite), rangoli: rangoliArt(lite) }, lite);
    this.city = city;
    this.backdrop = new Backdrop(lite);
    this.sea.mesh.visible = false;
    this.scene.add(city.group, new Plants(plan, city.greens, leafAtlas(), lite).group, this.backdrop.group, this.sea.mesh);
    this.applyMood();
  }

  add(...g: Group[]) {
    this.scene.add(...g);
  }

  /** The world that the wave is running over: today, or in a race the memory before this one. */
  from: WorldId = WORLD.today;
  /** Open a memory: the wave starts at the rickshaw and runs through the city. If another memory is open, it runs over that one. */
  open(world: WorldId, x: number, z: number, paint = 0) {
    this.from = U.uFrom.value = this.wave.on && !this.wave.closing ? this.world : WORLD.today;
    U.uPaintFrom.value = U.uPaint.value;
    U.uLit.value.x = this.from ? (LIT[this.from] ?? 0.1) : this.base.lit;
    U.uLampPower.value.x = this.from ? (LAMPS[this.from] ?? 0) : this.base.lamps;
    this.world = world;
    this.wave = { on: true, t: 0, closing: false, from: 0 };
    U.uWipe.value.set(x, z, 0, world);
    U.uWater.value = world === WORLD.ocean || this.from === WORLD.ocean ? SEA_LEVEL : -9;
    this.paint = U.uPaint.value = paint;
    U.uLit.value.y = LIT[world] ?? 0.1;
    U.uLampPower.value.y = LAMPS[world] ?? 0;
  }
  /** Close it again: the wave runs back into the rickshaw. */
  close(x: number, z: number) {
    if (!this.wave.on) return;
    this.leave();
    this.wave.closing = true;
    this.wave.t = 0;
    this.wave.from = Math.min(U.uWipe.value.z, 430);
    U.uWipe.value.x = x;
    U.uWipe.value.y = z;
  }
  /** The world before is completely gone. */
  private leave() {
    this.from = U.uFrom.value = WORLD.today;
    U.uLit.value.x = this.base.lit;
    U.uLampPower.value.x = this.base.lamps;
    if (this.world !== WORLD.ocean) U.uWater.value = -9;
  }
  /** Another time of day. `at once` for a change of scene, otherwise within three seconds. */
  light(key: LightKey, atOnce = false) {
    if (this.base !== LIGHTS[key]) {
      mixMood(this.was, this.now, this.now, 0);
      this.base = LIGHTS[key];
      this.turning = 0;
    }
    if (atOnce) this.turning = 1;
    if (!this.from) {
      U.uLit.value.x = this.base.lit;
      U.uLampPower.value.x = this.base.lamps;
    }
    mixMood(this.now, this.was, this.base.mood, smooth(this.turning));
    this.applyMood();
  }
  /** Clouds, rain and fog of today. They never reach into a memory. */
  readonly air = { cloud: 0, rain: 0, fog: 0, flash: 0 };
  /** Any time between 0 and 24 o'clock. */
  hour(h: number) {
    let i = 0;
    while (i < HOURS.length - 2 && HOURS[i + 1]![0] <= h) i++;
    const a = LIGHTS[HOURS[i]![1]], b = LIGHTS[HOURS[i + 1]![1]], k = smooth((h - HOURS[i]![0]) / (HOURS[i + 1]![0] - HOURS[i]![0]));
    mixMood(this.now, a.mood, b.mood, k);
    if (h > 6.4 && h < 18.6) {
      // The sun goes from the lake side over the roofs to the hills.
      const t = ((h - 5.6) / 13.8) * Math.PI;
      this.now.sunDir.set(Math.cos(t), Math.max(0.24, Math.sin(t) * 0.95), 0.46).normalize();
    }
    this.turning = 1;
    this.base = { mood: this.now, env: (k > 0.5 ? b : a).env, lit: a.lit + (b.lit - a.lit) * k, lamps: a.lamps + (b.lamps - a.lamps) * k };
    if (!this.from) {
      U.uLit.value.x = this.base.lit;
      U.uLampPower.value.x = this.base.lamps;
    }
  }
  /** Call in every picture while the weather or the hour can change. */
  refresh() {
    this.applyMood();
  }
  /** Forget a memory at once, without the wave. */
  reset() {
    this.wave = { on: false, t: 0, closing: false, from: 0 };
    this.world = WORLD.today;
    this.depth = this.paint = U.uPaint.value = 0;
    U.uWipe.value.set(0, 0, -100, 0);
    this.leave();
    this.applyMood();
  }
  get busy() {
    return this.wave.on && (this.wave.closing || this.wave.t < 3.2);
  }

  update(dt: number, x: number, z: number) {
    this.time += dt;
    U.uTime.value = this.time;
    const w = this.wave;
    if (this.turning < 1) {
      this.turning = Math.min(1, this.turning + dt / 3);
      mixMood(this.now, this.was, this.base.mood, smooth(this.turning));
      if (!w.on) this.applyMood();
    }
    U.uPaint.value += (this.paint - U.uPaint.value) * (1 - Math.exp(-1.8 * dt));
    if (w.on) {
      w.t += dt;
      const r = U.uWipe.value;
      if (!w.closing) {
        r.z = Math.min(900, 2 + 34 * w.t + 34 * w.t * w.t * w.t ** 0.4);
        this.depth = smooth(w.t / 2.8);
        if (this.from && r.z > 640) this.leave();
      } else {
        const k = Math.min(1, w.t / 2.6);
        r.x = x;
        r.y = z;
        r.z = w.from * (1 - k) ** 1.9 - k * 0.5;
        this.depth = 1 - smooth(w.t / 2.4);
        if (k >= 1) {
          w.on = false;
          this.depth = 0;
          this.world = WORLD.today;
          r.set(0, 0, -100, 0);
          U.uWater.value = -9;
        }
      }
      this.applyMood();
    }
    this.sea.mesh.visible = this.world === WORLD.ocean || this.from === WORLD.ocean;
    this.sea.update(x, z, this.world !== WORLD.ocean);
    this.backdrop.today.visible = this.world === WORLD.today || this.world === WORLD.home || (!this.from && this.depth < 0.9);
  }

  private applyMood() {
    const mood = (id: WorldId) => (id === WORLD.today ? this.now : MOODS[id]);
    let to = mood(this.world), from = mood(this.from);
    if (this.world === WORLD.cinema) mixMood((to = this.film), MOODS[9], MOODS[0], U.uPaint.value);
    else if (this.from === WORLD.cinema) mixMood((from = this.film), MOODS[9], MOODS[0], U.uPaintFrom.value);
    mixMood(this.mood, from, to, this.depth);
    const w = this.air, share = this.world === WORLD.today ? 1 : this.from === WORLD.today ? 1 - this.depth : 0, dull = Math.max(w.cloud * 0.8, w.fog * 0.75) * share;
    if (dull > 0.01 || w.flash > 0) {
      const m = this.mood, grey = m.mid.r * 0.3 + m.mid.g * 0.5 + m.mid.b * 0.2;
      for (const c of [m.top, m.mid, m.low, m.fog, m.fogSun, m.cloud]) c.lerp(GREY.setRGB(grey * 0.8, grey * 0.87, grey), dull * 0.85);
      m.cloudShade.multiplyScalar(1 - dull * 0.35);
      m.glow.multiplyScalar(1 - dull * 0.95);
      m.sunPower *= 1 - dull * 0.82;
      m.env *= 1 - dull * 0.16;
      m.clouds = Math.min(1.35, m.clouds + w.cloud * share * 0.8);
      m.stars *= 1 - dull;
      m.thick = m.thick * (1 + w.cloud * share * 0.9) + w.fog * share * 0.02 + w.rain * share * 0.0035;
      m.grade.rays *= 1 - dull;
      m.night = Math.max(m.night, (w.fog * 0.45 + w.rain * 0.3) * share);
      m.grade.exposure *= 1 + w.flash * 1.5 * share;
      m.env += w.flash * 3 * share;
    }
    applySky(this.mood);
    if (this.high) U.uFog.value.x *= 0.5;
    this.sun.color.copy(this.mood.sun);
    this.sun.intensity = this.mood.sunPower;
    this.sun.position.copy(this.mood.sunDir);
    const around = this.depth > 0.5 && !(this.world === WORLD.cinema && U.uPaint.value > 0.5) ? this.world : this.from;
    this.scene.environment = this.lights[around === WORLD.today ? (this.turning > 0.5 ? this.base.env : this.old) : around];
    if (this.turning > 0.5) this.old = this.base.env;
    this.scene.environmentIntensity = this.mood.env * (1 - 0.35 * Math.sin(Math.PI * this.depth));
  }

  resize(w: number, h: number, dpr: number, quality: Quality, scale = 1) {
    this.width = w;
    this.height = h;
    this.quality = quality;
    const ratio = Math.min(dpr, Math.sqrt(PIXELS[quality] / (w * h))) * scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    const s = this.sun.shadow;
    const size = quality === "high" ? 2048 : quality === "medium" ? (this.lite ? 1024 : 2048) : 1024;
    if (s.mapSize.x !== size) {
      s.mapSize.set(size, size);
      s.map?.dispose();
      s.map = null;
    }
    s.camera.far = quality === "high" ? 170 : quality === "medium" ? 110 : 70;
    if (quality === "low") this.post.dispose();
    else this.post.resize(Math.round(w * ratio), Math.round(h * ratio), quality);
  }
  /**
   * Get every world ready while the loading picture is still up, so nothing freezes later.
   * Waits for the graphics card without blocking the page.
   */
  async prepare(cam: PerspectiveCamera, soft: () => Promise<void>) {
    const hidden: Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) hidden.push(o);
    });
    const show = (on: boolean) => hidden.forEach((o) => (o.visible = on));
    show(true);
    const low = this.quality === "low";
    this.renderer.toneMapping = low ? ACESFilmicToneMapping : NoToneMapping;
    this.renderer.setRenderTarget(low ? null : this.post.target);
    await this.renderer.compileAsync(this.scene, cam);
    await soft();
    // One full hidden frame also prepares shadows and the finishing effects.
    this.render(cam, 0);
    show(false);
    await soft();
  }
  /** Height of the picture in real pixels. */
  get pixels() {
    return this.height * this.renderer.getPixelRatio();
  }
  get size() {
    return { width: this.width, height: this.height };
  }

  render(cam: PerspectiveCamera, rush: number) {
    this.backdrop.update(this.time, cam);
    if (this.high) this.city.near(0, 0, -999, 9999);
    else this.city.near(cam.position.x, cam.position.z, this.quality === "high" ? 62 : this.lite ? 12 : this.quality === "medium" ? 34 : 14, this.quality === "high" ? 999 : this.quality === "medium" && !this.lite ? 170 : 95);
    this.renderer.info.reset();
    if (this.quality === "low") {
      this.renderer.setRenderTarget(null);
      this.renderer.toneMapping = ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = this.mood.grade.exposure * 0.95;
      this.renderer.render(this.scene, cam);
    } else {
      this.renderer.toneMapping = NoToneMapping;
      this.post.render(this.scene, cam, this.mood.grade, this.mood.sunDir, rush, this.time);
    }
  }
}
/** Share of windows with a light on, and how bright the street lamps are, in each memory. */
const LIT: Partial<Record<WorldId, number>> = { 1: 0.86, 3: 0.3, 4: 0.7, 6: 0.72, 7: 0.7, 10: 0.75 };
const LAMPS: Partial<Record<WorldId, number>> = { 1: 1.5, 4: 0.95, 6: 0.55 };
const GREY = new Color();
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
