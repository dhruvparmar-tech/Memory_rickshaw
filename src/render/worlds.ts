/** What exists only inside the newer memories: Holi, the snow pass, the arcade, the elephant road, the film and the moon. */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, NormalBlending, Object3D, PlaneGeometry, Points, ShaderMaterial, SphereGeometry, Vector3, type Texture,
} from "three";
import { CHOWK, HALF_X, HALF_Z, LAKE_X, ROAD_X, ROAD_Z } from "../sim/plan";
import { MOON_PADS, STORIES } from "../sim/rides";
import { Rng } from "../sim/rng";
import { Geo, glow, rgb, S, shade, type P3, type RGB } from "./geo";
import type { Memories } from "./memories";
import { inMemory } from "./movers";
import { surface, U, WORLD } from "./surfaces";
import { elephant, rocket } from "./vehicles";

const OBJ = new Object3D();
const COL = new Color();
const N: RGB = [0.92, 0.92, 0.92];
const CREAM = rgb("#fff6e2"), GOLD = rgb("#ffc93a"), RED = rgb("#e8323c"), DARK = rgb("#26222b");
export const GULAL = ["#ff2a6d", "#ff9a1c", "#14b8d4", "#7ac31a", "#9b30d9", "#ffd21f"] as const;
/** Where Doctor Meera's rocket stands, in Rani Bagh. It is solid. */
export const ROCKET = { x: -164, z: 105, r: 1.8 } as const;

export function addWorlds(m: Memories, dot: Texture) {
  holi(m, dot);
  snow(m, dot);
  arcade(m);
  jungle(m, dot);
  cinema(m);
  moon(m);
}

/* ------------------------------------------------------------------ helpers */

/** Places on the footpath in front of the houses: x, z and the way the house looks. */
function fronts(m: Memories, seed: number, share: number, out: number): [number, number, number][] {
  const r = new Rng(seed);
  const list: [number, number, number][] = [];
  for (const b of m.plan.buildings) {
    if (!r.chance(share * (m.low ? 0.6 : 1))) continue;
    const u = r.range(0.1, 0.9), x = b.x0 + (b.x1 - b.x0) * u, z = b.z0 + (b.z1 - b.z0) * u;
    list.push(b.front === "n" ? [x, b.z0 - out, Math.PI] : b.front === "s" ? [x, b.z1 + out, 0] : b.front === "w" ? [b.x0 - out, z, -Math.PI / 2] : [b.x1 + out, z, Math.PI / 2]);
  }
  return list;
}
/** The roof of the house nearest to a point, and the direction from there to the big square. */
function roof(m: Memories, x: number, z: number): [number, number, number, number] {
  let best = m.plan.buildings[0]!, near = 1e9;
  for (const b of m.plan.buildings) {
    const d = Math.hypot((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z);
    if (d < near) [best, near] = [b, d];
  }
  const cx = (best.x0 + best.x1) / 2, cz = (best.z0 + best.z1) / 2;
  return [cx, best.height + 0.6, cz, Math.atan2(CHOWK.x - cx, CHOWK.z - cz)];
}
function stand(m: Memories, g: Geo, spots: readonly (readonly [number, number, number])[], to: Group, o: { size?: [number, number]; colors?: readonly string[]; sway?: number; cast?: boolean; y?: number } = {}) {
  if (!spots.length) return;
  const r = new Rng(spots.length + 7);
  const mesh = m.copies(g, spots.length, to, { sway: o.sway, tint: !!o.colors }, o.cast ?? false);
  spots.forEach(([x, z, turn], i) => {
    OBJ.position.set(x, o.y ?? 0.1, z);
    OBJ.rotation.set(0, turn, 0);
    OBJ.scale.setScalar(o.size ? r.range(...o.size) : 1);
    OBJ.updateMatrix();
    mesh.setMatrixAt(i, OBJ.matrix);
    if (o.colors) mesh.setColorAt(i, COL.set(o.colors[i % o.colors.length]!));
  });
}
/** Snow, powder or fireflies that fill the air around the camera, moved by the graphics card. */
function drift(m: Memories, dot: Texture, to: Group, o: { n: number; colors: readonly string[]; size: number; fall: number; wind: number; shine?: number; high?: number; alpha?: number }) {
  const n = m.low ? Math.round(o.n * 0.35) : o.n, r = new Rng(n);
  const pos = new Float32Array(n * 3), tone = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set([r.next(), r.next(), r.next()], i * 3);
    const c = rgb(r.pick(o.colors), o.shine ?? 1);
    tone.set([c[0], c[1], c[2]], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("tone", new BufferAttribute(tone, 3));
  const high = (o.high ?? 26).toFixed(1);
  const p = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: o.shine ? AdditiveBlending : NormalBlending,
    uniforms: { dot: { value: dot }, scale: m.pointScale, uWipe: U.uWipe, uTime: U.uTime, uSide: m.leaving },
    vertexShader: `attribute vec3 tone; varying vec4 c; uniform float scale, uTime, uSide; uniform vec4 uWipe;
      void main(){ vec3 box = vec3(56.0, ${high}, 56.0); float k = fract(position.x * 91.7 + position.y * 37.1);
        vec3 p = position * box; p.y -= uTime * ${o.fall.toFixed(2)} * (0.6 + 0.8 * k); p.x += uTime * ${o.wind.toFixed(2)} + sin(uTime * (0.5 + k) + k * 40.0) * 1.1; p.z += cos(uTime * (0.4 + k * 0.7) + k * 70.0) * 1.1;
        vec3 at = vec3(cameraPosition.x, 0.0, cameraPosition.z) - vec3(box.x, 0.0, box.z) * 0.5; p = mod(p - at, box) + at;
        float d = distance(p.xz, uWipe.xy) - uWipe.z; float on = uSide > 1.5 ? 1.0 : smoothstep(0.0, -8.0, uSide > 0.5 ? -d : d);
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float s = ${o.size.toFixed(3)} * (0.5 + k) * scale / max(0.4, -v.z);
        gl_PointSize = on < 0.01 ? 0.0 : clamp(s, 1.5, 34.0); float blink = ${o.shine ? "0.35 + 0.65 * max(0.0, sin(uTime * (1.0 + k * 2.0) + k * 60.0))" : "1.0"};
        c = vec4(tone * blink, on * ${(o.alpha ?? 0.85).toFixed(2)} * smoothstep(0.6, 2.5, -v.z) * smoothstep(30.0, 20.0, -v.z) * min(1.0, s / 1.5)); }`,
    fragmentShader: `varying vec4 c; uniform sampler2D dot; void main(){ float a = texture2D(dot, gl_PointCoord).a * c.a; if (a < 0.01) discard; gl_FragColor = vec4(c.rgb${o.shine ? " * a" : ""}, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  p.frustumCulled = false;
  p.renderOrder = 12;
  to.add(p);
}
/** Strings across the big roads: calls you with both ends of each one. */
function across(gap: number, draw: (a: P3, b: P3, i: number) => void) {
  let i = 0;
  const clear = (v: number, list: readonly number[], half: readonly number[]) => list.every((q, k) => Math.abs(q - v) > half[k]! + 3);
  for (const k of [1, 2, 3, 4]) for (let z = -178; z < 186; z += gap) if (clear(z, ROAD_Z, HALF_Z)) draw([ROAD_X[k]! - HALF_X[k]! - 0.8, 6.8, z], [ROAD_X[k]! + HALF_X[k]! + 0.8, 6.8, z], i++);
  for (const k of [1, 2, 4]) for (let x = -186; x < 180; x += gap) if (clear(x, ROAD_X, HALF_X)) draw([x, 6.8, ROAD_Z[k]! - HALF_Z[k]! - 0.8], [x, 6.8, ROAD_Z[k]! + HALF_Z[k]! + 0.8], i++);
}
const poles = (m: Memories) => m.plan.decor.filter((d) => d.kind === "pole");

/* ------------------------------------------------------------------ 5: Holi */

function holi(m: Memories, dot: Texture) {
  const to = m.part(WORLD.holi);
  // Heaps of powder on brass plates, in front of the houses.
  const heap = new Geo();
  heap.as(S.brass, () => heap.lathe(0, 0, 0, [[0.2, 0], [0.62, 0.06], [0.7, 0.16], [0.6, 0.12]], 18, GOLD));
  heap.as(S.cloth, () => heap.lathe(0, 0.1, 0, [[0.58, 0], [0.42, 0.2], [0.2, 0.5], [0.001, 0.68]], 16, (r, k) => shade(N, 0.86 + ((r + k) % 2) * 0.14)));
  const at = fronts(m, 71, 1, 0.9);
  stand(m, heap, at.flatMap(([x, z, t]) => [0, 1, 2].map((k): [number, number, number] => [x + Math.cos(t) * (k - 1) * 1.45, z - Math.sin(t) * (k - 1) * 1.45, t])), to, { colors: GULAL, size: [0.8, 1.15] });
  // Garlands with paper flowers over the roads.
  const g = new Geo();
  across(m.low ? 44 : 27, (a, b, i) => g.thing((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2, 0, () => {
    const n = 14, dx = (b[0] - a[0]) / 2, dz = (b[2] - a[2]) / 2;
    const p = (k: number): P3 => [dx * (k / n * 2 - 1), -Math.sin((k / n) * Math.PI) * 1.3, dz * (k / n * 2 - 1)];
    g.s = S.cloth;
    g.tube(Array.from({ length: n + 1 }, (_, k) => p(k)), 0.03, 4, CREAM);
    for (let k = 1; k < n; k++) {
      const q = p(k);
      g.blob(q[0], q[1] - 0.12, q[2], 0.27, 0.2, 0.27, rgb(GULAL[(k + i) % 6]!), { wob: 0.5, seed: k, dark: 0.8, fine: true });
    }
  }));
  m.grown(g, to);
  drift(m, dot, to, { n: 520, colors: GULAL, size: 0.13, fall: 0.5, wind: 0.8, alpha: 0.8 });

  // A rainbow opposite the sun. It appears together with the colours.
  const arc = new Mesh(new PlaneGeometry(2, 1), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { k: U.uPaint, on: { value: 0 } },
    vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 u; uniform float k, on; void main(){ float r = length(vec2(u.x * 2.0 - 1.0, u.y)); float t = (r - 0.8) / 0.17; if (t < 0.0 || t > 1.0) discard;
      vec3 c = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + (1.0 - t) * 0.8)); gl_FragColor = vec4(c, sin(t * 3.1416) * 0.62 * k * on * smoothstep(0.02, 0.3, u.y)); }`,
  }));
  arc.scale.set(300, 260, 1);
  arc.frustumCulled = false;
  arc.renderOrder = 11;
  to.add(arc);
  let puff = 0;
  const leaving = m.leaving;
  m.moving.push((_, dt, p) => {
    if (!to.visible) return;
    (arc.material as ShaderMaterial).uniforms.k = leaving.value === 1 ? U.uPaintFrom : U.uPaint;
    arc.position.set(p.x + 300, -20, p.z - 290);
    arc.rotation.y = -Math.PI / 4;
    (arc.material as ShaderMaterial).uniforms.on!.value = inMemory(p.x + 90, p.z - 90) ? 1 : 0;
    // People on the roofs throw powder at each other.
    if ((puff -= dt) > 0) return;
    puff = m.low ? 1.1 : 0.45;
    const a = p.heading + m.rng.range(-0.9, 0.9), d = m.rng.range(22, 70), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
    if (inMemory(x, z)) powder(m, x, m.rng.range(7, 13), z, m.rng.pick(GULAL), 7, 3.4);
  });
}
/** A soft cloud of colour powder. */
export function powder(m: Pick<Memories, "smoke">, x: number, y: number, z: number, color: string, n: number, size: number) {
  const r = (k: number) => (Math.random() - 0.5) * k;
  for (let i = 0; i < n; i++) m.smoke.emit(x + r(size), y + r(size * 0.6), z + r(size), { vx: r(size * 1.6), vy: 0.8 + Math.random() * size * 0.5, vz: r(size * 1.6), size: size * 0.55, life: 1.5 + Math.random() * 0.8, grow: 1.4, drag: 1.4, fall: 0.6, color, alpha: 0.5 });
}

/* ---------------------------------------------------------- 6: the snow pass */

function snow(m: Memories, dot: Texture) {
  const to = m.part(WORLD.snow);
  const pine = new Geo();
  pine.as(S.wood, () => pine.cyl(0, 0, 0, 0.16, 0.1, 1, 8, rgb("#5a3a26")));
  pine.s = S.cloth;
  for (let k = 0; k < 5; k++) {
    const y = 0.6 + k * 0.72, r = 1.22 - k * 0.21;
    pine.lathe(0, y, 0, [[r * 0.4, 0.08], [r, 0], [r * 0.62, 0.42], [r * 0.2, 1.02]], 12, (q, i) => (q === 2 && i % 2 ? rgb("#e9f1fb") : q > 1 ? rgb("#dfeaf7") : rgb("#1f5a45")), 1, 1);
  }
  stand(m, pine, fronts(m, 81, 0.5, 1.0), to, { size: [0.75, 1.35], cast: true });
  const man = new Geo();
  man.s = S.cloth;
  const white = rgb("#f3f7ff");
  man.ball(0, 0.5, 0, 0.58, 0.54, 0.58, white, 14);
  man.ball(0, 1.24, 0, 0.42, 0.4, 0.42, white, 12);
  man.ball(0, 1.82, 0, 0.3, 0.3, 0.3, white, 12);
  man.tube([[0, 1.82, 0.26], [0, 1.8, 0.62]], [0.06, 0.012], 7, rgb("#ff7a1c"));
  for (const s of [-1, 1]) {
    man.ball(s * 0.11, 1.9, 0.26, 0.035, 0.04, 0.03, DARK, 6);
    man.tube([[s * 0.36, 1.32, 0], [s * 0.85, 1.6, 0.1]], 0.03, 5, rgb("#5a3a26"));
  }
  man.lathe(0, 1.52, 0, [[0.28, 0], [0.32, 0.06], [0.27, 0.13]], 14, RED);
  man.ball(0, 2.02, -0.02, 0.31, 0.24, 0.31, RED, 12, 0.45);
  man.ball(0, 2.28, 0, 0.09, 0.09, 0.09, white, 8);
  stand(m, man, fronts(m, 87, 0.22, 1.1), to, { size: [0.8, 1.05], cast: true });
  // Prayer flags over the roads: blue, white, red, green, yellow.
  const g = new Geo();
  across(m.low ? 34 : 17, (a, b) => g.thing((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2, 0, () => flags(g, [(a[0] - b[0]) / 2, 0, (a[2] - b[2]) / 2], [(b[0] - a[0]) / 2, 0, (b[2] - a[2]) / 2], 1.4)));
  m.grown(g, to);
  drift(m, dot, to, { n: 2600, colors: ["#ffffff", "#eaf2ff"], size: 0.1, fall: 2.6, wind: 1.5, alpha: 0.9 });
}
/** Prayer flags on a string between two points. */
export function flags(g: Geo, a: P3, b: P3, sag: number) {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.round(len / 0.85));
  const p = (k: number): P3 => [a[0] + (b[0] - a[0]) * (k / n), a[1] + (b[1] - a[1]) * (k / n) - Math.sin((k / n) * Math.PI) * sag, a[2] + (b[2] - a[2]) * (k / n)];
  g.s = S.cloth;
  g.tube(Array.from({ length: n + 1 }, (_, k) => p(k)), 0.018, 4, CREAM);
  const colors = ["#2b6cd8", "#fbf8f0", "#e0263a", "#1f9a55", "#ffd021"];
  for (let k = 0; k < n; k++) {
    const u = p(k + 0.1), v = p(k + 0.9), w = Math.sin(k * 1.9) * 0.16, c = rgb(colors[k % 5]!);
    const ox = (-(b[2] - a[2]) / len) * w, oz = ((b[0] - a[0]) / len) * w;
    g.sheet([u[0] + ox, u[1] - 0.72, u[2] + oz], [v[0] + ox, v[1] - 0.72, v[2] + oz], v, u, c);
  }
}

/* ------------------------------------------------------------- 7: the arcade */

function arcade(m: Memories) {
  const to = m.part(WORLD.arcade);
  const neon = ["#ff2f9a", "#22d3ff", "#ffd21f", "#5dff7a", "#a05cff"];
  // Light columns around the electricity poles.
  const pylon = new Geo();
  for (let k = 0; k < 7; k++) pylon.as(k % 2 ? S.paint : glow(0.13), () => pylon.box(0, 0.1 + k * 1.15, 0, 0.62 - k * 0.03, k % 2 ? 0.9 : 1.05, 0.62 - k * 0.03, k % 2 ? DARK : N));
  stand(m, pylon, poles(m).map((d) => [d.x, d.z, 0]), to, { colors: neon });

  // Gates that show the way through every coin.
  const g = new Geo();
  for (const [i, q] of STORIES.zoya.pieces.entries()) {
    const along = ROAD_X.some((x) => Math.abs(x - q.x) < 1);
    const c = rgb(neon[i % 2]!), half = 3.7;
    g.thing(q.x, 0, q.z, along ? 0 : Math.PI / 2, () => {
      g.as(glow(0.2), () => {
        for (const s of [-1, 1]) for (let y = 0; y < 9; y++) g.box(s * half, y * 0.5, 0, 0.42, 0.42, 0.42, y % 2 ? CREAM : c);
        for (let x = -7; x <= 7; x++) g.box(x * 0.5, 4.5 + (Math.abs(x) < 5 ? 0.5 : 0), 0, 0.42, 0.42, 0.42, x % 2 ? CREAM : c);
      });
      // Arrows on the road, before and after the gate.
      g.as(glow(0.12), () => {
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (const w of [-1, 1]) {
          const z = s * (3 + k * 2.2), up: [P3, P3, P3, P3] = [[0, 0.05, z - 0.5], [w * 1.3, 0.05, z + 0.5], [w * 1.3, 0.05, z + 1.0], [0, 0.05, z]];
          if (w < 0) g.quad(...up, GOLD);
          else g.quad(up[3], up[2], up[1], up[0], GOLD);
        }
      });
    });
  }
  // Huge pixel cats sit on the roofs around the square and look down at you.
  [[-62, 12], [62, -30], [20, -62], [-20, 66], [62, 66], [122, -40], [-122, -100], [122, 100], [-62, -66]].forEach(([x, z], i) => {
    const [cx, y, cz, turn] = roof(m, x!, z!);
    const c = rgb(neon[i % 5]!);
    g.thing(cx, y, cz, turn, () => {
      const rows = ["#......#", "##....##", "########", "#o####o#", "###oo###", ".######."];
      g.as(glow(0.09), () => rows.forEach((row, r) => [...row].forEach((ch, k) => ch === "#" && g.box((k - 3.5) * 1.05, (5 - r) * 1.05, 0, 1, 1, 1.4, c))));
    });
  });
  m.grown(g, to);

  // Hearts and coins fall slowly from the top of the screen.
  const heart = new Geo();
  heart.s = glow(0.14);
  [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."].forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && heart.box((x - 3) * 0.3, (2.5 - y) * 0.3, 0, 0.28, 0.28, 0.34, N)));
  const n = m.low ? 20 : 60, r = new Rng(17);
  const mesh = m.copies(heart, n, to, { role: "both" }, false);
  const at = Array.from({ length: n }, (_, i) => {
    mesh.setColorAt(i, COL.set(neon[i % 5]!));
    return { x: r.range(-190, 200), z: r.range(-190, 190), p: r.range(0, 50), v: r.range(1, 2.4), s: r.range(0.8, 1.8) };
  });
  m.moving.push((t) => {
    if (!to.visible) return;
    at.forEach((a, i) => {
      // Steps instead of a smooth fall, like an old screen.
      const y = 58 - (Math.floor((a.p + t * a.v) * 1.5) / 1.5) % 50;
      OBJ.position.set(a.x, y, a.z);
      OBJ.rotation.set(0, Math.floor(t * 2 + a.p) * 0.4, 0);
      OBJ.scale.setScalar(inMemory(a.x, a.z) ? a.s : 0.0001);
      OBJ.updateMatrix();
      mesh.setMatrixAt(i, OBJ.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}

/* ------------------------------------------------------- 8: the elephant road */

/** Where the mother waits, at the end of Devaki's ride. */
export const MOTHER = { x: 141, z: 130.4 } as const;

function jungle(m: Memories, dot: Texture) {
  const to = m.part(WORLD.jungle);
  const r = new Rng(83);
  // Great trees stand where the electricity poles are today.
  const tree = new Geo();
  const bark = rgb("#5b4330"), leaf = ["#2f6b2c", "#3f8433", "#58a03a", "#27592a"].map((c) => rgb(c));
  tree.as(S.wood, () => {
    tree.tube([[0, 0, 0], [0.06, 2.4, 0.05], [-0.08, 5, 0], [0.05, 8, 0.1]], [0.5, 0.36, 0.32, 0.22], 10, bark);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257;
      tree.tube([[Math.sin(a) * 1.15, -0.1, Math.cos(a) * 1.15], [Math.sin(a) * 0.45, 0.6, Math.cos(a) * 0.45], [0, 1.9, 0]], [0.1, 0.2, 0.16], 6, bark);
      tree.tube([[0, 6.4, 0], [Math.sin(a) * 1.5, 7.6, Math.cos(a) * 1.5]], [0.16, 0.08], 6, bark);
    }
  });
  tree.s = S.cloth;
  for (let k = 0; k < (m.low ? 7 : 12); k++) {
    const a = k * 2.4, q = Math.sqrt(k / 12) * 2.5;
    tree.blob(Math.sin(a) * q, 8.5 - q * 0.35 + (k % 3) * 0.35, Math.cos(a) * q, 1.35, 0.85, 1.35, leaf[k % 4]!, { wob: 0.35, seed: k, dark: 0.45, fine: true });
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.4, x = Math.sin(a) * 2, z = Math.cos(a) * 2;
    tree.tube([[x, 7.6, z], [x * 1.05, 6.4, z * 1.05], [x, 5.2 - (k % 3) * 0.5, z]], [0.035, 0.03, 0.02], 4, leaf[2]!);
  }
  stand(m, tree, poles(m).map((d, i) => [d.x, d.z, i]), to, { sway: 0.004, size: [0.92, 1.2], cast: true });

  const fern = new Geo();
  fern.s = S.cloth;
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7, c = Math.sin(a), d = Math.cos(a), h = 0.9 + (k % 3) * 0.25;
    fern.shell(Array.from({ length: 6 }, (_, i): P3[] => {
      const t = i / 5, out = t * 1.35, y = Math.sin(t * 2.2) * h, w = 0.19 * Math.sin(Math.min(1, t * 1.6 + 0.15) * 3) + 0.015;
      return [[c * out - d * w, y, d * out + c * w], [c * out + d * w, y, d * out - c * w]];
    }), (i) => shade(rgb("#4f9a35"), 0.6 + i * 0.1), 0.8);
  }
  stand(m, fern, fronts(m, 91, 1, 0.75), to, { sway: 0.05, size: [0.8, 1.5] });

  // Flowers as tall as a person.
  const flower = new Geo();
  flower.s = S.cloth;
  flower.tube([[0, 0, 0], [0.12, 0.9, 0.05], [0, 1.9, 0.1]], 0.06, 7, rgb("#3f8433"));
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * 6.283;
    flower.ball(Math.sin(a) * 0.42, 1.98 + Math.cos(k) * 0.03, 0.1 + Math.cos(a) * 0.42, 0.3, 0.09, 0.3, shade(N, k % 2 ? 1 : 0.86), 9);
  }
  flower.ball(0, 2.06, 0.1, 0.2, 0.15, 0.2, GOLD, 9);
  stand(m, flower, fronts(m, 95, 0.55, 0.95), to, { sway: 0.03, colors: ["#ff4f7a", "#ff9a1c", "#b45cff", "#ffe04a", "#ff7ac8"], size: [0.7, 1.4] });
  const shroom = new Geo();
  shroom.s = S.skin;
  for (const [x, z, h, q] of [[0, 0, 0.9, 0.55], [0.6, 0.2, 0.5, 0.34], [-0.45, 0.3, 0.38, 0.27]] as const) {
    shroom.lathe(x, 0, z, [[q * 0.3, 0], [q * 0.22, h * 0.6], [q * 0.26, h]], 10, CREAM);
    shroom.as(glow(0.03), () => shroom.lathe(x, h - 0.05, z, [[q * 0.2, 0.02], [q, 0], [q * 0.86, q * 0.4], [q * 0.4, q * 0.7], [0.001, q * 0.78]], 14, N));
    for (let k = 0; k < 5; k++) shroom.ball(x + Math.sin(k * 1.3) * q * 0.62, h + q * 0.5, z + Math.cos(k * 1.3) * q * 0.62, q * 0.12, q * 0.08, q * 0.12, CREAM, 6);
  }
  stand(m, shroom, fronts(m, 97, 0.4, 0.8), to, { colors: ["#ff5a4a", "#4ad0ff", "#ffb02e"], size: [0.8, 1.7] });

  // Vines with leaves and flowers hang over the roads.
  const g = new Geo();
  across(m.low ? 52 : 26, (a, b, i) => g.thing((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2, 0, () => {
    const dx = (b[0] - a[0]) / 2, dz = (b[2] - a[2]) / 2, k = 16;
    const p = (q: number): P3 => [dx * ((q / k) * 2 - 1), -Math.sin((q / k) * Math.PI) * 1.2 + Math.sin(q * 1.7 + i) * 0.16, dz * ((q / k) * 2 - 1)];
    g.as(S.wood, () => g.tube(Array.from({ length: k + 1 }, (_, q) => p(q)), 0.07, 5, bark));
    g.s = S.cloth;
    for (let q = 1; q < k; q++) {
      const o = p(q);
      g.blob(o[0], o[1] - 0.1, o[2], 0.36, 0.26, 0.36, leaf[(q + i) % 4]!, { wob: 0.5, seed: q, dark: 0.5, fine: true });
      if (q % 3 === 0) g.ball(o[0], o[1] - 0.36, o[2], 0.13, 0.11, 0.13, rgb(["#ff4f7a", "#ffd23f", "#b45cff"][q % 9 / 3]!), 6);
      if (q % 4 === 1) g.tube([o, [o[0], o[1] - 0.9 - (q % 3) * 0.3, o[2]]], [0.03, 0.012], 4, leaf[1]!);
    }
  }));
  m.grown(g, to);
  drift(m, dot, to, { n: 420, colors: ["#ffe27a", "#d8ff8a", "#fff6c0"], size: 0.12, fall: -0.15, wind: 0.2, shine: 2.4, high: 12 });

  // The mother of all the little ones, walking on the spot because she cannot wait.
  const mum = new Mesh(elephant(false, rgb("#c8202f")).build(), surface({ low: m.low, tint: false }));
  mum.castShadow = true;
  to.add(mum);
  // Butterflies.
  const wing = new Geo();
  wing.s = S.cloth;
  for (const s of [-1, 1]) {
    wing.sheet([0, 0, 0.2], [s * 0.42, 0.02, 0.4], [s * 0.46, 0.02, 0.05], [0, 0, -0.05], N);
    wing.sheet([0, 0, -0.02], [s * 0.36, 0.02, -0.02], [s * 0.26, 0.02, -0.34], [0, 0, -0.2], shade(N, 0.8));
  }
  const n = m.low ? 16 : 46;
  const fly = m.copies(wing, n, to, { role: "both" }, false);
  const at = Array.from({ length: n }, (_, i) => {
    fly.setColorAt(i, COL.set(["#ff8a1c", "#3fb8ff", "#ffe04a", "#ff6fae"][i % 4]!));
    return { x: r.range(-60, 60), z: r.range(-60, 60), y: r.range(1.6, 5), p: r.range(0, 9), v: r.range(0.5, 1.1) };
  });
  m.moving.push((t, _, p) => {
    if (!to.visible) return;
    mum.position.set(MOTHER.x, 0.1 + Math.abs(Math.sin(t * 2.4)) * 0.05, MOTHER.z);
    mum.rotation.set(0, -Math.PI / 2 - 0.35 + Math.sin(t * 0.7) * 0.12, Math.sin(t * 2.4) * 0.03);
    mum.scale.setScalar(inMemory(MOTHER.x, MOTHER.z) ? 1.55 : 0.0001);
    at.forEach((a, i) => {
      // They stay around you: when one is left behind, it comes back in front.
      const wrap = (v: number, c: number) => ((((v - c + 60) % 120) + 120) % 120) + c - 60;
      const x = wrap(a.x + Math.sin(t * a.v + a.p) * 5, p.x), z = wrap(a.z + Math.cos(t * a.v * 0.8 + a.p) * 5, p.z);
      OBJ.position.set(x, a.y + Math.sin(t * 2.3 + a.p) * 0.6, z);
      OBJ.rotation.set(0, t * a.v + a.p + 1.57, 0);
      const s = inMemory(x, z) ? 1.1 : 0.0001;
      OBJ.scale.set(s * (0.25 + 0.75 * Math.abs(Math.sin(t * 11 + i))), s, s);
      OBJ.updateMatrix();
      fly.setMatrixAt(i, OBJ.matrix);
    });
    fly.instanceMatrix.needsUpdate = true;
  });
}

/* --------------------------------------------------------------- 9: the film */

function cinema(m: Memories) {
  const to = m.part(WORLD.cinema);
  const g = new Geo();
  const silver = rgb("#c9ccd2"), black = rgb("#1b1a1e"), red = rgb("#c8202f");
  // Big lamps on tripods, clapperboards and cameras along the streets and on the roofs.
  const reelAt = (q: number, w: number) => {
    g.as(S.chrome, () => g.wheel(0, 0, 0, q, w, 28, black, silver));
  };
  const clapper = () => {
    g.as(S.paint, () => {
      g.rbox(0, 0.75, 0, 2, 1.3, 0.14, 0.04, black);
      g.in(0, 1.5, 0, 0, () => {
        for (let k = 0; k < 6; k++) g.quad([-1 + k / 3, k * 0.06, 0.08], [-0.67 + k / 3, 0.06 + k * 0.06, 0.08], [-0.6 + k / 3, 0.32 + k * 0.06, 0.08], [-0.93 + k / 3, 0.26 + k * 0.06, 0.08], k % 2 ? black : CREAM);
        g.quad([1, 0.36, -0.08], [-1, 0, -0.08], [-1, 0.26, -0.08], [1, 0.62, -0.08], black);
      });
      for (const y of [0.45, 0.8, 1.1]) g.box(0, y, 0.075, 1.7, 0.035, 0.01, CREAM);
      g.box(-0.2, 0.45, 0.075, 0.035, 0.68, 0.01, CREAM);
    });
  };
  const camera = () => {
    g.as(S.paint, () => {
      for (let k = 0; k < 3; k++) g.tube([[0, 1.5, 0], [Math.sin(k * 2.09) * 0.7, 0, Math.cos(k * 2.09) * 0.7]], 0.05, 6, silver);
      g.rbox(0, 1.85, 0, 0.5, 0.62, 1.0, 0.08, black);
      g.tube([[0, 1.85, 0.5], [0, 1.85, 0.85]], [0.17, 0.24], 14, silver);
    });
    for (const z of [-0.38, 0.32]) g.in(0, 2.5, z, 0, () => reelAt(0.36, 0.14));
  };
  [[-62, 12], [62, -30], [20, -62], [-20, 66], [62, 66], [122, -40], [122, 20], [62, -100], [-62, -66]].forEach(([x, z], i) => {
    const [cx, y, cz, turn] = roof(m, x!, z!);
    g.thing(cx, y, cz, turn, () => {
      if (i % 3 === 0) camera();
      else if (i % 3 === 1) clapper();
      else g.in(0, 1.05, 0, Math.PI / 2, () => reelAt(1, 0.34));
    }, 4);
  });
  // Red carpet and posts at the premiere.
  const s = STORIES.rosie.to;
  g.thing(s.px, 0.1, s.pz, 0, () => {
    g.as(S.cloth, () => g.floor(-2.4, 2.2, -1.5, 1.5, 0.03, red));
    for (const z of [-1.7, 1.7]) {
      g.as(S.brass, () => {
        for (const x of [-2, 0, 2]) {
          g.cyl(x, 0, z, 0.16, 0.16, 0.04, 12, GOLD);
          g.cyl(x, 0, z, 0.035, 0.035, 0.95, 8, GOLD);
          g.ball(x, 1, z, 0.075, 0.075, 0.075, GOLD, 9);
        }
      });
      g.as(S.cloth, () => {
        for (const x of [-2, 0]) g.tube([[x, 0.88, z], [x + 0.6, 0.66, z], [x + 1.4, 0.66, z], [x + 2, 0.88, z]], 0.045, 7, red);
      });
    }
  });
  m.grown(g, to);
  const spots = fronts(m, 101, 0.3, 1);
  const lamp = new Geo();
  for (let k = 0; k < 3; k++) lamp.tube([[0, 1.9, 0], [Math.sin(k * 2.09) * 0.6, 0, Math.cos(k * 2.09) * 0.6]], 0.035, 5, black);
  lamp.as(S.paint, () => lamp.tube([[0, 2.25, -0.3], [0, 2.2, 0.25]], [0.24, 0.42], 14, black));
  lamp.as(glow(0.5), () => lamp.ball(0, 2.2, 0.25, 0.37, 0.37, 0.07, rgb("#fff4d6"), 14));
  stand(m, lamp, spots, to, { cast: true });
  to.add(searchlights(m, [[62, -30], [-62, 12], [122, -40], [-20, 66], [20, -62]].map(([x, z]) => roof(m, x!, z!)), 1));
  // Photographers: flashes in the crowd as you drive by.
  let flash = 0;
  m.moving.push((_, dt, p) => {
    if (!to.visible || (flash -= dt) > 0) return;
    flash = m.rng.range(0.12, 0.6);
    const q = spots[m.rng.int(0, spots.length - 1)]!;
    for (const [x, z] of [[q[0], q[1]], [p.x + Math.sin(p.heading + 0.5) * m.rng.range(14, 34), p.z + Math.cos(p.heading + 0.5) * m.rng.range(14, 34)]] as const) {
      if (inMemory(x, z)) m.smoke.emit(x, 1.6, z, { vy: 0, size: 1.7, life: 0.14, grow: 0.6, color: "#ffffff", alpha: 1, glow: 4 });
    }
  });
}
/** Turning beams of light in the sky. */
export function searchlights(m: { moving: { push(f: (t: number) => void): unknown } }, at: readonly (readonly [number, number, number, number])[], power: number): Group {
  const group = new Group();
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { k: { value: 0.3 * power } },
    vertexShader: "varying float d; varying vec3 n, e; void main(){ d = uv.y; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -v.xyz; gl_Position = projectionMatrix * v; }",
    fragmentShader: "varying float d; varying vec3 n, e; uniform float k; void main(){ float soft = pow(abs(dot(normalize(n), normalize(e))), 1.5); gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * pow(max(1.0 - d, 0.0), 1.7) * soft * k, 1.0); }",
  });
  const beams = at.map(([x, y, z]) => {
    const b = new Mesh(new CylinderGeometry(7, 0.7, 110, 24, 1, true).translate(0, 55, 0), mat);
    b.position.set(x, y + 1, z);
    b.frustumCulled = false;
    b.renderOrder = 11;
    group.add(b);
    return b;
  });
  m.moving.push((t) => beams.forEach((b, i) => {
    b.rotation.set(Math.sin(t * 0.42 + i * 1.9) * 0.55, 0, Math.cos(t * 0.33 + i * 2.6) * 0.55);
    b.visible = power < 1 || inMemory(b.position.x, b.position.z);
  }));
  return group;
}

/* --------------------------------------------------------------- 10: the moon */

function moon(m: Memories) {
  const to = m.part(WORLD.moon);
  // The Earth, hanging over the roofs.
  const earth = new Mesh(new SphereGeometry(1, 48, 32), new ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunDir: U.uSunDir },
    vertexShader: "varying vec3 p, n; void main(){ p = position; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 p, n; uniform vec3 uSunDir; uniform float uTime;
      float h(vec3 q){ return fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5); }
      float v(vec3 q){ vec3 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float f(vec3 q){ return v(q) * 0.5 + v(q * 2.1) * 0.27 + v(q * 4.3) * 0.15 + v(q * 8.9) * 0.08; }
      void main(){ float land = smoothstep(0.5, 0.54, f(p * 2.3 + 4.0)); vec3 c = mix(vec3(0.015, 0.09, 0.32), mix(vec3(0.07, 0.24, 0.06), vec3(0.42, 0.3, 0.13), smoothstep(0.52, 0.64, f(p * 3.7))), land);
        c = mix(c, vec3(0.95), smoothstep(0.84, 0.93, abs(p.y))); c = mix(c, vec3(1.0), smoothstep(0.52, 0.68, f(p * vec3(2.6, 5.0, 2.6) + uTime * 0.012)) * 0.85);
        float d = max(dot(n, normalize(uSunDir + vec3(0.5, 0.1, 0.7))), 0.0); float rim = pow(1.0 - abs(dot(n, normalize(vec3(-0.62, -0.42, 0.66)))), 3.0);
        gl_FragColor = vec4(c * (0.03 + 1.5 * d) + vec3(0.15, 0.4, 1.0) * rim * d * 0.9, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const halo = new Mesh(new SphereGeometry(1.13, 40, 24), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: BackSide,
    vertexShader: "varying vec3 n, e; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); gl_Position = projectionMatrix * v; }",
    fragmentShader: "varying vec3 n, e; void main(){ float k = pow(max(0.0, -dot(n, e)), 3.0); gl_FragColor = vec4(vec3(0.12, 0.35, 1.0) * k * 1.6, 1.0); }",
  }));
  halo.renderOrder = 11;
  earth.add(halo);
  earth.frustumCulled = halo.frustumCulled = false;
  to.add(earth);

  const g = new Geo();
  const white = rgb("#eef1f6"), orange = rgb("#ff7a1c"), dark = rgb("#30343c");
  // Launch pads: they throw the rickshaw up to the high satellites.
  for (const p of MOON_PADS) g.thing(p.x, 0.02, p.z, 0, () => {
    g.as(S.chrome, () => g.lathe(0, 0, 0, [[p.r, 0], [p.r, 0.16], [p.r * 0.88, 0.2], [p.r * 0.86, 0.1]], 30, white));
    g.as(glow(0.22), () => {
      for (let i = 0; i < 4; i++) g.lathe(0, 0.1 + i * 0.01, 0, [[p.r * (0.84 - i * 0.2), 0], [p.r * (0.76 - i * 0.2), 0.012]], 30, rgb(i % 2 ? "#ff8a1c" : "#35c8ff"));
      for (let k = 0; k < 8; k++) g.ball(Math.sin(k * 0.785) * p.r, 0.24, Math.cos(k * 0.785) * p.r, 0.12, 0.12, 0.12, rgb("#ffd23f"), 7);
    });
  });
  // Antennas around the electricity poles, and glass houses with small gardens on the roofs.
  for (const [i, d] of poles(m).entries()) g.thing(d.x, 0.1, d.z, i, () => {
    g.as(S.paint, () => g.lathe(0, 0, 0, [[0.5, 0], [0.42, 0.5], [0.3, 1], [0.26, 8]], 10, (r) => (r > 1 ? white : orange)));
    g.as(S.paint, () => g.lathe(0, 7.9, 0, [[0.05, 0], [0.6, 0.14], [1.0, 0.5], [0.92, 0.5], [0.05, 0.16]], 14, white));
    g.as(glow(0.25), () => g.ball(0, 8.75, 0, 0.13, 0.13, 0.13, rgb(i % 2 ? "#ff4a3a" : "#35c8ff"), 8));
    g.tube([[0, 8, 0], [0, 8.7, 0]], 0.04, 5, dark);
  });
  [[-62, 12], [62, -30], [20, -62], [-20, 66], [62, 66], [122, -40], [-62, -66], [-122, 110], [-122, -40], [122, 100]].forEach(([x, z], i) => {
    const [cx, y, cz, turn] = roof(m, x!, z!);
    g.thing(cx, y, cz, turn, () => {
      g.as(S.paint, () => g.lathe(0, 0, 0, [[3.7, 0], [3.7, 0.7], [3.4, 0.8]], 26, i % 2 ? white : orange));
      g.as([2, 14, 120, 200], () => g.ball(0, 0.7, 0, 3.4, 3.1, 3.4, rgb("#5f8fb8"), 26, 0.5));
      g.as(S.chrome, () => {
        for (let k = 0; k < 4; k++) g.tube(Array.from({ length: 15 }, (_, q): P3 => {
          const a = (q / 14) * Math.PI, c = Math.cos(a) * 3.45;
          return [c * Math.cos(k * 0.785), 0.7 + Math.sin(a) * 3.15, c * Math.sin(k * 0.785)];
        }), 0.07, 6, white);
      });
    });
  });
  m.grown(g, to);

  // Slowly turning rocks.
  const rock = new Geo();
  rock.s = S.stone;
  rock.blob(0, 0, 0, 1, 0.8, 0.9, rgb("#8b8a92"), { wob: 0.5, seed: 4, dark: 0.7, fine: true });
  rock.blob(0.5, 0.2, 0.3, 0.6, 0.6, 0.5, rgb("#77767f"), { wob: 0.5, seed: 9, dark: 0.7, fine: true });
  const n = m.low ? 24 : 70, r = new Rng(29);
  const rocks = m.copies(rock, n, to, { role: "both", tint: false });
  const at = Array.from({ length: n }, () => ({ x: r.range(-200, LAKE_X), z: r.range(-190, 190), y: r.range(15, 48), s: r.range(0.5, 2.4), v: r.range(-0.4, 0.4) }));
  // The rocket.
  const ship = new Mesh(rocket().build(), surface({ clearcoat: 0.6, low: m.low }));
  ship.castShadow = true;
  ship.frustumCulled = false;
  to.add(ship);
  let up = -1;
  m.launch = () => {
    up = 0;
  };
  const leaving = m.leaving;
  const dir = new Vector3(0.62, 0.42, -0.66).normalize();
  m.moving.push((t, dt, p) => {
    if (!to.visible) {
      up = -1;
      return;
    }
    earth.position.set(p.x + dir.x * 760, dir.y * 760, p.z + dir.z * 760);
    earth.rotation.set(0.3, t * 0.02, 0.4);
    const open = Math.min(1, Math.max(0, (U.uWipe.value.z - 30) / 160));
    earth.scale.setScalar(120 * Math.max(0.0001, leaving.value === 1 ? 1 - open : open));
    at.forEach((a, i) => {
      OBJ.position.set(a.x, a.y + Math.sin(t * 0.3 + i) * 1.4, a.z);
      OBJ.rotation.set(t * a.v, i + t * a.v * 0.7, 0);
      OBJ.scale.setScalar(inMemory(a.x, a.z) ? a.s : 0.0001);
      OBJ.updateMatrix();
      rocks.setMatrixAt(i, OBJ.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    // Three, two, one: shake, then climb faster and faster.
    if (up >= 0) up += dt;
    const go = Math.max(0, up - 0.9), h = go * go * 2.6, shake = up >= 0 && go < 2 ? 0.05 : 0;
    ship.position.set(ROCKET.x + (Math.random() - 0.5) * shake, 0.1 + h, ROCKET.z + (Math.random() - 0.5) * shake);
    ship.rotation.set(0, Math.PI / 2, 0);
    ship.scale.setScalar(inMemory(ROCKET.x, ROCKET.z) ? 1 : 0.0001);
    if (up < 0 || h > 160) return;
    for (let k = 0; k < (m.low ? 2 : 5); k++) {
      const q = Math.random() * 6.283, v = 2 + Math.random() * 5;
      m.smoke.emit(ship.position.x, h + 0.6, ship.position.z, { vx: (Math.random() - 0.5) * 2, vy: -9, vz: (Math.random() - 0.5) * 2, size: 1.3, life: 0.5, grow: 0.4, color: k % 2 ? "#ffb03a" : "#fff0b0", alpha: 1, glow: 5 });
      if (h < 25) m.smoke.emit(ship.position.x, 0.6, ship.position.z, { vx: Math.cos(q) * v, vy: 0.6 + Math.random(), vz: Math.sin(q) * v, size: 1.6, life: 1.7, grow: 2, color: "#cfd2da", alpha: 0.5 });
    }
  });
}
