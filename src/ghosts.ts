/** Where ghosts are kept: two for every track on this device, the best run and the last one. They are not part of the save. */
import { storage } from "./portal";
import { Ghost, type GhostFile } from "./sim/ghost";

export type GhostChoice = "best" | "last" | "off";
const INDEX = "memory-rickshaw:ghosts", key = (track: string, which: "best" | "last") => `memory-rickshaw:ghost:${track}:${which}`;
const index = (): string[] => {
  try {
    const l = JSON.parse(storage.get(INDEX) ?? "[]") as unknown;
    return Array.isArray(l) ? l.filter((q): q is string => typeof q === "string") : [];
  } catch {
    return [];
  }
};
const read = (k: string): Ghost | null => {
  try {
    return Ghost.read(JSON.parse(storage.get(k) ?? "null"));
  } catch {
    return null;
  }
};
export const ghosts = {
  /** The one to race against. Without a last run the best one is used. */
  get: (track: string, which: GhostChoice): Ghost | null => (which === "off" ? null : (which === "last" ? read(key(track, "last")) : null) ?? read(key(track, "best"))),
  /** Keeps every finished run as the last one, and as the best one if it was. Returns true for a new best ghost. */
  put(track: string, file: GhostFile): boolean {
    const text = JSON.stringify(file), best = read(key(track, "best")), better = !best || file.time < best.time;
    storage.set(key(track, "last"), text);
    if (better) storage.set(key(track, "best"), text);
    const l = index();
    if (!l.includes(track)) storage.set(INDEX, JSON.stringify([...l, track]));
    return better;
  },
  count: () => index().length,
  clear() {
    for (const t of index()) for (const w of ["best", "last"] as const) storage.set(key(t, w), "");
    storage.set(INDEX, "[]");
  },
};
