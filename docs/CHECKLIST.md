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
- [x] Pinned `ts-fsrs` 6.0.1 (MIT) installed in `package.json`, runtime dependency `@open-spaced-repetition/srs-kit` 1.0.1 (BSD-3-Clause) audited, both recorded in `docs/LICENSES.md`, and `THIRD-PARTY-NOTICES.md` regenerated deterministically with `npm run notices` (two consecutive runs byte-identical, 10 packages) (executed)
- [x] Pure FSRS scheduling module (`src/shared/srs.ts`): deterministic `scheduleCard`, `previewRatings` (strictly monotonic `due(1) < due(2) < due(3) < due(4)` and `> now` without input mutation), `formatInterval` (EN/RU), zero daily caps (`tests/srs.test.ts`, 5 tests, executed)
- [x] SQLite repository, input validation, and typed IPC (`getDueSummary`, `listDueCards` with `includeNotDue` unlimited practice-ahead mode, `reviewCard` transactional upsert into `card_state` and insert into `review_log` with `mode = 'review'`) without adding a new DB migration, verified for reopen persistence and `backup.ts` round-trip (`tests/db.test.ts`, 28 tests, executed)
- [x] HomePage "Review due" button (`btn-review-due`) with live `home-due-count` badge (disabled only when `totalCards === 0`) and SetEditor "Review" button (`btn-review-set`) with `set-due-count` badge (disabled only when set has 0 cards, enabled even at `due === 0`), zero horizontal overflow at `800x560` (smoke launch 1, executed)
- [x] ReviewPage (`src/renderer/features/study/ReviewPage.tsx`, `review.css`) in 1930s `.stage` frame on flat `--color-paper`: Space/Enter reveal, 4 rating buttons (`Again`/`Hard`/`Good`/`Easy`) with shortcuts `1`-`4`, inline SVG icons, next-interval previews, Finish screen with rating counts and unlimited "Review more" (`btn-review-ahead`), Caught-up screen at `due === 0` with "Review more", and Escape return; `800x560` fit verified (smoke launch 1, executed)
- [x] End-to-end Electron smoke flow: review 5 cards with ratings `[1, 2, 3, 4, 3]`, verify strictly increasing `card_state.due` and 5 `'review'` `review_log` rows in SQLite, verify `home-due-count` drops by 5 and persists into launch 2 after restart, and verify unlimited extra review on `Smoke set` when due count is 0 (smoke launch 1 and 2, executed)
- [x] EN/RU string key parity and `review.css` token-only / transform-opacity motion guard (`tests/style.test.ts`, 38 tests, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`19 passed (19)`, `251 passed (251)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshots written to `docs/design/screens` (`stage9-review-rate.png`, `stage9-review-finish.png`) and checked alongside `stage2-home.png` and `stage2-editor.png` (executed)
- [ ] Visual check of the Stage 9 screenshots (`stage9-review-rate.png`, `stage9-review-finish.png`) (to verify by the user)
- [ ] Manual spaced-repetition review session and restart check in `npm run dev` (to verify by the user)

## Stage 10: Match game
- [x] Pure Match game logic (`src/shared/match.ts`): `MIN_MATCH_CARDS = 2`, `MAX_MATCH_PAIRS = 6`, `MISMATCH_PENALTY_MS = 1000`, `buildMatchRound` (unique card cap at 6 pairs / 12 tiles, deterministic custom `rng`), `isMatchPair`, `isNewBestTime`, and `formatMatchTime` (EN/RU tenths of a second and `m:ss.t`) (`tests/match.test.ts`, 7 tests, executed)
- [x] SQLite repository, input validation, and typed IPC (`getMatchBest`, `recordMatchSession`, `DB_METHODS` updated to 22) reusing `sessions` (`mode = 'match'`, `score = elapsedMs`) with no new DB migration, verified for cascade delete, reopen persistence, IPC validation, and `backup.ts` round-trip (`tests/db.test.ts`, 30 tests, executed)
- [x] Navigation and `SetEditor` "Match" / "Подбор" button (`btn-match`) disabled when `< 2` cards, flushes write queue before opening `MatchPage`, reachable via Tab, wraps cleanly with zero horizontal overflow at `800x560` (smoke launch 1, executed)
- [x] `MatchPage` (`src/renderer/features/study/MatchPage.tsx`, `match.css`) in 1930s `.stage` frame on flat `--color-paper`: live timer (`match-timer`), best time pill (`match-best`, `data-best-ms`), responsive grid for 4..12 tiles fitting `800x560`, matched check SVG icons keeping grid slots stable, mismatch `+1s` penalty with cross SVG icons (`match-penalty`) and token-based shake (`--dur-wrong`, off under `prefers-reduced-motion`), finish panel (`match-finish`, `match-new-best` SVG badge, `btn-match-again`, `btn-match-done`), too-few-cards panel (`match-too-few`), and `Escape` return (smoke launch 1, executed)
- [x] End-to-end Electron smoke flow: `btn-match` disabled at 0 and 1 card, enabled at 2+; mismatch shows wrong SVG icons and `match-penalty` SVG then resets; matching all 4 pairs persists `mode = 'match'` row in SQLite, shows `match-finish` (`match-mismatches = 1`, `match-new-best` SVG), restarts cleanly via `btn-match-again`, and persists exact `data-best-ms` into Launch 2 after restart (smoke launch 1 and 2, executed)
- [x] EN/RU string key parity, `match.css` token-only / transform-opacity motion guard, zero new npm dependencies (`package.json` and `THIRD-PARTY-NOTICES.md` unchanged), zero em dashes, zero forbidden brand names (`tests/style.test.ts`, 40 tests, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`20 passed (20)`, `262 passed (262)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshots written to `docs/design/screens` (`stage10-match-board.png`, `stage10-match-finish.png`) and checked alongside `stage2-editor.png` (executed)
- [ ] Visual check of the Stage 10 screenshots (`stage10-match-board.png`, `stage10-match-finish.png`) (to verify by the user)
- [ ] Manual Match game session and restart best-time check in `npm run dev` (to verify by the user)

## Stage 11: Images and TTS
- [x] Local card media storage and security (`src/shared/media.ts`, `src/main/media.ts`, `src/main/mediaIpc.ts`, `src/main/db/repo.ts`, `src/main/db/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/index.html`): flat safe filenames (`img-<24-hex>.<ext>`) in `<dataDir>/media/`, magic-byte + extension + 5 MB validation (PNG/JPEG/WebP/GIF only; SVG/HTML/empty/corrupt/oversized rejected), narrow `window.fateqviz.media` API (`pickCardImage`, `removeCardImage`), main-process-only `setCardImage` (not exposed on `window.fateqviz.db`), safe orphan cleanup on replace/remove/card delete/set delete preserving shared references, and custom read-only `fateqviz-media://card/<filename>` protocol allowed in `img-src` while keeping offline CSP strict (`tests/media.test.ts`, 7 tests, executed)
- [x] Pure TTS logic (`src/shared/tts.ts`) and Web Speech API hook (`src/renderer/features/study/useTts.ts`): `detectTextLang` (Cyrillic vs Latin with fallback) and `selectVoiceForText` (exact locale + `localService` preference, `preferredVoiceUri`, `missing-lang-voice`, `no-voices`), cancellation on side/card change and unmount, toggle stop on click (`tests/tts.test.ts`, 10 tests, executed)
- [x] Editor per-card image controls (`src/renderer/features/sets/imageControl.tsx`, `CardRow.tsx`, `SetEditor.tsx`, `sets.css`): Add image (`card-add-image`), framed thumbnail on flat `--color-paper` (`card-image-thumb`), Replace (`card-replace-image`), Remove (`card-remove-image`), write-queue serialization, inline error mapping, accessible `aria-label`s, Tab reachability, and zero horizontal overflow at `800x560` (smoke launch 1, executed)
- [x] Flashcards image and TTS UI (`src/renderer/features/study/FlashcardsPage.tsx`, `flashcards.css`): card image (`flashcard-image`) shown on definition side (back when term-first, front when `definitionFirst` is toggled) inside framed flat paper fitting `800x560` without clipping or breaking 3D flip; speaker button (`btn-speak`, `aria-pressed`) outside card flip surface with inline SVG icon; inline localized missing-voice notice (`tts-notice`) with SVG icon on flat paper (smoke launch 1, executed)
- [x] End-to-end Electron smoke flow across 3 launches: Launch 1 attaches real PNG, verifies `naturalWidth > 0` in editor and Flashcards (back + `definitionFirst`), `800x560` fit, `failedLoads === 0`, zero blocked network requests, English/Russian TTS invocation, and explicit missing-Russian-voice `tts-notice` with SVG icon; Launch 2 verifies image persistence across restart and removal with orphan file deletion; Launch 3 restores pre-removal backup into clean temp folder verifying `1 медиафайл` / `1 media file` in `ConfirmDialog` and restored image `naturalWidth > 0` (smoke launch 1, 2, 3, executed)
- [x] EN/RU string key parity, CSS token-only / transform-opacity motion guard, zero new npm dependencies (`package.json` and `THIRD-PARTY-NOTICES.md` unchanged), zero em dashes, zero forbidden brand names (`tests/style.test.ts`, 40 tests, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`22 passed (22)`, `279 passed (279)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshots written to `docs/design/screens` (`stage11-editor-image.png`, `stage11-flashcard-image-tts.png`) and visually checked alongside `stage2-editor.png` and `stage4-flashcard-back.png` (executed)
- [ ] Visual check of the Stage 11 screenshots (`stage11-editor-image.png`, `stage11-flashcard-image-tts.png`) (to verify by the user)
- [ ] Manual image attach/replace/remove and Windows TTS voice check (EN/RU) in `npm run dev` (to verify by the user)

## Stage 12: Stats
- [x] Pure stats helpers (`src/shared/stats.ts`): consistent FSRS state mapping (`new`, `learning`, `review`, `relearning` with fallback to `new`), `computeMasteryPercent`, `computeAccuracyPercent`, timezone-offset `localDateKey`, contiguous `buildHistoryBuckets` ignoring out-of-window rows, and `formatShortDayLabel` EN/RU (`tests/stats.test.ts`, 8 tests, executed)
- [x] SQLite repository, validation, and typed IPC (`logStudyAnswers`, `getStatsOverview`, `getSetCardHistory`, `DB_METHODS` updated to 25) reusing migration 1 (`review_log`, `card_state`) with grouped SQL queries (no N+1), transactional rollback on missing `cardId`, cascade delete handling, and `backup.ts` round-trip (`tests/db.test.ts`, 33 tests, executed)
- [x] Study activity logging wired from `LearnPage` (each MCQ and written answer, `mode = 'learn'`, `rating = NULL`) and `TestPage` (batched graded items on submit, `mode = 'test'`, `rating = NULL`) without altering Learn/Test UX (smoke launch 1, executed)
- [x] Navigation and `StatsPage` (`src/renderer/features/stats/StatsPage.tsx`, `stats.css`, `App.tsx`, `HomePage.tsx`, `SetEditor.tsx`): `btn-stats` on HomePage and `btn-set-stats` on SetEditor (disabled only when `!set`, flushes write queue); 1930s `.stage` poster frame on flat `--color-paper` with KPI summary strip, 4 card-state tiles with SVG icons and segmented bar, 14-day pure CSS/SVG stacked history bars (and empty state), per-set mastery list with progress bars and expandable per-card history (auto-loaded when opened from SetEditor), friendly 0-set empty state, Escape/Back return, Tab reachability, and zero horizontal overflow at `800x560` (smoke launch 1, executed)
- [x] End-to-end Electron smoke flow across 3 launches: Launch 1 verifies Learn (`9`), Test (`8`), and Review (`5`) rows (`22` total) match `StatsPage` KPIs, state counts sum to total cards, today's history bar, per-set mastery %, expanded per-card history rows + icons, `800x560` fit, `Escape` return, and `SetEditor` pre-selected card history; Launch 2 verifies Stats review count and mastery % persist across restart; Launch 3 verifies restored backup matches backed-up `review_log` and `card_state` (smoke launch 1, 2, 3, executed)
- [x] EN/RU string key parity, `stats.css` token-only / transform-opacity motion guard, zero new npm dependencies (`package.json` and `THIRD-PARTY-NOTICES.md` unchanged), zero em dashes, zero forbidden brand names (`tests/style.test.ts`, 42 tests, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`23 passed (23)`, `292 passed (292)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshot written to `docs/design/screens/stage12-stats.png` and visually inspected alongside `stage2-home.png` and `stage2-editor.png` (executed)
- [ ] Visual check of `stage12-stats.png`, `stage2-home.png`, and `stage2-editor.png` (to verify by the user)
- [ ] Manual study activity and Stats check in `npm run dev` (to verify by the user)

## Stage 13: Settings and i18n
- [x] Pure settings logic (`src/shared/settings.ts`): `ThemeMode`, `AppSettings`, `SettingsPatch`, `SETTING_KEYS`, `defaultSettings`, `parseSettings` (graceful fallback on missing/unknown/corrupt values, `ttsVoiceUri` cap 300), `serializeSettingsPatch` (`tests/settings.test.ts`, 6 tests including `initFlashcards` with `shuffle: true`, executed)
- [x] SQLite repository, validation, and typed IPC (`getSettings`, `updateSettings`, `DB_METHODS` updated to 27) reusing migration 1 `settings` table with atomic upsert transaction, strict plain-object / allow-list validation, reopen persistence, and `backup.ts` zip round-trip (`tests/db.test.ts`, 35 tests, executed)
- [x] JSON locales (`src/renderer/locales/en.json`, `src/renderer/locales/ru.json`), `strings.ts` compatibility wrapper, and live React `I18nProvider` / `useI18n` (`src/renderer/i18n.tsx`): all renderer components migrated from static `lang`/`t` to `useI18n()`, key parity, non-empty values, zero em dashes, zero forbidden brand names (`tests/style.test.ts`, 54 tests, executed)
- [x] Faithful 1930s dark theme (`:root[data-theme='dark']` + `--color-shadow` in `tokens.css`, dark atmosphere in `global.css`, dark overlay in `sets.css`) and in-app reduced motion (`:root[data-reduced-motion='true']` in `tokens.css` and `motion.css`): all 9 WCAG contrast pairs >= 4.5 in BOTH light and dark themes, light `:root` drift guard intact, all `--dur-*` tokens zeroed under both `prefers-reduced-motion` and `[data-reduced-motion='true']` (`tests/style.test.ts`, executed)
- [x] Settings integration and `SettingsPage` (`src/renderer/features/settings/SettingsPage.tsx`, `settings.css`, `App.tsx`, `HomePage.tsx`, `FlashcardsPage.tsx`, `flashcardsState.ts`, `useTts.ts`, `BackupDialog.tsx`): `btn-settings` on `HomePage`, live Theme (`Light`/`Dark`), Language (`English`/`Русский`), Default shuffle (`role="switch"`), Reduce animations (`role="switch"`), and Preferred TTS voice (`<select>` + `voiceschanged` + missing-URI fallback + `Test voice` with SVG `tts-notice`), immediate reload on backup restore, `Escape` return, Tab reachability, and `800x560` zero horizontal overflow (`tests/smoke.test.ts`, executed)
- [x] End-to-end Electron smoke flow across 3 launches: Launch 1 verifies `SettingsPage` fit/Tab, live EN switch (zero Cyrillic in UI chrome across `SettingsPage`/`TitleBar`/`HomePage`), live RU switch (zero stray English in UI chrome), Dark theme (`data-theme="dark"` + `#241c16` paper), in-app reduced motion (`--dur-flip: 0ms` without CDP), `defaultShuffle` active in `FlashcardsPage`, preferred TTS voice persisted in SQLite and passed to `speechSynthesis.speak`, and backup capture; Launch 2 verifies all 5 settings persist across restart; Launch 3 verifies clean backup restore applies all 5 settings immediately in UI and SQLite (`tests/smoke.test.ts`, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`24 passed (24)`, `312 passed (312)`), `npm run smoke:dev` green (`failedLoads: 0`), zero new npm dependencies (`package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `migrations.ts` unchanged) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshots written to `docs/design/screens` (`stage13-settings-light.png`, `stage13-settings-dark.png`, `stage13-home-dark.png`) and visually inspected alongside `stage2-home.png` (executed)
- [ ] Visual check of `stage13-settings-light.png`, `stage13-settings-dark.png`, `stage13-home-dark.png`, and `stage2-home.png` (to verify by the user)
- [ ] Manual language switch, dark theme, reduced motion, default shuffle, and Windows TTS voice check in `npm run dev` (to verify by the user)

## Stage 14: Anki import
- [x] Pure Anki plain-text parser (`src/shared/parseAnki.ts`): `isAnkiPlainText`, `parseAnkiNotes`, `stripAnkiHtml`, all 8 header directives, named/literal separators, 1-based metadata column skipping, `suggestedTitle`, RFC 4180 quotes/multiline fields, `#html:true` vs `#html:false`, and all bad-line reasons (`tests/parseAnki.test.ts`, 11 tests, executed)
- [x] `ImportPage` Anki mode (`src/renderer/features/import/ImportPage.tsx`, `import.css`): automatic Anki detection from `.txt` file or paste, `import-anki-badge` with SVG icon, disabled generic separator pills, flat-paper `import-anki-controls` with Term/Definition `<select>` mapping, live preview updates, same-column inline icon error, `suggestedTitle` auto-fill, and `800x560` fit with zero horizontal overflow (smoke launch 1, executed)
- [x] End-to-end Electron smoke flow across 2 launches: Launch 1 loads realistic Anki `.txt` via `DataTransfer`, verifies HTML stripping, flagged row, live remapping to `Extra`, same-column error, Tab reachability, `800x560` fit, zero blocked network requests, and SQLite persistence; Launch 2 verifies persistence across restart (`tests/smoke.test.ts`, executed)
- [x] EN/RU string key parity, `import.css` token-only / transform-opacity motion guard, zero new npm dependencies (`package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` unchanged), zero em dashes, zero forbidden brand names (`tests/style.test.ts`, 54 tests, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`25 passed (25)`, `323 passed (323)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshot written to `docs/design/screens/stage14-import-anki.png` and visually inspected alongside `stage7-import-preview.png` (executed)
- [ ] Visual check of `stage14-import-anki.png` and `stage7-import-preview.png` (to verify by the user)
- [ ] Manual import of a real local Anki `.txt` export file in `npm run dev` (to verify by the user)

## Stage 15: Polish and safety pass
- [x] Offline and Electron security hardening (`src/main/security.ts`, `src/main/index.ts`, `src/renderer/index.html`): pure `isAllowedRequestUrl(url, devUrl?)` with malformed-URL safety, `setPermissionRequestHandler` / `setPermissionCheckHandler` denying all permissions, `will-attach-webview` blocked alongside `setWindowOpenHandler` and `will-navigate`, strict offline CSP preserved (`tests/safety.test.ts`, executed)
- [x] React crash safety (`src/renderer/components/ErrorBoundary.tsx`, `src/renderer/App.tsx`, `src/renderer/styles/global.css`): `ErrorBoundary` wrapping `<main className="content">` inside `I18nProvider`, flat-paper `ErrorFallback` with `role="alert"`, inline SVG icon, localized EN/RU data-safety notice, Return to My sets + Reload window buttons (`tests/errorBoundary.test.tsx`, executed)
- [x] Empty states, errors, and confirmations polish: `HomePage` dedicated `emptyUnsortedHint` + secondary `Import` button (`btn-empty-import`) in truly empty state, `SetEditor` styled `editor-empty` + `loadErrorTitle`/`loadErrorHint` recovery across `SetEditor`/`FlashcardsPage`/`LearnPage`/`TestPage`/`ReviewPage`/`MatchPage`/`StatsPage`, `logStudyAnswers` error surfacing, confirm dialogs intact on `deleteSet`/`deleteFolder`/`restoreBackup` (smoke launch 1 and 3, executed)
- [x] Accessibility and contrast pass: universal token-only `:where(...):focus-visible` rule in `global.css`, explicit `type="button"` / `type="submit"`, `aria-pressed` and `role="img"` audit across renderer screens, `['paper', 'success']` contrast >= 4.5 in light and dark themes, and full `src/renderer` CSS coverage guard (`tests/style.test.ts`, 57 tests, executed)
- [x] SemVer bumped to `0.2.0` in `package.json` per `docs/PLAN.md` section 7 with zero new dependencies (`package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` unchanged) (executed)
- [x] End-to-end Electron smoke pass (`src/main/smoke.ts`, `tests/smoke.test.ts`): multi-vector offline probes (`fetch`, `new Image()`, `window.open`), zero unexpected blocked requests (`blockedBeforeProbes === []`), `emptyUnsortedHint` check, `btn-empty-import` -> `ImportPage` in Launch 3, and 10-view audit (`buttonsOk`, `tabAdvanced`, `noHorizOverflow` at `800x560`) (smoke launch 1, 2, 3, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`27 passed (27)`, `337 passed (337)`), `npm run smoke:dev` green (`failedLoads: 0`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count, listing hash, sha256 of `fateqviz.db`) (executed)
- [x] Screenshots updated via `npm run screenshots` and visually inspected (`stage2-empty.png`, `stage2-home.png`, `stage2-editor.png`, `stage13-settings-dark.png`) (executed)
- [ ] Disconnect internet and verify all features work manually in `npm run dev` (to verify by the user)
- [ ] Visual check of `stage2-empty.png`, `stage2-home.png`, `stage2-editor.png`, `stage13-settings-dark.png`, focus outlines, and dark/light contrast (to verify by the user)

## Stage 15a: AI-friendly import
- [x] Pure AI prompt builder and resilient JSON parser (`src/shared/aiImport.ts`): `buildAiImportPrompt` (`«...»` for RU, `"""..."""` for EN, `..........` dot divider with trailing blank lines, `fateqviz-set` v1 schema, zero em dashes, zero competitor brands), `looksLikeJsonImport` (prevents false positives on CSV/TSV/dash text containing `{` or `[`), and `parseAiSetJson` (UTF-8 BOM strip, fenced ```` ```json ```` extraction, balanced prose extraction, trailing comma repair, simplified objects & bare arrays, `front`/`back`/`question`/`answer`/`word`/`translation` aliases, boolean `starred`, per-card `badCards` partial tolerance, typed error codes) (`tests/aiImport.test.ts`, 11 tests, executed)
- [x] Safe main-process clipboard IPC (`src/main/index.ts`, `src/preload/index.ts`, `src/renderer/global.d.ts`): validated `app:copy-text` handler using `await clipboard.writeText(text)` (length 1..20000) exposed as `window.fateqviz.copyText` while keeping `setPermissionRequestHandler` / `setPermissionCheckHandler` (`false`), `isAllowedRequestUrl`, and strict offline CSP intact (`tests/safety.test.ts`, executed)
- [x] `ImportPage` AI prompt button and resilient JSON preview (`src/renderer/features/import/ImportPage.tsx`, `import.css`, `locales/{en,ru}.json`): compact `btn-copy-ai-prompt` in single-line paste header row with SVG copy/check icons, `import-ai-prompt-copied` status (`role="status"`), auto-fill of title/description, localized `badCards` rows with SVG warning icons, localized fatal JSON error notes, 15 EN/RU locale keys with full parity, token-only CSS (`tests/style.test.ts`, executed)
- [x] End-to-end Electron smoke flow (`src/main/smoke.ts`, `tests/smoke.test.ts`): `btn-copy-ai-prompt` visible/Tab-reachable, copies exact `buildAiImportPrompt('ru')` to real Electron `clipboard.readText()` with SVG check feedback, messy LLM JSON response with prose, fences, trailing commas, `starred: true`, field aliases, and 1 malformed card creates 3 SQLite cards with `starred === 1` preserved, zero horizontal overflow at `800x560`, and `blockedBeforeProbes === []` (smoke launch 1, executed)
- [x] `npm run typecheck` clean, `npm test` green three runs in a row (`28 passed (28)`, `348 passed (348)`), `npm run smoke:dev` green (`failedLoads: 0`), zero new npm dependencies and zero DB migrations (`package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts`, `src/shared/exportSet.ts` unchanged) (executed)
- [x] Screenshots regenerated via `npm run screenshots` and visually inspected (`stage7-import-preview.png` and `stage14-import-anki.png` fit cleanly at `1000x700` with single-line paste header and zero clipping) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (count `180`, listing hash, sha256 of `fateqviz.db`) (executed)
- [ ] Manual test pasting the copied AI prompt into a real external LLM chat and importing its JSON response in `npm run dev` (to verify by the user)

## Stage 16: Release
- [x] Version bumped to `1.0.0`, `"author": "Evgeny Bolohovtsev"` and scripts `icon`, `pack`, `dist`, `smoke:packaged` added in `package.json`, version assertion updated in `tests/safety.test.ts` (executed)
- [x] Exact `electron-builder@26.18.0` (`MIT`) added to `devDependencies` only; `license-checker-rseidelsohn` full workspace audit (`445` packages, `0` GPL/AGPL/unknown) and production audit (`MIT: 3`, `BSD-3-Clause: 1`, `UNLICENSED: 1` private root) recorded in `docs/LICENSES.md` (executed)
- [x] `THIRD-PARTY-NOTICES.md` regenerated twice via `npm run notices` with identical SHA-256 (`45186CBCEBF4D2FEB0620D9610D28B4E3FB79D5D4C130281B4DDA12CC9780D50`, 10 bundled packages + Fonts, SQLite, Electron/Chromium manual sections) (executed)
- [x] Multi-size Windows icon `assets/icon.ico` (16, 32, 48, 64, 128, 256 px PNG frames, `30,809` bytes) generated deterministically from `assets/logo.svg` via `scripts/make-icon.mjs` (`npm run icon`) and 256 px preview visually verified (executed)
- [x] Windows per-user NSIS configuration (`electron-builder.yml`, `build/installer.nsh`) built cleanly via `npm run dist`: produces `dist/Fateqviz-Setup-1.0.0.exe` (`130,780,247` bytes) and `dist/win-unpacked/Fateqviz.exe` (`ProductName=Fateqviz`, `FileVersion=1.0.0`, embedded icon `32x32`), unpacks `better-sqlite3` (`prebuilds/win32-x64.node`), ships `THIRD-PARTY-NOTICES.md`, `LICENSE.fateqviz.txt`, `LICENSE.electron.txt`, and `LICENSES.chromium.html`, excludes `docs/design/ref-variant-a.jpg` (executed)
- [x] Packaged app smoke check (`npm run smoke:packaged`) passed on `dist/win-unpacked/Fateqviz.exe` across launch 1 and launch 2 in temp `FATEQVIZ_DATA_DIR` (`sqliteNode: node_modules/better-sqlite3/prebuilds/win32-x64.node`, `asarEntryCount: 230`, `phase1FailedLoads: 0`, `phase2FailedLoads: 0`, `fontsLoaded: 4`, SQLite CRUD + persistence verified, `ref-variant-a.jpg` absent) (executed)
- [x] `README.md` updated for `1.0.0` (features, offline guarantee, SmartScreen note, `%APPDATA%\Fateqviz`, all npm commands, neutral wording), `CHANGELOG.md` created (`1.0.0`, `0.2.0`, `0.1.0`), `docs/PLAN.md` section 4 verified items ticked (item 3 left unticked pending manual checks in `docs/NAME-CHECK.md`), and `tests/release.test.ts` added (executed)
- [x] `npm run typecheck` clean (`0` errors), `npm run smoke:dev` green (`failedLoads: 0`), `npm test` green three runs in a row (`29 passed (29)`, `353 passed (353)`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged (`COUNT=180`, identical listing hash and `fateqviz.db` SHA-256) and zero leftover project processes (executed)
- [ ] Install `dist/Fateqviz-Setup-1.0.0.exe` on Windows, observe the SmartScreen note, launch the installed app, create a set, restart, and uninstall verifying the local-data prompt (to verify by the user)
- [ ] Complete remaining manual trademark, store, and registrar checks in `docs/NAME-CHECK.md` (item 3 of `docs/PLAN.md` section 4) before any public release (to verify by the user)

## Stage 16a: Custom app, installer, and title bar icon
- [x] Master raster icon saved at `assets/icon-source.png` (`1254x1254`); `scripts/make-icon.mjs` updated to auto-detect `assets/icon-source.{png,jpg}`, center-crop/downsample with high-quality smoothing in headless Electron temp `userData`, and emit `assets/icon.ico` (`115,588` bytes, 6 PNG frames), `assets/icon-256.png` (`80,065` bytes), and `assets/icon-64.png` (`6,752` bytes) via `npm run icon` (visually verified, executed)
- [x] `assets/logo.svg` kept intact (`tests/identity.test.ts` green); zero new npm dependencies (`package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` unchanged) (executed)
- [x] Custom `TitleBar` (`TitleBar.tsx`, `TitleBar.css`, `css.d.ts`) updated to `assets/icon-64.png` with token-only styling (`tests/style.test.ts` green); runtime `BrowserWindow` icon in `src/main/index.ts` loads bundled `assets/icon-256.png?asset` via `nativeImage.createFromBuffer` (works in dev and packaged `app.asar`) (executed)
- [x] `electron-builder.yml` sets `win.icon`, `nsis.installerIcon`, `nsis.uninstallerIcon`, and `nsis.installerHeaderIcon` to `assets/icon.ico` and excludes `assets/icon-source.*`; `tests/release.test.ts` (`7` tests) and `scripts/smoke-packaged.mjs` extended and passing (executed)
- [x] Windows installer rebuilt via `npm run dist` (`dist/win-unpacked/Fateqviz.exe` `250,135,552` bytes, `dist/Fateqviz-Setup-1.0.0.exe` `131,208,455` bytes); embedded icons extracted and visually verified on both executables; `npm run smoke:packaged` (`asarEntryCount: 231`, `icon-source` absent) and `npm run smoke:dev` green (executed)
- [x] Screenshots regenerated via `npm run screenshots` and `TitleBar` visually verified in `docs/design/screens/stage2-home.png` and `docs/design/screens/stage13-home-dark.png` (executed)
- [x] `npm run typecheck` clean (`0` errors), `npm test` green three runs in a row (`29 passed (29)`, `355 passed (355)`), zero em dashes, zero leftover project processes, and real `%APPDATA%\Fateqviz` byte-for-byte identical before and after (executed)
- [ ] Visually check `dist/Fateqviz-Setup-1.0.0.exe` icon in Windows Explorer and NSIS installer wizard header during installation (to verify by the user)
- [ ] Visually check installed Fateqviz desktop/Start Menu shortcut icons and runtime taskbar icon on Windows (to verify by the user)

## Stage 16b: AI prompt file request, larger prompt button, deck context menu, and clean-installer guard
- [x] RU and EN AI import prompts (`src/shared/aiImport.ts`) updated to request a ready-to-download `.json` (UTF-8) file first with single ```` ```json ... ``` ```` code block fallback; wrappers, schema, rules, zero em dashes, zero URLs, and zero forbidden brand names preserved (`tests/aiImport.test.ts`, 11 tests, executed)
- [x] Enlarged `.import-ai-btn` (`13.5px` body font, `16px` icon, `5px 13px` padding, compact Anki override) in `src/renderer/features/import/import.css` using tokens only and transform-only motion (`tests/style.test.ts`, 57 tests; `aiPromptBtnSizeOk` in `tests/smoke.test.ts`, executed)
- [x] DeckCard right-click context menu (`DeckCard.tsx`, `HomePage.tsx`, `sets.css`, `en.json`, `ru.json` key `setActionsMenu`) with viewport clamping below TitleBar, keyboard fallback, Escape/outside/scroll/resize/blur close, focus restoration, ConfirmDialog cancel/delete flow, and SQLite cascade verification (`tests/smoke.test.ts`, executed)
- [x] Clean-installer check locked into `scripts/smoke-packaged.mjs`: zero `.db`/`.sqlite` files in `dist/win-unpacked/` and `resources/app.asar`, and Phase 1 clean empty startup (`emptyShown === true`) confirmed on rebuilt `dist/Fateqviz-Setup-1.0.0.exe` (`131,210,012` bytes, `dbFilesFound: 0`, `phase1EmptyStart: true`, executed)
- [x] `npm run typecheck` clean (`0` errors), `npm test` green three runs in a row (`29 passed (29)`, `355 passed (355)`), `npm run smoke:dev` green (`failedLoads: 0`), `npm run screenshots` updated and `stage7-import-preview.png` / `stage14-import-anki.png` visually inspected (executed)
- [x] Zero em dashes across modified files, zero leftover `electron`/`node`/`Fateqviz` processes, no new dependencies, and real `%APPDATA%\Fateqviz` byte-for-byte identical before and after (`FILE_COUNT=193`, identical listing hash and `fateqviz.db` SHA-256) (executed)
- [ ] Manually test the updated AI prompt, enlarged AI prompt button, and deck right-click Delete context menu in the installed app or `npm run dev` (to verify by the user)

## Stage 16c: Release docs sync (README.md and CHANGELOG.md)
- [x] `README.md` synced with Stages 16a/16b: `npm run icon` comment updated to `assets/icon-source.png` (or `.jpg`) -> `assets/icon.ico`, `assets/icon-256.png`, and `assets/icon-64.png`; right-click Delete on deck tiles and downloadable `.json` file or pasted JSON AI import added; `1.0.0`, `SmartScreen`, `%APPDATA%\Fateqviz`, `THIRD-PARTY-NOTICES.md`, neutral wording, zero forbidden brands, and zero em dashes preserved (executed)
- [x] `CHANGELOG.md` section `1.0.0` synced with Stage 16a custom icon pipeline and Stage 16b polish (downloadable `.json` AI prompt priority, larger prompt button, deck right-click Delete menu with confirmation, and packaged zero-DB/empty-start verification), zero forbidden brands, and zero em dashes (executed)
- [x] `tests/release.test.ts` updated to assert `README.md` and `CHANGELOG.md` do not claim `assets/icon.ico` is generated from `assets/logo.svg` and reference `assets/icon-source.png`, `assets/icon-256.png`, and `assets/icon-64.png` (`7` tests green, executed)
- [x] `npm run typecheck` clean (`0` errors), `npm test` green three runs in a row (`29 passed (29)`, `355 passed (355)`), zero em dashes across modified files, zero leftover project processes, and real `%APPDATA%\Fateqviz` byte-for-byte identical before and after (`FILE_COUNT=71`, identical listing hash and `fateqviz.db` SHA-256) (executed)

## Stage 16d: GitHub landing page README.md
- [x] `README.md` redesigned for GitHub (`assets/icon-256.png` at `72px`, one-line summary, `Fateqviz-Setup-1.0.0.exe` download link to `https://github.com/J1lz/fateqviz/releases/latest`, top **Русский** section with features, offline guarantee, SmartScreen and uninstall notes, 2x2 **Screenshots** gallery with 4 local PNGs from `docs/design/screens/`, full English sections, `AI agents: read AGENTS.md first.` moved under `Development and build commands`, accurate `npm run icon` comment, all relative doc/image links verified, zero `ref-variant-a`, zero forbidden brands, zero em dashes) (executed)
- [x] `tests/release.test.ts` extended (`8` tests) to verify every relative image (`assets/...`, `docs/design/screens/...`) and relative doc link in `README.md` exists on disk and never references `ref-variant-a` (executed)
- [x] `npm run typecheck` clean (`0` errors), `npm test` green three runs in a row (`29 passed (29)`, `356 passed (356)`), zero em dashes across modified files, zero leftover project `electron`/`node` processes, and real `%APPDATA%\Fateqviz\fateqviz.db` SHA-256 unchanged (`AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`) (executed)
- [ ] Visually review rendered `README.md` on GitHub after pushing (to verify by the user)

## Stage A0: Capacitor scaffold and Android web build
- [x] `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />` added to `src/renderer/index.html` with strict offline CSP completely unchanged (`tests/safety.test.ts`, `tests/androidScaffold.test.ts`, executed)
- [x] Standalone `vite.android.config.ts` (`src/renderer` -> `out/android-web`, `publicDir: false`, `base: './'`, `emptyOutDir: true`, `assetsInlineLimit: 0`) and `capacitor.config.ts` (`com.fateqviz.app`, `Fateqviz`, `out/android-web`, no external URLs) created and included in `tsconfig.json` (executed)
- [x] Pinned MIT Capacitor 9 packages installed in `devDependencies` (`@capacitor/core@9.0.0`, `@capacitor/cli@9.0.0`, `@capacitor/android@9.0.0`, `@capacitor/app@9.0.2`), `android:build` and `android:sync` scripts added to `package.json`, `electron-builder.yml` updated to exclude `!out/android-web/**` and `!android/**` (executed)
- [x] Capacitor Android project generated (`android/`): `android/capacitor.settings.gradle` includes `:capacitor-android` and `:capacitor-app`, `android/variables.gradle` sets `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 35`, `android/app/build.gradle` sets `applicationId "com.fateqviz.app"`, `targetSdk`, `versionCode 1`, `versionName "1.0.0"`, and generated/local artifacts are ignored by git (executed)
- [x] `npm run android:build` outputs `out/android-web/index.html` and 8 separate `.woff2` files (zero `data:font` in CSS, zero `ref-variant-a`); `npm run android:sync` cleanly syncs web assets and plugins (executed)
- [x] Real Gradle debug APK built via `.\gradlew.bat assembleDebug --no-daemon` (`Gradle 9.8.2`, `AGP 9.4.1`, Android Studio JBR OpenJDK `25.0.4.1`, `android-37.0`): exit code `0`, `android/app/build/outputs/apk/debug/app-debug.apk` (`4,976,809` bytes) verified (executed)
- [x] License audit (`license-checker-rseidelsohn`: `500` workspace packages, `0` GPL/AGPL/LGPL/unknown) recorded in `docs/LICENSES.md`; `scripts/notices.mjs` updated for bundled runtime Capacitor packages (`@capacitor/core`, `@capacitor/android`, `@capacitor/app`, `tslib`, excluding `@capacitor/cli`); `npm run notices` run twice consecutively with identical SHA-256 (`4501989D041C3A1CF3922AFBF7793D973EEF499F812F727E8B43358013C9CE82`, LF-only, 14 packages) (executed)
- [x] `tests/androidScaffold.test.ts` added (`7` tests); `npm run typecheck` clean (`0` errors); targeted suite (`5` files, `34` tests) green; full Windows `npm test` green three runs in a row (`30 passed (30)`, `363 passed (363)`) (executed)
- [x] Real `%APPDATA%\Fateqviz` unchanged before and after (`FILE_COUNT=79`, identical listing hash and `fateqviz.db` SHA-256), zero em dashes across modified files, and zero leftover `electron`/`node`/`java` project processes (executed)
- [ ] Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android emulator or physical device and verify launch (to verify by the user)

## Stage A1: Platform abstraction, strict Android offline manifest, Android TitleBar, and Back handling
- [x] `<uses-permission android:name="android.permission.INTERNET" />` removed from `android/app/src/main/AndroidManifest.xml`; rebuilt debug APK (`5,134,241` bytes) verified via BOTH merged manifest (`android/app/build/intermediates/merged_manifest/debug/processDebugMainManifest/AndroidManifest.xml`) and `aapt2 dump permissions` (`build-tools\36.0.0\aapt2.exe`) showing zero `android.permission.INTERNET` (`tests/platform.test.tsx`, executed)
- [x] Typed platform contract added (`export type AppPlatform = 'desktop' | 'android'`, `platform: AppPlatform` in `src/renderer/global.d.ts`, `platform: 'desktop'` in `src/preload/index.ts`) without altering IPC channels or security boundaries (executed)
- [x] Platform bootstrap and LIFO back-handler module (`src/renderer/platform.ts`, called from `src/renderer/main.tsx` before `createRoot`): sets `document.documentElement.dataset.platform`, preserves Electron `window.fateqviz`, keeps missing desktop preload undefined, installs non-throwing Android bootstrap `window.fateqviz` shim on simulated native Android, implements deterministic `pushBackHandler` / `dispatchBack` / `clearBackHandlers`, safe async `registerAndroidBackButton`, and `minimizeAndroidApp` (`tests/platform.test.tsx`, executed)
- [x] Android-safe `TitleBar` (`src/renderer/components/TitleBar.tsx`, `src/renderer/components/TitleBar.css`): preserves desktop DOM/behavior (wrapping `contextBridge` button calls to avoid cloning React `SyntheticEvent`), renders compact `.titlebar--android` with safe-area padding and zero desktop window buttons on Android (`tests/platform.test.tsx`, `tests/style.test.ts`, executed)
- [x] Android Back integration (`Modal.tsx`, `HomePage.tsx`, `App.tsx`): open dialogs close top-down via `Modal` LIFO registration, open `HomePage` `contextMenu` closes with focus restoration, and `App.tsx` maps all 10 `View` kinds via exported `backViewOf` before calling `minimizeAndroidApp()` on Home (`tests/platform.test.tsx`, executed)
- [x] Zero new npm dependencies (`package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md` unchanged), strict offline CSP in `src/renderer/index.html` unchanged, zero em dashes, zero raw hex, zero forbidden brands, zero network calls in `src/` (`tests/safety.test.ts`, `tests/style.test.ts`, executed)
- [x] `npm run typecheck` clean (`0` errors), `npm run android:sync` clean, `.\gradlew.bat assembleDebug --no-daemon` green (`BUILD SUCCESSFUL`), targeted unit suite (`4` files, `94` tests) green, and full Windows `npm test` green three runs in a row (`31 passed (31)`, `386 passed (386)`) (executed)
- [x] Real `%APPDATA%\Fateqviz` byte-for-byte identical before and after (`COUNT=79`, identical listing hash and `fateqviz.db` SHA-256) and zero leftover project processes (executed)
- [ ] Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android emulator or physical device and verify the Android `TitleBar` (safe-area inset, no desktop buttons) and system Back button/gesture behavior across modals, context menu, and views (to verify by the user)

## Stage A2: Android local SQLite (27 DbApi methods)
- [x] Pure input validation moved to `src/shared/validate.ts` with `src/main/db/validate.ts` kept as a thin re-export (`export * from '../../shared/validate'`), preserving all desktop validation behavior and error messages (`tests/db.test.ts`, `tests/androidDbBridge.test.ts`, executed)
- [x] Native Java Android SQLite engine (`android/app/src/main/java/com/fateqviz/app/FateqvizDb.java`) implemented on built-in `SQLiteDatabase` under private `context.getFilesDir()/fateqviz.db` with `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON` verification, `PRAGMA user_version` migrations (`SCHEMA_VERSION = 1`, backup on upgrade, reject newer), all 7 tables + 2 indexes, parameterized SQL only, atomic transactions, 64-bit `long` IDs/timestamps, explicit `JSONObject.NULL` for nulls, and `NotFoundException` (`tests/androidDbBridge.test.ts`, Gradle `compileDebugJavaWithJavac`, executed)
- [x] Native Capacitor plugin (`android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `@CapacitorPlugin(name = "Fateqviz")`) runs all DB operations sequentially on `Executors.newSingleThreadExecutor()`, closes cleanly in `handleOnDestroy()`, allow-lists named ops without raw SQL, masks unexpected errors as `"Database error"`, and is registered in `MainActivity.java` before `super.onCreate(savedInstanceState)` (`tests/androidDbBridge.test.ts`, Gradle build, executed)
- [x] TypeScript Android DB bridge (`src/android/dbBridge.ts`) implements all 27 `DbApi` methods with exact key parity against `DB_METHODS`, validates inputs before calling native transport, never throws, reuses shared `srs.ts` (with serialized `reviewCard` queue), `match.ts`, `stats.ts`, and `settings.ts`, contains zero raw SQL / network APIs, and is wired into `src/renderer/platform.ts` while keeping `backup`/`media`/`copyText` as safe stubs (`tests/androidDbBridge.test.ts`, `tests/platform.test.tsx`, `tests/safety.test.ts`, executed)
- [x] Comprehensive Vitest suite `tests/androidDbBridge.test.ts` (`13` tests) passes covering all 27 `DbApi` methods over real temp SQLite with JSON round-tripping, desktop parity, validation parity, rollback/error handling, and static Java/TS contract checks (executed)
- [x] Zero new npm or Gradle dependencies (`package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, `android/app/src/main/AndroidManifest.xml` unchanged), zero em dashes, zero forbidden brands (executed)
- [x] `npm run typecheck` clean (`0` errors), targeted suite (`6` files, `142` tests) green, `npm run android:sync` clean, `.\gradlew.bat assembleDebug --no-daemon` green (`BUILD SUCCESSFUL`, APK `5,137,864` bytes), `aapt2 dump permissions` confirms zero `android.permission.INTERNET`, and full Windows `npm test` green three runs in a row (`32 passed (32)`, `399 passed (399)`) (executed)
- [x] Real `%APPDATA%\Fateqviz` byte-for-byte identical before and after (`COUNT=79`, identical listing hash and `fateqviz.db` SHA-256) and zero leftover project processes (executed)
- [ ] Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android emulator or physical device, create folders/sets/cards/stars/reviews/match/settings, fully close and relaunch the app, and verify all data persists (to verify by the user)

## Stage A3: Mobile UI for Home, Folders, Set Editor, CardRow, and Modals
- [x] `android:windowSoftInputMode="adjustResize"` added to `.MainActivity` in `android/app/src/main/AndroidManifest.xml` with `android.permission.INTERNET` completely absent (`tests/mobileSetsUi.test.tsx`, `aapt2 dump permissions`, executed)
- [x] Global shell and safe-area insets updated (`src/renderer/components/TitleBar.css`, `src/renderer/styles/global.css`): horizontal `env(safe-area-inset-left/right)` on `.titlebar--android`; compact `.content` padding with `env(safe-area-inset-bottom/left/right)` and `scroll-padding-bottom` on `<= 768px`, `<= 480px`, and `:root[data-platform='android']`; scrollable `.content:has(> .stage)` and `height: auto; min-height: 100%;` on `.stage` under `@media (max-width: 768px), (max-height: 500px)` while keeping desktop `800x560` and `1000x700` unchanged (`tests/mobileSetsUi.test.tsx`, `tests/style.test.ts`, `tests/smoke.test.ts`, executed)
- [x] Mobile HomePage, folders filter bar, 2-column deck grid, and deck actions menu (`DeckCard.tsx`, `HomePage.tsx`, `sets.css`): horizontal single-row scrollable `.filter-bar` at `<= 768px`; 2-column `.grid` at `<= 480px`; sibling `.deck__actions-btn` (`44x44px`, inline 3-dot SVG, flat `--color-paper`, EN/RU `setActionsMenu` aria-label) inside `.deck-slot` when `showActionsButton` is true (defaulting to `isAndroidPlatform()`) while desktop keeps the exact `<button data-testid="deck">` without extra wrapper or Tab stop; dynamic `minTop` from `[data-testid="titlebar"]` bottom and outside `pointerdown` dismissal (`tests/mobileSetsUi.test.tsx`, `tests/smoke.test.ts`, executed)
- [x] Mobile `SetEditor`, `CardRow`, add-card form, and `Modal` dialogs (`sets.css`): `>= 44x44px` touch targets on `.btn`, `.pill`, `.icon-btn`, `.context-menu__item`, `.deck__actions-btn`, and inputs/selects under mobile/Android; full-width `.banner--editor` and wrapping `.page__actions`; single-column stacked `.crow__fields` at `<= 768px` and stacked `.addform__row` at `<= 480px`; safe-area `.overlay` padding, viewport-constrained scrollable `.dialog`, and wrapping `.dialog__actions` (`tests/mobileSetsUi.test.tsx`, `tests/style.test.ts`, `tests/smoke.test.ts`, executed)
- [x] Real Chromium mobile-viewport layout checks in `src/main/smoke.ts` and `tests/smoke.test.ts` via CDP `Emulation.setDeviceMetricsOverride` (`360x800` portrait and `800x360` landscape, restored in `finally`): verified zero horizontal overflow, `>= 44px` touch targets, 2-column deck grid and stacked `CardRow` / add-card inputs at `360x800`, flat `--color-paper` background on deck labels and card inputs, and viewport fit for `NewSetDialog` and `ConfirmDialog`, with all desktop `800x560` and `1000x700` assertions green (executed)
- [x] Zero new npm or Gradle dependencies (`package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, study modes, `StatsPage`, and `SettingsPage` unchanged), zero em dashes, zero raw hex colors, zero forbidden brands (`tests/mobileSetsUi.test.tsx`, `tests/style.test.ts`, `tests/safety.test.ts`, executed)
- [x] `npm run typecheck` clean (`0` errors), targeted suite (`5` files, `101` tests) green, `npm run android:sync` clean, `.\gradlew.bat assembleDebug --no-daemon` green (`BUILD SUCCESSFUL`, APK `5,138,127` bytes), `aapt2 dump permissions` confirms zero `android.permission.INTERNET`, and full Windows `npm test` green three runs in a row (`33 passed (33)`, `406 passed (406)`) (executed)
- [x] Real `%APPDATA%\Fateqviz` byte-for-byte identical before and after (`COUNT=79`, identical listing hash and `fateqviz.db` SHA-256) and zero leftover project processes (executed)
- [ ] Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android emulator or physical device and visually verify portrait/landscape layout, folder filter bar scrolling, deck `...` actions menu, card editing, and soft-keyboard `adjustResize` behavior (to verify by the user)
