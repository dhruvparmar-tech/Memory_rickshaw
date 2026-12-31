/** What guides the player: glowing rings, the arrow, memory pieces, and the passengers themselves. */
import {
  AdditiveBlending, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, type WebGLRenderer,
} from "three";
import { BLOCK_HEIGHT } from "../sim/plan";
import { RING, STORY_ORDER, type PieceKind, type Ride, type Rides, type StoryId, type Waiting } from "../sim/rides";
import { SEA_LEVEL, seaWave } from "../sim/sea";
import type { World } from "../sim/world";
import { Geo, glow, rgb, S, type P3 } from "./geo";
import { puffyStar } from "./memories";
import type { Smoke } from "./movers";
import { Actor, type Look } from "./people";
import { elephant } from "./vehicles";
import { GULAL, MOTHER } from "./worlds";
import { surface, U, WORLD } from "./surfaces";

export const LOOKS: Record<StoryId, Look> = {
  dadi: { style: "sari", skin: "#a8744e", hair: "bun", hairColor: "#dcd6d0", main: "#f6ead2", second: "#a3222c", trim: "#c8202f", glasses: true, bindi: true },
  captain: { style: "coat", skin: "#b07a52", hair: "sailor", hairColor: "#e8e4dc", main: "#1d3557", second: "#f4efe2", trim: "#f2b632", beard: "#ece8e0" },
  chintu: { style: "shirt", skin: "#a86f48", hair: "short", hairColor: "#1d1618", main: "#ffb800", second: "#2b7fd8", trim: "#e8323c" },
  gulabo: { style: "sari", skin: "#b57e54", hair: "long", hairColor: "#8f8a88", main: "#fdfaf3", second: "#ff2a7a", trim: "#14b8d4", bindi: true },
  pemba: { style: "coat", skin: "#c08a5c", hair: "fur", hairColor: "#1d1618", main: "#7c1f2e", second: "#4a3524", trim: "#d8921f", moustache: "#5a504a" },
  zoya: { style: "shirt", skin: "#a86f48", hair: "bob", hairColor: "#2a1650", main: "#19c7c1", second: "#2b2450", trim: "#ff2f9a", glasses: true },
  devaki: { style: "sari", skin: "#8f5b3a", hair: "bun", hairColor: "#e6e0d8", main: "#2f7d46", second: "#e8912a", trim: "#f2c14e", bindi: true },
  rosie: { style: "dress", skin: "#c18a5e", hair: "waves", hairColor: "#2a1210", main: "#d8182f", second: "#d8182f", trim: "#fff6e6" },
  meera: { style: "coat", skin: "#a8744e", hair: "bob", hairColor: "#a9a4a4", main: "#f4f5f8", second: "#f4f5f8", trim: "#ff7a1c", glasses: true },
  baba: { style: "kurta", skin: "#9a6240", hair: "cap", hairColor: "#d9d2c6", main: "#c98f4a", second: "#fbf4e4", trim: "#8c1c2c", moustache: "#e6e0d6", glasses: true },
};
export const FARE_LOOKS: Look[] = [
  { style: "sari", skin: "#a86f48", hair: "long", hairColor: "#1d1618", main: "#e0488f", second: "#f7b71d", trim: "#f2b632", bindi: true },
  { style: "shirt", skin: "#8f5b3a", hair: "short", hairColor: "#c9c2ba", main: "#e9e4d4", second: "#4a4038", trim: "#2b2430", glasses: true, moustache: "#c9c2ba" },
  { style: "kurta", skin: "#b57e54", hair: "cap", hairColor: "#1d1618", main: "#fbf4e4", second: "#fbf4e4", trim: "#fbf4e4", moustache: "#1d1618" },
  { style: "sari", skin: "#c18a5e", hair: "bun", hairColor: "#5a4a48", main: "#1f8f83", second: "#f2c14e", trim: "#f2b632", glasses: true },
  { style: "kurta", skin: "#9a6240", hair: "turban", hairColor: "#1d1618", main: "#7b3fa0", second: "#fbf4e4", trim: "#f0731a", beard: "#1d1618" },
  { style: "dress", skin: "#a86f48", hair: "pigtails", hairColor: "#1d1618", main: "#2b6cb8", second: "#fbf4e4", trim: "#e8323c" },
];

const ringMaterial = (color: string) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { c: { value: new Color(color) }, uTime: U.uTime, on: { value: 1 } },
  vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec2 u; uniform vec3 c; uniform float uTime, on;
    #ifdef FLAT
      void main(){ float r = length(u - 0.5) * 2.0; float a = atan(u.y - 0.5, u.x - 0.5);
        float edge = smoothstep(0.84, 0.9, r) * smoothstep(1.0, 0.95, r); float dash = smoothstep(0.0, 0.12, sin(a * 12.0 + uTime * 2.4) + 0.35);
        float wave = smoothstep(0.1, 0.0, abs(r - fract(uTime * 0.55) * 0.88)) * (1.0 - fract(uTime * 0.55)) * 0.7;
        gl_FragColor = vec4(c * (edge * dash * 2.4 + wave + smoothstep(0.9, 0.2, r) * 0.1) * on, 1.0);
    #else
      void main(){ float h = 1.0 - u.y; float k = pow(clamp(h, 0.0, 1.0), POWER) * (0.75 + 0.25 * sin(u.x * 75.4 + uTime * 3.0)); gl_FragColor = vec4(c * k * GAIN * on, 1.0);
    #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** A stopping place: flat ring, low glowing wall and a tall light you can see from far away. */
class Ring {
  readonly group = new Group();
  private readonly mats: ShaderMaterial[];
  constructor(color: string, tall: boolean) {
    const flat = ringMaterial(color);
    flat.defines = { FLAT: 1 };
    const wall = ringMaterial(color);
    wall.defines = { POWER: "2.4", GAIN: "0.9" };
    const beam = ringMaterial(color);
    beam.defines = { POWER: "1.4", GAIN: "0.42" };
    this.mats = [flat, wall, beam];
    const add = (m: Mesh) => {
      m.renderOrder = 8;
      m.frustumCulled = false;
      this.group.add(m);
    };
    const f = new Mesh(new PlaneGeometry(RING * 2, RING * 2).rotateX(-Math.PI / 2), flat);
    f.position.y = 0.06;
    add(f);
    add(new Mesh(new CylinderGeometry(RING * 0.94, RING * 0.94, 1.5, 48, 1, true).translate(0, 0.75, 0), wall));
    if (tall) add(new Mesh(new CylinderGeometry(0.75, 0.75, 46, 16, 1, true).translate(0, 23, 0), beam));
    this.group.visible = false;
  }
  show(x: number, y: number, z: number, strength = 1) {
    this.group.visible = strength > 0.01;
    this.group.position.set(x, y, z);
    for (const m of this.mats) m.uniforms.on!.value = strength;
  }
  hide() {
    this.group.visible = false;
  }
}

export class Markers {
  readonly group = new Group();
  readonly actors = new Map<string, Actor>();
  readonly portraits = new Map<string, string>();
  private readonly rings: Ring[] = [];
  private readonly end = new Ring("#ff5fa0", true);
  private readonly arrow = new Group();
  private readonly needle = new Group();
  private readonly pieces: { group: Group; lit: number; got: boolean; spin: Mesh; flame: Mesh | null; place: number }[] = [];
  private pieceRide: Ride | null = null;
  private readonly glossy;
  /** Keeps its colours in every world: what you look for must always stand out. */
  private readonly bright;
  private readonly hit = { hit: false, x: 0, z: 0, nx: 0, nz: 0 };
  /** How many have been found, so each baby elephant knows its place in the herd. */
  private parade = 0;

  constructor(private readonly world: World, private readonly smoke: Smoke, low: boolean) {
    this.glossy = surface({ clearcoat: 0.8, low });
    this.bright = surface({ clearcoat: 0.8, low, keep: true });
    for (const id of Object.keys(LOOKS) as StoryId[]) this.actors.set(id, new Actor(LOOKS[id], low, EXTRAS[id]));
    FARE_LOOKS.forEach((l, i) => this.actors.set(`look${i}`, new Actor(l, low)));
    this.actors.get("chintu")!.mesh.scale.setScalar(0.72);
    this.actors.get("zoya")!.mesh.scale.setScalar(0.9);
    this.actors.get("look5")!.mesh.scale.setScalar(0.84);
    for (const a of this.actors.values()) {
      a.mesh.visible = false;
      this.group.add(a.mesh);
    }
    const n = STORY_ORDER.length;
    for (let i = 0; i < n + 5; i++) {
      const r = new Ring(i < n ? "#ffb52e" : "#2fe0c4", true);
      this.rings.push(r);
      this.group.add(r.group);
    }
    this.group.add(this.end.group, this.arrow);

    const g = new Geo();
    g.s = glow(0.09);
    // A chunky golden arrow with a red edge.
    const flat: [number, number][] = [[0, 0.95], [0.62, 0.15], [0.26, 0.15], [0.26, -0.62], [-0.26, -0.62], [-0.26, 0.15], [-0.62, 0.15]];
    for (const [k, h, c] of [[1.16, 0.1, "#a3222c"], [1, 0.16, "#ffd23f"]] as const) {
      const p = (i: number, y: number): P3 => [flat[i % 7]![0] * k, y, flat[i % 7]![1] * k];
      for (const [a, b, d] of [[0, 1, 6], [2, 3, 5], [3, 4, 5]] as const) {
        g.tri(p(a, h), p(b, h), p(d, h), rgb(c));
        g.tri(p(a, -h), p(d, -h), p(b, -h), rgb(c));
      }
      for (let i = 0; i < 7; i++) g.quad(p(i + 1, -h), p(i, -h), p(i, h), p(i + 1, h), rgb(c, 0.8));
    }
    const a = new Mesh(g.build(), surface({ low, keep: true }));
    a.castShadow = false;
    this.needle.add(a);
    this.arrow.add(this.needle);
  }

  actorOf(w: Waiting): Actor {
    return this.actors.get(w.story ? w.story.id : `look${w.look}`)!;
  }
  portraitOf(w: Waiting): string {
    return this.portraits.get(w.story ? w.story.id : `look${w.look}`) ?? "";
  }

  /** Small painted-looking photos for the speech cards. */
  takePhotos(r: WebGLRenderer, env: Scene["environment"]) {
    const s = new Scene();
    s.environment = env;
    s.environmentIntensity = 1.4;
    const key = new DirectionalLight("#fff0d8", 3);
    key.position.set(-1, 1.6, 2);
    s.add(key, new HemisphereLight("#ffffff", "#c98a5b", 0.8));
    const cam = new PerspectiveCamera(24, 1, 0.1, 10);
    r.setPixelRatio(1);
    r.setSize(200, 200, false);
    r.setRenderTarget(null);
    const back = ["#2f8f83", "#d9541e", "#7b3fa0", "#1c6f78", "#b3142d", "#e0901c"];
    let i = 0;
    for (const [key2, a] of this.actors) {
      const k = a.mesh.scale.x;
      a.mesh.visible = true;
      a.mesh.position.set(0, 0, 0);
      a.mesh.rotation.set(0, 0.22, 0);
      a.pose({});
      s.background = new Color(back[i++ % 6]!);
      s.add(a.mesh);
      cam.position.set(0, 1.5 * k, 1.72 * k);
      cam.lookAt(0, 1.485 * k, 0);
      r.render(s, cam);
      this.portraits.set(key2, r.domElement.toDataURL("image/jpeg", 0.88));
      s.remove(a.mesh);
      a.mesh.visible = false;
      this.group.add(a.mesh);
    }
  }

  /** Light up a piece after it was collected. */
  collect(i: number) {
    const p = this.pieces[i];
    if (!p) return;
    p.got = true;
    p.place = this.parade++;
  }

  private buildPieces(ride: Ride | null) {
    for (const p of this.pieces.splice(0)) {
      p.group.traverse((o) => o instanceof Mesh && o.geometry.dispose());
      this.group.remove(p.group);
    }
    this.pieceRide = ride;
    this.parade = 0;
    for (const [i, q] of (ride?.story?.pieces ?? []).entries()) {
      const g = new Geo();
      let flame: Mesh | null = null;
      if (q.kind === "diya") {
        g.s = S.matte;
        const clay = rgb("#b5472a"), gold = rgb("#ffc93a"), cream = rgb("#fff6e2");
        g.lathe(0, -0.5, 0, [[0.25, 0], [0.5, 0.06], [0.95, 0.38], [1.16, 0.68], [1.1, 0.74], [0.9, 0.55], [0.5, 0.36], [0.001, 0.3]], 26, (r, k) => (r === 3 || r === 4 ? gold : r === 2 && k % 3 === 0 ? cream : clay));
        g.as(S.brass, () => {
          for (let k = 0; k < 13; k++) g.ball(Math.cos((k / 13) * 6.283) * 1.04, 0.02, Math.sin((k / 13) * 6.283) * 1.04, 0.075, 0.075, 0.075, gold, 7);
        });
        const f = new Geo();
        f.s = glow(0.75);
        f.lathe(0, 0, 0, [[0.05, 0], [0.24, 0.16], [0.29, 0.36], [0.2, 0.68], [0.08, 1.02], [0.001, 1.28]], 14, (r) => (r < 2 ? rgb("#ffe9a8") : rgb("#ff9a2e")));
        flame = new Mesh(f.build(), this.glossy);
        flame.position.y = 0.08;
        flame.scale.setScalar(0.0001);
      } else if (q.kind === "bottle") {
        g.s = [3, 12, 40, 0];
        const glass = rgb("#5fd8a8");
        g.in(0, -0.2, 0, 0, () => g.lathe(0, -0.6, 0, [[0.001, 0], [0.4, 0.02], [0.44, 0.12], [0.44, 0.92], [0.34, 1.12], [0.17, 1.28], [0.15, 1.62], [0.19, 1.66], [0.19, 1.74], [0.14, 1.75]], 20, glass));
        g.as(S.wood, () => g.lathe(0, 0.86, 0, [[0.13, 0], [0.16, 0.24], [0.001, 0.26]], 12, rgb("#b98b4e")));
        g.as(glow(0.12), () => g.tube([[-0.02, -0.55, 0.0], [0.02, 0.32, 0.0]], 0.2, 12, rgb("#fff1c4")));
        g.as(S.cloth, () => g.tube([[0, -0.2, 0], [0, -0.06, 0]], 0.45, 14, rgb("#d8334a")));
      } else if (q.kind !== "star") NEW[q.kind](g, i);
      else {
        // Paper lantern star: pink outside, gold inside, with a string of beads and a paper tail.
        g.s = glow(0.09);
        puffyStar(g, 1.0, rgb("#ff4f9a"));
        g.s = glow(0.16);
        for (const s of [1, -1]) g.in(0, 0, s * 0.1, s > 0 ? 0 : Math.PI, () => puffyStar(g, 0.66, rgb("#ffc73a")));
        g.s = S.cloth;
        for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
          const a = (k / 5) * 6.2832 + Math.PI / 2;
          g.ball(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0, 0.09, 0.09, 0.09, rgb("#fff6e2"), 8);
          g.tri([-0.12 + k * 0.05, -0.85, 0], [-0.2 + k * 0.08, -1.65 - (k % 2) * 0.2, s * 0.05], [-0.07 + k * 0.06, -0.85, 0], rgb(k % 2 ? "#ffc73a" : "#4ad0ff"), true);
        }
      }
      const spin = new Mesh(g.build(), q.kind === "diya" || q.kind === "bottle" || q.kind === "star" ? this.glossy : this.bright);
      spin.castShadow = true;
      const group = new Group();
      group.add(spin);
      if (flame) spin.add(flame);
      group.visible = false;
      this.group.add(group);
      this.pieces.push({ group, lit: 0, got: false, spin, flame, place: 0 });
    }
  }

  update(dt: number, rides: Rides, p: { x: number; y: number; z: number; heading: number; speed: number }, show: boolean, guide: boolean, eye: { x: number; z: number }, aim: { x: number; z: number } | null = null) {
    const t = U.uTime.value;
    const sea = U.uWipe.value.w === WORLD.ocean && U.uWipe.value.z > 0;
    const floor = (x: number, z: number) => (sea ? SEA_LEVEL + seaWave(x, z, t) : this.world.groundHeight(x, z, 0.5));
    // Waiting people wave when you come near.
    const used = new Set<Actor>();
    this.rings.forEach((r) => r.hide());
    let s = 0, f = STORY_ORDER.length;
    for (const w of rides.state === "free" || rides.state === "boarding" ? rides.waiting : []) {
      if (!show) break;
      const a = this.actorOf(w);
      if (rides.who === w) continue;
      used.add(a);
      a.mesh.visible = true;
      const d = Math.hypot(p.x - w.from.px, p.z - w.from.pz);
      a.mesh.position.set(w.from.px, BLOCK_HEIGHT + (d < 45 ? Math.abs(Math.sin(t * 5)) * 0.09 : 0), w.from.pz);
      a.mesh.rotation.set(0, d < 45 ? Math.atan2(p.x - w.from.px, p.z - w.from.pz) : Math.atan2(w.from.x - w.from.px, w.from.z - w.from.pz), 0);
      a.pose({ arms: d < 45 ? 1 : 0.0, phase: t * 5, swing: d < 45 ? 0.12 : 0 });
      const ring = w.story ? this.rings[s++] : this.rings[f++];
      ring?.show(w.from.x, 0.02, w.from.z, rides.state === "free" ? 1 : 0.2);
    }
    if (rides.ride && rides.ready && rides.state === "riding") this.end.show(rides.ride.to.x, floor(rides.ride.to.x, rides.ride.to.z), rides.ride.to.z);
    else this.end.hide();

    // After a ride its things stay until the memory has closed around them.
    const ride = rides.ride?.story ? rides.ride : U.uWipe.value.z > 0 ? this.pieceRide : null;
    if (ride !== this.pieceRide) this.buildPieces(ride);
    ride?.story?.pieces.forEach((piece, i) => {
      const m = this.pieces[i]!, q = { ...piece, ...ride.spots[i]! };
      const d = Math.hypot(q.x - U.uWipe.value.x, q.z - U.uWipe.value.y) - U.uWipe.value.z;
      const grow = Math.max(0, Math.min(1, -d / 10));
      m.group.visible = grow > 0;
      if (m.got) m.lit = Math.min(1, m.lit + dt * 1.6);
      const y = floor(q.x, q.z);
      const near = Math.max(0, 1 - Math.hypot(p.x - q.x, p.z - q.z) / 40);
      if (q.kind === "diya") {
        const e = 1 - (1 - m.lit) ** 3;
        m.group.position.set(q.x, y + 1.35 + e * 4.2 + Math.sin(t * 1.6 + i) * 0.14, q.z);
        m.spin.rotation.y = t * 0.7 + i;
        m.group.scale.setScalar(grow * (1 + near * 0.12));
        m.flame!.scale.set(0.0001 + e * (1 + Math.sin(t * 13 + i) * 0.06), 0.0001 + e * (1.05 + Math.sin(t * 17 + i * 2) * 0.13), 0.0001 + e);
        if (m.lit > 0.2 && Math.random() < dt * 5) this.smoke.emit(q.x, m.group.position.y + 1.1, q.z, { vx: (Math.random() - 0.5) * 0.8, vy: 1.6, vz: (Math.random() - 0.5) * 0.8, size: 0.16, life: 1.3, grow: -0.5, color: "#ffb03a", alpha: 1, glow: 5 });
        else if (!m.got && Math.random() < dt * 2) this.smoke.emit(q.x + (Math.random() - 0.5) * 2, y + 0.4, q.z + (Math.random() - 0.5) * 2, { vy: 1.2, size: 0.12, life: 1.2, grow: 0, color: "#ffd98a", alpha: 0.9, glow: 3 });
      } else if (q.kind === "calf") this.calf(m, q, i, grow, floor, t, dt, rides, p);
      else if (q.kind === "reel") {
        // Rolls like a wheel along its street.
        const back = piece.run ? Math.atan2(piece.run.x - piece.x, piece.run.z - piece.z) : t;
        const far = Math.hypot(q.x - piece.x, q.z - piece.z);
        m.group.position.set(q.x, y + 1.32 + m.lit * 2, q.z);
        m.group.rotation.y = back + m.lit * 8;
        m.spin.rotation.x = piece.run ? far / 1.25 : t;
        m.group.scale.setScalar(grow * (1 - m.lit) * (1 + near * 0.1));
        if (m.lit >= 1) m.group.visible = false;
        else if (!m.got && Math.random() < dt * 14) this.smoke.emit(q.x, y + 0.3, q.z, { vy: 0.8, size: 0.4, life: 0.8, grow: 1.6, color: "#fff2cf", alpha: 0.4 });
      } else {
        const gone = m.lit;
        const lift = q.kind === "star" || q.kind === "satellite" ? q.y : LIFT[q.kind] ?? 0.75;
        m.group.position.set(q.x, y + lift + Math.sin(t * 2 + i) * 0.16 + gone * 1.6, q.z);
        if (q.kind === "bell") m.spin.rotation.set(Math.sin(t * (m.got ? 16 : 2.6) + i) * (m.got ? 0.6 : 0.22), i, 0);
        else m.spin.rotation.set(q.kind === "bottle" ? Math.sin(t * 1.4 + i) * 0.2 + 0.25 : 0, t * (q.kind === "star" ? 1.5 : 0.8) + gone * 9, q.kind === "bottle" ? Math.cos(t * 1.1 + i) * 0.22 : 0);
        m.group.scale.setScalar(grow * (1 - gone) * (1.15 + near * 0.25));
        if (gone >= 1) m.group.visible = false;
        else if (!m.got && Math.random() < dt * 3) this.smoke.emit(q.x + (Math.random() - 0.5) * 2, m.group.position.y + (Math.random() - 0.5) * 1.6, q.z + (Math.random() - 0.5) * 2, { vy: 0.7, size: 0.14, life: 1, grow: 0, color: q.kind === "star" ? "#ffe27a" : "#a8fff0", alpha: 0.9, glow: 3 });
      }
    });

    // The arrow floats over the rickshaw and points to the next place.
    const go = guide ? (aim ?? rides.target(p)) : null;
    this.arrow.visible = !!go && (rides.state === "free" || rides.state === "riding");
    if (go) {
      const d = Math.hypot(go.x - p.x, go.z - p.z);
      // Tilted towards the camera, so its shape can always be read.
      const view = Math.atan2(p.x - eye.x, p.z - eye.z);
      this.arrow.position.set(p.x, p.y + 2.72 + Math.sin(t * 3) * 0.06, p.z);
      this.arrow.rotation.set(-0.82, view, 0, "YXZ");
      let turn = Math.atan2(go.x - p.x, go.z - p.z) - view - this.needle.rotation.y;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.needle.rotation.y += turn * Math.min(1, dt * 8);
      this.arrow.scale.setScalar(Math.max(0.0001, Math.min(1, (d - 5) / 6)) * 0.6);
    }
    for (const a of this.actors.values()) if (!used.has(a) && a !== this.busy) a.mesh.visible = false;
  }
  /** A baby elephant: it waits, then it runs beside you, and at the end it runs to its mother. */
  private calf(m: { group: Group; got: boolean; spin: Mesh; place: number }, q: { x: number; z: number }, i: number, grow: number, floor: (x: number, z: number) => number, t: number, dt: number, rides: Rides, p: { x: number; z: number; heading: number; speed: number }) {
    const g = m.group;
    let walk = 0;
    if (!m.got) {
      g.position.set(q.x, floor(q.x, q.z) + Math.abs(Math.sin(t * 5 + i)) * 0.16, q.z);
      g.rotation.y = t * 0.6 + i;
    } else {
      const home = rides.state === "leaving" || rides.state === "free";
      // Two by two, on both sides of the rickshaw, where the camera can see them. A little ahead, because they need time to react.
      const side = (m.place % 2 ? 1 : -1) * (2.3 + (m.place % 4 > 1 ? 0.5 : 0)), ahead = ROWS[Math.floor(m.place / 2) % ROWS.length]! + p.speed * 0.1;
      const sin = Math.sin(p.heading), cos = Math.cos(p.heading);
      const a = m.place * 0.72 + 2.6;
      const to = home && this.pieceRide?.story?.id === "devaki" ? { x: MOTHER.x + Math.sin(a) * 4.4, z: Math.min(MOTHER.z + 1, MOTHER.z + Math.cos(a) * 3.4) } : { x: p.x + sin * ahead + cos * side, z: p.z + cos * ahead - sin * side };
      {
        const dx = to.x - g.position.x, dz = to.z - g.position.z, d = Math.hypot(dx, dz);
        const step = Math.min(d, d * (1 - Math.exp(-(home ? 2 : 10) * dt)));
        if (d > 0.05) {
          g.position.x += (dx / d) * step;
          g.position.z += (dz / d) * step;
          const turn = (home || d > 4 ? Math.atan2(dx, dz) : p.heading) - g.rotation.y;
          g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9);
        }
        walk = home ? Math.min(1, d) : Math.min(1, p.speed / 3);
        // Never through a wall.
        this.world.resolve(g.position.x, g.position.z, 0.7, 0.1, this.hit);
        g.position.x = this.hit.x;
        g.position.z = this.hit.z;
      }
      g.position.y = Math.max(0, floor(g.position.x, g.position.z)) + Math.abs(Math.sin(t * 11 + i * 2)) * 0.22 * walk;
    }
    m.spin.rotation.z = Math.sin(t * (m.got ? 11 : 5) + i * 2) * (0.04 + walk * 0.08);
    g.scale.setScalar(Math.max(0.0001, grow) * 0.66);
  }
  /** The actor that is moving between the footpath and the seat; game.ts takes care of it. */
  busy: Actor | null = null;
}

function stick(g: Geo) {
  g.limb = 3;
  g.s = S.wood;
  g.tube([[0.27, 0.02, 0.2], [0.27, 0.8, 0.14], [0.27, 0.92, 0.1], [0.27, 0.93, 0.02]], [0.014, 0.016, 0.018, 0.016], 7, rgb("#6b3f2a"));
  g.limb = 0;
}

/** How far in front of you (or behind) each pair of baby elephants runs. */
const ROWS = [0.4, -1.7, 2.6, 4.7] as const;
/** Height of the middle of a piece over the road. */
const LIFT: Partial<Record<PieceKind, number>> = { paint: 0.55, bell: 1.5, coin: 1.75 };
/** Shapes of the pieces from the newer memories. */
const NEW: Record<Exclude<PieceKind, "diya" | "bottle" | "star">, (g: Geo, i: number) => void> = {
  // Clay pot full of colour powder.
  paint(g, i) {
    const clay = rgb("#c4643a"), cream = rgb("#fff6e2"), c = rgb(GULAL[i % GULAL.length]!);
    g.as(S.matte, () => g.lathe(0, -0.6, 0, [[0.3, 0], [0.62, 0.12], [0.86, 0.46], [0.86, 0.62], [0.66, 0.92], [0.46, 1.04], [0.62, 1.2], [0.52, 1.2]], 22, (r, k) => (r === 3 || (r === 2 && k % 2) ? cream : clay)));
    g.as(S.cloth, () => {
      g.lathe(0, 0.5, 0, [[0.55, 0], [0.42, 0.24], [0.2, 0.56], [0.001, 0.72]], 18, c);
      for (let k = 0; k < 9; k++) g.ball(Math.sin(k * 0.7) * 0.62, 0.34, Math.cos(k * 0.7) * 0.62, 0.1, 0.1, 0.1, rgb(k % 2 ? "#ffb02e" : "#ff7a1c"), 7);
    });
    g.as(glow(0.1), () => g.tube(Array.from({ length: 25 }, (_, k): P3 => [Math.cos(k * 0.2618) * 1.25, -0.42, Math.sin(k * 0.2618) * 1.25]), 0.055, 6, c));
  },
  // Brass temple bell on a wooden bow with flags.
  bell(g) {
    const gold = rgb("#ffc04a"), wood = rgb("#7a3b26");
    g.as(S.brass, () => {
      g.lathe(0, -0.62, 0, [[0.74, 0], [0.78, 0.06], [0.6, 0.22], [0.47, 0.62], [0.42, 0.95], [0.26, 1.14], [0.001, 1.2]], 24, gold);
      g.ball(0, -0.66, 0, 0.17, 0.2, 0.17, gold, 10);
      g.tube([[0, 0.55, 0], [0, 0.85, 0]], 0.07, 8, gold);
    });
    g.as(glow(0.12), () => g.lathe(0, -0.36, 0, [[0.635, 0], [0.6, 0.09]], 24, rgb("#ffe08a")));
    g.as(S.wood, () => g.tube([[-0.95, 0.72, 0], [0, 0.92, 0], [0.95, 0.72, 0]], 0.085, 8, wood));
    g.s = S.cloth;
    ["#2b6cd8", "#fbf8f0", "#e0263a", "#1f9a55", "#ffd021"].forEach((c, k) => k !== 2 && g.sheet([-0.95 + k * 0.4, 0.1, 0.04], [-0.65 + k * 0.4, 0.1, -0.04], [-0.65 + k * 0.4, 0.78, 0], [-0.95 + k * 0.4, 0.74, 0], rgb(c)));
  },
  // Thick coin made of blocks.
  coin(g) {
    const rows = ["..####..", ".######.", "###..###", "##.##.##", "##.##.##", "###..###", ".######.", "..####.."];
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const edge = y === 0 || y === 7 || x === 0 || x === 7 || (y === 1 || y === 6) && (x === 1 || x === 6);
      g.as(glow(edge ? 0.06 : 0.075), () => g.box((x - 3.5) * 0.29, (3 - y) * 0.29, 0, 0.29, 0.29, ch === "#" ? 0.34 : 0.2, ch === "." && !edge ? rgb("#ff8a1c") : rgb(edge ? "#ffb01c" : "#ffd93f")));
    }));
  },
  calf(g, i) {
    // The elephant already has everything; each baby only gets its own colour and hat.
    const c = rgb(GULAL[(i * 2 + 1) % GULAL.length]!);
    g.join(elephant(true, c));
    g.as(S.cloth, () => {
      g.lathe(0, 2.82, 1.3, [[0.3, 0], [0.16, 0.34], [0.001, 0.72]], 14, (r) => (r === 1 ? rgb("#fff6e2") : c));
      g.ball(0, 3.55, 1.3, 0.1, 0.1, 0.1, rgb("#fff6e2"), 8);
    });
  },
  // Film reel with a tail of film, standing on its edge.
  reel(g) {
    const gold = rgb("#ffc93a"), dark = rgb("#2b1f2b"), red = rgb("#e0263a");
    g.in(0, 0, 0, Math.PI / 2, () => {
      g.as(glow(0.07), () => {
        for (const s of [-1, 1]) {
          const at = (a: number, q: number): P3 => [Math.cos(a) * q, Math.sin(a) * q, s * 0.26];
          g.tube(Array.from({ length: 29 }, (_, k) => at((k / 28) * 6.2832, 1.2)), 0.1, 7, gold);
          g.tube(Array.from({ length: 17 }, (_, k) => at((k / 16) * 6.2832, 0.34)), 0.13, 7, gold);
          for (let k = 0; k < 5; k++) g.tube([at(k * 1.2566, 0.3), at(k * 1.2566, 1.2)], 0.12, 7, k ? gold : red);
        }
      });
      g.as(S.plastic, () => {
        const film: P3[] = Array.from({ length: 25 }, (_, k) => [Math.cos((k / 24) * 6.2832) * 0.92, Math.sin((k / 24) * 6.2832) * 0.92, 0]);
        for (let k = 0; k < 24; k++) {
          const a = film[k]!, b = film[k + 1]!;
          g.sheet([a[0], a[1], 0.2], [b[0], b[1], 0.2], [b[0], b[1], -0.2], [a[0], a[1], -0.2], k % 2 ? dark : rgb("#6b4a55"));
        }
      });
    });
  },
  satellite(g) {
    const gold = rgb("#ffc04a"), white = rgb("#f4f5f8"), blue = rgb("#2f6fe0");
    g.as(S.brass, () => g.rbox(0, 0, 0, 0.8, 0.95, 0.8, 0.1, gold));
    for (const s of [-1, 1]) {
      g.as(S.chrome, () => g.tube([[s * 0.4, 0, 0], [s * 0.75, 0, 0]], 0.06, 7, white));
      g.as(glow(0.05), () => {
        for (let k = 0; k < 3; k++) for (const y of [-1, 1]) g.box(s * (0.98 + k * 0.46), y < 0 ? -0.46 : 0.02, 0, 0.42, 0.42, 0.06, blue);
      });
    }
    g.as(S.paint, () => {
      g.lathe(0, 0.5, 0, [[0.06, 0], [0.12, 0.1], [0.4, 0.24], [0.56, 0.46], [0.5, 0.46], [0.08, 0.22]], 18, white);
      g.tube([[0, 0.7, 0], [0, 1.15, 0]], 0.03, 6, white);
    });
    g.as(glow(0.3), () => {
      g.ball(0, 1.18, 0, 0.09, 0.09, 0.09, rgb("#ff5a3a"), 8);
      g.ball(0, -0.05, 0.42, 0.16, 0.16, 0.05, rgb("#5fe0ff"), 10);
    });
  },
};

/** What makes each passenger special, besides their clothes. */
const EXTRAS: Partial<Record<StoryId, (g: Geo) => void>> = {
  dadi: stick,
  // Colour on her face, her sari and in her hair.
  gulabo(g) {
    g.s = S.cloth;
    for (const [x, y, z, r, c] of [[-0.09, 1.5, 0.128, 0.032, 0], [0.1, 1.53, 0.115, 0.03, 1], [0.02, 1.645, 0.142, 0.026, 3], [-0.03, 1.41, 0.125, 0.022, 2]] as const) g.ball(x, y, z, r, r * 0.85, 0.014, rgb(GULAL[c]), 8);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, y = 0.24 + ((k * 7) % 16) * 0.043, q = y < 0.6 ? 0.215 : 0.198;
      g.ball(Math.sin(a) * q, y, Math.cos(a) * q * 0.86, 0.058, 0.066, 0.045, rgb(GULAL[k % 6]!), 8);
    }
    for (let k = 0; k < 7; k++) g.blob(-0.12 + k * 0.04, 1.69 + Math.sin(k * 0.52) * 0.03, 0.05, 0.03, 0.03, 0.03, rgb(k % 2 ? "#ff9a1c" : "#ffd21f"), { dark: 0.8 });
  },
  // Woollen scarf, fur collar and a coil of rope.
  pemba(g) {
    g.s = S.cloth;
    for (let k = 0; k < 13; k++) g.blob(Math.sin(k * 0.483) * 0.115, 1.355, Math.cos(k * 0.483) * 0.095, 0.052, 0.046, 0.05, rgb("#e9dcc4"), { dark: 0.8, wob: 0.3, seed: k });
    for (const [y, c] of [[0.92, "#e0b04a"], [0.88, "#2b6cb8"], [0.96, "#2f8f4d"]] as const) g.lathe(0, y, 0, [[0.192, 0], [0.194, 0.032]], 18, rgb(c), 1, 0.79);
    g.tube([[-0.17, 1.3, 0.09], [-0.03, 1.12, 0.17], [0.13, 0.94, 0.16], [0.19, 0.86, 0.04]], 0.026, 7, rgb("#e8a33a"));
    g.tube([[-0.17, 1.3, -0.08], [-0.03, 1.1, -0.17], [0.13, 0.94, -0.16], [0.19, 0.86, -0.02]], 0.026, 7, rgb("#e8a33a"));
  },
  // Big headphones and a game pad on her shirt.
  zoya(g) {
    g.as(S.plastic, () => {
      g.tube(Array.from({ length: 13 }, (_, k): P3 => [Math.cos((k / 12) * Math.PI) * 0.18, 1.56 + Math.sin((k / 12) * Math.PI) * 0.2, -0.01]), 0.021, 7, rgb("#ff2f9a"));
      for (const s of [-1, 1]) g.ball(s * 0.182, 1.545, 0, 0.04, 0.07, 0.066, rgb("#ff2f9a"), 11);
    });
    g.as(glow(0.12), () => {
      for (const s of [-1, 1]) g.ball(s * 0.216, 1.545, 0, 0.014, 0.036, 0.034, rgb("#22e0ff"), 9);
      for (const [x, y] of [[-2, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [0, 1], [-1, -1], [1, -1]] as const) g.box(x * 0.025, 1.12 + y * 0.025, 0.156, 0.023, 0.023, 0.014, rgb("#ffe04a"));
    });
  },
  // Flower garland and a bamboo staff with a bell.
  devaki(g) {
    g.s = S.cloth;
    for (let k = 0; k < 19; k++) {
      const a = (k / 18) * Math.PI;
      g.blob(Math.cos(a) * 0.125, 1.33 - Math.sin(a) * 0.29, 0.07 + Math.sin(a) * 0.085, 0.032, 0.032, 0.03, rgb(k % 3 ? "#ff8a1c" : "#fff1c4"), { dark: 0.8 });
    }
    g.limb = 3;
    g.as(S.wood, () => g.tube([[0.29, 0.02, 0.18], [0.29, 0.9, 0.13], [0.29, 1.6, 0.1]], [0.018, 0.019, 0.017], 8, rgb("#b98b4e")));
    g.as(S.brass, () => g.ball(0.29, 1.62, 0.1, 0.034, 0.042, 0.034, rgb("#f2b632"), 9));
    g.limb = 0;
  },
  // Film-star sunglasses, pearls and white dots on the dress.
  rosie(g) {
    g.as(S.plastic, () => {
      for (const s of [-1, 1]) {
        g.ball(s * 0.06, 1.555, 0.158, 0.053, 0.042, 0.02, rgb("#1b1218"), 12);
        g.tube([[s * 0.105, 1.572, 0.15], [s * 0.148, 1.56, 0.01]], 0.008, 5, rgb("#1b1218"));
      }
      g.tube([[-0.02, 1.565, 0.168], [0.02, 1.565, 0.168]], 0.008, 5, rgb("#1b1218"));
      for (let k = 0; k < 11; k++) g.ball(Math.cos((k / 10) * Math.PI) * 0.088, 1.36 - Math.sin((k / 10) * Math.PI) * 0.055, 0.035 + Math.sin((k / 10) * Math.PI) * 0.085, 0.015, 0.015, 0.015, rgb("#fffaf0"), 7);
    });
    g.ball(0, 1.459, 0.147, 0.036, 0.015, 0.011, rgb("#d8142c"), 8);
    g.s = S.cloth;
    for (let k = 0; k < 26; k++) {
      const a = k * 2.4, y = 0.55 + (k / 26) * 0.38, q = 0.262 - (k / 26) * 0.085;
      g.ball(Math.sin(a) * q, y, Math.cos(a) * q * 0.86, 0.024, 0.024, 0.016, rgb("#fffaf0"), 7);
    }
    g.blob(0.125, 1.67, 0.055, 0.052, 0.052, 0.045, rgb("#ff4f7a"), { dark: 0.8, fine: true, wob: 0.3 });
  },
  // Space suit: neck ring, orange stripes, control box, headset and a tank on the back.
  meera(g) {
    const orange = rgb("#ff7a1c"), grey = rgb("#a9b0bb");
    g.as(S.chrome, () => g.tube(Array.from({ length: 21 }, (_, k): P3 => [Math.cos((k / 20) * 6.2832) * 0.13, 1.365, Math.sin((k / 20) * 6.2832) * 0.115]), 0.026, 7, grey));
    g.as(S.cloth, () => {
      for (const [y, q] of [[0.63, 0.189], [1.02, 0.193]] as const) g.lathe(0, y, 0, [[q, 0], [q + 0.003, 0.045]], 18, orange, 1, 0.78);
    });
    g.as(S.plastic, () => {
      g.rbox(0, 1.15, 0.165, 0.18, 0.12, 0.05, 0.015, grey);
      g.rbox(0, 1.1, -0.2, 0.27, 0.38, 0.13, 0.04, rgb("#e9ecf2"));
      for (const s of [-1, 1]) g.ball(s * 0.158, 1.545, 0, 0.026, 0.05, 0.046, rgb("#30343c"), 9);
      g.tube([[0.162, 1.52, 0.03], [0.14, 1.46, 0.12], [0.075, 1.445, 0.168]], 0.007, 5, rgb("#30343c"));
    });
    g.as(glow(0.14), () => ["#ff5a4a", "#ffd23f", "#5dff7a"].forEach((c, k) => g.ball(-0.05 + k * 0.05, 1.155, 0.192, 0.014, 0.014, 0.008, rgb(c), 7)));
  },
};
