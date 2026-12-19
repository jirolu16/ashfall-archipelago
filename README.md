# ashfall-archipelago

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/jirolu16/ashfall-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/jirolu16/ashfall-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**ASHFALL ARCHIPELAGO** — you fly the *Merganser*, a mail seaplane, between 9 volcanic
islands. 8 sorties (ring lanes, a parachute medicine drop, a water rescue, crater
photography, a night runway landing, an ash-storm final), 42 sky rings, ash thermals
over 4 volcanoes that lift you for free, crosswinds and storm gusts, fuel and hull
that turn every sortie into decisions, and splashdowns in any harbour.

The whole game is hand-written WebGL + canvas HUD, no library, no network: procedural
island heightfields with lava-seamed craters, harbour towns, palm and pine forests,
lighthouses, lamp-lit runways, animated ocean, ash plumes with ember sparks, day /
golden / dusk / night skies with stars, and procedural engine + wind audio.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static server over `game/` works too. Screenshot poses: `?demo=cover|cockpit|map|storm`.

## Controls

- ↑ / ↓ pitch · ← / → bank (bank turns you) · W / S throttle · A / D rudder
- SPACE drop cargo / take photo · F flaps · B brake · C camera (chase / cockpit / orbit)
- Hold the mouse to steer · M mute · ESC pause

Stall speed drops with flaps; the nose drops in a stall. Land gently, wings level,
on a runway or on the water — she is a seaplane. Ride the rising air over a volcano
crater to climb without burning fuel.

## How I checked it

- `node tools/counts.mjs` — verifies the claimed numbers: 9 islands, 4 volcanoes,
  9 runways, 8 sorties, 42 rings (recounted from the generated courses), 4 times of day.
- `node --check` on every module in `game/src/`.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` builds `out/game`, `out/screenshots`, `out/dossier.json`.
- Screenshots are real headless-Chrome renders of the `?demo=` poses at 1280×720.

## Limits

- Arcade flight model, not a simulator: no torque, no icing, one aircraft.
- Terrain is a fixed procedural archipelago; weather is wind + gusts + rain, no moving fronts.
- Progress (stars, earnings) is kept in `localStorage` only.

---

<sub>Entered on [make.fun](https://make.fun/?ref=jirolu16&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
