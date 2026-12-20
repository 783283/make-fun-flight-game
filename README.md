# Emberwing Courier

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/783283/make-fun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/783283/make-fun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original dawn flight game built for the make.fun
[best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

You are the island's dawn courier. Take off from the lit grass strip on the
south shore, thread fourteen glowing lantern rings over the peaks and the
fishing village, and land back on the strip before the light is full.

## Play

Serve the `game/` folder with any static HTTP server and open `index.html`
in desktop Chrome — no build step, no network requests, everything is
hand-written canvas and WebAudio:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

- **Mouse** steers, **W/S** throttle, **arrow keys** pitch and bank
- **Shift** boost, **C** cockpit/chase camera, **P** pause, **M** mute
- Lit instruments: altimeter, airspeed, attitude horizon, throttle,
  compass tape, island minimap and a guide arrow to the next ring
- Stall warning, ground effect landings, a landing bonus for bringing
  every lantern home

## Layout

- `game/` — the static game (index.html + ES modules under `src/`)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game, cover first
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
