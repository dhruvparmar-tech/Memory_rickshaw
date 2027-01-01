/**
 * The referee of an online derby. What a player sees of the others is always a little old, so the player's game says
 * "I drove into them", and the referee looks up where both really were and how fast. Only its own numbers decide what hurts.
 */
import { crash, HARD, type Body } from "../sim/sky/derby";
import { levelOf, type DerbyId } from "../sim/sky/levels";
import { arenaOf, COUNTDOWN, nearest, seat } from "../sim/sky/run";
import type { Layout } from "../sim/sky/track";
import { add, dot, len, mul, sub, unit, type V3 } from "../sim/sky/vec";
import type { Pose, ToClient } from "./protocol";

/** How old the picture on somebody's screen can be, in ms. */
const OLD = 650;
/** Metres between two middles that can still be a crash: two bodies, and what a screen may be wrong by. */
const REACH = 3.35 + 2.6;
/** Both games see the same crash a moment apart; it counts once. */
const ONCE = 700;
/** Time to look at the end, in ms. */
const LOOK = 1600;

interface Step { t: number; p: V3; fwd: V3 }
export interface Brawler { id: number; health: number; /** Time on the server's clock. */ out: number | null; left: boolean; dealt: number; wrecks: number; last: number; trail: Step[]; rest: number; home: V3 }

export class Arena {
  readonly all: Brawler[];
  private readonly layout: Layout;
  private readonly limit: number;
  private readonly met = new Map<string, number>();
  private ended = 0;
  constructor(id: DerbyId, ids: readonly number[], private readonly start: number) {
    const l = levelOf(id);
    this.layout = l.draw();
    this.limit = l.limit ?? 90;
    this.all = ids.map((q, i) => ({ id: q, health: 100, out: null, left: false, dealt: 0, wrecks: 0, last: 0, trail: [], rest: 0, home: seat(this.layout, i, ids.length).p }));
  }
  private of(id: number) {
    return this.all.find((f) => f.id === id);
  }
  health(id: number) {
    return this.of(id)?.health ?? 0;
  }
  home(id: number): V3 {
    return this.of(id)?.home ?? [0, 0, 0];
  }
  /** Put back: the way to there was not driven. */
  forget(id: number) {
    const f = this.of(id);
    if (f) f.trail = [];
  }
  /** Inside the walls, and not under the floor or above the sky. */
  inside(p: readonly [number, number, number]): boolean {
    const { c, sides } = arenaOf(this.layout), d = sub([...p], c.p);
    return d[1] > -4 && d[1] < 60 && sides.every(([axis, most]) => Math.abs(dot(d, axis)) < most + 2);
  }

  /** A new position. Drums and beams are checked here, so nobody can keep quiet about them. `clock`: seconds since "go", or null before it. */
  pose(id: number, t: number, q: Pose, clock: number | null): ToClient[] {
    const f = this.of(id);
    if (!f) return [];
    const was = f.trail.at(-1), now: Step = { t, p: [q[0], q[1], q[2]], fwd: [q[3], q[4], q[5]] };
    if (was && t <= was.t) return [];
    f.trail.push(now);
    while (f.trail.length > 3 && f.trail[0]!.t < t - OLD * 2) f.trail.shift();
    if (this.ended || clock === null || !was || f.out !== null || t < f.rest) return [];
    const v = this.speed(f, was.t);
    for (let k = 1; k <= 4; k++) {
      const at = add(mul(was.p, 1 - k / 4), now.p, k / 4), c = add(at, [0, 1, 0], 0.95), time = clock + COUNTDOWN - ((t - was.t) / 1000) * (1 - k / 4);
      for (const m of this.layout.moving) {
        const { d, far, speed } = nearest(m, c, time);
        // The game pushes the rickshaw away at once, so between two messages we may only see it very close.
        if (far > m.r + 1.05 + 0.45) continue;
        const n = unit([d[0], 0, d[2]], mul(now.fwd, -1)), force = -dot(sub(v, speed), n);
        if (force < 2) continue;
        f.rest = t + ONCE;
        const hurt = Math.max(2, Math.min(14, force * 0.7));
        return [{ t: "smack", a: id, b: 0, f: round(force), n: [round(n[0]), round(n[2])], push: 0, d: [round(hurt), 0] }, ...this.hurt(f, hurt, null, t)];
      }
    }
    return [];
  }

  /** Somebody says: I drove into them, at time `t` on my screen. */
  ram(by: number, to: number, t: number, hint: readonly [number, number], now: number): ToClient[] {
    const a = this.of(by), b = this.of(to);
    if (this.ended || !a || !b || a === b || a.out !== null || !a.trail.length || !b.trail.length) return [];
    const key = by < to ? `${by}|${to}` : `${to}|${by}`;
    if (now - (this.met.get(key) ?? -1e9) < ONCE) return [];
    // Me: now. Them: where they were at the moment that my screen showed.
    const me = this.at(a, t);
    let near = 1e9, when = t;
    for (let old = 0; old <= OLD; old += 50) {
      const d = len(sub(me.p, this.at(b, t - old).p));
      if (d < near) [near, when] = [d, t - old];
    }
    if (near > REACH) return [];
    const them = this.at(b, when), n: V3 = [hint[0], 0, hint[1]], real = sub(me.p, them.p);
    // The direction comes from the game, which saw it best, but it has to fit what we know.
    if (Math.hypot(real[0], real[2]) > 2.6 && dot(unit([real[0], 0, real[2]]), n) < 0.2) return [];
    const A: Body = { p: me.p, fwd: me.fwd, v: this.speed(a, t) }, B: Body = { p: them.p, fwd: them.fwd, v: this.speed(b, when) }, c = crash(A, B, n);
    if (c.closing < HARD) return [];
    this.met.set(key, now);
    const out: ToClient[] = [{ t: "smack", a: by, b: to, f: round(c.closing), n: [round(n[0]), round(n[2])], push: round(c.pushB), d: [round(c.hurtA), round(c.hurtB)] }];
    // Both are hurt at the same moment, so the order of the two lines must not decide who wins a last crash.
    const both = a.health <= c.hurtA && b.health <= c.hurtB && b.out === null;
    out.push(...this.hurt(b, c.hurtB, a, now));
    if (!both) out.push(...this.hurt(a, c.hurtA, b, now));
    return out;
  }
  private hurt(f: Brawler, d: number, by: Brawler | null, now: number): ToClient[] {
    if (f.out !== null || d <= 0) return [];
    if (by) {
      by.dealt += Math.min(d, f.health);
      f.last = by.id;
    }
    f.health = Math.max(0, f.health - d);
    return f.health > 0 ? [] : this.wreck(f, now);
  }
  private wreck(f: Brawler, now: number): ToClient[] {
    f.out = now;
    f.health = 0;
    const by = this.of(f.last);
    if (by && by !== f) by.wrecks++;
    return [{ t: "wreck", id: f.id, by: f.last }];
  }
  /** Gone for good. */
  quit(id: number, now: number): ToClient[] {
    const f = this.of(id);
    if (!f || f.left) return [];
    f.left = true;
    if (f.out !== null || this.ended) return [];
    f.last = 0;
    return this.wreck(f, now);
  }

  /** True a moment after the last crash, so everybody sees it. From the crash on, nothing changes any more. */
  over(now: number) {
    if (!this.ended && (this.all.filter((f) => f.out === null).length < 2 || now > this.start + this.limit * 1000)) this.ended = now;
    return this.ended > 0 && now - this.ended >= LOOK;
  }
  /** Who is still rolling first: whole doors and hard hits both count, so hiding in a corner does not win. Then who lasted longest. */
  order(): Brawler[] {
    return [...this.all].sort((a, b) => Number(a.left) - Number(b.left) || (b.out ?? 1e15) - (a.out ?? 1e15) || b.health + b.dealt - a.health - a.dealt);
  }
  lasted(f: Brawler, now: number) {
    return Math.max(0, Math.min(f.out ?? (this.ended || now), this.start + this.limit * 1000) - this.start) / 1000;
  }

  private at(f: Brawler, t: number): { p: V3; fwd: V3 } {
    const q = f.trail;
    let i = q.length - 1;
    while (i > 0 && q[i]!.t > t) i--;
    const a = q[i]!, b = q[i + 1];
    if (b && t > a.t) {
      const k = (t - a.t) / (b.t - a.t);
      return { p: add(mul(a.p, 1 - k), b.p, k), fwd: unit(add(mul(a.fwd, 1 - k), b.fwd, k), a.fwd) };
    }
    // Newer than our last message: it went on a little, but not for long.
    if (!b && t > a.t) return { p: add(a.p, this.speed(f, a.t), Math.min(0.12, (t - a.t) / 1000)), fwd: a.fwd };
    return a;
  }
  /** Speed just before a moment, from where it really was. Whatever a game says about its speed does not count. */
  private speed(f: Brawler, t: number): V3 {
    const q = f.trail;
    let i = q.length - 1;
    while (i > 1 && q[i]!.t > t) i--;
    let j = i;
    while (j > 0 && q[i]!.t - q[j]!.t < 120) j--;
    const dt = (q[i]!.t - q[j]!.t) / 1000;
    if (dt < 0.02) return [0, 0, 0];
    const v = mul(sub(q[i]!.p, q[j]!.p), 1 / dt), fast = len(v);
    return fast > 60 ? mul(v, 60 / fast) : v;
  }
}
const round = (v: number) => Math.round(v * 100) / 100;
