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

Everything to balance is in `src/sim/race.ts`: `CUPS` (streets, worlds, prizes, `pace` and `slips` of the rivals) and `PARTS` (prices). You and the rivals both have nitro.

## Sky Stunt

Roads high above the city, held up by steel towers and hot-air balloons. Eight levels (Sky Highway, Mega Ramp, Death Spiral, Impossible Bridge, City Drop, Extreme Loop, Neon Rush, Final Mega Stunt) open one after the other. Each has gates, a clock, medals, records and hidden golden marigolds. The **Sky Park** is open: four squares joined by roads, loops, a spiral tower and a 250 metre jump, with seven challenges.

Flips, rolls, long jumps, drifts, close calls and perfect landings go into a combo. Land it and it is banked; crash and it is gone.

- `src/sim/sky/track.ts`: a pen that draws roads ("straight, slope, loop, wall, jump"). A jump works out by itself where the next road must begin.
- `src/sim/sky/levels.ts` and `park.ts`: the places. `npm test` sends a robot over every road with the real physics, and checks that no road touches another one or the hills.
- `src/sim/sky/rig.ts`: how the rickshaw drives on them and flies (feel numbers are in `SKY`). The city keeps its own driving in `rickshaw.ts`.
- `src/sim/stunts.ts`: points and combos.

## More ways to play

- **Open World**: three gates lead out of the city to villages, mustard fields, a highway, a railway crossing, a temple hill, a new town and a beach road. Twelve places to find; the map (N) takes you back to any of them. `src/sim/land.ts` has the land, `src/render/country.ts` its picture.
- **Taxi**: rides and deliveries for your own company, which grows in six steps. `src/sim/taxi.ts`
- **Police**: five cases, up to five stars. Break the line of sight and hide. `src/sim/police.ts`
- **Rooftops, Giant, Derby**: races over the houses, a rickshaw as tall as a house, and arenas where the last one rolling wins. `src/sim/sky/roofs.ts`, `giant.ts`, `derby.ts`
- **Ghosts**: your best or last run drives along, in cups and levels. Kept on this device only.
- Day, night and weather change light and grip, and passengers comment on your driving in Hinglish or Hindi.

## Multiplayer

Up to six real people in a room: races in the city, over the roofs and in the sky, a destruction derby, or just driving around together. Nobody is ever replaced by a computer driver. It needs the small server in `server/`, which decides progress, times and places.

```bash
npm run server
```

How to put it on the internet, and the one setting the game needs (`VITE_SERVER_URL`), is in `server/README.md`. Without that setting the game is complete, but has no Multiplayer button.

## Progress

Stories, races and stunts all give rupees and experience. Levels open four more rickshaws (`src/vehicles.ts`). There are three challenges a day, twenty-three achievements and a list of records (`src/progress.ts`). Records are only kept on this device: there are no made-up players. To add an online list, give `Board` another implementation.

Saves have a version number (`src/save.ts`). A save from before version 2 is carried over and the old text is kept under `memory-rickshaw:save:backup`.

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
| `npm run server` | Builds and starts the multiplayer server on port 8787 |
| `npm test` | Tests the multiplayer server with two clients, the driving, rides, races, sky levels, stunts, saves, traffic, places and 3D shapes |

## Controls

| | Computer | Phone |
| --- | --- | --- |
| Drive | Arrow keys or W A S D | GO, BRAKE, left thumb steers |
| Pick up / drop off | Stop inside the glowing ring | The same |
| Handbrake, drift, then boost | Hold Space in a corner, let go | Slide from GO to DRIFT |
| Nitro | Shift | NITRO |
| Camera: behind, driver's seat | C | Camera button |
| Flip in the air | S, or let go of W and press it again | BRAKE, or press GO again |
| Barrel roll in the air | Space with A or D | DRIFT and steer |
| Horn | H | HORN |
| Back to the road or the last gate | R | Road button |
| Map | N | Tap the round map |
| Pause / sound | Esc or P / M | Pause button |

## Where things are

- `src/sim/`: the rules, with no graphics. `plan.ts` is the city map, `rickshaw.ts` the driving (feel numbers are in `TUNE`), `rides.ts` the passengers, their words and their goals, `race.ts` the races, rivals and tuning, `traffic.ts` the cars, cows and people.
- `src/render/`: the 3D look. `surfaces.ts` is the material that paints everything and carries the memory wave, `mood.ts` the light of each world, `memories.ts` and `worlds.ts` what exists only inside a memory, `post.ts` the glow and colour.
- `src/sky-mode.ts` joins the sky rules, its picture (`src/render/sky/`), camera and sound. `src/render/kit.ts` has the body kits, roof pictures and accessories, `src/render/workshop.ts` the garage.
- `src/portal.ts` talks to CrazyGames (account saves, mute, ads). Other builds do not load their script.
- `src/game.ts` joins everything. `src/music.ts` and `src/audio.ts` make all sound in code. `src/save.ts` has the garage prices.

### Add a new passenger

1. Add them to `STORIES` and `CHAPTERS` in `src/sim/rides.ts` (stops, goals, words). `npm test` checks that every place can be reached, and a robot drives the whole ride.
2. Add their face to `LOOKS` (and `EXTRAS`) in `src/render/markers.ts`, their voice to `VOICE` in `src/game.ts`, and their souvenir in `src/render/souvenirs.ts`.
3. Use one of the worlds, or add a new one: its number in `surfaces.ts`, its light in `mood.ts`, its things in `worlds.ts`, its music in `music.ts` and its driving rules in `game.ts`.

No downloaded models, pictures or music are used; the pictures on the menu are taken in the game itself. Fonts are Yatra One and Baloo 2 (SIL Open Font License); 3D is three.js (MIT).
