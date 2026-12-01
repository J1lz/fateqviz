# Changelog

All notable changes to Fateqviz are documented in this file.

## 1.0.0 (2026-12-01)

Release milestone (Stages 16, 16a, and 16b).

- **Windows installer:** Configured per-user NSIS installer (`electron-builder.yml`, `build/installer.nsh`) producing `dist/Fateqviz-Setup-1.0.0.exe` with Desktop/Start Menu shortcuts, no elevation required, unpacked native `better-sqlite3` prebuild, and an interactive uninstall prompt that keeps `%APPDATA%\Fateqviz` by default.
- **Custom application icon:** Added deterministic multi-size icon pipeline (`scripts/make-icon.mjs`, `npm run icon`) reading `assets/icon-source.png` (or `.jpg`) to generate `assets/icon.ico` (16, 32, 48, 64, 128, 256 px for executables and NSIS installer/header), `assets/icon-256.png` (runtime Electron window icon), and `assets/icon-64.png` (custom title bar icon), while excluding `assets/icon-source.*` from packaged builds.
- **Release polish (Stage 16b):** Updated RU/EN AI import prompts to prioritize a ready-to-download `.json` file (with single fenced JSON block fallback), enlarged the AI prompt button, and added a right-click context menu on home deck tiles with a confirmed Delete action.
- **Packaged verification:** Added `scripts/smoke-packaged.mjs` (`npm run smoke:packaged`) to verify unpacked `Fateqviz.exe`, legal files (`THIRD-PARTY-NOTICES.md`, `LICENSE.fateqviz.txt`, `LICENSE.electron.txt`, `LICENSES.chromium.html`), unpacked SQLite addon, exclusion of design reference and icon-source assets, zero bundled `.db`/`.sqlite` files with an empty first start, and multi-launch SQLite persistence in a temp directory.
- **Licensing and documentation:** Completed `license-checker-rseidelsohn` audit in `docs/LICENSES.md`, regenerated `THIRD-PARTY-NOTICES.md`, updated `README.md` (including the unsigned-build Windows SmartScreen note), and added `CHANGELOG.md`.

## 0.2.0 (2026-12-01)

v1 feature complete, polish, safety pass, and AI-friendly import (Stages 9 to 15a).

- **Spaced repetition (FSRS):** Added `ts-fsrs` scheduling, due review queue, Again/Hard/Good/Easy rating previews, and unlimited practice-ahead.
- **Match game:** Added timed pair-matching board with stored personal best times.
- **Local media and TTS:** Added local card image attachments stored in `%APPDATA%\Fateqviz\media\` via read-only `fateqviz-media://` protocol and offline Windows Web Speech API playback.
- **Stats and settings:** Added mastery %, card state counts, 14-day study history chart, per-card review history, Light and Dark 1930s themes, full English/Russian localization, default shuffle, reduced-motion toggle, and TTS voice preference.
- **Anki and AI-friendly import:** Added Anki plain-text `.txt` parser (`#separator:`, `#html:`, column mapping) and AI-friendly offline import with copyable prompt (`app:copy-text` clipboard IPC) and resilient JSON extraction/repair.
- **Safety and polish:** Added strict `isAllowedRequestUrl` session network filter, permission denial, React `ErrorBoundary`, empty/error recovery views, and keyboard/contrast accessibility pass.

## 0.1.0 (2026-11-30)

Offline MVP (Stages 0 to 8).

- **Core desktop shell and database:** Electron + React + TypeScript + `better-sqlite3` with custom frameless 1930s-inspired title bar, local `OFL-1.1` fonts, strict offline CSP, and schema migrations (`PRAGMA user_version`).
- **Sets, cards, and folders:** Home deck grid, set editor with card reordering and starring, and folder management.
- **Study modes:** Flashcards (3D flip, shuffle, term/definition first, reduced-motion support), Learn (MCQ + typed rounds with retry queue), and Test (MCQ, true/false, written, matching with review).
- **Import, export, and backup:** Plain-text/CSV/TSV import with preview and rights notice, RFC 4180 CSV and `fateqviz-set` JSON export/import, and full `.zip` backup/restore (`docs/FORMAT.md`).
