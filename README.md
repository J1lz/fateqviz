<p align="center">
  <img src="assets/icon-256.png" alt="Fateqviz app icon" width="72" height="72" />
</p>

<h1 align="center">Fateqviz</h1>

<p align="center">
  Offline flashcard app for Windows and Android (1.0.0): five study modes, FSRS spaced repetition, local SQLite storage, zero accounts, and zero network requests.
</p>

<p align="center">
  <a href="https://github.com/J1lz/fateqviz/releases/latest"><strong>Download Fateqviz-Setup-1.0.0.exe (Windows)</strong></a>
  &middot;
  <a href="https://github.com/J1lz/fateqviz/releases/latest"><strong>Download Fateqviz-1.0.0-android.apk (Android 8.0+)</strong></a>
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

**Fateqviz 1.0.0**: офлайн-приложение для карточек и интервального повторения для Windows и Android (Android 8.0+ / API 26+). Создавайте наборы карточек, раскладывайте их по папкам и занимайтесь без интернета: все данные хранятся локально в базе SQLite.

- **Основные возможности:**
  - Наборы, карточки и папки: создание, редактирование, сортировка, избранные карточки, фильтры по папкам и удаление набора через ПКМ на плитке (или кнопку действий на Android) с подтверждением.
  - Пять режимов обучения: **Карточки** (переворот, свайпы на Android, перемешивание, горячие клавиши), **Заучивание** (адаптивные раунды с выбором ответа и вводом текста), **Тест** (4 типа вопросов и разбор ошибок), **Подбор** (игра на время с личным рекордом) и **Интервальное повторение (FSRS)** без дневных лимитов.
  - Медиа и озвучка: локальные изображения на карточках (системный выбор фото на Android без разрешений на память) и офлайн-озвучка установленными голосами Windows или Android TTS.
  - Импорт, экспорт и бэкапы: импорт из текстового экспорта других приложений для карточек (CSV, TSV, текст с разделителями, Anki `.txt`), Fateqviz JSON и промт для нейросети (скачиваемый `.json` или вставка JSON), а также экспорт в CSV/JSON и полные `.zip`-бэкапы, полностью совместимые между Windows и Android.
  - Статистика и настройки: прогресс по наборам, график за 14 дней, светлая и темная темы, русский и английский интерфейсы.
- **Полный офлайн:** приложение не требует аккаунта и не собирает телеметрию. На Windows внешние сетевые запросы блокируются на уровне CSP и Electron; в Android APK полностью отсутствует разрешение `android.permission.INTERNET` (сеть закрыта на уровне ОС). На Windows данные хранятся локально в `%APPDATA%\Fateqviz`, на Android в приватной папке приложения с переносом через `.zip`-бэкап.
- **Установка на Windows:** скачайте [`Fateqviz-Setup-1.0.0.exe`](https://github.com/J1lz/fateqviz/releases/latest) со страницы релизов GitHub. Установщик ставит программу для текущего пользователя без прав администратора, дает выбрать папку установки и создает ярлыки.
- **Установка на Android:** скачайте подписанный [`Fateqviz-1.0.0-android.apk`](https://github.com/J1lz/fateqviz/releases/latest) (Android 8.0+ / API 26+, `targetSdk 35`) и установите APK на устройство. Разрешения на интернет и доступ ко всей памяти не запрашиваются; для переноса наборов, изображений, настроек и истории FSRS между Windows и Android используйте экспорт/импорт `.zip`-бэкапа.
- **Предупреждение Windows SmartScreen:** сборка `1.0.0` для Windows не подписана цифровой подписью, поэтому при запуске `Fateqviz-Setup-1.0.0.exe` Windows может показать окно «Система Windows защитила ваш компьютер» («Неизвестный издатель»). После проверки источника нажмите **Подробнее**, затем **Выполнить в любом случае**.
- **Удаление и сохранность данных (Windows):** удаление программы убирает файлы приложения, но по умолчанию сохраняет папку `%APPDATA%\Fateqviz` с вашими наборами. Интерактивный деинсталлятор отдельно спрашивает, удалять ли `%APPDATA%\Fateqviz` (по умолчанию выбрано **Нет**).

## Screenshots

| Home screen (Light theme) | Flashcards study mode |
| :---: | :---: |
| ![Fateqviz home screen in light theme with deck tiles, folder filters, and due review counter](docs/design/screens/stage2-home.png) | ![Fateqviz flashcards mode showing a card front on flat paper with shuffle, flip, star, and speech controls](docs/design/screens/stage4-flashcard-front.png) |
| **Import preview and AI prompt** | **Home screen (Dark theme)** |
| ![Fateqviz offline import screen with CSV separator pills, AI prompt button, and live card preview](docs/design/screens/stage7-import-preview.png) | ![Fateqviz home screen in dark theme with folder filters and deck tiles](docs/design/screens/stage13-home-dark.png) |

## Features (1.0.0)

- **Sets, cards, and folders:** Create, edit, and delete study sets (right-click Delete on Windows deck tiles or the actions menu button on Android, with confirmation); add, edit, reorder, star, and delete cards; organize sets with folders and filters.
- **Five study modes:**
  - **Flashcards:** 3D flip, touch swipe on Android, shuffle, term-first or definition-first toggle, starred cards, keyboard shortcuts.
  - **Learn:** Adaptive rounds with multiple-choice and typed-answer stages, retry queue, and accuracy summary.
  - **Test:** Configurable generated tests (multiple choice, true/false, written, matching) with instant grading and wrong-answer review.
  - **Match:** Timed pair-matching game with stored personal best time.
  - **Spaced repetition (FSRS):** Review due queue powered by `ts-fsrs` with Again/Hard/Good/Easy scheduling and unlimited practice-ahead.
- **Media and speech:** Attach local card images (stored in `%APPDATA%\Fateqviz\media\` on Windows or app-private storage via Android Photo Picker without storage permissions) and speak terms/definitions offline using installed Windows or Android text-to-speech voices.
- **Stats and settings:** Per-set mastery, card states, 14-day study history chart, per-card history, Light and Dark 1930s themes, English and Russian UI, default shuffle, reduced-motion toggle, and preferred TTS voice selection.
- **Import, export, and backup:**
  - Import from a text export of other flashcard apps (CSV, TSV, plain text with tab/comma/dash/custom separators, or Anki plain-text `.txt`), Fateqviz JSON, or AI-friendly offline JSON import (copy a self-contained prompt and import the generated downloadable `.json` file or pasted JSON).
  - Export any set to CSV or JSON, or create and restore full `.zip` backups ([`docs/FORMAT.md`](docs/FORMAT.md)) that are cross-platform compatible between Windows and Android.

## Strict offline guarantee

Fateqviz requires no account and collects no telemetry:
- **Windows:** All external network requests are blocked in both the renderer Content Security Policy and the Electron main session ([`src/main/security.ts`](src/main/security.ts)).
- **Android:** The Android manifest ([`android/app/src/main/AndroidManifest.xml`](android/app/src/main/AndroidManifest.xml)) omits `android.permission.INTERNET` completely, so Android blocks network access at the OS level alongside the strict renderer CSP. Storage permissions (`READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`) are also omitted; backups and images use Android Storage Access Framework and Photo Picker.

## Windows installer (Fateqviz-Setup-1.0.0.exe)

Download [`Fateqviz-Setup-1.0.0.exe`](https://github.com/J1lz/fateqviz/releases/latest) from GitHub Releases or build `dist/Fateqviz-Setup-1.0.0.exe` locally:
- **Per-user NSIS installer:** Installs for the current Windows user without administrator privileges, supports choosing the install directory, and creates Desktop and Start Menu shortcuts.
- **Uninstall and user data:** Uninstalling removes the application files while keeping `%APPDATA%\Fateqviz` by default. Interactive uninstallers ask whether you also want to delete `%APPDATA%\Fateqviz` (default: **No**).

### Windows SmartScreen note (unsigned build)

The `1.0.0` Windows installer is currently an unsigned open-source build. When running `Fateqviz-Setup-1.0.0.exe`, Windows SmartScreen may display **"Windows protected your PC"** ("Unknown publisher"). To install after verifying the source or release checksum, click **More info** and then **Run anyway**.

## Android APK (Fateqviz-1.0.0-android.apk)

Download the signed [`Fateqviz-1.0.0-android.apk`](https://github.com/J1lz/fateqviz/releases/latest) from GitHub Releases or build `dist/Fateqviz-1.0.0-android.apk` locally:
- **Requirements:** Android 8.0+ (API 26+, `targetSdk 35`), zero network or storage permissions.
- **Cross-platform backup:** Full `.zip` backups (`fateqviz-backup` v1, [`docs/FORMAT.md`](docs/FORMAT.md)) preserve folders, sets, cards, images, FSRS state, study logs, match scores, and settings identically between Windows and Android.
- **Release signing (local builds):** Generate a personal PKCS12 keystore **outside** the repository, then configure either environment variables (`FATEQVIZ_KEYSTORE_FILE`, `FATEQVIZ_KEYSTORE_PASSWORD`, `FATEQVIZ_KEY_ALIAS`, `FATEQVIZ_KEY_PASSWORD`) or a local gitignored `android/keystore.properties` copied from [`android/keystore.properties.example`](android/keystore.properties.example), and run `npm run android:release`.

## Data folder

- **Windows:** All user data is stored locally in `%APPDATA%\Fateqviz`:
  - `fateqviz.db`: SQLite database (WAL mode, schema migrations with automatic pre-migration backups).
  - `media\`: Local card images.
  - `backups\`: Safety copies created automatically before backup restores.
  - Set `FATEQVIZ_DATA_DIR` to override the data folder (all automated tests and smoke scripts use a temporary directory and never touch real user data).
- **Android:** All user data (`fateqviz.db`, `media/`, and pre-restore `backups/`) is stored in the app's private internal directory (`filesDir`) and transferred across devices via `.zip` backups.

## Development and build commands

AI agents: read AGENTS.md first.

Requirements: Node.js 24+ on Windows 11 (plus Android Studio JBR and Android SDK Platform 37 / Target 35 / Build-Tools for Android APK builds).

```powershell
npm install             # install dependencies
npm run dev             # launch Electron dev server (set FATEQVIZ_DATA_DIR to a temp folder)
npm run build           # production Electron/Vite build into out/
npm run typecheck       # TypeScript typecheck (tsc --noEmit)
npm test                # build + Vitest unit tests + real Electron smoke suite
npm run smoke:dev       # verify electron-vite dev window in temp data dir
npm run icon            # regenerate assets/icon.ico, assets/icon-256.png, and assets/icon-64.png from assets/icon-source.png (or .jpg)
npm run notices         # regenerate THIRD-PARTY-NOTICES.md deterministically
npm run pack            # unpack Windows app into dist/win-unpacked without NSIS installer
npm run dist            # build Fateqviz-Setup-1.0.0.exe into dist/
npm run smoke:packaged  # verify dist/win-unpacked/Fateqviz.exe, legal files, and SQLite
npm run android:build   # build Android web bundle into out/android-web/
npm run android:sync    # build Android web bundle and sync Capacitor Android project
npm run android:icons   # regenerate Android mipmap/adaptive launcher icons and splash logo from assets/icon-source.png (or .jpg)
npm run android:release # sync, run Android JVM tests, build minified signed dist/Fateqviz-1.0.0-android.apk, and verify with apksigner + aapt2
```

## License and notices

- Application license: MIT ([`LICENSE`](LICENSE)).
- Bundled runtime, font, and AndroidX notices: [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) (shipped in the Windows installer root alongside `LICENSE.fateqviz.txt`, `LICENSE.electron.txt`, and `LICENSES.chromium.html`).
- Full dependency audit table: [`docs/LICENSES.md`](docs/LICENSES.md).
- Other project docs: [`CHANGELOG.md`](CHANGELOG.md), [`docs/FORMAT.md`](docs/FORMAT.md), [`docs/NAME-CHECK.md`](docs/NAME-CHECK.md), [`docs/PLAN.md`](docs/PLAN.md), [`docs/ANDROID-PLAN.md`](docs/ANDROID-PLAN.md).
