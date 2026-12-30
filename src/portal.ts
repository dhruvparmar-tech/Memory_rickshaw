/**
 * The connection to CrazyGames: progress in the player's account, sound settings, breaks for ads and what kind of device it is.
 * Only the build from `npm run crazygames` loads their script. Everywhere else, or when it cannot load, the game plays
 * the same without it. Docs: https://docs.crazygames.com/sdk/intro/
 */
interface Settings { muteAudio: boolean }
interface SDK {
  init(): Promise<void>;
  readonly environment: "crazygames" | "local" | "disabled" | "uninitialized";
  readonly ad: { requestAd(type: "midgame", on: { adStarted(): void; adFinished(): void; adError(e: { code: string; message: string }): void }): void };
  readonly game: {
    readonly settings: Settings;
    addSettingsChangeListener(f: (s: Settings) => void): void;
    gameplayStart(): void;
    gameplayStop(): void;
    loadingStart(): void;
    loadingStop(): void;
    happytime(): void;
    reportGameCompletedPercentage(percent: number): void;
  };
  readonly user: { readonly systemInfo: { device?: { type: "desktop" | "tablet" | "mobile" } }; addAuthListener(f: (user?: unknown) => void): void };
  readonly data: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}

let sdk: SDK | null = null;
/** What the player does, what CrazyGames was told last, and when. */
let playing = false, told = false, toldAt = -1e9;
let later: ReturnType<typeof setTimeout> | undefined;

/** They ignore calls that follow each other within a second, so a quick pause is reported a moment later. */
function tell() {
  clearTimeout(later);
  if (!sdk || playing === told) return;
  const wait = toldAt + 1100 - Date.now();
  if (wait > 0) return void (later = setTimeout(tell, wait));
  told = playing;
  toldAt = Date.now();
  ask((s) => (told ? s.game.gameplayStart() : s.game.gameplayStop()), undefined);
}

/** Never let a problem on the website stop the game. */
function ask<T>(f: (s: SDK) => T, otherwise: T): T {
  if (!sdk) return otherwise;
  try {
    return f(sdk);
  } catch (e) {
    console.warn("CrazyGames:", e);
    return otherwise;
  }
}

/** Wait for CrazyGames before anything is read from the save. */
export async function connect(wait = 10_000) {
  const s = (globalThis as { CrazyGames?: { SDK?: SDK } }).CrazyGames?.SDK;
  if (!s) return;
  try {
    const ok = await Promise.race([s.init().then(() => true), new Promise<false>((r) => setTimeout(() => r(false), wait))]);
    // On other websites their script loads, but nothing in it may be used.
    if (!ok || (s.environment !== "crazygames" && s.environment !== "local")) return;
    sdk = s;
  } catch (e) {
    return console.warn("CrazyGames:", e);
  }
  ask((q) => q.game.loadingStart(), undefined);
  // Someone who logs in during the game may already have progress in their account. Start again with it, instead of writing over it.
  ask((q) => q.user.addAuthListener((user) => user && location.reload()), undefined);
}

export const portal = {
  loaded: () => ask((s) => s.game.loadingStop(), undefined),
  /** The player is driving, or has stopped for a menu. */
  play(on: boolean) {
    playing = on;
    tell();
  },
  /** Confetti on the website: only for the end of the whole story. */
  celebrate: () => ask((s) => s.game.happytime(), undefined),
  progress: (share: number) => ask((s) => s.game.reportGameCompletedPercentage(Math.round(share * 100)), undefined),
  /** Tells you now, and again each time, if the website wants silence. */
  onMute(f: (mute: boolean) => void) {
    ask((s) => {
      f(!!s.game.settings.muteAudio);
      s.game.addSettingsChangeListener((q) => f(!!q.muteAudio));
    }, undefined);
  },
  /** Has a touch screen as its main control. A small window or a laptop with a touch screen is not a phone. */
  isPhone(): boolean {
    const type = ask((s) => s.user.systemInfo.device?.type, undefined);
    return type ? type !== "desktop" : matchMedia("(pointer: coarse)").matches;
  },
  /**
   * A short break between two stories. `silence(true)` is called only if an ad really starts; `done` is always called, once.
   * CrazyGames decides if there is an ad at all.
   */
  pauseForAd(silence: (on: boolean) => void, done: () => void, wait = 6000) {
    if (!sdk) return done();
    let open = true, started = false;
    const end = () => {
      clearTimeout(timer);
      silence(false);
      if (open) done();
      open = false;
    };
    // If no answer comes, the player must not wait for ever.
    const timer = setTimeout(() => !started && end(), wait);
    try {
      sdk.ad.requestAd("midgame", {
        adStarted: () => {
          started = true;
          silence(true);
        },
        adFinished: end,
        adError: end,
      });
    } catch (e) {
      console.warn("CrazyGames:", e);
      end();
    }
  },
};

/** Where progress is kept: in the CrazyGames account when there is one, otherwise in this browser. */
export const storage = {
  get(key: string): string | null {
    if (sdk) try {
      return sdk.data.getItem(key);
    } catch { /* The data module is switched off for this game. Use the browser. */ }
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    if (sdk) try {
      return sdk.data.setItem(key, value);
    } catch { /* As above. */ }
    try {
      localStorage.setItem(key, value);
    } catch { /* Private windows may refuse to store it. The game still works. */ }
  },
};
