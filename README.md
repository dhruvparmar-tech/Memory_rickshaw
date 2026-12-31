# Memory Rickshaw

A 3D game for the browser. You drive an auto-rickshaw through an Indian city. When a passenger sits down, the whole city turns into their memory.

## The game

| Passenger | Memory | What you do |
| --- | --- | --- |
| Dadi Saraswati | Diwali night, 1970 | Light eight big lamps |
| Captain D'Souza | The sea fills the streets and the rickshaw floats | Collect eight letters in bottles |
| Chintu | The city becomes toys | Catch eight stars, some with trampolines |
| Gulabo | Holi: a white city gets its colours back | Smash eight colour pots |
| Pemba | The snow pass: icy roads that slide | Ring eight mountain bells |
| Zoya | Inside a 1989 arcade machine | Race through ten coin gates, each one a turbo |
| Devaki Amma | The forest grows over the city, elephants for traffic | Find eight baby elephants that run beside you |
| Miss Rosie | A black-and-white film, until the last reel | Catch eight film reels that roll away |
| Doctor Meera | The moon, with weak gravity | Collect eight satellites, some with launch pads |
| Baba | The ending: a sunset with every memory together | Gather one thing from every memory |

Passengers come out in groups (`CHAPTERS` in `src/sim/rides.ts`): Dadi first, then three, three and two, and Baba last.

Each one leaves something in your city for good. Between stories you can take quick fares, earn money, and buy paint and horns in the garage. Progress is saved in the browser.

## Races

Six rivals, three cups, and gates on the road: drive through one and the city becomes the next world without stopping. Rivals use the same physics as you, but they brake late, dream on straights and get in each other's way. The first three win money, and a medal opens the next cup. Racing parts (engine, gearbox, tyres) are expensive on purpose and work only in races.

Everything to balance is in `src/sim/race.ts`: `CUPS` (streets, worlds, prizes, `pace` and `slips` of the rivals) and `PARTS` (prices).

## Run it

```bash
npm run dev
```

Open http://localhost:5180. To try it on your phone (same Wi-Fi), use `npm run phone` and open the "Network" address it prints.

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the code and makes the final files in `dist/` |
| `npm run crazygames` | Makes the file to upload: `release/memory-rickshaw-crazygames.zip` |
| `npm run crazygames:test` | Plays that version at http://localhost:5183, with test ads |
| `npm test` | Tests the driving, rides, traffic, places and 3D shapes |

## Controls

| | Computer | Phone |
| --- | --- | --- |
| Drive | Arrow keys or W A S D | GO, BRAKE, left thumb steers |
| Pick up / drop off | Stop inside the glowing ring | The same |
| Drift, then boost | Hold Space in a corner, let go | Slide from GO to DRIFT |
| Horn | H | HORN |
| Back to the road | R | Road button |
| Pause / sound | P / M | Pause button |

## Where things are

- `src/sim/`: the rules, with no graphics. `plan.ts` is the city map, `rickshaw.ts` the driving (feel numbers are in `TUNE`), `rides.ts` the passengers, their words and their goals, `race.ts` the races, rivals and tuning, `traffic.ts` the cars, cows and people.
- `src/render/`: the 3D look. `surfaces.ts` is the material that paints everything and carries the memory wave, `mood.ts` the light of each world, `memories.ts` and `worlds.ts` what exists only inside a memory, `post.ts` the glow and colour.
- `src/portal.ts` talks to CrazyGames (account saves, mute, ads). Other builds do not load their script.
- `src/game.ts` joins everything. `src/music.ts` and `src/audio.ts` make all sound in code. `src/save.ts` has the garage prices.

### Add a new passenger

1. Add them to `STORIES` and `CHAPTERS` in `src/sim/rides.ts` (stops, goals, words). `npm test` checks that every place can be reached, and a robot drives the whole ride.
2. Add their face to `LOOKS` (and `EXTRAS`) in `src/render/markers.ts`, their voice to `VOICE` in `src/game.ts`, and their souvenir in `src/render/souvenirs.ts`.
3. Use one of the worlds, or add a new one: its number in `surfaces.ts`, its light in `mood.ts`, its things in `worlds.ts`, its music in `music.ts` and its driving rules in `game.ts`.

No downloaded models, pictures or music are used. Fonts are Yatra One and Baloo 2 (SIL Open Font License); 3D is three.js (MIT).
