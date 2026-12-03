# Changelog

All notable changes to Fateqviz are documented in this file.

## 1.0.0-android (2026-12-03)

Android 1.0.0 port with full feature parity to Windows 1.0.0 (Stages A0 to A8).

- **Capacitor 9 shell and strict offline manifest (Stages A0 and A1):** Added standalone Android web build (`vite.android.config.ts`, `capacitor.config.ts`, `minSdk 26` / Android 8.0+, `targetSdk 35`), omitted `android.permission.INTERNET` and storage permissions from `AndroidManifest.xml`, hid desktop window chrome in `TitleBar` on Android, and wired LIFO system Back handling via `@capacitor/app`.
- **Native Java SQLite engine (Stage A2):** Implemented `FateqvizDb.java` and `FateqvizPlugin.java` over built-in Android `SQLiteDatabase` (WAL, `foreign_keys = ON`, `PRAGMA user_version` migrations, 7-table parity) with shared validation (`src/shared/validate.ts`) and TypeScript bridge (`src/android/dbBridge.ts`) covering all 27 `DbApi` methods.
- **Mobile responsive UI (Stages A3 and A4):** Adapted Home, Folders, Set Editor, CardRow, Modals, all 5 study modes (including Flashcards touch swipe), Stats, and Settings for portrait (`360x800`) and landscape (`800x360`) screens with safe-area insets, `>= 44px` touch targets, `adjustResize`, and flat `--color-paper` reading areas.
- **Native offline TTS and Photo Picker media (Stage A5):** Added `FateqvizTts.java` over `android.speech.tts.TextToSpeech` (offline EN/RU voices) and `FateqvizMedia.java` using Android Photo Picker (`PickVisualMedia`), magic-byte/5 MB validation, app-private `filesDir/media/` storage, orphan cleanup, and same-origin `/__fateqviz_media__/` WebView serving.
- **Cross-platform PKZIP backup, SAF export, and clipboard (Stage A6):** Implemented pure-Java `FateqvizZip.java` and `FateqvizBackup.java` with full `fateqviz-backup` v1 round-trip compatibility with Windows (`.zip` archives with all 7 tables + `media/` and `.pre-restore.*.bak` safety copies), SAF `CreateDocument`/`OpenDocument` flows, and native `ClipboardManager` copy for the AI import prompt.
- **Adaptive icons, splash screen, and system bars (Stage A7):** Added deterministic `npm run android:icons` generator from `assets/icon-source.png`, light/dark `Theme.SplashScreen` and pre-Android 12 `splash.xml` matching `tokens.css`, and live edge-to-edge status/navigation bar contrast sync without white WebView flash.
- **Signed minified release APK pipeline and license audit (Stage A8):** Configured R8/ProGuard protection for `MainActivity` and `FateqvizPlugin`, added env-var / gitignored `android/keystore.properties` release signing (`android/keystore.properties.example`), added `npm run android:release` producing verified `dist/Fateqviz-1.0.0-android.apk` (`apksigner verify` + `aapt2` permissions/badging checks), and updated `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, and `README.md` with AndroidX Apache-2.0 notices.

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
