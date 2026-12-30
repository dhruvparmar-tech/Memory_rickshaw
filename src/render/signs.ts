/** Hand-painted shop boards, drawn once onto a single picture and reused all over the city. */
import { CanvasTexture, SRGBColorSpace } from "three";

const COLS = 4;
const ROWS = 8;
export const SIGN_COUNT = COLS * ROWS;

const SHOPS: [string, string][] = [
  ["Sharma Tea Stall", "गरम चाय"], ["Royal Sweets", "मिठाई"], ["Bombay Tailors", "सूट · शर्ट"], ["Laxmi Cycles", "साइकिल मरम्मत"],
  ["Star Photo Studio", "फोटो"], ["Krishna Kirana", "किराना स्टोर"], ["Moti Juice", "ताज़ा रस"], ["Gupta Medical", "दवाई"],
  ["New Bangle House", "चूड़ियाँ"], ["Raja Hair Salon", "नाई की दुकान"], ["Anand Radio", "रेडियो · टी.वी."], ["Shree Books", "किताबें"],
  ["Ganesh Hardware", "हार्डवेयर"], ["Milan Saree Centre", "साड़ी"], ["Apna Dhaba", "शुद्ध भोजन"], ["Jyoti Electricals", "बिजली"],
  ["Mango Point", "आम"], ["Prem Pan Corner", "पान"], ["City Watch Co.", "घड़ी"], ["Sangam Music", "संगीत"],
  ["Lucky Tyre Works", "पंचर"], ["Nanhe Toys", "खिलौने"], ["Heera Jewellers", "ज़ेवर"], ["Asha Footwear", "जूते"],
  ["Pushpa Flowers", "फूल माला"], ["Dosa Junction", "डोसा · इडली"], ["Rang Kite Shop", "पतंग"], ["Kulfi Wala", "कुल्फी"],
  ["Modern Bakery", "ब्रेड · बिस्कुट"], ["Taj Perfumes", "इत्र"], ["Sagar Lassi", "ठंडी लस्सी"], ["Masala Mahal", "मसाले"],
];
const LOOKS: [string, string, string][] = [
  ["#a3222c", "#ffd23f", "#5a0f16"], ["#14506b", "#fff1cf", "#0a2b3b"], ["#f3b21b", "#8c1c2c", "#ffe9a8"], ["#1d6b48", "#ffdf6b", "#0c3a26"],
  ["#f6ead0", "#a3222c", "#d9b56e"], ["#4a2a73", "#ffc94d", "#28143f"], ["#d9541e", "#fff3d6", "#7d2a08"], ["#12817e", "#fff1cf", "#07423f"],
];

export async function loadPaintFonts() {
  await Promise.all([
    document.fonts.load('64px "Yatra One"', "Aa"),
    document.fonts.load('64px "Yatra One"', "चाय"),
    document.fonts.load('700 32px "Baloo 2"', "Aa"),
  ]).catch(() => undefined); // The boards still work with a plain font.
}

export function signAtlas(small: boolean): CanvasTexture {
  const w = small ? 256 : 512;
  const h = w / 4;
  const canvas = document.createElement("canvas");
  canvas.width = w * COLS;
  canvas.height = h * ROWS;
  const g = canvas.getContext("2d")!;
  SHOPS.forEach(([name, hindi], n) => {
    const [bg, ink, edge] = LOOKS[(n * 3 + Math.floor(n / 4)) % LOOKS.length]!;
    g.save();
    g.translate((n % COLS) * w, Math.floor(n / COLS) * h);
    g.scale(w / 512, w / 512);
    g.beginPath();
    g.rect(0, 0, 512, 128);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.strokeRect(9, 9, 494, 110);
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitText(g, name, 256, 52, 58, 460, '"Yatra One", serif', ink, edge);
    fitText(g, hindi, 256, 98, 30, 300, '"Yatra One", serif', ink, null);
    g.fillStyle = ink;
    for (const x of [40, 472]) flower(g, x, 98, 11);
    g.restore();
  });
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function signUv(n: number): [number, number, number, number] {
  const k = ((n % SIGN_COUNT) + SIGN_COUNT) % SIGN_COUNT;
  const c = k % COLS;
  const r = Math.floor(k / COLS);
  const e = 0.002;
  return [c / COLS + e, 1 - (r + 1) / ROWS + e, (c + 1) / COLS - e, 1 - r / ROWS - e];
}

function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function lotus(g: CanvasRenderingContext2D, x: number, y: number, r: number, a = "#f7a8b8", b = "#fff1cf") {
  g.save();
  g.translate(x, y);
  for (let ring = 0; ring < 2; ring++) for (let k = -4; k <= 4; k++) {
    if (ring && Math.abs(k) > 2) continue;
    g.save();
    g.rotate((k * Math.PI) / (ring ? 9 : 10));
    const q = r * (ring ? 0.72 : 1);
    const f = g.createLinearGradient(0, 0, 0, -q);
    f.addColorStop(0, b);
    f.addColorStop(1, (k + ring) % 2 ? a : "#e0507a");
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(0, q * 0.2);
    g.quadraticCurveTo(-q * 0.34, -q * 0.45, 0, -q);
    g.quadraticCurveTo(q * 0.34, -q * 0.45, 0, q * 0.2);
    g.fill();
    g.restore();
  }
  g.restore();
}
function peacock(g: CanvasRenderingContext2D, x: number, y: number, s: number, flip = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s * flip, s);
  // Tail fan with eyes.
  for (let ring = 0; ring < 3; ring++) for (let k = -7; k <= 7; k++) {
    const a = -Math.PI / 2 + k * 0.17 - 0.1, r = 120 - ring * 26;
    g.strokeStyle = "#157a6e";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    g.stroke();
    for (const [q, c] of [[12, "#1f9d86"], [8.5, "#f2b632"], [5.5, "#1b4fa8"], [2.5, "#0d1a3a"]] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(Math.cos(a) * r, Math.sin(a) * r, q * 1.25, q, a, 0, 6.29);
      g.fill();
    }
  }
  g.fillStyle = "#1b57b8";
  g.beginPath();
  g.moveTo(-26, 26);
  g.quadraticCurveTo(-30, -14, 6, -24);
  g.quadraticCurveTo(26, -34, 24, -66);
  g.quadraticCurveTo(26, -84, 40, -82);
  g.quadraticCurveTo(56, -78, 48, -60);
  g.quadraticCurveTo(44, -8, 14, 22);
  g.closePath();
  g.fill();
  g.fillStyle = "#f2b632";
  g.beginPath();
  g.moveTo(50, -74);
  g.lineTo(68, -68);
  g.lineTo(49, -64);
  g.fill();
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(42, -72, 3.6, 0, 6.29);
  g.fill();
  for (let k = -1; k <= 1; k++) {
    g.strokeStyle = "#1b57b8";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(38, -82);
    g.lineTo(38 + k * 9, -100);
    g.stroke();
    g.fillStyle = "#f2b632";
    g.beginPath();
    g.arc(38 + k * 9, -102, 3.4, 0, 6.29);
    g.fill();
  }
  g.restore();
}

/** The painted boards of the player's rickshaw. */
export function rickshawArt(): { back: CanvasTexture; side: CanvasTexture; flap: CanvasTexture } {
  const back = painted(1024, 512, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 512);
    f.addColorStop(0, "#b9202f");
    f.addColorStop(1, "#84121f");
    g.fillStyle = f;
    g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 14;
    g.strokeRect(22, 22, 980, 468);
    g.lineWidth = 4;
    g.strokeRect(44, 44, 936, 424);
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitText(g, "HORN OK PLEASE", 512, 138, 118, 860, '"Yatra One", serif', "#ffd23f", "#4d0b12", 9);
    lotus(g, 512, 420, 160);
    peacock(g, 268, 392, 1.02, -1);
    peacock(g, 756, 392, 1.02, 1);
    for (const x of [92, 932]) for (const y of [240, 420]) flowerRing(g, x, y, 26);
  });
  const side = painted(1024, 320, (g) => {
    g.fillStyle = "#f7e7bd";
    g.fillRect(0, 0, 1024, 320);
    g.strokeStyle = "#a3222c";
    g.lineWidth = 12;
    g.strokeRect(14, 14, 996, 292);
    g.strokeStyle = "#1f7a4d";
    g.lineWidth = 5;
    g.strokeRect(34, 34, 956, 252);
    for (let k = 0; k < 9; k++) {
      const x = 100 + k * 103;
      lotus(g, x, k % 2 ? 214 : 232, k % 2 ? 58 : 96, k % 2 ? "#ffb347" : "#f7a8b8");
      g.fillStyle = "#2f9d6b";
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(x + s * 36, 252, 26, 9, s * -0.4, 0, 6.29);
        g.fill();
      }
    }
  });
  const flap = painted(256, 256, (g) => {
    g.fillStyle = "#1c1a20";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 8;
    g.strokeRect(12, 12, 232, 232);
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitText(g, "फिर", 128, 88, 84, 200, '"Yatra One", serif', "#ffd23f", null);
    fitText(g, "मिलेंगे", 128, 172, 74, 200, '"Yatra One", serif', "#ff5a6a", null);
  });
  return { back, side, flap };
}
function flowerRing(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let k = 0; k < 8; k++) {
    g.fillStyle = k % 2 ? "#ffd23f" : "#ff8a1c";
    g.beginPath();
    g.arc(x + Math.cos((k * Math.PI) / 4) * r * 0.62, y + Math.sin((k * Math.PI) / 4) * r * 0.62, r * 0.4, 0, 6.29);
    g.fill();
  }
  g.fillStyle = "#a3222c";
  g.beginPath();
  g.arc(x, y, r * 0.3, 0, 6.29);
  g.fill();
}

/** Rangoli for the clock tower square: a festival flower made of coloured powder. */
export function rangoliArt(small: boolean): CanvasTexture {
  const n = small ? 512 : 1024;
  return painted(n, n, (g) => {
    g.scale(n / 1024, n / 1024);
    g.translate(512, 512);
    const petals = (k: number, r0: number, r1: number, w: number, fill: string, core: string, turn = 0) => {
      for (let i = 0; i < k; i++) {
        g.save();
        g.rotate(((i + turn) / k) * Math.PI * 2);
        for (const [q, c] of [[1, "#fff8ea"], [0.86, fill], [0.45, core]] as const) {
          const m = (r0 + r1) / 2, h = ((r1 - r0) / 2) * q;
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(0, -(m + h));
          g.bezierCurveTo(w * q, -(m + h * 0.3), w * q, -(m - h * 0.5), 0, -(m - h));
          g.bezierCurveTo(-w * q, -(m - h * 0.5), -w * q, -(m + h * 0.3), 0, -(m + h));
          g.fill();
        }
        g.restore();
      }
    };
    const hoop = (r: number, w: number, c: string) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, 6.2832);
      g.stroke();
    };
    const dots = (k: number, r: number, q: number, c: string, turn = 0) => {
      for (let i = 0; i < k; i++) {
        const a = ((i + turn) / k) * Math.PI * 2;
        g.fillStyle = c;
        g.beginPath();
        g.arc(Math.cos(a) * r, Math.sin(a) * r, q, 0, 6.2832);
        g.fill();
      }
    };
    hoop(330, 118, "#7a1f4a");
    petals(48, 420, 506, 22, "#15907f", "#ffd23f");
    dots(48, 503, 5, "#fff8ea", 0.5);
    hoop(414, 7, "#fff8ea");
    petals(32, 336, 408, 25, "#8a3fc0", "#ff9fd0");
    petals(32, 340, 392, 13, "#ffb02e", "#fff1b8", 0.5);
    hoop(330, 7, "#fff8ea");
    hoop(302, 44, "#c4183a");
    dots(40, 302, 12, "#ffd23f");
    dots(40, 302, 5, "#fff8ea", 0.5);
    hoop(277, 6, "#fff8ea");
    petals(24, 176, 272, 34, "#ff4f8b", "#ffd0e2");
    petals(24, 192, 262, 16, "#ff8a1c", "#ffe08a", 0.5);
    hoop(174, 8, "#fff8ea");
    hoop(158, 24, "#1b57b8");
    dots(36, 158, 6, "#fff8ea");
    // Loose powder at the edges.
    for (let i = 0; i < 2600; i++) {
      const a = Math.random() * 6.2832, r = 140 + Math.random() * 372;
      g.fillStyle = ["rgba(255,248,234,.5)", "rgba(214,51,74,.45)", "rgba(255,176,46,.5)", "rgba(40,20,20,.25)"][i % 4]!;
      g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 2, 2);
    }
  });
}

/** Big wall paintings, four in one picture: peacock, elephant, sun over the lake, and a film poster. */
export function muralAtlas(small: boolean): CanvasTexture {
  const n = small ? 256 : 512;
  return painted(n * 2, n * 2, (g) => {
    g.scale(n / 512, n / 512);
    const cell = (cx: number, cy: number, draw: () => void) => {
      g.save();
      g.beginPath();
      g.rect(cx * 512, cy * 512, 512, 512);
      g.clip();
      g.translate(cx * 512, cy * 512);
      draw();
      g.restore();
    };
    const rays = (a: string, b: string, x: number, y: number, k = 28) => {
      for (let i = 0; i < k; i++) {
        g.fillStyle = i % 2 ? a : b;
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, 800, (i / k) * 6.2832, ((i + 1) / k) * 6.2832);
        g.fill();
      }
    };
    cell(0, 0, () => {
      rays("#f6c453", "#f9d67c", 256, 420);
      peacock(g, 250, 400, 2.35);
      g.fillStyle = "#a3222c";
      g.fillRect(0, 452, 512, 60);
      for (let k = 0; k < 9; k++) flowerRing(g, 32 + k * 56, 482, 22);
    });
    cell(1, 0, () => {
      g.fillStyle = "#1c6f78";
      g.fillRect(0, 0, 512, 512);
      for (let k = 0; k < 40; k++) {
        g.fillStyle = "rgba(255,226,140,.5)";
        g.beginPath();
        g.arc((k * 137) % 512, (k * 89) % 300, 3 + (k % 3), 0, 6.29);
        g.fill();
      }
      // Decorated elephant.
      g.fillStyle = "#8f97a8";
      g.beginPath();
      g.ellipse(270, 280, 150, 112, 0, 0, 6.29);
      g.fill();
      for (const x of [160, 220, 320, 376]) g.fillRect(x, 330, 46, 130);
      g.beginPath();
      g.ellipse(120, 220, 78, 82, 0, 0, 6.29);
      g.fill();
      g.lineWidth = 44;
      g.lineCap = "round";
      g.strokeStyle = "#8f97a8";
      g.beginPath();
      g.moveTo(66, 250);
      g.quadraticCurveTo(30, 350, 74, 392);
      g.stroke();
      g.fillStyle = "#7a8296";
      g.beginPath();
      g.ellipse(176, 226, 48, 70, 0.2, 0, 6.29);
      g.fill();
      g.strokeStyle = "#fff6df";
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(86, 290);
      g.quadraticCurveTo(96, 330, 60, 340);
      g.stroke();
      g.fillStyle = "#d8334a";
      g.beginPath();
      g.moveTo(190, 176);
      g.quadraticCurveTo(290, 140, 386, 190);
      g.lineTo(404, 320);
      g.quadraticCurveTo(300, 356, 200, 320);
      g.fill();
      g.strokeStyle = "#ffd23f";
      g.lineWidth = 9;
      g.stroke();
      lotus(g, 296, 292, 74);
      flowerRing(g, 116, 160, 26);
      g.fillStyle = "#1c1a20";
      g.beginPath();
      g.arc(98, 214, 8, 0, 6.29);
      g.fill();
      g.fillStyle = "#f2b632";
      g.fillRect(0, 462, 512, 50);
    });
    cell(0, 1, () => {
      rays("#ef7f45", "#f49a55", 256, 300, 36);
      g.fillStyle = "#ffe08a";
      g.beginPath();
      g.arc(256, 300, 92, 0, 6.29);
      g.fill();
      g.fillStyle = "#7b3f73";
      g.beginPath();
      g.moveTo(0, 330);
      for (let k = 0; k <= 8; k++) g.lineTo(k * 64, 300 - (k % 2) * 60);
      g.lineTo(512, 512);
      g.lineTo(0, 512);
      g.fill();
      g.fillStyle = "#1f5f86";
      g.fillRect(0, 372, 512, 140);
      for (let k = 0; k < 12; k++) {
        g.fillStyle = "rgba(255,214,130,.7)";
        g.fillRect(170 + ((k * 53) % 150), 384 + k * 10, 60, 4);
      }
      g.fillStyle = "#2b1b2f";
      g.beginPath();
      g.moveTo(320, 420);
      g.quadraticCurveTo(390, 468, 460, 420);
      g.fill();
      g.beginPath();
      g.moveTo(392, 418);
      g.lineTo(392, 312);
      g.lineTo(446, 412);
      g.fill();
    });
    cell(1, 1, () => {
      rays("#b3142d", "#d42a3f", 256, 250, 30);
      g.fillStyle = "#ffd23f";
      g.beginPath();
      g.arc(256, 236, 138, 0, 6.29);
      g.fill();
      // Hero and heroine, in bold poster shapes.
      const face = (x: number, y: number, skin: string, hair: string, lady: boolean) => {
        g.fillStyle = hair;
        g.beginPath();
        g.ellipse(x, y - 12, lady ? 66 : 56, lady ? 80 : 62, 0, 0, 6.29);
        g.fill();
        g.fillStyle = skin;
        g.beginPath();
        g.ellipse(x, y + 8, 44, 56, 0, 0, 6.29);
        g.fill();
        g.fillStyle = "#1c1216";
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(x + s * 18, y, 8, 5, 0, 0, 6.29);
          g.fill();
          g.fillRect(x + s * 18 - 12, y - 15, 24, 5);
        }
        g.fillStyle = lady ? "#c4142e" : "#7a3428";
        g.beginPath();
        g.ellipse(x, y + 36, 14, 5, 0, 0, 6.29);
        g.fill();
        if (lady) {
          g.fillStyle = "#d8142c";
          g.beginPath();
          g.arc(x, y - 22, 5, 0, 6.29);
          g.fill();
        } else {
          g.fillStyle = "#1c1216";
          g.beginPath();
          g.ellipse(x, y + 25, 18, 5, 0, 0, 6.29);
          g.fill();
        }
      };
      face(196, 226, "#d99a6c", "#1c1216", false);
      face(318, 236, "#e9b384", "#2b1410", true);
      g.fillStyle = "#14506b";
      g.fillRect(0, 372, 512, 140);
      g.textAlign = "center";
      g.textBaseline = "middle";
      fitText(g, "दिल का रिक्शा", 256, 422, 74, 480, '"Yatra One", serif', "#ffd23f", "#7a0f1c", 5);
      fitText(g, "Silver Jubilee · 4 Shows Daily", 256, 482, 27, 470, '"Baloo 2", sans-serif', "#fff6df", null);
    });
  });
}

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, max: number, font: string, ink: string, shadow: string | null, drop = 5) {
  g.font = `${size}px ${font}`;
  const w = g.measureText(text).width;
  if (w > max) g.font = `${Math.floor((size * max) / w)}px ${font}`;
  if (shadow) {
    g.fillStyle = shadow;
    g.fillText(text, x + drop * 0.8, y + drop);
  }
  g.fillStyle = ink;
  g.fillText(text, x, y);
}

function flower(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let k = 0; k < 6; k++) {
    g.beginPath();
    g.arc(x + Math.cos((k * Math.PI) / 3) * r * 0.62, y + Math.sin((k * Math.PI) / 3) * r * 0.62, r * 0.42, 0, Math.PI * 2);
    g.fill();
  }
}
