# Fateqviz: план порта на Android

Дата утверждения: 2026-12-02.
База: Fateqviz `1.0.0` (Windows, Electron + React 19 + Vite 8 + TypeScript 7 + SQLite).

## 1. Утвержденные решения

- **Стек**: Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app`, все под лицензией MIT) + существующий React/Vite UI + собственный компактный нативный плагин на Kotlin поверх встроенных API Android SDK.
- **Репозиторий**: текущий репозиторий Fateqviz. Общее ядро для Windows и Android; сборка Windows и все существующие тесты (`356+`) обязаны оставаться зелеными на каждом этапе.
- **Функциональный объем (Android v1.0)**: полный паритет с Windows `1.0.0` (папки, редактор наборов и карточек, 5 режимов учебы: Flashcards, Learn, Test, Review FSRS, Match, статистика, импорт CSV/TSV/TXT/Anki/JSON/ИИ-импорт, экспорт CSV/JSON, полный `.zip`-бэкап с медиа, картинки на карточках, озвучка TTS, светлая и темная темы, локали EN/RU, reduced motion).
- **Распространение**: подписанный `.apk` для личной установки и публикации в GitHub Releases (бесплатно, аналогично Windows `.exe`).
- **Целевая платформа Android**: `minSdk = 26` (Android 8.0+), `targetSdk = 35`.
- **Тестирование**: юнит-тесты Vitest для общих модулей и моста, эмулятор Android Studio и/или установка `.apk` на реальный телефон (OnePlus Nord 5, OxygenOS).

## 2. Архитектура общего кода и границ платформ

```text
src/shared/          -> 100% общий код (FSRS/ts-fsrs, learn, testgen, match, parseCards, parseAnki,
                        exportSet, aiImport, stats, settings, tts, plural, media, dbTypes, validate)
src/renderer/        -> ~95% общий UI (React, tokens.css, motion.css, @fontsource, EN/RU локали,
                        адаптивные стили под 360px+ и safe-area-inset)
window.fateqviz      -> единый типизированный контракт (db, backup, media, tts, copyText, platform)
   ├── Windows: src/preload + src/main (Electron, better-sqlite3, node:zlib, IPC) [без ослабления безопасности]
   └── Android: src/android/* + android/.../FateqvizPlugin.kt (Capacitor + встроенные API Android SDK)
```

### Почему собственный компактный Kotlin-плагин вместо набора сторонних плагинов
1. **Минимум зависимостей и чистые лицензии**: в `package.json` добавляются только официальные пакеты Capacitor (MIT). Все остальные функции работают на стандартных классах Android SDK.
2. **Идентичная бизнес-логика**: расчеты FSRS (`ts-fsrs`), статистики (`src/shared/stats.ts`), валидации (`validate.ts`) и форматов (`src/shared/exportSet.ts`) выполняются в общем TypeScript-коде.
3. **Побайтная совместимость бэкапов**: `.zip`-архивы формата `fateqviz-backup` v1 (описанного в `docs/FORMAT.md`) свободно переносятся между Windows и Android без облака и аккаунтов.
4. **Строгий офлайн на уровне ОС**: в `android/app/src/main/AndroidManifest.xml` полностью отсутствует разрешение `android.permission.INTERNET`. Система Android блокирует любые сетевые запросы на уровне ядра, дополнительно к строгому CSP в `src/renderer/index.html`.

### Нативные компоненты Android (`android/app/src/main/java/com/fateqviz/app/`)
- **SQLite (`FateqvizDb.kt`)**: встроенный `android.database.sqlite.SQLiteDatabase`, `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, миграции по `PRAGMA user_version`, та же схема из 7 таблиц и атомарные транзакции.
- **Файлы и бэкапы (`FateqvizBackup.kt`)**: Android Storage Access Framework (`ActivityResultContracts.CreateDocument` / `OpenDocument`), Share Sheet и `java.util.zip` с проверками CRC-32, лимитов, path traversal, внешних ключей и резервной копией `.pre-restore.*.bak`.
- **Медиа (`FateqvizMedia.kt`)**: системный Android Photo Picker (`PickVisualMedia`, без запроса `READ_EXTERNAL_STORAGE` / `READ_MEDIA_IMAGES`), проверка magic bytes + расширения + лимита 5 MB, хранение в приватной папке `filesDir/media/`, локальная отдача в WebView без `file://`.
- **Озвучка (`FateqvizTts.kt`)**: нативный `android.speech.tts.TextToSpeech` (решает ограничение Android WebView, где `window.speechSynthesis` не работает), перечисление установленных офлайн-голосов EN/RU и остановка при смене карточки или закрытии экрана.
- **Буфер обмена и навигация**: `android.content.ClipboardManager` для кнопки «Промт для нейросети» и обработка системной кнопки/жеста Back через `@capacitor/app`.

## 3. Пререквизиты на ПК разработчика

- Установлена Android Studio (JDK 17/21, Android SDK Platform 35, Build-Tools, Platform-Tools).
- Сгенерирован релизный ключ подписи `fateqviz-release.keystore` (alias `fateqviz`, хранится **вне репозитория**, резервная копия и пароль сохранены отдельно, в git не попадает).
- Способ проверки сборок: встроенный эмулятор Android Studio и/или перенос собранного `.apk` на телефон (или `adb` по USB/Wi-Fi).

## 4. Инварианты и жесткие правила (из `AGENTS.md` и `docs/PLAN.md`)

1. **Никаких коммитов от агента**: `git add` и `git commit` выполняет только владелец.
2. **Сохранность Windows**: на каждом этапе `npm run typecheck` и полный Windows `npm test` (3 раза подряд) обязаны оставаться зелеными; `%APPDATA%\Fateqviz` не затрагивается.
3. **Правило зоны чтения**: текст карточек, варианты ответов и поля ввода всегда на плоском `--color-paper`; текстуры и штриховка только на фоне и декоративных рамках; состояния «верно/неверно» всегда с иконкой; все цвета и длительности только через `src/renderer/styles/tokens.css`; все анимации отключаются при `prefers-reduced-motion` и `data-reduced-motion="true"`.
4. **Локализация**: все видимые тексты и `aria-label` в `src/renderer/locales/en.json` и `ru.json` с полным паритетом ключей.
5. **Лицензии и чистота**: только MIT / Apache-2.0 / BSD / ISC / OFL / CC0; каждая новая зависимость согласуется с владельцем, заносится в `docs/LICENSES.md`, после чего пересобирается `THIRD-PARTY-NOTICES.md` (`npm run notices`). Никаких длинных тире и сторонних брендов.

## 5. Пошаговые этапы разработки (A0 .. A8)

Размер: `S` = небольшой шаг, `M` = средний шаг.

| Этап | Цель и работы | Основные файлы | Критерий приемки | Размер | Главные риски |
|---|---|---|---|---|---|
| **A0** | **Каркас Capacitor и веб-сборка**. Отдельный конфиг `vite.android.config.ts` (сборка `src/renderer` -> `out/android-web`, `assetsInlineLimit: 0`), `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />` в `src/renderer/index.html`, установка согласованных `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app`, `capacitor.config.ts`, генерация `android/` (`appId: com.fateqviz.app`, `minSdk 26`, `targetSdk 35`), скрипты `android:build`, `android:sync`, обновление `docs/LICENSES.md` и `THIRD-PARTY-NOTICES.md`. | `vite.android.config.ts`, `capacitor.config.ts`, `android/`, `src/renderer/index.html`, `package.json`, `docs/LICENSES.md` | `npm run android:build` собирает бандл без сети; debug APK собирается Gradle; приложение запускается на эмуляторе/телефоне; Windows `npm test` зеленый. | S | Конфликт конфигов Vite с `electron-vite` (решается отдельным `vite.android.config.ts`). |
| **A1** | **Абстракция платформы и строгий офлайн**. Добавить поле `platform: 'desktop' \| 'android'` в `window.fateqviz` и модуль инициализации `src/renderer/platform.ts`. Удалить `android.permission.INTERNET` из `AndroidManifest.xml`. Скрыть кнопки свернуть/развернуть/закрыть в `TitleBar.tsx` на Android (оставив компактную мобильную шапку). Подключить обработку системной кнопки/жеста Back (`@capacitor/app`) для закрытия модалок и возврата по экранам `App.tsx`. | `src/renderer/global.d.ts`, `src/renderer/platform.ts`, `src/renderer/components/TitleBar.tsx`, `src/renderer/App.tsx`, `android/app/src/main/AndroidManifest.xml` | В итоговом APK отсутствует разрешение `INTERNET`; на Android нет десктопных кнопок окна; жест/кнопка Back закрывает диалоги и возвращает на предыдущий экран; Windows без изменений. | S | Закрытие всего приложения по кнопке Back вместо закрытия открытого диалога. |
| **A2** | **Локальная SQLite на Android (27 методов `DbApi`)**. Вынести валидацию в общий `src/shared/validate.ts`. Реализовать `FateqvizDb.kt` (`SQLiteDatabase`, WAL, `foreign_keys = ON`, миграции `PRAGMA user_version`, транзакции) и TS-мост `src/android/dbBridge.ts`, использующий общие `ts-fsrs`, `stats.ts`, `match.ts`, `settings.ts`. Добавить юнит-тесты моста и сериализации типов. | `src/shared/validate.ts`, `src/android/dbBridge.ts`, `android/.../FateqvizDb.kt`, `android/.../FateqvizPlugin.kt`, `tests/androidDbBridge.test.ts` | Создание папок, наборов, карточек, звезд, FSRS-повторений, сессий Match, логов учебы и настроек на Android сохраняется после полного закрытия и перезапуска; юнит-тесты зеленые. | M | Расхождения типов (`INTEGER`/`REAL`/`null`) между Kotlin JSON и TypeScript (закрывается строгими тестами). |
| **A3** | **Мобильный UI: Главная, Папки, Редактор**. Добавить адаптивные стили (`<= 768px`, `<= 480px`) в рамках токенов `tokens.css`, отступы `env(safe-area-inset-*)`, тач-цели `>= 44x44px`. В `DeckCard.tsx` и `HomePage.tsx` добавить мобильный доступ к меню действий (кнопка `...` или долгое нажатие вместо ПКМ). Адаптировать `SetEditor.tsx`, `CardRow.tsx` и модалки под узкий экран и экранную клавиатуру. | `src/renderer/styles/global.css`, `src/renderer/components/TitleBar.css`, `src/renderer/features/sets/*` | На `360x800` (портрет) и в альбомной ориентации нет горизонтального скролла; удобно создавать/редактировать/удалять папки, наборы и карточки; правило плоской бумаги `--color-paper` соблюдено; Windows `800x560` и `1000x700` без регрессий. | M | Перекрытие полей ввода экранной клавиатурой (проверять с `adjustResize`). |
| **A4** | **Мобильный UI: 5 режимов учебы, Статистика, Настройки**. Адаптировать `FlashcardsPage` (тап для переворота, удобные крупные кнопки, опциональный свайп), `LearnPage`, `TestPage`, `ReviewPage`, `MatchPage` (сетка `2x6` / `3x4` на узком экране), `StatsPage` (14-дневный график без переполнения) и `SettingsPage`. | `src/renderer/features/study/*`, `src/renderer/features/stats/*`, `src/renderer/features/settings/*` | Все 5 режимов учебы, статистика и настройки работают на `360x800` без обрезаний и горизонтального скролла; анимации и reduced motion корректны. | M | Узкие плитки в `MatchPage` и длинный текст вариантов в `TestPage`. |
| **A5** | **Нативная озвучка (TTS) и картинки карточек**. Расширить `window.fateqviz` интерфейсом `tts` (Windows использует Web Speech API, Android вызывает `FateqvizTts.kt` на базе `android.speech.tts.TextToSpeech`). Реализовать `FateqvizMedia.kt` (`PickVisualMedia`, валидация magic bytes + 5 MB, копирование в `filesDir/media/`, очистка сирот, локальная отдача URL вместо `fateqviz-media://`). | `src/renderer/features/study/useTts.ts`, `src/renderer/features/settings/SettingsPage.tsx`, `src/shared/media.ts`, `src/android/ttsBridge.ts`, `src/android/mediaBridge.ts`, `android/.../FateqvizTts.kt`, `android/.../FateqvizMedia.kt` | Картинка прикрепляется из галереи, видна в редакторе и карточках, удаляется вместе с файлом; озвучка EN и RU работает в режиме «В самолете», выбор голоса работает в настройках. | M | Отсутствие скачанного офлайн-голоса RU на телефоне (показывается штатное уведомление `tts-notice`). |
| **A6** | **Импорт, Экспорт, ИИ-импорт и `.zip`-бэкап**. Реализовать `FateqvizBackup.kt` (SAF `CreateDocument`/`OpenDocument`, Share Sheet, `java.util.zip` с проверками из `docs/FORMAT.md`, пред-бэкап `.bak`, атомарное восстановление SQLite + `media/`) и нативный `copyText` (`ClipboardManager`) для кнопки «Промт для нейросети». Проверить выбор `.txt`/`.csv`/`.tsv`/`.json` в `ImportPage`. | `src/android/backupBridge.ts`, `android/.../FateqvizBackup.kt`, `src/renderer/features/import/*` | Сквозная проверка переноса данных: `.zip`-бэкап с наборами, картинками, настройками и FSRS-историей с Windows восстанавливается на Android (и обратно) без потерь; кнопка ИИ-промта копирует текст в буфер телефона. | M | Ограничения Android Scoped Storage (решается работой строго через `ContentResolver` и потоки SAF). |
| **A7** | **Иконка, сплэш-экран и системные бары**. Сгенерировать Android Adaptive Icon и mipmap-иконки из `assets/icon-source.png`, настроить сплэш-экран в цветах `--color-bg` / `--color-paper`, синхронизировать цвет статус-бара и панели навигации со светлой и темной темой. | `scripts/make-android-icons.mjs`, `android/app/src/main/res/*`, `android/.../MainActivity.kt` | Четкая иконка Fateqviz на рабочем столе телефона; старт без белой вспышки в темной теме; корректный контраст значков статус-бара. | S | Белая вспышка WebView до загрузки CSS в темной теме. |
| **A8** | **Релизный подписанный APK, лицензии и документация**. Настроить release-подпись в `android/app/build.gradle` через переменные окружения / локальный `keystore.properties` (добавленный в `.gitignore`), собрать `Fateqviz-1.0.0-android.apk`, проверить работу в режиме «В самолете», провести аудит лицензий (`docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`), обновить `README.md`, `CHANGELOG.md`, `docs/CHECKLIST.md`. | `android/app/build.gradle`, `.gitignore`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `README.md`, `CHANGELOG.md`, `docs/CHECKLIST.md` | Собран подписанный release APK, устанавливается на чистый телефон, все функции работают в режиме «В самолете», аудит лицензий чист, Windows `npm test` (3x) и `npm run typecheck` зеленые. | M | Ошибки минификации R8/ProGuard на рефлексии Capacitor (проверяется именно на release APK). |

## 6. План тестирования

- **Windows-регрессия (на каждом этапе)**: `npm run typecheck` и `npm test` три раза подряд.
- **Юнит-тесты (Vitest)**: общий `validate.ts`, `android/dbBridge.ts`, `android/backupBridge.ts`, паритет ключей `en.json`/`ru.json`, отсутствие запрещенных цветов/переходов в CSS (`tests/style.test.ts`), кроссплатформенный тест совместимости `.zip`-бэкапа.
- **Проверка на Android (эмулятор / реальный телефон)**:
  1. Чистая установка `.apk` в режиме «В самолете».
  2. Создание папки, набора, карточек с картинкой -> перезапуск приложения -> данные на месте.
  3. Прохождение всех 5 режимов учебы + проверка статистики и настроек (тема, язык, reduced motion, TTS EN/RU).
  4. Перенос `.zip`-бэкапа с Windows на Android и с Android обратно на Windows.
  5. Поворот экрана, появление экранной клавиатуры, системная кнопка/жест Back.
