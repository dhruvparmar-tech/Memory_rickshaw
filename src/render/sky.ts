/** The sky, the hills with an old fort, the lake with its palace, boats, kites and birds. */
import {
  BackSide, Color, DoubleSide, Group, InstancedMesh, Mesh, Object3D, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector2, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from "three";
import { LAKE_X, WATER_LEVEL } from "../sim/plan";
import { Rng } from "../sim/rng";
import { Geo, glass, mix, rgb, S, shade, type P3 } from "./geo";
import { MOODS, type Mood } from "./mood";
import { surface, U, WORLD, type WorldId } from "./surfaces";
import { MAP_HALF } from "./textures";

const SKY = {
  top: { value: new Color() }, mid: { value: new Color() }, low: { value: new Color() }, glow: { value: new Color() }, cloud: { value: new Color() }, cloudShade: { value: new Color() }, sunC: { value: new Color() },
  stars: { value: 0 }, clouds: { value: 0.5 }, deep: { value: new Color() }, shallow: { value: new Color() }, sunPower: { value: 1 },
};
const SKY_COLOR = /* glsl */ `
uniform vec3 top, mid, low, glow, cloud, cloudShade, sunC, uSunDir; uniform float stars, clouds, sunPower, uTime;
vec3 skyBase(vec3 v) {
  float y = max(v.y, 0.0);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.3, y)); c = mix(c, top, smoothstep(0.18, 0.85, y));
  float s = max(dot(v, uSunDir), 0.0);
  c += glow * (pow(s, 5.0) * 0.28 * (1.0 - y * 0.6) + pow(s, 40.0) * 0.5);
  return c;
}`;

export function applySky(m: Mood) {
  SKY.top.value.copy(m.top);
  SKY.mid.value.copy(m.mid);
  SKY.low.value.copy(m.low);
  SKY.glow.value.copy(m.glow);
  SKY.cloud.value.copy(m.cloud);
  SKY.cloudShade.value.copy(m.cloudShade);
  SKY.sunC.value.copy(m.sun);
  SKY.stars.value = m.stars;
  SKY.clouds.value = m.clouds;
  SKY.sunPower.value = m.sunPower;
  SKY.deep.value.copy(m.water);
  SKY.shallow.value.copy(m.shallow);
  U.uSunDir.value.copy(m.sunDir);
  U.uFogColor.value.copy(m.fog);
  U.uFogSun.value.copy(m.fogSun);
  U.uFog.value.set(m.thick, m.thin);
}

function dome(forLight: boolean): Mesh {
  const mesh = new Mesh(
    new SphereGeometry(1200, 48, 24),
    new ShaderMaterial({
      side: BackSide, depthWrite: false, depthTest: !forLight, uniforms: { ...SKY, uSunDir: U.uSunDir, uTime: U.uTime, disc: { value: forLight ? 0 : 1 }, ground: { value: new Color("#6b5644") } },
      vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.999999; }",
      fragmentShader: /* glsl */ `
        varying vec3 d; uniform float disc; uniform vec3 ground; ${SKY_COLOR}
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + vec2(17.0, 9.2); a *= 0.5; } return s; }
        void main(){
          vec3 v = normalize(d);
          vec3 c = skyBase(v);
          if (disc < 0.5) { c = mix(c, ground * (low + glow * 0.3), smoothstep(0.02, -0.12, v.y)); gl_FragColor = vec4(c, 1.0); return; }
          float s = max(dot(v, uSunDir), 0.0);
          if (v.y > 0.005) {
            vec2 p = v.xz / (v.y + 0.12) * 1.15 + uTime * 0.006;
            float warp = fbm(p * 0.7 + 3.0);
            float a = fbm(p + warp * 0.9);
            float cover = mix(0.72, 0.42, clouds);
            float dens = smoothstep(cover, cover + 0.26, a) * smoothstep(0.01, 0.16, v.y);
            vec2 q = p + uSunDir.xz / (uSunDir.y + 0.3) * 0.12;
            float lit = clamp(0.62 + (a - fbm(q + warp * 0.9)) * 3.4, 0.0, 1.0);
            vec3 cc = mix(cloudShade, cloud, lit) + glow * pow(s, 8.0) * 0.55;
            c = mix(c, cc, dens * 0.92);
          }
          if (stars > 0.01) {
            vec2 g = v.xz / (v.y + 0.4) * 90.0; vec2 id = floor(g); float r = h(id);
            float tw = 0.6 + 0.4 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
            c += vec3(0.9, 0.94, 1.0) * smoothstep(0.16, 0.0, length(fract(g) - 0.5)) * step(0.955, r) * tw * stars * 2.2 * smoothstep(0.05, 0.4, v.y);
          }
          float big = stars > 0.8 ? 0.99885 : 0.99945;
          c += sunC * smoothstep(big, big + 0.00025, s) * (stars > 0.8 ? 1.8 : 22.0);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

/** Sky light for reflections and shade, one picture per world. */
export function skyLights(r: WebGLRenderer): Record<WorldId, Texture> {
  const make = new PMREMGenerator(r);
  const s = new Scene();
  s.add(dome(true));
  const out = {} as Record<WorldId, Texture>;
  for (const id of Object.values(WORLD)) {
    applySky(MOODS[id]);
    out[id] = make.fromScene(s, 0, 1, 2000).texture;
  }
  make.dispose();
  return out;
}

/* -------------------------------------------------------------------- water */

function waterMaterial(sea: boolean): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide, transparent: sea,
    uniforms: { ...SKY, ...U, center: { value: new Vector2() }, uEbb: { value: 0 } },
    defines: sea ? { SEA: 1 } : {},
    vertexShader: /* glsl */ `
      varying vec3 w; uniform vec2 center; uniform vec4 uWipe; uniform float uTime, uWater, uEbb;
      void main(){
        vec3 p = position;
        #ifdef SEA
          vec2 u = position.xz * 2.0; p.xz = center + sign(u) * (abs(u) * 40.0 + pow(abs(u), vec2(4.0)) * 620.0);
          float d = distance(p.xz, uWipe.xy) - uWipe.z; if (uEbb > 0.5) d = -d;
          p.y = mix(-0.5, uWater, smoothstep(0.0, -14.0, d));
          p.y += 0.12 * sin(p.x * 0.33 + uTime * 1.1) + 0.1 * sin(p.z * 0.4 - uTime * 0.9 + p.x * 0.1) + 0.05 * sin((p.x + p.z) * 0.9 + uTime * 1.7);
        #endif
        vec4 q = modelMatrix * vec4(p, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 w; uniform vec3 deep, shallow, uFogColor, uFogSun; uniform vec2 uFog; uniform vec4 uWipe; uniform sampler2D uDetail, uWall; uniform float uWater, uEbb; ${SKY_COLOR}
      float hgt(vec2 p){ return texture2D(uDetail, p * 0.021 + uTime * vec2(0.006, 0.004)).g * 0.55 + texture2D(uDetail, p * 0.075 - uTime * vec2(0.011, -0.007)).g * 0.42 + texture2D(uDetail, p * 0.23 + uTime * vec2(0.014, 0.022)).g * 0.2; }
      void main(){
        float md = distance(w.xz, uWipe.xy) - uWipe.z;
        #ifdef SEA
          if (uEbb > 0.5 ? md < 0.0 : md > 0.0) discard;
        #endif
        vec3 ray = w - cameraPosition; float len = length(ray); ray /= len;
        float e = 0.35; float h0 = hgt(w.xz);
        float calm = 1.0 / (1.0 + len * 0.012);
        vec3 n = normalize(vec3((h0 - hgt(w.xz + vec2(e, 0.0))) * 3.4 * calm, 1.0, (h0 - hgt(w.xz + vec2(0.0, e))) * 3.4 * calm));
        vec3 r = reflect(ray, n); r.y = abs(r.y);
        float f = 0.03 + 0.97 * pow(1.0 - max(dot(-ray, n), 0.0), 5.0);
        vec3 sky = skyBase(r);
        #ifdef SEA
          float wall = texture2D(uWall, w.xz / ${(MAP_HALF * 2).toFixed(1)} + 0.5).r * 8.0;
          float far = smoothstep(200.0, 240.0, abs(w.x)) ;
          vec3 body = mix(shallow, deep, clamp(0.3 + h0 * 0.45 + far * 0.4, 0.0, 1.0));
          float foam = smoothstep(0.62, 0.95, sin(wall * 5.0 - uTime * 1.4 + h0 * 9.0) * 0.5 + 0.5) * smoothstep(1.9, 0.1, wall) + smoothstep(0.35, 0.05, wall + (h0 - 0.8) * 0.4);
          float alpha = mix(0.74, 1.0, max(f, far));
        #else
          float depth = smoothstep(${(LAKE_X + 5).toFixed(1)}, ${(LAKE_X + 40).toFixed(1)}, w.x);
          vec3 body = mix(shallow, deep, depth * 0.85 + h0 * 0.15);
          float edge = w.x - ${(LAKE_X + 6.2).toFixed(1)} + sin(w.z * 0.7 + uTime) * 0.3 + h0;
          float foam = smoothstep(1.6, 0.0, edge) * 0.7;
          float alpha = 1.0;
        #endif
        body *= 0.35 + 0.65 * max(uSunDir.y, 0.0) * min(1.0, sunPower * 0.3) + 0.12;
        vec3 c = mix(body, sky, f);
        c += sunC * pow(max(dot(r, uSunDir), 0.0), 320.0) * sunPower * 3.0;
        c = mix(c, vec3(0.92, 0.97, 0.95) * (0.25 + 0.2 * min(sunPower, 4.0)), clamp(foam, 0.0, 1.0) * 0.85);
        float thick = uFog.x * exp(-cameraPosition.y * 0.4 * uFog.y);
        float s = pow(max(dot(ray, uSunDir), 0.0), 7.0);
        c = mix(c, mix(uFogColor, uFogSun, s), 1.0 - exp(-pow(len * thick, 1.35)));
        #ifdef SEA
          float lip = exp(-md * md * 1.6); c += vec3(1.0, 0.62, 0.2) * lip * 2.6;
        #endif
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class Sea {
  readonly mesh: Mesh;
  private readonly mat = waterMaterial(true);
  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(1, 1, 140, 140).rotateX(-Math.PI / 2), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  /** `ebb`: the sea is only left outside the wave, because the next world has already come. */
  update(x: number, z: number, ebb: boolean) {
    this.mat.uniforms.uEbb!.value = ebb ? 1 : 0;
    (this.mat.uniforms.center!.value as Vector2).set(Math.round(x), Math.round(z));
  }
}

/* -------------------------------------------------------------------- hills */

function hillHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const east = x > 150 ? Math.min(1, (x - 150) / 120) : 0;
  const start = 262 + east * 260;
  const t = Math.max(0, Math.min(1, (r - start) / 210));
  const a = Math.atan2(z, x);
  const n = 0.5 + 0.28 * Math.sin(a * 5 + 1.3) + 0.2 * Math.sin(a * 11 + r * 0.012) + 0.12 * Math.sin(a * 23 - r * 0.02) + 0.08 * Math.sin(a * 41 + r * 0.05);
  return t * t * (3 - 2 * t) * (24 + 105 * Math.max(0.08, n));
}

export class Backdrop {
  readonly group = new Group();
  private readonly dome = dome(false);
  private readonly boats: Mesh[] = [];
  private readonly kites: { mesh: Mesh; x: number; z: number; h: number; p: number }[] = [];
  private readonly birds: InstancedMesh;
  readonly today = new Group();

  constructor(low: boolean) {
    const land = new Geo();
    const seg = low ? 90 : 160, rings = low ? 9 : 16;
    const rows: P3[][] = [];
    for (let i = 0; i <= rings; i++) {
      const r = 235 + (i / rings) ** 1.25 * 560;
      rows.push(Array.from({ length: seg + 1 }, (_, k): P3 => {
        const a = (k / seg) * Math.PI * 2;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        return [x, hillHeight(x, z) - (x > 206 && r < 620 ? 6 : 0.12), z];
      }));
    }
    const dry = rgb("#a98d57"), green = rgb("#6f8a45"), rock = rgb("#8f7763");
    land.s = S.grass;
    land.skin(rows, (r, k) => mix(mix(green, dry, 0.5 + 0.5 * Math.sin(k * 0.7 + r)), rock, Math.min(1, rows[r]![k]![1] / 95)));
    fort(land);
    lakePalace(land);
    const m = new Mesh(land.build(), surface({ low }));
    m.receiveShadow = false;
    m.frustumCulled = false;

    const lake = new Mesh(new PlaneGeometry(700, 1500).rotateX(-Math.PI / 2), waterMaterial(false));
    lake.position.set(LAKE_X + 5.5 + 350, WATER_LEVEL, 0);
    lake.updateMatrixWorld();

    const body = surface({ clearcoat: 0.5, low });
    body.side = DoubleSide;
    const colors = ["#d8334a", "#2f8f83", "#f0a51e", "#2b6cb8"];
    [[226, -96], [232, -12], [224, 58], [246, 118], [262, -50], [280, 30]].forEach(([x, z], i) => {
      const b = new Mesh(boat(colors[i % 4]!, i % 2 === 0).build(), body);
      b.position.set(x!, WATER_LEVEL, z!);
      b.rotation.y = i * 1.3;
      b.castShadow = true;
      this.boats.push(b);
    });

    const cloth = surface({ low });
    cloth.side = DoubleSide;
    const r = new Rng(12);
    for (let i = 0; i < 16; i++) {
      const k = new Mesh(kite(["#d8334a", "#f7b71d", "#2b6cb8", "#e6589b", "#2f8f83", "#e8642c", "#fbf4e4", "#7b3fa0"][i % 8]!, ["#fbf4e4", "#d8334a", "#f7b71d", "#2f8f83"][i % 4]!).build(), cloth);
      this.kites.push({ mesh: k, x: r.range(-170, 150), z: r.range(-160, 160), h: r.range(34, 62), p: r.range(0, 9) });
      this.today.add(k);
    }
    const bird = new Geo();
    for (const s of [-1, 1]) bird.sheet([0, 0, 0.25], [s * 0.9, 0.28, -0.1], [s * 0.8, 0.26, -0.3], [0, 0, -0.25], rgb("#2b2430"));
    this.birds = new InstancedMesh(bird.build(), cloth, 26);
    this.birds.frustumCulled = false;
    this.today.add(this.birds);
    this.group.add(m, lake, ...this.boats, this.dome, this.today);
  }

  update(time: number, cam: PerspectiveCamera) {
    this.dome.position.copy(cam.position);
    this.boats.forEach((b, i) => {
      b.position.y = WATER_LEVEL + Math.sin(time * 0.9 + i * 2) * 0.09;
      b.rotation.z = Math.sin(time * 0.7 + i) * 0.04;
    });
    if (!this.today.visible) return;
    for (const k of this.kites) {
      const t = time * 0.5 + k.p;
      k.mesh.position.set(k.x + Math.sin(t) * 7 + Math.sin(t * 2.3) * 2, k.h + Math.sin(t * 1.4) * 3, k.z + Math.cos(t * 0.8) * 6);
      k.mesh.rotation.set(-0.6 + Math.sin(t * 2.1) * 0.16, 2.2 + Math.sin(t * 0.7) * 0.5, Math.sin(t * 1.7) * 0.4, "YXZ");
    }
    for (let i = 0; i < 26; i++) {
      const t = time * 0.11 + Math.floor(i / 13) * 2.4, o = i % 13;
      const a = t + (o % 5) * 0.045 + o * 0.012;
      const rad = 95 + (o % 4) * 5;
      OBJ.position.set(Math.cos(a) * rad + 10, 52 + (o % 3) * 2.4 + Math.sin(time * 0.6 + o) * 1.5, Math.sin(a) * rad);
      OBJ.rotation.set(0, -a, 0);
      OBJ.scale.set(1, 1 + Math.sin(time * 7 + o * 1.9) * 1.6, 1);
      OBJ.updateMatrix();
      this.birds.setMatrixAt(i, OBJ.matrix);
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
const OBJ = new Object3D();

/** Small domed roof tower, seen all over Rajasthan. */
export function chhatri(g: Geo, x: number, y: number, z: number, r: number, stone: readonly [number, number, number], dome2: readonly [number, number, number], seg = 14) {
  g.in(x, y, z, 0, () => {
    g.as(S.stone, () => {
      g.box(0, 0, 0, r * 2.1, r * 0.16, r * 2.1, stone);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.cyl(sx * r * 0.78, r * 0.16, sz * r * 0.78, r * 0.12, r * 0.09, r * 1.3, 6, stone, { cap: null });
      g.box(0, r * 1.44, 0, r * 2.5, r * 0.14, r * 2.5, stone);
      g.lathe(0, r * 1.58, 0, [[r * 0.98, 0], [r * 1.06, r * 0.22], [r * 0.98, r * 0.55], [r * 0.72, r * 0.92], [r * 0.34, r * 1.16], [r * 0.1, r * 1.3], [0.001, r * 1.34]], seg, dome2);
    });
    g.as(S.brass, () => g.lathe(0, r * 2.88, 0, [[r * 0.05, 0], [r * 0.12, r * 0.1], [r * 0.04, r * 0.22], [r * 0.08, r * 0.3], [0.001, r * 0.6]], 7, rgb("#f2b632")));
  });
}

function fort(g: Geo) {
  const stone = rgb("#d99f62"), pale = rgb("#efc78e");
  for (const [cx, cz, turn, k] of [[-395, -96, 0.3, 1], [-60, 420, 1.7, 0.8]] as const) {
    const y = hillHeight(cx, cz) - 4;
    g.in(cx, y, cz, turn, () => {
      g.s = S.stone;
      const n = 13;
      let px = 0, pz = 0;
      for (let i = 0; i <= n; i++) {
        const x = Math.cos(1.6) * 22 + Math.sin(i * 0.8) * 9, z = -96 + i * 15;
        const h = 15 + Math.sin(i * 1.9) * 3;
        if (i > 0) {
          const len = Math.hypot(x - px, z - pz);
          g.in((x + px) / 2, 0, (z + pz) / 2, Math.atan2(x - px, z - pz), () => {
            g.box(0, -12, 0, 4, h + 12, len, stone);
            for (let q = 0; q < 7; q++) g.box(1.4, h, -len / 2 + (q + 0.5) * (len / 7), 1, 1.8, len / 11, pale);
          });
        }
        g.cyl(x, -14, z, 5.6, 4.6, h + 18, 12, stone);
        g.cyl(x, h + 4, z, 5.4, 5.4, 1.4, 12, pale);
        if (i % 3 === 1) chhatri(g, x, h + 5.4, z, 3.2, pale, stone, 10);
        px = x;
        pz = z;
      }
      // The palace behind the wall.
      for (const [x, z, w, h, d] of [[-14, -8, 24, 34, 34], [-20, 34, 20, 27, 26], [-18, -48, 20, 25, 28], [-26, 8, 16, 44, 16]] as const) {
        g.box(x, -8, z, w, h + 8, d, pale);
        g.box(x, h, z, w + 2, 1.4, d + 2, stone);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) chhatri(g, x + (a * w) / 2.3, h + 1.4, z + (b * d) / 2.3, 2.6, pale, stone, 9);
        g.lathe(x, h + 1.4, z, [[6, 0], [6.6, 2], [5.6, 5], [3, 8], [0.4, 10], [0.001, 12]], 14, pale);
      }
    }, k);
  }
  g.s = S.grass;
}

/** A white palace that seems to float on the lake. */
function lakePalace(g: Geo) {
  const white = rgb("#fff3df"), shadowed = rgb("#ead3b4");
  g.in(372, WATER_LEVEL, -30, 0, () => {
    g.s = S.stone;
    g.box(0, -1, 0, 46, 2.4, 92, shadowed);
    for (const [x, z, w, h, d] of [[2, 0, 34, 9, 76], [6, 0, 24, 15, 40], [8, 0, 14, 21, 18], [2, -32, 22, 13, 12], [2, 32, 22, 13, 12]] as const) {
      g.box(x, 1.4, z, w, h, d, white);
      g.box(x, 1.4 + h, z, w + 1.4, 0.8, d + 1.4, shadowed);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) chhatri(g, x + a * (w / 2 - 1.6), 2.2 + h, z + b * (d / 2 - 1.6), 1.7, white, white, 10);
    }
    g.lathe(8, 23.2, 0, [[4.4, 0], [5, 1.6], [4.3, 4], [2.4, 6.4], [0.4, 7.8], [0.001, 9.4]], 16, white);
    g.as(glass(0.9), () => {
      for (let k = 0; k < 24; k++) g.in(-15.05, 0, -34 + k * 3, -Math.PI / 2, () => {
        g.panel(-0.8, 0.8, 3, 6.4, 0, rgb("#3a4c58"));
        g.panel(-0.7, 0.7, 7.4, 9.2, 0, rgb("#3a4c58"));
      });
    });
    for (let k = 0; k < 14; k++) g.blob(-14 + (k % 2) * 3, 3.4, -44 + k * 6.6, 2.2, 2.6, 2.2, rgb("#5d8f3c"), { wob: 0.3, seed: k, fine: true });
  });
}

function boat(color: string, roof: boolean): Geo {
  const g = new Geo();
  const c = rgb(color), wood = rgb("#8a5a35"), cream = rgb("#fbf4e4");
  g.s = S.paint;
  const sec = (z: number, w: number, y: number): P3[] => [[w, y, z], [w * 0.94, y - 0.2, z], [w * 0.7, y - 0.62, z], [w * 0.3, -0.32, z], [-w * 0.3, -0.32, z], [-w * 0.7, y - 0.62, z], [-w * 0.94, y - 0.2, z], [-w, y, z]];
  g.shell([sec(-3.3, 0.06, 1.15), sec(-2.5, 0.55, 0.82), sec(-1.2, 0.98, 0.62), sec(0, 1.1, 0.58), sec(1.2, 0.98, 0.62), sec(2.5, 0.55, 0.82), sec(3.3, 0.06, 1.15)].map((r) => r.reverse()), (_, k) => (k === 0 || k === 7 ? cream : k === 1 || k === 6 ? c : shade(c, 0.8)), 0.6);
  g.s = S.wood;
  for (const z of [-1.4, 0.1, 1.5]) g.rbox(0, 0.36, z, 1.8, 0.09, 0.42, 0.03, wood);
  if (roof) {
    for (const [x, z] of [[-0.8, -1.1], [0.8, -1.1], [-0.8, 1.1], [0.8, 1.1]] as const) g.tube([[x, 0.4, z], [x, 1.95, z]], 0.035, 6, wood);
    g.s = S.cloth;
    const n = 9;
    g.shell(Array.from({ length: 2 }, (_, r): P3[] => Array.from({ length: n + 1 }, (_, k) => {
      const u = (k / n) * 2 - 1;
      return [u * 1.05, 1.95 + 0.42 * (1 - u * u), r ? -1.35 : 1.35];
    })), (_, k) => (k % 2 ? c : cream), 0.6);
  }
  return g;
}

function kite(a: string, b: string): Geo {
  const g = new Geo();
  g.s = S.cloth;
  const A = rgb(a), B = rgb(b);
  g.in(0, 0, 0, 0, () => {
    g.tri([0, 1.1, 0], [-0.95, 0.1, 0.1], [0, 0.1, 0], A, true);
    g.tri([0, 1.1, 0], [0, 0.1, 0], [0.95, 0.1, 0.1], B, true);
    g.tri([0, -1, 0], [0, 0.1, 0], [-0.95, 0.1, 0.1], B, true);
    g.tri([0, -1, 0], [0.95, 0.1, 0.1], [0, 0.1, 0], A, true);
    for (let k = 0; k < 7; k++) g.tri([Math.sin(k) * 0.14, -1 - k * 0.42, 0], [-0.14 + Math.sin(k + 1) * 0.14, -1.42 - k * 0.42, 0.05], [0.14 + Math.sin(k + 1) * 0.14, -1.42 - k * 0.42, -0.05], k % 2 ? A : B, true);
  }, 1.9);
  return g;
}
