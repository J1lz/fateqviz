# Fateqviz: development plan

## 1. Feature table (verified by web search, 2026-11-15)
Facts found: Flashcards, Learn, Test, Match, Gravity (older), Q-Chat (AI, skipped); Write and Spell are now inside Learn; Test and Learn progress are partly paid on Quizlet; folders and classes exist; import by paste or CSV with comma, tab or dash separators (web only); export of own sets as text (web only, no images); text-to-speech exists.

| Group | Feature | Priority |
|---|---|---|
| Sets and cards | Create/edit/delete set (title, description) | MVP |
| | Cards with term and definition, add/reorder/delete | MVP |
| | Image on a card (local file) | v1 |
| | Per-card audio recording | later |
| | Rich text (bold, lists) | later |
| Folders | Folders containing sets, move sets | MVP |
| | Nested folders, tags | later |
| Study modes | Flashcards (flip, shuffle, term/definition first, star) | MVP |
| | Learn (adaptive rounds, multiple choice then typed answer, Write/Spell inside) | MVP |
| | Test (generated: multiple choice, true/false, written, matching; score) | MVP |
| | Match (timed pair game) | v1 |
| | Gravity-like typing game (original mechanics and art) | later |
| | Starred cards only filter | v1 |
| Spaced repetition | Review scheduling with FSRS, daily due queue | v1 |
| Media | Text-to-speech via Windows voices | v1 |
| Import/export | Import CSV/TSV/plain text from user files, paste text | MVP |
| | Import JSON (own format), Anki text export (.txt) | v1 |
| | Export CSV and JSON, full backup (zip) | v1 |
| Stats | Per-set progress, mastery %, per-card history | v1 |
| | Streak and daily goal | later |
| Settings | Theme (light/dark), language EN/RU, TTS voice, shuffle default | v1 |
| Out of scope | Accounts, cloud sync, classes, public set search, AI chat, paid tiers | never in this plan |

## 2. Tech stack comparison
| Criterion | A: Electron + React + TypeScript + SQLite | B: Tauri 2 + React + SQLite | C: .NET 8 WPF/Avalonia + SQLite |
|---|---|---|---|
| Easy for AI agent to write and debug | Best: huge training data, one language | Good UI side, Rust side adds build errors | Good, less web-style UI material |
| Offline | Yes | Yes | Yes |
| Windows installer | electron-builder NSIS, one command | Built in MSI/NSIS, needs Rust + MSVC | MSIX/Inno Setup, extra tooling |
| Local database | better-sqlite3 (needs rebuild step, known fix) | rusqlite or SQL plugin | Microsoft.Data.Sqlite |
| Text-to-speech | Web Speech API uses Windows voices, zero extra code | Same via WebView2 | System.Speech built in |
| Performance | Heavier (~150 MB), fine for flashcards | Light | Light |
| Licenses | MIT/Apache/BSD | MIT/Apache | MIT |
| Beginner setup risk | Low (Node only) | Medium (Rust, C++ build tools) | Medium (VS install) |

Decision: **A**. Reason: one language, most AI-friendly, simplest setup and installer. Cost is app size, acceptable. Extra picks: Vite (build), Vitest (tests), Zustand (state), react-i18next (EN/RU), ts-fsrs (FSRS, MIT), Playwright (optional smoke test). Versions pinned and checked via Context7 at stage 0.

## 3. Design
**Data model (SQLite, file in user data folder, migrations by `PRAGMA user_version`):**
- `folders(id, name, created_at)`
- `sets(id, folder_id NULL, title, description, created_at, updated_at)`
- `cards(id, set_id, position, term, definition, image_path NULL, starred 0/1)`
- `card_state(card_id, due, stability, difficulty, reps, lapses, state, last_review)` (FSRS fields)
- `review_log(id, card_id, mode, rating, correct, reviewed_at)`
- `sessions(id, set_id, mode, started_at, finished_at, score)`
- `settings(key, value)`

**Storage:** all data in `%APPDATA%\Fateqviz\` (db + `media\`). Images copied there when added.
**Spaced repetition:** FSRS via `ts-fsrs` (MIT). Fallback: SM-2 (public algorithm, written from the published description, no copied code). License recorded in the table.
**Project layout:** `src/main` (Electron main, DB, IPC), `src/preload`, `src/renderer` (React: `pages`, `components`, `features/{sets,study,import,stats}`), `src/shared` (types, pure learning logic, unit-tested), `tests/`, `docs/`, `assets/` (original art), `THIRD-PARTY-NOTICES.md`, `LICENSE`.
**Backup/export:** zip containing `data.json` (schema version, folders, sets, cards, state, logs) and `media/`. Own JSON format, versioned, documented in docs/FORMAT.md.

**Visual style (decided 2026-11-15):** Faithful 1930s variant. Inspiration is the era only (1930s cartoon title cards, WPA circus and vaudeville posters, cream paper, thick ink outlines, film grain). No asset, character, logo, sprite, font or music of any existing game or studio; reference sites are used for ideas only and no image from them is copied into the repo.
- Tokens in src/renderer/styles/tokens.css: --color-bg #D8C29A, --color-paper #F5EAD0, --color-ink #2B1F17, --color-ink-soft #5B4636, --color-accent #1E6B73, --color-gold #E3AE3F (decoration only), --color-success #236B46, --color-error #A3262A. Contrast on paper: ink 13.4, ink-soft 7.4, accent 5.16, success 5.38, error 6.12. Accent and error text only on paper, never on the backdrop.
- Fonts (SIL OFL, bundled locally via @fontsource): Yeseva One (headings), Underdog (stamps and accents), Literata (card and UI text).
- Frame and shapes: 4px ink outline, hard offset shadows without blur, card radius 14px, pill buttons.
- Reading area rule: card text, answer options and input fields sit on flat paper color. Grain, halftone, wobble (SVG displacement) and boil are allowed only on the backdrop, frames, headings and deck covers. The title bar stays flat and crisp. No script fonts and no text shadows on card text. Correct and wrong states always carry an icon, never color alone.
- Motion: card flip 450ms with slight overshoot, correct 280ms spring plus stamp, wrong 360ms shake, transitions 220ms, all off under prefers-reduced-motion.
- Design reference: docs/design/ref-variant-a.jpg, panel mapping in docs/design/README.md. Reference only, never shipped or copied.
- Window: frameless Electron window with a custom title bar; Windows 11 snap-layout hover on the maximize button is lost. Fallback: titleBarStyle 'hidden' with titleBarOverlay colored from the tokens.

## 4. Legal-safety section
**Checklist (each item is checked at stage 0 and again before release):**
1. [x] Copy functions and ideas only. No Quizlet name, logo, brand colors as identity, pixel-copied layout, icons, fonts, sounds, texts, help articles, code or user sets.
2. [x] Original name and visual identity (own palette, own logo made by user or CC0 source, own icons). The era-inspired style uses no asset, character, logo, font or music of any existing game or cartoon.
3. [ ] Name check (stage 0b): search USPTO TESS/Trademark Search, EUIPO TMview, WIPO Global Brand Database, Russian Rospatent FIPS, Microsoft Store, Google Play, Apple App Store, GitHub, plus a domain check. Reject names similar to Quizlet, Quizlet-like prefixes, or any existing study app. Record date and result in docs/NAME-CHECK.md. This is a risk reduction step, not legal advice; ask a lawyer before commercial release.
4. [x] No scraping, no Quizlet API (public or private), no reverse engineering of the site or apps. App contains no Quizlet URL calls. Network access is blocked by default (CSP and no fetch code), verified in testing.
5. [x] Import only from user-owned files. How a user moves their own data: the user opens their own set on the Quizlet website in a browser, uses Quizlet's own Export (or copies the text), saves it as a .txt/.csv file, then picks that file in Fateqviz (Import dialog, choose separators). Fateqviz never contacts Quizlet. The import dialog states that the user must only import content they own or have rights to. Imported images are not supported (Quizlet does not export them either).
6. [x] Every dependency, font, icon set, sound and algorithm is MIT, Apache-2.0, BSD, ISC, OFL, CC0 or similar. GPL/AGPL/unknown or "free for personal use" assets are rejected. Check `license-checker` output in CI step of each stage.
7. [x] Own app license: MIT (default, changeable by the user). `LICENSE` file at root.
8. [x] `THIRD-PARTY-NOTICES.md` generated by `license-checker-rseidelsohn` (npm package list with license texts) plus manual rows for fonts/icons/sounds. Regenerated at each release and shipped inside the installer.
9. [x] Sample/demo sets are written fresh (own words, public-domain facts) or CC0.
10. [x] Screenshots, store text and README never use the word "Quizlet" as a product comparison claim beyond neutral "import from a text export of other flashcard apps".

**License tracking table (fill during development):**
| Name | Version | Type (npm/font/icon/sound/algo) | License | Link | Checked on | Used in stage |
|---|---|---|---|---|---|---|
| (example) ts-fsrs | | npm | MIT | | | 9 |

## 5. Stages
Size: S = small, M = medium. Each stage fits one Claude Code session. Each acceptance criterion (AC) is checkable by launching the app (`npm run dev`) or running `npm test`.
All UI stages (2 to 15) use the tokens from stage 0c and follow the reading area rule in section 3.

| # | Stage | Goal and features | Files/modules | Acceptance criteria (run the app) | Size | Risks |
|---|---|---|---|---|---|---|
| 0a | Repo and scaffold | Git repo, Electron+Vite+React+TS, Vitest, LICENSE (MIT), README, docs folder | root config, `src/main`, `src/renderer` | `npm run dev` opens a window titled with the working name; `npm test` passes 1 sample test | S | Node version mismatch; pin versions |
| 0b | Name and identity | Run name check, pick name (Fateqviz, done 2026-11-15), palette, simple original logo (SVG by agent or CC0), license table file, notices script | `docs/NAME-CHECK.md`, `assets/`, `THIRD-PARTY-NOTICES.md`, `docs/LICENSES.md` | Window shows new name and logo; NAME-CHECK.md lists every database searched with result; `npm run notices` produces file | S | Name clash; user decides |
| 0c | Style tokens and window frame | Style tokens, bundled OFL fonts, frameless window with custom title bar | `src/renderer/styles/tokens.css`, `src/renderer/components/TitleBar*`, `src/renderer/strings.ts` | Frameless window, drag works, three buttons work, fonts render offline, tests pass | S | i18n library only at stage 13, so strings.ts is used until then |
| 1 | Database layer (implemented 2026-11-15, visual check and manual restart check pending the user) | SQLite + migrations + repository functions for sets/cards/folders | `src/main/db/*` | Create a set in the dev UI button, restart app, set still there | M | better-sqlite3 rebuild for Electron |
| 2 | Sets list and editor | Home page, create/edit/delete set, add/delete/reorder cards; deck tiles follow the left panel of docs/design/ref-variant-a.jpg | `features/sets/*` | Create a set with 5 cards, edit one, delete one, reorder by buttons; changes persist after restart | M | Form state bugs |
| 3 | Folders | Create/rename/delete folders, move sets | `features/sets/folders*` | Make folder, move set into it, delete folder asks confirmation and keeps sets | S | Delete semantics |
| 4 | Flashcards mode | Flip, next/prev, shuffle, term/definition first, star card, keyboard arrows/space; card face follows the middle panel (back face shows a compact header with the front title/term plus Front/Back indicator on flat paper so context is preserved after flipping) | `features/study/flashcards*`, `shared/shuffle.ts` | Open set, flip card with Space, shuffle changes order, star persists | S | Keyboard focus |
| 4a | Card look and animations | DeckCard tile and FlashCard look from the reference; card stack with front and back (offset, slight rotation, double outline); flip in 3D with 450ms and the --ease-flip overshoot; next and previous card slide out and in (about 260ms, transform and opacity only); hover lift and press states on tiles and buttons using the hard shadow tokens; correct answer spring with a stamp icon (280ms) and wrong answer shake (360ms), both always with an icon; staggered tile appearance (about 40ms per tile, at most 8 tiles); page transitions 220ms; optional film flicker or boil with stepped animation only on the backdrop and frames, never on text; an in-app animation switch arrives with stage 13 settings and until then only prefers-reduced-motion applies. Constraints: CSS keyframes and transitions only, no animation library, animate only transform and opacity, all durations read from tokens, everything off under prefers-reduced-motion | `features/study/flashcards*`, `features/sets/DeckCard*`, `styles/motion.css` | Open a set, Space flips the card with the overshoot and the back is readable on flat paper; with Windows animation preference off or prefers-reduced-motion emulated, durations compute to 0ms (smoke test through emulated media); correct and wrong feedback show an icon in both motion modes; deck tiles in the grid look like the left panel of the reference when compared side by side by the user | M | Reading area rule violated by decorations; performance on large decks |
| 5 | Learn mode | Rounds of 5-7 cards, multiple choice then typed answer, retry wrong ones, progress bar, finish screen. Logic in `shared/learn.ts` with unit tests | `features/study/learn*`, `shared/learn.ts` | Complete a set: wrong answers return later; typed answer ignores case/extra spaces; finish screen shows counts | M | Logic bugs; covered by tests |
| 6 | Test mode | Generate test (choose count and question types), submit, score and review of wrong answers; answer bars with check and cross follow the right panel | `features/study/test*`, `shared/testgen.ts` | Build test of 10 from a 12-card set; score shown; wrong answers listed with correct ones | M | Distractors need 4+ cards |
| 7 | Import (text/CSV/TSV) | File picker and paste box, separator choice (tab, comma, dash, custom), preview, rights notice | `features/import/*`, `shared/parseCards.ts` | Import a sample .txt with 20 lines: preview shows 20 cards; bad lines flagged; set created | M | Commas inside text; handle quotes |
| 8 | Export and backup | Export set to CSV/JSON; full backup zip and restore | `features/import/export*`, `main/backup.ts`, `docs/FORMAT.md` | Export set, import it back, identical cards; backup then restore on a clean data folder works | M | Restore overwrite; confirm dialog |
| 9 | Spaced repetition | FSRS scheduling, "Review due" queue, rating buttons (Again/Hard/Good/Easy) | `shared/srs.ts`, `features/study/review*`, `card_state` | Review 5 cards: next due dates differ by rating; due count on home page drops; unit tests pass | M | Library API; fallback SM-2 |
| 10 | Match game | Timed pair matching, best time stored | `features/study/match*` | Finish a round, time shown, best time saved after restart | S | Layout on small window |
| 11 | Images and TTS | Add image to card (copied to media folder), speak term/definition via Windows voice | `features/sets/image*`, `shared/tts.ts` | Add image, shown in editor and flashcards; speaker button reads text; Russian text uses a Russian voice if installed | M | Missing voices; show message |
| 12 | Stats | Per-set mastery %, cards by state, study history chart (simple bars) | `features/stats/*` | After studying, stats page shows counts matching what was done | M | Query performance |
| 13 | Settings and i18n | Theme, EN/RU, default shuffle, TTS voice | `features/settings/*`, `locales/{en,ru}.json` | Switch to Russian: all labels change, no English left; dark theme persists | M | Missing strings |
| 14 | Anki import (v1) | Import Anki "Notes in Plain Text" export | `shared/parseAnki.ts` | Import sample Anki txt, fields mapped to term/definition | S | Header lines |
| 15 | Polish and safety pass | Empty states, errors, confirm dialogs, network block check, accessibility basics (focus, contrast) | cross-cutting | Disconnect internet: all features work; no network requests logged; tab key reaches all buttons | M | Scope creep |
| 16 | Release | Installer, versioning, notices, license audit, README | `electron-builder.yml`, `THIRD-PARTY-NOTICES.md` | Install `.exe` on clean user, launch, create set, uninstall removes app (asks about data) | M | SmartScreen warning |

MVP = stages 0 to 8. v1 = 9 to 15. Later: Gravity-style game, audio recording, rich text, nested folders, macOS/Linux.

## 6. Testing plan
- **Unit tests (Vitest):** `parseCards` (separators, quotes, empty lines), shuffle (keeps all items), `learn` (round building, retry queue, answer normalization), `testgen` (distractors unique), `srs` (due dates monotonic with rating), backup JSON round-trip, DB migrations on temporary DB.
- **Manual checklist per stage:** the AC column is the checklist; keep `docs/CHECKLIST.md` with one box list per stage, ticked before moving on.
- **Regression pass before release:** create, study in all modes, import, export, backup, restore, language switch, offline run.
- **Process rule:** one stage, one commit; `npm test` and `/ponytail-review` before each commit.

## 7. Release plan
- Windows installer via `electron-builder` (NSIS, per-user, no admin). Unsigned build shows SmartScreen warning; document it. Code signing later only if free option exists (e.g. SignPath for open source).
- Versioning: SemVer, starts 0.1.0 after stage 8, 0.2.0 after 15, 1.0.0 at stage 16. `CHANGELOG.md`.
- Update path: GitHub Releases (free); user downloads new installer, data folder is preserved, DB migrations run on start with automatic backup copy first. Auto-update (`electron-updater`, MIT) is optional later.
- Pre-release gate: legal checklist (section 4) fully ticked, license table complete, notices regenerated.

## 8. Claude Code tasks per stage (paste one per session, English)
Common prefix for every task: "Read docs/PLAN.md sections 3 to 5, implement ONLY the stage below, keep changes minimal, write the unit tests named, run npm test, then update docs/LICENSES.md for any new dependency (permissive license only) and stop."

- **0a:** "Stage 0a: initialize git, create an Electron + Vite + React + TypeScript project with Vitest, an MIT LICENSE, README and the folder layout from section 3. Do not add features. Show me how to run it."
- **0b:** "Stage 0b: help me check the working name against the databases listed in section 4 item 3 by giving me search links and a table to fill; then apply the chosen name, an original SVG logo and palette; add an npm script that generates THIRD-PARTY-NOTICES.md."
- **0c:** "Stage 0c: add the style tokens from section 3 (tokens.css), bundle the OFL fonts via @fontsource, make the window frameless with a custom title bar (drag area, minimize, maximize, close), keep UI strings in strings.ts, and add tests for token contrast and font files."
- **1:** "Stage 1: add SQLite (better-sqlite3), the schema from section 3, migrations by user_version, repository functions for folders, sets and cards, IPC to the renderer, and a temporary button proving persistence."
- **2:** "Stage 2: build the home page with the set list and the set editor (create, edit, delete sets; add, edit, delete, reorder cards); deck tiles follow the left panel of docs/design/ref-variant-a.jpg."
- **3:** "Stage 3: add folders (create, rename, delete with confirmation, move sets in and out)."
- **4:** "Stage 4: add Flashcards mode with flip, next/previous, shuffle, term-first toggle, star, keyboard shortcuts; card face follows the middle panel of docs/design/ref-variant-a.jpg."
- **4a:** "Stage 4a: implement the card look and animations. Reference: docs/design/ref-variant-a.jpg (never embedded or copied, rebuild every shape with CSS and SVG from the tokens). Build DeckCard and FlashCard looks, flip 450ms with --ease-flip, slide, hover and press, correct spring with stamp, wrong shake, staggered tiles, page transitions. Obey the reading area rule: texture and hatching only on decorative zones, never behind text. All durations come from tokens, CSS keyframes and transitions only, no animation library, animate only transform and opacity, everything off under prefers-reduced-motion. Add a smoke test with emulated reduced motion."
- **5:** "Stage 5: add Learn mode per section 5 with the logic in src/shared/learn.ts and unit tests for round building, retry and answer normalization."
- **6:** "Stage 6: add Test mode with configurable question types, scoring and wrong-answer review; logic in src/shared/testgen.ts with tests; answer bars with check and cross follow the right panel of docs/design/ref-variant-a.jpg."
- **7:** "Stage 7: add import from user-chosen .txt/.csv/.tsv files and pasted text with separator choice, preview and the rights notice. Make no network calls."
- **8:** "Stage 8: add CSV and JSON export of a set, full backup zip and restore, and document the format in docs/FORMAT.md."
- **9:** "Stage 9: add FSRS scheduling with ts-fsrs (verify its license), the card_state table usage, a Review due queue and rating buttons, with unit tests."
- **10:** "Stage 10: add the Match game with timer and stored best time; use only original graphics."
- **11:** "Stage 11: add images on cards (copied into the app media folder) and text-to-speech with the Web Speech API."
- **12:** "Stage 12: add the stats page (mastery per set, cards by state, history bars) from review_log."
- **13:** "Stage 13: add settings (theme, EN/RU via react-i18next, default shuffle, TTS voice) and translate every string."
- **14:** "Stage 14: add import of Anki plain-text exports."
- **15:** "Stage 15: polish pass: empty states, error messages, confirmations, accessibility basics, and prove the app makes no network requests."
- **16:** "Stage 16: configure electron-builder NSIS installer, set version 1.0.0, regenerate THIRD-PARTY-NOTICES.md, run the license audit against section 4, update README and CHANGELOG."

## 9. Definition of done and self-check
- Feature list verified by web search (done 2026-11-15; sources: help.quizlet.com Studying/Creating/Exporting articles and teaching guides).
- Legal section covers name, assets, code, content, API, scraping, import, dependency licenses.
- No stage uses a paid service, an account or any Quizlet resource.
- Each stage has an AC a non-programmer can check by running the app.
