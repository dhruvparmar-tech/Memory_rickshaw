/** The finishing touches, like a film camera: soft contact shadows, glow around bright things, sun rays and colour. */
import {
  Color, DepthTexture, FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RGBAFormat,
  Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type IUniform,
} from "three";
import type { Quality } from "../quality";

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

class Pass {
  private static readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private static readonly quad = new PlaneGeometry(2, 2);
  readonly mat: ShaderMaterial;
  private readonly scene = new Scene();
  constructor(frag: string, uniforms: Record<string, IUniform>) {
    this.mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false });
    const m = new Mesh(Pass.quad, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }
  run(r: WebGLRenderer, to: WebGLRenderTarget | null) {
    r.setRenderTarget(to);
    r.render(this.scene, Pass.cam);
  }
}
const v = <T>(value: T): IUniform<T> => ({ value });

export interface Grade { bloom: number; rays: number; saturation: number; contrast: number; exposure: number; tint: Color; shadow: Color; vignette: number }

export class Post {
  private scene!: WebGLRenderTarget;
  private ao!: WebGLRenderTarget;
  private ao2!: WebGLRenderTarget;
  private rays!: WebGLRenderTarget;
  private down: WebGLRenderTarget[] = [];
  private up: WebGLRenderTarget[] = [];
  private readonly size = new Vector2();
  private quality: Quality = "high";

  private readonly aoPass = new Pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 px, proj, clip; uniform float aspect;
    // Always read whole pixels: half-way positions would give wrong heights and stripes on the road.
    vec2 snap(vec2 u){ return (floor(u / px) + 0.5) * px; }
    float z(vec2 u){ float d = texture2D(tDepth, u).r; return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }
    vec3 at(vec2 u, float q){ return vec3((u * 2.0 - 1.0) * proj * q, -q); }
    void main(){
      vec2 o = snap(vUv);
      float c = z(o);
      if (c > 90.0) { gl_FragColor = vec4(1.0); return; }
      vec3 p = at(o, c);
      float l = z(o - vec2(px.x, 0.0)), r = z(o + vec2(px.x, 0.0)), b = z(o - vec2(0.0, px.y)), t = z(o + vec2(0.0, px.y));
      vec3 dx = abs(l - c) < abs(r - c) ? p - at(o - vec2(px.x, 0.0), l) : at(o + vec2(px.x, 0.0), r) - p;
      vec3 dy = abs(b - c) < abs(t - c) ? p - at(o - vec2(0.0, px.y), b) : at(o + vec2(0.0, px.y), t) - p;
      vec3 n = normalize(cross(dx, dy));
      float turn = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float reach = 1.15, sum = 0.0;
      vec2 rad = reach / (proj * c) * 0.5;
      rad = min(rad, vec2(0.16));
      for (int i = 0; i < 12; i++) {
        float k = (float(i) + 0.5) / 12.0; float a = turn + float(i) * 2.399963;
        vec2 u = snap(o + vec2(cos(a), sin(a)) * rad * sqrt(k) * mix(0.25, 1.0, k));
        vec3 s = at(u, z(u)) - p; float d2 = dot(s, s);
        sum += max(0.0, dot(s, n) - 0.012 * c * 0.12 - 0.02) / (d2 + 0.06) * smoothstep(reach * reach * 2.2, 0.0, d2);
      }
      float ao = clamp(1.0 - sum * 0.13, 0.0, 1.0);
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(55.0, 90.0, c)), c / 100.0, 0.0, 1.0);
    }`, { tDepth: v(null), px: v(new Vector2()), proj: v(new Vector2()), clip: v(new Vector2()), aspect: v(1) });
  private readonly blurPass = new Pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D t; uniform vec2 dir;
    void main(){
      vec2 c = texture2D(t, vUv).rg; float s = c.r, w = 1.0;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(t, vUv + dir * float(i)).rg; float k = exp(-abs(q.g - c.g) * 260.0 / (0.2 + c.g * 8.0)) * (1.0 - abs(float(i)) * 0.18); s += q.r * k; w += k; }
      gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
    }`, { t: v(null), dir: v(new Vector2()) });
  private readonly downPass = new Pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 g(float x, float y){ vec3 c = texture2D(t, vUv + px * vec2(x, y)).rgb; return clamp(c, vec3(0.0), vec3(14.0)); }
    void main(){
      vec3 c = g(0.0, 0.0) * 0.125 + (g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) * 0.125
        + (g(-2.0, 0.0) + g(2.0, 0.0) + g(0.0, -2.0) + g(0.0, 2.0)) * 0.0625 + (g(-2.0, -2.0) + g(2.0, -2.0) + g(-2.0, 2.0) + g(2.0, 2.0)) * 0.03125;
      if (first > 0.5) { float l = max(max(c.r, c.g), c.b); float k = max(0.0, l - 0.95); c *= k / max(l, 0.001) * smoothstep(0.0, 0.6, k); }
      gl_FragColor = vec4(c, 1.0);
    }`, { t: v(null), px: v(new Vector2()), first: v(0) });
  private readonly upPass = new Pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D t, base; uniform vec2 px; uniform float spread;
    void main(){
      vec3 c = vec3(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(t, vUv + px * vec2(float(x), float(y))).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
      gl_FragColor = vec4(texture2D(base, vUv).rgb + c * spread, 1.0);
    }`, { t: v(null), base: v(null), px: v(new Vector2()), spread: v(0.8) });
  private readonly rayPass = new Pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D t, tDepth; uniform vec2 sun; uniform float on, aspect;
    void main(){
      vec3 s = vec3(0.0); vec2 step1 = (sun - vUv) / 26.0; vec2 u = vUv + step1 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); float w = 1.0;
      for (int i = 0; i < 26; i++) {
        float sky = step(0.99999, texture2D(tDepth, u).r);
        float near = smoothstep(0.75, 0.0, length((u - sun) * vec2(aspect, 1.0)));
        s += min(texture2D(t, u).rgb, vec3(3.0)) * sky * near * w; w *= 0.955; u += step1;
      }
      gl_FragColor = vec4(s / 26.0 * on, 1.0);
    }`, { t: v(null), tDepth: v(null), sun: v(new Vector2()), on: v(0), aspect: v(1) });
  private readonly last = new Pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D t, tAo, tBloom, tRays; uniform float aoOn, bloom, rays, saturation, contrast, exposure, vignette, rush, time, aspect; uniform vec3 tint, shadow;
    vec3 film(vec3 x) {
      // ACES fit by Stephen Hill: rich colours that never burn out.
      const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      x = a * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return clamp(b * x, 0.0, 1.0);
    }
    void main(){
      vec2 c = vUv - 0.5; vec3 col;
      if (rush > 0.001) {
        // Speed blur towards the edges while boosting.
        col = vec3(0.0); float k = rush * dot(c, c) * 0.32;
        for (int i = 0; i < 8; i++) col += texture2D(t, vUv - c * k * float(i) / 8.0).rgb; col /= 8.0;
      } else col = texture2D(t, vUv).rgb;
      if (aoOn > 0.5) { float ao = texture2D(tAo, vUv).r; float bright = clamp(max(max(col.r, col.g), col.b) - 0.6, 0.0, 1.0); col *= mix(vec3(1.0), vec3(ao) * mix(vec3(1.05, 0.98, 0.95), vec3(1.0), ao), 1.0 - bright * 0.7); }
      col += texture2D(tBloom, vUv).rgb * bloom + texture2D(tRays, vUv).rgb * rays;
      col = film(col * exposure);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, saturation);
      col = mix(col, col * col * (3.0 - 2.0 * col), contrast);
      col = col * mix(shadow, tint, smoothstep(0.0, 0.62, l));
      col *= 1.0 - vignette * smoothstep(0.32, 0.95, length(c * vec2(mix(1.0, aspect, 0.45), 1.0)));
      col = mix(12.92 * col, 1.055 * pow(max(col, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
      col += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 180.0;
      gl_FragColor = vec4(col, 1.0);
    }`, {
    t: v(null), tAo: v(null), tBloom: v(null), tRays: v(null), aoOn: v(0), bloom: v(0.5), rays: v(0), saturation: v(1), contrast: v(0), exposure: v(1), vignette: v(0.3), rush: v(0), time: v(0), aspect: v(1),
    tint: v(new Color(1, 1, 1)), shadow: v(new Color(1, 1, 1)),
  });

  constructor(private readonly r: WebGLRenderer) {}

  resize(w: number, h: number, quality: Quality) {
    this.dispose();
    this.quality = quality;
    this.size.set(w, h);
    const make = (x: number, y: number, o: object = {}) => new WebGLRenderTarget(Math.max(2, Math.round(x)), Math.max(2, Math.round(y)), { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
    this.scene = make(w, h, { depthBuffer: true, samples: 4 });
    const depth = new DepthTexture(this.scene.width, this.scene.height, FloatType);
    depth.minFilter = depth.magFilter = NearestFilter;
    this.scene.depthTexture = depth;
    this.ao = make(w / 2, h / 2, { type: HalfFloatType });
    this.ao2 = make(w / 2, h / 2, { type: HalfFloatType });
    this.rays = make(w / 4, h / 4);
    let x = w, y = h;
    for (let i = 0; i < 6; i++) {
      x /= 2;
      y /= 2;
      this.down.push(make(x, y));
      if (i < 5) this.up.push(make(x, y));
    }
  }

  render(scene: Scene, cam: PerspectiveCamera, g: Grade, sunDir: Vector3, rush: number, time: number) {
    const { r } = this;
    r.setRenderTarget(this.scene);
    r.render(scene, cam);
    const depth = this.scene.depthTexture!;
    const tan = Math.tan((cam.fov * Math.PI) / 360);

    const useAo = this.quality === "high";
    if (useAo) {
      const u = this.aoPass.mat.uniforms;
      u.tDepth!.value = depth;
      u.px!.value.set(1 / this.scene.width, 1 / this.scene.height);
      u.proj!.value.set(tan * cam.aspect, tan);
      u.clip!.value.set(cam.near, cam.far);
      this.aoPass.run(r, this.ao);
      const b = this.blurPass.mat.uniforms;
      b.t!.value = this.ao.texture;
      b.dir!.value.set(1.4 / this.ao.width, 0);
      this.blurPass.run(r, this.ao2);
      b.t!.value = this.ao2.texture;
      b.dir!.value.set(0, 1.4 / this.ao.height);
      this.blurPass.run(r, this.ao);
    }

    const d = this.downPass.mat.uniforms;
    let from = this.scene;
    this.down.forEach((to, i) => {
      d.t!.value = from.texture;
      d.px!.value.set(1 / from.width, 1 / from.height);
      d.first!.value = i === 0 ? 1 : 0;
      this.downPass.run(r, to);
      from = to;
    });
    const p = this.upPass.mat.uniforms;
    let low = this.down[5]!;
    for (let i = 4; i >= 0; i--) {
      p.t!.value = low.texture;
      p.base!.value = this.down[i]!.texture;
      p.px!.value.set(1 / low.width, 1 / low.height);
      p.spread!.value = 0.85;
      this.upPass.run(r, this.up[i]!);
      low = this.up[i]!;
    }

    // Where the sun is on the screen, if we are looking towards it.
    const s = SUN.copy(sunDir).multiplyScalar(500).add(cam.position).project(cam);
    const facing = FWD.set(0, 0, -1).applyQuaternion(cam.quaternion).dot(sunDir);
    const rays = facing > 0 ? g.rays * Math.min(1, facing * 1.6) : 0;
    if (rays > 0.01) {
      const u = this.rayPass.mat.uniforms;
      u.t!.value = this.scene.texture;
      u.tDepth!.value = depth;
      u.sun!.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
      u.on!.value = 1;
      u.aspect!.value = cam.aspect;
      this.rayPass.run(r, this.rays);
    }

    const f = this.last.mat.uniforms;
    f.t!.value = this.scene.texture;
    f.tAo!.value = this.ao.texture;
    f.tBloom!.value = this.up[0]!.texture;
    f.tRays!.value = this.rays.texture;
    f.aoOn!.value = useAo ? 1 : 0;
    f.rays!.value = rays;
    f.bloom!.value = g.bloom;
    f.saturation!.value = g.saturation;
    f.contrast!.value = g.contrast;
    f.exposure!.value = g.exposure;
    f.vignette!.value = g.vignette;
    f.rush!.value = rush;
    f.time!.value = time % 10;
    f.aspect!.value = cam.aspect;
    f.tint!.value.copy(g.tint);
    f.shadow!.value.copy(g.shadow);
    this.last.run(r, null);
  }

  /** The picture the city is drawn into, before the finishing touches. */
  get target() {
    return this.scene;
  }

  dispose() {
    for (const t of [this.scene, this.ao, this.ao2, this.rays, ...this.down, ...this.up]) {
      t?.depthTexture?.dispose();
      t?.dispose();
    }
    this.down = [];
    this.up = [];
  }
}
const SUN = new Vector3();
const FWD = new Vector3();
