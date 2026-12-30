/** Dark tyre marks left behind while sliding. */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial } from "three";

const N = 420;
export class Skids {
  readonly mesh: Mesh;
  private readonly pos = new Float32Array(N * 4 * 3);
  private at = 0;
  private last: ([number, number, number] | null)[] = [null, null];

  constructor() {
    const g = new BufferGeometry();
    const attr = new BufferAttribute(this.pos, 3);
    attr.setUsage(DynamicDrawUsage);
    g.setAttribute("position", attr);
    const idx: number[] = [];
    for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ color: "#2a2329", transparent: true, opacity: 0.42, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    this.mesh.frustumCulled = false;
  }

  mark(on: boolean, x: number, y: number, z: number, heading: number) {
    const s = Math.sin(heading), c = Math.cos(heading);
    [-0.62, 0.62].forEach((side, k) => {
      if (!on) return void (this.last[k] = null);
      const p: [number, number, number] = [x - s * 0.86 + c * side, y + 0.03, z - c * 0.86 - s * side];
      const l = this.last[k];
      if (!l) return void (this.last[k] = p);
      const dx = p[0] - l[0], dz = p[2] - l[2];
      const d = Math.hypot(dx, dz);
      if (d < 0.35) return;
      if (d < 4) {
        const nx = (-dz / d) * 0.075, nz = (dx / d) * 0.075;
        this.pos.set([l[0] + nx, l[1], l[2] + nz, l[0] - nx, l[1], l[2] - nz, p[0] - nx, p[1], p[2] - nz, p[0] + nx, p[1], p[2] + nz], this.at * 12);
        this.at = (this.at + 1) % N;
        this.mesh.geometry.getAttribute("position").needsUpdate = true;
      }
      this.last[k] = p;
    });
  }
}
