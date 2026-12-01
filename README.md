# Fateqviz

AI agents: read AGENTS.md first.

Fateqviz 1.0.0 is an offline desktop flashcard app for Windows. Create sets of cards, organize them into folders, study offline, and keep all data in a local SQLite database with zero accounts, zero telemetry, and zero network requests.

## Features (1.0.0)

- **Sets, cards, and folders:** Create, edit, and delete study sets; add, edit, reorder, star, and delete cards; organize sets with folders and filters.
- **Five study modes:**
  - **Flashcards:** 3D flip, shuffle, term-first or definition-first toggle, starred cards, keyboard shortcuts.
  - **Learn:** Adaptive rounds with multiple-choice and typed-answer stages, retry queue, and accuracy summary.
  - **Test:** Configurable generated tests (multiple choice, true/false, written, matching) with instant grading and wrong-answer review.
  - **Match:** Timed pair-matching game with stored personal best time.
  - **Spaced repetition (FSRS):** Review due queue powered by `ts-fsrs` with Again/Hard/Good/Easy scheduling and unlimited practice-ahead.
- **Media and speech:** Attach local card images (copied into `%APPDATA%\Fateqviz\media\`) and speak terms/definitions offline using installed Windows text-to-speech voices.
- **Stats and settings:** Per-set mastery, card states, 14-day study history chart, per-card history, Light and Dark 1930s themes, English and Russian UI, default shuffle, reduced-motion toggle, and preferred TTS voice selection.
- **Import, export, and backup:**
  - Import from a text export of other flashcard apps (CSV, TSV, plain text with tab/comma/dash/custom separators, or Anki plain-text `.txt`), Fateqviz JSON, or AI-friendly offline JSON import (copy a self-contained prompt and paste back the generated JSON).
  - Export any set to CSV or JSON, or create and restore full `.zip` backups (`docs/FORMAT.md`).

## Strict offline guarantee

Fateqviz requires no account, collects no telemetry, and blocks all external network requests in both the renderer Content Security Policy and the Electron main session (`src/main/security.ts`).

## Windows installer (Fateqviz-Setup-1.0.0.exe)

Build or download `dist/Fateqviz-Setup-1.0.0.exe`:
- **Per-user NSIS installer:** Installs for the current Windows user without administrator privileges, supports choosing the install directory, and creates Desktop and Start Menu shortcuts.
- **Uninstall and user data:** Uninstalling removes the application files while keeping `%APPDATA%\Fateqviz` by default. Interactive uninstallers ask whether you also want to delete `%APPDATA%\Fateqviz` (default: **No**).

### Windows SmartScreen note (unsigned build)

The `1.0.0` Windows installer is currently an unsigned open-source build. When running `Fateqviz-Setup-1.0.0.exe`, Windows SmartScreen may display **"Windows protected your PC"** ("Unknown publisher"). To install after verifying the source or release checksum, click **More info** and then **Run anyway**.

## Data folder

All user data is stored locally in `%APPDATA%\Fateqviz`:
- `fateqviz.db`: SQLite database (WAL mode, schema migrations with automatic pre-migration backups).
- `media\`: Local card images.
- `backups\`: Safety copies created automatically before backup restores.

Set `FATEQVIZ_DATA_DIR` to override the data folder (all automated tests and smoke scripts use a temporary directory and never touch real user data).

## Development and build commands

Requirements: Node.js 24+ on Windows 11.

```powershell
npm install             # install dependencies
npm run dev             # launch Electron dev server (set FATEQVIZ_DATA_DIR to a temp folder)
npm run build           # production Electron/Vite build into out/
npm run typecheck       # TypeScript typecheck (tsc --noEmit)
npm test                # build + Vitest unit tests + real Electron smoke suite
npm run smoke:dev       # verify electron-vite dev window in temp data dir
npm run icon            # regenerate assets/icon.ico from assets/logo.svg
npm run notices         # regenerate THIRD-PARTY-NOTICES.md deterministically
npm run pack            # unpack app into dist/win-unpacked without NSIS installer
npm run dist            # build Fateqviz-Setup-1.0.0.exe into dist/
npm run smoke:packaged  # verify dist/win-unpacked/Fateqviz.exe, legal files, and SQLite
```

## License and notices

- Application license: MIT (`LICENSE`).
- Bundled runtime/font notices: `THIRD-PARTY-NOTICES.md` (shipped in the installer root alongside `LICENSE.fateqviz.txt`, `LICENSE.electron.txt`, and `LICENSES.chromium.html`).
- Full dependency audit table: `docs/LICENSES.md`.
- Other project docs: `CHANGELOG.md`, `docs/FORMAT.md`, `docs/NAME-CHECK.md`, `docs/PLAN.md`.
