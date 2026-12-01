<p align="center">
  <img src="assets/icon-256.png" alt="Fateqviz app icon" width="72" height="72" />
</p>

<h1 align="center">Fateqviz</h1>

<p align="center">
  Offline desktop flashcard app for Windows (1.0.0): five study modes, FSRS spaced repetition, local SQLite storage, zero accounts, and zero network requests.
</p>

<p align="center">
  <a href="https://github.com/J1lz/fateqviz/releases/latest"><strong>Download Fateqviz-Setup-1.0.0.exe (Windows)</strong></a>
  &middot;
  <a href="#русский">Русский</a>
  &middot;
  <a href="#screenshots">Screenshots</a>
  &middot;
  <a href="#features-100">Features</a>
  &middot;
  <a href="#development-and-build-commands">Development</a>
</p>

---

## Русский

**Fateqviz 1.0.0**: офлайн-приложение для карточек и интервального повторения для Windows. Создавайте наборы карточек, раскладывайте их по папкам и занимайтесь без интернета: все данные хранятся локально в базе SQLite.

- **Основные возможности:**
  - Наборы, карточки и папки: создание, редактирование, сортировка, избранные карточки, фильтры по папкам и удаление набора через ПКМ на плитке с подтверждением.
  - Пять режимов обучения: **Карточки** (переворот, перемешивание, горячие клавиши), **Заучивание** (адаптивные раунды с выбором ответа и вводом текста), **Тест** (4 типа вопросов и разбор ошибок), **Подбор** (игра на время с личным рекордом) и **Интервальное повторение (FSRS)** без дневных лимитов.
  - Медиа и озвучка: локальные изображения на карточках и офлайн-озвучка установленными голосами Windows.
  - Импорт, экспорт и бэкапы: импорт из текстового экспорта других приложений для карточек (CSV, TSV, текст с разделителями, Anki `.txt`), Fateqviz JSON и промт для нейросети (скачиваемый `.json` или вставка JSON), а также экспорт в CSV/JSON и полные `.zip`-бэкапы.
  - Статистика и настройки: прогресс по наборам, график за 14 дней, светлая и темная темы, русский и английский интерфейсы.
- **Полный офлайн:** приложение не требует аккаунта, не собирает телеметрию и блокирует любые внешние сетевые запросы на уровне CSP и Electron. Все данные хранятся локально в `%APPDATA%\Fateqviz`.
- **Установка на Windows:** скачайте [`Fateqviz-Setup-1.0.0.exe`](https://github.com/J1lz/fateqviz/releases/latest) со страницы релизов GitHub. Установщик ставит программу для текущего пользователя без прав администратора, дает выбрать папку установки и создает ярлыки.
- **Предупреждение Windows SmartScreen:** сборка `1.0.0` не подписана цифровой подписью, поэтому при запуске `Fateqviz-Setup-1.0.0.exe` Windows может показать окно «Система Windows защитила ваш компьютер» («Неизвестный издатель»). После проверки источника нажмите **Подробнее**, затем **Выполнить в любом случае**.
- **Удаление и сохранность данных:** удаление программы убирает файлы приложения, но по умолчанию сохраняет папку `%APPDATA%\Fateqviz` с вашими наборами. Интерактивный деинсталлятор отдельно спрашивает, удалять ли `%APPDATA%\Fateqviz` (по умолчанию выбрано **Нет**).

## Screenshots

| Home screen (Light theme) | Flashcards study mode |
| :---: | :---: |
| ![Fateqviz home screen in light theme with deck tiles, folder filters, and due review counter](docs/design/screens/stage2-home.png) | ![Fateqviz flashcards mode showing a card front on flat paper with shuffle, flip, star, and speech controls](docs/design/screens/stage4-flashcard-front.png) |
| **Import preview and AI prompt** | **Home screen (Dark theme)** |
| ![Fateqviz offline import screen with CSV separator pills, AI prompt button, and live card preview](docs/design/screens/stage7-import-preview.png) | ![Fateqviz home screen in dark theme with folder filters and deck tiles](docs/design/screens/stage13-home-dark.png) |

## Features (1.0.0)

- **Sets, cards, and folders:** Create, edit, and delete study sets (including right-click Delete on deck tiles with confirmation); add, edit, reorder, star, and delete cards; organize sets with folders and filters.
- **Five study modes:**
  - **Flashcards:** 3D flip, shuffle, term-first or definition-first toggle, starred cards, keyboard shortcuts.
  - **Learn:** Adaptive rounds with multiple-choice and typed-answer stages, retry queue, and accuracy summary.
  - **Test:** Configurable generated tests (multiple choice, true/false, written, matching) with instant grading and wrong-answer review.
  - **Match:** Timed pair-matching game with stored personal best time.
  - **Spaced repetition (FSRS):** Review due queue powered by `ts-fsrs` with Again/Hard/Good/Easy scheduling and unlimited practice-ahead.
- **Media and speech:** Attach local card images (copied into `%APPDATA%\Fateqviz\media\`) and speak terms/definitions offline using installed Windows text-to-speech voices.
- **Stats and settings:** Per-set mastery, card states, 14-day study history chart, per-card history, Light and Dark 1930s themes, English and Russian UI, default shuffle, reduced-motion toggle, and preferred TTS voice selection.
- **Import, export, and backup:**
  - Import from a text export of other flashcard apps (CSV, TSV, plain text with tab/comma/dash/custom separators, or Anki plain-text `.txt`), Fateqviz JSON, or AI-friendly offline JSON import (copy a self-contained prompt and import the generated downloadable `.json` file or pasted JSON).
  - Export any set to CSV or JSON, or create and restore full `.zip` backups ([`docs/FORMAT.md`](docs/FORMAT.md)).

## Strict offline guarantee

Fateqviz requires no account, collects no telemetry, and blocks all external network requests in both the renderer Content Security Policy and the Electron main session ([`src/main/security.ts`](src/main/security.ts)).

## Windows installer (Fateqviz-Setup-1.0.0.exe)

Download [`Fateqviz-Setup-1.0.0.exe`](https://github.com/J1lz/fateqviz/releases/latest) from GitHub Releases or build `dist/Fateqviz-Setup-1.0.0.exe` locally:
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

AI agents: read AGENTS.md first.

Requirements: Node.js 24+ on Windows 11.

```powershell
npm install             # install dependencies
npm run dev             # launch Electron dev server (set FATEQVIZ_DATA_DIR to a temp folder)
npm run build           # production Electron/Vite build into out/
npm run typecheck       # TypeScript typecheck (tsc --noEmit)
npm test                # build + Vitest unit tests + real Electron smoke suite
npm run smoke:dev       # verify electron-vite dev window in temp data dir
npm run icon            # regenerate assets/icon.ico, assets/icon-256.png, and assets/icon-64.png from assets/icon-source.png (or .jpg)
npm run notices         # regenerate THIRD-PARTY-NOTICES.md deterministically
npm run pack            # unpack app into dist/win-unpacked without NSIS installer
npm run dist            # build Fateqviz-Setup-1.0.0.exe into dist/
npm run smoke:packaged  # verify dist/win-unpacked/Fateqviz.exe, legal files, and SQLite
```

## License and notices

- Application license: MIT ([`LICENSE`](LICENSE)).
- Bundled runtime/font notices: [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) (shipped in the installer root alongside `LICENSE.fateqviz.txt`, `LICENSE.electron.txt`, and `LICENSES.chromium.html`).
- Full dependency audit table: [`docs/LICENSES.md`](docs/LICENSES.md).
- Other project docs: [`CHANGELOG.md`](CHANGELOG.md), [`docs/FORMAT.md`](docs/FORMAT.md), [`docs/NAME-CHECK.md`](docs/NAME-CHECK.md), [`docs/PLAN.md`](docs/PLAN.md).
