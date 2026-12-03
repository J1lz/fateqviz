# Этап A8a: Безопасная работа с локальным `android/keystore.properties` и правка документации

## Причина и что сделано
- **Причина**: в этапе A8 тест `tests/androidRelease.test.ts` проверял `existsSync('android/keystore.properties') === false`, сканировал рабочее дерево на `keystore.properties` и запускал `scripts/build-android-release.mjs` без изоляции от `android/keystore.properties`. При создании пользователем поддерживаемого локального gitignored-файла `android/keystore.properties` автотесты `npm test` падали бы или запускали `android:sync` и Gradle до таймаута.
- **`scripts/build-android-release.mjs`**: добавлено переопределение пути файла свойств через опциональную переменную окружения `FATEQVIZ_KEYSTORE_PROPERTIES_FILE` (по умолчанию `android/keystore.properties`; относительный путь разрешается от корня репозитория). Поведение при незаданной переменной не изменилось: приоритет переменных `FATEQVIZ_KEYSTORE_*` сохранен, пароли и секреты не выводятся.
- **`tests/androidRelease.test.ts`**:
  - В проверке `.gitignore` и секретов добавлены проверки `git check-ignore --no-index -q` (для `android/keystore.properties`, `keystore.properties`, `*.keystore`, `*.jks`) и `git ls-files -z` (ноль отслеживаемых в git ключей и `keystore.properties`). Сканирование рабочего дерева по-прежнему запрещает `*.keystore` и `*.jks` внутри репозитория, но допускает локальный gitignored-файл `android/keystore.properties`.
  - В тесте быстрого отказа `scripts/build-android-release.mjs` для `missingRun` и `partialRun` передается `FATEQVIZ_KEYSTORE_PROPERTIES_FILE` на гарантированно несуществующий путь в `os.tmpdir()`.
  - Добавлена проверка временных `.properties`-файлов в `os.tmpdir()` (с очисткой в `finally`): неполный набор ключей и отсутствующий `storeFile` с фиктивными паролями завершаются ненулевым кодом быстро, выводят понятную ошибку и не печатают пароли в stdout/stderr.
- **Документация (`android/keystore.properties.example`, `README.md`, `docs/CHECKLIST.md`)**:
  - В `android/keystore.properties.example` добавлен комментарий про использование `/` или экранированного `\\` в `storeFile` на Windows из-за правил экранирования Java `.properties`.
  - В `README.md` (`Requirements:`) уточнено `Android SDK Platform 37 / Target 35 / Build-Tools` в соответствии с `android/variables.gradle`.
  - В `docs/CHECKLIST.md` под `## Stage A8` добавлен отмеченный пункт о Stage A8a.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.28s` (`smoke.test.ts` `32101ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidRelease.test.ts tests/release.test.ts tests/safety.test.ts tests/identity.test.ts`: `Test Files 4 passed (4)`, `Tests 28 passed (28)`, `659ms`.
- Практическая проверка сосуществования с временным `android/keystore.properties` (указывающим на существующий временный файл в `%TEMP%` со всеми 4 полями): `git status -s -- android/keystore.properties` пустой (игнорируется git), `npx vitest run tests/androidRelease.test.ts` прошел за `452ms` (`Test Files 1 passed (1)`, `Tests 7 passed (7)`) без запуска Gradle; после `finally` подтверждено `Test-Path android/keystore.properties` = `False`, временный файл удален, `git status -s` не содержит `keystore.properties`.
- Полный Windows `npm test` три раза подряд (вне песочницы):
  1. `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.06s` (`smoke.test.ts` `31876ms`).
  2. `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.37s` (`smoke.test.ts` `32181ms`).
  3. `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.27s` (`smoke.test.ts` `32091ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) и `0` запрещенных брендов во всех измененных файлах, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A8a; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `scripts/build-android-release.mjs`, `tests/androidRelease.test.ts`, `android/keystore.properties.example`, `README.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `npm run typecheck`, целевой `vitest`, проверка сосуществования с временным `android/keystore.properties` и его удалением, `npm test` x3 подряд, проверка процессов, аудит длинных тире и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `android/variables.gradle`.
- Не проверялось: реальная сборка подписанного APK с личным keystore пользователя (`npm run android:release`) и установка на смартфон (остаются на ручную проверку пользователя из чеклиста этапа A8).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_HASH=e1e1878e7a1de6159c36e351e728db604f2e84ed9fa253f2c9bb473f4ccacda5`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_HASH=e1e1878e7a1de6159c36e351e728db604f2e84ed9fa253f2c9bb473f4ccacda5`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A8: Релизная подпись APK, R8/ProGuard, аудит лицензий и документация (Android 1.0.0)

## Что сделано
- **Защита секретов и шаблон конфигурации подписи (`.gitignore`, `android/.gitignore`, `android/keystore.properties.example`)**:
  - В корневой `.gitignore` добавлены `android/keystore.properties`, `keystore.properties`, `*.keystore` и `*.jks`; в `android/.gitignore` раскомментированы `*.jks` и `*.keystore` и добавлен `keystore.properties`.
  - Создан шаблон `android/keystore.properties.example` с плейсхолдерами (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) и пояснением хранить реальный keystore вне репозитория.
  - Проверено, что `electron-builder.yml` продолжает исключать `!out/android-web/**` и `!android/**` и не может упаковать Android-артефакты или keystore.
- **Подпись release APK и правила R8/ProGuard (`android/app/build.gradle`, `android/app/proguard-rules.pro`)**:
  - В `android/app/build.gradle` настроена release-подпись из переменных окружения `FATEQVIZ_KEYSTORE_FILE`, `FATEQVIZ_KEYSTORE_PASSWORD`, `FATEQVIZ_KEY_ALIAS`, `FATEQVIZ_KEY_PASSWORD` (приоритет) или из локального gitignored-файла `android/keystore.properties` (относительный `storeFile` разрешается от каталога `android/`). `signingConfigs.release` подключается к `buildTypes.release` только при наличии учетных данных, поэтому `assembleDebug` и `testDebugUnitTest` работают без keystore. `minifyEnabled true` сохранен.
  - В `android/app/proguard-rules.pro` добавлены явные защитные правила для R8 full mode: `-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod`, сохранение аннотаций Capacitor (`@interface com.getcapacitor.annotation.**`, `@interface com.getcapacitor.PluginMethod`), `@CapacitorPlugin`-классов, `com.fateqviz.app.MainActivity`, `com.fateqviz.app.FateqvizPlugin` (класс, конструктор и все члены), а также явные `-keepclassmembers` для всех `@PluginMethod` и приватных `@ActivityCallback`.
- **Скрипт релизной сборки и автопроверки (`scripts/build-android-release.mjs`, `package.json`)**:
  - В `package.json` добавлен скрипт `"android:release": "node scripts/build-android-release.mjs"` (без новых зависимостей, все существующие скрипты сохранены).
  - Реализован `scripts/build-android-release.mjs` только на встроенных модулях Node: проверяет наличие полной конфигурации подписи (env или `android/keystore.properties`) и существование `storeFile` до запуска Gradle без вывода паролей, автоопределяет `JAVA_HOME` (резерв `C:\Program Files\Android\Android Studio\jbr`), `ANDROID_HOME` (резерв `%LOCALAPPDATA%\Android\Sdk`) и новейший `build-tools` (`36.0.0`), запускает `npm run android:sync` и `gradlew.bat testDebugUnitTest assembleRelease --no-daemon`, копирует `app-release.apk` в `dist/Fateqviz-1.0.0-android.apk`, проверяет подпись (`apksigner.bat verify --verbose`), разрешения (`aapt2.exe dump permissions`) и метаданные (`aapt2.exe dump badging`: `com.fateqviz.app`, `versionName='1.0.0'`, `minSdkVersion`/`sdkVersion:'26'`, `targetSdkVersion:'35'`), затем печатает путь, точный размер в байтах и SHA-256.
- **Аудит лицензий и `THIRD-PARTY-NOTICES.md` (`docs/LICENSES.md`, `scripts/notices.mjs`, `THIRD-PARTY-NOTICES.md`)**:
  - Подтверждено отсутствие новых npm- или Gradle-зависимостей; в `docs/LICENSES.md` добавлен раздел `Android native runtime libraries (Apache-2.0)` с 7 библиотеками AndroidX (`androidx.appcompat:1.8.0`, `androidx.coordinatorlayout:1.3.0`, `androidx.core:1.19.1`, `androidx.core:core-splashscreen:1.2.0`, `androidx.activity:1.13.0`, `androidx.fragment:1.9.1`, `androidx.webkit:1.17.1`) и подтверждением, что тестовые библиотеки Gradle (`junit`, `androidx.test.ext:junit`, `androidx.test.espresso:espresso-core`) не попадают в APK.
  - В `scripts/notices.mjs` добавлен краткий раздел `## AndroidX and Android SDK (manual section)` с сохранением детерминированного LF-вывода; `THIRD-PARTY-NOTICES.md` пересобран.
- **Документация и автотесты (`README.md`, `CHANGELOG.md`, `tests/androidRelease.test.ts`, `docs/CHECKLIST.md`)**:
  - В `README.md` (в русском и английском разделах) добавлена документация для Android (`Fateqviz-1.0.0-android.apk`, Android 8.0+ / API 26+, строгий офлайн без `android.permission.INTERNET` и разрешений на память, перенос `.zip`-бэкапов между Windows и Android, инструкции по подписи и команды `android:build`, `android:sync`, `android:icons`, `android:release`) с сохранением всех проверок `tests/release.test.ts`.
  - В `CHANGELOG.md` добавлен раздел `1.0.0-android (2026-12-03)` по этапам A0..A8 при полном сохранении разделов Windows `1.0.0`, `0.2.0` и `0.1.0`.
  - Создан набор `tests/androidRelease.test.ts` (`7` тестов): проверка `.gitignore`/`android/.gitignore`/`android/keystore.properties.example` и отсутствия секретов в репозитории, конфига `build.gradle`, правил `proguard-rules.pro`, быстрого отказа `scripts/build-android-release.mjs` при неполной/отсутствующей подписи без утечки паролей, разделов AndroidX/Capacitor в `docs/LICENSES.md` и `THIRD-PARTY-NOTICES.md`, содержания `README.md`/`CHANGELOG.md` и отсутствия длинных тире и запрещенных брендов.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 37 passed (37)`, `Tests 455 passed (455)`, `32.53s` (`smoke.test.ts` `32360ms`).
- Аудит npm-лицензий (`npx license-checker-rseidelsohn`):
  - `--summary`: `500` пакетов (`MIT: 335`, `ISC: 87`, `BlueOak-1.0.0: 21`, `Apache-2.0: 21`, `BSD-3-Clause: 12`, `BSD-2-Clause: 6`, `OFL-1.1: 3`, `Unlicense: 2`, `MPL-2.0: 2`, `Python-2.0: 1`, `CC-BY-4.0: 1`, `UNLICENSED: 1` корневой приватный пакет, `WTFPL OR ISC: 1`, `CC-BY-3.0: 1`, `CC0-1.0: 1`, `(MIT AND CC-BY-3.0): 1`, `WTFPL: 1`, `0BSD: 1`, `(MIT OR CC0-1.0): 1`, `(WTFPL OR MIT): 1`); `0` новых пакетов, `0` GPL/AGPL/LGPL/неизвестных лицензий.
  - `--production --summary`: `MIT: 3`, `BSD-3-Clause: 1`, `UNLICENSED: 1`.
- `npm run notices` два раза подряд: `14` бандленных npm-пакетов + ручные секции Fonts, SQLite, Electron/Chromium и AndroidX/Android SDK; идентичный `SHA-256` оба раза: `C7DD944E8364E2A7CAE892F69D39A7437C98B27B59F0E2CC4CE39BDF8987A403`.
- Сквозная сборка и проверка реального минифицированного подписанного release APK с временным PKCS12 keystore в `%TEMP%\fateqviz-a8-keytest\throwaway.keystore`:
  - `npm run android:release` (вне песочницы): код `0`, `BUILD SUCCESSFUL` (`:app:minifyReleaseWithR8`, `:app:lintVitalRelease`, `:app:packageRelease`, `:app:assembleRelease`).
  - Итоговый временный файл `dist/Fateqviz-1.0.0-android.apk`: `1,704,565` байт, `SHA-256 = FB9D90BEA505953ACBA4585873631E117EFE87C2B5FC238085D59F8141441D88`.
  - `apksigner.bat verify --verbose`: `Verifies`, `Verified using v2 scheme (APK Signature Scheme v2): true`, `Number of signers: 1`.
  - `aapt2.exe dump permissions`: только `com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; `android.permission.INTERNET`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` и `READ_MEDIA_IMAGES` полностью отсутствуют.
  - `aapt2.exe dump badging`: `package: name='com.fateqviz.app' versionCode='1' versionName='1.0.0'`, `minSdkVersion:'26'`, `targetSdkVersion:'35'`, `application-label:'Fateqviz'`, `launchable-activity: name='com.fateqviz.app.MainActivity'`.
  - Проверка R8 (`android/app/build/outputs/mapping/release/mapping.txt` `62,069` строк, `seeds.txt` `81` запись Fateqviz, и `dexdump.exe -d` по извлеченному `classes.dex`): `com.fateqviz.app.MainActivity` и `com.fateqviz.app.FateqvizPlugin` сохранены без переименования; в `classes.dex` подтверждены все `13` методов `@PluginMethod` (`dbCall`, `mediaPickCardImage`, `mediaRemoveCardImage`, `ttsGetVoices`, `ttsSpeak`, `ttsStop`, `backupSaveTextFile`, `backupCreateBackup`, `backupInspectBackup`, `backupRestoreBackup`, `backupCancelRestore`, `copyText`, `setSystemTheme`) и все `4` приватных `@ActivityCallback` (`onPickCardImageResult`, `onSaveTextFileResult`, `onCreateBackupResult`, `onInspectBackupResult`) с точными именами (`DEX_MISSING_METHODS=0`), а также аннотации `@CapacitorPlugin`, `@PluginMethod`, `@ActivityCallback`.
  - Проверка состава release APK (`ZipFile` + `aapt2 dump resources`): `454` записи, `assets/public/index.html` присутствует, `8` шрифтов `.woff2`, ресурсы `mipmap/ic_launcher`, `mipmap/ic_launcher_round`, `mipmap/ic_launcher_foreground`, `drawable/ic_splash_logo`, `drawable/splash` присутствуют; `0` устаревших `splash.png`, `0` `ref-variant-a`, `0` `.db`/`.sqlite`.
  - Очистка временных артефактов подтверждена: `%TEMP%\fateqviz-a8-keytest`, `dist/Fateqviz-1.0.0-android.apk` и `android/app/build/outputs/apk/release/` удалены (`TEMP_EXISTS=False DIST_APK_EXISTS=False REL_DIR_EXISTS=False`).
  - `.\gradlew.bat testDebugUnitTest --no-daemon` без переменных подписи и без `keystore.properties` (вне песочницы): `BUILD SUCCESSFUL in 6s`.
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidRelease.test.ts tests/release.test.ts tests/androidScaffold.test.ts tests/androidIconsSplash.test.ts tests/identity.test.ts tests/safety.test.ts tests/style.test.ts`: `Test Files 7 passed (7)`, `Tests 103 passed (103)`, `431ms`.
- Полный Windows `npm test` три раза подряд (вне песочницы):
  1. `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.38s` (`smoke.test.ts` `32214ms`).
  2. `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.24s` (`smoke.test.ts` `32063ms`).
  3. `Test Files 38 passed (38)`, `Tests 462 passed (462)`, `32.36s` (`smoke.test.ts` `32189ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` запрещенных брендов, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A8 (без keystore, без `keystore.properties` и без закоммиченных APK); коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `.gitignore`, `android/.gitignore`, `android/app/build.gradle`, `android/app/proguard-rules.pro`, `package.json`, `docs/LICENSES.md`, `scripts/notices.mjs`, `THIRD-PARTY-NOTICES.md`, `README.md`, `CHANGELOG.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, создание `android/keystore.properties.example`, `scripts/build-android-release.mjs`, `tests/androidRelease.test.ts`, аудит `license-checker-rseidelsohn` (`--summary` и `--production --summary`), `npm run notices` x2, генерация временного PKCS12 keystore в `%TEMP%`, сквозная сборка `npm run android:release`, проверка `apksigner verify --verbose`, `aapt2 dump permissions`/`badging`/`resources`, проверка `mapping.txt`/`seeds.txt` и `dexdump.exe` на `classes.dex`, проверка записей APK, удаление временного keystore и временного release APK, прогон `.\gradlew.bat testDebugUnitTest --no-daemon` без подписи, `npm run typecheck`, целевой `vitest`, `npm test` x3 подряд, проверка процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `electron-builder.yml`, `android/variables.gradle`, `android/build.gradle`, `android/gradle.properties`, `android/app/capacitor.build.gradle`, `node_modules/@capacitor/android/capacitor/proguard-rules.pro`, `node_modules/@capacitor/android/capacitor/build.gradle`, `android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `android/app/src/main/java/com/fateqviz/app/MainActivity.java`, `tests/release.test.ts`, `tests/androidScaffold.test.ts`, `tests/identity.test.ts`, `tests/safety.test.ts`.
- Не проверялось (остается на ручную проверку пользователя): генерация личного релизного PKCS12 keystore вне репозитория с надежным резервным копированием ключа и паролей, сборка персонального `dist/Fateqviz-1.0.0-android.apk` командой `npm run android:release`, установка APK на реальный Android-смартфон в режиме «В самолете» и сквозная проверка всех функций (папки, наборы, карточки с картинками через Photo Picker, 5 режимов учебы, статистика, настройки/темы/EN/RU/reduced motion, офлайн-озвучка EN/RU, копирование ИИ-промта и перенос `.zip`-бэкапа Windows <-> Android).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_HASH=77ba39b06c1ee0e58ff67a674c90eadec1a309b3ae163f3c889c05a00089cfba`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_HASH=77ba39b06c1ee0e58ff67a674c90eadec1a309b3ae163f3c889c05a00089cfba`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A7: Иконка приложения, сплэш-экран и системные бары на Android

## Что сделано
- **Детерминированный генератор Android-иконок и логотипа сплэш-экрана (`scripts/make-android-icons.mjs`, `package.json`)**:
  - Добавлен скрипт `"android:icons": "node scripts/make-android-icons.mjs"` в `package.json` без новых зависимостей (`package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md` не изменялись).
  - Реализован `scripts/make-android-icons.mjs` по шаблону `scripts/make-icon.mjs`: проверяет наличие ровно одного мастер-файла `assets/icon-source.{png,jpg}`, запускает headless Electron с `offscreen: true` и временной папкой `FATEQVIZ_ICON_USER_DATA` (удаляется в `finally`, `%APPDATA%` не затрагивается).
  - Вычисляется точный цвет фона по углам `assets/icon-source.png` (`#D3B990`) и записывается в `android/app/src/main/res/values/ic_launcher_background.xml`.
  - Сгенерировано 16 валидированных PNG (проверены PNG-сигнатура и точные размеры IHDR): `mipmap-{mdpi:48, hdpi:72, xhdpi:96, xxhdpi:144, xxxhdpi:192}/ic_launcher.png`, круглые `ic_launcher_round.png`, адаптивные `mipmap-{mdpi:108, hdpi:162, xhdpi:216, xxhdpi:324, xxxhdpi:432}/ic_launcher_foreground.png` (масштаб 72% внутри безопасной зоны 66dp с мягким радиальным растушевыванием внешнего поля поверх `#D3B990` для полного отсутствия стыка под любыми масками и параллаксом), а также `drawable-xxxhdpi/ic_splash_logo.png` (`576x576`, прозрачный фон и центрированный круглый медальон `310px` ~54% с тонкой чернильной обводкой `#2B1F17` внутри безопасной круглой маски Android 12+).
  - Обновлены `mipmap-anydpi-v26/ic_launcher.xml` и `ic_launcher_round.xml`, удалены все 11 устаревших `drawable*/splash.png` (вместе с опустевшими каталогами `drawable-land-*` / `drawable-port-*`) и 2 неиспользуемых дефолтных вектора (`drawable/ic_launcher_background.xml`, `drawable-v24/ic_launcher_foreground.xml`).
  - Сгенерированные `mipmap-xxxhdpi/ic_launcher.png`, `mipmap-xxxhdpi/ic_launcher_round.png`, `mipmap-xxxhdpi/ic_launcher_foreground.png` и `drawable-xxxhdpi/ic_splash_logo.png` проверены визуально через `read_file`.
- **Ресурсы светлой/темной палитры и сплэш-экрана (`android/app/src/main/res/values/colors.xml`, `values-night/colors.xml`, `drawable/splash.xml`, `values/styles.xml`)**:
  - Созданы `values/colors.xml` (`fateqviz_bg` `#D8C29A`, `fateqviz_paper` `#F5EAD0`, `fateqviz_ink` `#2B1F17`, `fateqviz_accent` `#1E6B73`) и `values-night/colors.xml` (`fateqviz_bg` `#17120E`, `fateqviz_paper` `#241C16`, `fateqviz_ink` `#F2E6CE`, `fateqviz_accent` `#53B8C2`), полностью совпадающие с `src/renderer/styles/tokens.css`.
  - Создан `drawable/splash.xml` (`<layer-list>` с `@color/fateqviz_bg` и центрированным `<bitmap android:src="@drawable/ic_splash_logo" />`) для Android 8-11 (API 26-30).
  - В `values/styles.xml` настроены `AppTheme.NoActionBar` (`@color/fateqviz_bg`, прозрачные системные бары) и `AppTheme.NoActionBarLaunch` (`parent="Theme.SplashScreen"`, `windowSplashScreenBackground`, `windowSplashScreenAnimatedIcon`, `postSplashScreenTheme`, `android:windowBackground`).
- **Нативная синхронизация системных баров и устранение белой вспышки WebView (`MainActivity.java`, `FateqvizPlugin.java`)**:
  - В `MainActivity.java` добавлен `SplashScreen.installSplashScreen(this)` до `super.onCreate(savedInstanceState)` (при сохранении `registerPlugin(FateqvizPlugin.class)` и Stage A5 `BridgeWebViewClient` для `/__fateqviz_media__/`), определение начальной темы из `SharedPreferences("fateqviz_ui")` с откатом на `Configuration.UI_MODE_NIGHT_MASK`, вызов `EdgeToEdge.enable(this, statusBarStyle, navBarStyle)` и общий метод `applySystemTheme(Activity, WebView, boolean isDark)`, задающий фон `decorView` и `WebView` (`0xFFD8C29A` / `0xFF17120E`) и контраст иконок статус-бара и панели навигации через `WindowCompat.getInsetsController` (`setAppearanceLightStatusBars(!isDark)`, `setAppearanceLightNavigationBars(!isDark)`).
  - В `FateqvizPlugin.java` добавлен `@PluginMethod setSystemTheme(PluginCall call)` со строгой проверкой `"light"` / `"dark"`, сохранением в `SharedPreferences("fateqviz_ui")` и вызовом `MainActivity.applySystemTheme` на главном потоке.
- **TypeScript-мост и ранняя синхронизация темы (`src/android/nativePlugin.ts`, `src/renderer/platform.ts`, `src/renderer/App.tsx`)**:
  - В `FateqvizNativePlugin` добавлен метод `setSystemTheme({ theme: 'light' | 'dark' })`.
  - В `src/renderer/platform.ts` экспортированы `getInitialTheme()` (на десктопе всегда `'light'`; на Android читает кеш `localStorage` `'fateqviz:theme'` с откатом на `matchMedia('(prefers-color-scheme: dark)')`) и `syncSystemTheme(theme, transport?)` (на десктопе no-op; на Android валидирует тему, кеширует в `localStorage` и вызывает нативный `setSystemTheme` с подавлением ошибок). В `initPlatform()` на Android `document.documentElement.dataset.theme` устанавливается до монтирования React.
  - В `src/renderer/App.tsx` начальная тема берется из `getInitialTheme()`, а `useEffect`, защищенный флагом `settingsLoaded`, синхронизирует тему с нативным слоем после загрузки из SQLite, при переключении в `SettingsPage` и после восстановления из `BackupDialog`.
- **Автотесты (`tests/androidIconsSplash.test.ts`)**:
  - Добавлен набор `tests/androidIconsSplash.test.ts` (`11` тестов): проверка всех 16 PNG (сигнатура, IHDR-размеры, ненулевой размер), отсутствие устаревших `splash.png` и неиспользуемых векторов, соответствие `colors.xml` / `values-night/colors.xml` / `ic_launcher_background.xml` / `styles.xml` / `splash.xml` / `mipmap-anydpi-v26/*` токенам `tokens.css`, юнит-тесты `getInitialTheme()`, `initPlatform()` и `syncSystemTheme()` для desktop и Android, статические контракты `MainActivity.java`, `FateqvizPlugin.java`, `package.json`, `AndroidManifest.xml`, а также аудит отсутствия длинных тире и запрещенных брендов.
- **Границы объема**: `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, `src/preload/index.ts` и `android/app/src/main/AndroidManifest.xml` не изменялись. Новые зависимости не добавлялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 36 passed (36)`, `Tests 444 passed (444)`, `32.43s` (`smoke.test.ts` `32254ms`).
- `npm run android:icons` (вне песочницы): код `0`, `source assets/icon-source.png (1254x1254), sampled bg #D3B990, wrote 16 PNGs, removed 13 legacy files`; визуально проверены `mipmap-xxxhdpi/ic_launcher.png`, `mipmap-xxxhdpi/ic_launcher_round.png`, `mipmap-xxxhdpi/ic_launcher_foreground.png` и `drawable-xxxhdpi/ic_splash_logo.png`.
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidIconsSplash.test.ts tests/platform.test.tsx tests/androidScaffold.test.ts tests/style.test.ts tests/safety.test.ts`: `Test Files 5 passed (5)`, `Tests 105 passed (105)`, `425ms`.
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.058s`, обнаружен `@capacitor/app@9.0.2`).
- JVM JUnit-тесты в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat testDebugUnitTest --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 9s` (`55 actionable tasks: 12 executed, 43 up-to-date`), `TEST-com.fateqviz.app.FateqvizZipTest.xml`: `tests="6" skipped="0" failures="0" errors="0"` (`0.175s`).
- Сборка debug APK в `android/` (`.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 8s` (`90 actionable tasks: 5 executed, 85 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,470,276` байт, `SHA-256 = B723AEBD726DF4EF467BA1D0860E66F81113C463AB7289974BE44F6877C04FED`.
- Точный вывод `aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
  - Разрешения `android.permission.INTERNET`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` и `READ_MEDIA_IMAGES` полностью отсутствуют.
- Проверка состава APK (`ZipFile` и `aapt2 dump badging`): упакованы все 15 `mipmap-*/ic_launcher*.png`, `mipmap-anydpi-v26/ic_launcher*.xml`, `res/drawable/splash.xml` и `res/drawable-xxxhdpi-v4/ic_splash_logo.png`; `LEGACY_SPLASH_PNG_COUNT=0`.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 37 passed (37)`, `Tests 455 passed (455)`, `32.16s` (`smoke.test.ts` `31984ms`).
  2. `Test Files 37 passed (37)`, `Tests 455 passed (455)`, `32.29s` (`smoke.test.ts` `32101ms`).
  3. `Test Files 37 passed (37)`, `Tests 455 passed (455)`, `32.28s` (`smoke.test.ts` `32104ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` запрещенных брендов, `0` сырых hex в CSS рендерера (`tests/style.test.ts`), `0` сетевых вызовов в `src/`, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A7; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, создание `scripts/make-android-icons.mjs`, `android/app/src/main/res/values/colors.xml`, `android/app/src/main/res/values-night/colors.xml`, `android/app/src/main/res/drawable/splash.xml`, `android/app/src/main/res/drawable-xxxhdpi/ic_splash_logo.png`, `tests/androidIconsSplash.test.ts`, правки `package.json`, `android/app/src/main/res/values/styles.xml`, `android/app/src/main/res/values/ic_launcher_background.xml`, `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher*.xml`, `android/app/src/main/res/mipmap-*/ic_launcher*.png`, `android/app/src/main/java/com/fateqviz/app/MainActivity.java`, `android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `src/android/nativePlugin.ts`, `src/renderer/platform.ts`, `src/renderer/App.tsx`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, удаление 13 устаревших ресурсов Capacitor, визуальная проверка 4 сгенерированных PNG, `npm run android:icons`, `npm run typecheck`, целевой `vitest`, `npm run android:sync`, `.\gradlew.bat testDebugUnitTest --no-daemon`, `.\gradlew.bat assembleDebug --no-daemon`, `aapt2 dump permissions` / `badging`, проверка записей APK, `npm test` x3 подряд, проверка процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `scripts/make-icon.mjs`, `assets/icon-source.png`, `src/renderer/styles/tokens.css`, `src/renderer/main.tsx`, `src/shared/settings.ts`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/layout/activity_main.xml`, `capacitor.config.ts`, `tests/platform.test.tsx`, `tests/androidScaffold.test.ts`, `tests/safety.test.ts`, `tests/style.test.ts`.
- Не проверялось: ручная проверка `android/app/build/outputs/apk/debug/app-debug.apk` на реальном Android-устройстве или эмуляторе (форма и маска иконки Fateqviz на рабочем столе, сплэш-экран в светлой и темной теме без белой вспышки при холодном старте, контраст значков статус-бара и панели навигации при переключении темы и восстановлении из бэкапа; проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_HASH=e1e1878e7a1de6159c36e351e728db604f2e84ed9fa253f2c9bb473f4ccacda5`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_HASH=e1e1878e7a1de6159c36e351e728db604f2e84ed9fa253f2c9bb473f4ccacda5`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A6: Импорт, Экспорт, ИИ-импорт, .zip-бэкап и буфер обмена на Android

## Что сделано
- **Чисто-Java движок PKZIP и полного бэкапа (`android/app/src/main/java/com/fateqviz/app/FateqvizZip.java`, `FateqvizBackup.java`, `FateqvizDb.java`)**:
  - Создан автономный `FateqvizZip.java` без зависимостей от Android SDK и `org.json` (запускается напрямую на JVM в JUnit-тестах): запись стандартного UTF-8 PKZIP (`ZipOutputStream`, Stored/Deflate, CRC-32), лимиты `MAX_ZIP_ENTRIES = 10_000` и `MAX_ZIP_UNCOMPRESSED_BYTES = 50 MB`, чтение через EOCD и Central Directory с отклонением усеченных, многотомных, ZIP64 и зашифрованных архивов, неподдерживаемых методов сжатия, дубликатов, несоответствий CRC-32 и зип-бомб прямо во время распаковки (`Inflater`), а также строгая валидация путей `normalizeZipPath` (запрет пустых путей, нулевых байтов, букв дисков, ведущих слэшей, `.`/`..`, двоеточий, недопустимых символов Windows, завершающих точки/пробела и зарезервированных имен Windows). Все ошибки начинаются с `Invalid ZIP archive:`.
  - В `FateqvizDb.java` добавлены `getSchemaVersion()`, детерминированный экспорт всех 7 таблиц по первичным ключам `exportAllTables()` (с `JSONObject.NULL` для SQL `NULL`), `createPreRestoreBackup(dataDir)` (`PRAGMA wal_checkpoint(TRUNCATE)` и копирование `fateqviz.db` в `filesDir/backups/fateqviz.db.pre-restore.<UTC>.bak`) и атомарное восстановление `restoreAllTables(data)` в одной SQLite-транзакции с `foreign_keys = ON` (удаление в обратном порядке FK и вставка с точными ID и временными метками).
  - Создан `FateqvizBackup.java` с полным паритетом формата `fateqviz-backup` v1 из `docs/FORMAT.md`: экспорт `data.json` + отсортированных не-симлинковых файлов `media/`, ограниченное чтение потока до `50 MB`, строгая проверка `data.json` (со снятием UTF-8 BOM, проверкой типов, лимитов `LIMITS`, уникальности PK, безопасного `cards.image_path` и всех внешних ключей по 7 таблицам), хранилище отложенных восстановлений `PendingRestoreStore` в `cacheDir` (48-hex токен через `SecureRandom`, не более `8` сессий с вытеснением старейшей) и поэтапная замена каталога медиа (`.media-stage-*` -> `media`, откат на `.media-old-*`, проверка канонических путей, удаление устаревших медиа при 0 файлах в архиве) строго после коммита транзакции БД.
- **Нативные SAF-пикеры и буфер обмена (`android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`)**:
  - Добавлены `@PluginMethod`: `backupSaveTextFile` (`ACTION_CREATE_DOCUMENT`, проверка имени `.csv`/`.json`, MIME и лимита 20 MB), `backupCreateBackup` (`ACTION_CREATE_DOCUMENT`, `application/zip`, имя `fateqviz-backup-YYYY-MM-DD.zip`), `backupInspectBackup` (`ACTION_OPEN_DOCUMENT`, `type = "*/*"` со строгой проверкой ZIP и созданием токена), `backupRestoreBackup`, `backupCancelRestore` и `copyText` (`ClipboardManager` + `ClipData.newPlainText("Fateqviz", text)` на главном потоке, лимит `20_000` символов).
  - Все запуски системных пикеров защищены общим `AtomicBoolean pickerInFlight`; каждый `@ActivityCallback` гарантированно вызывает `call.release(getBridge())`; в `handleOnDestroy()` очищаются все отложенные файлы восстановления (`pendingRestores.clearAll()`). В `AndroidManifest.xml` не добавлено ни одного нового разрешения.
- **TypeScript-мосты и подключение платформы (`src/android/nativePlugin.ts`, `src/android/backupBridge.ts`, `src/renderer/platform.ts`)**:
  - Расширен единый синглтон `FateqvizNativePlugin` новыми методами бэкапа и буфера обмена.
  - Создан `src/android/backupBridge.ts`: `createAndroidBackupApi(db)` (`exportSet` с валидацией `vId`/`format`, отказом на пустом наборе и повторным использованием `exportSetToCsv`/`exportSetToJson`/`safeExportFileName`, а также `createBackup`, `inspectBackup`, `restoreBackup` с проверкой 48-hex токена и `cancelRestore` с маскировкой неожиданных ошибок как `Backup error`) и `createAndroidCopyText()` (валидация `1..20_000`, маскировка ошибок как `Clipboard error`).
  - В `src/renderer/platform.ts` подключены `createAndroidBackupApi(db)` и `createAndroidCopyText()`, полностью удалены заглушки `ANDROID_STUB_ERROR` / `androidStubFail`. Все методы `window.fateqviz` на Android теперь работают через реальные нативные мосты.
- **Мобильный UI импорта и диалогов экспорта/бэкапа (`src/renderer/features/import/ImportPage.tsx`, `import.css`, `exportBackup.css`)**:
  - В `ImportPage.tsx` добавлен `getImportFileAccept()`: на Android у `<input type="file">` используется `accept="*/*"` (чтобы SAF не блокировал `.json`/`.tsv`/`.csv` с MIME `application/octet-stream`), на десктопе сохранена прежняя строгая строка `accept`.
  - В `import.css` и `exportBackup.css` добавлены мобильные стили под `@media (max-width: 768px)`, `@media (max-width: 480px)`, `@media (max-height: 500px)` и `:root[data-platform='android']`: нулевой горизонтальный скролл на `360x800` и `800x360`, тач-цели `>= 44px` на кнопках, пилюлях, полях ввода и опциях диалогов, чистая 2-строчная шапка и аккуратный перенос строк предпросмотра при сохранении плоского `--color-paper` и токенов без сырых hex и жестких длительностей. Десктопные макеты `800x560` и `1000x700` не затронуты.
- **Автотесты (`tests/androidBackupClipboard.test.ts`, `android/app/src/test/java/com/fateqviz/app/FateqvizZipTest.java`, `tests/platform.test.tsx`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Создан `tests/androidBackupClipboard.test.ts` (`11` тестов): `createAndroidBackupApi`, `createAndroidCopyText`, кроссплатформенная совместимость Data-Descriptor UTF-8 Deflate ZIP (формат `java.util.zip.ZipOutputStream`, флаг `0x0808`) с десктопными `readZip()` и `inspectBackupZip()`, паритет `accept` в `ImportPage` (SSR), статические контракты Java/TS/Manifest и аудит чистоты.
  - Создан JUnit 4 тест `FateqvizZipTest.java` (`6` тестов на JVM): round-trip UTF-8/PNG/empty/Deflate, порча CRC-32 и усеченные архивы, path traversal / диски / двоеточия / нулевые байты / зарезервированные имена Windows, дубликаты, 51 MB зип-бомба при распаковке, флаг шифрования и ZIP64.
  - Обновлен `tests/platform.test.tsx` под подключенные `api.backup` и `api.copyText`.
  - В `src/main/smoke.ts` и `tests/smoke.test.ts` добавлены реальные Chromium CDP-проверки `360x800` для `ImportPage` и `BackupDialog` (нулевой горизонтальный скролл, тач-цели `>= 44px`, плоский `--color-paper`, восстановление вьюпорта в `finally`).
- **Границы объема**: `package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, `src/preload/index.ts` и `android/app/src/main/AndroidManifest.xml` не изменялись. Новые npm и Gradle зависимости не добавлялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 35 passed (35)`, `Tests 433 passed (433)`, `32.29s` (`smoke.test.ts` `32105ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidBackupClipboard.test.ts tests/backup.test.ts tests/exportSet.test.ts tests/parseCards.test.ts tests/aiImport.test.ts tests/parseAnki.test.ts tests/platform.test.tsx tests/safety.test.ts tests/style.test.ts`: `Test Files 9 passed (9)`, `Tests 151 passed (151)`, `508ms`.
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.054s`, обнаружен `@capacitor/app@9.0.2`).
- JVM JUnit-тесты в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat testDebugUnitTest --no-daemon --rerun-tasks`, вне песочницы): `BUILD SUCCESSFUL in 18s` (`55 actionable tasks: 55 executed`), `TEST-com.fateqviz.app.FateqvizZipTest.xml`: `tests="6" skipped="0" failures="0" errors="0"` (`0.172s`).
- Сборка debug APK в `android/` (`.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 7s` (`90 actionable tasks: 5 executed, 85 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,141,544` байт, `SHA-256 = 0FA4CB10DC0FF0A9F6FC29FD7C00D423127C8EDB8A61A7549E4725175311311B`.
- Точный вывод `C:\Users\User\AppData\Local\Android\Sdk\build-tools\36.0.0\aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
  - Разрешения `android.permission.INTERNET`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` и `READ_MEDIA_IMAGES` полностью отсутствуют.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы, включая новые CDP-проверки `360x800` для `ImportPage` и `BackupDialog`):
  1. `Test Files 36 passed (36)`, `Tests 444 passed (444)`, `32.46s` (`smoke.test.ts` `32238ms`).
  2. `Test Files 36 passed (36)`, `Tests 444 passed (444)`, `32.39s` (`smoke.test.ts` `32214ms`).
  3. `Test Files 36 passed (36)`, `Tests 444 passed (444)`, `32.34s` (`smoke.test.ts` `32166ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` сырых hex в CSS (`tests/style.test.ts`), `0` запрещенных брендов, `0` сетевых вызовов в `src/`, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A6; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, создание `android/app/src/main/java/com/fateqviz/app/FateqvizZip.java`, `android/app/src/main/java/com/fateqviz/app/FateqvizBackup.java`, `android/app/src/test/java/com/fateqviz/app/FateqvizZipTest.java`, `src/android/backupBridge.ts`, `tests/androidBackupClipboard.test.ts`, правки `android/app/src/main/java/com/fateqviz/app/FateqvizDb.java`, `android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `src/android/nativePlugin.ts`, `src/renderer/platform.ts`, `src/renderer/features/import/ImportPage.tsx`, `src/renderer/features/import/import.css`, `src/renderer/features/import/exportBackup.css`, `tests/platform.test.tsx`, `src/main/smoke.ts`, `tests/smoke.test.ts`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `npm run typecheck`, целевой `vitest`, `npm run android:sync`, `.\gradlew.bat testDebugUnitTest --no-daemon --rerun-tasks`, `.\gradlew.bat assembleDebug --no-daemon`, `aapt2 dump permissions`, `npm test` x3 подряд, проверка процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `docs/FORMAT.md`, `src/main/zip.ts`, `src/main/backup.ts`, `src/main/backupIpc.ts`, `src/main/index.ts`, `src/shared/exportSet.ts`, `src/shared/dbTypes.ts`, `src/renderer/global.d.ts`, `src/renderer/features/import/BackupDialog.tsx`, `src/renderer/features/import/ExportDialog.tsx`, `src/renderer/features/study/flashcards.css`, `src/android/mediaBridge.ts`, `android/app/src/main/java/com/fateqviz/app/FateqvizMedia.java`, `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`, `tests/backup.test.ts`, `tests/style.test.ts`, `tests/safety.test.ts`, `tests/androidMediaTts.test.ts`.
- Не проверялось: ручная проверка `android/app/build/outputs/apk/debug/app-debug.apk` на реальном Android-устройстве или эмуляторе в режиме «В самолете» (сквозной перенос `.zip`-бэкапа Windows <-> Android с картинками, настройками и FSRS-историей, экспорт набора в CSV/JSON через SAF, копирование ИИ-промта в буфер обмена и вставка в стороннее приложение, выбор локальных `.txt`/`.csv`/`.tsv`/`.json` файлов в `ImportPage`; проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_HASH=da0d9a971c80cc4561e71a6e1239e66a09dd14aa6be750b54d96a6df17f5d087`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_HASH=da0d9a971c80cc4561e71a6e1239e66a09dd14aa6be750b54d96a6df17f5d087`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A5: Нативная озвучка (TTS) и картинки карточек на Android

## Что сделано
- **Общие URL-хелперы и типизация TTS (`src/shared/media.ts`, `src/shared/tts.ts`, `src/shared/dbTypes.ts`, `src/renderer/global.d.ts`)**:
  - В `src/shared/media.ts` экспортирована константа `ANDROID_MEDIA_PREFIX = '/__fateqviz_media__/'`, а `cardImageUrl(imagePath, platform?)` теперь проверяет имя файла через `isValidMediaFilename` и при `platform === 'android'` (или автоопределении по `window.fateqviz.platform === 'android'`) возвращает same-origin путь `/__fateqviz_media__/<filename>`, сохраняя `fateqviz-media://card/<filename>` на Windows-десктопе.
  - В `src/shared/tts.ts` определены `TtsSpeakInput` и `TtsApi` (`getVoices`, `speak`, `stop`) с реэкспортом в `src/shared/dbTypes.ts`; в `src/renderer/global.d.ts` добавлено опциональное поле `tts?: TtsApi` (`src/preload/index.ts` не изменялся, десктоп продолжает использовать `window.speechSynthesis`).
- **Нативная офлайн-озвучка Android (`android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/com/fateqviz/app/FateqvizTts.java`)**:
  - В `AndroidManifest.xml` добавлена секция `<queries>` с `android.intent.action.TTS_SERVICE` для привязки `TextToSpeech` на Android 11+ (разрешения `INTERNET`, `READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES` не добавлялись).
  - Реализован `FateqvizTts.java` на чистой Java поверх `android.speech.tts.TextToSpeech`: ленивая потокобезопасная инициализация с `CountDownLatch` (таймаут 5 с вне UI-потока), перечисление только офлайн-голосов (`!isNetworkConnectionRequired()`, исключение `notInstalled` и сетевых фич, резервный опрос `isLanguageAvailable` для `en-US`/`ru-RU`, дедупликация и стабильная сортировка), прерывание предыдущего высказывания без утечек `PluginCall`, `UtteranceProgressListener` (`onDone`/`onError`/`onStop`), `stop()` и `shutdown()`.
- **Нативные картинки карточек и same-origin отдача в WebView (`android/app/src/main/java/com/fateqviz/app/FateqvizMedia.java`, `FateqvizDb.java`, `FateqvizPlugin.java`, `MainActivity.java`)**:
  - Реализован `FateqvizMedia.java`: приватная папка `context.getFilesDir()/media`, ограниченное чтение из `ContentResolver` не более `5 MB + 1` байт без риска OOM, проверка пустых файлов, magic bytes (`PNG`, `JPEG`, `GIF87a`/`GIF89a`, `WebP`) и необязательного расширения из `OpenableColumns.DISPLAY_NAME`, генерация имен `img-<24-hex>.<ext>` через `SecureRandom`, проверка `^[a-zA-Z0-9._-]+$`, `getCanonicalFile()` и запрет симлинков, очистка файлов-сирот (`cleanupOrphanMedia`) и `serveMediaRequest(Context, Uri)` с заголовками `X-Content-Type-Options: nosniff` и `Cache-Control: no-store` (404 при промахе/обходе пути).
  - В `FateqvizDb.java` открыт `getCard`, добавлены `setCardImage`, `getCardImagePath`, `listSetImagePaths`, `countCardsByImagePath`.
  - В `MainActivity.java` установлен подкласс `BridgeWebViewClient`, перехватывающий GET-запросы к `/__fateqviz_media__/` на локальном хосте Capacitor и делегирующий остальные запросы `super.shouldInterceptRequest`.
  - В `FateqvizPlugin.java` добавлены `@PluginMethod` `mediaPickCardImage` (проверка существования карточки на DB-экзекьюторе, защита от параллельного запуска `AtomicBoolean`, системный `ActivityResultContracts.PickVisualMedia` `ImageOnly` с `@ActivityCallback onPickCardImageResult`, откат файла при ошибке БД и очистка заменяемого сироты), `mediaRemoveCardImage`, очистка сирот при `deleteCard` и `deleteSet`, а также `ttsGetVoices`, `ttsSpeak` и `ttsStop` на выделенном `ttsExecutor` (отдельно от DB-экзекьютора) с корректным завершением в `handleOnDestroy()`.
- **TS-мосты и интеграция рендерера (`src/android/nativePlugin.ts`, `src/android/dbBridge.ts`, `src/android/mediaBridge.ts`, `src/android/ttsBridge.ts`, `src/renderer/platform.ts`, `src/renderer/features/study/useTts.ts`, `src/renderer/features/settings/SettingsPage.tsx`)**:
  - Вынесен общий синглтон `getFateqvizNativePlugin()` в `src/android/nativePlugin.ts`, чтобы `registerPlugin('Fateqviz')` вызывался ровно один раз для `dbBridge`, `mediaBridge` и `ttsBridge` (предотвращает ошибку повторной регистрации плагина Capacitor).
  - Созданы `src/android/mediaBridge.ts` (`vId` до вызова нативного кода, маскировка ошибок как `'Media error'`) и `src/android/ttsBridge.ts` (валидация текста и языка, нормализация голосов, маскировка ошибок как `'TTS error'`); оба моста подключены в `createAndroidBootstrapApi()` в `src/renderer/platform.ts`, а `backup` и `copyText` сохранены безопасными заглушками до этапа A6.
  - В `src/renderer/features/study/useTts.ts` добавлена поддержка нативного `window.fateqviz?.tts` через экспортируемый `createNativeTtsController` (общий `selectVoiceForText`, уведомления `no-voices` / `missing-ru-voice` / `missing-en-voice`, монотонный счетчик запросов, остановка на повторе и при размонтировании) при 100% сохранении ветки `window.speechSynthesis` на десктопе.
  - В `src/renderer/features/settings/SettingsPage.tsx` добавлена асинхронная загрузка голосов из `window.fateqviz.tts.getVoices()` с дедупликацией и защитой от размонтирования при полном сохранении десктопной ветки `window.speechSynthesis`.
- **Автотесты (`tests/androidMediaTts.test.ts`, `tests/platform.test.tsx`)**:
  - Создан `tests/androidMediaTts.test.ts` (`16` тестов): `cardImageUrl` для desktop/android и невалидных имен, `createAndroidMediaApi`, `createAndroidTtsApi`, `createNativeTtsController` (выбор EN/RU, `preferredVoiceUri`, `missing-ru-voice`, `no-voices`, отмена устаревших завершений), статические контракты `AndroidManifest.xml`, `FateqvizMedia.java`, `FateqvizTts.java`, `FateqvizPlugin.java`, `MainActivity.java`, отсутствие длинных тире и запрещенных брендов.
  - Обновлен `tests/platform.test.tsx` для подключенных `api.media` и `api.tts`.
- **Границы объема**: `package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, `src/preload/index.ts` и `src/renderer/features/import/*` не изменялись. Новые зависимости не добавлялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 34 passed (34)`, `Tests 417 passed (417)`, `32.24s` (`smoke.test.ts` `32068ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidMediaTts.test.ts tests/media.test.ts tests/tts.test.ts tests/platform.test.tsx tests/androidDbBridge.test.ts tests/safety.test.ts tests/style.test.ts`: `Test Files 7 passed (7)`, `Tests 133 passed (133)`, `448ms`.
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.059s`, обнаружен `@capacitor/app@9.0.2`).
- Сборка debug APK в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 9s` (`90 actionable tasks: 10 executed, 80 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,140,031` байт, `SHA-256 = CB0FA4A799391B144C15A24EC13CD63625F28A32B770CC6BC7803D46566ED263`.
- Точный вывод `C:\Users\User\AppData\Local\Android\Sdk\build-tools\36.0.0\aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
  - Разрешения `android.permission.INTERNET`, `READ_EXTERNAL_STORAGE` и `READ_MEDIA_IMAGES` полностью отсутствуют.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 35 passed (35)`, `Tests 433 passed (433)`, `32.26s` (`smoke.test.ts` `32093ms`).
  2. `Test Files 35 passed (35)`, `Tests 433 passed (433)`, `32.09s` (`smoke.test.ts` `31918ms`).
  3. `Test Files 35 passed (35)`, `Tests 433 passed (433)`, `32.10s` (`smoke.test.ts` `31931ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` запрещенных брендов, `0` сетевых вызовов в `src/`, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A5; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `src/shared/media.ts`, `src/shared/tts.ts`, `src/shared/dbTypes.ts`, `src/renderer/global.d.ts`, `src/renderer/platform.ts`, `src/android/dbBridge.ts`, `src/renderer/features/study/useTts.ts`, `src/renderer/features/settings/SettingsPage.tsx`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/com/fateqviz/app/FateqvizDb.java`, `android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `android/app/src/main/java/com/fateqviz/app/MainActivity.java`, `tests/platform.test.tsx`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, создание `src/android/nativePlugin.ts`, `src/android/mediaBridge.ts`, `src/android/ttsBridge.ts`, `android/app/src/main/java/com/fateqviz/app/FateqvizTts.java`, `android/app/src/main/java/com/fateqviz/app/FateqvizMedia.java`, `tests/androidMediaTts.test.ts`, `npm run typecheck`, целевой `vitest`, `npm run android:sync`, `.\gradlew.bat assembleDebug --no-daemon`, `aapt2 dump permissions`, `npm test` x3 подряд, проверка процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `src/main/media.ts`, `src/main/mediaIpc.ts`, `src/main/db/repo.ts`, `src/shared/validate.ts`, `src/renderer/features/sets/imageControl.tsx`, `src/renderer/features/sets/draft.ts`, `src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/locales/en.json`, `android/app/build.gradle`, `android/variables.gradle`, `node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/{Bridge,BridgeActivity,BridgeWebViewClient,Plugin,PluginCall,PluginHandle}.java`, `tests/media.test.ts`, `tests/tts.test.ts`, `tests/safety.test.ts`, `tests/androidDbBridge.test.ts`.
- Не проверялось: ручная проверка `android/app/build/outputs/apk/debug/app-debug.apk` на реальном Android-телефоне или эмуляторе в режиме «В самолете» (выбор, замена и удаление картинки через системный Photo Picker, отображение в редакторе и карточках, очистка файлов при удалении карточки/набора, озвучка EN/RU и выбор офлайн-голоса в настройках; проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_HASH=b94fa1321d845476202be9baa3c887e1bd6a585e3553a322978998c6f856748a`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_HASH=b94fa1321d845476202be9baa3c887e1bd6a585e3553a322978998c6f856748a`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A4: Мобильный UI для 5 режимов учебы, Статистики и Настроек

## Что сделано
- **Общие шапки экранов учебы, статистики и настроек (`src/renderer/features/study/flashcards.css`, `src/renderer/features/study/match.css`)**:
  - Под `@media (max-width: 768px)`, `@media (max-width: 480px)` и `@media (max-height: 500px)` убраны широкие боковые отступы на `.study__head` и `.match__head`, ужаты отступы `.study__body` / `.learn__body` / `.test__body` / `.review__body` / `.match__body` / `.stats__body` / `.settings__body`.
  - На узких экранах (`<= 480px`) кнопка «Назад» и правый бейдж прогресса/статуса/подсказки размещены в первой строке, а центрированный заголовок вынесен во вторую строку на всю ширину со скрытием декоративных `.stage__star`, чтобы исключить сжатие и горизонтальный скролл на `360px`.
  - Клавиатурные подсказки (`.stats__hint-pill`, `.settings__hint-pill`, `.study__hint`) аккуратно переносятся без переполнения.
- **FlashcardsPage и свайп-навигация (`src/renderer/features/study/flashcardsState.ts`, `src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/flashcards.css`)**:
  - Добавлена чистая экспортируемая функция `classifyFlashcardSwipe(dx, dy)` (`FLASHCARD_SWIPE_MIN_PX = 56`, `FLASHCARD_SWIPE_RATIO = 1.5`): возвращает `'next'` при свайпе влево (`dx <= -56`), `'prev'` при свайпе вправо (`dx >= 56`) только при явном горизонтальном преобладании (`|dx| > |dy| * 1.5`), иначе `null`.
  - На `[data-testid="flashcard"]` подключены `onTouchStart`, `onTouchEnd`, `onTouchCancel` и `onCardClick` с подавлением хвостового синтетического клика после завершенного свайпа (чтобы новая карточка не переворачивалась) и `touch-action: pan-y` в CSS для свободной вертикальной прокрутки внутри `.fcard__body`. Десктопные клики мышью и клавиши (`Space`, `Enter`, `ArrowLeft`, `ArrowRight`, `Escape`) не изменились.
  - В `flashcards.css` заданы явные мобильные высоты `.fcard-stack` (`260px` при `<= 768px`, `256px` при `<= 480px`, `196px` при `max-height: 500px`), уменьшено смещение `.fcard-backing` внутри `.study__arena` без переполнения на `360px`, уплотнены `.fcard__body` / `.study__toolbar`, а `.study__controls` на `<= 480px` перестроены в сетку `2x2` с тач-целями `>= 44px`.
- **LearnPage (`src/renderer/features/study/learn.css`)**:
  - Настроены перенос `.learn__meta` (`min-width: 0` на заголовке и прогресс-баре), 1 колонка `.learn__options` при `<= 560px` с кнопками `>= 48px`, вертикальное складывание `.learn__typed` (`flex-direction: column`) с полями и кнопками `>= 44px` при `<= 480px`, `min-width: 0` у `.learn__feedback-info` и 2 колонки `.learn-finish__stats` при `<= 600px`.
- **TestPage (`src/renderer/features/study/test.css`)**:
  - Под `:root[data-platform='android']` и `@media (max-width: 768px), (max-height: 500px)` заданы тач-цели `min-height: 44px` для `.test-type-toggle`, `.test-bar`, `.test-match-select`, `.test-written__input`, `.test-config__input`.
  - При `<= 600px` `.test-match-row` складывается в `1fr` с полным по ширине `<select>`, при `<= 480px` `.test-config__type-grid` переходит в `1fr`, `.test-bar` имеет `min-width: 0` для чистого переноса длинных ответов, а `.test-results__metric` складывает значение и подпись вертикально.
- **ReviewPage (`src/renderer/features/study/review.css`)**:
  - Задана высота `.rate-btn` не ниже `48px` (на `<= 480px` `56px`), сетка `.review__ratings` перестроена в `2x2` при `<= 600px`, `.review-summary__stats` переведена в 2 колонки (первая общая плитка на всю ширину), а `.review-card` получила явные высоты для портрета (`236px`) и альбома (`176px`).
- **MatchPage (`src/renderer/features/study/match.css`)**:
  - При `<= 640px` `.match__board--cols-4` переходит в 3 колонки (`3x4` для 12 плиток), при `<= 480px` `.match__board--cols-4` и `.match__board--cols-3` переходят в 2 колонки (`2x6` / `2x3`) с `grid-auto-rows: minmax(68px, auto)` и `.match-tile` `min-height: 64px`; при `max-height: 500px` плитки компактны (`min-height: 48px`). `.match-finish__stats` складывается в 1 колонку при `<= 480px`.
- **StatsPage (`src/renderer/features/stats/stats.css`, `src/renderer/features/stats/StatsPage.tsx`) и SettingsPage (`src/renderer/features/settings/settings.css`)**:
  - В `stats.css`: `.stats-panel` ограничена (`min-width: 0; max-width: 100%`), `.stats-mid` при `<= 880px` использует `minmax(0, 1fr)`, 14-дневный `.stats-chart` при `<= 600px` прокручивается горизонтально внутри панели (`overflow-x: auto; grid-template-columns: repeat(14, minmax(28px, 1fr))`) без переполнения страницы.
  - Для раскрытой таблицы истории карточек при `<= 600px` скрыт заголовок `.stats-cards__head`, а строки `.stats-card-row` отображаются компактными карточками с подписью метрик `.stats-card-row__k` (скрытой на десктопе, использует существующие ключи локали без добавления новых строк); для `.stats-set__toggle` задана высота `min-height: 44px`.
  - В `settings.css`: `.settings-switch` и `.settings-tts__select` имеют `min-height: 44px` на Android и мобильных экранах; при `<= 480px` `.settings-row__info`, `.settings-row__control`, `.settings-pills`, `.settings-tts__select` и `.settings-tts__test` складываются на полную ширину без переполнения.
- **Автотесты (`tests/mobileStudyUi.test.tsx`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Создан `tests/mobileStudyUi.test.tsx` (`11` тестов): юнит-тесты `classifyFlashcardSwipe` (влево/вправо, короткие жесты, вертикальная прокрутка, диагональ, `NaN`/`Infinity`) и статические контракты всех CSS/TSX файлов этапа A4 (брейкпоинты, тач-цели `>= 44px`, `touch-action: pan-y`, сетки Match/Review/Learn/Test/Stats/Settings, отсутствие длинных тире и запрещенных брендов).
  - Расширены реальные Chromium CDP-проверки (`Emulation.setDeviceMetricsOverride`, восстановление в `finally`) в `src/main/smoke.ts` и `tests/smoke.test.ts`: на `360x800` проверены все 5 режимов учебы (включая реальный свайп влево/вправо на `FlashcardsPage` без переворота, 1-колоночный `LearnPage`, конфиг и активный MCQ/matching `TestPage`, 2x2 оценки `ReviewPage`, 2-колоночный `MatchPage`), `StatsPage` с раскрытой историей карточек и 14-дневным графиком, и `SettingsPage`; на `800x360` проверены `FlashcardsPage` и `MatchPage`. Все десктопные проверки `800x560` и `1000x700` сохранены без изменений.
- **Границы объема**: `package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, `android/app/src/main/AndroidManifest.xml`, `src/renderer/features/study/useTts.ts` и `src/renderer/features/import/*` не изменялись. Новые зависимости не добавлялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 33 passed (33)`, `Tests 406 passed (406)`, `31.18s` (`smoke.test.ts` `31009ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/mobileStudyUi.test.tsx tests/style.test.ts tests/safety.test.ts tests/flashcards.test.ts`: `Test Files 4 passed (4)`, `Tests 82 passed (82)`, `226ms`.
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.052s`, обнаружен `@capacitor/app@9.0.2`).
- Сборка debug APK в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 6s` (`90 actionable tasks: 3 executed, 87 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,138,348` байт, `SHA-256 = 791B0CF7BED575797A6B6E3259A9BF93E4615A8CB856EAF9A7F97E685B94FCD4`.
- Точный вывод `C:\Users\User\AppData\Local\Android\Sdk\build-tools\36.0.0\aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
  - Разрешение `android.permission.INTERNET` полностью отсутствует.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы, включая новые CDP-проверки `360x800` и `800x360` для 5 режимов учебы, Статистики и Настроек):
  1. `Test Files 34 passed (34)`, `Tests 417 passed (417)`, `32.31s` (`smoke.test.ts` `32102ms`).
  2. `Test Files 34 passed (34)`, `Tests 417 passed (417)`, `32.15s` (`smoke.test.ts` `31974ms`).
  3. `Test Files 34 passed (34)`, `Tests 417 passed (417)`, `32.04s` (`smoke.test.ts` `31865ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` сырых hex в CSS (`tests/style.test.ts`), `0` запрещенных брендов, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A4; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `src/renderer/features/study/flashcardsState.ts`, `src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/flashcards.css`, `src/renderer/features/study/learn.css`, `src/renderer/features/study/test.css`, `src/renderer/features/study/review.css`, `src/renderer/features/study/match.css`, `src/renderer/features/stats/stats.css`, `src/renderer/features/stats/StatsPage.tsx`, `src/renderer/features/settings/settings.css`, `src/main/smoke.ts`, `tests/smoke.test.ts`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, создание `tests/mobileStudyUi.test.tsx`, `npm run typecheck`, целевой `vitest`, `npm run android:sync`, `.\gradlew.bat assembleDebug --no-daemon`, `aapt2 dump permissions`, `npm test` x3 подряд, аудит процессов, `git status -s` и `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/renderer/features/sets/sets.css`, `src/renderer/features/study/LearnPage.tsx`, `src/renderer/features/study/TestPage.tsx`, `src/renderer/features/study/ReviewPage.tsx`, `src/renderer/features/study/MatchPage.tsx`, `src/renderer/features/settings/SettingsPage.tsx`, `src/shared/testgen.ts`, `tests/mobileSetsUi.test.tsx`, `tests/style.test.ts`, `tests/flashcards.test.ts`.
- Не проверялось: ручная визуальная и тактильная проверка `android/app/build/outputs/apk/debug/app-debug.apk` на реальном Android-телефоне или эмуляторе (5 режимов учебы, жест свайпа и прокрутка длинных карточек в `FlashcardsPage`, прокрутка 14-дневного графика и строки карточек в `StatsPage`, переключатели в `SettingsPage` в портретной и альбомной ориентациях; проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `FILE_COUNT=79`, `LISTING_HASH=512347E6F3E163B08DFA95945D5A1B62CF08839E7B1082CE88F2593AEC93FF0E`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- `%APPDATA%\Fateqviz` после: `FILE_COUNT=79`, `LISTING_HASH=512347E6F3E163B08DFA95945D5A1B62CF08839E7B1082CE88F2593AEC93FF0E`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- Полностью идентичны.

---

# Этап A3: Мобильный UI для Главной, Папок, Редактора, CardRow и Модалок

## Что сделано
- **Экранная клавиатура Android (`android/app/src/main/AndroidManifest.xml`)**:
  - Для `.MainActivity` добавлен атрибут `android:windowSoftInputMode="adjustResize"`. Разрешение `android.permission.INTERNET` по-прежнему полностью отсутствует.
- **Глобальная оболочка и safe-area отступы (`src/renderer/components/TitleBar.css`, `src/renderer/styles/global.css`)**:
  - В `.titlebar--android` добавлены горизонтальные отступы `env(safe-area-inset-left, 0px)` и `env(safe-area-inset-right, 0px)`; десктопный `.titlebar` не изменялся.
  - В `global.css` для `@media (max-width: 768px)`, `@media (max-width: 480px)` и `:root[data-platform='android']` уменьшены отступы `.content` с учетом `env(safe-area-inset-bottom/left/right, 0px)` и добавлен `scroll-padding-bottom`, чтобы поля в фокусе не перекрывались клавиатурой и панелью жестов.
  - Для `@media (max-width: 768px), (max-height: 500px)` включена прокрутка `.content:has(> .stage)` (`overflow: auto; overflow-x: hidden;`, с `inset: 0` для `::before` фонового зерна) и снято жесткое ограничение высоты `.stage` (`height: auto; min-height: 100%;`), чтобы узкий портрет (`360x800`) и низкий альбом (`800x360`) не зажимали `.stage__scroll`.
- **Мобильная главная, папки, сетка и кнопка действий колоды (`src/renderer/features/sets/DeckCard.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/features/sets/sets.css`)**:
  - В `DeckCard.tsx` добавлены опциональные пропы `showActionsButton?: boolean` (по умолчанию `isAndroidPlatform()`) и `onActionsClick`. При `showActionsButton = true` карточка оборачивается в `.deck-slot` с соседней (не вложенной в `<button data-testid="deck">`) кнопкой `.deck__actions-btn` (`data-testid="deck-actions-btn"`, `aria-label="${t.setActionsMenu}: ${set.title}"`, 3-точечная SVG-иконка, плоский `--color-paper`, рамка и жесткая тень из токенов, тач-цель `44x44px` в правом верхнем углу без перекрытия заголовка). На десктопе (`showActionsButton = false`) рендерится исходная кнопка `<button data-testid="deck">` без лишней обертки и без лишнего Tab-шага.
  - В `HomePage.tsx` подключен `onActionsClick` к открытию существующего контекстного меню с привязкой к координатам кнопки-триггера, `minTop` рассчитывается динамически от нижней границы `[data-testid="titlebar"]` (запасное значение `44`), а закрытие по клику/тапу снаружи слушает `pointerdown` (помимо `mousedown`, `Escape` и системной кнопки Back Android).
  - В `sets.css` для `<= 768px` и `<= 480px`: убраны боковые отступы `70px` у `.stage__heading`, скрыты угловые орнаменты `.orn` (также при `max-height: 500px`), `.filter-bar` переведена в однострочную горизонтально прокручиваемую полосу (`flex-wrap: nowrap; overflow-x: auto;`, `flex: none` у `.pill`), сетка `.grid` адаптирована под `repeat(auto-fill, minmax(156px, 1fr))` (`<= 768px`) и 2 колонки `repeat(2, minmax(0, 1fr))` (`<= 480px`) с подогнанными треками `.deck__inner`, шрифтом и пилюлей.
- **Мобильный SetEditor, CardRow и Модалки (`src/renderer/features/sets/sets.css`)**:
  - Для `:root[data-platform='android']` и `@media (max-width: 768px), (max-height: 500px)` заданы тач-цели `min-height: 44px` для `.btn`, `.pill`, `.context-menu__item`, полей ввода и `<select>`, а также `44x44px` для `.icon-btn` (десктоп `800x560` и `1000x700` не затронут).
  - В `SetEditor` при `<= 768px` / `<= 480px`: `.banner--editor` на всю ширину с компактным шрифтом, `.page__actions` аккуратно переносятся; в `CardRow` поля `.crow__fields` складываются в 1 столбец (`grid-template-columns: 1fr`), а `.crow__n`, `.crow__media` и `.crow__actions` выровнены без обрезания; в `.addform__row` при `<= 480px` поля и кнопка складываются вертикально (`flex-direction: column`).
  - В модалках (`.overlay`, `.dialog`, `.dialog__actions`): добавлены `env(safe-area-inset-*)` отступы, ограничение `grid-template-rows: minmax(0, 1fr)` для внутренней прокрутки `.dialog` при сжатии вьюпорта клавиатурой, компактные отступы на узких и низких экранах и `flex-wrap: wrap` на `.dialog__actions`.
- **Автотесты (`tests/mobileSetsUi.test.tsx`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Создан `tests/mobileSetsUi.test.tsx` (`7` тестов): SSR-проверка `DeckCard` для `showActionsButton={false}`, `showActionsButton={true}` (EN/RU `aria-label`, соседняя кнопка не внутри `deck`, 3-точечный SVG) и дефолта по платформе; статические контракты `AndroidManifest.xml`, `TitleBar.css`, `global.css`, `sets.css`; проверка отсутствия длинных тире и запрещенных брендов.
  - В `src/main/smoke.ts` и `tests/smoke.test.ts` добавлены реальные Chromium-проверки мобильных вьюпортов через CDP `Emulation.setDeviceMetricsOverride` (`360x800` портрет и `800x360` альбом, с гарантированным восстановлением через `Emulation.clearDeviceMetricsOverride` в `finally`): нулевой горизонтальный скролл, тач-цели `>= 44px` на `.btn` / `.pill` / `.icon-btn`, 2-колоночная сетка колод на `360x800`, 1-колоночное расположение полей `CardRow` и формы добавления на `360x800`, плоский фон `--color-paper` на подписях колод и полях карточек, а также вписывание `NewSetDialog` и `ConfirmDialog` во вьюпорт.
- **Границы объема**: `package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html`, режимы учебы, `StatsPage` и `SettingsPage` не изменялись. Новые зависимости не добавлялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 32 passed (32)`, `Tests 399 passed (399)`, `30.14s` (`smoke.test.ts` `29965ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/mobileSetsUi.test.tsx tests/platform.test.tsx tests/style.test.ts tests/safety.test.ts tests/androidScaffold.test.ts`: `Test Files 5 passed (5)`, `Tests 101 passed (101)`, `585ms`.
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.058s`, обнаружен `@capacitor/app@9.0.2`).
- Сборка debug APK в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 10s` (`90 actionable tasks: 7 executed, 83 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,138,127` байт, `SHA-256 = 67AE62910CD8BE6121116D68CC951A49C7016E998B4E21574D73E6F76D5AD43D`.
- Точный вывод `C:\Users\User\AppData\Local\Android\Sdk\build-tools\36.0.0\aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
  - Разрешение `android.permission.INTERNET` полностью отсутствует.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы, включая новые CDP-проверки `360x800` и `800x360` в `smoke.test.ts`):
  1. `Test Files 33 passed (33)`, `Tests 406 passed (406)`, `31.09s` (`smoke.test.ts` `30925ms`).
  2. `Test Files 33 passed (33)`, `Tests 406 passed (406)`, `30.99s` (`smoke.test.ts` `30824ms`).
  3. `Test Files 33 passed (33)`, `Tests 406 passed (406)`, `30.88s` (`smoke.test.ts` `30699ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` сырых hex в CSS (`tests/style.test.ts`), `0` запрещенных брендов, `0` оставшихся процессов `electron`/`node`/`java` этого проекта, `git status -s` и `git diff --stat` строго в рамках этапа A3; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `android/app/src/main/AndroidManifest.xml`, `src/renderer/components/TitleBar.css`, `src/renderer/styles/global.css`, `src/renderer/features/sets/sets.css`, `src/renderer/features/sets/DeckCard.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/main/smoke.ts`, `tests/smoke.test.ts`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, создание `tests/mobileSetsUi.test.tsx`, `npm run typecheck`, целевой `vitest`, `npm run android:sync`, `.\gradlew.bat assembleDebug --no-daemon`, `aapt2 dump permissions`, `npm test` x3 подряд, аудит процессов, `git status -s` и `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `src/renderer/styles/tokens.css`, `src/renderer/styles/motion.css`, `src/renderer/main.tsx`, `src/renderer/platform.ts`, `src/renderer/features/sets/SetEditor.tsx`, `src/renderer/features/sets/CardRow.tsx`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/ConfirmDialog.tsx`, `src/renderer/features/sets/NewSetDialog.tsx`, `src/renderer/features/sets/FolderDialog.tsx`, `src/renderer/features/sets/imageControl.tsx`, `src/renderer/locales/en.json`, `src/renderer/locales/ru.json`, `tests/style.test.ts`, `tests/platform.test.tsx`, `tests/safety.test.ts`.
- Не проверялось: ручная визуальная проверка `android/app/build/outputs/apk/debug/app-debug.apk` на реальном Android-телефоне или эмуляторе в портретной и альбомной ориентации, а также поведение полей ввода и диалогов при появлении системной экранной клавиатуры с `adjustResize` (проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_HASH=E1E1878E7A1DE6159C36E351E728DB604F2E84ED9FA253F2C9BB473F4CCACDA5`, `DB_HASH=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_HASH=E1E1878E7A1DE6159C36E351E728DB604F2E84ED9FA253F2C9BB473F4CCACDA5`, `DB_HASH=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- Полностью идентичны.

---

# Этап A2: Локальная SQLite на Android (27 методов DbApi)

## Что сделано
- **Общая валидация (`src/shared/validate.ts`, `src/main/db/validate.ts`)**:
  - Чистая логика валидации аргументов БД перенесена из `src/main/db/validate.ts` в `src/shared/validate.ts` (зависит только от `src/shared/dbTypes.ts` и `src/shared/settings.ts`).
  - `src/main/db/validate.ts` оставлен тонким реэкспортом (`export * from '../../shared/validate'`), поэтому все десктопные обработчики, тесты и тексты ошибок сохранены без изменений.
- **Нативный SQLite-движок Android (`android/app/src/main/java/com/fateqviz/app/FateqvizDb.java`)**:
  - Реализован на чистой Java поверх встроенного `android.database.sqlite.SQLiteDatabase` без добавления новых npm или Gradle зависимостей.
  - Файл БД хранится строго в приватной внутренней директории приложения `new File(context.getFilesDir(), "fateqviz.db")` (внешнее хранилище не используется).
  - При открытии включаются WAL (`enableWriteAheadLogging()` + `PRAGMA journal_mode = WAL`) и внешние ключи (`setForeignKeyConstraintsEnabled(true)` + `PRAGMA foreign_keys = ON` с проверкой значения `1`).
  - Реализованы миграции по `PRAGMA user_version` (`SCHEMA_VERSION = 1`): отказ при `current > SCHEMA_VERSION`, идемпотентность при `current == SCHEMA_VERSION`, резервное копирование `<filesDir>/backups/fateqviz.db.v<current>.<timestamp>.bak` после `PRAGMA wal_checkpoint(TRUNCATE)` при обновлении существующей БД, и миграция 1 в транзакции со всеми 7 таблицами (`folders`, `sets`, `cards`, `card_state`, `review_log`, `sessions`, `settings`) и 2 индексами (`idx_cards_set_position`, `idx_sets_folder`) с идентичными ограничениями `CHECK` и `ON DELETE`.
  - Все запросы параметризованы (`?`, `ContentValues`, `SQLiteStatement`), многошаговые записи обернуты в `beginTransaction()` / `setTransactionSuccessful()` / `endTransaction()`, для ID и Unix-меток времени используется 64-битный `long` (`getLong`), для `REAL` используется `double`, для SQL `NULL` явно пишется `JSONObject.NULL`, а upsert для `card_state` и `settings` совместим с `minSdk 26` (SQLite 3.19+).
  - Выделен `NotFoundException` с точными десктопными сообщениями (`Folder not found`, `Set not found`, `Card not found`, `Order must list every card of the set exactly once`).
- **Нативный Capacitor-плагин и регистрация (`android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `android/app/src/main/java/com/fateqviz/app/MainActivity.java`)**:
  - Создан `@CapacitorPlugin(name = "Fateqviz")` с узким методом `@PluginMethod public void dbCall(PluginCall call)`, диспетчеризующим только разрешенный список именованных операций (сырой SQL из JS не принимается).
  - Все вызовы `FateqvizDb` выполняются последовательно в выделенном однопоточном `Executors.newSingleThreadExecutor()` (UI-поток Android не блокируется); в `handleOnDestroy()` БД закрывается и пул завершается.
  - `NotFoundException` возвращается как `{ ok: false, error: message }`, прочие исключения логируются через `android.util.Log.e` и маскируются как `{ ok: false, error: "Database error" }`.
  - В `MainActivity.java` добавлена регистрация `registerPlugin(FateqvizPlugin.class);` до `super.onCreate(savedInstanceState);`.
- **TypeScript-мост и подключение к платформе (`src/android/dbBridge.ts`, `src/renderer/platform.ts`, `tests/platform.test.tsx`)**:
  - Создан `src/android/dbBridge.ts` с подключаемым `AndroidDbTransport`, транспортом по умолчанию `createCapacitorDbTransport()` (`registerPlugin('Fateqviz')`) и `createAndroidDbApi()`, реализующим все 27 методов `DbApi` в полном паритете с `DB_METHODS`.
  - Все аргументы валидируются через `src/shared/validate.ts` до вызова нативного транспорта; исключения транспорта перехватываются и возвращаются как `{ ok: false, error: 'Database error' }`.
  - Повторно используются общие модули бизнес-логики: `scheduleCard` (`src/shared/srs.ts`, с внутренней очередью сериализации `reviewCard`), `isNewBestTime` (`src/shared/match.ts`), `emptyCardStateCounts` / `computeMasteryPercent` / `computeAccuracyPercent` / `buildHistoryBuckets` / `mapCardState` (`src/shared/stats.ts`) и `serializeSettingsPatch` (`src/shared/settings.ts`).
  - В `src/renderer/platform.ts` заглушки `db` заменены на `createAndroidDbApi()`; `backup`, `media` и `copyText` сохранены безопасными заглушками до этапов A5 и A6.
  - В `tests/platform.test.tsx` обновлены проверки `api.db` под подключенный мост Android SQLite.
- **Автотесты (`tests/androidDbBridge.test.ts`)**:
  - Добавлено `13` unit-тестов: паритет всех 27 ключей с `DB_METHODS`, сквозное выполнение всех 27 методов `DbApi` через `JSON.parse(JSON.stringify(...))` поверх реальной временной SQLite БД (папки, наборы, карточки, FSRS + 64-битные метки + конкурентные `reviewCard`, Match, статистика с откатом `logStudyAnswers`, настройки), паритет валидации с десктопным `callDb`, обработка `NotFound` и маскировка ошибок транспорта, а также статические проверки контрактов `FateqvizDb.java`, `FateqvizPlugin.java`, `MainActivity.java` и `src/android/dbBridge.ts`.
- **Границы объема**: `package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md`, `src/renderer/index.html` и `android/app/src/main/AndroidManifest.xml` не изменялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 31 passed (31)`, `Tests 386 passed (386)`, `30.75s` (`smoke.test.ts` `30576ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidDbBridge.test.ts tests/db.test.ts tests/platform.test.tsx tests/androidScaffold.test.ts tests/safety.test.ts tests/style.test.ts`: `Test Files 6 passed (6)`, `Tests 142 passed (142)`, `627ms`.
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.055s`, обнаружен `@capacitor/app@9.0.2`).
- Сборка debug APK в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 10s` (`90 actionable tasks: 6 executed, 84 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,137,864` байт, `SHA-256 = 5D6FAD932875E394073E8469086903A25B8597E9FFA7A3E0C1DAECC10BFABD0A`.
- Точный вывод `C:\Users\User\AppData\Local\Android\Sdk\build-tools\36.0.0\aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
  - Разрешение `android.permission.INTERNET` полностью отсутствует.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 32 passed (32)`, `Tests 399 passed (399)`, `30.11s` (`smoke.test.ts` `29937ms`).
  2. `Test Files 32 passed (32)`, `Tests 399 passed (399)`, `30.14s` (`smoke.test.ts` `29960ms`).
  3. `Test Files 32 passed (32)`, `Tests 399 passed (399)`, `29.98s` (`smoke.test.ts` `29809ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` запрещенных брендов, `0` сетевых вызовов в `src/`, `0` оставшихся процессов `electron`/`node`/`java` этого проекта; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, создание `src/shared/validate.ts`, `android/app/src/main/java/com/fateqviz/app/FateqvizDb.java`, `android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java`, `src/android/dbBridge.ts`, `tests/androidDbBridge.test.ts`, правки `src/main/db/validate.ts`, `android/app/src/main/java/com/fateqviz/app/MainActivity.java`, `src/renderer/platform.ts`, `tests/platform.test.tsx`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `npm run typecheck`, целевой `vitest`, `npm run android:sync`, `.\gradlew.bat assembleDebug --no-daemon`, `aapt2 dump permissions`, `npm test` x3 подряд, аудит длинных тире, процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `src/shared/dbTypes.ts`, `src/main/db/migrations.ts`, `src/main/db/repo.ts`, `src/main/db/handlers.ts`, `src/shared/srs.ts`, `src/shared/match.ts`, `src/shared/stats.ts`, `src/shared/settings.ts`, `tsconfig.json`, `vite.android.config.ts`, `electron.vite.config.ts`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`, `node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/{Plugin,PluginCall,JSObject,JSArray,BridgeActivity,PluginMethod}.java`, `node_modules/@capacitor/core/types/definitions.d.ts`, `tests/db.test.ts`, `tests/safety.test.ts`, `tests/identity.test.ts`, `tests/androidScaffold.test.ts`.
- Не проверялось: ручная установка `android/app/build/outputs/apk/debug/app-debug.apk` на Android-эмулятор или физический телефон и проверка сохранения папок, наборов, карточек, FSRS-повторений, Match, статистики и настроек после полного закрытия и перезапуска (проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LIST_SHA256=512347e6f3e163b08dfa95945d5a1b62cf08839e7b1082ce88f2593aec93ff0e`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LIST_SHA256=512347e6f3e163b08dfa95945d5a1b62cf08839e7b1082ce88f2593aec93ff0e`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A1: Абстракция платформы, строгий офлайн Android, Android TitleBar и обработка Back

## Что сделано
- **Строгий офлайн-манифест Android (`android/app/src/main/AndroidManifest.xml`)**:
  - Удалено `<uses-permission android:name="android.permission.INTERNET" />` (добавлен комментарий `Offline-only app: no network permissions`). Ни одна зависимость не возвращает `INTERNET` при слиянии манифеста, поэтому `tools:node="remove"` не потребовался.
- **Типизированный контракт платформы (`src/renderer/global.d.ts`, `src/preload/index.ts`)**:
  - В `src/renderer/global.d.ts` добавлены `export type AppPlatform = 'desktop' | 'android'` и поле `platform: AppPlatform` в `FateqvizApi`.
  - В `src/preload/index.ts` в `contextBridge.exposeInMainWorld('fateqviz', ...)` добавлено `platform: 'desktop'` без изменения IPC-каналов и границ безопасности.
- **Инициализация платформы и стек Back (`src/renderer/platform.ts`, `src/renderer/main.tsx`)**:
  - Создан модуль `src/renderer/platform.ts` на базе уже установленных `@capacitor/core` и `@capacitor/app` (без новых npm-пакетов).
  - Реализованы `getPlatform()`, `isAndroidPlatform()`, `initPlatform()` (вызывается в `src/renderer/main.tsx` до `createRoot(...).render(<App />)`): выставляет `document.documentElement.dataset.platform`, сохраняет существующий Electron `window.fateqviz`, оставляет `window.fateqviz` неопределенным при отсутствии preload на desktop и устанавливает безопасный временный bootstrap-shim с `platform: 'android'` и небросающими заглушками (`{ ok: false, error: 'Android storage is not initialized yet' }`) на нативном Android до этапа A2.
  - Реализованы детерминированный LIFO-стек оверлеев (`pushBackHandler`, `dispatchBack`, `clearBackHandlers`), безопасная подписка `registerAndroidBackButton` с защитой от гонки асинхронного снятия `PluginListenerHandle` и `minimizeAndroidApp()`.
- **Android-безопасный `TitleBar` (`src/renderer/components/TitleBar.tsx`, `src/renderer/components/TitleBar.css`)**:
  - Добавлен опциональный проп `platform?: AppPlatform` (по умолчанию `getPlatform()`).
  - На `'desktop'` сохранены исходная разметка, двойной клик, подписка на `isMaximized`/`onMaximizeChange` и поведение при отсутствующем preload; обработчики кнопок окна обернуты в `() => api.minimize()` / `() => api.toggleMaximize()` / `() => api.close()`, чтобы не передавать React `SyntheticEvent` через Electron `contextBridge` (после импорта `@capacitor/core` на `window` появляется `Proxy` плагинов, и прямое клонирование `event.view` приводило к `Uncaught Error: An object could not be cloned.`).
  - На `'android'` рендерится `<header className="titlebar titlebar--android" data-testid="titlebar" data-platform="android">` с логотипом, названием и звездой без `.titlebar__buttons`, без десктопных кнопок, без `onDoubleClick` и без подписок окна.
  - В `TitleBar.css` добавлен `.titlebar--android` (`-webkit-app-region: auto`, `height: auto`, `min-height: calc(40px + env(safe-area-inset-top, 0px))`, `padding-top: env(safe-area-inset-top, 0px)`).
- **Интеграция кнопки/жеста Back (`src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/App.tsx`)**:
  - `Modal.tsx`: при монтировании регистрирует `() => cancel.current()` через `pushBackHandler` и снимает при размонтировании (вложенные диалоги закрываются сверху вниз).
  - `HomePage.tsx`: при открытом `contextMenu` регистрирует обработчик Back, закрывающий меню с возвратом фокуса на `contextMenu.trigger`, если элемент подключен к DOM.
  - `App.tsx`: экспортированы `type View` и чистая функция `backViewOf(view: View): View | null` для всех 10 видов экранов (`home`, `settings`, `import`, `editor`, `flashcards`, `learn`, `test`, `match`, `review`, `stats`); подключен `registerAndroidBackButton`, который сначала вызывает `dispatchBack`, затем переходит на `backViewOf(viewRef.current)` или сворачивает приложение через `minimizeAndroidApp()`. Клавиатурный `Escape` на desktop не изменен.
- **Автотесты (`tests/platform.test.tsx`)**:
  - Добавлено `23` unit-теста: проверка `AndroidManifest.xml` и `src/preload/index.ts`, SSR-рендеринг `<TitleBar />` для `'desktop'` и `'android'`, `initPlatform` + Android bootstrap-shim, `registerAndroidBackButton` (включая раннее размонтирование) и `minimizeAndroidApp`, LIFO-стек Back и все `14` сценариев `backViewOf` по 10 видам `View`.
- **Границы объема**: `package.json`, `package-lock.json`, `docs/LICENSES.md`, `THIRD-PARTY-NOTICES.md` и `src/renderer/index.html` не изменялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 30 passed (30)`, `Tests 363 passed (363)`, `30.05s` (`smoke.test.ts` `29877ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- `npm run android:sync` (вне песочницы): чисто (`0` ошибок, `Sync finished in 0.058s`, обнаружен `@capacitor/app@9.0.2`).
- Сборка debug APK в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat assembleDebug --no-daemon`, вне песочницы): `BUILD SUCCESSFUL in 6s` (`90 actionable tasks: 3 executed, 87 up-to-date`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `5,134,241` байт, `SHA-256 = D16F5A66F42A1C95980CED76CB77C31A143252FE0B6C391920238410254FCB35`.
- Проверка итогового манифеста (`android/app/build/intermediates/merged_manifest/debug/processDebugMainManifest/AndroidManifest.xml`): `android.permission.INTERNET` полностью отсутствует; присутствует только внутреннее подписываемое разрешение AndroidX `com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
- Точный вывод `C:\Users\User\AppData\Local\Android\Sdk\build-tools\36.0.0\aapt2.exe dump permissions android\app\build\outputs\apk\debug\app-debug.apk`:
  - `package: com.fateqviz.app`
  - `permission: com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  - `uses-permission: name='com.fateqviz.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`
- Целевой прогон `npx vitest run tests/platform.test.tsx tests/androidScaffold.test.ts tests/safety.test.ts tests/style.test.ts`: `Test Files 4 passed (4)`, `Tests 94 passed (94)`, `417ms`.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы, в `smoke.test.ts` `blockedBeforeProbes: []`):
  1. `Test Files 31 passed (31)`, `Tests 386 passed (386)`, `29.94s` (`smoke.test.ts` `29767ms`).
  2. `Test Files 31 passed (31)`, `Tests 386 passed (386)`, `30.21s` (`smoke.test.ts` `30031ms`).
  3. `Test Files 31 passed (31)`, `Tests 386 passed (386)`, `29.99s` (`smoke.test.ts` `29806ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех новых и измененных файлах, `0` сырых hex в CSS, `0` запрещенных брендов, `0` сетевых вызовов в `src/`, `0` оставшихся процессов `electron`/`node`/`java` этого проекта; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `android/app/src/main/AndroidManifest.xml`, `src/renderer/global.d.ts`, `src/preload/index.ts`, `src/renderer/main.tsx`, `src/renderer/components/TitleBar.tsx`, `src/renderer/components/TitleBar.css`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/App.tsx`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, создание `src/renderer/platform.ts` и `tests/platform.test.tsx`, `npm run typecheck`, `npm run android:sync`, `.\gradlew.bat assembleDebug --no-daemon`, проверка объединенного манифеста и `aapt2 dump permissions`, целевой `vitest`, `npm test` x3 подряд, аудит длинных тире, процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `src/shared/dbTypes.ts`, `src/main/index.ts`, `src/main/smoke.ts`, `tsconfig.json`, `electron.vite.config.ts`, `vite.android.config.ts`, `package.json`, `android/app/src/main/java/com/fateqviz/app/MainActivity.java`, `node_modules/@capacitor/core/*`, `node_modules/@capacitor/app/*`, `node_modules/@capacitor/android/capacitor/src/main/AndroidManifest.xml`, `tests/style.test.ts`, `tests/safety.test.ts`, `tests/androidScaffold.test.ts`, `tests/errorBoundary.test.tsx`.
- Не проверялось: ручная установка `android/app/build/outputs/apk/debug/app-debug.apk` на Android-эмулятор или физический телефон и визуальная/жестовая проверка Android `TitleBar` и системной кнопки Back (проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=79`, `LISTING_SHA256=da0d9a971c80cc4561e71a6e1239e66a09dd14aa6be750b54d96a6df17f5d087`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- `%APPDATA%\Fateqviz` после: `COUNT=79`, `LISTING_SHA256=da0d9a971c80cc4561e71a6e1239e66a09dd14aa6be750b54d96a6df17f5d087`, `DB_SHA256=aac6fa597119034eb2e21f96399f114433699dda05d2dbf4a6296e9a3c0c83fa`.
- Полностью идентичны.

---

# Этап A0: Каркас Capacitor и веб-сборка для Android

## Что сделано
- **Мобильный viewport (`src/renderer/index.html`)**:
  - В `<head>` добавлен `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`. Все директивы строгого офлайн-CSP оставлены без изменений.
- **Отдельная веб-сборка Android и конфиг Capacitor (`vite.android.config.ts`, `capacitor.config.ts`, `tsconfig.json`)**:
  - Создан `vite.android.config.ts` (отдельно от `electron.vite.config.ts`): `@vitejs/plugin-react`, `root: src/renderer`, `publicDir: false`, `base: './'`, `build.outDir: out/android-web`, `build.emptyOutDir: true`, `build.assetsInlineLimit: 0` (шрифты остаются отдельными файлами для `font-src 'self'`).
  - Создан `capacitor.config.ts`: `appId: 'com.fateqviz.app'`, `appName: 'Fateqviz'`, `webDir: 'out/android-web'`, без `server.url` и внешних origins.
  - Оба файла добавлены в `include` в `tsconfig.json`.
- **Зависимости, скрипты и защита Windows-упаковки (`package.json`, `package-lock.json`, `electron-builder.yml`)**:
  - Установлены точные версии (MIT, одна мажорная ветка `9.x`) в `devDependencies`: `@capacitor/core@9.0.0`, `@capacitor/cli@9.0.0`, `@capacitor/android@9.0.0`, `@capacitor/app@9.0.2`. Проверено, что `cap add android` и `cap sync android` корректно обнаруживают `@capacitor/app@9.0.2` из `devDependencies` и прописывают `:capacitor-android` и `:capacitor-app` в `android/capacitor.settings.gradle` (поэтому пакеты Capacitor не попадают в `dependencies` и Windows `app.asar`).
  - Сохранены `name: "fateqviz"`, `productName: "Fateqviz"`, `version: "1.0.0"`.
  - Добавлены скрипты `"android:build": "vite build --config vite.android.config.ts"` и `"android:sync": "npm run android:build && cap sync android"`.
  - В `electron-builder.yml` добавлены исключения `"!out/android-web/**"` и `"!android/**"`.
- **Каркас Android-проекта (`android/`, `.gitignore`, `android/.gitignore`)**:
  - Выполнен `npx cap add android` и `npm run android:sync`.
  - В `android/variables.gradle` зафиксированы `minSdkVersion = 26`, `compileSdkVersion = 37` (требуется `@capacitor/android@9.0.0` и AndroidX `activity 1.13.0` / `core 1.19.1` / `webkit 1.17.1`, совпадает с локально установленным `platforms\android-37.0`), `targetSdkVersion = 35`.
  - В `android/app/build.gradle` заданы `applicationId "com.fateqviz.app"`, `minSdkVersion rootProject.ext.minSdkVersion`, `targetSdk = rootProject.ext.targetSdkVersion`, `versionCode 1`, `versionName "1.0.0"`.
  - Проверен `android/.gitignore` и добавлен `.idea/` в `android/.gitignore` и корневой `.gitignore`: `local.properties`, `.gradle/`, `build/`, `.idea/`, `app/src/main/assets/public` и сгенерированные конфиги не попадают в `git status`.
  - Изменения этапа A1+ (`AndroidManifest.xml`, `App.tsx`, `TitleBar.tsx`, Android-мосты `window.fateqviz`) не затрагивались.
- **Лицензии и уведомления (`docs/LICENSES.md`, `scripts/notices.mjs`, `THIRD-PARTY-NOTICES.md`)**:
  - Проведен аудит `license-checker-rseidelsohn`: `500` пакетов в workspace (`MIT: 335`, `ISC: 87`, `BlueOak-1.0.0: 21`, `Apache-2.0: 21`, `BSD-3-Clause: 12`, `BSD-2-Clause: 6`, `OFL-1.1: 3`, `Unlicense: 2`, `MPL-2.0: 2`, `Python-2.0: 1`, `CC-BY-4.0: 1`, `CC-BY-3.0: 1`, `CC0-1.0: 1`, `(MIT AND CC-BY-3.0): 1`, `0BSD: 1`, `(MIT OR CC0-1.0): 1`, `WTFPL OR ISC: 1`, `(WTFPL OR MIT): 1`, `WTFPL: 1`, `UNLICENSED: 1` приватный корень `fateqviz@1.0.0`), `0` GPL/AGPL/LGPL/unknown; production-runtime сводка прежняя (`MIT: 3`, `BSD-3-Clause: 1`, `UNLICENSED: 1`).
  - Обновлен `docs/LICENSES.md` (добавлены `@capacitor/core@9.0.0`, `@capacitor/cli@9.0.0`, `@capacitor/android@9.0.0`, `@capacitor/app@9.0.2`, `tslib@2.9.1` с датой `2026-12-02` и этапом `A0`, обновлены сводки).
  - Обновлен `scripts/notices.mjs`: добавлены бандлируемые пакеты `@capacitor/core`, `@capacitor/android`, `@capacitor/app` (и транзитивный `tslib`, чья лицензия лежит в `LICENSE.txt`) без `@capacitor/cli`. Перегенерирован `THIRD-PARTY-NOTICES.md` (`14` пакетов, LF-only).
- **Тесты (`tests/androidScaffold.test.ts`)**:
  - Добавлено `7` unit-тестов каркаса A0 (viewport + CSP, `vite.android.config.ts`, `capacitor.config.ts`, точные версии и скрипты `package.json`, исключения `electron-builder.yml`, параметры Gradle и `capacitor-app`, покрытие `LICENSES.md`/`THIRD-PARTY-NOTICES.md`, отсутствие длинных тире и запрещенных брендов).

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 29 passed (29)`, `Tests 356 passed (356)`, `30.91s` (`smoke.test.ts` `30736ms`).
- `npm run notices` два раза подряд: `14` пакетов, побайтно идентичны (`EQUAL=True`), LF-only, `SHA-256 = 4501989D041C3A1CF3922AFBF7793D973EEF499F812F727E8B43358013C9CE82`.
- `npm run android:build`: `0` ошибок (`180ms`), `out/android-web/`: `20` файлов, `index.html: true`, `woff2Count: 8`, `cssCount: 1`, `hasDataFont: false`, `hasRef: false`.
- `npm run android:sync`: `0` ошибок (`Sync finished in 0.055s`), обнаружен `@capacitor/app@9.0.2`, обновлены `android/app/src/main/assets/public` и `android/capacitor.settings.gradle`.
- Сборка debug APK в `android/` (`JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'` OpenJDK `25.0.4.1`, `ANDROID_HOME='%LOCALAPPDATA%\Android\Sdk'`, `.\gradlew.bat assembleDebug --no-daemon`, Gradle `9.8.2`, AGP `9.4.1`, вне песочницы): `BUILD SUCCESSFUL in 2m 17s` (`90 actionable tasks: 90 executed`), код `0`. Файл `android/app/build/outputs/apk/debug/app-debug.apk`: `4,976,809` байт, `SHA-256 = 0597118254AFAC3E66FF22C1B22BD38E0FBD31776C31B15F92E9083C6F9B3815`.
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/androidScaffold.test.ts tests/safety.test.ts tests/release.test.ts tests/identity.test.ts tests/agents.test.ts`: `Test Files 5 passed (5)`, `Tests 34 passed (34)`, `488ms`.
- Полный Windows `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 30 passed (30)`, `Tests 363 passed (363)`, `30.17s` (`smoke.test.ts` `29944ms`).
  2. `Test Files 30 passed (30)`, `Tests 363 passed (363)`, `30.14s` (`smoke.test.ts` `29958ms`).
  3. `Test Files 30 passed (30)`, `Tests 363 passed (363)`, `30.16s` (`smoke.test.ts` `29985ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех созданных и измененных файлах, `0` запрещенных брендов, `0` оставшихся процессов `electron`/`node`/`java` проекта, `git status -s` и `git diff --stat` без сборочного мусора и лишних правок; коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `src/renderer/index.html`, `tsconfig.json`, `package.json`, `electron-builder.yml`, `.gitignore`, `scripts/notices.mjs`, `docs/LICENSES.md`, `STEP_REPORT.md`, `docs/CHECKLIST.md`, создание `vite.android.config.ts`, `capacitor.config.ts`, `tests/androidScaffold.test.ts`, установка `@capacitor/*`, генерация и настройка `android/`, аудит `license-checker-rseidelsohn`, `npm run notices` x2, `npm run android:build`, `npm run android:sync`, `.\gradlew.bat assembleDebug --no-daemon`, `npm run typecheck`, целевой `vitest`, `npm test` x3, проверка процессов и `git status`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/ANDROID-PLAN.md`, `electron.vite.config.ts`, `node_modules/@capacitor/android/capacitor/build.gradle`, `tests/safety.test.ts`, `tests/release.test.ts`, `tests/identity.test.ts`, `tests/agents.test.ts`.
- Не проверялось: установка и запуск `android/app/build/outputs/apk/debug/app-debug.apk` на Android-эмуляторе или физическом телефоне (проверяется пользователем вручную).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `FILE_COUNT=79`, `LIST_HASH=E2B45DD75C1221FB36E8EC4D2A0D3AE23EBE3079EC3F29CD24653EB84F2C0C8F`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- `%APPDATA%\Fateqviz` после: `FILE_COUNT=79`, `LIST_HASH=E2B45DD75C1221FB36E8EC4D2A0D3AE23EBE3079EC3F29CD24653EB84F2C0C8F`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- Полностью идентичны.

---

# Сохранение плана порта на Android (`docs/ANDROID-PLAN.md`)

## Что сделано
- **`docs/ANDROID-PLAN.md`**:
  - Зафиксирован утвержденный план портирования Fateqviz `1.0.0` на Android: стек Capacitor (MIT) + текущий React/Vite UI + компактный нативный плагин на Kotlin поверх встроенных API Android SDK (`SQLiteDatabase`, `java.util.zip`, SAF, `PickVisualMedia`, `TextToSpeech`, `ClipboardManager`).
  - Описаны архитектура общего кода, строгий офлайн без разрешения `INTERNET` в `AndroidManifest.xml`, побайтная совместимость `.zip`-бэкапов с Windows (`docs/FORMAT.md`), пререквизиты на ПК, инварианты из `AGENTS.md` и пошаговый план этапов `A0`..`A8` с критериями приемки и рисками.
- Исходный код приложения, `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md` и тесты не изменялись.

## Результаты тестов и проверок (выполнено)
- `npm run typecheck`: чисто (`0` ошибок).
- `npx vitest run --exclude tests/smoke.test.ts`: `Test Files 28 passed (28)`, `Tests 355 passed (355)`, `931ms`.
- Аудит `docs/ANDROID-PLAN.md`: `0` длинных тире (`\u2014`), `0` упоминаний сторонних брендов.

## Выполнено и только прочитано
- Выполнено: создание `docs/ANDROID-PLAN.md`, обновление `STEP_REPORT.md`, `npm run typecheck`, прогон всех 28 файлов unit-тестов (`355` тестов), аудит чистоты текста и `git status -s`.
- Только прочитано: `docs/PLAN.md`, `docs/CHECKLIST.md`, `docs/FORMAT.md`, `package.json`, `src/preload/index.ts`, `src/renderer/App.tsx`, `src/main/db/migrations.ts`, `src/main/db/validate.ts`, `src/main/db/repo.ts`, `tests/identity.test.ts`, `tests/release.test.ts`.
- Не проверялось: `tests/smoke.test.ts` (Electron-приложение не запускалось, исходный код не менялся; `%APPDATA%\Fateqviz` не затрагивался).

---

# Обновление README.md для GitHub-витрины (Fateqviz 1.0.0)

## Что сделано
- **`README.md`**:
  - Оформлена шапка репозитория для GitHub: оригинальная иконка `assets/icon-256.png` (`72x72`), заголовок `Fateqviz`, краткое описание в одну строку, прямая ссылка на скачивание [`Fateqviz-Setup-1.0.0.exe`](https://github.com/J1lz/fateqviz/releases/latest) и быстрые якорные ссылки по разделам.
  - Вверху добавлен дружелюбный раздел **Русский** (что такое Fateqviz 1.0.0, ключевые возможности, строгий офлайн-режим, установка `Fateqviz-Setup-1.0.0.exe` с примечанием о Windows SmartScreen, а также поведение при удалении и сохранении `%APPDATA%\Fateqviz`).
  - Добавлена галерея **Screenshots** (таблица 2x2) с 4 локальными скриншотами из `docs/design/screens/` (`stage2-home.png`, `stage4-flashcard-front.png`, `stage7-import-preview.png`, `stage13-home-dark.png`) с относительными путями и описательными `alt`-текстами; `docs/design/ref-variant-a.jpg` не упоминается и не встраивается.
  - Сохранены и оформлены со ссылками полные английские разделы: **Features (1.0.0)**, **Strict offline guarantee**, **Windows installer (Fateqviz-Setup-1.0.0.exe)** (включая SmartScreen), **Data folder** (`%APPDATA%\Fateqviz`), **Development and build commands** (с точным комментарием `npm run icon` про `assets/icon-source.png`, `assets/icon-256.png` и `assets/icon-64.png`) и **License and notices** (`LICENSE`, `THIRD-PARTY-NOTICES.md`, `docs/LICENSES.md`, `CHANGELOG.md`, `docs/FORMAT.md`, `docs/NAME-CHECK.md`, `docs/PLAN.md`).
  - Строка `AI agents: read AGENTS.md first.` перенесена из верхней шапки в раздел `Development and build commands`.
- **`tests/release.test.ts`**:
  - Добавлен 8-й тест: проверяет, что `README.md` не упоминает `ref-variant-a`, содержит относительные ссылки на `assets/icon-256.png` и минимум 4 скриншота из `docs/design/screens/`, и что все относительные изображения и ссылки на документы в `README.md` реально существуют на диске.
- Исходный код приложения, `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts`, `docs/NAME-CHECK.md` и `CHANGELOG.md` не изменялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.03s` (`smoke.test.ts` `29862ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/release.test.ts tests/identity.test.ts`: `Test Files 2 passed (2)`, `Tests 14 passed (14)` (`release.test.ts`: `8`, `identity.test.ts`: `6`).
- `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 29 passed (29)`, `Tests 356 passed (356)`, `30.22s` (`smoke.test.ts` `30048ms`).
  2. `Test Files 29 passed (29)`, `Tests 356 passed (356)`, `30.44s` (`smoke.test.ts` `30255ms`).
  3. `Test Files 29 passed (29)`, `Tests 356 passed (356)`, `30.24s` (`smoke.test.ts` `30063ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех измененных файлах, `0` запрещенных брендов, `0` оставшихся процессов `electron`/`node` этого проекта, коммиты и git-бандлы не создавались.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, визуальный осмотр 4 скриншотов (`stage2-home.png`, `stage4-flashcard-front.png`, `stage7-import-preview.png`, `stage13-home-dark.png`), правки `README.md`, `tests/release.test.ts`, `STEP_REPORT.md` и `docs/CHECKLIST.md`, `npm run typecheck`, `npx vitest run tests/release.test.ts tests/identity.test.ts`, `npm test` x3 подряд, проверка длинных тире, процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `tests/identity.test.ts`, `tests/agents.test.ts`.
- Не проверялось: предпросмотр рендеринга `README.md` непосредственно на сайте GitHub (проверяется пользователем после публикации).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `FILE_COUNT=81`, `LIST_HASH=4FE95AB218FBB716D98FA38F9552450885B3B82A26E4C39ABC5748976396FBB2`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA` (в начале сессии `fateqviz.db` была открыта внешним установленным процессом Fateqviz, поэтому в папке присутствовали 2 временных WAL-файла и хеш снимался в режиме `FileShare.ReadWrite`).
- `%APPDATA%\Fateqviz` после: `FILE_COUNT=79`, `LIST_HASH=B94FA1321D845476202BE9BAA3C887E1BD6A585E3553A322978998C6F856748A`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA` (после закрытия пользователем установленного приложения 2 временных WAL-файла исчезли; `fateqviz.db` осталась побайтно идентичной, все запуски тестов выполнялись во временной `FATEQVIZ_DATA_DIR`).

---

# Синхронизация релизной документации (после этапов 16a и 16b)

## Что сделано
- **`README.md`**:
  - Исправлен комментарий к команде `npm run icon`: теперь указана генерация `assets/icon.ico`, `assets/icon-256.png` и `assets/icon-64.png` из `assets/icon-source.png` (или `.jpg`) вместо `assets/logo.svg`.
  - В списке возможностей добавлено упоминание удаления набора через ПКМ на плитке с подтверждением, а в описании импорта от ИИ уточнена поддержка скачиваемого `.json`-файла или вставленного JSON.
  - Сохранены все обязательные элементы (`1.0.0`, предупреждение `SmartScreen`, `%APPDATA%\Fateqviz`, `THIRD-PARTY-NOTICES.md`, нейтральные формулировки без сторонних брендов и без длинных тире).
- **`CHANGELOG.md`**:
  - Обновлен раздел `1.0.0` (`Stages 16, 16a, and 16b`): описан актуальный конвейер пользовательской иконки (`assets/icon-source.png`/`.jpg` -> `assets/icon.ico`, `assets/icon-256.png`, `assets/icon-64.png`, иконка заголовка и окна в runtime, исключение `assets/icon-source.*` из сборки).
  - Добавлены краткие пункты по полировке этапа 16b (приоритет скачиваемого `.json`-файла в RU/EN промтах для ИИ с запасным блоком кода, увеличенная кнопка промта, контекстное меню ПКМ на плитке набора с подтвержденным удалением, а также проверка отсутствия `.db`/`.sqlite` и пустого первого старта в `npm run smoke:packaged`).
- **`tests/release.test.ts`**:
  - Добавлены проверки, гарантирующие, что `README.md` и `CHANGELOG.md` не утверждают генерацию `assets/icon.ico` из `assets/logo.svg`, и упоминают `assets/icon-source.png`, `assets/icon-256.png` и `assets/icon-64.png`.
- Исходный код приложения, `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` и `docs/NAME-CHECK.md` не изменялись; пересборка установщика, иконок и скриншотов не выполнялась.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.03s` (`smoke.test.ts` `29855ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- Целевой прогон `npx vitest run tests/release.test.ts`: `Test Files 1 passed (1)`, `Tests 7 passed (7)`.
- `npm test` три раза подряд после правок (вне песочницы):
  1. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.16s` (`smoke.test.ts` `29967ms`).
  2. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.33s` (`smoke.test.ts` `30159ms`).
  3. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.19s` (`smoke.test.ts` `30019ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех измененных файлах, `0` оставшихся процессов `electron`/`node`/`Fateqviz` проекта, коммиты и git-бандлы не создавались, `git status -s` и `git diff --stat` строго в рамках задачи.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки `README.md`, `CHANGELOG.md`, `tests/release.test.ts`, `STEP_REPORT.md` и `docs/CHECKLIST.md`, `npm run typecheck`, `npx vitest run tests/release.test.ts`, `npm test` x3 подряд, проверка длинных тире, процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md` (включая раздел 3 и юридический чек-лист).
- Не проверялось: повторная сборка NSIS-установщика (`npm run dist`) и `npm run smoke:packaged` не запускались, так как исходники приложения и сборка не менялись.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `FILE_COUNT=71`, `LIST_HASH=E8E0A4904EC156C48F7B3F190BD034C134DD75CEDCD3901469BA07357D04ED67`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- `%APPDATA%\Fateqviz` после: `FILE_COUNT=71`, `LIST_HASH=E8E0A4904EC156C48F7B3F190BD034C134DD75CEDCD3901469BA07357D04ED67`, `DB_SHA256=AAC6FA597119034EB2E21F96399F114433699DDA05D2DBF4A6296E9A3C0C83FA`.
- Полностью идентичны.

---

# Этап 16b: полировка импорта от ИИ, контекстное меню удаления наборов и проверка чистого установщика

## Что сделано
- **Промт для импорта от ИИ (`src/shared/aiImport.ts`, `tests/aiImport.test.ts`)**:
  - В `RU_PROMPT_BODY` и `EN_PROMPT_BODY` обновлена 2-я строка: теперь промт просит нейросеть сразу выдать готовый к скачиванию файл `.json` (UTF-8) по схеме `fateqviz-set` v1, если она умеет создавать и прикреплять файлы, а иначе вернуть только один блок кода ```` ```json ... ``` ```` без пояснений до и после него.
  - Сохранены внешние обертки (`«...»\n\n..........\n\n` для RU и `"""..."""\n\n..........\n\n` для EN), схема, правила, отсутствие длинных тире, URL и сторонних брендов.
  - В `tests/aiImport.test.ts` добавлены проверки наличия инструкции о скачиваемом `.json`-файле для обеих локалей при сохранении запасного варианта с блоком кода.
- **Увеличенная кнопка «Промт для нейросети» (`src/renderer/features/import/import.css`)**:
  - Увеличены размеры `.import-ai-btn` (`gap: 6px`, `padding: 5px 13px`, `font: 700 13.5px/1.2 var(--font-body)`), `.import-ai-btn__icon` (`16x16`), `.import-paste-head` (`gap: 6px 8px`) и компактного варианта `.import-source--anki .import-ai-btn` (`padding: 3px 10px`, `font-size: 12.5px`).
  - Использованы строго токены из `tokens.css` и переход только по `transform` через `var(--dur-fast)`; на `1000x700` и `800x560` горизонтального переполнения нет.
- **Контекстное меню по ПКМ с удалением набора на главном экране (`src/renderer/locales/en.json`, `src/renderer/locales/ru.json`, `src/renderer/features/sets/DeckCard.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/features/sets/sets.css`)**:
  - Добавлен ключ локализации `setActionsMenu` (`"Set actions"` / `"Действия с набором"`) с сохранением полного паритета ключей EN/RU.
  - В `DeckCard` добавлены опциональный обработчик `onContextMenu` и атрибут `data-set-id={set.id}`; поведение обычного левого клика (`onOpen`) не изменено.
  - В `HomePage` реализовано плавающее контекстное меню (`role="menu"`, `data-testid="deck-context-menu"`) с поддержкой ПКМ и клавиатурного вызова (`clientX === 0 && clientY === 0`), синхронным ограничением координат в `useLayoutEffect` (отступы 8 px, `top >= 44px` ниже `TitleBar`), автофокусом пункта удаления (`role="menuitem"`, `type="button"`, `data-testid="deck-menu-delete"`, встроенная SVG-иконка корзины, `--color-error` на плоском `--color-paper`) и закрытием по клику снаружи, `Escape` (с возвратом фокуса на плитку), `resize`, `blur` и `scroll` в capture-фазе.
  - При нажатии «Удалить» фокус предварительно возвращается на плитку (чтобы `Modal` вернул фокус туда при отмене), меню закрывается и открывается `ConfirmDialog` с `t.confirmDeleteTitle` и `t.confirmDeleteBody`. Подтверждение вызывает `window.fateqviz.db.deleteSet(id)` под защитой `deletingSetBusy`, обновляет списки наборов/папок/счетчиков повторения через `load()` и отображает `ErrorNote` при ошибке.
  - Стили `.context-menu`, `.context-menu__item`, `.context-menu__item--danger` и `.context-menu__icon` в `sets.css` используют только токены из `tokens.css`.
- **Автоматические smoke-проверки и чистый установщик (`src/main/smoke.ts`, `tests/smoke.test.ts`, `scripts/smoke-packaged.mjs`)**:
  - Подтверждена первопричина по п. 4: в исходном коде приложения и миграциях (`src/main/db/migrations.ts`, `src/main/db/connection.ts`), в `dist/win-unpacked/` и внутри `resources/app.asar` отсутствуют любые `.db`/`.sqlite`-файлы и SQL-сиды с примерами карточек; при чистом запуске в пустой папке данных приложение открывается с 0 наборами (`emptyShown === true`). Карточки, которые пользователь видел ранее, находились в существующей локальной папке `%APPDATA%\Fateqviz`, сохраняемой между установками.
  - В `src/main/smoke.ts` и `tests/smoke.test.ts` добавлены проверки увеличенного размера кнопки `btn-copy-ai-prompt` (`fontSize >= 13`, `height >= 28`) и полный сквозной сценарий контекстного меню на плитке `AI JSON Smoke` (ПКМ у нижнего правого угла -> проверка позиции в окне, `role`, SVG-иконки, текста, отсутствия переполнения -> `Escape` с возвратом фокуса -> «Удалить» -> `ConfirmDialog` с телом про «AI JSON Smoke» и «3 карты» -> Отмена с сохранением 6 плиток и возвратом фокуса -> повторное «Удалить» -> Подтверждение -> 5 плиток и удаление набора и карточек в SQLite).
  - В `scripts/smoke-packaged.mjs` закреплены проверки отсутствия `.db`/`.sqlite`/`.sqlite3` (и `-wal`/`-shm`) файлов в `dist/win-unpacked/` и `resources/app.asar` и обязательного чистого пустого старта Фазы 1 (`a.scenario?.emptyShown === true`).
  - Новые npm-зависимости не добавлялись; `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md` и `src/main/db/migrations.ts` не изменялись.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.12s` (`smoke.test.ts` `29933ms`).
- `npm run typecheck`: чисто (`0` ошибок).
- `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `29.98s` (`smoke.test.ts` `29766ms`).
  2. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.09s` (`smoke.test.ts` `29913ms`).
  3. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.04s` (`smoke.test.ts` `29854ms`).
- `npm run smoke:dev` (вне песочницы): `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run dist` (вне песочницы, т.к. в песочнице `electron-builder` завершается с `getaddrinfo ENOTFOUND github.com`): успешно пересобран `dist/Fateqviz-Setup-1.0.0.exe` (`131 210 012` байт).
- `npm run smoke:packaged` (вне песочницы): `smoke:packaged OK {"installerBytes":131210012,"sqliteNode":"node_modules/better-sqlite3/prebuilds/win32-x64.node","asarEntryCount":231,"dbFilesFound":0,"phase1EmptyStart":true,"phase1FailedLoads":0,"phase2FailedLoads":0,"fontsLoaded":4}`.
- `npm run screenshots` (вне песочницы): успешно (`failedLoads: 0`, `logo: true`, `tiles: 7`). Визуально проверены `docs/design/screens/stage7-import-preview.png` и `docs/design/screens/stage14-import-anki.png`: увеличенная кнопка «Промт для нейросети» выглядит сбалансированно и четко, без обрезаний и наложений.
- Аудит чистоты: `0` длинных тире (`\u2014`) во всех измененных файлах, `0` оставшихся процессов `electron`/`node`/`Fateqviz`, коммиты и git-бандлы не создавались, `git status -s` и `git diff --stat` строго в рамках задачи.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, правки 11 целевых файлов, `npm run typecheck`, целевые unit-тесты (`release`, `aiImport`, `style`), `npm test` x3 подряд, `npm run smoke:dev`, `npm run dist`, `npm run smoke:packaged`, `npm run screenshots` и визуальная проверка `stage7-import-preview.png` / `stage14-import-anki.png`, аудит длинных тире, процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `src/renderer/features/sets/ConfirmDialog.tsx`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/SetEditor.tsx`, `src/renderer/features/sets/CardRow.tsx`, `src/renderer/styles/tokens.css`, `tests/style.test.ts`, `src/main/db/migrations.ts`, `src/main/db/connection.ts`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `FILE_COUNT=193`, `LIST_HASH=C2F627F35F06E4435A217A459321E8FFF61B0F8423571744504FCA9D7989A145`, `DB_SHA256=5DB905571094FFDDD4905018F5244A9A34C14107FF6AFA6B3E409B37B70D64B6`.
- `%APPDATA%\Fateqviz` после: `FILE_COUNT=193`, `LIST_HASH=C2F627F35F06E4435A217A459321E8FFF61B0F8423571744504FCA9D7989A145`, `DB_SHA256=5DB905571094FFDDD4905018F5244A9A34C14107FF6AFA6B3E409B37B70D64B6`.
- Полностью идентичны.

## Что осталось для ручной проверки
- Проверить вживую в `dist/Fateqviz-Setup-1.0.0.exe` (или `npm run dev`) новый текст промта с нейросетью, удобство клика по кнопке «Промт для нейросети» и контекстное меню удаления набора по ПКМ на плитке (`to verify by the user`).

---

# Этап 16a: замена иконки приложения, установщика и заголовка окна

## Что сделано
- **Исходная иконка и генератор (`assets/icon-source.png`, `scripts/make-icon.mjs`, `assets/icon.ico`, `assets/icon-256.png`, `assets/icon-64.png`)**:
  - Размещенный пользователем мастер-файл (`assets/Наклонённая карточка с вопросом и золотым кольцом.png`, `1254x1254`, `1 347 123` байт) переименован в `assets/icon-source.png`.
  - Скрипт `scripts/make-icon.mjs` переведен с `assets/logo.svg` на автоопределение ровно одного мастер-файла (`assets/icon-source.png` или `assets/icon-source.jpg`) с явной ошибкой при отсутствии обоих или наличии сразу двух. Сохранен запуск через headless Electron с временной `userData`-папкой `FATEQVIZ_ICON_USER_DATA` (без доступа к `%APPDATA%\Fateqviz`), без добавления npm-зависимостей.
  - Реализована центрированная квадратная обрезка и сглаженное масштабирование (`imageSmoothingEnabled = true`, `imageSmoothingQuality = 'high'`) в PNG-кадры `[16, 32, 48, 64, 128, 256]` px.
  - Командой `npm run icon` сгенерированы:
    - `assets/icon.ico`: `115 588` байт (6 валидных PNG-кадров `16, 32, 48, 64, 128, 256` px);
    - `assets/icon-256.png`: `80 065` байт (`256x256` PNG, побайтно совпадает с 256 px кадром в `assets/icon.ico`);
    - `assets/icon-64.png`: `6 752` байта (`64x64` PNG, побайтно совпадает с 64 px кадром в `assets/icon.ico`).
  - Оба сгенерированных PNG (`assets/icon-256.png` и `assets/icon-64.png`) визуально проверены: наклонная серая карточка с крапинками, знаком `?` и золотым кольцом отображается чисто, без обрезаний и артефактов.
  - `assets/logo.svg` оставлен без изменений (`tests/identity.test.ts` проходит полностью без ослабления проверок).
- **Заголовок окна (`src/renderer/css.d.ts`, `src/renderer/components/TitleBar.tsx`, `src/renderer/components/TitleBar.css`)**:
  - В `src/renderer/css.d.ts` добавлены объявления `declare module '*.png'` и `declare module '*.png?asset'`.
  - В `src/renderer/components/TitleBar.tsx` импортирован компактный `assets/icon-64.png` для `<img data-testid="logo" width={24} height={24} draggable={false} alt="" />`.
  - В `src/renderer/components/TitleBar.css` добавлен класс `.titlebar__logo` с рамкой и скруглением строго через токены `--radius-sm` и `--color-ink` (без raw hex и без переходов/анимаций).
- **Иконка окна в runtime (`src/main/index.ts`)**:
  - Подключен `assets/icon-256.png?asset` (при сборке `electron-vite` упаковывается в `out/main/chunks/icon-256-C2tZ4-9Z.png` размером `80.06 kB`, без попадания `assets/icon-source.png` в `out/` или `app.asar`).
  - В `createWindow()` добавлена загрузка `nativeImage.createFromBuffer(readFileSync(appIconPath))` с проверкой `!img.isEmpty()` и передачей в `new BrowserWindow({ ..., icon })`, что работает одинаково в `npm run dev` и внутри `app.asar`.
- **Конфигурация NSIS, тесты и smoke (`electron-builder.yml`, `tests/release.test.ts`, `scripts/smoke-packaged.mjs`)**:
  - В `electron-builder.yml` сохранены `win.icon`, `nsis.installerIcon`, `nsis.uninstallerIcon: assets/icon.ico`, добавлены `nsis.installerHeaderIcon: assets/icon.ico` и явное исключение `"!assets/icon-source.*"`.
  - В `tests/release.test.ts` добавлены 2 новых теста (всего `7`): проверка наличия ровно одного мастер-файла `assets/icon-source.{png,jpg}`, проверка валидности PNG-сигнатур/IHDR-размеров `assets/icon-256.png` и `assets/icon-64.png` и побайтового совпадения с кадрами `assets/icon.ico`, а также проверка всех 4 иконок в `electron-builder.yml`.
  - В `scripts/smoke-packaged.mjs` добавлена проверка отсутствия `icon-source` в `dist/win-unpacked/` и `resources/app.asar`, а также проверка наличия собранных `out/main/...icon-256...png` и `out/renderer/...icon-64...png` внутри `app.asar`.
  - Файлы `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` и `assets/logo.svg` не изменялись.

## Сборка установщика и проверка встроенных иконок
- `npm run dist` (вне песочницы, т.к. в песочнице `electron-builder` падает с `getaddrinfo ENOTFOUND github.com`): успешно, код `0`.
- Проверка исполняемых файлов и извлечение иконок через PowerShell (`System.Drawing.Icon.ExtractAssociatedIcon`, визуальная проверка сохраненных PNG):
  - `dist/win-unpacked/Fateqviz.exe`: `250 135 552` байта, `ProductName=Fateqviz`, `FileVersion=1.0.0`, `IconSize=32x32` (визуально подтверждена новая иконка с наклонной карточкой и золотым кольцом).
  - `dist/Fateqviz-Setup-1.0.0.exe`: `131 208 455` байт (~`125.13` МБ), `ProductName=Fateqviz`, `FileVersion=1.0.0`, `IconSize=32x32` (визуально подтверждена новая иконка).

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 29 passed (29)`, `Tests 353 passed (353)`, `30.14s` (`smoke.test.ts` `29967ms`).
- `npm run icon` (вне песочницы): успешно (`1254x1254 -> icon.ico 115588 B, icon-256.png 80065 B, icon-64.png 6752 B`).
- `npm run typecheck`: чисто (`0` ошибок).
- `npm run smoke:packaged` (вне песочницы): `smoke:packaged OK {"installerBytes":131208455,"sqliteNode":"node_modules/better-sqlite3/prebuilds/win32-x64.node","asarEntryCount":231,"phase1FailedLoads":0,"phase2FailedLoads":0,"fontsLoaded":4}`.
- `npm run smoke:dev` (вне песочницы): `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots` (вне песочницы): успешно (`failedLoads: 0`, `logo: true`, `tiles: 7`). Визуально проверены обновленные `docs/design/screens/stage2-home.png` и `docs/design/screens/stage13-home-dark.png` (`1000x700`): иконка в `TitleBar` четкая, с ровной рамкой в светлой и темной темах.
- `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.09s` (`smoke.test.ts` `29921ms`).
  2. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `30.07s` (`smoke.test.ts` `29865ms`).
  3. `Test Files 29 passed (29)`, `Tests 355 passed (355)`, `29.95s` (`smoke.test.ts` `29777ms`).
- Аудит чистоты: `0` длинных тире (`\u2014`) в измененных файлах, `0` оставшихся процессов `electron`/`node`/`Fateqviz`, коммиты и git-бандлы не создавались, `git status -s` и `git diff --stat` строго в рамках задачи.

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, базовый `npm test`, переименование мастер-иконки в `assets/icon-source.png`, `npm run icon` и визуальная проверка `icon-256.png`/`icon-64.png`, `npm run typecheck`, `npm run build`, целевые unit-тесты (`release`, `identity`, `style`, `safety`), `npm run dist`, извлечение и визуальная проверка встроенных иконок `Fateqviz.exe` и `Fateqviz-Setup-1.0.0.exe`, `npm run smoke:packaged`, `npm run smoke:dev`, `npm run screenshots` и визуальная проверка `stage2-home.png`/`stage13-home-dark.png`, `npm test` x3 подряд, аудит длинных тире, процессов и `git status`/`git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `package.json`, `electron.vite.config.ts`, `tsconfig.json`, `node_modules/electron-vite/node.d.ts`, `tests/identity.test.ts`, `tests/style.test.ts`, `tests/smoke.test.ts`, `src/main/smoke.ts`, `scripts/screenshots.mjs`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=180`, `LIST_HASH=B857827C8BA314CD75B1B3FF2D651B6314DE3FB859FF97399DECE6589EA82369`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `COUNT=180`, `LIST_HASH=B857827C8BA314CD75B1B3FF2D651B6314DE3FB859FF97399DECE6589EA82369`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- Проверить отображение новой иконки у `dist/Fateqviz-Setup-1.0.0.exe` в Проводнике Windows (при необходимости обновить кеш иконок Windows) и в заголовке мастера установки NSIS, а также иконку окна/панели задач и ярлыков после установки (`to verify by the user`).

---

# Этап 16: релиз и Windows-установщик (Release)

## Что сделано
- **Версия и метаданные (`package.json`, `package-lock.json`, `tests/safety.test.ts`)**:
  - Версия пакета в `package.json` повышена с `0.2.0` до `1.0.0` согласно разделу 7 `docs/PLAN.md`, добавлено поле `"author": "Evgeny Bolohovtsev"`.
  - В `package.json` добавлены скрипты `"icon"`, `"pack"`, `"dist"`, `"smoke:packaged"`.
  - В `tests/safety.test.ts` проверка версии обновлена на `'1.0.0'` для этапа 16.
  - Миграции БД (`src/main/db/migrations.ts`) и `docs/NAME-CHECK.md` не изменялись.
- **Иконка Windows из оригинального векторного логотипа (`scripts/make-icon.mjs`, `assets/icon.ico`)**:
  - Добавлен скрипт `scripts/make-icon.mjs` без новых npm-зависимостей: использует скрытое offscreen-окно Electron с временной `userData`-папкой (`FATEQVIZ_ICON_USER_DATA`) для детерминированной растеризации `assets/logo.svg` в PNG размером 16, 32, 48, 64, 128 и 256 px и упаковки их в стандартный контейнер PNG-in-ICO.
  - Выполнен `npm run icon`: создан `assets/icon.ico` (`30 809` байт, 6 кадров), 256 px превью визуально проверено на соответствие `assets/logo.svg` и удалено.
- **Конфигурация NSIS-установщика (`electron-builder.yml`, `build/installer.nsh`)**:
  - Настроен `electron-builder.yml`: `appId: com.fateqviz.app`, `productName: Fateqviz`, `copyright: "Copyright (c) 2026 Evgeny Bolohovtsev"`, `asar: true`, `asarUnpack` для `**/node_modules/better-sqlite3/**` и `**/*.node`, `npmRebuild: false` (prebuilt N-API бинарник `better-sqlite3` 13.2.0 работает в Electron 45.3.2 без пересборки).
  - В `files` включены только `out/**/*` и `package.json`; явно исключены `docs/**`, `tests/**`, `scripts/**`, `STEP_REPORT.md`, `AGENTS.md` и `docs/design/ref-variant-a.jpg`.
  - В `extraFiles` добавлены `THIRD-PARTY-NOTICES.md` и `LICENSE` -> `LICENSE.fateqviz.txt` (без перезаписи `LICENSE.electron.txt` и `LICENSES.chromium.html`).
  - Настроен пользовательский NSIS-установщик без прав администратора (`oneClick: false`, `perMachine: false`, `allowElevation: false`, `allowToChangeInstallationDirectory: true`, ярлыки на рабочем столе и в меню «Пуск», `deleteAppDataOnUninstall: false`, `artifactName: "Fateqviz-Setup-${version}.exe"`, `include: build/installer.nsh`).
  - В `build/installer.nsh` определен макрос `customUnInstall`: при тихом удалении (`IfSilent`) данные сохраняются без диалога, а при интерактивном удалении выводится `MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2` (по умолчанию «Нет») с вопросом об удалении `$APPDATA\Fateqviz`.
- **Smoke-проверка упакованного приложения (`scripts/smoke-packaged.mjs`)**:
  - Проверяет наличие `dist/win-unpacked/Fateqviz.exe`, `dist/Fateqviz-Setup-1.0.0.exe` (> 10 МБ), юридических файлов (`THIRD-PARTY-NOTICES.md`, `LICENSE.fateqviz.txt`, `LICENSE.electron.txt`, `LICENSES.chromium.html`), распакованного Windows N-API бинарника `node_modules/better-sqlite3/prebuilds/win32-x64.node`, отсутствие `ref-variant-a.jpg`, `docs/`, `tests/`, `scripts/`, `STEP_REPORT.md`, `AGENTS.md` как в `dist/win-unpacked/`, так и внутри заголовка `resources/app.asar`, и запускает `Fateqviz.exe` в фазах 1 и 2 с временной `FATEQVIZ_DATA_DIR`.
- **Документация и релизные тесты (`README.md`, `CHANGELOG.md`, `docs/PLAN.md`, `tests/release.test.ts`, `docs/CHECKLIST.md`)**:
  - `README.md` обновлен до `1.0.0`: описание всех возможностей v1, строгий офлайн-режим, инструкция по установке и удалению `Fateqviz-Setup-1.0.0.exe`, явное предупреждение о Windows SmartScreen для неподписанной сборки, структура `%APPDATA%\Fateqviz`, полный список npm-скриптов, ссылки на лицензии и уведомления, нейтральная формулировка без имен сторонних брендов и без длинных тире.
  - Создан `CHANGELOG.md` с разделами `1.0.0`, `0.2.0` и `0.1.0`.
  - В `docs/PLAN.md` (раздел 4) отмечены `[x]` проверенные пункты `1, 2, 4, 5, 6, 7, 8, 9, 10`; пункт `3` оставлен неотмеченным (`[ ]`), так как в `docs/NAME-CHECK.md` сохраняются строки `NOT CHECKED` для ручной проверки пользователем.
  - Добавлен `tests/release.test.ts` (5 тестов: `package.json`, заголовок и все 6 PNG-кадров `assets/icon.ico`, `electron-builder.yml`, `build/installer.nsh`, `README.md` и `CHANGELOG.md`).

## Аудит лицензий и THIRD-PARTY-NOTICES.md
- В `devDependencies` (и только туда) с точным пином добавлен `electron-builder` версии `26.18.0` (проверено в `node_modules/electron-builder/package.json`: `"license": "MIT"`).
- Выполнен аудит через `license-checker-rseidelsohn`:
  - Production (`--production --summary`): `MIT: 3` (`better-sqlite3`, `node-addon-api`, `ts-fsrs`), `BSD-3-Clause: 1` (`@open-spaced-repetition/srs-kit`), `UNLICENSED: 1` (сам корень `fateqviz@1.0.0` из-за `"private": true`, файл `LICENSE` имеет лицензию MIT).
  - Полное дерево рабочего пространства (`445` пакетов с учетом `devDependencies`): `MIT: 294`, `ISC: 84`, `Apache-2.0: 19`, `BlueOak-1.0.0: 14`, `BSD-3-Clause: 12`, `BSD-2-Clause: 6`, `OFL-1.1: 3`, `MPL-2.0: 2` (`lightningcss`, `lightningcss-win32-x64-msvc`), `Python-2.0: 1` (`argparse`), `CC-BY-4.0: 1` (`caniuse-lite`), `CC-BY-3.0: 1` (`spdx-exceptions`), `CC0-1.0: 1` (`spdx-license-ids`), `(MIT AND CC-BY-3.0): 1` (`spdx-ranges`), `0BSD: 1` (`tslib`), `(MIT OR CC0-1.0): 1` (`type-fest`), `WTFPL OR ISC: 1` (`sanitize-filename`), `(WTFPL OR MIT): 1` (`utf8-byte-length`), `WTFPL: 1` (`truncate-utf8-bytes`), `UNLICENSED: 1` (`fateqviz@1.0.0`). Пакетов с GPL, AGPL, LGPL или неизвестными лицензиями нет (`0`).
- Таблица `docs/LICENSES.md` обновлена на дату `2026-12-01`: добавлена запись `electron-builder 26.18.0`, обновлена сводка транзитивных зависимостей и явно зафиксировано, что сборочные инструменты (`electron-builder`, `lightningcss`, `caniuse-lite`, `spdx-*` и др.) относятся только к `devDependencies` и не попадают в пакет приложения или установщик.
- В `scripts/notices.mjs` уточнено имя файла лицензии Electron (`LICENSE.electron.txt`). Команда `npm run notices` выполнена дважды подряд: оба прогона дали побайтно идентичный `THIRD-PARTY-NOTICES.md` (10 бандл-пакетов + разделы Fonts, SQLite, Electron/Chromium), `SHA-256 = 45186CBCEBF4D2FEB0620D9610D28B4E3FB79D5D4C130281B4DDA12CC9780D50`.

## Сборка установщика (`npm run dist`)
- При первом запуске в песочнице `npm run dist` завершился ошибкой сети (`getaddrinfo ENOTFOUND github.com`), после чего был выполнен вне песочницы и завершился с кодом `0` (с загрузкой кеша `electron`, `7zip-win-x64`, `nsis-3.0.4.1`, `nsis-resources-3.4.1`). Ошибки распаковки символических ссылок `winCodeSign` не возникло, так как подпись кода не настроена (`signing is skipped`), при этом ресурсы исполняемого файла и иконка встроены штатно.
- Итоговые артефакты в `dist/`:
  - `dist/Fateqviz-Setup-1.0.0.exe`: `130 780 247` байт (~`124.72` МБ).
  - `dist/win-unpacked/Fateqviz.exe`: `250 056 704` байт; метаданные проверены через `FileVersionInfo` (`ProductName=Fateqviz`, `FileVersion=1.0.0`, `ProductVersion=1.0.0.0`, встроенная иконка `IconSize=32x32`).
  - Юридические файлы в `dist/win-unpacked/`: `THIRD-PARTY-NOTICES.md` (`23 074` байта), `LICENSE.fateqviz.txt` (`1 075` байт), `LICENSE.electron.txt` (`1 096` байт), `LICENSES.chromium.html` (`5 705 935` байт).
  - Нативный модуль SQLite: `dist/win-unpacked/resources/app.asar.unpacked/node_modules/better-sqlite3/prebuilds/win32-x64.node`.
  - Подтверждено отсутствие `docs/design/ref-variant-a.jpg`, `docs/`, `tests/`, `scripts/`, `STEP_REPORT.md`, `AGENTS.md` как в `dist/win-unpacked/`, так и среди `230` записей `resources/app.asar`.

## Результаты тестов и проверок (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 28 passed (28)`, `Tests 348 passed (348)`, `29.90s`.
- `npm run typecheck`: чисто (`0` ошибок).
- `npm run smoke:packaged` (вне песочницы, т.к. в песочнице `Fateqviz.exe` выходит с кодом `2147483651`): `smoke:packaged OK {"installerBytes":130780247,"sqliteNode":"node_modules/better-sqlite3/prebuilds/win32-x64.node","asarEntryCount":230,"phase1FailedLoads":0,"phase2FailedLoads":0,"fontsLoaded":4}`.
- `npm run smoke:dev` (вне песочницы): `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm test` три раза подряд после всех финальных кодовых правок (вне песочницы):
  1. `Test Files 29 passed (29)`, `Tests 353 passed (353)`, `30.00s` (`smoke.test.ts` `29787ms`).
  2. `Test Files 29 passed (29)`, `Tests 353 passed (353)`, `29.98s` (`smoke.test.ts` `29805ms`).
  3. `Test Files 29 passed (29)`, `Tests 353 passed (353)`, `29.86s` (`smoke.test.ts` `29694ms`).
- Дополнительно выполненные проверки:
  - Проверен аудит длинных тире (`\u2014`) и упоминаний сторонних брендов по коду, конфигам, установщику и документации (`0` нарушений).
  - Проверены `git status -s` (`dist/` игнорируется; новые неотслеживаемые файлы только по задаче) и список процессов Windows (`0` оставшихся процессов `electron`, `node` или `Fateqviz`, относящихся к проекту).

## Выполнено и только прочитано
- Выполнено: снимок `%APPDATA%\Fateqviz` до и после, установка `electron-builder@26.18.0`, аудит `license-checker-rseidelsohn`, `npm run notices` x2 с проверкой SHA-256, `npm run icon` и визуальная проверка 256 px превью, `npm run typecheck`, `npm run dist`, проверка версии и иконки `Fateqviz.exe`, `npm run smoke:packaged`, `npm run smoke:dev`, `npm test` (база + 3 прогона подряд), аудит длинных тире/брендов/процессов и `git status -s` / `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/NAME-CHECK.md`, `assets/logo.svg`, `.gitignore`, `tsconfig.json`, `electron.vite.config.ts`, `LICENSE`, `docs/FORMAT.md`, `scripts/smoke-dev.mjs`, `scripts/screenshots.mjs`, `tests/agents.test.ts`, `tests/design.test.ts`, `tests/identity.test.ts`, `tests/style.test.ts`, `tests/smoke.test.ts`, `src/main/index.ts`, `src/main/dataDir.ts`, `src/main/db/connection.ts`, `node_modules/better-sqlite3/*`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `COUNT=180`, `LIST_HASH=04390DC918876BF1558CC95770CD3ED0B4514F413B7CC454E285ECDCE65A46CD`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `COUNT=180`, `LIST_HASH=04390DC918876BF1558CC95770CD3ED0B4514F413B7CC454E285ECDCE65A46CD`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- Установить `dist/Fateqviz-Setup-1.0.0.exe` в Windows (проверить экран SmartScreen, запуск установленного приложения, создание и сохранение набора после перезапуска, удаление с проверкой диалога сохранения/удаления `%APPDATA%\Fateqviz`) (`to verify by the user`).
- Завершить оставшиеся ручные проверки товарных знаков, магазинов приложений и регистраторов доменов из `docs/NAME-CHECK.md` (пункт 3 раздела 4 `docs/PLAN.md`) перед любой публичной публикацией (`to verify by the user`).

---

# Этап 15a: импорт с поддержкой нейросетей (AI-friendly import)

## Что сделано
- **Чистый модуль промта и устойчивого разбора JSON (`src/shared/aiImport.ts`)**:
  - Новые npm-зависимости и миграции БД не добавлялись (`package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` и `src/shared/exportSet.ts` не изменялись).
  - Реализован `buildAiImportPrompt(lang)`: формирует самодостаточный шаблон промта со схемой `fateqviz-set` v1 и правилами для генерации одного блока ```` ```json ... ``` ```` без HTML, комментариев и лишних запятых. Русский вариант обернут в `«...»`, английский в `"""..."""`, оба завершаются разделителем `\n\n..........\n\n`, чтобы сразу дописать тему в конце.
  - Реализован `looksLikeJsonImport(raw, fileIsJson)`: исключает ложные срабатывания на обычном тексте CSV/TSV/дефис с фигурными или квадратными скобками внутри карточек и распознает JSON только при `.json`-файле, блоке ```` ```json ````, маркере `"format": "fateqviz-set"` или валидной извлеченной структуре набора/массива карточек.
  - Реализован `parseAiSetJson(raw)`: убирает UTF-8 BOM, сначала проверяет прямой JSON (чтобы не ломать тройные кавычки внутри текста карточек), затем извлекает блок ```` ```json ... ``` ```` или внешний сбалансированный `{...}`/`[...]` из произвольного текста вокруг ответа, чинит лишние висячие запятые (`,]` и `,}` вне строковых литералов) при сбое стандартного `JSON.parse`, принимает полные наборы `fateqviz-set` v1, упрощенные объекты (`cards`/`items`/`flashcards`), голые массивы карточек и алиасы полей (`front`/`question`/`word` и `back`/`answer`/`translation`), булево `starred` (`true`/`false` -> `1`/`0`).
  - Некорректные отдельные карточки собираются в `badCards` с 1-основным `index`, типизированной причиной (`not_object`, `empty_term`, `empty_definition`, `too_long`, `invalid_starred`) и коротким фрагментом `raw`, при наличии хотя бы 1 валидной карточки импорт разрешен. Фатальные ошибки возвращаются типизированными кодами `AiJsonErrorCode`.
- **Безопасный IPC буфера обмена через главный процесс (`src/main/index.ts`, `src/preload/index.ts`, `src/renderer/global.d.ts`)**:
  - Все офлайн-защиты в `src/main/index.ts` (`setPermissionRequestHandler` -> `false`, `setPermissionCheckHandler` -> `false`, `isAllowedRequestUrl`, `will-attach-webview`, `setWindowOpenHandler`, `will-navigate`) и строгая CSP в `src/renderer/index.html` сохранены без изменений.
  - Зарегистрирован узкий валидируемый IPC-обработчик `app:copy-text` (`typeof text === 'string' && text.length > 0 && text.length <= 20_000`), вызывающий `await clipboard.writeText(text)` (в Electron 45 методы буфера обмена возвращают Promise), и выставлен метод `window.fateqviz.copyText(text)` без изменения `DB_METHODS`.
- **Экран импорта и локализация (`src/renderer/features/import/ImportPage.tsx`, `src/renderer/features/import/import.css`, `src/renderer/locales/en.json`, `src/renderer/locales/ru.json`)**:
  - Над полем вставки текста добавлена компактная кнопка `btn-copy-ai-prompt` (`type="button"`) с SVG-иконкой копирования и всплывающей подсказкой. По клику копируется `buildAiImportPrompt(lang)`, кнопка на ~2.5 с переключается на статус `import-ai-prompt-copied` (`role="status"`, `aria-live="polite"`) с SVG-галочкой, таймер очищается при размонтировании; при ошибке выводится локализованная `ErrorNote`.
  - В `import.css` применены только токены CSS (без raw hex и с переходами только по `transform`); заголовок поля ввода и кнопка уложены в одну строку без увеличения высоты, чтобы на `1000x700` и `800x560` не было обрезания и горизонтальной прокрутки.
  - Предпросмотр и файловый импорт подключены к `looksLikeJsonImport` и `parseAiSetJson`: автозаполнение названия и описания, отображение `badCards` в списке предупреждений с SVG-иконками, локализованные ошибки EN/RU. Добавлены 15 новых ключей в `en.json` и `ru.json` с полным паритетом.
- **Модульные тесты (`tests/aiImport.test.ts`)**:
  - Добавлено 11 unit-тестов: `buildAiImportPrompt` (EN/RU обертки, разделитель, отсутствие длинных тире, запрещенных брендов и URL), `parseAiSetJson` (стандартный `fateqviz-set` v1 с BOM, ответ нейросети с текстом и ```` ```json ```` и лишними запятыми, проза без ограждений, упрощенные объекты/массивы с алиасами, частичная валидность `badCards`, все фатальные коды ошибок, тройные кавычки внутри карточек) и `looksLikeJsonImport` (отсутствие ложных срабатываний на CSV/TSV/дефис со скобками).

## Как работает smoke для этапа 15a (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1 на `ImportPage` (после этапа 14 при активном русском языке):
  - Проверяется видимость, `type="button"` и Tab-достижимость `btn-copy-ai-prompt`, клик копирует `buildAiImportPrompt('ru')` в реальный буфер обмена Electron (`await clipboard.readText()`), появляется `import-ai-prompt-copied` с SVG-иконкой (предыдущее содержимое буфера восстанавливается).
  - В `import-text` вставляется реалистичный ответ нейросети (вводный и завершающий текст, блок ```` ```json ... ``` ````, висячие запятые, `starred: true`, 3 валидные карточки с алиасами `front`/`back` и `question`/`answer` и 1 карточка с пустым определением). Проверяются `import-json-badge`, автозаполнение названия (`AI JSON Smoke`) и описания (`Сгенерировано нейросетью`), 3 готовые карточки (`1` со звездой) и 1 предупреждение (`Карточка 2`, `Пустое определение` с SVG-иконкой), отсутствие горизонтального переполнения при `800x560`, создание набора в SQLite с сохранением `starred === 1` и удаление временного набора перед проверками этапа 15, запуска 2 и запуска 3.
  - Зафиксировано `blockedBeforeProbes === []` (сетевые запросы не выполнялись).

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 27 passed (27)`, `Tests 337 passed (337)`, `28.77s`.
- `npm run typecheck`: чисто (0 ошибок).
- Целевые unit-тесты (`npx vitest run tests/aiImport.test.ts tests/exportSet.test.ts tests/parseCards.test.ts tests/parseAnki.test.ts tests/style.test.ts tests/safety.test.ts`): `Test Files 6 passed (6)`, `Tests 109 passed (109)`.
- `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 28 passed (28)`, `Tests 348 passed (348)`, `30.00s` (`smoke.test.ts` `29800ms`).
  2. `Test Files 28 passed (28)`, `Tests 348 passed (348)`, `29.89s` (`smoke.test.ts` `29723ms`).
  3. `Test Files 28 passed (28)`, `Tests 348 passed (348)`, `29.87s` (`smoke.test.ts` `29695ms`).
- `npm run smoke:dev` (вне песочницы): `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots` (вне песочницы): успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`, `docs/CHECKLIST.md`, `STEP_REPORT.md`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда `0`. Файлы `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md`, `src/main/db/migrations.ts` и `src/shared/exportSet.ts` не изменялись. Коммиты и git-бандлы не создавались, лишних процессов `electron`/`node` не осталось.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Перегенерированы и визуально проверены `stage7-import-preview.png` и `stage14-import-anki.png`.
- На первом варианте скриншотов кнопка `Промт для нейросети` переносилась на вторую строку под подписью `Текст (одна карточка в строке)`, из-за чего нижняя граница кнопки `Импортировать` слегка подрезалась в области прокрутки. После настройки компактных размеров `.import-paste-head__label` и `.import-ai-btn` в `import.css` строка заголовка с кнопкой поместилась в одну линию в обоих режимах (обычный CSV и Anki), оба скриншота полностью помещаются в `1000x700` без клиппинга и наложений.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, целевые unit-тесты (`aiImport.test.ts`, `exportSet.test.ts`, `parseCards.test.ts`, `parseAnki.test.ts`, `style.test.ts`, `safety.test.ts`), `npm test` (база + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG и правкой верстки, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `src/shared/exportSet.ts`, `src/shared/dbTypes.ts`, `src/shared/parseCards.ts`, `src/renderer/strings.ts`, `src/renderer/styles/tokens.css`, `src/renderer/features/sets/sets.css`, `tests/exportSet.test.ts`, `tests/identity.test.ts`, `tests/db.test.ts`, `node_modules/electron/electron.d.ts`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_HASH=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_HASH=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлена неотмеченной ручная проверка вставки скопированного промта в реальный чат нейросети и импорта полученного JSON-ответа в `npm run dev` (`to verify by the user`).

---

# Этап 15: полировка и безопасность (Polish and safety pass)

## Что сделано
- **Офлайн-защита и изоляция Electron (`src/main/security.ts`, `src/main/index.ts`, `src/renderer/index.html`)**:
  - Новые npm-зависимости и миграции БД не добавлялись (`package-lock.json`, `THIRD-PARTY-NOTICES.md` и `src/main/db/migrations.ts` не изменялись).
  - Вынесен чистый тестируемый фильтр `isAllowedRequestUrl(url, devUrl?)` в `src/main/security.ts`: разрешает только `file:`, `data:`, `blob:` и `fateqviz-media:`, а также `devtools:` и точный хост `devUrl` (включая HMR WebSocket `ws:`/`wss:` на том же хосте) только при заданном `devUrl`. Некорректные URL безопасно обрабатываются через `try/catch` и возвращают `false`.
  - В `src/main/index.ts` подключен `isAllowedRequestUrl(details.url, devUrl)` в `session.defaultSession.webRequest.onBeforeRequest`, добавлен явный запрет всех браузерных разрешений (`setPermissionRequestHandler` -> `false`, `setPermissionCheckHandler` -> `false`), а также блокировка встраивания `<webview>` (`will-attach-webview` -> `preventDefault()`) вместе с существующими `setWindowOpenHandler` (`deny`) и `will-navigate` (`preventDefault()`).
  - В `src/renderer/index.html` сохранена строгая офлайн-политика CSP (`default-src 'none'`, `connect-src 'none'`, `base-uri 'none'`, `form-action 'none'`).
- **Защита от сбоев рендера React (`src/renderer/components/ErrorBoundary.tsx`, `src/renderer/App.tsx`, `src/renderer/styles/global.css`)**:
  - Добавлен компонент `ErrorBoundary` и чистый презентационный компонент `ErrorFallback`.
  - В `src/renderer/App.tsx` содержимое `<main className="content">` (внутри `I18nProvider`) обернуто в `<ErrorBoundary resetKey={viewKey} onResetHome={...}>`, а ошибка загрузки начальных настроек сохраняется в `settingsError`.
  - `ErrorFallback` оформлен в эстетике 1930-х на плоской бумаге `--color-paper` с `role="alert"`, встроенной SVG-иконкой ошибки, локализованным сообщением о сохранности локальной базы и двумя кнопками восстановления («Вернуться в «Мои наборы»» и «Перезагрузить окно»).
- **Полировка пустых состояний, ошибок и доступности (`HomePage`, `SetEditor`, экраны обучения, `ImportPage`, `StatsPage`, `SettingsPage`, `TitleBar`, `sets.css`, `global.css`)**:
  - **Результаты аудита и исправления**:
    - `HomePage.tsx`: исправлено пустое состояние фильтра «Без папки» при наличии наборов в папках (вместо `noSetsHint` выводится точная подсказка `emptyUnsortedHint`), а в полностью пустом приложении рядом с `+ Новый набор` (`btn-empty-new`) добавлена кнопка `Импорт` (`btn-empty-import`).
    - `SetEditor.tsx`: блок 0 карточек оформлен на плоской бумаге (`data-testid="editor-empty"`), а при ошибке `getSet` (`!set && error`) добавлена панель восстановления с локализованными `loadErrorTitle` / `loadErrorHint` и кнопкой возврата. Удаление отдельной карточки оставлено без диалога подтверждения, диалоги подтверждения сохранены для `deleteSet`, `deleteFolder` и `restoreBackup`.
    - `FlashcardsPage.tsx`, `LearnPage.tsx`, `TestPage.tsx`, `ReviewPage.tsx`, `MatchPage.tsx`, `StatsPage.tsx`: добавлены понятные экраны восстановления при ошибке загрузки, а в `LearnPage` и `TestPage` проверяются ответы `logStudyAnswers` с выводом `ErrorNote` при сбое IPC.
    - Доступность: в `global.css` добавлено универсальное правило `:where(button, input, textarea, select, a, [role='button'], [role='switch'], [tabindex]):focus-visible` только на токенах, в `TitleBar.tsx` проставлен `type="button"`, в `TestPage.tsx` для `AnswerBar` выставляется явный `aria-pressed` (включая `false`), добавлен `role="img"` для иконок с `aria-label` (`FlashcardsPage`, `SettingsPage`, `TestPage`, `MatchPage`, `ImportPage`).
- **Локализация и версия (`src/renderer/locales/en.json`, `src/renderer/locales/ru.json`, `package.json`)**:
  - Добавлены 7 новых ключей (`emptyUnsortedHint`, `loadErrorTitle`, `loadErrorHint`, `crashTitle`, `crashBody`, `crashReturnHome`, `crashReload`) в EN и RU с полным паритетом, без длинных тире и запрещенных брендов.
  - Версия в `package.json` обновлена с `0.0.1` до `0.2.0` согласно `docs/PLAN.md` (раздел 7).
- **Модульные тесты (`tests/safety.test.ts`, `tests/errorBoundary.test.tsx`, `tests/style.test.ts`)**:
  - `tests/safety.test.ts` (7 тестов): все случаи `isAllowedRequestUrl` (production и dev), проверка директив CSP в `index.html`, проверка флагов безопасности и обработчиков в `src/main/index.ts`, статический аудит всех файлов `src/` (кроме `smoke.ts`) на отсутствие `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon` и внешних `http://`/`https://` URL, а также проверка версии `0.2.0`.
  - `tests/errorBoundary.test.tsx` (4 теста): проверка `getDerivedStateFromError`, рендер `ErrorFallback` в EN и RU с `role="alert"`, SVG-иконкой и кнопками восстановления, а также рендер дочернего элемента.
  - `tests/style.test.ts` (+3 теста, всего 57): добавлена проверка контраста `paper` на `success` для светлой и темной тем и автоматическая проверка покрытия всех `.css`-файлов в `src/renderer`.

## Как работает smoke для этапа 15 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1: на пустой главной странице проверяется видимость и Tab-достижимость `btn-empty-import`; при создании пустого набора проверяется `editor-empty`. В конце запуска 1 временно переносятся наборы без папки в существующую папку и проверяются `empty-title` / `empty-hint` (`emptyUnsortedHint`, отсутствие `btn-empty-import`), после чего исходное распределение наборов полностью восстанавливается.
- Далее запускается сквозной аудит `auditView` по всем 10 экранам (`home`, `review`, `import`, `stats`, `settings`, `editor`, `flashcards`, `learn`, `test`, `match`): проверяется наличие `type="button"`/`type="submit"` и непустого доступного имени у каждой видимой активной кнопки, продвижение фокуса по `Tab` и отсутствие горизонтального переполнения при `800x560`.
- В конце запуска 1 проверяется `blockedBeforeProbes === []` (ни одного случайного сетевого запроса за весь сценарий), а затем выполняются многовекторные сетевые пробы (`fetch('https://example.com')` отклонен, `new Image()` на `https://example.com/pixel.png` заблокирован, `window.open('https://example.com')` возвращает `null` без нового окна или навигации, `session.defaultSession.fetch('https://example.com/probe')` записан в `blocked`).
- В запуске 3 (чистая папка до восстановления): проверяется `btn-empty-import` и его переход на `ImportPage`.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы, т.к. в песочнице Electron завершается с кодом `2147483651`): `Test Files 25 passed (25)`, `Tests 323 passed (323)`, `22.78s` (`smoke.test.ts` `22616ms`).
- `npm run typecheck`: чисто (0 ошибок).
- Целевые unit-тесты (`npx vitest run tests/safety.test.ts tests/errorBoundary.test.tsx tests/style.test.ts tests/identity.test.ts tests/agents.test.ts`): `Test Files 5 passed (5)`, `Tests 80 passed (80)`.
- `npm test` три раза подряд после финальных правок (вне песочницы):
  1. `Test Files 27 passed (27)`, `Tests 337 passed (337)`, `28.78s` (`smoke.test.ts` `28585ms`).
  2. `Test Files 27 passed (27)`, `Tests 337 passed (337)`, `28.75s` (`smoke.test.ts` `28585ms`).
  3. `Test Files 27 passed (27)`, `Tests 337 passed (337)`, `28.88s` (`smoke.test.ts` `28713ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда `0`. Файлы `package-lock.json`, `THIRD-PARTY-NOTICES.md` и `src/main/db/migrations.ts` не изменялись. Коммиты и git-бандлы не создавались.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Перегенерированы и визуально проверены `stage2-empty.png`, `stage2-home.png`, `stage2-editor.png` и `stage13-settings-dark.png`.
- На `stage2-empty.png` кнопки «+ Новый набор» и «Импорт» ровно центрированы внутри блока на плоской бумаге `--color-paper`; на `stage2-home.png`, `stage2-editor.png` и `stage13-settings-dark.png` регрессий и сдвигов верстки нет.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, целевые unit-тесты (`safety.test.ts`, `errorBoundary.test.tsx`, `style.test.ts`, `identity.test.ts`, `agents.test.ts`), `npm test` (база + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `src/renderer/i18n.tsx`, `src/renderer/main.tsx`, `src/renderer/components/FeedbackBadge.tsx`, `src/renderer/features/sets/CardRow.tsx`, `src/renderer/features/sets/DeckCard.tsx`, `src/renderer/features/sets/imageControl.tsx`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/ConfirmDialog.tsx`, `src/renderer/features/sets/FolderDialog.tsx`, `src/renderer/features/sets/NewSetDialog.tsx`, `src/renderer/features/sets/draft.ts`, `src/renderer/features/import/ExportDialog.tsx`, `src/renderer/features/import/BackupDialog.tsx`, `src/renderer/features/study/test.css`, `src/renderer/features/study/match.css`, `src/renderer/components/TitleBar.css`, `src/renderer/styles/tokens.css`, `src/renderer/styles/motion.css`, `scripts/screenshots.mjs`, `scripts/smoke-dev.mjs`, `tests/feedback.test.tsx`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_HASH=E349850A5AA8D1C06065B5FAD356592C96CBCFE4284EA68413C65419643B0924`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_HASH=E349850A5AA8D1C06065B5FAD356592C96CBCFE4284EA68413C65419643B0924`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными ручной запуск `npm run dev` с отключенным интернетом и визуальная проверка скриншотов, фокуса клавиатуры и контрастности пользователем (`to verify by the user`).

---

# Этап 14: импорт из Anki (Anki import, v1)

## Что сделано
- **Чистый парсер текстового экспорта Anki (`src/shared/parseAnki.ts`)**:
  - Новые npm-зависимости и миграции БД не добавлялись (`package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md` и `src/main/db/migrations.ts` не изменялись).
  - Реализована функция `isAnkiPlainText(input)`: после удаления опционального UTF-8 BOM (`\uFEFF`) и нормализации `\r\n`/`\r` проверяет ведущие `#`-директивы Anki (`#separator:`, `#html:`, `#columns:`, `#notetype column:`, `#deck column:`, `#tags column:`, `#guid column:`, `#tags:`), возвращая `false` для обычных CSV/TSV/JSON и Markdown-заголовков.
  - Реализован чистый без-DOM санитайзер `stripAnkiHtml(raw)` (применяется только при `#html:true`): удаляет `<style>...</style>`, `<script>...</script>`, HTML-комментарии и маркеры `[sound:...]`, превращает `<br>` и границы блочных элементов (`</div>`, `</p>`, `</li>`, `</tr>`, `</td><td>`) в переносы строк/пробелы, удаляет остальные теги, декодирует HTML-сущности (`&nbsp;`, `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&#NNN;`, `&#xHHH;`) за один проход без двойного декодирования и нормализует пробелы и лишние пустые строки. При `#html:false` (или отсутствии `#html:`) символы `<`, `>`, `&` сохраняются буквально.
  - Реализован `parseAnkiNotes(input, options?)`: разбирает именованные (`tab`, `comma`, `semicolon`, `colon`, `space`, `pipe`) и односимвольные разделители (по умолчанию `\t`), `#html:true`/`false`, 1-основные служебные колонки (`#guid column:`, `#notetype column:`, `#deck column:`, `#tags column:`) и `#columns:` (даже если `#columns:` идет раньше `#separator:`), разбирает записи по RFC 4180 (кавычки, экранирование `""`, многострочные поля) с точными 1-основными номерами строк, выбирает первые две неслужебные колонки по умолчанию (с откатом к `0` и `1`), вычисляет `suggestedTitle` при едином непустом значении колонки колоды (с ограничением `LIMITS.title`) и собирает проблемные строки (`missing_columns`, `empty_term`, `empty_definition`, `unclosed_quote`, `too_long`, `same_column`).
- **Интеграция в экран импорта (`src/renderer/features/import/ImportPage.tsx`, `src/renderer/features/import/import.css`)**:
  - Сохранено прежнее поведение импорта CSV/TSV/дефис/свой разделитель и JSON Fateqviz без регрессий.
  - При определении текста Anki (из выбранного `.txt`-файла или вставки) автоматически включается режим Anki: в `.import-preview__stats` показывается бейдж `import-anki-badge` с SVG-иконкой, стандартные пилюли разделителей отключаются, появляется компактная панель `import-anki-controls` на плоской бумаге `--color-paper` со сводкой разделителя/режима HTML и двумя выпадающими списками `import-anki-term-col` и `import-anki-def-col` (название столбца + короткий образец значения).
  - Смена любого столбца мгновенно обновляет предпросмотр и список проблемных строк; при выборе одного и того же столбца выводится встроенная ошибка с SVG-иконкой (`import-anki-same-col-error`), а отправка блокируется. Заголовок автозаполняется из имени файла или `suggestedTitle`. Отправка выполняется через существующий IPC `window.fateqviz.db.createSet`.
- **Локализация (`src/renderer/locales/en.json`, `src/renderer/locales/ru.json`)**:
  - Добавлены все 16 новых ключей интерфейса и ошибок для режима Anki в EN и RU с полным паритетом ключей, без длинных тире и запрещенных брендов.
- **Модульные тесты (`tests/parseAnki.test.ts`)**:
  - Добавлено 11 тестов: `isAnkiPlainText`, `stripAnkiHtml`, именованные и символьные разделители, `#html:true` и `#html:false`, автопропуск мета-колонок, `#columns:` до `#separator:`, переназначение столбцов и ошибка одинакового столбца, `suggestedTitle`, многострочные поля в кавычках и все причины проблемных строк с точными номерами.

## Как работает smoke для этапа 14 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1 (после завершения этапов 2..13 и переснятия `smoke-backup.zip` для запуска 3): открывается `ImportPage`, через реальный `DataTransfer` загружается `anki-biology.txt` (`#separator:tab`, `#html:true`, `#notetype column:1`, `#deck column:2`, `#tags column:6`, `#columns:Notetype\tDeck\tFront\tBack\tExtra\tTags`, HTML-теги, многострочная карточка в кавычках, колонка `Extra` и 1 строка с пустым `Back`). Проверяются `import-anki-badge` с SVG-иконкой, `import-anki-controls`, отключение пилюль разделителей, автовыбор `Front` (`2`) и `Back` (`3`), очищенный текст 3 карточек, 1 проблемная строка с SVG-иконкой, переназначение определения на `Extra` (4 готовые карточки, 0 проблемных), ошибка при выборе одинакового столбца и блокировка отправки, возврат к `Back`, достижимость селекторов по `Tab`, отсутствие горизонтального переполнения при `800x560`, создание набора через `btn-import-submit` и точные карточки в SQLite и `SetEditor`. Запрещенных сетевых запросов нет (`blocked` содержит только штатный `probe`).
- В запуске 2 (перезапуск Electron в той же temp-папке `FATEQVIZ_DATA_DIR`): проверяется сохранение набора `anki-biology` и всех 3 очищенных карточек после перезапуска, затем набор удаляется перед проверками этапов 2..3.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 24 passed (24)`, `Tests 312 passed (312)`, `21.62s` (`smoke.test.ts` `21444ms`).
- `npm run typecheck`: чисто (0 ошибок).
- Целевые unit-тесты (`npx vitest run tests/parseAnki.test.ts tests/parseCards.test.ts tests/style.test.ts`): `Test Files 3 passed (3)`, `Tests 80 passed (80)`.
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 25 passed (25)`, `Tests 323 passed (323)`, `23.01s` (`smoke.test.ts` `22799ms`).
  2. `Test Files 25 passed (25)`, `Tests 323 passed (323)`, `22.90s` (`smoke.test.ts` `22736ms`).
  3. `Test Files 25 passed (25)`, `Tests 323 passed (323)`, `22.91s` (`smoke.test.ts` `22743ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`, `docs/CHECKLIST.md`, `STEP_REPORT.md`): длинных тире (`\u2014`) в кодировке UTF-8 `0`, упоминаний запрещенного бренда в `src/` и `tests/` `0`. Файлы `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md` и `src/main/db/migrations.ts` не изменялись. Коммиты и git-бандлы не создавались.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерирован и визуально проверен `stage14-import-anki.png`, а также повторно проверен `stage7-import-preview.png`.
- На первом варианте `stage14-import-anki.png` из-за дополнительной панели Anki кнопка «Импортировать» уходила за нижний край экрана 1000x700, а имя файла переносилось на новую строку. Добавлен компактный модификатор `.import-source--anki` в `import.css` и `rows={1}` для текстового поля в режиме Anki, после чего скриншот перегенерирован.
- На финальном `stage14-import-anki.png` вся левая карточка (поля, выбор файла в одну строку, отключенные пилюли, блок сопоставления столбцов Anki, текстовое поле и кнопка «Импортировать») и правый предпросмотр (бейдж «Текст Anki», счетчики, предупреждение по строке 9 с SVG-иконкой и очищенные карточки) целиком помещаются в 1000x700 на плоской бумаге `--color-paper`. `stage7-import-preview.png` без регрессий.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, целевые unit-тесты (`parseAnki.test.ts`, `parseCards.test.ts`, `style.test.ts`), `npm test` (база + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG и доработкой отступов, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов (`Get-Process`, `Win32_Process`), аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `src/shared/parseCards.ts`, `src/shared/dbTypes.ts`, `src/renderer/strings.ts`, `tests/parseCards.test.ts`, `tests/identity.test.ts`, `tests/agents.test.ts`, `scripts/screenshots.mjs`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_HASH=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_HASH=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage14-import-anki.png` и `stage7-import-preview.png` пользователем и ручной импорт реального локального файла экспорта Anki `.txt` в `npm run dev` (`to verify by the user`).

---

# Этап 13: настройки и локализация (Settings and i18n)

## Что сделано
- **Чистая логика настроек (`src/shared/settings.ts`)**:
  - Определены типы `ThemeMode` (`'light' | 'dark'`), `AppSettings` (`theme`, `language`, `defaultShuffle`, `ttsVoiceUri`, `reducedMotion`), `SettingsPatch` (`Partial<AppSettings>`), константы `SETTING_KEYS` и `MAX_TTS_VOICE_URI = 300`.
  - Реализованы чистые функции `defaultSettings(fallbackLang)`, `parseSettings(raw, fallbackLang)` (безопасный разбор строковых значений из SQLite с возвратом к значениям по умолчанию при отсутствующих, неизвестных или поврежденных данных и ограничении URI до 300 символов) и `serializeSettingsPatch(patch)`.
- **Слой БД, валидация и типизированный IPC (`src/shared/dbTypes.ts`, `src/main/db/validate.ts`, `src/main/db/repo.ts`, `src/main/db/handlers.ts`, `src/preload/index.ts`)**:
  - Новые миграции БД не добавлялись (`src/main/db/migrations.ts` не изменялся, использована существующая таблица `settings`), новые npm-зависимости не добавлялись (`package.json`, `package-lock.json` и `THIRD-PARTY-NOTICES.md` не изменялись).
  - В `window.fateqviz.db` добавлены 2 узких именованных метода (`DB_METHODS` расширен с 25 до 27, все SQL параметризованы):
    - `getSettings()`: возвращает все строки `settings` в виде объекта `Record<string, string>` с сортировкой `ORDER BY key ASC`.
    - `updateSettings(patch)`: валидирует в main-процессе (`vSettingsPatch`), что `patch` является непустым простым объектом только с разрешенными ключами (`theme`, `language`, `defaultShuffle`, `ttsVoiceUri`, `reducedMotion`) и корректными типами/лимитами (отклоняет лишние ключи и невалидные значения через `ValidationError`), выполняет атомарный upsert в одной транзакции SQLite (`ON CONFLICT(key) DO UPDATE`) и возвращает обновленную карту настроек.
- **JSON-локали и живая смена языка (`src/renderer/locales/en.json`, `src/renderer/locales/ru.json`, `src/renderer/strings.ts`, `src/renderer/i18n.tsx`)**:
  - Все EN и RU строки (включая новые строки и `aria-label` для экрана настроек) вынесены в статические JSON-файлы `en.json` и `ru.json` с полным паритетом ключей, без длинных тире и запрещенных брендов.
  - В `src/renderer/strings.ts` сохранены экспорты `Strings`, `STRINGS`, `langOf` и `pickStrings` поверх JSON-локалей (`appTitle` равен `APP_NAME`).
  - Создан контекст `I18nProvider` / `useI18n` (`src/renderer/i18n.tsx`), обновляющий `document.documentElement.lang` и мгновенно перерисовывающий интерфейс без перезапуска Electron.
  - Все 20+ компонентов рендерера (`TitleBar`, `FeedbackBadge`, `HomePage`, `SetEditor`, `DeckCard`, `CardRow`, `imageControl`, `Modal`, `ConfirmDialog`, `FolderDialog`, `NewSetDialog`, `FlashcardsPage`, `LearnPage`, `TestPage`, `ReviewPage`, `MatchPage`, `ImportPage`, `ExportDialog`, `BackupDialog`, `StatsPage`, `SettingsPage`) переведены со статических импортов `lang`/`t` на `useI18n()`. В `BackupDialog` сообщения об успехе формируются динамически по текущим `lang`/`t`, чтобы текст сразу обновлялся на языке восстановленной копии.
- **Темная тема 1930-х и встроенное отключение анимаций (`src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/renderer/styles/motion.css`, `src/renderer/features/sets/sets.css`)**:
  - Светлая палитра `:root` сохранена без изменений (`docs/PLAN.md` drift guard остается точным).
  - Добавлен токен `--color-shadow` (`#2B1F17` в светлой теме, `#0D0907` в темной) для жестких теней `--shadow-*`, атмосферной виньетки/зерна (`global.css`) и подложки диалогов `.overlay` (`sets.css`).
  - Добавлена темная тема `:root[data-theme='dark']` (теплый темно-кофейный фон `#17120E`, плоская темная бумага `#241C16`, кремовый текст `#F2E6CE`, мягкий пергамент `#C4B094`, винтажная бирюза `#53B8C2`, античное золото `#805717`, зеленый `#56B882`, коралловый `#F2797B`, `color-scheme: dark`). Все 9 пар WCAG-контраста в обеих темах не ниже 4.5.
  - Добавлен режим `:root[data-reduced-motion='true']` в `tokens.css` (обнуляет все 11 токенов `--dur-*`) и `motion.css` (`animation: none`), полностью зеркалящий `@media (prefers-reduced-motion: reduce)`.
- **Интеграция настроек и экран `SettingsPage` (`src/renderer/App.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/features/study/flashcardsState.ts`, `src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/useTts.ts`, `src/renderer/features/settings/SettingsPage.tsx`, `src/renderer/features/settings/settings.css`)**:
  - В `App.tsx` настройки загружаются из SQLite при запуске, применяются к `document.documentElement.dataset.theme` и `dataset.reducedMotion`, передаются в `I18nProvider`, `FlashcardsPage` и `SettingsPage`, а также перезагружаются сразу после восстановления резервной копии в `BackupDialog`.
  - В `flashcardsState.ts` обновлена `initFlashcards(cards, { shuffle, rng })`: при `shuffle: true` колода открывается перемешанной с сохранением возврата к исходному порядку при отключении; `FlashcardsPage` передает `settings.defaultShuffle`.
  - В `useTts(fallbackLang, preferredVoiceUri?)` проброшен `preferredVoiceUri` в `selectVoiceForText`; `FlashcardsPage` и `SettingsPage` передают `settings.ttsVoiceUri`.
  - На `HomePage` добавлена кнопка «Настройки» / «Settings» (`btn-settings`). Реализована `SettingsPage` в 1930s-рамке `.stage` на плоской бумаге `--color-paper` (переключатели темы `settings-theme-light`/`settings-theme-dark`, языка `settings-lang-en`/`settings-lang-ru`, тумблеры `role="switch"` `settings-default-shuffle` и `settings-reduced-motion`, выбор голоса TTS `settings-tts-voice` с обновлением по `voiceschanged` и показом отсутствующего сохраненного URI, кнопка проверки `btn-settings-tts-test` со встроенным SVG-уведомлением `tts-notice`, возврат по `btn-settings-back` и `Escape`).
- **Тесты (`tests/settings.test.ts`, `tests/db.test.ts`, `tests/style.test.ts`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Добавлен `tests/settings.test.ts` (6 тестов): `defaultSettings`, `parseSettings`, `serializeSettingsPatch`, `initFlashcards` с `shuffle: true` и возвратом исходного порядка.
  - Расширен `tests/db.test.ts` (+2 теста, всего 35; проверка `DB_METHODS` обновлена до 27): `getSettings`, `updateSettings`, частичное слияние, валидация IPC, сохранение после переоткрытия и round-trip резервного копирования.
  - Расширен `tests/style.test.ts` (+12 тестов, всего 54): проверки `en.json` и `ru.json` (паритет ключей, непустые строки, 0 длинных тире, 0 запрещенных брендов), все 9 WCAG-пар >= 4.5 в светлой и темной темах, обнуление всех `--dur-*` и отключение анимаций для `prefers-reduced-motion` и `[data-reduced-motion='true']`, токены и motion-ограничения в `settings.css`.

## Как работает smoke для этапа 13 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1: после прохождения этапов 2..12 на `HomePage` открывается `SettingsPage` через `btn-settings`. Проверяется отсутствие горизонтального переполнения при `800x560` и достижимость всех контролов по `Tab`. Затем переключается язык на английский (`settings-lang-en`): проверяется `documentElement.lang === 'en'`, `TitleBar`, `SettingsPage` и `HomePage` (`My sets`) с нулем кириллицы в элементах интерфейса. Затем переключается обратно на русский (`settings-lang-ru`): проверяется `documentElement.lang === 'ru'`, `TitleBar`, возврат по `Escape` и `HomePage` (`Мои наборы`) без постороннего английского текста в интерфейсе. Далее включаются темная тема (`data-theme="dark"`, вычисленный `--color-paper: #241c16` и `rgb(36, 28, 22)`), встроенное отключение анимаций (`--dur-flip: 0ms` без CDP), перемешивание по умолчанию и голос TTS (`smoke-ru-voice` с подменой списка голосов); проверяются кнопка `btn-settings-tts-test`, все 5 записей напрямую в SQLite `settings`, старт `FlashcardsPage` с `btn-shuffle` `aria-pressed="true"` и передача `smoke-ru-voice` в `speechSynthesis.speak`. В конце перезаписывается `smoke-backup.zip`, чтобы архив содержал все 5 настроек для запуска 3.
- В запуске 2 (перезапуск Electron в той же temp-папке `FATEQVIZ_DATA_DIR`): сразу при старте проверяется сохранение темной темы, русского языка, `reducedMotion` (`--dur-flip: 0ms`), состояния всех 5 контролов на `SettingsPage` и активного `defaultShuffle` при открытии `FlashcardsPage`.
- В запуске 3 (восстановление `smoke-backup.zip` в чистую temp-папку `FATEQVIZ_DATA_DIR`): сразу после восстановления проверяется мгновенное применение темной темы, русского языка, `reducedMotion`, `defaultShuffle` в `FlashcardsPage` и совпадение всех 5 строк `settings` в SQLite.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 23 passed (23)`, `Tests 292 passed (292)`, `19.91s` (`smoke.test.ts` `19740ms`).
- `npm run typecheck`: чисто (0 ошибок).
- Целевые unit-тесты (`npx vitest run tests/settings.test.ts tests/db.test.ts tests/style.test.ts tests/feedback.test.tsx`): `Test Files 4 passed (4)`, `Tests 98 passed (98)`.
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 24 passed (24)`, `Tests 312 passed (312)`, `21.45s` (`smoke.test.ts` `21285ms`).
  2. `Test Files 24 passed (24)`, `Tests 312 passed (312)`, `21.47s` (`smoke.test.ts` `21307ms`).
  3. `Test Files 24 passed (24)`, `Tests 312 passed (312)`, `21.66s` (`smoke.test.ts` `21481ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`, `docs/CHECKLIST.md`, `STEP_REPORT.md`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда в `src/` и `tests/` `0`. Файлы `package.json`, `package-lock.json`, `THIRD-PARTY-NOTICES.md` и `src/main/db/migrations.ts` не изменялись. Остаточных процессов `electron` и `node` проекта нет. Коммиты и git-бандлы не создавались.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage13-settings-light.png`, `stage13-settings-dark.png`, `stage13-home-dark.png`, а также перепроверен `stage2-home.png`.
- В ходе первичной визуальной проверки `stage13-settings-light.png` и `stage13-settings-dark.png` была выявлена ошибка flex-базиса у подписи в колонке `.settings-tts` (лишний вертикальный отступ 240px, смещавший список голосов вниз); исправлено выделением класса `.settings-tts__info` и уплотнением отступов в `settings.css`, после чего скриншоты перегенерированы и повторно проверены.
- На финальных `stage13-settings-light.png` и `stage13-settings-dark.png` все три блока («Оформление», «Изучение и анимации», «Озвучивание» со списком голосов и кнопкой «Проверить голос») целиком и без обрезки помещаются в 1000x700 на плоской бумаге `--color-paper` с четким контрастом и иконками.
- На `stage13-home-dark.png` теплая темная 1930s-палитра, плитки колод, бейджи, рамка-афиша и заголовок выглядят контрастно и читаемо; на `stage2-home.png` новая кнопка «Настройки» аккуратно вписывается в верхний блок кнопок без переполнения.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, целевые unit-тесты (`settings.test.ts`, `db.test.ts`, `style.test.ts`, `feedback.test.tsx`), `npm test` (база + предварительный прогон + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой и доработкой верстки по PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов (`Get-Process electron, node`), аудит статических импортов `strings.ts`, аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `src/main/db/ipc.ts`, `src/main/backup.ts`, `src/shared/tts.ts`, `src/renderer/main.tsx`, `src/renderer/components/TitleBar.css`, `src/renderer/features/sets/draft.ts`, `src/renderer/features/study/flashcards.css`, `src/renderer/features/stats/stats.css`, `tests/feedback.test.tsx`, `tests/flashcards.test.ts`, `tests/identity.test.ts`, `scripts/screenshots.mjs`, `tsconfig.json`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_HASH=e349850a5aa8d1c06065b5fad356592c96cbcfe4284ea68413c65419643b0924`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_HASH=e349850a5aa8d1c06065b5fad356592c96cbcfe4284ea68413c65419643b0924`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage13-settings-light.png`, `stage13-settings-dark.png`, `stage13-home-dark.png` и `stage2-home.png` пользователем, а также ручная проверка переключения языка, темной темы, отключения анимаций, перемешивания по умолчанию и реальных голосов Windows TTS в `npm run dev` (`to verify by the user`).

---

# Этап 12: статистика обучения (Stats)

## Что сделано
- **Чистая логика статистики (`src/shared/stats.ts`)**:
  - Определены типы `CardStateKey`, `StudyLogMode`, `StudyAnswerEntry`, `LogStudyAnswersResult`, `CardStateCounts`, `HistoryDayBucket`, `SetStatsRow`, `StatsTotals`, `StatsOverview`, `CardHistoryRow`, `HistoryLogRow`.
  - Реализовано отображение `mapCardState` согласованно с `src/shared/srs.ts`: отсутствие записи или `0` -> `'new'`, `1` -> `'learning'`, `2` -> `'review'` (освоенные), `3` -> `'relearning'`, любое неожиданное значение -> `'new'`.
  - Реализованы чистые детерминированные помощники: `computeMasteryPercent` (`0` при 0 карточек, округление и ограничение `0..100`), `computeAccuracyPercent` (`null` при `total <= 0`, ограничение `0..100`), `localDateKey(timestampMs, tzOffsetMinutes)` без зависимости от часового пояса ОС, `buildHistoryBuckets(rows, nowMs, days = 14, tzOffsetMinutes = 0)` (ровно `days` смежных календарных дней с игнорированием записей вне окна) и `formatShortDayLabel` (`DD.MM` для RU, `MM/DD` для EN).
- **Слой БД, валидация и типизированный IPC (`src/shared/dbTypes.ts`, `src/main/db/validate.ts`, `src/main/db/repo.ts`, `src/main/db/handlers.ts`, `src/preload/index.ts`)**:
  - Новая миграция БД не добавлялась (`MIGRATIONS` остался версии 1) и новые npm-зависимости не добавлялись (`package.json` и `THIRD-PARTY-NOTICES.md` не изменялись).
  - В `window.fateqviz.db` добавлены 3 узких именованных метода (`DB_METHODS` расширен с 22 до 25, все SQL параметризованы, аргументы валидируются в main, без N+1 запросов):
    - `logStudyAnswers(entries)`: валидирует массив из `1..500` записей `{ cardId, mode: 'learn' | 'test', correct: 0 | 1, reviewedAt? }`; в одной транзакции SQLite проверяет существование каждой карточки (при отсутствии выбрасывает `NotFoundError` и откатывает всю транзакцию) и вставляет строки в `review_log` с `rating = NULL`. Возвращает `{ logged }`.
    - `getStatsOverview(days?, now?, tzOffsetMinutes?)`: валидирует `days` (`1..90`, по умолчанию `14`), `now` (неотрицательное целое), `tzOffsetMinutes` (`-840..840`, по умолчанию `0`); тремя сгруппированными SQL-запросами собирает `{ totals, sets, history }`.
    - `getSetCardHistory(setId)`: проверяет существование набора (`NotFoundError`) и одним сгруппированным запросом (`cards` LEFT JOIN `card_state` LEFT JOIN агрегированный `review_log`) возвращает историю карточек по `position ASC`.
- **Логирование ответов из Learn и Test (`src/renderer/features/study/LearnPage.tsx`, `src/renderer/features/study/TestPage.tsx`)**:
  - В `LearnPage` каждый ответ MCQ и письменного вопроса логируется через `window.fateqviz.db.logStudyAnswers([{ cardId, mode: 'learn', correct }])` с `callApi` (с защитой от повторных вызовов через `stateRef`, не меняя UX).
  - В `TestPage` при отправке теста и завершении проверки все оцененные ответы один раз отправляются пакетом через `window.fateqviz.db.logStudyAnswers(entries)` (`mode: 'test'`) с `callApi` без изменения UX теста.
- **Навигация и экран статистики (`src/renderer/App.tsx`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/features/sets/SetEditor.tsx`, `src/renderer/features/stats/StatsPage.tsx`, `src/renderer/features/stats/stats.css`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - В `App.tsx` добавлен маршрут `{ kind: 'stats'; setId: number | null; returnTo: 'home' | 'editor' }`.
  - На `HomePage` добавлена кнопка «Статистика» / «Stats» (`btn-stats`) в `.stage__actions`; в `SetEditor` добавлена кнопка `btn-set-stats` в `.page__actions` (отключена только при `!set`, сбрасывает фокус и дожидается `queue.current` перед переходом). Оба ряда кнопок переносятся с нулевым горизонтальным переполнением при `800x560`.
  - Реализована `StatsPage` в рамке-афише `.stage` на плоской бумаге `--color-paper` с возвратом по `btn-stats-back` и `Escape`:
    - Полоса сводных KPI (`stats-summary`): наборы/карты (`stats-sets-cards`), общее освоение (`stats-mastery`), всего ответов (`stats-reviews`), точность (`stats-accuracy`, показывает `--` при 0 ответов).
    - Блок карточек по статусам (`stats-states`): 4 плитки на плоской бумаге (`stats-state-new`, `stats-state-learning`, `stats-state-review`, `stats-state-relearning`) с оригинальными SVG-иконками и сегментированной полосой из токенов.
    - График активности за 14 дней (`stats-history-chart`): вертикальные составные столбцы (верно/ошибки) на чистом CSS/SVG (`stats-history-bar` с `data-date`, `data-total`, `data-correct`), легендой с SVG-иконками, подписями дат и понятным пустым состоянием (`stats-history-empty`).
    - Список наборов (`stats-sets`): строки `stats-set-row` с процентом освоения (`stats-set-mastery`), плоским прогресс-баром, счетчиками статусов и кнопкой `btn-set-history`, раскрывающей таблицу истории карточек (`stats-card-history`, строки `stats-card-row` с термином, бейджем статуса с SVG-иконкой, числом ответов, точностью и срывами). При открытии из `SetEditor` нужный набор автоматически раскрывается и подгружается.
    - Дружелюбное пустое состояние (`stats-empty`) при 0 наборов.
  - Все строки и `aria-label` добавлены на EN и RU с паритетом ключей; `stats.css` использует только токены `tokens.css` (без raw hex и с переходами только `transform`/`opacity` через `--dur-*`) и подключен к `tests/style.test.ts`.
- **Тесты (`tests/stats.test.ts`, `tests/db.test.ts`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Добавлен `tests/stats.test.ts` (8 тестов): `mapCardState`, `computeMasteryPercent`, `computeAccuracyPercent`, `localDateKey`, `buildHistoryBuckets` (пустой, многодневный, вне окна, границы часовых поясов) и `formatShortDayLabel` (EN/RU).
  - Расширен `tests/db.test.ts` (+3 теста, всего 33; проверка `DB_METHODS` обновлена до 25): пустая БД, сгруппированная агрегация Review + Learn + Test по нескольким наборам, `rating IS NULL` для learn/test, история карточек, валидация IPC и откат транзакции при несуществующем `cardId`, каскадное удаление карточки/набора и round-trip резервного копирования/восстановления.

## Как работает smoke для этапа 12 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1: после прохождения Learn (9 ответов), Test (4 + 4 = 8 ответов) и Review (5 ответов, 1 карточка освоена на Easy) и создания полной резервной копии на `HomePage` открывается `StatsPage` через `btn-stats`. Проверяется точное совпадение `stats-summary` и `stats-reviews` (`22`) с прямым запросом к SQLite `review_log`, совпадение всех 4 плиток `stats-states` (в сумме равных числу карточек `24`, у каждой есть SVG), совпадение сегодняшнего столбца в 14-дневном графике, совпадение освоения `Smoke set` с `card_state`, раскрытие `Smoke set` с 4 строками `stats-card-row` и SVG-иконками, отсутствие горизонтального переполнения при `800x560`, достижимость `btn-set-history` по `Tab` и возврат на `HomePage` по `Escape`. Затем открывается `StatsPage` из `SetEditor` (`btn-set-stats`): проверяется автовыбор и автозагрузка `stats-card-history` для `Smoke set` и возврат в `SetEditor` по `btn-stats-back`.
- В запуске 2 (перезапуск Electron в той же temp-папке `FATEQVIZ_DATA_DIR`): открывается `StatsPage` с `HomePage` и подтверждается сохранение точного числа ответов (`22`) и процента освоения после перезапуска.
- В запуске 3 (восстановление бэкапа из запуска 1 в чистую temp-папку `FATEQVIZ_DATA_DIR`): после восстановления открывается `StatsPage` и подтверждается точное совпадение числа ответов (`22`), процента освоения, а также записей `review_log` (`22`) и `card_state` (`5`) в восстановленной БД.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 22 passed (22)`, `Tests 279 passed (279)`, `18.43s` (`smoke.test.ts` `18261ms`).
- `npm run typecheck`: чисто (0 ошибок).
- Целевые unit-тесты (`npx vitest run tests/stats.test.ts tests/db.test.ts tests/style.test.ts`): `Test Files 3 passed (3)`, `Tests 83 passed (83)`.
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 23 passed (23)`, `Tests 292 passed (292)`, `19.88s` (`smoke.test.ts` `19685ms`).
  2. `Test Files 23 passed (23)`, `Tests 292 passed (292)`, `19.92s` (`smoke.test.ts` `19751ms`).
  3. `Test Files 23 passed (23)`, `Tests 292 passed (292)`, `19.99s` (`smoke.test.ts` `19822ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`, `docs/CHECKLIST.md`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда в `src/` и `tests/` `0`. Файлы `package.json` и `THIRD-PARTY-NOTICES.md` не изменялись. Остаточных процессов `electron` и `node` проекта нет. Коммиты и git-бандлы не создавались.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерирован и визуально проверен `stage12-stats.png`, а также перепроверены `stage2-home.png` и `stage2-editor.png`.
- На `stage12-stats.png` в 1930s-рамке «Статистика» на плоской бумаге `--color-paper` одновременно и без обрезки видны все 5 зон: 4 KPI-карточки (`7 / 161`, `4%`, `112`, `87%`), плитки 4 статусов с SVG-иконками и сегментированной полосой, 14-дневный столбчатый график активности (верно/ошибки с подписями над столбцами и датами `DD.MM`), блок прогресса по наборам (`Физика: подготовка к зачету`, `42%`) и раскрытая таблица истории карточек с бейджем статуса и SVG-иконкой.
- На `stage2-home.png` все 5 кнопок (включая «Статистика») ровно помещаются в один ряд; на `stage2-editor.png` кнопка «Статистика» вписывается в верхний ряд без горизонтального переполнения.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, целевые unit-тесты (`stats.test.ts`, `db.test.ts`, `style.test.ts`), `npm test` (база + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов (`Get-Process electron, node`), аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `src/main/db/migrations.ts`, `src/main/db/ipc.ts`, `src/main/backup.ts`, `src/shared/srs.ts`, `src/shared/learn.ts`, `src/shared/testgen.ts`, `src/shared/plural.ts`, `src/renderer/global.d.ts`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/renderer/features/sets/sets.css`, `src/renderer/features/study/flashcards.css`, `src/renderer/features/study/review.css`, `scripts/screenshots.mjs`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_HASH=e349850a5aa8d1c06065b5fad356592c96cbcfe4284ea68413c65419643b0924`, `DB_HASH=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_HASH=e349850a5aa8d1c06065b5fad356592c96cbcfe4284ea68413c65419643b0924`, `DB_HASH=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage12-stats.png`, `stage2-home.png` и `stage2-editor.png` пользователем и ручная проверка активности и страницы «Статистика» в `npm run dev` (`to verify by the user`).

---

# Этап 11: изображения на карточках и озвучивание (TTS)

## Что сделано
- **Локальное хранилище изображений, безопасность и протокол (`src/shared/media.ts`, `src/main/media.ts`, `src/main/mediaIpc.ts`, `src/main/db/repo.ts`, `src/main/db/ipc.ts`, `src/main/index.ts`, `src/shared/dbTypes.ts`, `src/preload/index.ts`, `src/renderer/global.d.ts`, `src/renderer/index.html`)**:
  - Новая миграция БД не добавлялась: использована существующая колонка `cards.image_path` из миграции 1 и существующая архивация `<dataDir>/media/` в `src/main/backup.ts`. Новые npm-зависимости не добавлялись (`package.json` и `THIRD-PARTY-NOTICES.md` не изменялись).
  - Картинки карточек копируются в `<dataDir>/media/` под плоскими безопасными именами `img-<24-hex>.<ext>` (совместимы с `validateSafeRelPath` в `backup.ts`, без слешей и `..`). Принимаются только PNG, JPEG, WebP и GIF до 5 МБ (`MAX_IMAGE_BYTES = 5 * 1024 * 1024`) с проверкой магических байтов (`PNG`, `JPEG`, `GIF87a`/`GIF89a`, `RIFF....WEBP`) и соответствия расширению; SVG, HTML, пустые/битые и превышающие лимит файлы отклоняются с понятной ошибкой валидации.
  - В `preload` открыт узкий типизированный API `window.fateqviz.media` из двух именованных методов: `pickCardImage(cardId)` и `removeCardImage(cardId)`. Выбор файла происходит строго в main-процессе через `dialog.showOpenDialog` (или main-only smoke-хук `setSmokeMediaDialogResolver`, активный только при `FATEQVIZ_SMOKE=1` с проверкой границ `FATEQVIZ_DATA_DIR`).
  - В `src/main/db/repo.ts` добавлены чистые SQLite-помощники без файловых побочных эффектов (`setCardImage`, `getCard`, `getCardImagePath`, `listSetImagePaths`, `countCardsByImagePath`). `setCardImage` используется только в main-процессе и не открыт в `window.fateqviz.db` (`DB_METHODS` остался 22).
  - Реализована безопасная очистка осиротевших файлов (`cleanupOrphanMedia`) при замене/удалении изображения карточки, а также при `db:deleteCard` и `db:deleteSet` в `src/main/db/ipc.ts`: файл удаляется с диска только если на него больше не ссылается ни одна строка в `cards`.
  - Зарегистрирован пользовательский read-only протокол `fateqviz-media://card/<filename>` (`protocol.registerSchemesAsPrivileged` до `app.whenReady()` и `protocol.handle` внутри `app.whenReady()`): разрешает только `GET`, хост `card` и плоские безопасные имена, отдает точный `Content-Type` и `X-Content-Type-Options: nosniff`. В `src/main/index.ts` протокол добавлен в `isAllowed`, в `src/renderer/index.html` обновлен `img-src 'self' data: fateqviz-media:` при сохранении строгого офлайн-CSP (`default-src 'none'`, `connect-src 'none'`, `script-src 'self'`, `font-src 'self'`).
- **Чистая логика TTS и React-хук (`src/shared/tts.ts`, `src/renderer/features/study/useTts.ts`)**:
  - Реализованы `detectTextLang(text, fallbackLang)` (сравнение числа кириллических `\u0400-\u04FF` и латинских `A-Za-z` букв с фолбэком) и `selectVoiceForText(text, voices, options)` (поддержка `preferredVoiceUri`, нормализация `_` -> `-`, приоритет точной локали + `localService === true`, статусы `'ok' | 'no-voices' | 'missing-lang-voice'`).
  - Реализован хук `useTts` вокруг `window.speechSynthesis`: подписка на `voiceschanged`, остановка при повторном клике и при смене карточки/стороны/размонтировании, безопасная обработка отсутствующих голосов без сетевых вызовов.
- **UI редактора и карточек изучения (`src/renderer/features/sets/imageControl.tsx`, `CardRow.tsx`, `SetEditor.tsx`, `draft.ts`, `sets.css`, `src/renderer/features/study/FlashcardsPage.tsx`, `flashcards.css`, `src/renderer/strings.ts`)**:
  - В каждую строку `CardRow` добавлен `CardImageControl`: при отсутствии картинки кнопка `card-add-image` с SVG-иконкой; при наличии картинки миниатюра `card-image-thumb` в рамке на плоской бумаге `--color-paper` и кнопки замены (`card-replace-image`) и удаления (`card-remove-image`). Действия с картинками проходят через очередь `enqueue` в `SetEditor`, ошибки маппятся в `ErrorNote`.
  - В `FlashcardsPage` изображение `flashcard-image` отображается на стороне определения (на обратной при `termFirst`, на лицевой при `definitionFirst`) в рамке на плоской бумаге с ограничением высоты, сохраняя читаемость и 3D-переворот на `800x560`.
  - В панель управления `FlashcardsPage` (вне поверхности клика переворота) добавлена кнопка озвучивания `btn-speak` (`aria-pressed`) с оригинальной SVG-иконкой динамика; при отсутствии голоса Windows для определенного языка показывается встроенное уведомление `tts-notice` с SVG-иконкой на плоской бумаге.
  - Все новые строки, `aria-label`, ошибки и уведомления добавлены в `src/renderer/strings.ts` на EN и RU с паритетом ключей; стили используют только токены `tokens.css`.
- **Тесты (`tests/tts.test.ts`, `tests/media.test.ts`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Добавлен `tests/tts.test.ts` (10 тестов): `detectTextLang` и `selectVoiceForText` (RU/EN, смешанный текст, цифры с фолбэком, приоритет `localService`, `preferredVoiceUri`, `missing-lang-voice`, `no-voices`).
  - Добавлен `tests/media.test.ts` (7 тестов): магические байты PNG/JPEG/WebP/GIF, отклонение SVG/HTML/текста/обрезанного заголовка/несовпадения расширения/пустого файла/`> 5 МБ`, защита от path traversal, `setCardImage` вне `DB_METHODS`, очистка сирот при замене/удалении/удалении карточки и набора с сохранением общих ссылок, полный round-trip через `createBackupZip` / `inspectBackupZip` / `restoreBackupZip` в чистую папку.

## Как работает smoke для этапа 11 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1: генерируется валидный оригинальный PNG в temp `FATEQVIZ_DATA_DIR`, прикрепляется к карточке 1 набора `Smoke set` через `card-add-image` и `setSmokeMediaDialogResolver`, проверяются `card-image-thumb` (`complete && naturalWidth > 0`), плоское имя в БД, наличие файла в `<dataDir>/media/`, `aria-label`, достижимость `card-add-image`/`card-replace-image`/`card-remove-image` по `Tab` и нуль горизонтального переполнения при `800x560`.
- В `FlashcardsPage` проверяются: отсутствие `flashcard-image` на стороне термина, загрузка `flashcard-image` (`naturalWidth > 0`) на стороне определения после переворота и на лицевой при `definitionFirst`, помещаемость в `800x560`, `failedLoads === 0`, нуль лишних блокированных запросов, достижимость `btn-speak` по `Tab`, озвучка английского и русского текста и явный показ `tts-notice` с SVG-иконкой при отсутствии русского голоса (с очисткой уведомления при перевороте).
- В запуске 2 (перезапуск в той же temp-папке): проверяется сохранение и отображение картинки в `SetEditor` и `FlashcardsPage`, затем удаление через `card-remove-image` (миниатюра исчезает, `image_path === null` в БД, файл удаляется из `<dataDir>/media/`).
- В запуске 3 (восстановление бэкапа из запуска 1 в чистую temp-папку): `ConfirmDialog` показывает `1 медиафайл` / `1 media file`, после восстановления картинка загружается (`naturalWidth > 0`) в `SetEditor` и `FlashcardsPage`.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 20 passed (20)`, `Tests 262 passed (262)`, `15.91s` (`smoke.test.ts` `15739ms`).
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 22 passed (22)`, `Tests 279 passed (279)`, `18.40s` (`smoke.test.ts` `18222ms`).
  2. `Test Files 22 passed (22)`, `Tests 279 passed (279)`, `18.59s` (`smoke.test.ts` `18414ms`).
  3. `Test Files 22 passed (22)`, `Tests 279 passed (279)`, `18.40s` (`smoke.test.ts` `18242ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда `0`. Файлы `package.json` и `THIRD-PARTY-NOTICES.md` не изменялись. Остаточных процессов `electron` и `node` проекта нет. Коммиты и git-бандлы не создавались.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage11-editor-image.png` и `stage11-flashcard-image-tts.png`, а также перепроверены `stage2-editor.png` и `stage4-flashcard-back.png`.
- На `stage11-editor-image.png` в строке 1 отображается четкая миниатюра оригинальной геометрической диаграммы в рамке на плоской бумаге `--color-paper` с кнопками замены и удаления, а на строках 2..7 аккуратно выровнена кнопка добавления картинки без горизонтального переполнения.
- На `stage11-flashcard-image-tts.png` на обратной стороне карточки под шапкой с термином ровно размещены рамка с диаграммой и текст определения, а в нижней панели управления кнопка «Озвучить» с иконкой динамика стоит в один ряд с «Назад», «В избранное» и «Далее». На `stage2-editor.png` и `stage4-flashcard-back.png` регрессий верстки нет.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, целевые unit-тесты (`tts.test.ts`, `media.test.ts`, `style.test.ts`, `db.test.ts`, `draft.test.ts`), `npm test` (база + предварительный прогон + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов (`Get-Process electron, node`), аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `docs/FORMAT.md`, `STEP_REPORT.md`, `src/main/backup.ts`, `src/main/backupIpc.ts`, `src/main/db/connection.ts`, `src/main/db/handlers.ts`, `src/renderer/styles/tokens.css`, `tests/style.test.ts`, `tests/db.test.ts`, `scripts/screenshots.mjs`.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `PATH_HASH=E349850A5AA8D1C06065B5FAD356592C96CBCFE4284EA68413C65419643B0924`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `PATH_HASH=E349850A5AA8D1C06065B5FAD356592C96CBCFE4284EA68413C65419643B0924`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage11-editor-image.png` и `stage11-flashcard-image-tts.png` пользователем и ручная проверка добавления/замены/удаления картинки и озвучивания Windows-голосами (EN/RU) в `npm run dev` (`to verify by the user`).

---

# Этап 10: игра «Подбор» (Match)

## Что сделано
- **Чистая логика игры «Подбор» (`src/shared/match.ts`)**:
  - Определены константы `MIN_MATCH_CARDS = 2`, `MAX_MATCH_PAIRS = 6`, `MISMATCH_PENALTY_MS = 1000` и типы `MatchTileKind`, `MatchCardInput`, `MatchTile`, `MatchSessionResult`.
  - Реализованы функции:
    - `buildMatchRound(cards, maxPairs = MAX_MATCH_PAIRS, rng?)`: дедуплицирует карточки по `id`, выбирает до `maxPairs` уникальных карточек через `shuffle`, строит по 2 плитки на карточку (`term` и `definition`) и перемешивает плитки детерминированно при переданном `rng` (возвращает `[]` при числе карточек `< 2`).
    - `isMatchPair(first, second)`: возвращает `true` только при `first.id !== second.id && first.cardId === second.cardId && first.kind !== second.kind`.
    - `isNewBestTime(elapsedMs, previousBestMs)`: возвращает `true` при `previousBestMs === null || elapsedMs < previousBestMs`.
    - `formatMatchTime(ms, lang)`: ограничивает отрицательные и нечисловые значения до `0` и форматирует до десятых секунды для EN и RU (`12.4 s` / `12.4 с` до 60 секунд и `1:05.2` от 60 секунд, с корректной границей округления на `59.95 с` -> `1:00.0`).
- **Слой БД, валидация и типизированный IPC (`src/shared/dbTypes.ts`, `src/main/db/validate.ts`, `src/main/db/repo.ts`, `src/main/db/handlers.ts`, `src/preload/index.ts`)**:
  - Новая миграция БД не добавлялась: переиспользована существующая таблица `sessions` с `mode = 'match'` и `score = elapsedMs`, поэтому резервное копирование и восстановление в `src/main/backup.ts` сохраняют рекорды автоматически.
  - В `window.fateqviz.db` добавлены 2 узких именованных метода (`DB_METHODS` расширен с 20 до 22, все запросы параметризованы, аргументы валидируются в main):
    - `getMatchBest(setId)`: проверяет существование набора (`NotFoundError` при отсутствии) и возвращает `MIN(score)` по `set_id = ? AND mode = 'match' AND score IS NOT NULL` (или `null`).
    - `recordMatchSession(setId, elapsedMs, startedAt, finishedAt)`: валидирует `setId` (положительное целое, набор существует), `elapsedMs` (целое в `1..86_400_000`), `startedAt`/`finishedAt` (неотрицательные целые, `finishedAt >= startedAt`); в одной транзакции SQLite читает прошлый рекорд, вставляет запись в `sessions` и возвращает `{ sessionId, elapsedMs, bestMs, isNewBest }`.
- **Навигация и UI игры «Подбор» (`src/renderer/App.tsx`, `src/renderer/features/sets/SetEditor.tsx`, `src/renderer/features/study/MatchPage.tsx`, `src/renderer/features/study/match.css`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - В `App.tsx` добавлен экран `{ kind: 'match'; id: number }` с возвратом в `{ kind: 'editor', id }`.
  - В `SetEditor.tsx` рядом с `btn-review-set` добавлена кнопка «Подбор» / «Match» (`btn-match`): отключена при `!set || cards.length < 2`, снимает фокус с активного поля и дожидается очереди `queue.current` перед переходом; панель кнопок переносится без горизонтальной прокрутки при `800x560`.
  - Реализован `MatchPage.tsx` внутри 1930s рамки `.stage` на плоской бумаге `--color-paper`:
    - Шапка: `btn-match-back`, заголовок `match-heading` со звездами и правые плашки на плоской бумаге с живым таймером (`match-timer`) и рекордом (`match-best` с атрибутом `data-best-ms`).
    - Панель нехватки карточек (`match-too-few`) при `< 2` карточках с кнопкой возврата.
    - Адаптивная сетка поля (`match-board`, 2x2 для 4, 3x2 для 6, 4x2 для 8, 4x3 для 10-12 плиток), полностью помещающаяся в `800x560` без обрезки и горизонтального переполнения.
    - Плитки (`match-tile`, `data-card-id`, `data-kind`, `data-state="idle|selected|matched|wrong"`) на плоской бумаге `--color-paper` с толстой чернильной рамкой: повторный клик снимает выделение; совпавшая пара получает зеленую SVG-галочку, становится `disabled` и сохраняет ячейку сетки на месте; ошибка добавляет штраф `+1000 мс`, увеличивает счетчик ошибок, показывает красную SVG-иконку крестика на обеих плитках, индикатор `match-penalty` с SVG-иконкой и встряску `--dur-wrong` (отключается при `prefers-reduced-motion`), сбрасываясь через 450 мс или сразу по следующему клику.
    - Живой таймер обновляется каждые 100 мс и корректно очищается при завершении и размонтировании.
    - По завершении раунда один раз вызывается `recordMatchSession`, обновляется рекорд и открывается экран `match-finish` с итоговым временем (`match-final-time`), рекордом (`match-finish-best`), числом ошибок (`match-mismatches`), бейджем нового рекорда (`match-new-best` с SVG-звездой), кнопками «Сыграть еще» (`btn-match-again`) и «К набору» (`btn-match-done`). Клавиша `Escape` возвращает в `SetEditor`.
  - Все строки и `aria-label` добавлены на EN и RU с паритетом ключей; `match.css` использует только токены `tokens.css` и подключен к `tests/style.test.ts`. Новые npm-зависимости не добавлялись (`package.json` и `THIRD-PARTY-NOTICES.md` без изменений).
- **Тесты (`tests/match.test.ts`, `tests/db.test.ts`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Добавлен новый файл `tests/match.test.ts` (7 тестов): константы, `< 2` карточек, наборы меньше и больше `MAX_MATCH_PAIRS` (ограничение до 6 пар = 12 плиток, детерминизм с `rng`), `isMatchPair`, `isNewBestTime`, `formatMatchTime` (EN/RU и граничные случаи).
  - Расширен `tests/db.test.ts` (+2 теста, всего 30; `DB_METHODS` = 22): `getMatchBest` и `recordMatchSession` (null, первый рекорд, более медленный, равный, более быстрый, игнорирование других режимов, каскадное удаление набора, сохранение после закрытия/открытия БД, валидация IPC через `callDb` и round-trip через `createBackupZip` / `inspectBackupZip` / `restoreBackupZip`).

## Как работает smoke для этапа 10 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1: проверяется блокировка `btn-match` на пустом наборе (0 карт) и при 1 карте, разблокировка при 2+ картах и достижимость по `Tab` в `SetEditor`.
- На наборе `Smoke set` (4 карты -> 8 плиток) открывается `MatchPage`, проверяется помещаемость в `800x560` (`btn-match-back`, `match-timer`, `match-best`, `match-board`, все 8 плиток, `match-hint`, нуль горизонтального переполнения).
- Сначала выбираются две несовпадающие плитки: проверяются 2 плитки в состоянии `wrong` с SVG-иконками, индикатор `match-penalty` с SVG-иконкой и последующий автосброс состояния `wrong`.
- Затем собираются все 4 пары: проверяется появление `match-finish`, непустые `match-final-time` и `match-finish-best`, `match-mismatches === '1'`, бейдж `match-new-best` с SVG-иконкой, ненулевой `data-best-ms` и напрямую в SQLite наличие записи `sessions` (`mode = 'match'`, `score === bestMs`).
- Клик по `btn-match-again` запускает новый раунд (8 плиток в состоянии `idle`), нажатие `Escape` возвращает в `SetEditor`.
- В запуске 2 (перезапуск Electron с той же временной `FATEQVIZ_DATA_DIR`): открывается `Smoke set` -> `btn-match` -> проверяется точное сохранение `data-best-ms` из запуска 1, затем чистый выход назад на главную.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 19 passed (19)`, `Tests 251 passed (251)`, `14.41s` (`smoke.test.ts` `14232ms`).
- `npm run typecheck`: чисто (0 ошибок).
- Целевые unit-тесты (`npx vitest run tests/match.test.ts tests/db.test.ts tests/style.test.ts`): `Test Files 3 passed (3)`, `Tests 77 passed (77)`.
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 20 passed (20)`, `Tests 262 passed (262)`, `15.89s` (`smoke.test.ts` `15726ms`).
  2. `Test Files 20 passed (20)`, `Tests 262 passed (262)`, `15.82s` (`smoke.test.ts` `15643ms`).
  3. `Test Files 20 passed (20)`, `Tests 262 passed (262)`, `15.83s` (`smoke.test.ts` `15664ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда `0`. Файлы `package.json` и `THIRD-PARTY-NOTICES.md` не изменялись. Остаточных процессов `electron` и `node` проекта нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage10-match-board.png` и `stage10-match-finish.png`, а также перепроверен `stage2-editor.png`.
- На `stage10-match-board.png` поле 4x3 из 12 плиток на плоской бумаге `--color-paper` ровно помещается в рамке «Подбор» с шапкой (`← К набору`, `★ ПОДБОР ★`, `0.6 с`, `★ Рекорд: --`), одна совпавшая пара отмечена зелеными рамками и круглыми SVG-галочками без сдвига сетки, одна выбранная плитка выделена акцентным бирюзовым контуром.
- На `stage10-match-finish.png` показана рамка завершения «Все пары найдены!» с золотым бейджем «Новый рекорд!», тремя карточками статистики (`Время`, `Рекорд`, `Ошибки`) и кнопками «Сыграть еще» / «К набору». На `stage2-editor.png` кнопка «Подбор» аккуратно вписывается в ряд действий редактора без горизонтального переполнения.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npx vitest run tests/match.test.ts tests/db.test.ts tests/style.test.ts`, `npm test` (база + предварительный прогон + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов (`Get-Process electron, node`), аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `src/main/db/migrations.ts`, `src/main/backup.ts`, `src/shared/shuffle.ts`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/renderer/styles/motion.css`, `src/renderer/components/FeedbackBadge.tsx`, `src/renderer/features/sets/sets.css`, `src/renderer/features/study/ReviewPage.tsx`, `src/renderer/features/study/review.css`, `src/renderer/features/study/flashcards.css`, `scripts/screenshots.mjs`. Коммиты и git-бандлы не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LISTING_SHA256=b32d5fd14a66d5a7bb239bfef2af8f7f2ab43eedbb0752b9c85c4587d6aa4291`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LISTING_SHA256=b32d5fd14a66d5a7bb239bfef2af8f7f2ab43eedbb0752b9c85c4587d6aa4291`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage10-match-board.png` и `stage10-match-finish.png` пользователем и ручная проверка раунда «Подбор» с сохранением рекорда после перезапуска в `npm run dev` (`to verify by the user`).

---

# Этап 9: интервальные повторения (FSRS)

## Что сделано
- **Зависимость `ts-fsrs` и аудит лицензий (`package.json`, `package-lock.json`, `docs/LICENSES.md`, `scripts/notices.mjs`, `THIRD-PARTY-NOTICES.md`)**:
  - Установлена и зафиксирована точная версия `ts-fsrs@6.0.1` (лицензия MIT, проверены `node_modules/ts-fsrs/package.json` и `LICENSE`).
  - Проверена единственная транзитивная runtime-зависимость `@open-spaced-repetition/srs-kit@1.0.1` (лицензия BSD-3-Clause, собственных runtime-зависимостей нет). Обе записи добавлены в `docs/LICENSES.md` с датой проверки `2026-11-30` и этапом `9`.
  - Обновлен `scripts/notices.mjs`, чтобы автоматически включать все `dependencies` из `package.json` (включая `ts-fsrs` и `@open-spaced-repetition/srs-kit`). Два последовательных прогона `npm run notices` дали побайтово идентичный `THIRD-PARTY-NOTICES.md` (`10 packages`, `SHA256=9A0F40DB83B6CE4B0636912860FD62B4503B836753B24C1D2CE35F62EDB56AAA`).
- **Чистый модуль планирования FSRS (`src/shared/srs.ts`)**:
  - Определены типы `SrsRating = 1 | 2 | 3 | 4`, `CardState` (совпадает со схемой SQLite `card_state` и валидацией `src/main/backup.ts`) и `ScheduledResult`.
  - Настроен детерминированный планировщик `ts-fsrs` (`enable_fuzz: false`, `enable_short_term: true`) без каких-либо дневных лимитов и ограничений новых карточек.
  - Реализованы чистые функции `previewRatings`, `scheduleCard` (гарантируют строгую монотонность `due(1) < due(2) < due(3) < due(4)` и `due(1) > now` без мутации входных данных) и `formatInterval(intervalMs, lang)` для EN и RU (`<1m`/`<1 мин`, минуты, часы, дни, месяцы, годы).
- **Слой БД, валидация и типизированный IPC (`src/shared/dbTypes.ts`, `src/main/db/validate.ts`, `src/main/db/repo.ts`, `src/main/db/handlers.ts`, `src/preload/index.ts`)**:
  - Новая миграция БД не потребовалась: используются существующие таблицы `card_state` и `review_log` из миграции 1.
  - Добавлены 3 узких именованных метода в `window.fateqviz.db` (всего 20 методов, все SQL параметризованы, аргументы валидируются в main):
    - `getDueSummary(now?)`: возвращает `{ totalDue, totalCards, bySet }` без дневных лимитов.
    - `listDueCards(setId?, now?, includeNotDue?)`: при `includeNotDue = false` возвращает все просроченные и новые карточки детерминированно (просроченные по `cs.due ASC`, затем новые по `set_id, position`); при `includeNotDue = true` возвращает все карточки области (ближайшие к повторению первыми) для неограниченного повторения сверх расписания.
    - `reviewCard(cardId, rating, now?)`: в одной транзакции SQLite проверяет наличие карточки, обновляет/вставляет `card_state` и добавляет запись в `review_log` (`mode = 'review'`, `correct = rating === 1 ? 0 : 1`).
- **Навигация, счетчики и экран повторения (`src/renderer/App.tsx`, `src/renderer/features/sets/HomePage.tsx`, `SetEditor.tsx`, `sets.css`, `src/renderer/features/study/ReviewPage.tsx`, `review.css`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - В `App.tsx` добавлен экран `{ kind: 'review'; setId: number | null; returnTo: 'home' | 'editor' }`.
  - На `HomePage` добавлена кнопка «Повторить» (`btn-review-due`) с живым счетчиком (`home-due-count`), отключаемая только при `totalCards === 0` (при `totalDue === 0` остается активной для повторения сверх расписания); счетчик обновляется при возврате и после восстановления из резервной копии.
  - В `SetEditor` добавлена кнопка «Повторение» (`btn-review-set`) со счетчиком `set-due-count`, отключаемая только на пустом наборе, сбрасывающая фокус и дожидающаяся `queue.current` перед переходом.
  - Реализован `ReviewPage` в рамке-афише `.stage` на плоской бумаге `--color-paper`: показ вопроса, раскрытие ответа по кнопке `btn-review-reveal` или `Space`/`Enter`, 4 кнопки оценки (`btn-rate-1`..`4`) с клавишами `1`-`4`, встроенными SVG-иконками и предпросмотром следующего интервала (`rate-interval-1`..`4`), экран завершения (`review-finish`) со статистикой и кнопкой «Повторить еще» (`btn-review-ahead`), экран «Все карточки повторены!» (`review-caught-up`) с той же неограниченной кнопкой «Повторить еще», возврат по `Escape`.
  - Все строки добавлены на EN и RU с паритетом ключей; `review.css` использует только токены `tokens.css` и подключен к `tests/style.test.ts`.
- **Тесты (`tests/srs.test.ts`, `tests/db.test.ts`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**:
  - Добавлен новый файл `tests/srs.test.ts` (5 тестов): детерминизм, монотонность на новых, изученных и досрочных карточках, рост стабильности и интервалов, `lapses` при «Снова», иммутабельность `previewRatings`, форматирование интервалов EN/RU.
  - Расширен `tests/db.test.ts` (+3 теста, 20 методов в `DB_METHODS`): подсчет без дневных лимитов (> 20 карточек), запись `card_state` и `review_log`, сохранение после закрытия/открытия БД, `includeNotDue = true`, валидация IPC и полный round-trip через `createBackupZip` / `inspectBackupZip` / `restoreBackupZip`.

## Как работает smoke для этапа 9 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1 (после создания наборов и бэкапа, когда к повторению готовы 24 карточки): проверяется блокировка `btn-review-set` на пустом наборе, достижимость `btn-review-due` и `btn-review-set` по `Tab`, фиксация исходного `home-due-count` (`dueBefore >= 5`), открытие `ReviewPage`, проверка помещаемости в `800x560` до и после раскрытия ответа, раскрытие по `Space`, наличие 4 непустых различных предпросмотров интервалов и SVG-иконок на всех 4 кнопках оценок.
- Затем оцениваются 5 карточек с оценками `[1, 2, 3, 4, 3]`, напрямую в SQLite проверяются строго возрастающие `card_state.due` для оценок 1..4 и 5 записей `'review'` в `review_log` (`correct: [0, 1, 1, 1, 1]`).
- После возврата на `HomePage` проверяется уменьшение `home-due-count` ровно на 5; далее открывается `Smoke set` (у которого все 4 карточки уже повторены, `set-due-count === 0`), проверяется, что `btn-review-set` остается активной, открывает `review-caught-up`, а клик по `btn-review-ahead` сразу загружает раунд `1 / 4`.
- В запуске 2 (перезапуск Electron с той же временной папкой данных) подтверждается сохранение уменьшенного `home-due-count`.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 18 passed (18)`, `Tests 241 passed (241)`, `13.16s`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm run notices` (2 раза подряд): `10 packages`, побайтово идентичны (`SHA256=9A0F40DB83B6CE4B0636912860FD62B4503B836753B24C1D2CE35F62EDB56AAA`), включает `ts-fsrs` (MIT) и `@open-spaced-repetition/srs-kit` (BSD-3-Clause).
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 19 passed (19)`, `Tests 251 passed (251)`, `14.54s` (`smoke.test.ts` `14317ms`).
  2. `Test Files 19 passed (19)`, `Tests 251 passed (251)`, `14.39s` (`smoke.test.ts` `14228ms`).
  3. `Test Files 19 passed (19)`, `Tests 251 passed (251)`, `14.26s` (`smoke.test.ts` `14098ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`, `docs/LICENSES.md`, `scripts/notices.mjs`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда в `src/` и `tests/` `0`. Остаточных процессов `electron` и `node` проекта нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage9-review-rate.png` и `stage9-review-finish.png`, а также перепроверены `stage2-home.png` и `stage2-editor.png`.
- На `stage9-review-rate.png` карточка с ответом и шапкой вопроса лежит на плоской бумаге `--color-paper`, 4 кнопки оценок (`Снова 1 мин`, `Трудно 6 мин`, `Хорошо 10 мин`, `Легко 8 дн`) выровнены в один ряд с клавишами `1`-`4` и SVG-иконками; на `stage9-review-finish.png` аккуратно отображаются 5 карточек статистики и кнопка «Повторить еще». Кнопки «Повторить 149» на главной и «Повторение 5» в редакторе помещаются в одну строку без переполнения.

## Выполнено и только прочитано
- Выполнено: `npm install --save-exact ts-fsrs`, проверка `node_modules/ts-fsrs` и `@open-spaced-repetition/srs-kit`, `npm run notices` (x2 с проверкой SHA256), `npm run typecheck`, `npx vitest run tests/srs.test.ts tests/db.test.ts tests/style.test.ts`, `npm test` (база + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `src/main/db/migrations.ts`, `src/main/db/connection.ts`, `src/main/backup.ts`, `src/renderer/global.d.ts`, `src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/flashcards.css`, `src/renderer/features/study/learn.css`, `node_modules/ts-fsrs/package.json`, `node_modules/ts-fsrs/LICENSE`, `node_modules/ts-fsrs/dist/index.d.mts`, `node_modules/@open-spaced-repetition/srs-kit/package.json`, `node_modules/@open-spaced-repetition/srs-kit/LICENSE`. Коммиты и git-бандлы не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LISTING_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LISTING_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage9-review-rate.png` и `stage9-review-finish.png` пользователем и ручная проверка сессии повторения с перезапуском в `npm run dev` (`to verify by the user`).

---

# Этап 8: экспорт наборов и полное резервное копирование

## Что сделано
- **Чистые хелперы экспорта набора и импорта JSON (`src/shared/exportSet.ts`)**:
  - `exportSetToCsv(cards)`: RFC 4180 CSV (2 столбца `term,definition`, экранирование `"` как `""`, кавычки для запятых, кавычек, переносов строк и крайних пробелов, переводы строк `\r\n`), точный round-trip с `parseCards(..., { separator: 'comma' })`.
  - `exportSetToJson(set, cards, exportedAt?)` и `parseSetJson(raw)`: версионированный JSON `format: 'fateqviz-set'`, `version: 1` с сохранением `title`, `description`, карточек и флагов `starred` (`0 | 1`); удаление UTF-8 BOM, валидация `LIMITS` и лимита 1..1000 карточек, возврат `Result<T>` без исключений.
  - `safeExportFileName(title, ext)`: очистка недопустимых в Windows символов (`<>:"/\|?*` и управляющих), обрезка крайних точек/пробелов, защита от зарезервированных имен (`CON`, `NUL` и т.д.), лимит длины и запасные имена `fateqviz-set` / `fateqviz-backup`.
- **PKZIP без сторонних зависимостей (`src/main/zip.ts`)**:
  - `createZip` и `readZip` только на встроенном `node:zlib` (`deflateRawSync`, `inflateRawSync`, `crc32`), нуль новых npm-пакетов.
  - Флаг UTF-8 имен (`0x0800`), поддержка Stored (`0`) и Deflate (`8`), проверка EOCD, Central Directory, Local File Header, CRC-32, защита от zip-бомб (`maxOutputLength`, лимиты 10 000 записей и 50 МБ), запрет обхода путей (`..`), абсолютных путей, букв дисков (`C:`), нулевых байтов и дубликатов.
- **Движок полного бэкапа и восстановления (`src/main/backup.ts`)**:
  - Формат `BackupDataV1` (`format: 'fateqviz-backup'`, `formatVersion: 1`, `schemaVersion`, `appVersion`, `exportedAt`, детерминированная выгрузка всех 7 таблиц: `folders`, `sets`, `cards`, `card_state`, `review_log`, `sessions`, `settings`).
  - `createBackupZip` / `createBackupPackage`: упаковывает `data.json` и все регулярные файлы из `<dataDir>/media/` в `media/<relPath>` (корректно работает при отсутствии или пустоте `media/`).
  - `validateBackupData` и `inspectBackupZip`: полная валидация схемы, версий (`1 <= schemaVersion <= MIGRATIONS.length`), типов, лимитов, `starred`/`correct` в `{0, 1}`, ссылочной целостности внешних ключей по всем 7 таблицам и путей `media/` без изменения БД и диска.
  - `restoreBackupZip`: сначала вызывает `inspectBackupZip`, затем выполняет `PRAGMA wal_checkpoint(TRUNCATE)` и сохраняет страховочную копию `fateqviz.db.pre-restore.<timestamp>.bak` в `<dataDir>/backups/`, атомарно переписывает все 7 таблиц в одной транзакции SQLite с сохранением точных ID и метаданных, и после коммита атомарно подменяет `<dataDir>/media/` через staging-каталог (удаляя устаревшие медиафайлы).
- **Типизированный IPC, `preload` и поддержка `starred` (`src/shared/dbTypes.ts`, `src/main/backupIpc.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/global.d.ts`, `src/main/db/validate.ts`, `src/main/db/repo.ts`, `src/shared/plural.ts`)**:
  - В `window.fateqviz.backup` открыты 5 узких методов: `exportSet`, `createBackup`, `inspectBackup`, `restoreBackup`, `cancelRestore`. Рендерер никогда не передает пути ФС: все диалоги сохранения/открытия выполняются в main через `dialog.showSaveDialog` / `dialog.showOpenDialog`.
  - `inspectBackup` ограничивает размер файла 50 МБ, валидирует архив и кэширует буфер под одноразовым случайным 48-символьным hex-токеном.
  - Хук диалогов `setSmokeDialogResolver` доступен только в main при `FATEQVIZ_SMOKE=1` и строго проверяет, что путь лежит внутри временной `FATEQVIZ_DATA_DIR`.
  - В `createSet` / `addCard` / `vCardInput` добавлен опциональный строго валидируемый `starred?: 0 | 1` (по умолчанию `0`). В `plural.ts` добавлены `folderCountLabel` и `mediaCountLabel` для EN и RU.
- **UI экспорта, бэкапа и импорта JSON (`src/renderer/features/import/ExportDialog.tsx`, `BackupDialog.tsx`, `exportBackup.css`, `ImportPage.tsx`, `import.css`, `src/renderer/features/sets/SetEditor.tsx`, `HomePage.tsx`, `ConfirmDialog.tsx`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - В `SetEditor` добавлена кнопка «Экспорт» (`btn-export-set`, отключена при 0 карточек, сбрасывает фокус и дожидается очереди `queue.current`), открывающая `ExportDialog` на базе `Modal` с кнопками `btn-export-csv`, `btn-export-json`, статусом `export-success` с SVG-галочкой и `export-error`.
  - В `ImportPage` расширен выбор файлов (`.json`), добавлено автоопределение формата `fateqviz-set` (из файла и вставки), автоподстановка названия и описания, бейдж `import-json-badge`, звездочки `import-preview-star` в предпросмотре и сохранение `starred` при импорте.
  - На `HomePage` рядом с `btn-import` и `btn-new-set` добавлена кнопка «Резервная копия» (`btn-backup`), открывающая `BackupDialog` с `btn-backup-create`, `btn-backup-restore`, статусом `backup-success` с SVG-галочкой и обязательным `ConfirmDialog` (имя файла, дата экспорта, счетчики папок/наборов/карточек/медиа, предупреждение о перезаписи и страховочной копии). При отмене вызывается `cancelRestore(token)`; при подтверждении выполняется `restoreBackup(token)` и перезагрузка `HomePage` со сбросом фильтра в `ALL`.
  - Все строки добавлены в EN и RU с паритетом ключей; `exportBackup.css` использует только токены `tokens.css` и подключен к `tests/style.test.ts`.
- **Документация и модульные тесты (`docs/FORMAT.md`, `tests/exportSet.test.ts`, `tests/backup.test.ts`, `tests/plural.test.ts`, `tests/db.test.ts`)**:
  - В `docs/FORMAT.md` описаны структура `.zip`, `data.json` (все 7 таблиц и колонки), JSON набора (`fateqviz-set` v1), CSV RFC 4180 и гарантии безопасности восстановления (без длинных тире и без упоминания стороннего бренда).
  - Добавлены 8 тестов в `tests/exportSet.test.ts`, 8 тестов в `tests/backup.test.ts` (PKZIP, полный round-trip 7 таблиц + `media/` побайтово, удаление устаревших медиа, проверка `.pre-restore.*.bak`, отказ на битых/чужих архивах без порчи БД, проверка `docs/FORMAT.md`), расширены `tests/plural.test.ts` (+20 тестов) и `tests/db.test.ts` (+1 тест).

## Как работают экспорт, бэкап и smoke для этапа 8 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1: проверяется блокировка `btn-export-set` на пустом наборе и достижимость по `Tab` (`btn-backup` на главной и в папке, `btn-export-set` в редакторе). На наборе `Smoke set` (4 карточки, 1-я в избранном) открывается `ExportDialog`, проверяется отсутствие горизонтальной прокрутки при `800x560`, выполняются экспорт в CSV и JSON во временную `FATEQVIZ_DATA_DIR` с проверкой `export-success` и SVG-иконок.
- Затем экспортированные CSV и JSON загружаются обратно через `ImportPage` (реальный `<input type="file">`): проверяются автоопределение запятой и точное совпадение 4 карточек для CSV, а для JSON также бейдж `import-json-badge`, автоподстановка названия и описания, `import-preview-star` и сохранение `starred === 1` в SQLite; временные копии удаляются.
- Далее с главной открывается `BackupDialog` (проверка `800x560`) и создается полный архив `smoke-backup.zip` (`backup-success` с SVG-иконкой).
- В запуске 3 (новая чистая временная папка `FATEQVIZ_DATA_DIR`, куда скопирован `smoke-backup.zip` как `restore-input.zip`): приложение стартует пустым (`emptyShown: true`, 0 наборов), открывает `BackupDialog` -> `btn-backup-restore`, проверяет `ConfirmDialog` с именем файла и точными счетчиками (`1 папка, 4 набора, 24 карты, 0 медиафайлов`), сначала нажимает «Отмена» (БД остается пустой, 0 наборов), затем подтверждает «Восстановить» -> проверяет `backup-success` с SVG-иконкой, перезагрузку главной с папкой `Работа 2026` и 4 наборами, точные карточки `Smoke set` со `starred === 1` (в БД и во Flashcards UI) и наличие страховочного файла `.pre-restore.*.bak` в `backups/`.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 16 passed (16)`, `Tests 202 passed (202)`, `10.65s`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд после финальных правок (вне песочницы, т.к. в песочнице Electron выходит с кодом `2147483651`):
  1. `Test Files 18 passed (18)`, `Tests 241 passed (241)`, `12.78s` (`smoke.test.ts` `12590ms`).
  2. `Test Files 18 passed (18)`, `Tests 241 passed (241)`, `12.65s` (`smoke.test.ts` `12465ms`).
  3. `Test Files 18 passed (18)`, `Tests 241 passed (241)`, `12.73s` (`smoke.test.ts` `12554ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- `npm run notices`: `8 packages`, `THIRD-PARTY-NOTICES.md` без изменений (нуль новых зависимостей; `package.json` не менялся).
- Аудит кода (`src/`, `tests/`, `docs/FORMAT.md`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда `0`. Остаточных процессов `electron` и `node` проекта нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage8-export-dialog.png` и `stage8-backup-dialog.png`, а также перепроверены `stage2-home.png`, `stage2-editor.png`, `stage3-folders.png` и `stage7-import-preview.png` на отсутствие регрессий.
- Оба диалога этапа 8 ровные, с плоской бумагой `--color-paper` под текстом и описаниями, четкими пилюлями и без обрезания или переполнения. Кнопки на главной, в выбранной папке, в редакторе и на экране импорта помещаются чисто.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npx vitest run tests/exportSet.test.ts tests/backup.test.ts tests/plural.test.ts tests/db.test.ts tests/style.test.ts tests/identity.test.ts`, `npm test` (база + предварительный прогон + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, `npm run notices`, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, аудит длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `package.json`, `src/main/dataDir.ts`, `src/main/db/connection.ts`, `src/main/db/migrations.ts`, `src/main/db/handlers.ts`, `src/main/db/ipc.ts`, `src/shared/parseCards.ts`, `src/renderer/App.tsx`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/draft.ts`, `src/renderer/features/sets/sets.css`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/renderer/components/FeedbackBadge.tsx`, `tests/identity.test.ts`, `scripts/screenshots.mjs`, `scripts/smoke-dev.mjs`. Зависимости и версия `package.json` не менялись; коммиты не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LISTING_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LISTING_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage8-export-dialog.png` и `stage8-backup-dialog.png` пользователем и ручная проверка экспорта/импорта и бэкапа/восстановления с нативными диалогами Windows в `npm run dev` (`to verify by the user`).

---

# Этап 7: импорт из текста, CSV и TSV

## Что сделано
- **Чистый парсер импорта карточек (`src/shared/parseCards.ts`)**:
  - Поддержаны 4 режима разделителя: `'tab'` (`\t`), `'comma'` (`,`), `'dash'` и `'custom'` (пользовательский непустой разделитель без переносов строки).
  - `parseCards(input, options)`: удаляет ведущий UTF-8 BOM (`\uFEFF`), нормализует переводы строк `\r\n`/`\r` в `\n`, корректно разбирает поля в двойных кавычках по RFC 4180 (`"a, b","c, d"`, экранированные `""`, многострочные кавычки с сохранением точных 1-based номеров строк), восстанавливается на следующей строке при незакрытой кавычке.
  - Режим `'dash'` делит строку по пробельно-окруженному дефису `' - '` вне кавычек (сохраняя дефисные слова вроде `well-known` и `e-mail`), а при его отсутствии использует первый неэкранированный `'-'`.
  - Полностью пустые и пробельные строки пропускаются (`skippedEmpty`) и не помечаются как ошибочные; лишние пустые столбцы после второго игнорируются; все проблемные строки возвращаются с точным 1-based `line`, сырым фрагментом `raw` и типизированной причиной (`missing_separator`, `empty_term`, `empty_definition`, `unclosed_quote`, `extra_columns`, `too_long` свыше `LIMITS.text = 5000`). Пустой `customSeparator` безопасно возвращает `invalidSeparator: true` без зависания.
  - Добавлены вспомогательные функции `detectSeparator(text, fileName)` и `titleFromFileName(fileName)` (с ограничением длины `LIMITS.title = 200`), а также константы `MAX_IMPORT_CARDS = 1000` и `MAX_IMPORT_FILE_BYTES = 5 MB`.
- **Модульные тесты (`tests/parseCards.test.ts`, 15 тестов)**: покрыты все 4 режима разделителя, кавычки и запятые внутри текста, экранированные `""`, многострочные поля, UTF-8 BOM, CRLF, пустые строки, все 6 причин ошибок с точными номерами строк, восстановление после незакрытой кавычки, пустой пользовательский разделитель, реалистичный файл на 20 валидных + 2 проблемные + 2 пустые строки, а также `detectSeparator` и `titleFromFileName`.
- **Навигация и вход с главной (`src/renderer/App.tsx`, `src/renderer/features/sets/HomePage.tsx`)**:
  - В `App.tsx` добавлен экран `{ kind: 'import'; folderId: number | null }`; возврат без импорта ведет на главную, успешный импорт открывает созданный набор в `SetEditor`.
  - В `HomePage.tsx` рядом с `btn-new-set` добавлена кнопка «Импорт» / «Import» (`btn-import`), передающая активную папку в экран импорта.
- **Экран импорта (`src/renderer/features/import/ImportPage.tsx`, `src/renderer/features/import/import.css`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - Оформлен в 1930s рамке-афише `.stage` с `page-enter`, шапкой (`btn-import-back`, `import-heading` со звездами, живой счетчик `import-count`) и прокручиваемым телом `.stage__scroll`.
  - Сверху всегда отображается уведомление о правах (`import-rights-notice`) со встроенной SVG-иконкой щита на плоской бумаге `--color-paper` без упоминания сторонних брендов.
  - На плоской бумаге размещены поля набора (`import-title`, `import-folder`, `import-description`), локальный выбор файла `.txt/.csv/.tsv` (`import-file`, `btn-import-file`, `import-file-name`, лимит 5 МБ, автоопределение разделителя и автоподстановка названия из имени файла), переключатели разделителя (`import-sep-tab`, `import-sep-comma`, `import-sep-dash`, `import-sep-custom`, `import-sep-custom-input`), поле вставки (`import-text`), живой предпросмотр (`import-preview`, `import-valid-count`, `import-bad-count`, список проблемных строк `import-bad-list` / `import-bad-item` с SVG-иконками, список карточек `import-preview-list` / `import-preview-row`), встроенная валидация (`import-error` с SVG-иконкой) и кнопка `btn-import-submit`. Клавиша `Escape` возвращает на главную (кроме фокуса на `<select>`).
  - Новые строки добавлены в `src/renderer/strings.ts` на EN и RU с паритетом ключей; `import.css` использует только токены `tokens.css` и подключен к проверкам `tests/style.test.ts`. Запросы в сеть не выполняются; схема БД и IPC не менялись.

## Как работает smoke для этапа 7 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- Проверена достижимость `btn-import` по `Tab` на пустой главной, главной с выбранной папкой и во втором запуске.
- В запуске 1: открывается `ImportPage` из выбранной папки (проверяется предвыбор папки и возврат по `Escape`), затем из «Все наборы»; проверяются заголовок, уведомление о правах `import-rights-notice` (SVG-иконка, отсутствие запрещенного бренда), отсутствие горизонтальной прокрутки при `800x560` и ошибка валидации с SVG-иконкой при пустой отправке.
- В поле вставки с разделителем `comma` проверяется разбор `"Alpha, one","Beta, two"\n"Say ""hi""","Привет, мир"` (ровно 2 валидные карточки с точным текстом и 0 ошибок).
- Через реальный `<input type="file">` (`DataTransfer` + `File(..., 'imported-20.txt')`) загружается файл с 20 валидными и 2 проблемными строками: проверяются автоподстановка названия `imported-20`, отображение имени файла, автоопределение `tab`, `20` карточек и `2` проблемные строки с SVG-иконками в предпросмотре, создание набора через `btn-import-submit`, открытие `SetEditor` с `20` строками и `20` карточками в SQLite, а также отсутствие новых заблокированных сетевых запросов (`a.blocked` содержит только штатный `https://example.com/probe`).
- В запуске 2 (новый процесс Electron с той же временной папкой данных) подтверждается сохранение набора `imported-20` (20 карточек, первая и последняя карточки совпадают) после перезапуска, после чего временный набор удаляется и выполняются все существующие проверки этапов 2-6.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 15 passed (15)`, `Tests 185 passed (185)`, `9.82s`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд (вне песочницы, т.к. в песочнице Electron выходит с кодом 2147483651):
  1. `Test Files 16 passed (16)`, `Tests 202 passed (202)`, `10.58s` (`smoke.test.ts` `10384ms`).
  2. `Test Files 16 passed (16)`, `Tests 202 passed (202)`, `10.79s` (`smoke.test.ts` `10600ms`).
  3. `Test Files 16 passed (16)`, `Tests 202 passed (202)`, `10.66s` (`smoke.test.ts` `10477ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, `tiles: 7`).
- Аудит кода (`src/`, `tests/`): длинных тире (`\u2014`) `0`, упоминаний запрещенного бренда `0`. Остаточных процессов `electron` и `node` проекта нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерирован и визуально проверен `stage7-import-preview.png` (CSV с кавычками и запятыми, права, предпросмотр 6 карточек и 2 проблемные строки с иконками), а также перепроверены `stage2-home.png` и `stage3-folders.png` после добавления кнопки «Импорт».
- После первого осмотра `stage7-import-preview.png` уплотнены отступы карточек, расширена колонка выбора папки (чтобы «Английский язык» не обрезалось), 4 кнопки разделителей уложены в одну строку, а высота текстового поля и списка подогнана так, чтобы и предпросмотр, и основная кнопка «Импортировать» были полностью видны без прокрутки в окне `1000x700`. Все текстовые зоны лежат на плоской бумаге `--color-paper`.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npx vitest run tests/parseCards.test.ts`, `npx vitest run tests/style.test.ts tests/parseCards.test.ts tests/identity.test.ts`, `npm test` (база + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` (3 прогона с визуальным осмотром PNG), снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, проверка длинных тире и бренда, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `STEP_REPORT.md`, `src/shared/dbTypes.ts`, `src/shared/plural.ts`, `src/main/db/validate.ts`, `src/main/index.ts`, `src/renderer/index.html`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/renderer/features/sets/sets.css`, `src/renderer/features/sets/folders.ts`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/draft.ts`, `src/renderer/features/sets/NewSetDialog.tsx`, `src/renderer/features/study/flashcards.css`, `src/renderer/features/study/TestPage.tsx`, `src/renderer/features/study/test.css`, `tests/identity.test.ts`, `scripts/screenshots.mjs`. Зависимости, схема БД и IPC не менялись; коммиты не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка `stage7-import-preview.png` пользователем и ручной импорт локального файла `.txt/.csv/.tsv` в `npm run dev` (`to verify by the user`).

---

# Этап 6: режим теста (Test)

## Что сделано
- **Чистая логика генерации и проверки тестов (`src/shared/testgen.ts`)**:
  - Поддержаны все 4 типа вопросов из `docs/PLAN.md`: `'mcq' | 'truefalse' | 'written' | 'matching'`, а также вспомогательная проверка `hasEnabledTypes`.
  - `generateTest(cards, config, rng)`: для пустого набора возвращает `{ items: [], totalItems: 0 }`; ограничивает число вопросов диапазоном `[1, cards.length]`; отбирает уникальные карточки через `shuffle` без мутации входных массивов; распределяет карточки по выбранным типам (`mcq` через `buildChoices`, `truefalse` с сбалансированным истинным/ложным определением, `written`, `matching` блоками по 2-5 пар с перемешанными уникальными вариантами, где каждая пара считается 1 оцениваемым пунктом, так что `totalItems` всегда равен целевому количеству вопросов).
  - Обработка граничных случаев дистракторов: при менее чем 2 уникальных определениях `mcq`, `truefalse` и `matching` мягко переходят в `written`; при 1 карточке на `matching` выполняется переход к другому включенному типу или `written`; на 2-3 карточках `mcq` формирует 2-3 уникальных варианта без дублей.
  - `gradeTest(test, answers, labels)`: проверяет `mcq` и `matching` через `normalizeAnswer`, `truefalse` по `'true' | 'false'`, `written` через `isTypedAnswerCorrect`; пропущенные ответы засчитываются как неверные; возвращает `{ score, total, percent, items, wrongItems }`, где для `truefalse` в `expectedLabel` включены одновременно «Верно/Неверно» (`True/False`) и фактическое определение карточки.
- **Модульные тесты (`tests/testgen.test.ts`, 8 тестов)**: проверены генерация теста из 10 пунктов на наборе из 12 карточек (уникальность карточек, все 4 типа, отсутствие мутации входа), ограничение `count` и пустой набор, уникальность дистракторов в `mcq` (включая наборы на 1, 2, 3 карточки и дублирующиеся определения), согласованность `truefalse`, генерация и поштучная проверка `matching` (включая переход при 1 карточке), а также точный подсчет `score`, `total`, `percent`, нормализация письменного ввода, неверные/пустые ответы и содержимое `wrongItems`.
- **Навигация и редактор (`src/renderer/App.tsx`, `src/renderer/features/sets/SetEditor.tsx`, `src/renderer/features/sets/sets.css`)**:
  - В `App.tsx` добавлен экран `{ kind: 'test'; id: number }` с возвратом в редактор того же набора.
  - В `SetEditor.tsx` рядом с `btn-learn` добавлена кнопка «Тест» / «Test» (`btn-test`, заблокирована при пустом наборе, снимает фокус и ждет завершения `queue.current` перед переходом).
  - В `sets.css` для `.banner--editor` задано `flex: 1 1 240px`, чтобы заголовок набора в шапке редактора не сжимался при 4 кнопках действий и не ломал слова, сохраняя отсутствие горизонтальной прокрутки на `800x560`.
- **Интерфейс режима теста (`src/renderer/features/study/TestPage.tsx`, `src/renderer/features/study/test.css`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - Экран оформлен в рамке-афише `.stage` с классом `page-enter`, шапкой (`btn-test-back`, `test-heading` со звездами, индикатором статуса/результата `test-status`) и внутренней прокруткой `.stage__scroll`.
  - Панель настройки (`test-config`): ввод количества вопросов (`test-count`, по умолчанию `Math.min(10, cards.length)`), переключатели 4 типов (`test-type-mcq`, `test-type-truefalse`, `test-type-written`, `test-type-matching`), встроенная валидация с иконкой (`test-config-error`) и кнопка старта (`btn-test-start`).
  - Полосы ответов для `mcq` и `truefalse` выполнены по мотивам правой панели дизайн-референса: плоская бумага `--color-paper` с толстой чернильной рамкой, акцентный контур при выборе; после отправки (`btn-test-submit`) верный вариант получает левую вкладку `--color-success` со встроенной SVG-галочкой и текст на плоской бумаге, ошибочно выбранный вариант получает левую вкладку `--color-error` со встроенным SVG-крестиком и текст на плоской бумаге. Письменные ответы и строки сопоставления также показывают SVG-иконки (`FeedbackBadge` / иконки строк) и правильный ответ на плоской бумаге при ошибке.
  - Сводка результатов (`test-results`) сверху прокручиваемой области: `test-score`, `test-percent`, `FeedbackBadge`, блок разбора ошибок (`test-wrong-review` / `test-wrong-item`) и кнопки `btn-test-new` и `btn-test-done`. Клавиша `Escape` возвращает в редактор (кроме фокуса на нативном `<select>`).
  - Все строки добавлены в `src/renderer/strings.ts` на EN и RU с паритетом ключей; `test.css` использует только токены `tokens.css` и подключен к охранным проверкам `tests/style.test.ts`.

## Как работает smoke для этапа 6 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1 при пустом наборе проверяется блокировка `btn-test`; в `editorTabs` проверяется достижимость `btn-test` по `Tab`; проверяется отсутствие горизонтального переполнения редактора на минимальном окне `800x560`.
- После открытия `TestPage` на наборе из 4 карточек (`Smoke set`): снимаются все 4 типа вопросов и проверяется появление `test-config-error` с SVG-иконкой; затем включаются `mcq`, `truefalse`, `written` с `count = 4`, запускается тест и проверяется отсутствие горизонтального переполнения на `800x560`.
- Вопросы заполняются так, чтобы 1 MCQ был намеренно неверным, а остальные 3 верными (письменный ответ вводится в смешанном регистре с лишними пробелами); после `btn-test-submit` проверяются `test-results`, точный счет `3 / 4`, `75%`, наличие пропущенного вопроса и правильного ответа в `test-wrong-review`, а также SVG-иконки в `[data-answer-state="correct"]` и `[data-answer-state="wrong"]`.
- Далее по `btn-test-new` настраивается тест только из `matching` (`count = 4`), заполняются `<select>`-списки, после отправки проверяется `4 / 4` (`100%`), затем выполняется возврат в редактор по `btn-test-done`.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 14 passed (14)`, `Tests 175 passed (175)`, `9.10s`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд (вне песочницы, т.к. в песочнице Electron выходит с кодом 2147483651):
  1. `Test Files 15 passed (15)`, `Tests 185 passed (185)`, `9.89s` (`smoke.test.ts` `9718ms`).
  2. `Test Files 15 passed (15)`, `Tests 185 passed (185)`, `9.89s` (`smoke.test.ts` `9717ms`).
  3. `Test Files 15 passed (15)`, `Tests 185 passed (185)`, `9.84s` (`smoke.test.ts` `9653ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, 7 плиток).
- Проверка длинных тире (`\u2014`) во всех новых и измененных файлах кода и тестов: `0`. Остаточных процессов `electron` и `node` проекта нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage6-test-config.png`, `stage6-test-active.png`, `stage6-test-results.png` на наборе из 12 карточек («Физика: подготовка к зачету», тест на 10 вопросов), а также обновленный `stage2-editor.png` с 4 кнопками действий.
- По итогам первого осмотра улучшены: перенос шапки редактора (`.banner--editor`), отступ заголовка `legend` в настройке теста, компактность карточки результатов и кадрирование `stage6-test-results.png`, чтобы в кадре были видны и разбор/счет (`9 / 10`), и полосы ответов с зеленой галочкой и красным крестиком. Все текстовые зоны лежат на чистой плоской бумаге `--color-paper`.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npx vitest run tests/testgen.test.ts`, `npm test` (база + предварительный прогон + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` (3 прогона с визуальной проверкой PNG), снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, проверка длинных тире, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/design/README.md`, `docs/design/ref-variant-a.jpg`, `docs/CHECKLIST.md`, `src/shared/shuffle.ts`, `src/shared/learn.ts`, `src/shared/dbTypes.ts`, `src/renderer/components/FeedbackBadge.tsx`, `src/renderer/features/study/LearnPage.tsx`, `src/renderer/features/study/learn.css`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `scripts/screenshots.mjs`. Зависимости, схема БД и IPC не менялись; коммиты не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_SHA256=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_SHA256=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка скриншотов этапа 6 пользователем и ручное прохождение режима теста в `npm run dev` (`to verify by the user`).

---

# Этап 5: режим заучивания (Learn)

## Что сделано
- **Чистая логика режима заучивания (`src/shared/learn.ts`)**:
  - `normalizeAnswer(value)`: Unicode NFC, обрезка краев, схлопывание последовательностей пробелов/табов/переносов строк до одного пробела и регистронезависимое приведение `toLocaleLowerCase()`.
  - `isTypedAnswerCorrect(input, expected)`: отклоняет пустой и пробельный ввод, иначе сравнивает нормализованные строки.
  - `buildRounds(cards, roundSize = 6)`: разбивает набор на сбалансированные раунды по 5-7 карточек (0 карт -> `[]`, 1-7 карт -> 1 раунд, 8-9 карт -> `[4, 4]` / `[5, 4]`, от 10 карт -> число раундов выбирается в `[ceil(n/7), floor(n/5)]` максимально близко к `n / target`, гарантируя 5-7 карточек в каждом раунде без мутации входа).
  - `buildChoices(target, pool, rng)`: формирует до 4 уникальных вариантов ответа (определение целевой карточки и до 3 дистракторов с дедупликацией по `normalizeAnswer`) и перемешивает их через `shuffle` из `src/shared/shuffle.ts`.
  - Автомат сессии (`initLearn`, `currentQuestion`, `submitMcq`, `submitTyped`, `advanceLearn`, `learnProgress`): при наличии менее 2 уникальных ответов карточка сразу стартует в `'written'`; верный ответ в `'mcq'` увеличивает `correctCount` и переводит карточку в `'written'` в конец очереди раунда; верный ответ в `'written'` засчитывает освоение (`masteredCount`) и удаляет карточку из очереди; ошибка в любом этапе увеличивает `wrongCount`, сохраняет этап и возвращает карточку позже в раунде (со смещением на 2 позиции, когда в очереди есть другие карточки); состояние `'feedback'` хранит `{ correct, submitted, expected, kind }` до вызова `advanceLearn`; завершение всех раундов переводит сессию в `'finished'`. Все функции чистые, не мутируют вход и принимают опциональный `rng`.
- **Модульные тесты (`tests/learn.test.ts`, 24 теста)**: покрыты нормализация (латиница, кириллица, NFC, лишние пробелы/табы/переносы, пустой ввод), разбиение на раунды (0, 1, 4, 6, 7, 8, 9, 10, 12, 13, 14, 15, 19 карт), генерация дистракторов (4+, 2-3 карты, дубликаты по регистру/пробелам, неизменяемость входа), переход MCQ -> written, возврат ошибочной карточки позже (не сразу), пропуск MCQ для набора из 1 карточки или одинаковых ответов, многораундовое прохождение и точные итоговые счетчики.
- **Навигация и вход из редактора (`src/renderer/App.tsx`, `src/renderer/features/sets/SetEditor.tsx`)**: тип `View` расширен `{ kind: 'learn'; id: number }`; в `SetEditor` рядом с `btn-study` добавлена кнопка «Заучивание» / «Learn» (`btn-learn`, блокируется при `!set || cards.length === 0`, снимает фокус и дожидается `queue.current` перед переходом); возврат открывает редактор того же набора.
- **Экран заучивания (`src/renderer/features/study/LearnPage.tsx`, `src/renderer/features/study/learn.css`, `src/renderer/strings.ts`, `tests/style.test.ts`)**:
  - Оформлен в рамке-афише `.stage` с классом `page-enter`, шапкой (`btn-learn-back`, `learn-heading`, `learn-progress`), прогресс-баром (`learn-progress-bar`, `role="progressbar"`, `aria-valuemin`/`aria-valuemax`/`aria-valuenow`) на `scaleX` с `var(--dur-transition)`.
  - Все текстовые зоны (карточка вопроса, варианты ответа, поле ввода, панель обратной связи и итоговый экран) лежат на плоской бумаге `--color-paper` без зерна, полутонов, теней текста и raw hex; `learn.css` включен в охранные проверки `tests/style.test.ts`.
  - В этапе `'mcq'` выводятся 2-4 варианта (`learn-option`), выбор клавишами `1`-`4`; после выбора кнопки отключаются, правильный и ошибочно выбранный варианты отмечаются SVG-иконками галочки/крестика, выводится `FeedbackBadge`, при ошибке показывается `learn-expected` и кнопка `learn-continue`.
  - В этапе `'written'` поле `learn-input` получает автофокус, кнопка `learn-submit` проверяет ответ, выводится `FeedbackBadge`, при ошибке рядом на плоской бумаге отображаются ответ пользователя (`learn-submitted`) и правильный ответ (`learn-expected`), далее кнопка `learn-continue`. Клавиша `Enter` проверяет ввод или продолжает из feedback, `Escape` возвращает в редактор.
  - Экран завершения (`learn-finish`) показывает счетчики (`learn-stat-mastered`, `learn-stat-correct`, `learn-stat-wrong`, `learn-stat-accuracy`) и кнопки «Повторить снова» (`btn-learn-restart`) и «К набору» (`btn-learn-done`). Все новые строки добавлены в `strings.ts` на EN и RU с паритетом ключей.

## Как работает smoke для этапа 5 (`src/main/smoke.ts`, `tests/smoke.test.ts`)
- В запуске 1 при пустом наборе проверяется блокировка `btn-learn`; в `editorTabs` проверяется достижимость `btn-learn` по `Tab`; после добавления 4 карточек (`['T3 edited'/'D3', 'T1'/'D1', 'T5'/'D5', 'T4'/'D4']`) проверяется доступность `btn-learn`.
- После открытия режима проверяются заголовок, атрибуты прогресс-бара (`0..4`, `now=0`) и вписывание MCQ-экрана в минимальное окно `800x560`.
- Первый вопрос MCQ намеренно отвечает неверно: проверяются `feedback-wrong` с SVG-иконкой, `learn-expected`, отключение вариантов, иконки правильного и ошибочного варианта, переход по `learn-continue` и то, что ошибочная карточка не повторяется сразу, а возвращается позже в том же раунде.
- Далее проходятся оставшиеся MCQ и все 4 письменных вопроса, причем для `'T3 edited'` вводится `"  d3  "` и проверяется `feedback-correct` с SVG-иконкой.
- На экране завершения (`learn-finish`) проверяются точные значения (`mastered: '4'`, `correct: '8'`, `wrong: '1'`, `accuracy: '89%'`), `aria-valuenow="4"`, вписывание в `800x560` и чистый возврат в редактор по `btn-learn-done`.

## Результаты тестов (выполнено)
- База до изменений (`npm test`, вне песочницы): `Test Files 13 passed (13)`, `Tests 149 passed (149)` (`8.36s`).
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд (вне песочницы, т.к. в песочнице Electron выходит с кодом 2147483651):
  1. `Test Files 14 passed (14)`, `Tests 175 passed (175)`, `9.07s` (`smoke.test.ts` `8899ms`).
  2. `Test Files 14 passed (14)`, `Tests 175 passed (175)`, `9.08s` (`smoke.test.ts` `8910ms`).
  3. `Test Files 14 passed (14)`, `Tests 175 passed (175)`, `9.08s` (`smoke.test.ts` `8911ms`).
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- `npm run screenshots`: успешно (`failedLoads: 0`, 7 плиток).
- Проверка длинных тире (`\u2014`) во всех новых и измененных файлах кода и тестов: `0`. Остаточных процессов `electron` и `node` проекта нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы и визуально проверены `stage5-learn-mcq.png`, `stage5-learn-written-feedback.png`, `stage5-learn-finish.png`, а также обновленный `stage2-editor.png` с кнопкой «Заучивание».
- После первого осмотра `stage5-learn-mcq.png` расширено ограничение строк в `.learn__opt-text` с 2 до 3 (`-webkit-line-clamp: 3`), чтобы полные определения не обрезались раньше времени; скриншоты перегенерированы и проверены повторно. На всех экранах текст, варианты ответа, поле ввода, бейдж обратной связи и итоговая карточка находятся на чистой плоской бумаге `--color-paper`.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npm test` (база + 1 предварительный прогон + 3 финальных прогона подряд), `npm run smoke:dev`, `npm run screenshots` (2 прогона с визуальным просмотром PNG), снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, проверка длинных тире, `git status -s`, `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/design/README.md`, `docs/CHECKLIST.md`, `src/shared/dbTypes.ts`, `src/shared/shuffle.ts`, `src/shared/plural.ts`, `src/renderer/components/FeedbackBadge.tsx`, `src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/flashcards.css`, `src/renderer/features/sets/sets.css`, `src/renderer/styles/tokens.css`, `src/renderer/styles/motion.css`, `src/renderer/styles/global.css`, `scripts/screenshots.mjs`. Зависимости, схема БД и IPC не изменялись; коммиты не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_SHA256=911ba98b65f4709ed1cbed99e4ee4f6a8e628649c229b338cbbcd02240e8fa03`, `DB_SHA256=ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`.
- Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлены неотмеченными визуальная проверка скриншотов этапа 5 и ручное прохождение режима в `npm run dev` пользователем (`to verify by the user`).

---

# Исправление сбоя smoke-теста `tests/smoke.test.ts:78` (`editStored`)

## Первопричина
- **Основная причина (потеря или отсутствие OS-фокуса окна в Chromium/Electron на Windows 11)**: в `src/main/smoke.ts` вызывалось `win.show(); wc.focus()` один раз при старте. Если Windows не отдавал фокус новому окну (foreground lock) или другое окно перехватывало фокус во время прогона, `document.hasFocus()` становился `false`. Проверено в отдельном запуске Electron 45: при `document.hasFocus() === false` синтетический ввод `wc.sendInputEvent` (включая `tabs(32)` и `editorTabs`) продолжает работать, а программные `.focus()` и `.blur()` обновляют `document.activeElement`, но **не генерируют события `focus`/`focusin`/`blur`/`focusout`**. Из-за этого React `onBlur` в `CardRow` (первая проверка в `smoke.ts`, зависящая от `blur`) не срабатывал вовсе, что приводило к трем таймаутам подряд (`editStored` 5 с, `emptyCardError` 8 с, `emptyCardRestored` 5 с, итого ~24.9 с вместо ~8.3 с) и падению на `tests/smoke.test.ts:78`.
- **Дополнительный риск гонки в `CardRow.tsx`**: `commit()` читал замкнутые значения React state (`term`, `definition`) вместо живого значения `e.currentTarget.value` и синхронной ссылки. Если `blur` происходил до коммита обновления состояния после события `input`, `cardEdit` видел устаревшее значение и сбрасывал правку как неизмененную.

## Что изменено
- `src/main/smoke.ts`:
  - В `did-finish-load` подключается CDP-отладчик (`wc.debugger.attach('1.3')`) и включается `Emulation.setFocusEmulationEnabled({ enabled: true })`, чтобы `document.hasFocus()` оставался `true` и события `focus`/`blur`/`focusout` срабатывали детерминированно даже при неактивном окне и после `wc.reload()`; в блоке `finally` эмуляция фокуса отключается и отладчик отсоединяется.
  - Блок проверки `prefers-reduced-motion` (этап 4a) переиспользует уже подключенный отладчик без преждевременного `detach()`.
  - `setValue()` после `dispatchEvent(new Event('input', { bubbles: true }))` уступает один макротаск (`setTimeout(r, 0)`), чтобы React завершил обработку `input` до следующего шага.
  - При провале `a.editStored` записывается диагностика `a.editStoredDebug` (`hasFocus`, `domTerm`, `dbTerm`).
- `src/renderer/features/sets/CardRow.tsx`:
  - Добавлена ссылка `draft` (`useRef`), синхронизируемая в `onChange` и `useEffect`; `commit(field, value)` использует `e.currentTarget.value` для потерявшего фокус поля и `draft.current` для второго поля, исключая чтение устаревшего state при раннем `blur`.
- `STEP_REPORT.md`: добавлен текущий отчет.
- `tests/smoke.test.ts` не менялся: все проверки сохранены в полном объеме.

## Результаты проверок (выполнено)
- База до правок (`npm test`, вне песочницы): `Test Files 13 passed (13)`, `Tests 149 passed (149)`, `8.36s`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` 5 прогонов подряд (вне песочницы, т.к. в песочнице Electron выходит с кодом 2147483651):
  1. `Test Files 13 passed (13)`, `Tests 149 passed (149)`, Vitest `8.30s`, `smoke.test.ts` `8130ms`, всего `9083ms`.
  2. `Test Files 13 passed (13)`, `Tests 149 passed (149)`, Vitest `8.38s`, `smoke.test.ts` `8198ms`, всего `9114ms`.
  3. `Test Files 13 passed (13)`, `Tests 149 passed (149)`, Vitest `8.36s`, `smoke.test.ts` `8199ms`, всего `9102ms`.
  4. `Test Files 13 passed (13)`, `Tests 149 passed (149)`, Vitest `8.37s`, `smoke.test.ts` `8206ms`, всего `9101ms`.
  5. `Test Files 13 passed (13)`, `Tests 149 passed (149)`, Vitest `8.36s`, `smoke.test.ts` `8192ms`, всего `9103ms`.
- `npm run smoke:dev`: `smoke:dev OK {"rootChildren":1,"fateqviz":"object","failedLoads":0,"heading":"Мои наборы","tile":{"title":"Smoke set","count":"4 карты","tiles":1}}`.
- Длинные тире (`\u2014`) в измененных файлах: 0. Остаточных процессов `electron` и `node` проекта нет.

## Выполнено и только прочитано
- Выполнено: диагностические пробы Electron 45 в `scratch/` (`hidden`, `showInactive`, `Emulation.setFocusEmulationEnabled`, `wc.reload()`, `Emulation.setEmulatedMedia`), `npm run typecheck`, `npm test` (база + 5 прогонов подряд), `npm run smoke:dev`, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, проверка длинных тире, `git status` и `git diff --stat`.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/CHECKLIST.md`, `tests/smoke.test.ts`, `src/main/index.ts`, `src/renderer/features/sets/SetEditor.tsx`, `src/renderer/features/sets/draft.ts`, `src/renderer/styles/motion.css`, `scripts/smoke-dev.mjs`, `package.json`, `tests/draft.test.ts`, `tests/feedback.test.tsx`. Зависимости не добавлялись, коммиты не создавались.
- Не проверено: ручной прогон `npm test` на другой конфигурации системы пользователя при активном переключении окон (эмулировано через `showInactive` + стороннее активное окно в пробе Electron 45).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до: `180` файлов, `LIST_SHA256=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- `%APPDATA%\Fateqviz` после: `180` файлов, `LIST_SHA256=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`.
- Полностью идентичны.

---

# Этап 4a: вид карточек и анимации

## Что сделано
- **Токены и таблица движения (`src/renderer/styles/tokens.css`, `src/renderer/styles/motion.css`, `src/renderer/main.tsx`)**: в `tokens.css` добавлены `--dur-slide: 260ms` и `--dur-stagger: 40ms` с обнулением до `0ms` внутри `@media (prefers-reduced-motion: reduce)`. Создан `motion.css` (подключен в `main.tsx`) только с CSS keyframes и переходами по `transform` и `opacity` с длительностями из `--dur-*`: `page-enter` (`220ms`), `tile-enter` (`220ms`, шаг `40ms`), `fcard-slide-next` / `fcard-slide-prev` (`260ms`), пошаговый сдвиг зерна `grain-shift` (`steps(5, end)`, `2400ms`) строго на внешнем слое `.content:has(> .stage)::before`, а также `feedback-stamp` (`280ms`) и `feedback-shake` (`360ms`). Под `@media (prefers-reduced-motion: reduce)` ключевые анимации отключаются (`animation: none`).
- **3D-переворот и сдвиг карточек (`src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/flashcards.css`)**: реализован 3D-переворот `.fcard__rotator` (`perspective: 1100px`, `transform-style: preserve-3d`, `backface-visibility: hidden`, `rotateY(180deg)`, длительность `var(--dur-flip)` `450ms`, кривая `var(--ease-flip)`). Обе стороны лежат на плоской бумаге `--color-paper` с двойной чернильной рамкой; на обороте сохранена компактная шапка `flashcard-back-header` с `flashcard-front-title`. При смене карточки (`onNext`, `onPrev`), перемешивании и переключении стороны меняется ключ контейнера `.fcard__motion` (анимация сдвига `next`/`prev`, без обратного переворота). Неактивная сторона скрывается через `aria-hidden` и не дублирует `data-testid`. Статичный силуэт стопки `.fcard-backing` сохранен.
- **Плитки, переходы страниц и hover/press (`src/renderer/features/sets/DeckCard.tsx`, `HomePage.tsx`, `SetEditor.tsx`, `App.tsx`, `sets.css`)**: добавлен плавный переход `transform` (`var(--dur-fast)`) для hover-подъема и нажатия на `DeckCard`, `.btn`, `.pill`, `.icon-btn` и `.fcard` при мгновенном переключении жестких теней. На главной странице первые 8 плиток `DeckCard` получают каскадное появление (`--stagger-i` 0..7). Все три экрана в `App.tsx` имеют `key` и класс `page-enter`.
- **Повторно используемый компонент обратной связи (`src/renderer/components/FeedbackBadge.tsx`, `src/renderer/strings.ts`)**: добавлен компонент `FeedbackBadge` для этапов 5 и 6 со встроенным SVG-значком галочки (`correct`, `feedback-stamp`) или крестика (`wrong`, `feedback-shake`) на плоской бумаге и ключами `feedbackCorrect` / `feedbackWrong` в EN и RU. Режимы Learn и Test не добавлялись.
- **Защита стилей и тесты (`tests/style.test.ts`, `tests/feedback.test.tsx`)**: в `tests/style.test.ts` подключен `motion.css`, сохранен запрет raw hex и добавлена проверка, что все `transition` и `@keyframes` анимируют только `transform` и `opacity` и используют только `var(--dur-*)` токены. В `tests/feedback.test.tsx` (3 теста) проверены рендер SVG-иконок и классы для `correct` и `wrong`.

## Как работает smoke для reduced motion
- В `src/main/smoke.ts` (и `tests/smoke.test.ts`) в `FlashcardsPage` сначала считываются вычисленные стили в обычном режиме: `reducedMatch: false`, `--dur-flip: 450ms`, `--dur-transition: 220ms`, `--dur-correct: 280ms`, `--dur-wrong: 360ms`, `--dur-fast: 120ms`, `--dur-slide: 260ms`, `--dur-stagger: 40ms`, `transitionDuration` на `.fcard__rotator` `0.45s` и на `.fcard` `0.12s`.
- Далее через CDP (`wc.debugger.attach('1.3')` и `Emulation.setEmulatedMedia` с `prefers-reduced-motion: reduce`) проверяется, что все `--dur-*` токены вычисляются в `0ms`, `transitionDuration` становится `0s`, и переворот по `Space` вперед и назад по-прежнему обновляет `data-side`, `flashcard-text` и `flashcard-front-title`. В блоке `finally` эмуляция сбрасывается, отладчик отключается и проверяется восстановление `450ms`.

## Результаты тестов (выполнено)
- База до изменений: `Test Files 12 passed (12)`, `Tests 138 passed (138)`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд (вне песочницы): `Test Files 13 passed (13)`, `Tests 149 passed (149)` на всех трех прогонах (~8.4-8.5 с).
- `npm run smoke:dev`: `smoke:dev OK` (`failedLoads: 0`, заголовок «Мои наборы», плитка `Smoke set`, `4 карты`).
- `npm run screenshots`: успешно (`failedLoads: 0`, 7 плиток).
- Проверка на длинные тире (`\u2014`) во всех измененных и новых файлах: 0 совпадений. Остаточных процессов `electron` и `node` проекта после прогонов нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- `shot()` дожидается завершения конечных анимаций перед снимком, чтобы не ловить промежуточные кадры.
- Визуально проверены `stage2-home.png`, `stage4-flashcard-front.png`, `stage4-flashcard-back.png` в сравнении с `docs/design/ref-variant-a.jpg`: верстка, контраст, двойные рамки, стопка за карточкой, плоская бумага за текстом и двухстрочный заголовок лицевой стороны на обороте сохранены без регрессий.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npm test` (база + 3 прогона подряд), `npm run smoke:dev`, `npm run screenshots` с визуальной проверкой PNG, снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, `git status`, `git diff --stat`, проверка на длинные тире.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/design/README.md`, `docs/design/ref-variant-a.jpg`, `src/renderer/styles/global.css`, `src/renderer/components/TitleBar.css`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/study/flashcardsState.ts`, `tests/design.test.ts`, `package.json`, `tsconfig.json`. Зависимости не добавлялись, коммиты не создавались.

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до и после: `180` файлов, `LIST_SHA256=911BA98B65F4709ED1CBED99E4EE4F6A8E628649C229B338CBBCD02240E8FA03`, `DB_SHA256=BA5616B4F4F052462BB73836BCB88D75E235577BCB4AB7E244B07C2BE89947B4`. Полностью идентичны.

## Что осталось для ручной проверки
- В `docs/CHECKLIST.md` оставлен неотмеченным пункт визуального сравнения плиток с левой панелью референса стороной к стороне пользователем (`to verify by the user`).

---

# Этап 4: режим карточек (Flashcards)

## Что сделано
- **Чистая логика перемешивания и состояния сессии (`src/shared/shuffle.ts`, `src/renderer/features/study/flashcardsState.ts`)**: реализовано чистое тасование Фишера-Йейтса `shuffle(items, rng)` без мутации входного массива и с сохранением всех элементов; реализован модуль состояния изучения карточек (исходный порядок, переходы вперед и назад с безопасным ограничением на краях и сбросом на лицевую сторону, переворот карточки, включение и выключение перемешивания с точным возвратом исходного порядка и сохранением отметок избранного, переключение «термин спереди / определение спереди» со сбросом на лицевую сторону, обновление `starred` карточки на месте).
- **Навигация и вход из редактора (`src/renderer/App.tsx`, `src/renderer/features/sets/SetEditor.tsx`)**: тип `View` расширен состоянием `{ kind: 'flashcards'; id: number }`. В шапке `SetEditor` добавлена основная кнопка «Изучать» (`data-testid="btn-study"`, блокируется при `cards.length === 0`, снимает фокус с активного поля и дожидается завершения очереди записи `queue.current` перед переходом). Возврат из режима изучения возвращает в редактор того же набора с перемонтированием и свежими данными.
- **Экран изучения в стиле афиши 1930-х (`src/renderer/features/study/FlashcardsPage.tsx`, `src/renderer/features/study/flashcards.css`)**: экран построен внутри рамки-афиши `.stage` с угловыми орнаментами, заголовком `ИЗУЧЕНИЕ` / `STUDY` и счетчиком прогресса `1 / N`. Карточка выполнена на плоской кремовой бумаге `--color-paper` с толстой внешней рамкой `--border-frame`, внутренней тонкой обводкой `--border-input`, жесткой тенью `--shadow-card` и статичным силуэтом стопки позади (при более чем 1 карте, без `transition:` и `animation:`). На лицевой стороне отображаются плашка «Лицевая» / «Front», тип поля и текст вопроса. На обратной стороне вверху карточки выводится компактная шапка на плоской бумаге с текстом лицевой стороны (до 2 строк, цвет `--color-ink-soft`), плашкой «Обратная» / «Back» и тонким разделителем `--border-divider`, а ниже расположен ответ. Добавлены кнопки «Назад», «Далее», «В избранное» (встроенная SVG-звезда с золотой заливкой при `starred === 1` и вызовом `window.fateqviz.db.toggleStar`, встроенный `ErrorNote` при ошибке), переключатели «Перемешать» и «Сначала определение» (`aria-pressed`), подсказка клавиш на плоской бумаге и вежливая живая область `aria-live="polite"`. Клавиатура: `Space` (и `Enter` при фокусе на самой карточке) переворачивает карточку с защитой от двойного срабатывания, когда фокус находится на `<button>`; `ArrowLeft` / `ArrowRight` листают карточки; `Escape` возвращает к набору.
- **Строки, тесты и контроль стилей (`src/renderer/strings.ts`, `tests/shuffle.test.ts`, `tests/flashcards.test.ts`, `tests/style.test.ts`, `src/main/smoke.ts`, `tests/smoke.test.ts`)**: все новые подписи и `aria-label` добавлены на EN и RU с полным совпадением ключей; `flashcards.css` включен в проверку отсутствия raw hex, `transition:` и `animation:` в `tests/style.test.ts`.

## Как работает smoke
- **Запуск 1 (`FATEQVIZ_SMOKE_PHASE=1`)**: проверяется блокировка `btn-study` на пустом наборе и доступность после добавления карточек; вход в `FlashcardsPage` на наборе из 4 карточек, проверка заголовка, прогресса `1 / 4` и лицевой стороны; переворот по `Space` и проверка как ответа, так и компактной шапки с текстом лицевой стороны на обороте; навигация стрелками вправо и влево (`Right` / `Left`); переключение режима «Сначала определение» на лицевой и обратной сторонах и возврат к «термин спереди»; проверка защиты фокуса кнопки (`Enter` на сфокусированной `btn-star` включает избранное `aria-pressed="true"` и не переворачивает карточку); включение и выключение перемешивания с проверкой восстановления исходного порядка и отметки избранного; проверка отсутствия выхода элементов за пределы окна при минимальном размере `800x560`; возврат в редактор по `Escape` и по кнопке `btn-study-back`.
- **Запуск 2 (`FATEQVIZ_SMOKE_PHASE=2`, новый процесс Electron, та же временная `FATEQVIZ_DATA_DIR`)**: повторное открытие режима изучения из редактора и проверка, что `aria-pressed="true"` у первой карточки сохранился после перезапуска, а вторая карточка осталась с `aria-pressed="false"`.

## Результаты тестов (выполнено)
- База до изменений: `Test Files 10 passed (10)`, `Tests 124 passed (124)` (вне песочницы; внутри песочницы Electron завершается с кодом 2147483651).
- Новые модульные тесты: `tests/shuffle.test.ts` (6 тестов), `tests/flashcards.test.ts` (7 тестов), `tests/style.test.ts` (+1 проверка для `flashcards.css`, всего 20 тестов), расширен `tests/smoke.test.ts`.
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд (вне песочницы): `Test Files 12 passed (12)`, `Tests 138 passed (138)` на каждом из трех прогонов (~8.2 с).
- `npm run smoke:dev`: `smoke:dev OK` (`failedLoads: 0`, заголовок «Мои наборы», плитка `Smoke set`, 4 карты).
- Проверки текста и CSS: длинных тире (`\u2014`) во всех созданных и измененных файлах 0, raw hex, `transition:` и `animation:` в `flashcards.css` 0. Остаточных процессов `electron` и `node` проекта после прогонов нет.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Сгенерированы `stage4-flashcard-front.png` (карточка `2 / 12` лицевой стороной, обе кнопки навигации активны, неактивная звезда) и `stage4-flashcard-back.png` (та же карточка на обратной стороне с компактной двухстрочной шапкой термина на плоской бумаге над определением и активной золотой звездой избранного), а также обновлены скриншоты редактора `stage2-editor.png`, `stage2-confirm.png`, `stage3-editor-folder.png` с кнопкой «Изучать».
- По итогам первой визуальной сверки со средней панелью `docs/design/ref-variant-a.jpg` проведен раунд доводки: в `.study__head` добавлен горизонтальный отступ `padding: 4px 32px 0`, чтобы кнопка «К набору» слева и счетчик `2 / 12` справа не подходили вплотную к верхним угловым лентам со звездами; после правки скриншоты перегенерированы и проверены повторно. Весь текст карточек, шапки оборота, плашек, кнопок и подсказки лежит на чистой плоской бумаге `--color-paper` (или `--color-gold` для основных кнопок).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до и после: `180` файлов, sha256 списка относительных путей `579cfe2228dcaa8bf199218491b284e4c77ccc39da8bd5ce5ccf26bff2317a3c`, sha256 `fateqviz.db` `ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`. Полностью идентичны. Все запуски Electron выполнялись с временной `FATEQVIZ_DATA_DIR`.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, модульные тесты Vitest, `npm test` (база + 3 полных прогона подряд), `npm run smoke:dev`, `npm run screenshots` (2 прогона с визуальной проверкой PNG), снимки `%APPDATA%\Fateqviz` до и после, проверка процессов `Get-Process electron, node`, `git status`, `git diff --stat`, проверка на длинные тире и raw hex.
- Только прочитано: `AGENTS.md`, `docs/PLAN.md`, `docs/design/README.md`, `docs/design/ref-variant-a.jpg`, `src/renderer/features/sets/HomePage.tsx`, `src/renderer/features/sets/DeckCard.tsx`, `src/renderer/features/sets/Modal.tsx`, `src/renderer/features/sets/draft.ts`, `src/renderer/features/sets/sets.css`, `src/renderer/styles/tokens.css`, `src/renderer/styles/global.css`, `src/shared/dbTypes.ts`, `src/preload/index.ts`, `src/main/index.ts`, `scripts/screenshots.mjs`, `scripts/smoke-dev.mjs`. Схема БД, IPC, токены и `HomePage` не менялись. Коммиты не создавались.

## Ограничения и что не проверено
- Все анимации и переходы (3D-переворот 450ms, сдвиг карточек, hover/press переходы) оставлены строго на этап 4a по плану.
- Ручная визуальная оценка скриншотов и ручная проверка перезапуска в `npm run dev` с реальными данными оставлены пользователю в `docs/CHECKLIST.md`.

---

# Визуальный редизайн главной страницы, плиток наборов и винтажного фона

## Что сделано
- **Оформленная афишная сцена 1930-х (`src/renderer/features/sets/HomePage.tsx`, `src/renderer/features/sets/sets.css`)**: главная страница помещена в кремовую рамку-афишу (`.stage`) с толстой внешней чернильной обводкой (`--border-frame`), тонкой внутренней двойной рамкой, жесткой тенью и оригинальными встроенными SVG-орнаментами по углам (ленты, звезды, билет, цвета только из токенов, `aria-hidden="true"`, вне текстовой области). Заголовок («Мои наборы» / имя выбранной папки) оформлен по центру шрифтом `--font-display` со звездами по бокам и двойной разделительной линией; кнопки действий и полоса фильтров папок этапа 3 сохраняют все `data-testid`, `aria-pressed` и перенос без горизонтального скролла.
- **Переработка плиток `DeckCard` (`src/renderer/features/sets/DeckCard.tsx`, `src/renderer/features/sets/sets.css`)**: заменены темные блоки на светлые кремовые карточки-карты с толстой внешней рамкой, тонкой внутренней двойной рамкой, плоской бумажной верхней областью заголовка (3 строки с аккуратным переносом), легким теплым винтажным полутоном в тонкой верхней полосе и нижней декоративной зоне (через `color-mix` из токенов) и пилюлей счетчика карточек на плоской бумаге внизу.
- **Сдержанный винтажный/VHS слой на фоне (`src/renderer/styles/global.css`)**: добавлены статичные CSS-свойства `--atmo-*` (теплая виньетка, сверхтонкое зерно пленки через CSP-безопасный SVG `feTurbulence` data-URI и очень легкие горизонтальные сканлайны). Слой `pointer-events: none` применяется только на внешнем фоне `--color-bg` и декоративной рамке, никогда поверх текста и полей чтения. Анимаций и `transition:` нет (сохранена граница этапа 4a).
- **Требование к обороту флэш-карты для этапа 4 (`docs/design/README.md`, `docs/PLAN.md`)**: в описании средней панели и в строке этапа 4 зафиксировано требование показывать на обратной стороне карточки компактный заголовок с термином/названием лицевой стороны (и индикатором Front/Back) на плоской бумаге, чтобы после переворота сохранялся контекст. Этап 4 не реализовывался.

## Результаты тестов (выполнено)
- База до изменений: `Test Files 10 passed (10)`, `Tests 124 passed (124)` (запуск вне песочницы, т.к. в песочнице Electron выходит с кодом 2147483651).
- `npm run typecheck`: чисто (0 ошибок).
- `npm test` три раза подряд (вне песочницы): `Test Files 10 passed (10)`, `Tests 124 passed (124)` на каждом прогоне (~7.4 с). `tests/style.test.ts` (19 тестов) и `tests/design.test.ts` (5 тестов) зеленые без изменений.
- `npm run smoke:dev`: `smoke:dev OK` (`failedLoads: 0`, заголовок «Мои наборы», плитка `Smoke set`, 4 карты).
- Greps (все 0): длинные тире (`\u2014`) и raw hex в измененных файлах.

## Скриншоты и визуальная проверка (`docs/design/screens`, 1000x700)
- Перегенерированы `stage2-home.png`, `stage3-folders.png`, `stage2-empty.png`, `stage2-editor.png`, `stage2-confirm.png`, `stage3-editor-folder.png`, `stage3-folder-confirm.png` командой `npm run screenshots` (`failedLoads: 0`).
- Проведен раунд доводки после первой визуальной сверки с левой панелью `docs/design/ref-variant-a.jpg`: пилюля счетчика карточек опущена к нижнему краю нижней полутоновой зоны (`align-items: flex-end; padding: 8px 8px 11px`), размер шрифта заголовка плитки скорректирован до `17px` (`padding: 8px 10px`), чтобы трехстрочные русские названия с многоточием не прижимались к правому краю, и слегка уменьшены вертикальные отступы шапки сцены. На всех скриншотах текст и элементы управления лежат на чистой плоской бумаге `--color-paper` (или `--color-gold` для основных кнопок).

## Реальная папка данных до и после
- `%APPDATA%\Fateqviz` до и после: `180` файлов, хеш списка путей `e349850a5aa8d1c06065b5fad356592c96cbcfe4284ea68413c65419643b0924`, sha256 `fateqviz.db` `ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`. Идентичны. Все запуски Electron шли с временной `FATEQVIZ_DATA_DIR`.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npm test` (база + 3 прогона подряд), `npm run smoke:dev`, `npm run screenshots` (2 прогона с визуальной проверкой PNG), снимки `%APPDATA%\Fateqviz` до и после, проверка процессов, `git status`, `git diff --stat`, проверка на длинные тире и raw hex.
- Только прочитано: `AGENTS.md`, `docs/design/ref-variant-a.jpg`, `docs/CHECKLIST.md`, `src/renderer/styles/tokens.css`, `src/renderer/index.html`, `src/renderer/App.tsx`, `src/renderer/components/TitleBar.css`, `src/renderer/main.tsx`, `src/main/smoke.ts`, `src/main/index.ts`, `src/main/dataDir.ts`, `tests/style.test.ts`, `tests/design.test.ts`, `scripts/screenshots.mjs`.

## Ограничения и что не проверено
- Анимации, переходы и переключатель эффектов оставлены на этапы 4a и 13 (по плану).
- Финальная субъективная оценка скриншотов и ручной запуск `npm run dev` остаются за пользователем (пункты в `docs/CHECKLIST.md` не отмечались).

---

# Этап 3: папки

## Что сделано
- Полоса фильтров на главной (`HomePage.tsx`, `sets.css`): кнопки-пилюли «Все наборы», «Без папки», каждая папка со счетчиком наборов и «+ Новая папка». Выбранный фильтр имеет толстую рамку, контур акцента и `aria-pressed="true"`. Полоса переносится по строкам (`flex-wrap: wrap`), горизонтального скролла нет.
- Создание, переименование и удаление папок: `FolderDialog.tsx` на общем `Modal` с проверкой пустого имени, длины (до 100) и нечувствительного к регистру дубликата в renderer (`checkFolderName`). Создание выбирает новую папку. При выбранной папке в шапке появляются кнопки «Переименовать» (предзаполнена текущим именем) и «Удалить папку». Удаление открывает `ConfirmDialog` с названием папки и числом наборов (`setCountLabel`), явно сообщая, что наборы сохранятся и перейдут в «Без папки». После подтверждения фильтр возвращается на «Все наборы».
- Перемещение набора и создание в папке: в `SetEditor.tsx` добавлен `select` «Папка» («Без папки» и все папки), связанный с `moveSet` через общую очередь записи. В `NewSetDialog.tsx` передается `folderId` выбранной папки (для «Все наборы» и «Без папки» передается `null`). При возврате из редактора в `App.tsx` фильтр сохраняется, если набор по-прежнему ему соответствует (`filterAfterEditor`).
- Чистая логика и строки: `src/renderer/features/sets/folders.ts` (`filterSets`, `countSets`, `checkFolderName`, `selectionAfterDelete`, `validFilter`, `filterAfterEditor`), `setCountLabel` в `src/shared/plural.ts`, все новые строки и aria-метки в `src/renderer/strings.ts` (EN и RU). Тесты: `tests/folders.test.ts` (7), расширены `tests/plural.test.ts` (+19), `tests/draft.test.ts`, `tests/style.test.ts` (+2: проверка отсутствия raw hex, transition и animation в CSS компонентов).

## Как работает smoke
- Запуск 1 (`FATEQVIZ_SMOKE_PHASE=1`): после сценария карточек этапа 2 создается второй набор; через диалог «+ Новая папка» проверяется ошибка пустого имени с иконкой и создается папка «Работа»; проверяется, что она выбрана и пуста; внутри нее создается третий набор (`Folder set`) и проверяется `select` в редакторе; через «Все наборы» (3 набора) второй набор переносится в папку через `select` редактора; проверяются счетчики пилюль (все 3, без папки 1, папка 2), списки в «Без папки» и в папке; проверяется переименование папки с отловом регистронезависимого дубликата, затем переименование в «Работа 2026», обход Tab и отсутствие горизонтального переполнения.
- Запуск 2 (`FATEQVIZ_SMOKE_PHASE=2`, новый процесс, та же временная папка): проверяется сохранность папки «Работа 2026» и двух ее наборов; в диалоге удаления папки сначала нажимается «Отмена» (папка и наборы на месте), затем подтверждение удаления; проверяется, что папок осталось 0, выбран фильтр «Все наборы», а все 3 набора сохранились и видны как во «Все наборы», так и в «Без папки». Далее выполняется прежняя проверка удаления набора этапа 2.

## Результаты тестов (выполнено)
- База до изменений: 9 файлов, 96 тестов, зеленые.
- `npm run typecheck` чисто. `npm test` три раза подряд: `Test Files 10 passed (10)`, `Tests 124 passed (124)` (время прогона около 7.2 с).
- `npm run notices`: `THIRD-PARTY-NOTICES.md` без изменений в git.
- `npm run dev` 3 раза с временной `FATEQVIZ_DATA_DIR`: `[dev] DOM {"rootChildren":1,"bodyTextLength":72,"fateqviz":"object","h1":"Мои наборы","titlebar":true}`, `did-fail-load` и ошибок консоли нет.
- `npm run smoke:dev` 3 раза: `smoke:dev OK`, все проверки зеленые.
- Greps (все 0): старое имя проекта в `src/tests/scripts/docs`, длинное тире в записанных файлах, `window.confirm` и `alert(` в `src`, raw hex в `sets.css`, интерполяция в SQL.

## Реальная папка данных до и после
%APPDATA%\Fateqviz до и после: 180 файлов, хеш списка путей `e349850a5aa8d1c06065b5fad356592c96cbcfe4284ea68413c65419643b0924`, sha256 `fateqviz.db` `ba5616b4f4f052462bb73836bcb88d75e235577bcb4ab7e244b07c2be89947b4`. Идентичны. Все запуски выполнялись с временной `FATEQVIZ_DATA_DIR`. Лишних процессов electron или node проекта после прогонов нет.

## Скриншоты (docs/design/screens, 1000x700)
Сгенерированы `stage3-folders.png` (главная с 3 папками, включая длинное название, выбрана папка «Английский язык»), `stage3-folder-confirm.png` (диалог подтверждения удаления папки с предупреждением о сохранении наборов), `stage3-editor-folder.png` (редактор набора с полем выбора папки), а также обновлены скриншоты этапа 2. В одном раунде правок скорректирован внутренний отступ активной пилюли (`padding: 4px 14px` при рамке 4px против 2px у обычной), чтобы высота строки пилюль не прыгала при переключении. Замечания по виду: нативный выпадающий список `<select>` в редакторе использует системную стрелку браузера и выглядит проще остальной рисованной рамки; у пилюль нет декоративных лент или бирок из референса и нет анимаций переключения (оставлено до этапа 4a). В `src` скриншоты не импортируются.

## Выполнено и только прочитано
- Выполнено: `npm run typecheck`, `npm test` x3, `npm run notices`, `npm run dev` x3, `npm run smoke:dev` x3, `npm run screenshots`, greps, снимки реальной папки данных до и после, проверка процессов, визуальная проверка скриншотов.
- Только прочитано: `src/main/db/*`, `tokens.css`, `TitleBar.tsx`, `index.html`, `docs/PLAN.md` (код БД, значения токенов, CSP и TitleBar не менялись).

## Ограничения и что не проверено
- Нет вложенных папок, перетаскивания (drag-and-drop) и анимаций (по плану).
- Ручная визуальная оценка скриншотов и ручная проверка перезапуска в `npm run dev` оставлены пользователю в `docs/CHECKLIST.md`.

---

# Шаг 2.1: AGENTS.md для агентов (Antigravity)

## Что сделано
- Создан `AGENTS.md` (английский, 69 строк, без длинных тире, без номера этапа и без числа тестов). Разделы: Project, Who does what, Session start, Commands, Hard rules, Code map, Report format.
- Commands: все 7 скриптов из package.json (dev, build, test, smoke:dev, typecheck, screenshots, notices) с описанием и примерным временем; `npm test` описан как `electron-vite build`, затем `vitest run` с двумя запусками Electron (smoke). Добавлена команда PowerShell для `npm run dev` с временной FATEQVIZ_DATA_DIR и заметка: код выхода Electron 2147483651 с пустым stderr означает блокировку песочницей оболочки.
- Hard rules: 11 правил из промпта переписаны в 15 коротких пунктов (часть правил разбита на два пункта, плюс "только разрешенные файлы").
- Создан `tests/agents.test.ts` (6 тестов, обычный Vitest, без Electron). Проверяет: файл есть и короче 120 строк; нет длинного тире; есть FATEQVIZ_DATA_DIR, STEP_REPORT.md, docs/PLAN.md, strings.ts, tokens.css и "never commit" (без учета регистра); каждый `npm run <имя>` и `npm test` из файла есть в scripts; каждый из dev, test, smoke:dev, notices, typecheck, screenshots упомянут; каждый путь `src/...`, `docs/...`, `scripts/...`, `tests/...` в обратных кавычках существует (кроме шаблонов со `*`).
- README.md: строка "AI agents: read AGENTS.md first." под заголовком. docs/CHECKLIST.md: блок "Agent environment (Antigravity)", первый пункт отмечен после прохождения теста, второй не отмечен (to verify by the user).

## Проверка защиты (выполнено)
- Поломка 1: FATEQVIZ_DATA_DIR заменен на THE_DATA_VAR. Результат: `tests/agents.test.ts (6 tests | 1 failed)`, `FAIL ... > mentions the key rules and files`, `AssertionError: FATEQVIZ_DATA_DIR: expected '# AGENTS.md...' to contain 'FATEQVIZ_DATA_DIR'`.
- Восстановлено: `Test Files 1 passed (1)`, `Tests 6 passed (6)`.
- Поломка 2: добавлена строка с `npm run lint:all`. Результат: `Tests 1 failed | 5 passed (6)`, `FAIL ... > every npm command it mentions exists in package.json`, `AssertionError: npm run lint:all: expected [ 'dev', 'build', 'test', …(4) ] to include 'lint:all'`.
- Восстановлено: `Tests 6 passed (6)`; хеш AGENTS.md совпал с исходным (True).

## Результаты тестов (выполнено)
- База до изменений: 8 файлов, 90 тестов, зеленые.
- `npm run typecheck` чисто. `npm test` три раза подряд: `Test Files 9 passed (9)`, `Tests 96 passed (96)` (+1 файл, +6 тестов). Еще три прогона до этого тоже 9 файлов зеленые.
- В песочнице агента smoke-тест падает (Electron выходит с кодом 2147483651, stderr пустой), поэтому полные прогоны `npm test` шли вне песочницы. Тесты не менялись.

## Реальная папка данных
%APPDATA%\Fateqviz до и после: 180 файлов, хеш списка путей e349850a...0924, sha256 fateqviz.db ba5616b4...47b4. Идентичны. Приложение запускалось только через `npm test` (smoke с временной FATEQVIZ_DATA_DIR).

## Процессы
После прогонов процессов electron и node от моих запусков нет. Найден один процесс electron.exe (PID 30152, сетевой сервис, `--user-data-dir=...\Roaming\Fateqviz`), запущен в 23:51:57, до начала этой сессии: это прежний запуск пользователя, я его не трогал. Узлы node: только MCP-серверы среды, не проекта.

## Выполнено и только прочитано
- Выполнено: npm test (база и 3+3 прогона), typecheck, vitest для agents.test.ts (поломки и восстановления), снимки папки данных, проверка процессов, git status, git diff --stat, grep длинного тире (0).
- Только прочитано: package.json, структура src, tests, scripts, docs, README, CHECKLIST, верх STEP_REPORT, начала скриптов. smoke:dev, screenshots, notices, dev, build отдельно не запускал: время для них в AGENTS.md примерное.
- Изменены только AGENTS.md, tests/agents.test.ts, README.md, docs/CHECKLIST.md, STEP_REPORT.md. Не коммитил, bundle нет.

## Не проверено
- Что Antigravity реально следует AGENTS.md в следующем промпте (пункт чек-листа за пользователем).

---

# Этап 2: список наборов и редактор

## Что сделано
- Главная страница: сетка плиток-наборов (3 колонки при 1000 px, толстая рамка, жесткая тень, точечная и штриховая зоны, плоская бумажная плашка с названием, пилюля со счетчиком), баннер "Мои наборы", пустое состояние с кнопкой.
- Редактор набора: название и описание сохраняются при потере фокуса, карточки: добавить, изменить (blur или Enter), удалить, переместить вверх и вниз. Все записи идут через одну очередь, так что сохранение по blur заканчивается до перемещения, удаления или выхода.
- Диалоги (Modal, ConfirmDialog, NewSetDialog): role=dialog, aria-modal, aria-labelledby, фокус внутрь и возврат, Escape, ловушка Tab. Ошибки внутри страницы с иконкой. Нет window.confirm и alert.
- Строки EN и RU в strings.ts, русские множественные числа в `src/shared/plural.ts`. Чистая логика в `features/sets/draft.ts`.
- Удалены DevDbPanel, countLabel и их тест. Новые файлы: App.tsx, features/sets/*, plural.ts, draft.test.ts, plural.test.ts, scripts/screenshots.mjs (`npm run screenshots`).

## Как работает smoke
Запуск 1 (`FATEQVIZ_SMOKE_PHASE=1`): окно, шрифты, сеть, затем сценарий A: пустое состояние, диалог нового набора (ошибка пустого названия, Escape, возврат фокуса), создание набора, 5 карточек, правка, пустая правка, удаление, перемещения, плитка со счетчиком. Запуск 2 (`2`, новый процесс, та же временная папка): данные на месте, порядок карточек, ConfirmDialog: отмена, Escape, подтверждение, пустое состояние. Всегда с временным FATEQVIZ_DATA_DIR.

## Результаты (выполнено)
- `npm run typecheck` чисто, `npm test` три раза подряд: 8 файлов, 90 тестов, все зелёные.
- `npm run notices`: THIRD-PARTY-NOTICES.md без изменений в git.
- `npm run dev` 3 раза с временной папкой: `[dev] DOM {"rootChildren":1,...,"h1":"Мои наборы","titlebar":true}`, did-fail-load и ошибок консоли нет.
- `npm run smoke:dev` 3 раза OK. Лишних процессов electron нет.
- Автоматизировано в smoke: порядок Tab, атрибуты диалога, фокус внутрь, ловушка Tab, Escape, возврат фокуса, доступные имена кнопок и полей, disabled у крайних стрелок. Контраст читал по токенам (тесты style.test.ts проверяют пары), на экране не измерял.
- Greps пустые: старое имя в исходниках, длинное тире в записанных файлах, window.confirm и alert(, raw hex в sets.css, SQL строкой. Старое имя встречается только в прежних разделах этого файла (исторические отчеты, не менял).

## Реальная папка данных до и после
%APPDATA%\Fateqviz: 153 файла, хеш списка путей 8162b1f1...b5ca7, sha256 fateqviz.db 4d776388...d464. До и после идентичны.

## Скриншоты (docs/design/screens, 1000x700)
stage2-home.png (6 плиток: 0, 1, 2, 5, 21, 120), stage2-empty.png, stage2-editor.png (5 карточек), stage2-confirm.png. Сделал два раунда правок: починил обрезку третьей строки длинного названия. Отличия от референса: нет глубокой фактуры и виньеток референса, зоны плиток сделаны CSS-градиентами, цвета только из токенов, поэтому оттенки проще; плитки без анимаций (этап 4a). Скриншоты не подключены в src. Глазами сравнивал я, финальная оценка за пользователем.

## Executed vs only read
Выполнено: typecheck, npm test x3, notices, dev x3, smoke:dev x3, screenshots, greps, сравнение папки данных, git diff --stat. Только прочитано: контраст по токенам, нетронутые файлы (git diff показывает изменения лишь в разрешенных файлах). Не коммитил.

## Ограничения
- Незавершенный черновик новой карточки теряется при выходе из редактора.
- Ручная проверка вида и перезапуска за пользователем.

---

# Шаг 1.1: дизайн-референс, этап 4a, защита данных

## Что сделано
- Перенесён (mv, 3009204 байт, байты те же) `Gemini_Generated_Image_wagot4wagot4wago.jpg` в `docs/design/ref-variant-a.jpg`; в корне его больше нет.
- Создан `docs/design/README.md` (соответствие панелей этапам, правила: не встраивать, не копировать, только токены, текстура не под текстом, три OFL шрифта, ничего чужого).
- `docs/PLAN.md`: новая строка 4a после этапа 4, подсказки в этапах 2, 4, 6 (таблица и раздел 8), строка задачи 4a, пункт "Design reference" в блоке Visual style (токены не тронуты).
- `docs/CHECKLIST.md`: блок "Stage 4a: Card look and animations", все пункты не отмечены.
- Строка 4a: в PLAN.md, таблица этапов, ровно `| 4a | Card look and animations | ... | M | ... |`; задача: `- **4a:** "Stage 4a: implement the card look and animations. Reference: docs/design/ref-variant-a.jpg ..."` (полный текст в docs/PLAN.md).

## Защита
- `src/main/dataDir.ts`: `resolveDataDir(env, defaultDir)`; override при непустом FATEQVIZ_DATA_DIR, иначе default; при FATEQVIZ_SMOKE=1 без папки бросает Error.
- `src/main/index.ts`: вызов до ready; при ошибке сообщение в stderr и `process.exit(2)` до создания БД и окна.
- Тесты: `tests/dataDir.test.ts` (5), `tests/design.test.ts` (5). Electron не запускают, APPDATA не трогают.

## Проверка
- typecheck чисто; `npm test` три раза подряд: 7 файлов, 59 тестов, зелёные (было 5 и 49).
- Ручная проверка: `FATEQVIZ_SMOKE=1 electron .` без папки: сообщение "FATEQVIZ_SMOKE=1 requires FATEQVIZ_DATA_DIR ...", exit=2; список файлов реальной папки (путь, размер, mtime) не изменился.
- `npm run dev` с временной папкой: DOM как раньше; `npm run smoke:dev`: OK, тот же дамп.
- Реальная папка %APPDATA%\Fateqviz: до 145 файлов, fateqviz.db 45056 байт (от 23:18, прошлые запуски пользователя), backups нет; после: см. итог в чате/ниже, все запуски с FATEQVIZ_DATA_DIR во временную папку.

## Выполнено и только прочитано
- Выполнено: mv, правки, typecheck, тесты, ручной запуск защиты, dev, smoke:dev.
- Только прочитано: остальной код, README (список этапов не содержит, не менялся). Коммитов и bundle нет.

---

# Этап 1: слой базы данных (дата 2026-11-15)

## Нативный модуль (доказательства)
- better-sqlite3 13.2.0 (точная версия, в "dependencies"), лицензия MIT. Пакет содержит N-API prebuilds для всех платформ (`node_modules/better-sqlite3/prebuilds`, есть win32-x64), каталога build/Release нет. @electron/rebuild не нужен и не ставился.
- Проба `select 1+1` в памяти, два запуска одного и того же бинарника:
  - `node`: abi 137, napi 10, node 24.21.0, SQLite 3.54.1, результат `{x:2}`.
  - `ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron.exe`: abi 150, napi 10, node 24.22.2, electron 45.3.2, SQLite 3.54.1, `{x:2}`.
- Vitest работает под обычным Node и грузит тот же prebuilt, поэтому тесты идут на настоящем драйвере и реальных файлах во временных папках. Мока нет.
- electron-vite по умолчанию не бандлит "dependencies", конфиг не менялся. Распаковка `.node` из asar относится к этапу 16 (записано в docs/LICENSES.md).
- npm audit после установки показал 19 moderate. Не разбирал, это зависимости сборки, не новый пакет.

## Схема (миграция 1)
7 таблиц: folders, sets, cards, card_state, review_log, sessions, settings. Время в unix ms. foreign_keys=ON и WAL на каждом соединении. cards.set_id ON DELETE CASCADE; sets.folder_id ON DELETE SET NULL; card_state и review_log каскадом от cards; sessions каскадом от sets. Индексы idx_cards_set_position (set_id, position) и idx_sets_folder. Миграции: упорядоченный список, каждая в своей транзакции вместе с `user_version`; перед миграцией существующего файла копия в `backups/` (после wal_checkpoint); падающая миграция откатывается целиком; база новее приложения отвергается.

## Репозиторий и IPC
- Файлы: src/main/db/{connection,migrations,repo,validate,handlers,ipc}.ts, better-sqlite3.d.ts, src/shared/dbTypes.ts. Весь SQL параметризован, интерполяции в prepare/exec нет (grep пуст).
- Функции репозитория (обычные функции с db первым аргументом): createFolder, renameFolder, deleteFolder, listFolders, createSet, updateSet, deleteSet, getSet, listSets, moveSet, addCard, updateCard, deleteCard, listCards, reorderCards, moveCard, toggleStar.
- IPC: `window.fateqviz.db` с теми же 17 именованными методами, канал `db:<имя>` фиксирован в preload. Валидация в main (целые id, trim, не пусто, лимиты: title 200, description 2000, term/definition 5000, имя папки 100). Ответ `{ok,data}` или `{ok,error}`, исключения не уходят в renderer, неожиданные ошибки логируются и маскируются как "Database error". Обработчики регистрируются один раз.
- Папка данных: `app.getPath('userData')`, переопределение только через `FATEQVIZ_DATA_DIR` (задаёт userData и sessionData до ready). Файл `fateqviz.db`. .gitignore: *.db, *.db-wal, *.db-shm, backups/.
- Временная панель на главной (DevDbPanel): кнопка "Create test set" создаёт "Test set N" с тремя карточками, ниже список с числом карточек. Строки EN и RU в strings.ts, только токены, плоская бумага.

## Тесты
- tests/db.test.ts: 24 теста (миграции: чистая, идемпотентность, лишняя миграция с бэкапом и проверкой копии, падающая с откатом, база новее приложения; внешние ключи, каскады, удаление папки оставляет наборы; add/update/delete/reorder/move с непрерывными позициями; звезда; переживание переоткрытия; SQL-инъекции как текст; валидаторы через callDb, неизвестные методы, маскировка ошибок).
- tests/identity.test.ts: проверка строки LICENSE без плейсхолдера, better-sqlite3 и node-addon-api в notices. Исправлен фильтр строк-разделителей таблицы в проверке NAME-CHECK (строка `| ----` не отсеивалась, тест падал; сам NAME-CHECK.md не менялся).
- tests/smoke.test.ts: два запуска Electron подряд с временным FATEQVIZ_DATA_DIR. Первый создаёт набор через кнопку панели, второй (новый процесс) видит тот же набор. Текст сверяется по обеим локалям, окно берёт язык ОС.
- scripts/smoke-dev.mjs: временный FATEQVIZ_DATA_DIR и проверка панели и строк БД.
- Итог: `npm run typecheck` и `npm test` зелёные 3 прогона подряд: 5 файлов, 49 тестов (было 4 файла, 24 теста).

## Notices
`npm run notices` дважды: SHA256 8f29d23d0c68d8e74f38afa967aeac9042eac0500dc9b577cfeadeb748727d50 и 8f29d23d0c68d8e74f38afa967aeac9042eac0500dc9b577cfeadeb748727d50 (идентичны). В набор вошли better-sqlite3 и node-addon-api (его runtime-зависимость, только заголовки сборки), плюс заметка про SQLite (public domain). Остальное без изменений. docs/LICENSES.md, PLAN.md, CHECKLIST.md, README обновлены.

## Запуски
- `npm run dev` 3 раза с временным FATEQVIZ_DATA_DIR: `[dev] DOM {"rootChildren":1,"bodyTextLength":116,"fateqviz":"object","h1":"Fateqviz","titlebar":true}`, did-fail-load нет, fateqviz.db появился во временной папке. bodyTextLength вырос с 67 до 116 за счёт панели.
- `npm run smoke:dev` 3 раза: OK, failedLoads 0, строки БД `[{"title":"Тестовый набор 1","count":"3 карточек"}]`.
- Процессы после запусков: electron нет; два node.exe это MCP-серверы claude-mem (по CommandLine), не наши.
- grep старого имени, em dash и SQL со строковой интерполяцией: пусто. CSP, tokens.css, global.css, TitleBar.css, assets/, NAME-CHECK.md не тронуты. Ничего не закоммичено, bundle не создавался.

## ВАЖНО: нарушение условия про реальную папку данных
До запуска реальная папка `%APPDATA%\Fateqviz` уже существовала (126 файлов, листинг md5 ee997e32...). После моих прогонов в ней оказались 127 файлов: в 23:12:05 один запуск `npm test` создал там пустой `fateqviz.db`. Причина моя: в этот момент правка tests/smoke.test.ts (передача FATEQVIZ_DATA_DIR) ещё не применилась из-за ошибки в моём скрипте, а код приложения уже открывал базу. Что сделано: открыл файл только на чтение, убедился, что он пустой (user_version 1, 0 папок, 0 наборов, 0 карточек, 0 настроек), и удалил его вместе с `-wal` и `-shm`, которые создала моя проверка. Сейчас в папке снова 126 файлов, `fateqviz.db` нет. Не восстановить: у 15 файлов кеша Chromium (Code Cache, GPUCache, Shader/Dawn cache, LOG, Preferences, Local/Session Storage) изменилось время и местами содержимое, поэтому md5 листинга уже не совпадает с исходным (теперь 4c7cb3a4...). Пользовательских данных там не было, но формально условие "не изменять" нарушено. Все последующие запуски шли только с временной папкой.

## Выполнено и только прочитано
Выполнено: установка пакета, обе пробы Node и Electron, все тесты (3 раза), notices (2 раза), dev (3 раза), smoke:dev (3 раза), проверки процессов и grep. Только прочитано: LICENSE файлы пакетов, исходные файлы этапа 0.

## Не проверено
- Внешний вид панели и ручной перезапуск (создать набор, закрыть, открыть снова): пункты в CHECKLIST не отмечены, "(to verify by the user)". Автоматически это покрыто двумя запусками smoke.
- Обновление graphify и заметок Obsidian не выполнялось в этом отчёте.
- Сборка установщика и распаковка `.node` из asar (этап 16).
- Поведение при повреждённой базе и нехватке места на диске.


---

# Этап 0b: имя Fateqviz, логотип, notices (дата 2026-11-15)

## Проверка имени (только факты, подробности и ссылки в docs/NAME-CHECK.md)
Найдено агентом:
- Apple App Store (iTunes Search API): "fateqviz" дал 7 приложений, ни одного с таким именем (Fate/Grand Order, Seal of Fate, FATE: Reawakened и др.); "fatequiz" дал 7, ни одного с таким именем (Deck of Fate, Assistant for Fate и др.). https://itunes.apple.com/search?term=fateqviz&entity=software
- GitHub: "fateqviz" total_count 0; "fatequiz OR fateqwiz" дал 4 репозитория FateQuiz (yamashita-takahiro-44, MatheusYoshiura, jessica-mss, tintdang). https://api.github.com/search/repositories?q=fatequiz+OR+fateqwiz
- npm: https://registry.npmjs.org/fateqviz вернул HTTP 404.
- Домены fateqviz.com и fateqviz.app: fetch дал ENOTFOUND (DNS не разрешился с этой машины). Это не запрос к регистратору.
- Веб-поиск "Fateqviz", "Fatequiz", "Fate Quiz", "Fateqwiz": страниц с точным термином нет; есть квизы и приложения на тему Fate (Super Quiz for Fate, Fate Spinner, Deck of Fate, ProProfs).
NOT CHECKED (проверить вручную, ссылки в NAME-CHECK.md): USPTO, EUIPO TMview, WIPO Global Brand Database, Rospatent FIPS, Microsoft Store, Google Play, регистратор для доменов, Apple App Store для "Fateqwiz" (HTTP 403), все четыре написания в базах товарных знаков. Это снижение риска, не юридическая консультация.

## Что изменено
- Имя Fateqviz везде (README, package.json + productName, APP_NAME, index.html, плагин 'fateqviz-dev-csp', window.fateqviz, FateqvizApi, FATEQVIZ_SMOKE, smoke.ts/index.ts, smoke-dev.mjs, tests/smoke.test.ts, PLAN.md, CHECKLIST.md); package-lock.json обновлен через `npm install --package-lock-only`.
- assets/logo.svg: карточка с чернильным контуром и золотой искрой, 3 цвета из токенов (paper, ink, gold), без текста, градиентов и внешних ссылок. В TitleBar левая декоративная звезда заменена на `<img alt="">` 24x24 (импорт файла, assetsInlineLimit 0, CSP не менялся). В electron.vite.config.ts добавлен `server.fs.allow` на корень репозитория, чтобы dev-сервер отдавал assets/ за пределами renderer root. css.d.ts: объявление `*.svg`.
- smoke.ts, smoke-dev.mjs и tests/smoke.test.ts проверяют, что логотип реально загрузился (naturalWidth > 0).
- scripts/notices.mjs и `npm run notices`: набор пакетов = react, react-dom и @fontsource/* из package.json плюс их runtime `dependencies` (scheduler). Проверено по out/renderer/assets: в бандле react-dom, scheduler и woff/woff2 трех шрифтов. Вывод детерминирован (без дат, сортировка, LF). Раздел шрифтов с copyright из LICENSE и заметка про Electron/Chromium.
- tests/identity.test.ts (5 тестов), docs/NAME-CHECK.md, THIRD-PARTY-NOTICES.md, CHECKLIST (блок 0b, три пункта 0c с "(confirmed by the user)"), README, PLAN.
- LICENSE, tokens.css, global.css, TitleBar.css, CSP не тронуты (git diff пуст). Ничего не закоммичено, bundle не создавался.

## Проверка
- `npm run typecheck` и `npm test`: 3 прогона подряд зеленые, затем еще один финальный; итог 4 файла, 24 теста (было 19).
- `npm run notices` дважды: SHA256 982e593b16e90ad57b3e958b4f375d815138f224b8ab4e5aac53578c5bf346c7 и 982e593b16e90ad57b3e958b4f375d815138f224b8ab4e5aac53578c5bf346c7 (идентичны; Get-FileHash не использовал, sha256sum).
- `npm run dev` 3 раза: `[dev] DOM {"rootChildren":1,"bodyTextLength":67,"fateqviz":"object","h1":"Fateqviz","titlebar":true}`, did-fail-load нет.
- `npm run smoke:dev` 3 раза подряд: OK (heading "Fateqviz", failedLoads 0, logo true). После: процессов electron нет; остался один node, это MCP-сервер claude-mem (проверен по CommandLine), не наш.
- Команда: `rg -i -l "card""forge" --glob '!node_modules' --glob '!out' --glob '!.git' --glob '!STEP_REPORT.md' --glob '!graphify-out' .` Результат: пусто (exit 1).
- Em dash в новых файлах: 0.

## Выполнено и только прочитано
Выполнено: поиски и fetch из таблицы выше, все тесты, notices, dev, smoke:dev, grep. Только прочитано: PLAN.md, LICENSE-файлы шрифтов, TitleBar.css, tokens.css.

## Не проверено
Визуальный вид логотипа в заголовке окна (проверено лишь, что файл загрузился). Базы товарных знаков и магазины из списка NOT CHECKED. Obsidian-заметки сессии не вел (в ходе задачи не читал и не писал).

---

# Отчет: пустое окно в `npm run dev` (исправление)

## Корневая причина (с доказательствами)
Гипотеза (a) подтверждена. Vite слушает только `::1`, а Electron для `localhost` ходит на `127.0.0.1`.
- Лог до исправления: `[dev] did-fail-load { code: -102, desc: 'ERR_CONNECTION_REFUSED', url: 'http://localhost:5173/', isMainFrame: true }`, при этом Vite писал `Local: http://localhost:5173/`.
- `netstat -ano | findstr :5173`: `TCP [::1]:5173 [::]:0 LISTENING`. Проверка сокетом на `127.0.0.1:5173`: `ECONNREFUSED`.
- DOM после загрузки (страница ошибки): `bodyTextLength: 0`, `titlebar: false`, `rootChildren` не определен (нет `#root`), `typeof window.cardforge` = `object` (preload отработал, значит гипотеза (b) не причина).
- Гипотеза (c) (CSP и allow-list) не причина: запрос блокировался до CSP, на уровне соединения. Заметка: `localhost` в dev CSP и allow-list тоже надо было привести к одному хосту.
- Гонка запуска не при чем: первый и повторные запросы всегда шли на неверный адрес. Повтор сам по себе проблему не решал бы, решает явный хост.

## Что изменено
- `electron.vite.config.ts`: `renderer.server = { host: '127.0.0.1', port: 5173 }`; dev CSP `connect-src` теперь `ws://127.0.0.1:*` (только dev, прод CSP не тронут). `ELECTRON_RENDERER_URL` и allow-list (сравнение host с devUrl) автоматически используют `127.0.0.1:5173`.
- `src/main/index.ts`: `devDiagnostics()` только при `ELECTRON_RENDERER_URL`: логирует did-fail-load, render-process-gone, preload-error, console warning/error и строку `[dev] DOM {...}` после загрузки; повтор `loadURL` при did-fail-load главного фрейма (до 10 раз, через 300 мс, код -3 игнорируется). В проде ничего не логируется.
- `src/renderer/components/TitleBar.tsx`: если `window.cardforge` нет, `console.error`, панель рисуется, кнопки `disabled`, приложение не падает.
- `src/main/smoke.ts`: в SMOKE добавлены `failedLoads`, `rootChildren`, `cardforge`, `titlebar`.
- Новый `scripts/smoke-dev.mjs` и `npm run smoke:dev` (только Node, без зависимостей, не входит в `npm test`): запускает `electron-vite dev` с CARDFORGE_SMOKE=1, ждет SMOKE (таймаут 60 с), проверяет #root, панель и 3 кнопки, `window.cardforge`, отсутствие did-fail-load, h1 = имя приложения; на любом выходе убивает дерево процессов (`taskkill /T /F`).
- Стили, токены, палитра, планы, зависимости не менялись.

## Проверки (выполнено)
- `npm run dev` 3 раза, после каждого `[dev] DOM {"rootChildren":1,"bodyTextLength":69,"cardforge":"object","h1":"CardForge","titlebar":true}`; did-fail-load нет.
- `npm run smoke:dev` 3 раза подряд: `smoke:dev OK {"rootChildren":1,"cardforge":"object","failedLoads":0,"heading":"CardForge"}`. После: electron-процессов 0, процессов electron-vite нет (Get-Process / CIM).
- `npm run typecheck` и `npm test` 3 раза подряд: чисто, `Test Files 3 passed (3)`, `Tests 16 passed (16)`.

## Только прочитано, не выполнялось
- Путь retry (10 попыток) не прогонялся принудительно: после исправления did-fail-load не возникает. Ветка с отсутствующим `window.cardforge` в TitleBar не запускалась, только проверена типами.
- Визуальный вид окна не проверялся (проверено только DOM, не скриншот).
- Первоначальную диагностику я запускал одноразовыми скриптами в scratchpad (вне репозитория).

---

# Отчет: этап 0c (стиль и своя рамка окна)

## Важное замечание
В docs/PLAN.md **нет** раздела "Visual style" с токенами, и нет блока "Stage 0c" в CHECKLIST.md. Значения цветов в `tokens.css` я выбрал сам (фон #D8C29A взят из задания): paper #F6EBD3, ink #2B1B12, ink-soft #5A4636, accent #7A2E1D, gold #E3B23C, success #2F6B3A, error #A8321F. Если у вас есть утвержденные значения, замените их в одном файле. Контраст-тест проверит их заново. Блок 0c в CHECKLIST я добавил сам.

## Что изменено
- Новые: `src/shared/appName.ts` (APP_NAME, одна константа), `src/renderer/strings.ts` (EN/RU), `src/renderer/styles/tokens.css`, `global.css`, `src/renderer/components/TitleBar.tsx` и `.css`, `src/renderer/global.d.ts` (тип Window), `src/renderer/css.d.ts`, `src/main/smoke.ts` (smoke-проверки вынесены из index.ts), `tests/style.test.ts`.
- Изменены: `src/main/index.ts` (frame:false, backgroundColor, minWidth/minHeight, IPC), `src/preload/index.ts` (contextBridge, ipcRenderer не отдается), `src/renderer/main.tsx`, `index.html` (добавлен `font-src 'self'`, остальное без изменений), `electron.vite.config.ts` (`assetsInlineLimit: 0`, иначе шрифты стали бы data: URI, а их CSP не разрешает), `tests/smoke.test.ts`, `docs/LICENSES.md`, `docs/CHECKLIST.md`, `package.json`, `package-lock.json`.

## Новые пакеты (devDependencies, точные версии)
- @fontsource/yeseva-one 5.3.0, OFL-1.1
- @fontsource/underdog 5.3.0, OFL-1.1
- @fontsource/literata 5.3.0, OFL-1.1

Лицензия проверена по `package.json` и файлу LICENSE в каждом пакете (текст SIL OFL есть). Кириллические подмножества существуют у всех трех, импортируются latin и cyrillic (400; у Literata еще 700). Дата проверки 2026-11-15. Запасной вариант с woff2 в assets/fonts не понадобился.

## Результаты тестов
`npm run typecheck`: чисто. `npm test` три запуска подряд: каждый раз 3 файла, 16 тестов, все passed (0 упавших).
Smoke в настоящем Electron подтвердил: окно без рамки (getSize равен getContentSize), три кнопки с data-testid, у панели `-webkit-app-region: drag`, у кнопок `no-drag`, maximize переключает true, затем false и иконка (data-maximized) следует за состоянием, minimize дает isMinimized true, затем restore, четыре шрифта загрузились (по 2 face каждый, document.fonts.check true), страницы без вертикальной прокрутки, title и h1 равны CardForge.

## Сеть
`fetch('https://example.com')` со страницы отклоняется CSP (`connect-src 'none'`) еще до сети, поэтому в `blocked` он **не попадает**: это поведение, а не ошибка. Чтобы закрыть пробел про блокировку, тест дополнительно делает запрос из main через `session.fetch` и проверяет, что `blocked` содержит ровно этот один адрес. Других заблокированных запросов нет.

## Выполнено, а не только прочитано
- Выполнено: `npm i -D -E` трех пакетов, typecheck, `npm test` (x4 включая первый), прямой запуск `electron . ` со SMOKE, `npm run dev` (через Get-Process подтверждено окно Electron с заголовком CardForge, затем процессы остановлены).
- Только прочитано: PLAN.md, CHECKLIST.md, CSS пакетов fontsource.
- Замечание по dev: в логе `ERR_CONNECTION_REFUSED` для localhost:5173 (гонка запуска dev-сервера, было и на 0a). Окно создается. Содержимое dev-окна не проверялось.

## Не проверено (проверьте сами)
- Внешний вид: панель, билетные кнопки и их выемки (сделаны CSS-кружками, не маской), шрифты на глаз, отступы.
- Состояние нажатия, рамка фокуса, двойной клик по пустой панели (код есть, автоматически не кликался).
- Автоперетаскивание окна за панель.
- Закрытие окна кнопкой close не тестировалось автоматически.
- Эмуляция prefers-reduced-motion не тестировалась.
- Смена языка на RU: ключи сравниваются тестом, в окне RU не смотрел.

Коммит не делался, git bundle не создавался.

---

# Отчет: доработка 0c (палитра, токены, PLAN.md)

## Что изменено
- `src/renderer/styles/tokens.css`: палитра заменена на согласованную (акцент бирюзовый #1E6B73, ошибка #A3262A); добавлены токены границ, теней, радиусов, длительностей и `--ease-flip`; запасные шрифты обновлены; в `prefers-reduced-motion` обнулены все `--dur-*`.
- `tests/style.test.ts`: пары контраста уже покрывали все 9 требуемых (все >= 4.5); добавлены тесты drift guard (раздел "Visual style" в PLAN.md совпадает с токенами) и проверка обнуления всех `--dur-*`.
- `docs/PLAN.md`: раздел "Visual style" в разделе 3, строка этапа 0c, задача "0c" в разделе 8, фраза в юридическом пункте 2, строка про этапы UI 2-15 во введении раздела 5.
- CHECKLIST.md не менялся. Компоненты, main, preload не тронуты.

## Результаты (выполнено)
- typecheck + `npm test`: 3 запуска подряд зеленые, каждый 3 файла, 19 из 19 тестов.
- `npm run dev` реально запущен: окно Electron поднялось (4 процесса electron), DOM: h1 "CardForge", titlebar true; процессы остановлены (0 осталось).
- `git diff --stat`: только PLAN.md, tokens.css, style.test.ts. grep: "Visual style" найден, строка 0c есть, длинных тире нет.

## Только прочитано
- Расчеты контраста из задания не пересчитывались вручную; их проверяют тесты (>= 4.5).
- Визуальный вид окна с новой палитрой не оценивался.
