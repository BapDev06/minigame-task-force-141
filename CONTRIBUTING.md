# Contributing to Chiến Dịch 141

Thanks for helping out! Bug reports, new map segments, art, sound and code are all welcome.

## Reporting bugs and ideas

Open an issue at <https://github.com/mpc-ou/minigame-task-force-141/issues>. For bugs, include:

- the device and browser you used;
- the steps to reproduce the bug;
- a screenshot or short video if you can.

## Development setup

```bash
git clone https://github.com/mpc-ou/minigame-task-force-141.git
cd minigame-task-force-141
npm install
npm run dev
```

## Workflow

1. Create a branch from `main`, for example `feat/new-obstacle` or `fix/camera-jitter`.
2. Keep each pull request focused on one change.
3. Before you push, make sure all of these pass:
   ```bash
   npm run build
   npm run lint
   npm run validate:segments
   ```
4. Open a pull request using the template. Describe what changed and how you tested it, and add screenshots for visual changes.
5. CI must pass before merging. It runs the same three checks on Node 20 and Node 22. You can download the built game from the run's artifacts to try it.

## Code guidelines

- **Code**
  - TypeScript strict mode. No UI framework (UI is an HTML/CSS overlay) and no physics engine (collision is hand-written AABB).
  - Put every gameplay constant in `src/config.ts`, not inline in code.
  - Give each file one responsibility. Add short comments where the logic is not obvious.
  - Format with Prettier: `npm run format`.
- **Performance (mobile first)**
  - Pool obstacles and pickups.
  - Dispose geometries and materials you remove.
  - Target 60 fps on mid-range phones.
- **Storage:** start `localStorage` keys with `cd141.`.
- **Debugging:** test with `?debug=1`. It shows hitboxes and FPS, and has shortcuts to jump between phases.

## Adding a map segment

Segments are JSON files in `src/data/segments/`. Each one has:

- a biome: `city` or `residential`;
- a difficulty from 1 to 3;
- a length of 120, 240 or 360 m;
- obstacles, money and buff slots, placed by lane (0 to 2) and distance (`z`).

To build a long chain, a segment can name the segment that must follow it with `next`. Mark segments that are only used inside a chain with `chainOnly`.

Always run `npm run validate:segments` before you submit a segment. It checks that the player always has a way through.

## Assets

- **Sounds:** drop files into `src/assets/audio/{sfx,voice,music}` using the names listed in [docs/AUDIO.md](docs/AUDIO.md).
- **3D models:** GLB files in `public/models/`. Character roles are configured in `src/data/roles.json`.
- Only submit assets you made yourself or that are under a license compatible with this project, and name the source in your pull request.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
