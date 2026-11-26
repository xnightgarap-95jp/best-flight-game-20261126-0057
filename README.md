[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/xnightgarap-95jp/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/xnightgarap-95jp/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Sky Courier — Harbour Run

An original flight game that plays offline in a desktop browser from its own
static files. You are a courier pilot on a small island: take off from runway
27, fly the orange ring course over the bay, drop the crate on the marked
field, then bring her home and land — on one tank of fuel. Finish all three
jobs and the next sortie starts, harder than the last.

## How to play

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome (or run `node serve.ts` and open http://localhost:8080):

| Key | Does |
| --- | --- |
| ↑ / ↓ | Pitch nose up / down |
| ← / → | Bank left / right (turns the aircraft) |
| W / S (or Shift / Ctrl) | Throttle up / down |
| Mouse (hold button) | Steer with the pointer |
| G | Landing gear up / down |
| Space | Drop the cargo crate (when airborne) |
| P | Pause · R restart · M mute |

Watch your speed: below 30 kt the wing stalls and the nose drops. Land
gently on the runway with the gear down to refuel — a hard touchdown bends
the airframe, and the sea or a mountainside ends the sortie.

## How it is built

Pure HTML5 canvas 2D with a software 3D chase camera — no libraries, no
network requests, no build step. The island, city, runway and ring course are
generated from one fixed seed, so the world is the same on every run.

```
game/
  index.html        the page: one canvas, one module script
  src/
    config.js       shared constants, palette, missions
    random.js       seeded RNG and value noise
    terrain.js      island heightfield, city, runway, rings
    flight.js       the arcade flight model (fixed-step)
    missions.js     the three-job sortie: rings, drop, landing
    render.js       3D projection, terrain, buildings, aircraft
    hud.js          HUD, instruments, title and end screens
    input.js        keyboard and mouse steering
    audio.js        synthesised engine hum (WebAudio, no files)
    shots.js        deterministic screenshot scenes + autopilot
    main.js         game loop, screens, wiring
main.ts             hands game/ + screenshots/ to /output with a dossier
vendor/makefun-game.ts  the kit's dossier library, unchanged
```

Screenshots in `screenshots/` are real renders of this game's own code,
staged deterministically through `?shot=cover|rings|landing|title`.

## License

MIT — see [LICENSE](LICENSE).
