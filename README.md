# Fateqviz

AI agents: read AGENTS.md first.

Fateqviz is an offline desktop flashcard app for Windows. Create sets of cards and study them. It needs no account and makes no network requests. Current stage: 3 (folders: filter bar with counts, create, rename and delete folders with confirmation while keeping their sets, move sets into a folder from the editor). Earlier: stage 2 (home page with deck tiles and set editor), stage 1 (SQLite layer), name and identity (`docs/NAME-CHECK.md`, `npm run notices`).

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

## Data folder and tests
The database is `fateqviz.db` in the Electron user data folder (`%APPDATA%\Fateqviz`). Set `FATEQVIZ_DATA_DIR` to use another folder; tests and smoke runs always do, so they never touch real data. better-sqlite3 ships one N-API prebuilt binary that loads in both Node (Vitest) and Electron, so tests use the real driver and no native rebuild step exists.
