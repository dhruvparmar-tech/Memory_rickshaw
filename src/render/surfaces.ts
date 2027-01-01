/**
 * One clever material for everything: it paints plaster, asphalt, glass, cloth and water-washed stone,
 * and it carries the "memory wave" that turns the city into another world.
 */
import {
  Color, DoubleSide, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RGBADepthPacking, Vector2, Vector3, Vector4, type IUniform, type Side, type Texture,
} from "three";
import { MAP_HALF } from "./textures";

export const WORLD = { today: 0, diwali: 1, ocean: 2, toys: 3, home: 4, holi: 5, snow: 6, arcade: 7, jungle: 8, cinema: 9, moon: 10 } as const;
export type WorldId = (typeof WORLD)[keyof typeof WORLD];

/** Shared by every material, so one change is seen everywhere at once. */
export const U = {
  uTime: { value: 0 },
  /** x, z and radius of the memory wave, and which world is inside it. */
  uWipe: { value: new Vector4(0, 0, -100, 0) },
  /** The world outside the wave: 0 is today. In a race one memory runs over another. */
  uFrom: { value: 0 },
  /** How much colour has come back into the city (Holi and the film), 0 to 1: inside the wave, and outside it. */
  uPaint: { value: 0 },
  uPaintFrom: { value: 0 },
  uDetail: { value: null as Texture | null },
  uWall: { value: null as Texture | null },
  uLamps: { value: null as Texture | null },
  /** Lamp light and share of lit windows: [outside the wave, inside it]. */
  uLampPower: { value: new Vector2(0, 0) },
  uLit: { value: new Vector2(0.16, 0.16) },
  /** Water height in the memory (ocean only). */
  uWater: { value: -9 },
  uSunDir: { value: new Vector3(0, 1, 0) },
  uFogColor: { value: new Color() },
  uFogSun: { value: new Color() },
  /** x: how thick, y: how fast it thins out with height. */
  uFog: { value: new Vector2(0.004, 0.02) },
  /** Rain on the streets of today, 0 to 1. */
  uWet: { value: 0 },
  /** Light along the edges of the sky roads, and the arrows on them. */
  uNeon: { value: new Color(0, 0, 0) },
  uNeon2: { value: new Color(1, 0.4, 0.05) },
} satisfies Record<string, IUniform>;

/** Where a thing exists: everywhere, only inside the memory, or only outside it. */
export type Role = "both" | "memory" | "today" | "notToys";
const ROLE: Record<Role, number> = { both: 0, memory: 1, today: 2, notToys: 3 };

const WAVE = /* glsl */ `
uniform vec4 uWipe; uniform float uTime, uFrom;
#if ROLE == 1
  uniform float uSide;
#endif
float memD(vec2 p){ return distance(p, uWipe.xy) - uWipe.z; }
float memGrow(float d){
  #if ROLE == 1
    // Things of the world that is being left shrink as the wave passes; what both worlds have stays.
    if (uSide > 1.5) return 1.0;
    if (uSide > 0.5) return 1.0 - smoothstep(-3.0, 7.0, -d);
    float t = clamp(-d / 13.0, 0.0, 1.0); float u = t - 1.0;
    return 1.0 + 2.7 * u*u*u + 1.7 * u*u;
  #elif ROLE == 2
    return 1.0 - smoothstep(-3.0, 7.0, -d);
  #elif ROLE == 3
    float a = abs(uWipe.w - 3.0) < 0.5 ? 0.0 : 1.0, b = abs(uFrom - 3.0) < 0.5 ? 0.0 : 1.0;
    return mix(b, a, smoothstep(-3.0, 7.0, -d));
  #else
    return 1.0;
  #endif
}
`;
/** Moves the vertices. Used by the visible material and by the shadow, so they always match. */
const MOVE = /* glsl */ `
#ifdef LIMBS
  {
    // People: legs and arms swing from the hips and shoulders. aWalk = phase, swing, arms up, sitting.
    float on = step(0.5, limb);
    float leg = on * step(limb, 2.5);
    float side = mod(limb, 2.0) < 0.5 ? 1.0 : -1.0;
    float a = sin(aWalk.x) * aWalk.y * side * (leg > 0.5 ? 1.0 : -0.8);
    if (on > 0.5 && leg < 0.5) a -= aWalk.z * (2.5 + sin(uTime * 9.0 + side) * 0.25);
    if (leg > 0.5) a -= aWalk.w * 1.45;
    float py = leg > 0.5 ? 0.78 : 1.24;
    if (on > 0.5) {
      float c = cos(a), s = sin(a);
      vec2 q = vec2(transformed.y - py, transformed.z);
      transformed.y = py + q.x * c - q.y * s;
      transformed.z = q.x * s + q.y * c;
    }
  }
#endif
#ifdef SWAY
  {
    // Leaves move a little in the wind.
    #ifdef USE_INSTANCING
      vec2 o = instanceMatrix[3].xz;
    #else
      vec2 o = pivot.xz;
    #endif
    float t = uTime * 1.5 + o.x * 0.35 + o.y * 0.21;
    float k = SWAY * max(0.0, transformed.y - 1.0);
    transformed.x += (sin(t) * 0.5 + sin(t * 2.7 + position.z * 3.0) * 0.28) * k;
    transformed.z += (cos(t * 0.8) * 0.4 + sin(t * 3.1 + position.x * 3.0) * 0.28) * k;
  }
#endif
{
  #ifdef USE_INSTANCING
    vec2 o2 = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz;
    #if ROLE != 0
      transformed *= max(0.0001, memGrow(memD(o2)));
    #endif
  #elif defined(HAS_PIVOT)
    transformed = pivot + (transformed - pivot) * max(0.0001, memGrow(memD(pivot.xz)));
  #elif defined(CITY)
    // The whole street jumps as the wave runs through it.
    float e = memD(transformed.xz) + 9.0;
    float p = exp(-e * e * 0.012);
    transformed.y += max(0.0, transformed.y - 0.2) * p * 0.2 + p * 0.25 * step(0.05, transformed.y);
  #endif
}
`;

const PARS = /* glsl */ `
uniform sampler2D uDetail, uWall, uLamps;
uniform vec2 uLampPower, uLit, uFog; uniform float uWater, uWet;
uniform vec3 uSunDir, uFogColor, uFogSun; uniform float uPaint, uPaintFrom;
#ifdef TRACK
  // Metres to the right, metres along, half the width, and what is painted here.
  varying vec4 vDeck; uniform vec3 uNeon, uNeon2;
#endif
varying vec4 vSurf; varying vec3 vW; varying vec3 vWN;
float gRough, gMetal, gBump; vec3 gGlow; float gIn, gPaint;
vec2 mapUv(vec2 p){ return p / ${(MAP_HALF * 2).toFixed(1)} + 0.5; }
float hash1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float caustic(vec2 p, float t){
  vec2 q = p * 0.55; float c = 0.0;
  for (int i = 0; i < 3; i++) { float n = float(i); q += vec2(sin(q.y * 1.7 + t * 0.9 + n * 2.1), cos(q.x * 1.5 - t * 0.7 + n)) * 0.55; c += pow(1.0 - abs(sin(q.x * 1.3 + q.y * 0.6 + n)), 5.0); }
  return c * 0.5;
}
vec3 gulal(float h){ return h < 0.2 ? vec3(1.0, 0.04, 0.32) : h < 0.4 ? vec3(1.0, 0.46, 0.0) : h < 0.6 ? vec3(0.0, 0.58, 0.78) : h < 0.8 ? vec3(0.32, 0.72, 0.03) : vec3(0.44, 0.07, 0.8); }
// Round splashes of colour powder. More of them appear as uPaint grows.
void splashes(inout vec3 c, vec2 p, float n) {
  vec2 b = floor(p - 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 id = b + vec2(i == 1 || i == 3 ? 1.0 : 0.0, i > 1 ? 1.0 : 0.0);
    float h = hash1(id) * 0.94;
    vec2 o = id + 0.5 + (vec2(hash1(id + 7.0), hash1(id + 13.0)) - 0.5) * 0.4;
    float r = (0.36 + 0.2 * hash1(id + 3.0)) * smoothstep(h, h + 0.06, gPaint);
    float d = length(p - o) / max(r, 0.001) + (n - 0.5) * 1.1;
    c = mix(c, gulal(fract(h * 57.0)) * (0.75 + 0.4 * n), smoothstep(1.0, 0.8, d) * step(0.01, r) * 0.93);
  }
}
// Moon craters: x is the shade, y the height for bumps.
vec2 crater(vec2 p, float s) {
  vec2 q = p / s, b = floor(q); float h = hash1(b);
  vec2 o = b + 0.5 + (vec2(hash1(b + 7.0), hash1(b + 13.0)) - 0.5) * 0.4;
  float r = 0.12 + 0.17 * h; float d = length(q - o) / r;
  float rim = smoothstep(0.7, 1.0, d) * smoothstep(1.5, 1.0, d);
  return vec2(rim * 0.45 - smoothstep(0.95, 0.5, d) * 0.4, rim * 0.05 - smoothstep(1.0, 0.4, d) * 0.05) * step(0.35, h);
}
void paintSurface(inout vec3 col) {
  float kind = floor(vSurf.x * 255.0 + 0.5);
  // Smooth edges can push colours a hair below zero, which would turn into black dots later.
  col = max(col, vec3(0.0));
  gRough = vSurf.y; gMetal = vSurf.z; gGlow = vec3(0.0); gBump = 0.0;
  float d = memD(vW.xz);
  gIn = smoothstep(0.6, -0.6, d);
  // Which world is this place in? Between two memories the change hides under the bright edge of the wave.
  float inside = gIn, world = uWipe.w; gPaint = uPaint;
  if (uFrom > 0.5) { if (d > 0.0) { world = uFrom; gPaint = uPaintFrom; } gIn = 1.0; }
  float w1 = 0.0, w2 = 0.0, w3 = 0.0;
  float wid = floor(world + 0.5);
  if (wid == 1.0) w1 = gIn; else if (wid == 2.0) w2 = gIn; else if (wid == 3.0) w3 = gIn;
  float far = length(vW - cameraPosition);
  vec3 an = abs(vWN);
  bool up = an.y > 0.6;
  vec2 uv = up ? vW.xz : (an.x > an.z ? vW.zy : vW.xy);
  #ifdef FAR
    float wall = 8.0;
  #else
    float wall = texture2D(uWall, mapUv(vW.xz)).r * 8.0;
  #endif

  if (kind == 1.0 || kind == 7.0) {
    vec4 a = texture2D(uDetail, uv * 0.42);
    vec4 b = texture2D(uDetail, uv * 0.055 + 0.31);
    vec4 s = texture2D(uDetail, vec2(uv.x * 0.21, uv.y * 0.035 + 0.17));
    float age = kind == 1.0 ? 1.0 - w3 : 0.55 * (1.0 - w3);
    col *= mix(1.0, 0.8 + 0.4 * b.g, age);
    col *= mix(1.0, 0.93 + 0.14 * a.r, age);
    if (!up) {
      // Rain streaks and splashed dirt near the street.
      float run = smoothstep(0.5, 0.92, s.a) * smoothstep(0.25, 0.75, b.g);
      col = mix(col, col * vec3(0.6, 0.55, 0.5), run * 0.55 * age);
      float low = 1.0 - smoothstep(0.0, 1.5, vW.y - a.g * 0.7);
      col = mix(col, col * vec3(0.55, 0.47, 0.4), low * 0.6 * age);
      if (kind == 1.0) {
        // Old paint falls off and shows the bricks.
        float gone = smoothstep(0.71, 0.735, b.g * 0.72 + a.g * 0.3 + (1.0 - smoothstep(0.3, 3.2, vW.y)) * 0.13) * age;
        vec2 br = uv * vec2(3.6, 8.5); br.x += step(1.0, mod(br.y, 2.0)) * 0.5;
        vec2 f = fract(br); float mortar = step(0.07, f.x) * step(0.13, f.y);
        vec3 brick = mix(vec3(0.42, 0.36, 0.3), vec3(0.42, 0.14, 0.08) * (0.7 + 0.6 * hash1(floor(br))), mortar);
        col = mix(col, brick * (0.75 + a.r * 0.4), gone);
        gBump += (1.0 - gone) * 0.02 + gone * mortar * 0.012;
      }
    }
    gBump += (a.r * 0.006 + b.b * 0.004) * age;
    gRough = mix(gRough, 0.22, w3 * 0.85);
  } else if (kind == 2.0) {
    // Windows reflect the sky. In the evening their lamps go on, one by one.
    float lit = step(1.0 - mix(uLit.x, uLit.y, inside), vSurf.w * 0.98 + 0.01);
    float curtain = 0.6 + 0.4 * sin(uv.x * 21.0 + vSurf.w * 40.0);
    vec3 lamp = mix(vec3(1.0, 0.52, 0.16), vec3(1.0, 0.72, 0.36), fract(vSurf.w * 17.0));
    gGlow = lamp * lit * (0.55 + 0.5 * curtain) * mix(0.85, 1.5, w1);
    col = mix(col, vec3(0.2, 0.09, 0.03), lit);
    gMetal = mix(gMetal, 0.0, lit);
  } else if (kind == 4.0) {
    float n = texture2D(uDetail, uv * vec2(0.16, 1.9)).r;
    col *= 0.72 + 0.5 * n; gBump = n * 0.006;
  } else if (kind == 5.0) {
    col *= 0.92 + 0.16 * texture2D(uDetail, uv * 1.7).r;
  } else if (kind == 8.0) {
    // Leaves let the sun shine through. Under the sea they turn into coral.
    float l = luma(col);
    col = mix(col, mix(vec3(1.5, 0.36, 0.5), vec3(0.9, 0.5, 1.35), step(0.5, hash1(floor(vW.xz * 0.12)))) * (l * 1.5 + 0.03), w2);
    col *= vW.y < 0.9 ? 1.5 : mix(0.8, 1.15, smoothstep(0.9, 5.0, vW.y));
    gGlow = col * uFogSun * (0.1 + pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 3.0) * 1.1);
  } else if (kind == 6.0) {
    gGlow = col * vSurf.w * 9.0;
  #ifdef TRACK
  } else if (kind == 9.0) {
    // The deck of a sky road. Its pattern follows the road, also upside down in a loop.
    float u = vDeck.x, s = vDeck.y, e = vDeck.z - abs(u), what = floor(vDeck.w + 0.5);
    vec2 q = vec2(u, s);
    vec4 a = texture2D(uDetail, q * 0.33), b = texture2D(uDetail, q * 0.031), f = texture2D(uDetail, q * 1.6);
    float blur = clamp(far * 0.004, 0.01, 0.4), near1 = smoothstep(260.0, 60.0, far);
    vec3 c = vec3(0.118, 0.112, 0.125) * (0.66 + 0.4 * a.g + 0.45 * f.r) * (0.78 + 0.5 * b.g);
    vec3 line = vec3(0.86, 0.8, 0.62) * (0.75 + 0.3 * f.r);
    gRough = 0.84 - 0.22 * f.r; gBump = f.r * 0.01 + a.r * 0.005;
    if (what == 4.0) {
      // Old planks with gaps.
      vec2 pl = vec2(u * 0.4, s * 1.55); float id = floor(pl.y); float gap = smoothstep(0.0, 0.07, fract(pl.y)) * smoothstep(1.0, 0.93, fract(pl.y));
      c = vec3(0.4, 0.23, 0.115) * (0.62 + 0.6 * hash1(vec2(id, 3.0))) * (0.7 + 0.55 * texture2D(uDetail, vec2(u * 0.12, s * 1.3)).r) * mix(1.0, 0.25 + 0.75 * gap, near1);
      gRough = 0.9; gBump = gap * 0.02;
    } else if (what == 6.0) {
      // The front of a tall house under a roof track: here u runs along the wall and s is the height.
      vec2 g = q / vec2(3.1, 3.4), m = fract(g), id = floor(g); float h = hash1(id + floor(vW.xz * 0.02));
      vec2 w = smoothstep(vec2(0.2, 0.24), vec2(0.23, 0.27), m) * smoothstep(vec2(0.8, 0.86), vec2(0.77, 0.83), m); float win = w.x * w.y;
      float lit = step(1.0 - uLit.x, h * 0.98 + 0.01);
      c = col * (0.72 + 0.34 * b.g + 0.12 * a.r) * mix(1.0, 0.78, smoothstep(0.93, 0.97, m.y)) * (1.0 - 0.3 * smoothstep(0.55, 0.9, a.a) * b.g);
      c = mix(c, mix(vec3(0.05, 0.075, 0.1), vec3(0.2, 0.1, 0.04), lit), win); gRough = mix(0.85, 0.16, win); gMetal = win * 0.3 * (1.0 - lit);
      gGlow += mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.78, 0.45), fract(h * 17.0)) * lit * win * 0.75;
    } else if (what == 7.0) {
      // A play mat: streets on felt, with a stitched edge.
      vec2 g = abs(fract(q / 42.0) - 0.5) * 42.0; float road = 1.0 - smoothstep(4.2, 4.5, min(g.x, g.y)), mid = (1.0 - smoothstep(0.12, 0.3, min(g.x, g.y))) * step(0.5, fract((q.x + q.y) / 6.0));
      float chk = step(0.5, fract(floor(q.x / 42.0 + 0.5) * 0.5 + floor(q.y / 42.0 + 0.5) * 0.5));
      c = mix(vec3(0.12, 0.42, 0.16), vec3(0.2, 0.5, 0.18), chk) * (0.8 + 0.35 * f.r); c = mix(c, vec3(0.17, 0.25, 0.42) * (0.85 + 0.3 * f.r), road); c = mix(c, vec3(0.95, 0.9, 0.7), mid * road);
      gRough = 0.95;
    } else if (what == 5.0) {
      // A flat roof: warm slabs, patched with tar.
      vec2 g = q / 1.6, m = fract(g); float edge = smoothstep(0.0, 0.035, min(min(m.x, 1.0 - m.x), min(m.y, 1.0 - m.y)));
      c = vec3(0.5, 0.36, 0.26) * (0.7 + 0.3 * hash1(floor(g)) + 0.25 * b.g) * (0.88 + 0.2 * f.r) * mix(1.0, 0.6 + 0.4 * edge, near1);
      c = mix(c, vec3(0.16, 0.14, 0.14), smoothstep(0.62, 0.66, b.g * 0.8 + a.g * 0.2)); gRough = 0.88; gBump = edge * 0.01;
    } else if (what == 3.0) {
      // A festival square: stone tiles and a giant rangoli.
      vec2 g = q * 0.5; vec2 m = fract(g); float edge = smoothstep(0.0, 0.03, min(min(m.x, 1.0 - m.x), min(m.y, 1.0 - m.y)));
      c = mix(vec3(0.5, 0.3, 0.2), vec3(0.56, 0.42, 0.28), hash1(floor(g))) * (0.72 + 0.4 * b.g) * (0.85 + 0.25 * f.r) * mix(1.0, 0.6 + 0.4 * edge, near1);
      float r = length(q), t = atan(q.y, q.x), R = min(vDeck.z, 34.0) * 0.74;
      for (int i = 0; i < 4; i++) {
        float k = float(i), n = 8.0 + k * 4.0, rad = R * (1.0 - k * 0.22);
        float petal = rad * (0.9 + 0.1 * abs(cos(t * n * 0.5 + k)));
        vec3 dye = i == 0 ? vec3(0.72, 0.08, 0.12) : i == 1 ? vec3(0.95, 0.55, 0.05) : i == 2 ? vec3(0.05, 0.42, 0.42) : vec3(0.86, 0.14, 0.4);
        c = mix(c, dye * (0.7 + 0.5 * a.g), smoothstep(blur, 0.0, r - petal) * 0.82);
        c = mix(c, vec3(0.92, 0.88, 0.76), smoothstep(blur + 0.12, 0.05, abs(r - petal) - 0.1) * 0.9);
      }
      gRough = 0.75;
    } else {
      float dash = smoothstep(0.1 + blur * 0.3, 0.07, abs(u)) * step(fract(s / 7.0), 0.5);
      float rim = smoothstep(0.14, 0.08, abs(e - 1.0));
      c = mix(c, line, max(dash, rim) * 0.9);
      if (what == 1.0) {
        // Arrows run towards the ramp.
        float k = fract((s + abs(u) * 0.95) / 4.6), on = smoothstep(0.0, 0.03, k) * smoothstep(0.42, 0.39, k) * smoothstep(1.5, 1.7, e);
        float run = pow(0.5 + 0.5 * sin((s + abs(u) * 0.95) * 0.34 - uTime * 9.0), 3.0);
        c = mix(c, vec3(0.95, 0.5, 0.06), on); gGlow += uNeon2 * on * (0.22 + run * 0.9);
      } else if (what == 2.0) {
        // Landing zone: wide bars and a light edge.
        float k = step(0.5, fract((s + u) / 5.0)) * smoothstep(1.5, 1.7, e) * smoothstep(3.6, 3.4, e);
        c = mix(c, vec3(0.9, 0.62, 0.1), k * 0.9);
      }
    }
    if (what != 6.0 && (what != 3.0 || e < 1.2)) {
      float kerb = smoothstep(0.62, 0.58, e);
      c = mix(c, mix(col, vec3(0.9, 0.84, 0.7), step(0.5, fract(s / 3.0))) * (0.8 + 0.3 * a.g), kerb);
      gGlow += uNeon * smoothstep(0.13, 0.05, abs(e - 0.72)) * (0.8 + 0.35 * sin(s * 0.08 - uTime * 3.0));
    }
    col = c;
  #endif
  } else if (kind >= 10.0) {
    vec4 a = texture2D(uDetail, uv * 0.33);
    vec4 b = texture2D(uDetail, uv * 0.031);
    vec4 f = texture2D(uDetail, uv * 1.6);
    if (kind == 10.0 || kind == 15.0) {
      float crack = 1.0 - smoothstep(0.03, 0.12, texture2D(uDetail, uv * 0.045).b);
      crack *= smoothstep(0.45, 0.65, b.g);
      float wear = kind == 15.0 ? smoothstep(0.24, 0.4, a.g * 0.6 + f.r * 0.5) : 0.0;
      vec3 tar = vec3(0.135, 0.122, 0.112) * (0.62 + 0.42 * a.g + 0.5 * f.r) * (0.78 + 0.5 * b.g);
      col = kind == 15.0 ? mix(tar, col * (0.8 + 0.3 * f.r), wear * 0.92) : tar * (col / 0.27);
      col = mix(col, col * 0.4, crack * 0.85);
      gRough = 0.86 - 0.2 * f.r;
      // A few puddles. At night in the rain-washed memory there are many more.
      float soak = max(w1, uWet * (1.0 - gIn) * 0.92);
      float pud = smoothstep(mix(0.755, 0.5, soak), mix(0.79, 0.6, soak), b.g * 0.85 + a.g * 0.17) * (1.0 - w3);
      gRough = mix(gRough, 0.04, pud); col = mix(col, col * 0.42, pud);
      gBump = (f.r * 0.012 + a.r * 0.006 - crack * 0.016) * (1.0 - pud);
      gRough = mix(gRough, gRough * 0.5, soak * (1.0 - pud)); col *= 1.0 - 0.28 * uWet * (1.0 - gIn);
      // Toy town: the road becomes a play mat.
      vec3 mat = kind == 15.0 ? vec3(1.0, 0.98, 0.9) : mix(vec3(0.2, 0.36, 0.62), vec3(0.24, 0.41, 0.68), step(0.5, fract((uv.x + uv.y) * 0.25)));
      col = mix(col, mat, w3); gRough = mix(gRough, 0.62, w3); gBump *= 1.0 - w3;
    } else if (kind == 11.0) {
      vec2 g = uv * 1.35; g.x += step(1.0, mod(g.y, 2.0)) * 0.5; vec2 q = fract(g);
      float edge = smoothstep(0.0, 0.05, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)));
      col *= (0.76 + 0.34 * hash1(floor(g))) * (0.8 + 0.35 * b.g) * (0.88 + 0.22 * f.r) * (0.55 + 0.45 * edge);
      gBump = edge * 0.012 + f.r * 0.005;
      gRough = 0.72 + 0.2 * a.g;
      vec2 k = floor(uv * 0.5); vec3 check = mod(k.x + k.y, 2.0) < 1.0 ? vec3(0.86, 0.6, 0.16) : vec3(0.8, 0.76, 0.66);
      col = mix(col, check, w3); gBump *= 1.0 - w3; gRough = mix(gRough, 0.35, w3);
    } else if (kind == 14.0) {
      vec2 g = uv * 0.42; vec2 q = fract(g);
      float edge = smoothstep(0.0, 0.018, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)));
      col *= (0.8 + 0.26 * hash1(floor(g) + 3.0)) * (0.76 + 0.42 * b.g) * (0.9 + 0.2 * f.r) * (0.62 + 0.38 * edge);
      gRough = 0.62 + 0.3 * a.g; gBump = edge * 0.01 + f.r * 0.004;
      col = mix(col, mix(vec3(0.82, 0.36, 0.3), vec3(0.86, 0.68, 0.44), step(0.5, fract((uv.x) * 0.12))), w3 * 0.9); gRough = mix(gRough, 0.4, w3);
    } else if (kind == 12.0) {
      col *= (0.66 + 0.5 * b.g) * (0.82 + 0.35 * a.r) * (0.85 + 0.3 * f.r);
      gBump = f.r * 0.016 + a.g * 0.03;
      vec2 pl = uv * vec2(0.9, 0.16); pl.y += hash1(vec2(floor(pl.x), 2.0)); float gap = smoothstep(0.0, 0.03, fract(pl.x)) * smoothstep(0.0, 0.01, fract(pl.y));
      vec3 plank = vec3(0.66, 0.38, 0.17) * (0.75 + 0.4 * hash1(floor(pl))) * (0.8 + 0.3 * texture2D(uDetail, uv * vec2(1.4, 0.1)).r) * (0.4 + 0.6 * gap);
      col = mix(col, plank, w3); gRough = mix(gRough, 0.3, w3); gBump *= 1.0 - w3;
    } else if (kind == 13.0) {
      col *= (0.6 + 0.62 * b.g) * (0.75 + 0.5 * f.r); gBump = f.r * 0.03;
      col = mix(col, vec3(0.2, 0.62, 0.24) * (0.85 + 0.3 * f.r), w3);
    }
    // Soft shade where the ground meets a wall.
    col *= mix(0.5, 1.0, smoothstep(0.0, 3.4, wall));
  }

  if (kind != 6.0 && kind < 10.0 && kind != 2.0 && kind != 8.0) col *= mix(0.72, 1.0, smoothstep(0.0, 1.1, vW.y));

  if (w2 > 0.0) {
    // The sea came into the city: washed colours, wet walls, dancing light.
    float l = luma(col);
    #ifdef KEEP
      vec3 sea = col;
    #else
      vec3 sea = mix(col * 1.12, mix(vec3(l) * vec3(0.8, 1.05, 1.1), vec3(0.86, 0.95, 0.92), 0.42), 0.3);
    #endif
    float wet = 1.0 - smoothstep(uWater + 0.15, uWater + 0.9 + 0.4 * texture2D(uDetail, uv * 0.2).g, vW.y);
    sea = mix(sea, sea * vec3(0.3, 0.45, 0.42), wet * 0.85);
    if (kind != 6.0 && kind != 2.0) { col = mix(col, sea, w2); gRough = mix(gRough, 0.18, wet * w2); }
    float sun = caustic(uv + vec2(0.0, uTime * 0.08), uTime) * exp(-max(0.0, vW.y - uWater) * 0.17);
    gGlow += vec3(0.5, 0.95, 0.85) * col * sun * 0.95 * w2;
  }
  #ifndef KEEP
  if (w3 > 0.0 && kind < 10.0 && kind != 6.0 && kind != 2.0 && kind != 8.0) {
    // Toy town: bright shiny plastic, with the seams of building blocks.
    float m = max(max(col.r, col.g), col.b) + 0.001;
    vec3 toy = pow(col / m, vec3(1.7)) * mix(0.55, 0.95, smoothstep(0.04, 0.55, m));
    if (kind == 1.0 && !up) {
      vec2 q = vec2(uv.x / 1.6 + step(1.0, mod(uv.y / 1.6, 2.0)) * 0.5, uv.y / 1.6); vec2 e = min(fract(q), 1.0 - fract(q));
      float seam = smoothstep(0.012, 0.035, min(e.x, e.y)); toy *= 0.5 + 0.5 * seam; gBump += seam * 0.02;
      toy *= 0.93 + 0.14 * hash1(floor(q));
    }
    col = mix(col, toy, w3); gRough = mix(gRough, min(gRough, 0.3), w3);
  }
  #endif

  #ifndef KEEP
  if (wid > 4.5 && gIn > 0.0 && kind != 6.0) {
    vec4 a = texture2D(uDetail, uv * 0.33);
    vec4 b = texture2D(uDetail, uv * 0.045);
    float l = luma(col);
    vec3 c = col; float rough = gRough; float bump = 0.0; vec3 shine = gGlow;
    if (wid == 5.0) {
      // Holi: a chalk-white city that gets its colours back, splash by splash.
      if (kind != 2.0) {
        c = mix(col, vec3(0.84, 0.82, 0.79) * (0.62 + 0.5 * min(1.0, l * 1.6)), 0.86);
        splashes(c, uv / 6.3, a.g); splashes(c, uv / 2.7 + 31.0, a.r);
        shine = kind == 8.0 ? shine * 0.4 : shine; rough = 0.85; bump = a.r * 0.006;
      }
    } else if (wid == 6.0) {
      // Snow lies on everything that faces the sky; the roads are blue ice.
      float lies = smoothstep(0.3, 0.72, vWN.y + (a.g - 0.5) * 0.5);
      float drift = up ? 0.0 : smoothstep(1.1, 0.0, vW.y - b.g * 1.2) * 0.85 + 0.12;
      vec3 snow = vec3(0.78, 0.85, 0.96) * (0.84 + 0.26 * b.g);
      if (kind == 10.0 || kind == 15.0) {
        float ice = smoothstep(0.38, 0.56, b.g);
        snow = mix(snow, vec3(0.3, 0.47, 0.64) * (0.7 + 0.6 * a.g), ice * 0.85);
        rough = mix(0.75, 0.1, ice); bump = (1.0 - ice) * a.r * 0.02;
      } else { rough = mix(rough, 0.8, lies); bump = a.r * 0.01 * lies; }
      if (kind != 2.0) { c = mix(col * vec3(0.82, 0.88, 1.0), snow, max(lies, drift)); shine *= 1.0 - lies; }
    } else if (wid == 7.0) {
      // Inside the arcade machine: everything is dark, and its edges are light.
      vec3 neon = mix(vec3(1.0, 0.05, 0.62), vec3(0.02, 0.75, 1.0), 0.5 + 0.5 * sin(vW.x * 0.041 + vW.z * 0.029 + vW.y * 0.16));
      c = vec3(0.012, 0.01, 0.035) + col * 0.05; rough = kind >= 10.0 ? 0.24 : 0.4;
      float size = kind >= 10.0 ? 3.0 : 1.6; vec2 g = abs(fract(uv / size) - 0.5);
      float thin = min(0.2, 0.012 + far * 0.0011);
      float line = smoothstep(0.5 - thin, 0.5 - thin * 0.3, max(g.x, g.y)) * mix(1.0, 0.25, smoothstep(30.0, 150.0, far));
      if (kind == 2.0) shine = gulal(fract(vSurf.w * 13.0)) * luma(gGlow) * 1.4;
      else if (kind == 1.0 || kind == 7.0 || kind >= 10.0) {
        float run = pow(fract((vW.x + vW.z) * 0.02 - uTime * 0.5), 14.0);
        shine = neon * line * (0.5 + run * 2.2);
        if (kind == 15.0) shine = vec3(1.0, 0.72, 0.1) * (0.35 + 0.5 * step(0.5, fract((vW.x + vW.z) * 0.12 - uTime * 1.6)));
      } else if (kind == 8.0) shine = vec3(0.05, 0.9, 0.45) * l * 1.2;
      else shine = neon * (l * 0.3 + 0.02);
    } else if (wid == 8.0) {
      // The forest grows over the walls and the roads.
      vec3 moss = mix(vec3(0.05, 0.13, 0.025), vec3(0.17, 0.3, 0.05), a.r) * (0.7 + 0.7 * b.g);
      if (kind >= 10.0) { c = mix(vec3(0.21, 0.13, 0.065) * (0.6 + 0.8 * a.g), moss * 1.25, smoothstep(0.4, 0.56, b.g + (a.g - 0.5) * 0.2)); rough = 0.92; bump = a.g * 0.035; }
      else if (kind != 2.0 && kind != 8.0) {
        float grow = smoothstep(0.5, 0.62, b.g * 0.62 + a.g * 0.34 + max(0.0, vWN.y) * 0.3 + smoothstep(7.0, 0.0, vW.y) * 0.13);
        c = mix(col * vec3(0.74, 0.78, 0.66), moss, grow * 0.95); rough = mix(rough, 0.95, grow); bump = grow * a.r * 0.03;
      }
    } else if (wid == 9.0) {
      // The first film has no colours, until the last reel.
      c = mix(vec3(pow(l, 0.92)) * vec3(1.04, 1.0, 0.94), col, gPaint);
      shine = mix(vec3(luma(gGlow)), gGlow, gPaint);
    } else {
      // The moon: grey dust, craters, and white houses made of panels.
      if (kind >= 10.0) {
        vec2 k = crater(uv, 11.0) + crater(uv + 50.0, 4.3) * 0.8;
        c = vec3(0.3, 0.3, 0.315) * (0.62 + 0.5 * b.g + 0.25 * a.r) * (1.0 + k.x);
        if (kind == 15.0) c = mix(c, vec3(0.9, 0.72, 0.2), 0.55);
        rough = 0.95; bump = k.y + a.g * 0.02;
      } else if (kind == 8.0) { c = vec3(0.25, 0.45, 0.85) * (l * 2.2 + 0.03); shine = c * 0.35; rough = 0.3; }
      else if (kind == 2.0) shine = mix(gGlow, vec3(0.2, 0.75, 1.0) * luma(gGlow) * 1.4, step(0.5, fract(vSurf.w * 7.0)));
      else {
        c = mix(vec3(0.6, 0.63, 0.68) * (0.6 + 0.5 * min(1.0, l * 1.8)), col, 0.2); rough = 0.42;
        if (kind == 1.0 && !up) {
          vec2 e = abs(fract(uv / vec2(2.4, 1.6)) - 0.5); float seam = smoothstep(0.5, 0.485, max(e.x, e.y));
          c *= 0.55 + 0.45 * seam; c *= 0.9 + 0.16 * hash1(floor(uv / vec2(2.4, 1.6))); bump = seam * 0.012;
        }
      }
    }
    col = mix(col, c, gIn); gRough = mix(gRough, rough, gIn); gBump = mix(gBump, bump, gIn); gGlow = mix(gGlow, shine, gIn);
  }
  #endif

  // Light from lamps, baked into a picture of the city.
  #ifdef FAR
    float power = 0.0;
  #else
    float power = mix(uLampPower.x, uLampPower.y, inside);
  #endif
  if (power > 0.0) {
    vec2 at = vW.xz + vWN.xz * 0.9;
    vec3 lamp = texture2D(uLamps, mapUv(at)).rgb;
    float flick = 0.88 + 0.12 * sin(uTime * 7.0 + vW.x * 0.6 + sin(uTime * 3.1 + vW.z * 0.4) * 2.0);
    float shine = kind == 10.0 ? 1.0 + 2.2 * (1.0 - gRough) : 1.0;
    gGlow += (col * 2.6 + 0.02) * lamp * lamp * power * exp(-max(0.0, vW.y - 0.4) * 0.3) * flick * shine;
  }
}
vec3 bumpy(vec3 pos, vec3 n, float h, float face) {
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}
vec3 haze(vec3 c) {
  vec3 ray = vW - cameraPosition; float len = length(ray); ray /= len;
  float thick = uFog.x * exp(-max(0.0, vW.y * 0.6 + cameraPosition.y * 0.4) * uFog.y);
  float f = 1.0 - exp(-pow(len * thick, 1.35));
  float s = pow(max(dot(ray, uSunDir), 0.0), 7.0);
  return mix(c, mix(uFogColor, uFogSun, s), clamp(f, 0.0, 1.0));
}
vec3 waveEdge(vec3 c) {
  if (uWipe.z <= 0.0) return max(c, vec3(0.0));
  float d = memD(vW.xz);
  float e = exp(-d * d * 1.6) + 0.22 * exp(-abs(d) * 0.35) * step(d, 0.0);
  return max(c + vec3(1.0, 0.62, 0.2) * e * 2.6, vec3(0.0));
}
`;

export interface SurfaceOptions {
  role?: Role;
  /** Fixed parts of the city, already in world positions. */
  city?: boolean;
  /** Geometry carries a pivot, so each thing can grow or shrink on its own. */
  pivot?: boolean;
  limbs?: boolean;
  sway?: number;
  /** Colour each copy, but only on neutral grey parts. */
  tint?: boolean;
  map?: Texture;
  cutout?: boolean;
  side?: Side;
  clearcoat?: number;
  /** Cheaper version for slow phones. */
  low?: boolean;
  transparent?: boolean;
  /** Keeps its own colours in every world (the rickshaw and the people in it). */
  keep?: boolean;
  /** Outside the city: no baked shade of walls and lamps there. */
  far?: boolean;
  /** A road in the sky: its geometry says where on the road every point is. */
  track?: boolean;
  /** For things in a memory: 0 grows inside the wave, 1 shrinks inside it, 2 stays. */
  leaving?: { value: number };
}

const ARRIVE = { value: 0 };
function defines(o: SurfaceOptions): Record<string, string | number> {
  const d: Record<string, string | number> = { ROLE: ROLE[o.role ?? "both"] };
  if (o.city) d.CITY = 1;
  if (o.pivot) d.HAS_PIVOT = 1;
  if (o.limbs) d.LIMBS = 1;
  if (o.sway) d.SWAY = o.sway.toFixed(3);
  if (!o.low) d.FINE = 1;
  if (o.keep) d.KEEP = 1;
  if (o.track) d.TRACK = 1;
  if (o.far) d.FAR = 1;
  return d;
}
const HEAD = /* glsl */ `
${WAVE}
#ifdef HAS_PIVOT
  attribute vec3 pivot;
#elif defined(SWAY) && !defined(USE_INSTANCING)
  attribute vec3 pivot;
#endif
#ifdef LIMBS
  attribute float limb; attribute vec4 aWalk;
#endif
`;

export function surface(o: SurfaceOptions = {}): MeshStandardMaterial {
  const params = {
    vertexColors: true, roughness: 1, metalness: 1, map: o.map ?? null, side: o.side ?? (o.cutout ? DoubleSide : 0) as Side,
    alphaTest: o.cutout ? 0.42 : 0, transparent: o.transparent ?? false,
  };
  const m = o.clearcoat ? new MeshPhysicalMaterial({ ...params, clearcoat: o.clearcoat, clearcoatRoughness: 0.08 }) : new MeshStandardMaterial(params);
  if (o.cutout) m.alphaToCoverage = !o.low;
  m.defines = { ...m.defines, ...defines(o) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uSide: o.leaving ?? ARRIVE });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${HEAD}\nattribute vec4 surf; varying vec4 vSurf; varying vec3 vW; varying vec3 vWN;${o.track ? " attribute vec4 deck; varying vec4 vDeck;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${MOVE}`)
      .replace("#include <color_vertex>", o.tint
        ? `#include <color_vertex>
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb = abs(color.r - color.g) + abs(color.g - color.b) < 0.0004 ? color.rgb * instanceColor.rgb : color.rgb;
          #endif`
        : "#include <color_vertex>")
      .replace("#include <project_vertex>", `#include <project_vertex>
        {
          vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
          #endif
          vW = (modelMatrix * wp).xyz; vWN = normalize(mat3(modelMatrix) * wn); vSurf = surf;${o.track ? " vDeck = deck;" : ""}
        }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <normal_fragment_begin>", o.cutout ? "#include <normal_fragment_begin>\n  normal = normalize(vNormal);" : "#include <normal_fragment_begin>")
      .replace("#include <common>", `#include <common>\n${WAVE}\n${PARS}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\n  paintSurface(diffuseColor.rgb);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(gRough, 0.03, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = gMetal;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifdef FINE
        { float fade = smoothstep(42.0, 8.0, length(vViewPosition)); if (fade > 0.0 && gBump != 0.0) normal = normalize(mix(normal, bumpy(-vViewPosition, normal, gBump, faceDirection), fade)); }
        #endif`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += gGlow;")
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\n  gl_FragColor.rgb = waveEdge(haze(gl_FragColor.rgb));");
  };
  // Materials with different options must not share a compiled program.
  const key = JSON.stringify([o.role, o.city, o.pivot, o.limbs, o.sway, o.tint, o.cutout, o.clearcoat, o.low, !!o.map, o.keep, o.track, o.far]);
  m.customProgramCacheKey = () => key;
  m.envMapIntensity = 1;
  return m;
}

/** Shadow version of the same material, for things that move, grow or have holes. */
export function shadowOf(o: SurfaceOptions): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: o.cutout ? (o.map ?? null) : null, alphaTest: o.cutout ? 0.42 : 0, side: DoubleSide });
  m.defines = { ...m.defines, ...defines(o) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uWipe: U.uWipe, uFrom: U.uFrom, uSide: o.leaving ?? ARRIVE });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${HEAD}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${MOVE}`);
  };
  const key = "depth" + JSON.stringify([o.role, o.city, o.pivot, o.limbs, o.sway, o.cutout]);
  m.customProgramCacheKey = () => key;
  return m;
}
