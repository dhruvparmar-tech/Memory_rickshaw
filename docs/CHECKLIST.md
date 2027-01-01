# Memory Rickshaw: what is done and what comes next

Work happens on the branch `world-expansion`; `main` is the live 2.0 version. Every step must keep `npm test` and
`npm run build` green. Tick a line only after it was played or tested, not when the code is written.

## How things fit together

- Two kinds of driving: `Rickshaw` (`src/sim/rickshaw.ts`) for streets, `Rig` (`src/sim/sky/rig.ts`) for roads that loop, roofs and arenas.
- `SkyRun` is one visit to a place made with the `Pen`: gates, clock, coins, obstacles, points. New places should use it before inventing something else.
- `Game` (`src/game.ts`) owns the screens and the save. A mode is a class next to it (like `sky-mode.ts`) that only talks to the game through a small host interface.
- Money, experience and prizes go through `Game.earn` and `progress.ts`, so nothing is paid twice.
- Multiplayer: `src/net/` is shared. `protocol.ts` (messages), `referee.ts` and `room.ts` (the server's rules, no sockets), `client.ts` and `smooth.ts` (the game's side). `server/main.ts` only adds sockets. `src/online.ts` joins it to the game. The server decides progress, times and places; never send a result from the game.
- Saves: add a field to `fresh()` and read it in `second()` in `save.ts` with a safe default. Never rename or drop a field.

## Done in 2.0 (live)

- [x] Audit, backup tags (`v1-before-2.0`, `v2.0`), saves with a version and a backup
- [x] Drive, stories, races, garage and workshop kept
- [x] Sky Stunt: open park and eight levels, stunt physics and scoring
- [x] Both cameras, nitro, touch controls, settings, sounds and effects
- [x] Five vehicles, parts, looks, experience, daily challenges, achievements, local records

## Milestones

- [x] A. Ghost racing (own best run, saved on this device)
- [x] B. Rooftop racing with rivals, moving platforms and records
- [x] C. Day and night cycle, weather that changes grip and sight
- [x] D. Passenger reactions in Hindi and Hinglish
- [x] E. Police chase with five wanted levels
- [x] F. Taxi business: rides, deliveries, company level
- [x] G. Destruction derby
- [x] H. Giant rickshaw challenges
- [x] I. Open world: districts outside the city, world map
- [x] J. Online multiplayer: own server, rooms, races in the city, on roofs and in the sky, free roam. Played with two browser clients on one computer; the server is not hosted anywhere yet
- [x] K. Menu for all modes with Continue, seat covers, buying asks twice, controls page, phone layouts, every mode played again

## Still open

- [ ] Put the multiplayer server on a host and set `VITE_SERVER_URL` in Vercel (needs an account; steps in `server/README.md`)
- [ ] Play over the real internet, on real phones, and with more than two people
- [ ] Online derby and online time trials. A derby needs the server to work out the damage itself
- [ ] Police do not follow outside the city walls
- [ ] Two windows of one browser share one save; the last one to write wins
