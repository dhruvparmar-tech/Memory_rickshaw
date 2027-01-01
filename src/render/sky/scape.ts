/** The wide world under the sky roads: plains with towns, long roads and a river, mountains all around, and clouds between you and them. */
import { Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type MeshStandardMaterial, type Texture } from "three";
import { hillHeight } from "../../sim/hills";
import { Rng } from "../../sim/rng";
import { Geo, glass, mix, rgb, S, type P3, type RGB } from "../geo";
import { SKY } from "../sky";
import { U } from "../surfaces";

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const RIM = 785;
/** The land beyond the hills: down to a plain, then up into the mountains. */
function landHeight(x: number, z: number): number {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), k = RIM / r;
  const hill = hillHeight(x * k, z * k) * (1 - smooth(RIM, 1250, r));
  const wavy = (0.5 + 0.5 * Math.sin(a * 9 + r * 0.004)) * 10 * smooth(1000, 1500, r);
  const ridge = Math.abs(Math.sin(a * 13 + Math.sin(r * 0.0021) * 1.7)) * 0.5 + Math.abs(Math.sin(a * 29 + r * 0.0032)) * 0.28 + Math.abs(Math.sin(a * 61 - r * 0.006)) * 0.14;
  const tall = 0.55 + 0.45 * Math.sin(a * 3 + 0.6);
  return hill - 4 + wavy + smooth(1900, 3300, r) * (130 + 620 * (1 - ridge) * tall) * (1 - 0.35 * smooth(3500, 5200, r));
}

export function buildScape(mats: { plain: MeshStandardMaterial; tint: MeshStandardMaterial }, dot: Texture, low: boolean): { group: Group; clouds: Mesh } {
  const group = new Group(), rng = new Rng(21);
  const land = new Geo(), seg = low ? 120 : 220, rings = low ? 22 : 40;
  const rows: P3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const r = RIM + (i / rings) ** 1.35 * 4700;
    rows.push(Array.from({ length: seg + 1 }, (_, k): P3 => {
      const a = (k / seg) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      return [x, landHeight(x, z), z];
    }));
  }
  const dry = rgb("#b39a5f"), green = rgb("#6c8b45"), field = rgb("#c9a94e"), rock = rgb("#86736a"), snow = rgb("#eef2fb");
  // Plain paint: a pattern would repeat itself over such a distance.
  land.s = S.matte;
  land.skin(rows, (r, k) => {
    const [x, y, z] = rows[r]![k]!, n = Math.max(0, Math.min(1, Math.sin(x * 0.011) * Math.cos(z * 0.013) * 0.4 + 0.5 + Math.sin(k * 12.9 + r * 78.2) * 0.16));
    const plain = mix(mix(green, dry, n), field, Math.max(0, Math.sin(x * 0.021 + z * 0.008)) * 0.55);
    return mix(mix(plain, rock, smooth(90, 260, y)), snow, smooth(330, 460, y + Math.sin(k * 1.7) * 40));
  });

  // Long roads from the city to the mountains, and a river.
  const stripe = (path: [number, number][], w: number, c: RGB, up: number) => {
    const line: P3[] = [];
    for (let i = 0; i < path.length - 1; i++) for (let q = 0; q < 24; q++) {
      const t = q / 24, p0 = path[Math.max(0, i - 1)]!, p1 = path[i]!, p2 = path[i + 1]!, p3 = path[Math.min(path.length - 1, i + 2)]!;
      const at = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
      const x = at(0), z = at(1);
      line.push([x, landHeight(x, z) + up, z]);
    }
    land.skin(line.map((p, i): P3[] => {
      const b = line[Math.min(line.length - 1, i + 1)]!, a = line[Math.max(0, i - 1)]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = ((b[2] - a[2]) / l) * w, nz = (-(b[0] - a[0]) / l) * w;
      return [[p[0] - nx, p[1], p[2] - nz], [p[0], p[1] + 0.5, p[2]], [p[0] + nx, p[1], p[2] + nz]];
    }), () => c);
  };
  land.s = S.matte;
  for (const [a, b] of [[2.6, 2.2], [3.5, 3.9], [4.6, 4.3], [1.3, 1.7]] as const) stripe([[Math.cos(a) * 800, Math.sin(a) * 800], [Math.cos(a) * 1150, Math.sin(a) * 1150], [Math.cos((a + b) / 2) * 1600, Math.sin((a + b) / 2) * 1600], [Math.cos(b) * 2200, Math.sin(b) * 2200]], 7, rgb("#8b8378"), 4);
  land.s = [3, 30, 120, 0];
  stripe([[-2100, 500], [-1650, 260], [-1300, 620], [-1000, 1050], [-420, 1250], [150, 1120], [700, 1420], [1300, 1250], [2100, 1500]], 26, rgb("#3f8f9e"), 5);
  const ground = new Mesh(land.build(), mats.plain);
  ground.frustumCulled = false;
  group.add(ground);

  const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), K = new Vector3(), up = new Vector3(0, 1, 0), tone = new Color();
  const scatter = (g: Geo, mat: MeshStandardMaterial, list: { x: number; y: number; z: number; rot: number; w: number; h: number; c: string }[]) => {
    const m = new InstancedMesh(g.build(), mat, list.length);
    list.forEach((q, i) => {
      m.setMatrixAt(i, M.compose(P.set(q.x, q.y, q.z), Q.setFromAxisAngle(up, q.rot), K.set(q.w, q.h, q.w)));
      m.setColorAt(i, tone.set(q.c));
    });
    m.frustumCulled = false;
    group.add(m);
  };
  // Towns on the plain and villages on the hills.
  const house = new Geo(), grey: RGB = [0.82, 0.82, 0.82];
  house.s = S.plaster;
  house.box(0, -1, 0, 1, 2, 1, grey, { ao: 0.75 });
  house.box(0, 1, 0, 1.06, 0.06, 1.06, rgb("#a2543a"));
  house.as(glass(0.9), () => {
    for (let k = 0; k < 4; k++) house.in(0, 0, 0, (k * Math.PI) / 2, () => {
      for (const y of [0.18, 0.6]) for (const x of [-0.27, 0.27]) house.panel(x - 0.12, x + 0.12, y, y + 0.22, 0.505, rgb("#3a4c58"));
    });
  });
  const walls = ["#e5a93c", "#e2887c", "#7fb79a", "#5e97c9", "#ecd9ae", "#cf6f4a", "#b18bbf", "#d9e0cf", "#f6eedb"];
  const homes: Parameters<typeof scatter>[2] = [];
  for (let t = 0; t < 16; t++) {
    const a = t * 0.3927 + rng.range(-0.1, 0.1), r = t % 2 ? rng.range(1060, 1250) : rng.range(1450, 1850), cx = Math.cos(a) * r, cz = Math.sin(a) * r, size = rng.range(90, 190);
    for (let i = 0; i < (low ? 26 : 80); i++) {
      // Streets: houses stand in rows.
      const x = cx + Math.round(rng.range(-1, 1) * size / 24) * 24 + rng.range(-3, 3), z = cz + Math.round(rng.range(-1, 1) * size / 24) * 24 + rng.range(-3, 3), d = Math.hypot(x - cx, z - cz) / size;
      homes.push({ x, y: landHeight(x, z), z, rot: Math.round(rng.range(0, 4)) * 1.5708 + a, w: rng.range(12, 19), h: rng.range(7, 14) + Math.max(0, 1 - d * 1.5) * rng.range(8, 40), c: rng.pick(walls) });
    }
  }
  for (let i = 0; i < (low ? 90 : 300); i++) {
    const a = rng.range(0, 6.283), r = rng.range(300, 560), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (x > 120) continue;
    homes.push({ x, y: hillHeight(x, z) - 0.5, z, rot: a, w: rng.range(6, 11), h: rng.range(5, 9), c: rng.pick(walls) });
  }
  scatter(house, mats.tint, homes);
  const tree = new Geo();
  tree.s = S.leaf;
  tree.blob(0, 0.75, 0, 0.62, 0.72, 0.62, [0.75, 0.75, 0.75], { wob: 0.35, fine: true, seed: 3, dark: 0.45 });
  const trees: Parameters<typeof scatter>[2] = [], leaf = ["#5d8f3c", "#4c8240", "#7aa044", "#3f7a48"];
  for (let i = 0; i < (low ? 500 : 1900); i++) {
    const a = rng.range(0, 6.283), far = rng.chance(0.35), r = far ? rng.range(1000, 1900) : rng.range(285, 780), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (x > 190 && r < 800) continue;
    trees.push({ x, y: (far ? landHeight(x, z) : hillHeight(x, z)) - 1, z, rot: a * 7, w: rng.range(7, 15), h: rng.range(7, 13), c: rng.pick(leaf) });
  }
  scatter(tree, mats.tint, trees);

  const clouds = buildClouds(dot, low);
  group.add(clouds);
  return { group, clouds };
}

/** Soft clouds made of round pictures that always face you. */
function buildClouds(dot: Texture, low: boolean): Mesh {
  const rng = new Rng(5), at: number[] = [], look: number[] = [];
  const heap = (x: number, y: number, z: number, w: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.283), d = Math.sqrt(rng.range(0, 1)), h = (1 - d * d) * rng.range(0, 0.42);
      at.push(x + Math.cos(a) * d * w, y + h * w, z + Math.sin(a) * d * w * 0.7);
      look.push(w * rng.range(0.55, 0.9) * (1 - d * 0.35), 0.25 + h * 1.9, rng.range(0, 6.283));
    }
  };
  // A ring of low clouds around the city keeps its middle free, so you see how high you are.
  for (let i = 0; i < (low ? 16 : 34); i++) {
    const a = (i / (low ? 16 : 34)) * 6.283 + rng.range(-0.1, 0.1), r = rng.range(330, 950);
    heap(Math.cos(a) * r, rng.range(95, 165), Math.sin(a) * r, rng.range(45, 95), low ? 7 : 13);
  }
  for (let i = 0; i < (low ? 8 : 20); i++) {
    const a = rng.range(0, 6.283), r = rng.range(900, 2400);
    heap(Math.cos(a) * r, rng.range(260, 520), Math.sin(a) * r, rng.range(110, 230), low ? 7 : 13);
  }
  const g = new InstancedBufferGeometry(), q = new PlaneGeometry(1, 1);
  g.index = q.index;
  g.setAttribute("position", q.getAttribute("position"));
  g.setAttribute("uv", q.getAttribute("uv"));
  g.setAttribute("at", new InstancedBufferAttribute(new Float32Array(at), 3));
  g.setAttribute("look", new InstancedBufferAttribute(new Float32Array(look), 3));
  const m = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...SKY, uTime: U.uTime, uSunDir: U.uSunDir, uFogColor: U.uFogColor, uDetail: U.uDetail, dot: { value: dot } },
    vertexShader: /* glsl */ `
      attribute vec3 at, look; varying vec2 u; varying float vUp, vNear, vFar, vSeed; uniform float uTime;
      void main(){
        vec3 c = at; c.x += sin(uTime * 0.02 + at.z * 0.01) * 14.0;
        vec4 v = viewMatrix * vec4(c, 1.0); float s = sin(look.z), k = cos(look.z);
        vec2 p = mat2(k, s, -s, k) * position.xy; v.xy += p * look.x * 2.2 * vec2(1.0, 0.8);
        u = uv; vSeed = look.z; vUp = look.y; vNear = smoothstep(look.x * 0.4, look.x * 2.4, -v.z); vFar = clamp(-v.z / 3200.0, 0.0, 1.0);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 u; varying float vUp, vNear, vFar, vSeed; uniform sampler2D dot, uDetail; uniform float uTime; uniform vec3 cloud, cloudShade, glow, uFogColor; uniform float sunPower;
      void main(){
        // Torn edges, so nobody sees the round pictures it is made of.
        vec2 q = u * 0.34 + vSeed * 0.7 + uTime * 0.0012; float n = texture2D(uDetail, q * 0.4).g * 0.62 + texture2D(uDetail, q * 1.3).g * 0.38;
        float a = texture2D(dot, u).a; a = smoothstep(0.1, 0.62, a + (n - 0.5) * 1.25 * (1.0 - a)) * 0.62 * vNear * smoothstep(0.0, 0.12, a);
        if (a < 0.004) discard;
        vec3 c = mix(cloudShade, cloud, clamp(vUp + (u.y - 0.5) * 0.7 + (n - 0.5) * 0.9, 0.0, 1.0)) * 0.92 + glow * 0.05;
        gl_FragColor = vec4(mix(c, uFogColor, vFar * 0.55), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 7;
  return m;
}
