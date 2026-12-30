import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ad = { adStarted(): void; adFinished(): void; adError(e: object): void };
function fake(o: { environment?: string; data?: "off"; init?: () => Promise<void> } = {}) {
  const log: string[] = [], account = new Map<string, string>();
  const at: { ad?: Ad; mute?: (s: { muteAudio: boolean }) => void } = {};
  const off = () => {
    throw { code: "dataModuleDisabled" };
  };
  const SDK = {
    init: o.init ?? (async () => {}), environment: o.environment ?? "crazygames",
    ad: { requestAd: (_: string, on: Ad) => void (at.ad = on) },
    game: {
      settings: { muteAudio: true }, addSettingsChangeListener: (f: typeof at.mute) => void (at.mute = f),
      ...Object.fromEntries(["gameplayStart", "gameplayStop", "loadingStart", "loadingStop", "happytime"].map((n) => [n, () => log.push(n)])),
      reportGameCompletedPercentage: (n: number) => log.push(`done ${n}`),
    },
    user: { systemInfo: { device: { type: "desktop" } }, addAuthListener: () => {} },
    data: o.data === "off" ? { getItem: off, setItem: off } : { getItem: (k: string) => account.get(k) ?? null, setItem: (k: string, v: string) => void account.set(k, v) },
  };
  vi.stubGlobal("CrazyGames", { SDK });
  return { log, account, at };
}
const local = new Map<string, string>();
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  local.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v) });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const open = async () => {
  const m = await import("../src/portal");
  await m.connect();
  return m;
};

describe("without CrazyGames", () => {
  it("plays and saves in the browser, and a break ends at once", async () => {
    const { portal, storage } = await open(), done = vi.fn();
    storage.set("a", "1");
    expect(local.get("a")).toBe("1");
    portal.play(true);
    portal.pauseForAd(vi.fn(), done);
    expect(done).toHaveBeenCalledOnce();
    expect(portal.isPhone()).toBe(true);
  });
  it("uses nothing from their script on other websites", async () => {
    const { log } = fake({ environment: "disabled" });
    const { portal, storage } = await open();
    portal.play(true);
    storage.set("a", "1");
    expect(log).toEqual([]);
    expect(local.get("a")).toBe("1");
  });
  it("starts even if they never answer", async () => {
    fake({ init: () => new Promise(() => {}) });
    const m = await import("../src/portal"), ready = vi.fn();
    void m.connect().then(ready);
    await vi.advanceTimersByTimeAsync(10_100);
    expect(ready).toHaveBeenCalled();
  });
});

describe("on CrazyGames", () => {
  it("keeps progress in the account only", async () => {
    const { account } = fake();
    const { storage } = await open();
    storage.set("a", "1");
    expect([account.get("a"), storage.get("a"), local.size]).toEqual(["1", "1", 0]);
  });
  it("still saves when the data module was not switched on", async () => {
    fake({ data: "off" });
    const { storage } = await open();
    storage.set("a", "1");
    expect(storage.get("a")).toBe("1");
  });
  it("reports start and stop once each, and believes them about the device", async () => {
    const { log } = fake();
    const { portal } = await open();
    portal.loaded();
    for (const on of [false, true, true]) portal.play(on);
    // Too quick for them: only the last word counts.
    for (const on of [false, true, false]) portal.play(on);
    expect(log).toEqual(["loadingStart", "loadingStop", "gameplayStart"]);
    await vi.advanceTimersByTimeAsync(1200);
    portal.progress(0.3);
    expect(log).toEqual(["loadingStart", "loadingStop", "gameplayStart", "gameplayStop", "done 30"]);
    expect(portal.isPhone()).toBe(false);
  });
  it("follows the mute setting of the website", async () => {
    const { at } = fake(), heard: boolean[] = [];
    const { portal } = await open();
    portal.onMute((m) => heard.push(m));
    at.mute!({ muteAudio: false });
    expect(heard).toEqual([true, false]);
  });
  it("silences the game only while an ad really plays, then goes on once", async () => {
    const { at } = fake(), sound = vi.fn(), done = vi.fn();
    const { portal } = await open();
    portal.pauseForAd(sound, done);
    expect(sound).not.toHaveBeenCalled();
    at.ad!.adStarted();
    await vi.advanceTimersByTimeAsync(40_000);
    expect(done).not.toHaveBeenCalled();
    at.ad!.adFinished();
    at.ad!.adFinished();
    expect(sound.mock.calls[0]).toEqual([true]);
    expect(sound.mock.lastCall).toEqual([false]);
    expect(done).toHaveBeenCalledOnce();
  });
  it("goes on when there is no ad, or no answer", async () => {
    const { at } = fake(), a = vi.fn(), b = vi.fn();
    const { portal } = await open();
    portal.pauseForAd(vi.fn(), a);
    at.ad!.adError({ code: "adsDisabled" });
    expect(a).toHaveBeenCalledOnce();
    portal.pauseForAd(vi.fn(), b);
    await vi.advanceTimersByTimeAsync(6100);
    expect(b).toHaveBeenCalledOnce();
  });
});
