/** Time of day and weather, without any graphics: what the sky is doing now, and what that does to your tyres. */
import { Rng } from "./rng";

export type Sky = "clear" | "cloudy" | "rain" | "heavy" | "fog" | "storm";
export interface Air {
  /** All from 0 to 1. */
  cloud: number;
  rain: number;
  fog: number;
  /** How wet the road is. It dries slowly. */
  wet: number;
  wind: number;
}
const WANT: Record<Sky, Omit<Air, "wet">> = {
  clear: { cloud: 0, rain: 0, fog: 0, wind: 0.1 }, cloudy: { cloud: 0.75, rain: 0, fog: 0.08, wind: 0.3 }, rain: { cloud: 0.85, rain: 0.45, fog: 0.16, wind: 0.35 },
  heavy: { cloud: 1, rain: 1, fog: 0.34, wind: 0.6 }, fog: { cloud: 0.45, rain: 0, fog: 1, wind: 0.05 }, storm: { cloud: 1, rain: 1, fog: 0.3, wind: 1 },
};
export const SKY_NAME: Record<Sky, string> = { clear: "Clear sky", cloudy: "Clouds", rain: "Rain", heavy: "Heavy rain", fog: "Fog", storm: "Storm" };
/** What can follow what: a storm never comes out of a blue sky. */
const NEXT: Record<Sky, readonly Sky[]> = {
  clear: ["cloudy", "cloudy", "fog", "clear"], cloudy: ["rain", "clear", "clear", "heavy"], rain: ["heavy", "cloudy", "clear"], heavy: ["storm", "rain", "cloudy"], storm: ["heavy", "rain"], fog: ["clear", "cloudy"],
};
/** Seconds for a whole day. */
export const DAY = 720;

export class Weather {
  now: Sky = "clear";
  readonly air: Air = { cloud: 0, rain: 0, fog: 0, wet: 0, wind: 0.1 };
  /** 0 to 24. */
  hour = 15.6;
  /** Counts down after a lightning flash; the thunder comes later. */
  flash = 0;
  thunder = false;
  private left = 90;
  private strike = 6;
  private rng: Rng;
  constructor(seed = Date.now()) {
    this.rng = new Rng(seed);
  }
  set(s: Sky, atOnce = false) {
    this.now = s;
    this.left = this.rng.range(70, 150);
    if (atOnce) Object.assign(this.air, WANT[s], { wet: WANT[s].rain > 0 ? 1 : 0 });
  }
  /** `changing`: the weather goes its own way. `clock`: the day goes on. */
  step(dt: number, changing: boolean, clock: boolean) {
    if (clock) this.hour = (this.hour + (dt * 24) / DAY) % 24;
    if (changing && (this.left -= dt) <= 0) this.set(this.rng.pick(NEXT[this.now]));
    const a = this.air, w = WANT[this.now], k = 1 - Math.exp(-dt / 5);
    for (const q of ["cloud", "rain", "fog", "wind"] as const) a[q] += (w[q] - a[q]) * k;
    a.wet += ((a.rain > 0.08 ? 1 : 0) - a.wet) * (1 - Math.exp(-dt / (a.rain > 0.08 ? 9 - a.rain * 4 : 28)));
    this.flash = Math.max(0, this.flash - dt);
    this.thunder = false;
    if (this.now === "storm" && a.rain > 0.5 && (this.strike -= dt) <= 0) {
      this.strike = this.rng.range(5, 14);
      this.flash = 0.45;
      this.thunder = true;
    }
  }
  /** Grip and brakes on a wet road: you feel it, but you never lose the rickshaw. */
  get grip() {
    return 1 - 0.3 * this.air.wet;
  }
}
export const clockText = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, "0")}`;
