# CardForge

CardForge is an offline desktop flashcard app for Windows. Create sets of cards and study them. It needs no account and makes no network requests. This is stage 0a: only the project scaffold exists (a window with a heading).

See `docs/PLAN.md` for the full plan.

## Requirements
Node.js 20 or newer.

## Run
```
npm install
npm run dev     # opens the app window
npm test        # builds, runs unit tests and a smoke test that launches Electron
npm run build   # production build into out/
```

## License
MIT, see `LICENSE`. Dependency licenses: `docs/LICENSES.md`.
