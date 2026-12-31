/** Puts the picture together: city, light, sky, picture quality, and the memory wave that changes the world. */
import { ACESFilmicToneMapping, Group, NoToneMapping, PCFShadowMap, Scene, SRGBColorSpace, WebGLRenderer, type Object3D, type PerspectiveCamera, type Texture } from "three";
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
  /** 0 = today, 1 = fully inside the memory. */
  depth = 0;
  time = 0;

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
    U.uLit.value.x = this.from ? (LIT[this.from] ?? 0.1) : 0.16;
    U.uLampPower.value.x = this.from ? (LAMPS[this.from] ?? 0) : 0;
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
    U.uLit.value.x = 0.16;
    U.uLampPower.value.x = 0;
    if (this.world !== WORLD.ocean) U.uWater.value = -9;
  }
  get busy() {
    return this.wave.on && (this.wave.closing || this.wave.t < 3.2);
  }

  update(dt: number, x: number, z: number) {
    this.time += dt;
    U.uTime.value = this.time;
    const w = this.wave;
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
    let to = MOODS[this.world], from = MOODS[this.from];
    if (this.world === WORLD.cinema) mixMood((to = this.film), MOODS[9], MOODS[0], U.uPaint.value);
    else if (this.from === WORLD.cinema) mixMood((from = this.film), MOODS[9], MOODS[0], U.uPaintFrom.value);
    mixMood(this.mood, from, to, this.depth);
    applySky(this.mood);
    this.sun.color.copy(this.mood.sun);
    this.sun.intensity = this.mood.sunPower;
    this.sun.position.copy(this.mood.sunDir);
    this.scene.environment = this.lights[this.depth > 0.5 && !(this.world === WORLD.cinema && U.uPaint.value > 0.5) ? this.world : this.from];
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
    this.city.near(cam.position.x, cam.position.z, this.quality === "high" ? 62 : this.lite ? 12 : this.quality === "medium" ? 34 : 14, this.quality === "high" ? 999 : this.quality === "medium" && !this.lite ? 170 : 95);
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
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
