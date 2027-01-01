# Memory Rickshaw: what is done and what comes next

Work happens on the branch `world-expansion`; `main` is the live 2.0 version. Every step must keep `npm test` and
`npm run build` green. Tick a line only after it was played or tested, not when the code is written.

## How things fit together

- Two kinds of driving: `Rickshaw` (`src/sim/rickshaw.ts`) for streets, `Rig` (`src/sim/sky/rig.ts`) for roads that loop, roofs and arenas.
- `SkyRun` is one visit to a place made with the `Pen`: gates, clock, coins, obstacles, points. New places should use it before inventing something else.
- `Game` (`src/game.ts`) owns the screens and the save. A mode is a class next to it (like `sky-mode.ts`) that only talks to the game through a small host interface.
- Money, experience and prizes go through `Game.earn` and `progress.ts`, so nothing is paid twice.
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
- [ ] E. Police chase with five wanted levels
- [ ] F. Taxi business: rides, deliveries, company level
- [ ] G. Destruction derby
- [x] H. Giant rickshaw challenges
- [ ] I. Open world: districts outside the city, world map
- [ ] J. Online multiplayer (own server, two real clients)
- [ ] K. Menu for all modes, achievements, phones, performance
