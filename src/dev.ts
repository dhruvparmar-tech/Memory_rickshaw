/** Helpers for trying things in the browser console while developing. Not part of the finished build. */
import type { Game } from "./game";
import { ALL_LEVELS } from "./sim/sky/levels";
import { robot } from "./sim/sky/run";
import type { SkyInput } from "./sim/sky/rig";

/** `dev.hold()` stops the clock; then `dev.run(2)` plays two seconds, and a robot drives in the sky. */
export function helpers(game: Game) {
  const g = game as unknown as { input: { read(): SkyInput }; togglePause(): void };
  const none: SkyInput = { steer: 0, throttle: 0, drift: false, nitro: false };
  const dev = {
    pad: null as SkyInput | null,
    auto: null as (() => SkyInput) | null,
    hold() {
      game.stage.renderer.setAnimationLoop(null);
      g.togglePause = () => {};
      g.input.read = () => dev.pad ?? dev.auto?.() ?? (game.sky.run && game.mode === "play" ? robot(game.sky.run) : none);
      return "held";
    },
    run(s: number) {
      for (let t = 0; t < s; t += 1 / 30) game.advance(1 / 30);
      return game.mode;
    },
    until(f: () => boolean, most = 90) {
      let t = 0;
      for (; !f() && t < most; t += 1 / 30) game.advance(1 / 30);
      return Math.round(t * 10) / 10;
    },
    open() {
      for (const l of ALL_LEVELS) game.save.sky.best[l.id] ??= { time: 999, score: 0, medal: 0 };
    },
  };
  return dev;
}
