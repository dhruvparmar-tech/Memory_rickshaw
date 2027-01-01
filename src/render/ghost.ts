/** A see-through rickshaw made of light: your own earlier run. */
import { AdditiveBlending, Color, Group, InstancedMesh, Matrix4, Mesh, ShaderMaterial } from "three";
import type { Pose } from "../sim/ghost";
import { cross } from "../sim/sky/vec";
import { RickshawModel, type Paint } from "./rickshaw-model";
import { basis } from "./sky/road";
import { U } from "./surfaces";

const M = new Matrix4();
export class GhostView {
  readonly root = new Group();
  private readonly mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { c: { value: new Color("#5fe0ff") }, uTime: U.uTime, k: { value: 1 } },
    vertexShader: "varying vec3 n, e; varying float y; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); y = position.y; gl_Position = projectionMatrix * v; }",
    fragmentShader: "varying vec3 n, e; varying float y; uniform vec3 c; uniform float uTime, k; void main(){ float f = pow(1.0 - abs(dot(n, e)), 2.0); float l = 0.5 + 0.5 * sin(y * 26.0 - uTime * 7.0); gl_FragColor = vec4(c * (0.05 + f * 0.75 + l * 0.05) * k, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  });
  constructor(art: ConstructorParameters<typeof RickshawModel>[0], low: boolean, paint: Paint) {
    const model = new RickshawModel(art, low, paint, true);
    model.root.traverse((o) => {
      // The driver is moved by another program, so the ghost drives alone. That is what ghosts do.
      if (o instanceof InstancedMesh) o.visible = false;
      else if (o instanceof Mesh) {
        o.material = this.mat;
        o.castShadow = o.receiveShadow = false;
        o.renderOrder = 9;
      }
    });
    this.root.add(model.root);
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;
  }
  show(q: Pose | null, near: number, size = 1) {
    this.root.visible = !!q;
    if (!q) return;
    // Very close to you it fades, so it never hides the road.
    this.mat.uniforms.k!.value = Math.max(0.15, Math.min(1, (near - 2) / 8));
    basis(M, { t: q.fwd, n: q.up, r: cross(q.fwd, q.up) }, q.p);
    this.root.matrix.copy(M).scale({ x: size, y: size, z: size } as never);
    this.root.matrixWorldNeedsUpdate = true;
  }
}
