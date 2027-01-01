import "@fontsource/yatra-one/latin.css";
import "@fontsource/yatra-one/devanagari.css";
import "@fontsource/baloo-2/latin-500.css";
import "@fontsource/baloo-2/latin-700.css";
import "@fontsource/baloo-2/devanagari-500.css";
import "./styles.css";
import { connect } from "./portal";
import { loadPaintFonts } from "./render/signs";

async function boot() {
  // The game reads the save as soon as it starts, so the account must be ready first.
  const [{ Game }] = await Promise.all([import("./game"), connect(), loadPaintFonts()]);
  // Let the loading picture appear before the city is built.
  await new Promise((r) => setTimeout(r, 30));
  const game = new Game(document.getElementById("view") as HTMLCanvasElement);
  await game.prepare();
  game.start();
  if (import.meta.env.DEV) Object.assign(window, { game, dev: (await import("./dev")).helpers(game) });
}

boot().catch((e: unknown) => {
  console.error(e);
  document.body.dataset.screen = "broken";
});
