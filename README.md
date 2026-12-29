# Hammer & House

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/ienleeom/hammer-and-house-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/ienleeom/hammer-and-house-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A top-down curling game in the browser. You skip the Red team against a Yellow
AI over 4 ends, 8 stones per team per end. Aim with the mouse, choose your
handle (clockwise or counter-clockwise curl), hold and release to set the
weight, then sweep your stone down the sheet to straighten its line and add
distance. Draw to the button, guard your shot stone, or call the take-out —
hammer, blank ends and the free guard zone all follow real curling rules
(the free guard zone is the simplified first-four-stones version, explained
in the in-game help).

## Play

No build, no dependencies, no network requests. Serve the `game/` folder and
open it in a desktop browser:

```sh
python3 -m http.server -d game 8080
# open http://localhost:8080
```

Controls: mouse aims (dashed preview shows the curl), **Q/E** flips the
handle, hold mouse/Space to charge power and release to deliver, hold
Space/mouse while the stone slides to sweep, arrow keys fine-aim, Enter
throws, **M** mutes the synthesized ice sounds, **R** restarts.

## How it works

Plain ES modules under `game/src/`, each with one job:

- `config.js` — sheet geometry (house, hog/tee/back lines, hack), teams, physics constants
- `physics.js` — friction, speed-dependent curl, elastic stone collisions, scoring
- `ai.js` — Yellow's skip: reads the house, calls draw / take-out / guard, searches shots with the same simulator
- `render.js` — canvas drawing: ice, house rings, stones, brush marks, scoreboard
- `input.js` — mouse and keyboard
- `audio.js` — WebAudio-synthesized sliding, collision and sweeping sounds
- `main.js` — ends, turns, hammer, sweeping, free guard zone, screenshot presets (`?shot=cover|sweep|score`)

## Hand-in

`main.ts` (Node 22+, standard library only) copies `game/` and
`screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` with the vendored make.fun library in `vendor/`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed; see `LICENSE`.
