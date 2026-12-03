# Chiến Dịch 141

[![CI](https://github.com/mpc-ou/minigame-task-force-141/actions/workflows/ci.yml/badge.svg)](https://github.com/mpc-ou/minigame-task-force-141/actions/workflows/ci.yml)
[![Deploy](https://github.com/mpc-ou/minigame-task-force-141/actions/workflows/deploy.yml/badge.svg)](https://github.com/mpc-ou/minigame-task-force-141/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

A 3-lane chase runner for mobile browsers. You are a criminal-investigation police officer on a motorbike, chasing a thief through the streets of a Vietnamese city at night. The thief carries a torn money bag, so banknotes spill along the road for you to collect.

Built with **Vite + TypeScript + Three.js**. There is no UI framework and no physics engine.

- **Made by:** [CLB Lập trình trên thiết bị di động (MPC)](https://www.facebook.com/CLBLapTrinhTrenThietBiDiDong), the Mobile Programming Club at Ho Chi Minh City Open University
- **Source code:** <https://github.com/mpc-ou/minigame-task-force-141>
- **License:** [MIT](LICENSE)

## Gameplay

- **Controls**

  | Action | Touch | Keyboard |
  | --- | --- | --- |
  | Change lane | Swipe left / right | Arrow keys, A / D |
  | Jump | Swipe up | Space |
  | Slide | Swipe down | Down arrow, S |

  Swiping down during a jump cancels the jump and drops straight into a slide.
- **One hit and you lose.** Touching any obstacle ends the run unless a buff protects you.
- **Casual mode (190 s)**
  1. **Chase:** the thief stays 30–150 m ahead.
  2. **Close pursuit:** the thief throws bombs, rockets, gunfire, nails, crates, barrels and sandbags at you.
  3. **Takedown:** tap fast to bring the thief down. A short ending cutscene follows.
- **Endless mode:** chase and close-pursuit rounds repeat, getting faster each time.
- **Buffs**
  - Traffic police: clears the road.
  - Riot police: a shield that absorbs one hit.
  - Vacuum: pulls in nearby money.

  Each buff can be upgraded with the money you collect. Upgrades apply in Endless mode only.
- **Other features:**
  - Daily missions and achievements
  - Online leaderboard
  - Random weather each run
  - A hidden easter egg: collect all 5 OU badges in one Casual run
  - Separate sound-effect and music volume
  - An "auto-play" bot

## Getting started

Requires Node.js 20 or later.

```bash
npm install
npm run dev               # dev server at http://localhost:5173 (add -- --host to test on a phone)
npm run build             # strict type-check + production build into dist/
npm run preview           # serve the production build
npm run lint              # ESLint
npm run validate:segments # validate every map segment in src/data/segments/
```

### Debug mode

Open `http://localhost:5173/?debug=1` to show hitboxes, FPS and phase info.

| Key | Action |
| --- | --- |
| `1` / `2` / `3` | Jump to that phase |
| `G` | Toggle god mode |
| `T` | Skip ahead 15 s |
| `C` / `X` / `V` | Trigger the traffic police, shield or vacuum buff |
| `F` | Start the flooded-street rain (easter-egg ending) |

## Configuration

- All gameplay numbers live in [`src/config.ts`](src/config.ts): speeds, timings, spawn rates and buffs.
- Project and club links are in the `PROJECT` constant in the same file. They are shown in the in-game Credits dialog.
- Optional build-time environment variable:
  - `VITE_CLUB_URL`: overrides the club page that the game offers to open after your first crash (opening it gives you a revive).
- Assets are picked up automatically at build time:
  - Sounds go in `src/assets/audio/{sfx,voice,music}`. See [docs/AUDIO.md](docs/AUDIO.md) for the expected file names.
  - Shop signs go in `src/assets/signs/{building,wall}`.
  - Missing audio files fall back to synthesized sound.
- Save data is stored in `localStorage` under keys starting with `cd141.`.

## CI / CD

GitHub Actions run on every pull request and on pushes to any branch except `main`:

- `.github/workflows/ci.yml` runs `validate:segments`, `lint` and `build` on Node 20 and Node 22.
  - It writes a bundle-size summary for each run.
  - It attaches the built `dist/` as a downloadable artifact on pull requests, so you can review the build.
- `.github/workflows/deploy.yml` builds and deploys to GitHub Pages (the `gh-page` branch) on every push to `main`.
- Dependabot opens weekly update PRs for npm packages and monthly ones for GitHub Actions.

## Project structure

```text
src/
  main.ts, config.ts   entry point and all gameplay constants
  core/                Game, fixed-step loop (60 Hz), EventBus, StateMachine, seeded RNG
  input/               touch + keyboard input with a 0.15 s buffer
  world/               road, lanes, segment loading / chaining / validation
  entities/            player, thief, obstacles, pickups, projectiles, props
  systems/             collision, buffs, phases, score, camera, cutscenes, audio, graphics
  characters/          GLB character factory and animation control
  modes/               Casual and Endless rules
  ui/                  HUD, menus, dialogs (HTML/CSS overlay)
  save/                localStorage wrapper
  data/segments/       hand-designed map segments (JSON)
public/models/         rigged GLB characters and vehicles
scripts/               build helpers (audio manifest, segment validator)
docs/                  progress log and audio guide
```

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

The source code is released under the [MIT License](LICENSE). Fonts (Anton SC, Playpen Sans) are under the SIL Open Font License. Three.js is under the MIT License.
