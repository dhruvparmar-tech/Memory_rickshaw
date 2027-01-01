/** The garage: a small painted workshop with a turntable, far away from the city so nothing gets in the way. */
import { CanvasTexture, Group, Mesh, SRGBColorSpace } from "three";
import { Geo, glow, rgb, S, type P3 } from "./geo";
import { surface } from "./surfaces";

/** Where it stands. */
export const WORKSHOP = { x: 0, y: 0.2, z: -3000 } as const;

export function buildWorkshop(low: boolean): Group {
  const g = new Geo(), out = new Group();
  const teal = rgb("#2f8f83"), cream = rgb("#f3e3bd"), maroon = rgb("#a3222c"), gold = rgb("#f2b632"), steel = rgb("#9aa2ad"), dark = rgb("#2b2733"), wood = rgb("#8a5a35");
  // Floor of big tiles, and three walls.
  g.s = S.plastic;
  for (let i = -8; i < 8; i++) for (let k = -5; k < 9; k++) g.floor(i * 1.4, i * 1.4 + 1.4, k * 1.4, k * 1.4 + 1.4, -0.2, (i + k) % 2 ? rgb("#c9a06a") : rgb("#8f4a38"));
  g.s = S.plaster;
  g.box(0, -0.2, -5.4, 23, 7.6, 0.4, teal);
  for (const s of [-1, 1]) g.box(s * 11.2, -0.2, 2, 0.4, 7.6, 15, teal);
  g.s = S.paint;
  g.box(0, -0.2, -5.14, 22.4, 1.5, 0.1, maroon);
  g.box(0, 1.3, -5.12, 22.4, 0.1, 0.14, gold);
  // Rolling shutter with a painted frame.
  g.box(-5.6, -0.2, -5.1, 5.4, 4.7, 0.16, gold);
  g.as(S.chrome, () => {
    for (let k = 0; k < 20; k++) g.rbox(-5.6, -0.02 + k * 0.215, -4.98, 4.8, 0.19, 0.08, 0.04, k % 2 ? steel : rgb("#7f8894"));
  });
  // Board with tools.
  g.as(S.wood, () => g.box(3.9, 1.7, -5.08, 4.4, 2.2, 0.1, wood));
  g.as(S.chrome, () => {
    for (let k = 0; k < 6; k++) {
      const x = 2.1 + k * 0.42, h = 0.5 + k * 0.09;
      g.tube([[x, 3.5, -4.98], [x, 3.5 - h, -4.98]], 0.035, 7, steel);
      g.ball(x, 3.5, -4.98, 0.09, 0.09, 0.03, steel, 9);
      g.ball(x, 3.5 - h, -4.98, 0.07, 0.07, 0.03, steel, 9);
    }
    g.tube(Array.from({ length: 25 }, (_, i): P3 => [5.3 + Math.cos((i / 24) * 6.283) * 0.42, 2.9 + Math.sin((i / 24) * 6.283) * 0.42, -4.96]), 0.05, 7, gold);
  });
  // Bench, tins of paint, tyres, a barrel.
  g.as(S.wood, () => {
    g.rbox(4.6, 0.72, -4.4, 4.6, 0.12, 1.1, 0.03, wood);
    for (const x of [2.6, 6.6]) for (const z of [-4.8, -4]) g.box(x, -0.2, z, 0.14, 0.88, 0.14, rgb("#6b3f2a"));
  });
  ["#d8437e", "#0f5f8a", "#f0731a", "#4b1f7a", "#146b41"].forEach((c, i) => {
    g.as(S.chrome, () => g.cyl(2.9 + i * 0.62, 0.78, -4.45, 0.2, 0.2, 0.36, 14, steel));
    g.as(S.paint, () => g.cyl(2.9 + i * 0.62, 0.86, -4.45, 0.207, 0.207, 0.2, 14, rgb(c), { cap: null }));
    g.as(S.paint, () => g.disc(2.9 + i * 0.62, 1.145, -4.45, 0.17, 14, rgb(c)));
  });
  g.s = S.rubber;
  for (const [x, z, n] of [[8.6, -3.9, 5], [9.6, -2.9, 3], [-9.6, -3.8, 4]] as const) for (let k = 0; k < n; k++) g.lathe(x + (k % 2) * 0.06, -0.2 + k * 0.3, z, [[0.3, 0.02], [0.52, 0], [0.58, 0.08], [0.58, 0.2], [0.52, 0.28], [0.3, 0.26]], 16, dark);
  g.as(S.paint, () => {
    g.cyl(-9.4, -0.2, -1.6, 0.5, 0.5, 1.3, 18, rgb("#2b6cb8"));
    for (const y of [0.1, 0.6]) g.cyl(-9.4, y, -1.6, 0.53, 0.53, 0.07, 18, gold, { cap: null });
  });
  // Turntable.
  g.as(S.paint, () => {
    g.lathe(0, -0.2, 0, [[2.55, 0], [2.55, 0.1], [2.4, 0.18]], 48, maroon);
    g.disc(0, -0.01, 0, 2.42, 48, rgb("#3a3440"), rgb("#55303c"));
  });
  g.as(glow(0.22), () => g.tube(Array.from({ length: 65 }, (_, i): P3 => [Math.cos((i / 64) * 6.283) * 2.48, -0.06, Math.sin((i / 64) * 6.283) * 2.48]), 0.035, 6, gold));
  // Strings of lights across the room.
  for (const z of [-3.6, -0.6, 2.2]) for (let k = 0; k <= 26; k++) {
    const u = k / 26, x = -10.8 + u * 21.6, y = 6.5 - Math.sin(u * Math.PI) * 1.2;
    g.as(glow(0.4), () => g.ball(x, y, z, 0.075, 0.1, 0.075, rgb(["#ff5a5a", "#ffd23f", "#5ad6ff", "#8dff7a"][k % 4]!), 7));
    if (k) g.beam([x - 21.6 / 26, 6.56 - Math.sin(((k - 1) / 26) * Math.PI) * 1.2, z], [x, y + 0.06, z], 0.02, dark);
  }
  // Paper flags.
  for (let k = 0; k < 30; k++) g.as(S.cloth, () => g.tri([-10.8 + k * 0.74, 5.6, -5.05], [-10.2 + k * 0.74, 5.6, -5.05], [-10.5 + k * 0.74, 5.05, -5.0], [maroon, gold, cream][k % 3]!, true));
  const room = new Mesh(g.build(), surface({ low, keep: true, clearcoat: low ? 0 : 0.35 }));
  room.receiveShadow = room.castShadow = true;

  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 300;
  const d = c.getContext("2d")!;
  d.fillStyle = "#a3222c";
  d.fillRect(0, 0, 1024, 300);
  d.strokeStyle = "#ffd23f";
  d.lineWidth = 14;
  d.strokeRect(18, 18, 988, 264);
  d.textAlign = "center";
  d.textBaseline = "middle";
  for (const [text, y, size, color] of [["Memory Motor Works", 122, 84, "#ffd23f"], ["Paint · Wheels · Dreams repaired", 220, 46, "#fff1cf"]] as const) {
    d.font = `${size}px "Yatra One", serif`;
    d.fillStyle = "#4d0b12";
    d.fillText(text, 517, y + 6);
    d.fillStyle = color;
    d.fillText(text, 512, y);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  const b = new Geo();
  b.s = S.paint;
  b.panel(1.1, 6.9, 4.25, 5.95, -5.0, [1, 1, 1]);
  out.add(room, new Mesh(b.build({ uv: true }), surface({ map: t, low, keep: true })));
  out.position.set(WORKSHOP.x, WORKSHOP.y, WORKSHOP.z);
  out.visible = false;
  return out;
}
