# AGENTS.md

Rules for any AI agent working in this repo. Read this file first, every session.

## Project
Fateqviz: an offline flashcard app for Windows. No account, no network, data in a local SQLite file.
Stack: Electron 45, electron-vite 6, Vite 8, React 19, TypeScript 7, Vitest 5, better-sqlite3 13.2.0, Node 24, Windows 11, PowerShell.
The current stage and test counts are not written here: see `docs/CHECKLIST.md` and the newest section of STEP_REPORT.md.

## Who does what
- Owner (human): decides, reviews, runs `git add -A` and `git commit`.
- Reviewer (separate chat): writes the step prompts.
- Agent (you): executes one step prompt, stays inside its scope, writes the report.

## Session start
1. Read AGENTS.md (this file).
2. Read `docs/PLAN.md` for the current stage, the visual style (section 3) and the legal checklist.
3. Read the newest (top) section of STEP_REPORT.md and `docs/CHECKLIST.md`.
4. Run `npm test` once to get the baseline before changing anything. Note the file and test counts.
5. Snapshot the real data folder (file count, path listing hash, sha256 of fateqviz.db) if the step launches the app.

## Commands
- `npm run dev`: electron-vite dev server and app window, runs until closed. Always set FATEQVIZ_DATA_DIR to a temp folder first; never leave it running.
- `npm run build`: electron-vite production build into out/. About 5 s.
- `npm test`: `electron-vite build`, then `vitest run`: unit tests plus the Electron smoke runs (two real app launches, temp data folder). About 15 s.
- `npm run smoke:dev`: `scripts/smoke-dev.mjs`, runs `electron-vite dev` in smoke mode with a temp data folder, checks the SMOKE line, kills the process tree. About 15 to 30 s.
- `npm run typecheck`: `tsc --noEmit`. About 5 s.
- `npm run screenshots`: `scripts/screenshots.mjs`, builds, seeds a temp DB, writes 1000x700 PNGs to `docs/design/screens`. About 20 s.
- `npm run notices`: `scripts/notices.mjs`, regenerates THIRD-PARTY-NOTICES.md deterministically. About 2 s.

PowerShell, temp data folder for a manual dev run:
`$env:FATEQVIZ_DATA_DIR = (New-Item -ItemType Directory -Path "$env:TEMP\fateqviz-dev-$(Get-Random)").FullName; npm run dev`

If Electron exits with code 2147483651 and empty stderr, the shell sandbox blocked it; rerun the same command in an unsandboxed shell, do not change the test.

## Hard rules
1. Never commit and never create git bundles. Do not touch git history. The owner runs `git add -A` and `git commit`.
2. Never touch the real %APPDATA%\Fateqviz. Every app launch (dev, smoke, screenshots, tests) uses a temp folder via FATEQVIZ_DATA_DIR. Smoke mode (FATEQVIZ_SMOKE=1) refuses to start without it (`src/main/dataDir.ts`).
3. Add no dependency without the owner's agreement. A new dependency needs a permissive license, an entry in `docs/LICENSES.md`, and THIRD-PARTY-NOTICES.md regenerated with `npm run notices`.
4. Reading area (`docs/PLAN.md` section 3): card text, answers and inputs sit on flat paper. No grain, halftone, wobble, text shadows or script fonts on or behind text. Correct and wrong states always carry an icon.
5. Colors, shadows, borders, radii and durations come from `src/renderer/styles/tokens.css`. No raw hex in component CSS. Contrast pairs are tested.
6. All visible UI text and aria-labels live in `src/renderer/strings.ts`, EN and RU, with key parity (tested). Russian plurals use `src/shared/plural.ts`.
7. The renderer reaches the database only through the typed `window.fateqviz.db` API: named methods, no raw SQL, no generic channel. Every IPC handler validates input in the main process and returns `{ ok, data }` or `{ ok, error }`. All SQL is parameterized.
8. Keep the CSP in `src/renderer/index.html` strict: no network.
9. Legal: original name, logo and art only. Never embed `docs/design/ref-variant-a.jpg` or copy it pixel by pixel. No asset, font or character from any existing game, cartoon or studio.
10. No em dashes anywhere: not in project files, not in text for the owner. Use a colon, comma or period.
11. Tests are real. DB tests use real better-sqlite3 on temp files; UI behavior is checked in the real Electron app through the smoke runs. Never weaken, skip or delete a test to make it pass.
12. Before reporting a step done: `npm run typecheck` clean and the full `npm test` green three runs in a row.
13. Stay in the prompt's scope. Touch only the files it allows; check with `git status` and `git diff --stat`.
14. Windows shell: PowerShell. Do not leave long-running processes (dev server, Electron) running. Use the smoke scripts for checks that need a window. After every launch confirm no leftover electron or node processes of this project remain (`Get-Process electron, node`).
15. End every step with the report described in Report format below.

## Code map
- `src/main`: Electron main process: window, data folder resolution (`dataDir.ts`), smoke mode driver (`smoke.ts`).
- `src/main/db`: SQLite layer: connection, migrations, repository, input validation, IPC handlers and registration.
- `src/preload`: exposes the narrow typed `window.fateqviz` API to the renderer.
- `src/renderer`: React UI: `App.tsx`, `strings.ts`, `index.html` (CSP), `components` (title bar), `styles` (tokens, global CSS).
- `src/renderer/features/sets`: home page with deck tiles, set editor, card rows, dialogs, pure draft logic.
- `src/shared`: code shared by main and renderer: app name, DB types, Russian plurals.
- `tests`: Vitest suites: unit tests (data dir, db, design, draft logic, identity, plurals, style and string tables, this file) and the Electron smoke test.
- `scripts`: Node scripts behind `npm run smoke:dev`, `npm run screenshots`, `npm run notices`.
- `docs`: plan, checklist, licenses, name check, design reference and screenshots.

## Report format
- At the end of every step add a new section at the TOP of STEP_REPORT.md, in Russian, separated from the previous one by `---`.
- Contents: what changed (files), test output with final numbers (files and tests), what was executed versus only read, what is not verified, real data folder before and after if the app was launched.
- Tick boxes in `docs/CHECKLIST.md` only after the check was actually run; leave manual checks unticked with "(to verify by the user)".
- Final chat message: Russian, at most 20 lines, no code echo, refers to STEP_REPORT.md.
- Reviewer prompts end with "Provide ONLY the code. No explanations, no greetings, no introductory or concluding remarks. If a file is modified, output only the updated code block." Follow it for the final message, within the limits above.
