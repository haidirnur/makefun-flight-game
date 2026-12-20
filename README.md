# makefun-flight-game

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/haidirnur/makefun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/haidirnur/makefun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Senja Skies — Ring Runner.** Thread gold rings over a sunset archipelago in the little Kutilang-9 island hopper, then bring her home to runway 09 before the fuel — or the light — runs out. A complete flight game in plain Canvas 2D: software-3D volcanic islands, sea, village, boats and a lighthouse; a chase view with lit round gauges (airspeed, attitude, altimeter, heading, vertical speed) plus speed/altitude tapes and a heading strip; throttle, pitch, banked turns, rudder, flaps, stall, crosswind gusts, fuel and damage; three sorties (Ring Runner, Coast Mail, Volcano Climb); approach lights and PAPI for the landing; synthesised engine, wind and chime audio with no files; keyboard and mouse, no network, no assets.

Controls: arrow keys or A/D steer, W/S throttle (or mouse wheel), Q/E rudder, F flaps, B/Space brake, T mouse steering, P pause, R restart, H help, M mute.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` + `screenshots/` to the output directory and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=16t6wrwd&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
