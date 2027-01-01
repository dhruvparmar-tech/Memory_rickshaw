/** Keyboard on computers; a steering pad and pedals on phones. Both can be used at any time. */
import type { SkyInput } from "./sim/sky/rig";

export interface Actions {
  horn(): void;
  recover(): void;
  pause(): void;
  mute(): void;
  touch(): void;
  /** Someone drives with a keyboard, so the buttons for thumbs can go. */
  keys(): void;
  camera(): void;
  map(): void;
  /** Enter on the title or pause screen. */
  enter(): void;
}
const HOLD: Record<string, "left" | "right" | "go" | "back" | "drift" | "nitro"> = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "go", KeyW: "go", ArrowDown: "back", KeyS: "back", Space: "drift", ShiftLeft: "nitro", ShiftRight: "nitro",
};

export class Input {
  private readonly held = new Set<string>();
  private wheel: { id: number; x: number } | null = null;
  private wheelSteer = 0;
  private readonly pedals = new Map<number, string>();
  enabled = false;

  constructor(private readonly ui: { pad: HTMLElement; knob: HTMLElement; pedals: HTMLElement }, private readonly act: Actions) {
    addEventListener("keydown", (e) => this.key(e, true));
    addEventListener("keyup", (e) => this.key(e, false));
    addEventListener("blur", () => this.release());
    addEventListener("pointerdown", (e) => e.pointerType === "touch" && act.touch(), { passive: true });
    // Stop the browser from zooming or opening a menu during a long press.
    for (const el of [ui.pad, ui.pedals]) el.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("dblclick", (e) => e.preventDefault());
    this.steering();
    this.feet();
  }

  read(): SkyInput {
    if (!this.enabled) return { steer: 0, throttle: 0, drift: false, nitro: false };
    const has = (n: string) => [...this.held].some((k) => HOLD[k] === n);
    const foot = (n: string) => [...this.pedals.values()].includes(n);
    const keys = (has("right") ? 1 : 0) - (has("left") ? 1 : 0);
    const drift = has("drift") || foot("drift");
    return {
      steer: keys || this.wheelSteer,
      throttle: has("back") || foot("brake") ? -1 : has("go") || foot("go") || foot("drift") || foot("nitro") ? 1 : 0,
      drift,
      nitro: has("nitro") || foot("nitro"),
    };
  }

  release() {
    this.held.clear();
    this.pedals.clear();
    this.wheel = null;
    this.wheelSteer = 0;
    this.show();
  }

  private key(e: KeyboardEvent, down: boolean) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Somebody writes a name or a code; only Escape still belongs to the game.
    if (e.target instanceof HTMLInputElement && e.target.type === "text" && e.code !== "Escape") return;
    if (HOLD[e.code]) {
      if (down) {
        this.held.add(e.code);
        this.act.keys();
      }
      else this.held.delete(e.code);
      // Arrow keys and Space must not scroll the page the game is embedded in.
      if (this.enabled) e.preventDefault();
      return;
    }
    if (!down || e.repeat) return;
    if (e.code === "Enter" && !this.enabled && !(document.activeElement instanceof HTMLButtonElement)) return this.act.enter();
    // Escape also closes the full screen in a browser; a pause at that moment is welcome.
    if (e.code === "KeyP" || e.code === "Escape") this.act.pause();
    if (e.code === "KeyM") this.act.mute();
    if (!this.enabled) return;
    if (e.code === "Enter") return this.act.enter();
    if (e.code === "KeyH") this.act.horn();
    if (e.code === "KeyR") this.act.recover();
    if (e.code === "KeyC") this.act.camera();
    if (e.code === "KeyN") this.act.map();
  }

  private steering() {
    const { pad } = this.ui;
    const move = (e: PointerEvent) => {
      if (this.wheel?.id !== e.pointerId) return;
      const raw = (e.clientX - this.wheel.x) / 58;
      this.wheelSteer = Math.max(-1, Math.min(1, Math.sign(raw) * Math.max(0, Math.abs(raw) - 0.06)));
      this.show();
    };
    const end = (e: PointerEvent) => {
      if (this.wheel?.id !== e.pointerId) return;
      this.wheel = null;
      this.wheelSteer = 0;
      this.show();
    };
    pad.addEventListener("pointerdown", (e) => {
      if (this.wheel) return;
      e.preventDefault();
      capture(pad, e);
      this.wheel = { id: e.pointerId, x: e.clientX };
      const box = pad.getBoundingClientRect();
      pad.style.setProperty("--x", `${e.clientX - box.left}px`);
      pad.style.setProperty("--y", `${e.clientY - box.top}px`);
      this.show();
    });
    pad.addEventListener("pointermove", move);
    pad.addEventListener("pointerup", end);
    pad.addEventListener("pointercancel", end);
  }

  /** The right thumb can slide from GO to DRIFT without lifting. */
  private feet() {
    const { pedals } = this.ui;
    const at = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-pedal]");
      return el?.dataset.pedal;
    };
    pedals.addEventListener("pointerdown", (e) => {
      const p = at(e);
      if (!p) return;
      e.preventDefault();
      capture(pedals, e);
      if (p === "horn") return this.act.horn();
      this.pedals.set(e.pointerId, p);
      this.show();
    });
    pedals.addEventListener("pointermove", (e) => {
      if (!this.pedals.has(e.pointerId)) return;
      const p = at(e);
      if (p && p !== "horn") this.pedals.set(e.pointerId, p);
      this.show();
    });
    const up = (e: PointerEvent) => {
      this.pedals.delete(e.pointerId);
      this.show();
    };
    pedals.addEventListener("pointerup", up);
    pedals.addEventListener("pointercancel", up);
  }

  private show() {
    this.ui.pad.classList.toggle("on", !!this.wheel);
    this.ui.knob.style.transform = `translate(${this.wheelSteer * 46}px, 0) rotate(${this.wheelSteer * 70}deg)`;
    const on = new Set(this.pedals.values());
    this.ui.pedals.querySelectorAll<HTMLElement>("[data-pedal]").forEach((b) => b.classList.toggle("on", on.has(b.dataset.pedal!)));
  }
}

function capture(el: HTMLElement, e: PointerEvent) {
  try {
    el.setPointerCapture(e.pointerId);
  } catch { /* The finger may already be gone. */ }
}
