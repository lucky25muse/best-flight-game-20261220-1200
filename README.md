# best-flight-game-20261220-1200

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/lucky25muse/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/lucky25muse/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**KESTREL — Sundown Sortie** is a complete arcade flight game that runs in the browser from plain ES modules and a 2D canvas — no engine, no build step, no external assets. You are the evening courier pilot at Kestrel Point airfield: take off from the headland strip, thread a course of glowing sky beacons over bays, ridges and farmland, then bring the aircraft home for a judged landing.

- **Real 3D flight in a chase or cockpit view.** A pinhole camera projects a procedural height-field archipelago (sea, coast, hills, peaks, a headland runway with tower, hangar, PAPI lights and 36/18 designators), distant ridge silhouettes, clouds, sun glow and a world-space beacon course. `C` swaps between chase and cockpit views.
- **Three sorties with different goals and conditions.** *Beacon Run* (8 beacons, calm golden air, full tanks), *Squall Ferry* (6 beacons, 64 L of fuel, crosswind and gusts) and *Dusk Patrol* (5 low beacons along the ridge line in fading light). Each has its own weather, wind, fuel load, palette and par time, plus a saved best score.
- **Flight model with decisions.** Throttle, boost, roll/pitch with inertia, coordinated turns, wind and gusts, fuel burn that punishes leaving the throttle wide open, overspeed damage to the hull, and a landing judged on sink rate, centreline offset, roll and speed. Threading a beacon pays +100 and tops up the tanks by 4 L.
- **Living instruments.** Drawn HUD (airspeed and altitude tapes, compass tape, target diamond with distance readout, warnings for low fuel, hull damage, stall and overspeed) and a full panel: attitude indicator, airspeed, altimeter and heading dials, an LCD strip, throttle, fuel and hull bars.
- **Landings and crashes read as what happened.** Touchdown, hard landing, wingtip strike, long run-out, ditching in the sea, flying into terrain and airframe failure each produce a debrief with the cause, a score breakdown (beacons, landing, airframe, time) and a new sortie best when earned.
- **Original look.** Everything is drawn at runtime: a faceted polygonal airframe with painter's-algorithm shading, wingtip trails, propeller disc, nav lights, procedural terrain colours and synthesized WebAudio engine and wind (no audio files).

## Controls

| Input | Action |
| --- | --- |
| `↑` / `↓` (or `I` / `K`) | Pitch up / down |
| `←` / `→` (or `J` / `L`) | Roll left / right |
| `W` / `S` | Throttle up / down |
| `Shift` or `Space` | Boost (needs throttle above 45 %) |
| Mouse drag | Virtual stick (pitch and roll) |
| `C` | Toggle chase / cockpit camera |
| `P` or `Esc` | Pause |
| `M` | Mute audio |
| `R` | Restart the sortie |
| `←` `→` + `Enter` | Choose and start a sortie on the title screen (`1`–`3` also start directly) |

## Run it

```sh
node serve.ts                                  # serves game/ on http://localhost:8080 (add --port N to change it)
MAKEFUN_OUTPUT_DIR=out node main.ts            # rebuilds out/: dossier.json, a copy of game/ and screenshots/
```

Open the page served by `serve.ts`, pick a sortie with `←`/`→`, press `Enter`, then hold `W` to open the throttle, and at about 115 kt pull up gently. Fly through the numbered beacons in order — the next one is marked by a diamond and an edge arrow — then line up on runway 36, ease the throttle back and settle onto the strip.

## Screenshots

| | |
| --- | --- |
| ![Final gate on the evening approach](screenshots/1-approach.jpg) | ![Cockpit view chasing beacon 3](screenshots/2-cockpit.jpg) |
| ![Sortie select](screenshots/3-title.jpg) | ![Runway 36 in sight, PAPI red over white](screenshots/4-landing.jpg) |

## Layout

```
game/
  index.html            page shell and fixed 1280x720 canvas
  src/config.js         tunable constants: view, flight model, cameras, palettes, course scoring
  src/random.js         seeded RNG, hashing, interpolation helpers
  src/math3d.js         vectors, flight basis, chase and cockpit cameras, projection
  src/terrain.js        height field: coast, hills, airstrip plateau, approach corridor, runway queries
  src/missions.js       the three sorties, beacon courses, cloud field
  src/world.js          flight simulation, ring threading, fuel/hull/landing, scoring, particles
  src/aircraft.js       procedural airframe mesh: faces, lights, propeller
  src/render.js         sky, sun, clouds, ridges, terrain grid, aerodrome, rings, aircraft, cockpit frame
  src/instruments.js    HUD tapes, target marker, warnings, and the instrument panel
  src/screens.js        title / sortie select, pause veil, mission debrief
  src/audio.js          WebAudio engine, wind and event tones
  src/input.js          keyboard and mouse-drag stick mapping
  src/shots.js          deterministic staged scenes behind `?shot=` for the four screenshots
  src/main.js           boot, game loop, state transitions, shot mode, saved bests
main.ts                 builds out/dossier.json from game/ and screenshots/
serve.ts                tiny static server for out/
```

`?shot=chase|cockpit|title|landing|debrief` renders a deterministic staged frame of the real renderer for screenshotting (used to produce `screenshots/`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
