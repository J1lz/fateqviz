# Fateqviz

Fateqviz is an offline desktop flashcard app for Windows. Create sets of cards and study them. It needs no account and makes no network requests. Current stage: 0b (name and identity done: logo, name check in `docs/NAME-CHECK.md`, `npm run notices`). Only the scaffold and window frame exist so far.

See `docs/PLAN.md` for the full plan.

## Requirements
Node.js 20 or newer.

## Run
```
npm install
npm run dev     # opens the app window
npm test        # builds, runs unit tests and a smoke test that launches Electron
npm run build   # production build into out/
npm run notices # regenerates THIRD-PARTY-NOTICES.md
```

## License
MIT, see `LICENSE`. Dependency licenses: `docs/LICENSES.md`.
