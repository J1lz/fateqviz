# Checklist

Tick a box only after running the check.

## Agent environment (Antigravity)
- [x] AGENTS.md exists and is guarded by a test (tests/agents.test.ts)
- [ ] A first prompt was executed in Antigravity and it followed the rules (no commit, temp data folder) (to verify by the user)

## Stage 0a: Repo and scaffold
- [x] npm install works
- [x] npm run dev opens a window titled Fateqviz
- [x] npm test passes (unit test + Electron smoke test)
- [x] No network requests at startup
- [x] LICENSE, README, docs/LICENSES.md present

## Stage 0c: Style tokens and window frame
- [x] Frameless window, min size 800x560 (smoke test)
- [x] Title bar with drag region and three no-drag buttons (smoke test)
- [x] Maximize/restore and minimize work, icon follows window state (smoke test)
- [x] Fonts load for latin and cyrillic text, no network (smoke test, unit tests)
- [x] CSP has font-src 'self', page fetch to the internet is rejected (smoke test)
- [x] Contrast of token pairs at least 4.5 (unit test)
- [x] npm run typecheck and npm test green three runs in a row
- [x] Visual look of bar, buttons, notches, fonts (confirmed by the user)
- [x] Pressed state and focus outline look right (confirmed by the user)
- [x] Double click on the empty bar maximizes (confirmed by the user)

## Stage 0b: Name and identity
- [x] Name Fateqviz applied everywhere, old name absent from repo (tests/identity.test.ts, grep)
- [x] docs/NAME-CHECK.md lists every source: searched or NOT CHECKED with link (unit test)
- [x] assets/logo.svg: original, flat, no text/script/external refs (unit test); shown in title bar, loads under CSP (smoke test)
- [x] `npm run notices` generates THIRD-PARTY-NOTICES.md, second run byte-identical (hash compare)
- [x] npm run typecheck and npm test green three runs in a row
- [ ] Trademark databases, Microsoft Store, Google Play searched manually by the user (see NAME-CHECK.md)
- [ ] Look of the logo in the title bar (to verify by the user)

## Stage 1: Database layer
- [x] LICENSE holds "Copyright (c) 2026 Evgeny Bolohovtsev", no placeholder (unit test)
- [x] better-sqlite3 13.2.0 (exact) loads in plain Node and in Electron 45.3.2 with the same prebuilt binary, no rebuild needed (probe, both ran)
- [x] Schema: 7 tables in migration 1, foreign keys ON, WAL, indexes (unit test)
- [x] Migrations: fresh, idempotent, extra migration, failing one rolls back, backup appears (unit tests)
- [x] Cascades, folder delete keeps sets, card positions contiguous, star toggle, reopen persistence, SQL injection strings stored as text (unit tests)
- [x] IPC handlers validate input and return a result object, never throw (unit tests)
- [x] Smoke: two Electron launches with a temp FATEQVIZ_DATA_DIR, the set created in launch 1 is listed in launch 2
- [x] `npm run notices` includes better-sqlite3, two runs byte-identical
- [x] npm run typecheck and npm test green three runs in a row
- [x] Real %APPDATA%\Fateqviz untouched by tests and dev runs (file listing compared before and after)
- [x] Look of the temporary database panel (superseded by stage 2: the panel is removed)
- [x] Manual restart check: create a set with the button in `npm run dev`, close, start again, the set is still listed (confirmed by the user)

## Stage 2: Sets list and editor
- [x] Home page lists sets as deck tiles, empty state with a button, DevDbPanel removed (smoke, executed)
- [x] Create, edit, delete sets; add, edit, delete, reorder cards (smoke launch 1 and 2, executed)
- [x] Persistence across two Electron launches with a temp FATEQVIZ_DATA_DIR (smoke, executed)
- [x] Delete asks via ConfirmDialog, cancel keeps the set, confirm removes it (smoke, executed)
- [x] Dialog a11y: role, aria-modal, label, focus in, Tab trap, Escape, focus return (smoke, executed)
- [x] Russian plurals and string tables, draft and error logic (unit tests)
- [x] typecheck and npm test green three runs in a row; notices unchanged; dev x3 and smoke:dev x3
- [x] Real %APPDATA%\Fateqviz unchanged (count, listing hash, sha256 of the db)
- [x] Screenshots written to docs/design/screens (home, empty, editor, confirm)
- [ ] Visual check of the screens against the reference (to verify by the user)
- [ ] Manual restart check in `npm run dev` with real data (to verify by the user)

## Stage 3: Folders
- [x] Filter bar above the grid: "All sets", "Unsorted", each folder with its set count, "+ New folder", active state with aria-pressed, wraps without horizontal overflow (smoke, executed)
- [x] Create folder dialog with validation (empty, too long, case-insensitive duplicate in the renderer) and icon; creating selects the new folder (smoke and unit tests, executed)
- [x] Selected folder shows Rename and Delete folder; delete asks via ConfirmDialog stating sets are kept and moved to Unsorted, cancel keeps the folder, confirm deletes the folder and returns to "All sets" while keeping its sets (smoke launch 1 and 2, executed)
- [x] Editor "Folder" select moves the set immediately; returning to home keeps the filter if the set still matches it (smoke and unit tests, executed)
- [x] Creating a set while a folder is selected creates it inside that folder (smoke, executed)
- [x] Plural labels for "N sets" in EN and RU, pure folder logic tested in tests/folders.test.ts (unit tests, executed)
- [x] typecheck and npm test green three runs in a row; notices unchanged; dev x3 and smoke:dev x3 (executed)
- [x] Real %APPDATA%\Fateqviz unchanged (count, listing hash, sha256 of the db)
- [x] Screenshots written to docs/design/screens (stage3-folders.png, stage3-folder-confirm.png, stage3-editor-folder.png)
- [ ] Visual check of the screens against the reference (to verify by the user)
- [ ] Manual restart check in `npm run dev` with real data (to verify by the user)

## Stage 4: Flashcards mode
- [x] Pure Fisher-Yates shuffle (`src/shared/shuffle.ts`) and session state (`src/renderer/features/study/flashcardsState.ts`) with unit tests (tests/shuffle.test.ts, tests/flashcards.test.ts, executed)
- [x] Editor "Study" button (`btn-study`) disabled when set has 0 cards, flushes pending write queue, opens Flashcards and returns cleanly to the editor (smoke, executed)
- [x] Framed 1930s study stage with progress `1 / N`, double-outlined cream card, static stacked card silhouette, front badge and back compact front-title header on flat paper (smoke and screenshots, executed)
- [x] Flip (click, Space, Enter on card), prev/next (buttons and Left/Right arrows), button focus guard, definition-first toggle, shuffle on/off restoring original order, star toggle with `aria-pressed`, and 800x560 fit (smoke launch 1, executed)
- [x] Star state persists across two Electron launches with a temp FATEQVIZ_DATA_DIR (smoke launch 2, executed)
- [x] EN and RU string key parity and `flashcards.css` token-only / no-transition / no-animation guard (tests/style.test.ts, executed)
- [x] typecheck and npm test green three runs in a row; smoke:dev green (executed)
- [x] Real %APPDATA%\Fateqviz unchanged (count, listing hash, sha256 of the db)
- [x] Screenshots written to docs/design/screens (stage4-flashcard-front.png, stage4-flashcard-back.png)
- [ ] Visual check of the screens against the reference (to verify by the user)
- [ ] Manual restart check in `npm run dev` with real data (to verify by the user)

## Stage 4a: Card look and animations
- [x] Open a set, Space flips the card with the overshoot and the back is readable on flat paper (smoke and style tests, executed)
- [x] With Windows animation preference off or prefers-reduced-motion emulated, durations compute to 0ms (smoke test via CDP Emulation.setEmulatedMedia, executed)
- [x] Correct and wrong feedback show an icon in both motion modes (`FeedbackBadge`, `tests/feedback.test.tsx`, executed)
- [ ] Deck tiles in the grid look like the left panel of the reference, compared side by side by the user (to verify by the user)

## Stage 5: Learn mode
- [x] Pure Learn logic (`src/shared/learn.ts`): answer normalization (NFC, trim, collapsed whitespace, locale-lowercase, empty rejected), round building (5-7 cards), unique shuffled distractors, adaptive MCQ -> written progression and delayed retry queue (tests/learn.test.ts, 24 tests, executed)
- [x] Editor "Learn" button (`btn-learn`) disabled on empty sets, enabled when cards exist, flushes write queue before opening LearnPage, and returns cleanly to the editor (smoke launch 1, executed)
- [x] Learn UI inside 1930s `.stage` frame with flat-paper reading areas, progress bar (`role="progressbar"`), MCQ 1-4 options with check/cross icons and `FeedbackBadge`, auto-focused written input with expected answer on wrong, keyboard shortcuts (`1`-`4`, `Enter`, `Escape`), and finish screen with counts and restart/back actions (smoke launch 1, executed)
- [x] End-to-end 4-card Learn smoke flow: intentional wrong MCQ shows `feedback-wrong` with SVG icon and `learn-expected`, returns later in session; typed `"  d3  "` matches `"D3"` with `feedback-correct` SVG icon; finish screen shows mastered 4, correct 8, wrong 1, 89%; fits `800x560` (smoke launch 1, executed)
- [x] EN and RU string key parity and `learn.css` token-only / transform-opacity motion guard (tests/style.test.ts, executed)
- [x] typecheck and npm test green three runs in a row; smoke:dev green (executed)
- [x] Real %APPDATA%\Fateqviz unchanged (count, listing hash, sha256 of the db)
- [x] Screenshots written to docs/design/screens (stage5-learn-mcq.png, stage5-learn-written-feedback.png, stage5-learn-finish.png)
- [ ] Visual check of the Stage 5 screenshots (to verify by the user)
- [ ] Manual Learn session check in `npm run dev` (to verify by the user)

## Stage 6: Test mode
- [x] Pure Test generation and grading logic (`src/shared/testgen.ts`): all 4 question types (`mcq`, `truefalse`, `written`, `matching`), unique card selection, count clamping, distractor edge-case fallbacks, and per-item grading with wrong-answer details (`tests/testgen.test.ts`, 8 tests, executed)
- [x] Editor "Test" button (`btn-test`) disabled on empty sets, enabled when cards exist, reachable via Tab, flushes write queue before opening TestPage, fits `800x560` without horizontal overflow, and returns cleanly to the editor (smoke launch 1, executed)
- [x] Test UI inside 1930s `.stage` frame with `.stage__scroll`: config panel (`test-config`) with count input, 4 type toggles, and inline icon validation error; right-panel answer bars with green check and red cross SVG tabs on flat paper; written and matching controls with graded feedback; results summary (`test-score`, `test-percent`, `test-wrong-review`) and `btn-test-new` / `btn-test-done` actions (smoke launch 1, executed)
- [x] End-to-end Test smoke flow on 4-card set: config validation error with icon when 0 types selected, 4-question mixed test (`mcq`, `truefalse`, `written` with mixed case/spaces) yielding `3 / 4` (`75%`) with missed item in `test-wrong-review` and check/cross SVG icons, plus `matching`-only test yielding `4 / 4` (`100%`), fitting `800x560` without horizontal overflow (smoke launch 1, executed)
- [x] EN and RU string key parity and `test.css` token-only / transform-opacity motion guard (`tests/style.test.ts`, executed)
- [x] typecheck and npm test green three runs in a row; smoke:dev green (executed)
- [x] Real %APPDATA%\Fateqviz unchanged (count, listing hash, sha256 of the db)
- [x] Screenshots written to docs/design/screens (stage6-test-config.png, stage6-test-active.png, stage6-test-results.png)
- [ ] Visual check of the Stage 6 screenshots against the right panel of docs/design/ref-variant-a.jpg (to verify by the user)
- [ ] Manual Test session check in `npm run dev` (to verify by the user)

## Stage 7: Import (text/CSV/TSV)
- [x] Pure card import parser (`src/shared/parseCards.ts`): `tab`, `comma`, `dash` (hyphenated words preserved), `custom` separators; UTF-8 BOM, CRLF, RFC 4180 quotes, escaped `""`, multiline quoted fields, skipped blank lines, all 6 bad-line reasons with 1-based line numbers, safe empty custom separator guard, `detectSeparator`, `titleFromFileName` (`tests/parseCards.test.ts`, 15 tests, executed)
- [x] Home page "Import" button (`btn-import`) next to "+ New set", reachable via Tab, passes active folder filter into `ImportPage`; Escape/back returns to Home and successful import opens the created set in `SetEditor` (smoke launch 1, executed)
- [x] Import UI inside 1930s `.stage` frame with `.stage__scroll`: always-visible rights notice (`import-rights-notice`) with inline SVG icon on flat paper (zero forbidden brand names), title/description/folder fields, `.txt/.csv/.tsv` file picker with 5 MB cap, separator pills + custom input, paste box, live valid/flagged preview with SVG warning icons, inline icon validation errors, and `800x560` fit with zero horizontal overflow (smoke launch 1, executed)
- [x] End-to-end Import smoke flow: CSV quoted commas and escaped `""` in paste box -> 2 valid / 0 bad; realistic 20-valid + 2-bad `.txt` via real `DataTransfer` file input -> title auto-prefilled `imported-20`, auto-detected `tab`, 20 valid / 2 flagged bad lines with SVG icons, created set opens in `SetEditor` with 20 cards in SQLite, persists across restart into launch 2, zero blocked network requests (smoke launch 1 and 2, executed)
- [x] EN and RU string key parity and `import.css` token-only / transform-opacity motion guard (`tests/style.test.ts`, executed)
- [x] typecheck and npm test green three runs in a row; smoke:dev green (executed)
- [x] Real %APPDATA%\Fateqviz unchanged (count, listing hash, sha256 of the db)
- [x] Screenshot written to docs/design/screens (`stage7-import-preview.png`) and checked for no regression on `stage2-home.png` / `stage3-folders.png`
- [ ] Visual check of the Stage 7 screenshot (`stage7-import-preview.png`) (to verify by the user)
- [ ] Manual import of a real local .txt/.csv/.tsv file in `npm run dev` (to verify by the user)

## Stage 8: Export and backup
- [x] Pure set export and JSON import helpers (`src/shared/exportSet.ts`): RFC 4180 CSV (`exportSetToCsv`, exact round-trip with `parseCards` comma separator), versioned set JSON (`fateqviz-set` v1, `exportSetToJson` / `parseSetJson` with BOM, `LIMITS`, and `starred` validation), and `safeExportFileName` Windows sanitization (`tests/exportSet.test.ts`, 8 tests, executed)
- [x] Zero-dependency PKZIP module (`src/main/zip.ts`, built-in `node:zlib` only) and full backup/restore engine (`src/main/backup.ts`): all 7 tables + `media/` round-trip byte-for-byte into clean folder, missing/stale `media/` handling, pre-restore `.bak` safety copy in `<dataDir>/backups/`, atomic SQLite transaction, strict validation/FK/CRC/path-traversal/zip-bomb guards (`tests/backup.test.ts`, 8 tests, executed)
- [x] Typed IPC and preload API (`window.fateqviz.backup`: `exportSet`, `createBackup`, `inspectBackup`, `restoreBackup`, `cancelRestore`) with native Save/Open dialogs in main process, single-use random restore tokens, smoke-only dialog hook confined to `FATEQVIZ_DATA_DIR`, and optional `starred` flag in `createSet` (`tests/db.test.ts`, executed)
- [x] Export, Backup, and JSON set import UI: `SetEditor` "Export" button (`btn-export-set`) + `ExportDialog` (CSV/JSON with SVG check/error feedback), `HomePage` "Backup" button (`btn-backup`) + `BackupDialog` + mandatory `ConfirmDialog` showing filename, export date, counts, and safety-copy warning, plus `ImportPage` `.json` detection with `import-json-badge` and preserved `starred` flags (smoke launch 1 and 3, executed)
- [x] End-to-end Electron smoke flow: export `Smoke set` (4 cards, card 1 starred) to CSV and JSON -> re-import both via real `<input type="file">` with identical cards and `starred === 1` -> create full `.zip` backup -> Launch 3 on brand-new clean temp `FATEQVIZ_DATA_DIR` starts empty, verifies `ConfirmDialog` counts, tests Cancel (stays empty), confirms Restore -> reloads restored folder (`Работа 2026`), 4 sets, card counts, `starred === 1`, and pre-restore `.bak` (smoke launch 1, 2, 3, executed)
- [x] Format specification written in `docs/FORMAT.md` (full `.zip` layout, `data.json` all 7 tables, `fateqviz-set` v1 JSON, RFC 4180 CSV, restore safety guarantees; zero em dashes, zero forbidden brand names) (`tests/backup.test.ts`, executed)
- [x] EN/RU string key parity, Russian plurals (`folderCountLabel`, `mediaCountLabel`), `exportBackup.css` token-only / transform-opacity motion guard, zero new npm dependencies (`npm run notices` unchanged) (`tests/style.test.ts`, `tests/plural.test.ts`, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`18 passed (18)`, `241 passed (241)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshots written to `docs/design/screens` (`stage8-export-dialog.png`, `stage8-backup-dialog.png`) and checked alongside `stage2-home.png`, `stage2-editor.png`, `stage3-folders.png`, `stage7-import-preview.png` (executed)
- [ ] Visual check of the Stage 8 screenshots (`stage8-export-dialog.png`, `stage8-backup-dialog.png`) (to verify by the user)
- [ ] Manual export, re-import, and backup/restore test in `npm run dev` with native Windows file dialogs (to verify by the user)

## Stage 9: Spaced repetition
- [ ] 

## Stage 10: Match game
- [ ] 

## Stage 11: Images and TTS
- [ ] 

## Stage 12: Stats
- [ ] 

## Stage 13: Settings and i18n
- [ ] 

## Stage 14: Anki import
- [ ] 

## Stage 15: Polish and safety pass
- [ ] 

## Stage 16: Release
- [ ] 
