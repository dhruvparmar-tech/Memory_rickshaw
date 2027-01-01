/** Rain around the camera: thousands of thin lines, moved by the graphics card alone. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, LineSegments, ShaderMaterial, Vector3 } from "three";
import { U } from "./surfaces";

export class Rain {
  readonly lines: LineSegments;
  private readonly mat: ShaderMaterial;
  private readonly n: number;
  constructor(low: boolean) {
    this.n = low ? 900 : 3600;
    const at = new Float32Array(this.n * 6), end = new Float32Array(this.n * 2);
    for (let i = 0; i < this.n; i++) {
      const p = [Math.random(), Math.random(), Math.random()];
      at.set([...p, ...p], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(at, 3));
    g.setAttribute("end", new BufferAttribute(end, 1));
    this.mat = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: U.uTime, eye: { value: new Vector3() }, wind: { value: new Vector3() }, k: { value: 0 }, light: { value: 0.4 } },
      vertexShader: `attribute float end; uniform float uTime, k; uniform vec3 eye, wind; varying float a;
        void main(){ vec3 box = vec3(34.0, 22.0, 34.0); float fall = 19.0 + position.x * 7.0;
          vec3 p = position * box + vec3(wind.x, -fall, wind.z) * uTime; p = mod(p - eye, box) - box * 0.5 + eye;
          p -= end * vec3(wind.x, -fall, wind.z) * 0.032; a = smoothstep(1.0, 4.0, distance(p, eye)) * smoothstep(17.0, 9.0, distance(p.xz, eye.xz)) * step(position.z * 0.999, k);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: "varying float a; uniform float light; void main(){ if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.62, 0.72, 0.85) * a * light, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    });
    this.lines = new LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 14;
    this.lines.visible = false;
  }
  update(eye: Vector3, rain: number, wind: number, night: number) {
    this.lines.visible = rain > 0.03;
    if (!this.lines.visible) return;
    const u = this.mat.uniforms;
    (u.eye!.value as Vector3).copy(eye);
    (u.wind!.value as Vector3).set(wind * 7, 0, wind * 3);
    u.k!.value = Math.min(1, rain * 1.05);
    u.light!.value = 0.34 - night * 0.16;
  }
}
