# Moonlit Rescue

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/DrOooctopus/moonlit-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/DrOooctopus/moonlit-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Follow the distress beacons, drop supplies, and bring everyone home.

Moonlit Rescue is an original night search-and-rescue flight game. You fly a
float-equipped rescue aeroplane over twelve moonlit islands, through lit
beacon gates and past a sweeping lighthouse, with a glowing instrument
panel, a compass tape, an archipelago minimap and a runway lit for home.

## Play

Open `game/index.html` in a desktop browser. No build step, no network.
Or serve it: `node serve.ts`, then open http://localhost:8080

## Sorties

1. Beacon Search: fly through 8 lit distress-beacon gates, centre hits
   build a combo multiplier, then land back at Rescue Field.
2. Supply Drop: parachute emergency crates onto 4 stranded island camps.
   Crates drift downwind, fuel is tighter, and bullseyes pay best.
3. Midnight Storm Landing: rain, gusting crosswind, runway lights ahead.
   Just land on the strip and stop, gently, for a landing grade.
4. Moonlight Patrol: the whole archipelago under the moon, no clock.

## Flying

W/S throttle, arrow keys or A/D for pitch and bank, Q/E rudder, B or Space
brake, X drop crate, C chase or cockpit camera, mouse hold to steer, P pause,
R restart, M mute, H help. The model includes banked turns, stall sink and
recovery, fuel burn, airframe damage, wind and gusts, touchdown detection and
landing grades from Butter to Arrival, of a sort. Sound is synthesised
WebAudio: engine tied to throttle, wind with speed, beacon chimes that rise
with your combo.

## Layout

- `game/` — the playable game as static files
- `screenshots/` — real renders: the beacon search, the cockpit on final
  approach, the sortie board, and the midnight storm landing
- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to the output and writes `dossier.json` via
  `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
