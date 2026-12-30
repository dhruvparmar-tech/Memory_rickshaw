/**
 * Passengers and rides, without any graphics: who is waiting where, what they say,
 * what must be collected in their memory, and how much they pay.
 */
import { HALF_X, ROAD_X, type CityPlan } from "./plan";
import { Rng } from "./rng";

export type StoryId = "dadi" | "captain" | "chintu" | "gulabo" | "pemba" | "zoya" | "devaki" | "rosie" | "meera" | "baba";
/** Numbers match WORLD in render/surfaces.ts. */
export type MemoryWorld = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type PieceKind = "diya" | "bottle" | "star" | "paint" | "bell" | "coin" | "calf" | "reel" | "satellite";

/** A place to stop. The ring is on the road; the person stands on the footpath. */
export interface Stop { name: string; x: number; z: number; px: number; pz: number }
export interface Piece { x: number; z: number; /** Height above the road. */ y: number; kind: PieceKind; /** It rolls between its place and this one, so you have to chase it. */ run?: { x: number; z: number } }
export interface Story {
  id: StoryId;
  name: string;
  title: string;
  world: MemoryWorld;
  from: Stop;
  to: Stop;
  pieces: Piece[];
  /** "diyas", "bottles"… and what to do with them. */
  piece: string;
  goal: string;
  /** Seconds for the time star. */
  par: number;
  fare: number;
  souvenir: string;
  lines: { hello: string; start: string; first: string; half: string; last: string; arrive: string; bye: string };
}

const st = (name: string, x: number, z: number, px: number, pz: number): Stop => ({ name, x, z, px, pz });
const diya = (x: number, z: number): Piece => ({ x, z, y: 0, kind: "diya" });
const bottle = (x: number, z: number): Piece => ({ x, z, y: 0.9, kind: "bottle" });
const star = (x: number, z: number, y = 1.1): Piece => ({ x, z, y, kind: "star" });
const paint = (x: number, z: number): Piece => ({ x, z, y: 0, kind: "paint" });
const bell = (x: number, z: number): Piece => ({ x, z, y: 0, kind: "bell" });
const coin = (x: number, z: number): Piece => ({ x, z, y: 1.3, kind: "coin" });
const calf = (x: number, z: number): Piece => ({ x, z, y: 0, kind: "calf" });
const reel = (x: number, z: number, x2: number, z2: number): Piece => ({ x, z, y: 0, kind: "reel", run: { x: x2, z: z2 } });
const sat = (x: number, z: number, y = 1.3): Piece => ({ x, z, y, kind: "satellite" });

export const STORIES: Record<StoryId, Story> = {
  dadi: {
    id: "dadi", name: "Dadi Saraswati", title: "The Night of Lamps", world: 1,
    from: st("Potter's Lane", -130, -155, -136.6, -155), to: st("Shiv Mandir", 77, -120, 77, -127),
    pieces: [diya(-130, -92), diya(-104, -45), diya(-68, -45), diya(-45, -84), diya(0, -120), diya(45, -156), diya(78, -190), diya(110, -152)],
    piece: "Lamps lit", goal: "Drive past the big lamps to light them", par: 80, fare: 60, souvenir: "Fairy lights at the clock tower",
    lines: {
      hello: "Beta, will you take me to the temple? I walked there every Diwali.",
      start: "Oh! This is my street… the Diwali of 1970! But the lamps are not lit yet.",
      first: "Arre wah! Did you see that? Just like my father used to do it.",
      half: "My sisters and I ran from door to door with a plate of sweets.",
      last: "Every lamp is burning! Now quickly, the temple. The fireworks are starting!",
      arrive: "Look at the sky, beta. I had forgotten how bright it was.",
      bye: "Keep a little of this light. A city should never forget its Diwali.",
    },
  },
  captain: {
    id: "captain", name: "Captain D'Souza", title: "The Sea Came Home", world: 2,
    from: st("Boat Street", 190, -82, 181.4, -82), to: st("Lake Ghat", 201, 10, 205, 10),
    pieces: [bottle(190, -28), bottle(150, -45), bottle(110, -86), bottle(78, -120), bottle(45, -84), bottle(45, -8), bottle(110, 44), bottle(110, 88)],
    piece: "Letters found", goal: "Collect the letters floating in bottles", par: 90, fare: 70, souvenir: "A lighthouse at Lake Ghat",
    lines: {
      hello: "Ahoy, driver! Forty years at sea, and today I need a rickshaw. To the ghat!",
      start: "Ha ha! The sea has followed me home! She floats! Steady as she goes!",
      first: "A letter in a bottle! That is my wife's handwriting…",
      half: "I wrote to her from every harbour. I thought these were all lost.",
      last: "That is every letter! Now bring us in to the ghat, sailor.",
      arrive: "Do you hear the whale? She sang like that the night I sailed home.",
      bye: "I will build you a lighthouse, so you always find your way.",
    },
  },
  chintu: {
    id: "chintu", name: "Chintu", title: "The Toy City", world: 3,
    from: st("Children's Park", 0, 125, 0, 132), to: st("Kite Street", 0, -120, 0, -127.2),
    pieces: [star(-26, 125), star(-45, 88, 4.6), star(-24, 14), star(22, -14, 4.6), star(45, -44), star(78, -45, 4.6), star(110, -84), star(78, -120, 4.6)],
    piece: "Stars caught", goal: "Catch the stars. Use the trampolines!", par: 80, fare: 50, souvenir: "A giant duck on the lake",
    lines: {
      hello: "Bhaiya! Bhaiya! My home is in Kite Street. Can you go FAST?",
      start: "Whoa! Everything is TOYS! That is my teddy! And my train!",
      first: "You got a star! Those fell down from my ceiling!",
      half: "Again! Again! Jump on the trampoline again!",
      last: "All the stars! Now Mummy will let me stay up late!",
      arrive: "That was the best ride in the whole wide world.",
      bye: "You can keep my duck. He likes the lake.",
    },
  },
  gulabo: {
    id: "gulabo", name: "Gulabo", title: "The Day of Colours", world: 5,
    from: st("Cloth Bazaar", -45, -82, -54.4, -82), to: st("Peepal Street", -88, 125, -88, 131.6),
    pieces: [paint(-45, -120), paint(-88, -120), paint(-130, -84), paint(-88, -45), paint(-45, -10), paint(-45, 22), paint(-45, 88), paint(-45, 125)],
    piece: "Colours thrown", goal: "Smash the colour pots and paint the white city", par: 85, fare: 60, souvenir: "Heaps of Holi colour in the square",
    lines: {
      hello: "Careful, driver! I am wearing white, and today is Holi. You know what that means?",
      start: "Look! The whole city is white, like a fresh page. Quick, find the colour pots!",
      first: "SPLASH! Ha ha! Pink on the walls, pink on the road, pink on you!",
      half: "I threw the first colour at the boy next door. We have been married fifty years.",
      last: "Not one white wall is left! Now to Peepal Street, he is waiting with sweets!",
      arrive: "Look at this rainbow of a street. Nobody can say who is rich and who is poor today.",
      bye: "Do not wash your rickshaw for a week. Promise me!",
    },
  },
  pemba: {
    id: "pemba", name: "Pemba", title: "The Snow Pass", world: 6,
    from: st("Station Road", -88, -190, -88, -181.4), to: st("Shiv Mandir", 45, -155, 54.4, -155),
    pieces: [bell(-165, -190), bell(-200, -155), bell(-200, -84), bell(-165, -45), bell(-88, -45), bell(-45, -84), bell(-45, -155), bell(0, -190)],
    piece: "Bells ringing", goal: "Slide over the ice and ring the mountain bells", par: 95, fare: 70, souvenir: "Prayer flags around the clock tower",
    lines: {
      hello: "Your city is very hot, my friend. I was a guide in the high mountains.",
      start: "Snow! This is my pass, in the winter of the great storm. Careful, the road is ice!",
      first: "Hear that? We rang the bells so that lost travellers could find the way.",
      half: "Do not fight the ice. Turn early, and let her slide. Yes! Like that!",
      last: "Every bell is singing. Now to the temple. There is butter tea on the fire.",
      arrive: "That night eleven people walked out of the storm. All of them, safe.",
      bye: "I give you my flags. Each time the wind moves them, it says a good wish for you.",
    },
  },
  zoya: {
    id: "zoya", name: "Zoya", title: "Level 1989", world: 7,
    from: st("New Market", 45, 88, 35.6, 88), to: st("Weavers' Lane", -45, 88, -54.4, 88),
    pieces: [coin(78, 125), coin(110, 88), coin(110, 2), coin(110, -84), coin(78, -120), coin(45, -84), coin(45, -8), coin(0, -45), coin(-45, -8), coin(-45, 22)],
    piece: "Coins", goal: "Race through the coin gates. Each one is a TURBO!", par: 75, fare: 65, souvenir: "An arcade machine in the square",
    lines: {
      hello: "Hey! I build video games. Want to know where I learned it? Drive!",
      start: "No way… we are INSIDE the arcade! One coin, one life. Go, go, go!",
      first: "TURBO! Hit the next gate before it runs out!",
      half: "I had one coin a week. So I learned to never, ever lose.",
      last: "All the coins! Final stage: Weavers' Lane! Do not blink!",
      arrive: "NEW HIGH SCORE! Eight-year-old me is screaming right now.",
      bye: "I left you the machine. Press start whenever you miss being a kid.",
    },
  },
  devaki: {
    id: "devaki", name: "Devaki Amma", title: "The Elephant Road", world: 8,
    from: st("Old Mill Road", -165, 125, -165, 131.6), to: st("Sunset Colony", 150, 125, 150, 131.6),
    pieces: [calf(-200, 160), calf(-165, 195), calf(-88, 195), calf(-45, 160), calf(0, 195), calf(45, 160), calf(78, 195), calf(110, 160)],
    piece: "Calves found", goal: "Find the lost baby elephants. They will run with you!", par: 95, fare: 70, souvenir: "A baby elephant in Children's Park",
    lines: {
      hello: "I looked after forest elephants, child. All my life. They never forget, you know.",
      start: "The forest has come to fetch me! But listen… the little ones are lost.",
      first: "There! He thinks you are his mother. Drive on, he will follow.",
      half: "Look at them run! A whole parade! Mind their short legs in the corners.",
      last: "All eight! Now bring them to Sunset Colony. Their mother is calling.",
      arrive: "Hear her trumpet! She was counting them, one by one. So was I.",
      bye: "The smallest one wants to stay with you. He likes bananas, and your horn.",
    },
  },
  rosie: {
    id: "rosie", name: "Miss Rosie", title: "Lights, Camera, Rickshaw!", world: 9,
    from: st("Cinema Road", 78, -45, 78, -35.6), to: st("Cinema Road", 110, 0, 103.4, 0),
    pieces: [reel(110, -68, 110, -104), reel(94, -120, 58, -120), reel(45, -104, 45, -66), reel(24, -45, -16, -45), reel(-45, -30, -45, 12), reel(45, 22, 45, -18), reel(134, -45, 172, -45), reel(190, -34, 190, 6)],
    piece: "Reels caught", goal: "Catch the runaway film reels. They roll away!", par: 110, fare: 80, souvenir: "Searchlights over Cinema Road",
    lines: {
      hello: "Darling, do I look familiar? I was in forty-two films. Always chased, never caught!",
      start: "Black and white! It is my first film! Oh no… the reels are rolling away. Catch them!",
      first: "Got it! That is the scene where I jump off the train. In heels!",
      half: "The director shouted cut. I kept running. That was the take they used.",
      last: "The last reel… and look! COLOUR! We were the first in the city! To the premiere!",
      arrive: "Hear them clapping? All that light, for a girl from Cinema Road.",
      bye: "Keep the searchlights, darling. Every street deserves an opening night.",
    },
  },
  meera: {
    id: "meera", name: "Doctor Meera", title: "One Small Rickshaw", world: 10,
    from: st("Boat Street", 150, -120, 150, -113.4), to: st("Rani Bagh", -130, 85, -136.6, 85),
    pieces: [sat(110, -152), sat(90, -190, 6), sat(45, -155), sat(20, -120, 6), sat(-45, -84), sat(-72, -45, 6), sat(-130, -10), sat(-149, 45, 6)],
    piece: "Satellites", goal: "Collect the satellites. Moon pads throw you high!", par: 110, fare: 85, souvenir: "A rocket in Rani Bagh",
    lines: {
      hello: "I built rockets for thirty years. But I never got to go. Drive me somewhere far, please.",
      start: "Those craters… that black sky… this is the MOON! Driver, you are weightless!",
      first: "Satellite one, safe! We carried the first one on a bicycle, did you know?",
      half: "Everybody said it could not be done. So we did it on a small budget, with tea.",
      last: "All signals are green. To the launch pad, driver. This time I will press the button!",
      arrive: "Three… two… one… there she goes! Oh, look at her fly!",
      bye: "The next one is for you. Look up sometimes, will you?",
    },
  },
  baba: {
    id: "baba", name: "Baba", title: "The Last Passenger", world: 4,
    from: st("Ghanta Ghar Chowk", 0, -45, 0, -35.6), to: st("Lake Ghat", 201, -60, 205, -60),
    // One thing from every memory, and the last lamp.
    pieces: [paint(-45, -12), star(-45, 22), bell(-130, 44), bottle(-130, 90), calf(-88, 125), coin(0, 125), sat(45, 88), { x: 110, z: 45, y: 0, kind: "reel" }, diya(110, 2), diya(150, -45)],
    piece: "Memories", goal: "Gather every memory once more", par: 110, fare: 125, souvenir: "Sky lanterns over the lake",
    lines: {
      hello: "Is this seat free, my child? I know this rickshaw. I drove it for thirty years.",
      start: "Look… Dadi's lamps, the captain's whale, the little one's stars. You kept them all.",
      first: "Your mother sat just here on our wedding day, with flowers in her hair.",
      half: "You slept on this seat when you were small. I drove slowly, so you would not wake.",
      last: "That is everything. Now drive me to the water. I want to see the sun go down.",
      arrive: "Every passenger leaves something behind. That is why it never feels empty.",
      bye: "It is your rickshaw now. Drive well, my child.",
    },
  },
};
/** Who comes out together. The next group appears when everyone in the one before it has been helped. */
export const CHAPTERS: readonly (readonly StoryId[])[] = [["dadi"], ["captain", "chintu", "gulabo"], ["pemba", "zoya", "devaki"], ["rosie", "meera"], ["baba"]];
export const STORY_ORDER: readonly StoryId[] = CHAPTERS.flat();
const pads = (id: StoryId) => STORIES[id].pieces.filter((p) => p.y > 3).map((p) => ({ x: p.x, z: p.z, r: 3.2 }));
/** Toy-town trampolines: under every high star. */
export const PADS = pads("chintu");
/** The same on the moon. */
export const MOON_PADS = pads("meera");

export interface FareLook { name: string; hello: string; bye: string }
export const FARES: readonly FareLook[] = [
  { name: "Meena the florist", hello: "My flowers are getting tired. Quickly, please!", bye: "Still fresh! Here, a marigold for you." },
  { name: "Professor Iyer", hello: "I am late for my own lecture. Again.", bye: "Excellent average speed. Full marks." },
  { name: "Raju the cook", hello: "I have forty hungry guests waiting!", bye: "Come by later. The samosas are on me." },
  { name: "Aunty Farida", hello: "Drive nicely, there are glass bangles in this bag.", bye: "Not one is broken. Bless you!" },
  { name: "Gopal the tabla player", hello: "My concert starts in five minutes!", bye: "Hear that? Your engine keeps good rhythm." },
  { name: "Tara the student", hello: "Exam day! Please avoid the cows.", bye: "Wish me luck, bhaiya!" },
];

export interface Waiting {
  key: string;
  story: Story | null;
  /** Index into FARES, for ordinary passengers. */
  look: number;
  from: Stop;
  to: Stop;
}
export interface Ride extends Waiting {
  got: boolean[];
  /** Where every piece is right now: some of them move. */
  spots: { x: number; z: number }[];
  time: number;
  bumps: number;
  distance: number;
  /** Seconds given to an ordinary ride before the tip is gone. */
  limit: number;
}
export interface Result {
  story: Story | null;
  name: string;
  bye: string;
  stars: number;
  won: [arrived: boolean, quick: boolean, smooth: boolean];
  fare: number;
  tip: number;
  time: number;
  firstTime: boolean;
}
export type RideEvent =
  | { type: "board"; who: Waiting }
  | { type: "start"; ride: Ride }
  | { type: "piece"; index: number; count: number; total: number; ride: Ride }
  | { type: "ready"; ride: Ride }
  | { type: "arrive"; ride: Ride }
  | { type: "done"; result: Result };

export const RING = 4.6;
const BOARD = 1.25;
const LEAVE = 1.6;

export interface Progress { done: StoryId[]; fares: number }

export class Rides {
  state: "free" | "boarding" | "riding" | "leaving" = "free";
  waiting: Waiting[] = [];
  ride: Ride | null = null;
  /** The person who has just been chosen or is getting out. */
  who: Waiting | null = null;
  clock = 0;
  readonly events: RideEvent[] = [];
  /** Where the last ride ended: nobody else jumps in until you have moved on. */
  private rest: { x: number; z: number } | null = null;
  private readonly rng: Rng;
  readonly stops: Stop[];

  constructor(plan: CityPlan, private readonly progress: Progress, seed = Date.now()) {
    this.rng = new Rng(seed);
    this.stops = fareStops(plan);
    this.refresh({ x: -41, z: -34 });
  }

  /** Which story passengers are out in the city now. */
  openStories(): StoryId[] {
    const open = CHAPTERS.map((c) => c.filter((s) => !this.progress.done.includes(s))).find((c) => c.length);
    return open ?? [...STORY_ORDER];
  }

  refresh(near: { x: number; z: number }) {
    const stories = this.openStories().map((id): Waiting => ({ key: id, story: STORIES[id], look: 0, from: STORIES[id].from, to: STORIES[id].to }));
    // The very first time, only Dadi is waiting, so nobody has to wonder where to go.
    const wanted = this.progress.done.length ? 4 : 0;
    const old = this.waiting.filter((w) => !w.story && w !== this.who).slice(0, wanted);
    const taken = (s: Stop) => [...stories, ...old].some((w) => Math.hypot(w.from.x - s.x, w.from.z - s.z) < 25);
    while (old.length < wanted) {
      const from = this.rng.pick(this.stops);
      const to = this.rng.pick(this.stops);
      const far = Math.hypot(from.x - to.x, from.z - to.z);
      if (far < 130 || far > 320 || taken(from) || Math.hypot(from.x - near.x, from.z - near.z) < 30) continue;
      const used = old.map((w) => w.look);
      const look = this.rng.pick(FARES.map((_, i) => i).filter((i) => !used.includes(i)));
      old.push({ key: `fare${from.x},${from.z}`, story: null, look, from, to });
    }
    this.waiting = [...stories, ...old];
  }

  /** The next place to go: a memory piece, the end of the ride, or a waiting story passenger. */
  target(p: { x: number; z: number }): { x: number; z: number; y: number; name: string } | null {
    const r = this.ride;
    if (r) {
      const i = r.story ? this.nextPiece(r) : -1;
      if (i >= 0) {
        const q = r.story!.pieces[i]!;
        return { ...r.spots[i]!, y: q.y, name: r.story!.piece };
      }
      return { x: r.to.x, z: r.to.z, y: 0, name: r.to.name };
    }
    if (this.state !== "free") return null;
    const near = (l: Waiting[]) => l.slice().sort((a, b) => dist(a.from, p) - dist(b.from, p))[0];
    const fresh = this.waiting.filter((w) => w.story && !this.progress.done.includes(w.story.id));
    const w = near(fresh) ?? near(this.waiting);
    return w ? { x: w.from.x, z: w.from.z, y: 0, name: w.story ? w.story.name : FARES[w.look]!.name } : null;
  }
  private nextPiece(r: Ride): number {
    return r.got.findIndex((g) => !g);
  }
  get ready() {
    return !!this.ride && this.ride.got.every(Boolean);
  }

  step(dt: number, p: { x: number; y: number; z: number; speed: number }) {
    this.clock += dt;
    if (this.state === "free") {
      // Wait a moment here too, so a passenger who stands at this very spot can still get in.
      if (this.rest && this.clock < 5 && dist(this.rest, p) < RING + 1) return;
      this.rest = null;
      if (p.speed > 2.2) return;
      const w = this.waiting.find((q) => dist(q.from, p) < RING);
      if (!w) return;
      this.who = w;
      this.state = "boarding";
      this.clock = 0;
      this.events.push({ type: "board", who: w });
    } else if (this.state === "boarding") {
      if (this.clock < BOARD) return;
      const w = this.who!;
      const far = dist(w.from, w.to);
      this.ride = { ...w, got: w.story ? w.story.pieces.map(() => false) : [], spots: w.story ? w.story.pieces.map((q) => ({ x: q.x, z: q.z })) : [], time: 0, bumps: 0, distance: far, limit: 14 + far / 8.5 };
      this.waiting = this.waiting.filter((q) => q !== w);
      this.state = "riding";
      this.events.push({ type: "start", ride: this.ride });
    } else if (this.state === "riding") {
      const r = this.ride!;
      r.time += dt;
      r.story?.pieces.forEach((q, i) => {
        if (r.got[i]) return;
        const at = r.spots[i]!;
        if (q.run) {
          const k = rolled(r.time, i);
          at.x = q.x + (q.run.x - q.x) * k;
          at.z = q.z + (q.run.z - q.z) * k;
        }
        if (Math.hypot(at.x - p.x, at.z - p.z) > (q.y > 3 ? 4.6 : 4.2)) return;
        // High stars can only be reached by jumping.
        if (q.y > 3 && p.y < q.y - 3.1) return;
        r.got[i] = true;
        const count = r.got.filter(Boolean).length;
        this.events.push({ type: "piece", index: i, count, total: r.got.length, ride: r });
        if (count === r.got.length) this.events.push({ type: "ready", ride: r });
      });
      if (this.ready && dist(r.to, p) < RING && p.speed < 2.2) {
        this.state = "leaving";
        this.clock = 0;
        this.events.push({ type: "arrive", ride: r });
      }
    } else if (this.clock >= LEAVE) this.finish(p);
  }

  bump(force: number) {
    if (this.ride && this.state === "riding" && force > 5) this.ride.bumps++;
  }

  private finish(p: { x: number; z: number }) {
    const r = this.ride!;
    const quick = r.story ? r.time <= r.story.par : r.time <= r.limit;
    const smooth = r.bumps <= (r.story ? 4 : 2);
    const stars = 1 + (quick ? 1 : 0) + (smooth ? 1 : 0);
    const fare = r.story ? r.story.fare : Math.round((9 + r.distance * 0.1) / 5) * 5;
    const tip = Math.round((fare * ((quick ? 0.3 : 0) + (smooth ? 0.2 : 0))) / 5) * 5;
    const firstTime = !!r.story && !this.progress.done.includes(r.story.id);
    if (firstTime) this.progress.done.push(r.story!.id);
    if (!r.story) this.progress.fares++;
    this.events.push({ type: "done", result: { story: r.story, name: r.story ? r.story.name : FARES[r.look]!.name, bye: r.story ? r.story.lines.bye : FARES[r.look]!.bye, stars, won: [true, quick, smooth], fare, tip, time: r.time, firstTime } });
    this.ride = null;
    this.state = "free";
    this.rest = { x: p.x, z: p.z };
    this.clock = 0;
    this.refresh(p);
    this.who = null;
  }

  /** Leave a ride without finishing it. */
  cancel(p: { x: number; z: number }) {
    this.rest = { x: p.x, z: p.z };
    this.ride = null;
    this.state = "free";
    this.who = null;
    this.refresh(p);
  }
}

/** How far along its street a rolling piece is, 0 to 1 and back again. */
const rolled = (t: number, i: number) => 0.5 - 0.5 * Math.cos(t * 0.5 + i * 1.3);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Middle of the east or west side of each block of houses: always free of poles and parked scooters. */
function fareStops(plan: CityPlan): Stop[] {
  const out: Stop[] = [];
  for (const b of plan.blocks) {
    if (b.kind === "chowk" || b.kind === "park" || b.kind === "yard") continue;
    const z = (b.z0 + b.z1) / 2;
    if (b.i > 0 || b.j % 2 === 0) out.push({ name: b.name, x: ROAD_X[b.i]! + HALF_X[b.i]! - 2.7, z, px: b.x0 + 1.3, pz: z });
    out.push({ name: b.name, x: ROAD_X[b.i + 1]! - HALF_X[b.i + 1]! + 2.7, z, px: b.x1 - 1.3, pz: z });
  }
  return out;
}
