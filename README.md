# Sailboy

A browser sailing simulator that teaches sail trim through wind, boat handling, and timed courses.
The designated public URL is [sail.boy.dev](https://sail.boy.dev).

- Sail freely or race timed courses with splits, medals, and replay ghosts.
- Learn to steer, trim the main and jib, tack, and read apparent wind.
- Play with a gamepad, keyboard, or touch controls.

## Development

Sailboy uses TypeScript, Canvas 2D, and Vite. The game simulation runs at a fixed step for
deterministic replays.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Open http://127.0.0.1:4864. The production build is static in `dist/`. The optional
`bun server.ts` command serves that build at http://127.0.0.1:4863.

See the [controls](docs/CONTROLS.md), [simulation model](docs/PHYSICS.md), and
[architecture](docs/ARCHITECTURE.md).
