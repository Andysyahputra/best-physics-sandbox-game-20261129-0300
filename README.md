# CYMATICA — build structures that exist only at precise frequencies

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Andysyahputra/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Andysyahputra/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An entry for the [make.fun "Make the best physics sandbox game" bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

**CYMATICA** is a resonance physics sandbox: a global 20–200 Hz frequency dial drives a standing-wave field, and the structures you build exist only at precise frequencies. Sweep the dial — watch your bridge lock solid at 47 Hz, breathe at 89 Hz, shatter at 131 Hz.

- 8 buildable parts with distinct physics: Emitter, Node, Strut, Damper, Lens, Anchor, Pulser, Resonator
- 33 levels: 18 Stability Trials, 6 Transport Missions, 9 Resonance Puzzles
- Verlet physics with real stress limits — struts genuinely snap past their break point
- WebAudio-only synthesised sound: the master hum follows the global frequency
- Pure static files under `game/` — open `game/index.html` in desktop Chrome and play, no network needed

## Play

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Mouse to place parts, keys 1–8 to pick a part, `[` `]` to tune the frequency, Space to play/pause.

## License

MIT
