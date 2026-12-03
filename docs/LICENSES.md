# License tracking table

Runtime dependencies: `better-sqlite3` (and `node-addon-api`, which it lists) and `ts-fsrs` (and `@open-spaced-repetition/srs-kit`, which it lists). The three `@fontsource/*` fonts, `react` / `react-dom` / `scheduler`, and the Android runtime Capacitor packages (`@capacitor/core`, `@capacitor/android`, `@capacitor/app`, plus `tslib`) are bundled into their target builds (latin and cyrillic subsets, no runtime network); all other entries (including `@capacitor/cli` and `electron-builder`) are build/test-only `devDependencies` that do NOT ship inside the packaged Windows or Android apps. Check date: 2026-12-03 (Stage A8 release audit), tool: `license-checker-rseidelsohn`, `package.json`/`LICENSE`, and Gradle `android/variables.gradle` / `android/app/build.gradle` inspection.

| Name | Version | Type | License | Link | Checked on | Used in stage |
|---|---|---|---|---|---|---|
| @capacitor/android | 9.0.0 | npm, Android runtime | MIT | https://github.com/ionic-team/capacitor | 2026-12-02 | A0 |
| @capacitor/app | 9.0.2 | npm, Android plugin | MIT | https://github.com/ionic-team/capacitor-plugins | 2026-12-02 | A0 |
| @capacitor/cli | 9.0.0 | npm, devDependency (CLI tool only) | MIT | https://github.com/ionic-team/capacitor | 2026-12-02 | A0 |
| @capacitor/core | 9.0.0 | npm, Android runtime | MIT | https://github.com/ionic-team/capacitor | 2026-12-02 | A0 |
| @fontsource/literata | 5.3.0 | font | OFL-1.1 | https://github.com/fontsource/font-files | 2026-11-15 | 0c |
| @fontsource/underdog | 5.3.0 | font | OFL-1.1 | https://github.com/fontsource/font-files | 2026-11-15 | 0c |
| @fontsource/yeseva-one | 5.3.0 | font | OFL-1.1 | https://github.com/fontsource/font-files | 2026-11-15 | 0c |
| better-sqlite3 | 13.2.0 | npm, native | MIT | https://github.com/WiseLibs/better-sqlite3 | 2026-11-15 | 1 |
| node-addon-api | 8.9.2 | npm, runtime dep of better-sqlite3 (build headers) | MIT | https://github.com/nodejs/node-addon-api | 2026-11-15 | 1 |
| ts-fsrs | 6.0.1 | npm | MIT | https://github.com/open-spaced-repetition/ts-fsrs | 2026-11-30 | 9 |
| @open-spaced-repetition/srs-kit | 1.0.1 | npm, runtime dep of ts-fsrs | BSD-3-Clause | https://github.com/open-spaced-repetition/ts-fsrs | 2026-11-30 | 9 |
| tslib | 2.9.1 | npm, runtime dep of @capacitor/core | 0BSD | https://github.com/Microsoft/tslib | 2026-12-02 | A0 |
| @types/node | 26.6.6 | npm | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 2026-11-15 | 0a |
| @types/react | 19.3.0 | npm | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 2026-11-15 | 0a |
| @types/react-dom | 19.3.0 | npm | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 2026-11-15 | 0a |
| @vitejs/plugin-react | 6.3.0 | npm | MIT | https://github.com/vitejs/vite-plugin-react | 2026-11-15 | 0a |
| electron | 45.3.2 | npm | MIT | https://github.com/electron/electron | 2026-11-15 | 0a |
| electron-builder | 26.18.0 | npm, devDependency (build tool only) | MIT | https://github.com/electron-userland/electron-builder | 2026-12-01 | 16 |
| electron-vite | 6.0.0 | npm | MIT | https://github.com/alex8088/electron-vite | 2026-11-15 | 0a |
| license-checker-rseidelsohn | 5.0.1 | npm | BSD-3-Clause | https://github.com/RSeidelsohn/license-checker-rseidelsohn | 2026-11-15 | 0a |
| react | 19.3.1 | npm | MIT | https://github.com/react/react | 2026-11-15 | 0a |
| react-dom | 19.3.1 | npm | MIT | https://github.com/react/react | 2026-11-15 | 0a |
| typescript | 7.0.2 | npm | Apache-2.0 | https://github.com/microsoft/TypeScript | 2026-11-15 | 0a |
| vite | 8.3.8 | npm | MIT | https://github.com/vitejs/vite | 2026-11-15 | 0a |
| vitest | 5.1.0 | npm | MIT | https://github.com/vitest-dev/vitest | 2026-11-15 | 0a |

## Transitive exceptions (500 packages checked, dev-only tools do NOT ship)

- **Production runtime (`--production --summary`):** `MIT: 3` (`better-sqlite3`, `node-addon-api`, `ts-fsrs`), `BSD-3-Clause: 1` (`@open-spaced-repetition/srs-kit`), `UNLICENSED: 1` (`fateqviz@1.0.0` itself because `package.json` is `"private": true`; the project `LICENSE` file is MIT).
- **Bundled devDependencies (Windows renderer and Android app):** `react`, `react-dom`, `scheduler` (all `MIT`), `@fontsource/literata`, `@fontsource/underdog`, `@fontsource/yeseva-one` (all `OFL-1.1`), `@capacitor/core`, `@capacitor/android`, `@capacitor/app` (all `MIT`), and `tslib` (`0BSD`). All 14 bundled packages are included in `THIRD-PARTY-NOTICES.md` (`@capacitor/cli` is dev-only and excluded).
- **Full workspace summary (500 packages including devDependencies):** `MIT: 335`, `ISC: 87`, `BlueOak-1.0.0: 21`, `Apache-2.0: 21`, `BSD-3-Clause: 12`, `BSD-2-Clause: 6`, `OFL-1.1: 3`, `Unlicense: 2`, `MPL-2.0: 2`, `Python-2.0: 1`, `CC-BY-4.0: 1`, `CC-BY-3.0: 1`, `CC0-1.0: 1`, `(MIT AND CC-BY-3.0): 1`, `0BSD: 1`, `(MIT OR CC0-1.0): 1`, `WTFPL OR ISC: 1`, `(WTFPL OR MIT): 1`, `WTFPL: 1`, `UNLICENSED: 1` (`fateqviz@1.0.0` private root). Zero GPL/AGPL/LGPL or unknown licenses.

Build-only tools (`electron-builder`, `@capacitor/cli` and their transitive helpers such as `sanitize-filename`, `truncate-utf8-bytes`, `utf8-byte-length`, `argparse`, `big-integer`, `stream-buffers`, plus Vite's `lightningcss` / `caniuse-lite` and `license-checker-rseidelsohn`'s `spdx-*`) are `devDependencies` and do NOT ship inside the packaged app or installer.

| Package | License | Note |
|---|---|---|
| electron-builder 26.18.0 | MIT | Dev-only packager/NSIS installer tool; does not ship in the packaged app. |
| @capacitor/cli 9.0.0 | MIT | Dev-only Capacitor CLI sync/project tool; does not ship in the packaged app. |
| lightningcss, lightningcss-win32-x64-msvc 1.33.0 | MPL-2.0 | Pulled in by Vite. Build-time CSS bundler only; does not ship in the packaged app. |
| caniuse-lite 1.0.30001826 | CC-BY-4.0 | Browser compatibility data for Vite/lightningcss. Build tool only; does not ship in the packaged app. |
| spdx-exceptions 2.5.0, spdx-ranges 2.1.1 | CC-BY-3.0 | License checker's own helpers, dev only; do not ship. |
| truncate-utf8-bytes 1.0.2, sanitize-filename 1.6.5, utf8-byte-length 1.0.5 | WTFPL / WTFPL OR ISC / WTFPL OR MIT | Pulled in by `electron-builder` (`devDependencies` only); do not ship. |
| argparse 2.0.1 | Python-2.0 | Build-tool transitive dependency (`devDependencies` only); does not ship. |
| big-integer 1.6.52, stream-buffers 2.2.0 | Unlicense | Pulled in by `@capacitor/cli` (`devDependencies` only); do not ship. |
| glob, minimatch, tar, lru-cache and 17 others | BlueOak-1.0.0 | Permissive license, dev/build tools only; do not ship. |

`better-sqlite3` 13.2.0 ships N-API prebuilt binaries (`prebuilds/win32-x64.node`) and embeds SQLite 3.54.1, which is public domain. The same binary loads in plain Node 24 (Vitest) and Electron 45.3.2, so `@electron/rebuild` is not used (`npmRebuild: false` in `electron-builder.yml`). In Stage 16, `better-sqlite3` and `.node` binaries are unpacked from `app.asar` via `asarUnpack` into `resources/app.asar.unpacked/`.

Electron bundles Chromium and other components under their own licenses (`LICENSE.electron.txt` and `LICENSES.chromium.html` in the packaged app root alongside `THIRD-PARTY-NOTICES.md` and `LICENSE.fateqviz.txt`).

## Android native runtime libraries (Apache-2.0)

In addition to the MIT Capacitor runtime packages (`@capacitor/core`, `@capacitor/android`, `@capacitor/app`) and `tslib` (`0BSD`), the Android APK compiles and links the following AndroidX runtime libraries declared in `android/app/build.gradle`, `android/variables.gradle`, and `@capacitor/android`. All runtime AndroidX libraries are licensed under Apache-2.0. SQLite, Storage Access Framework, Photo Picker, `java.util.zip`, `TextToSpeech`, and `ClipboardManager` come directly from the Android OS platform SDK.

| Library | Version | Type | License | Link | Checked on | Used in stage |
|---|---|---|---|---|---|---|
| androidx.appcompat:appcompat | 1.8.0 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/appcompat | 2026-12-03 | A0, A8 |
| androidx.coordinatorlayout:coordinatorlayout | 1.3.0 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/coordinatorlayout | 2026-12-03 | A0, A8 |
| androidx.core:core | 1.19.1 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/core | 2026-12-03 | A0, A7, A8 |
| androidx.core:core-splashscreen | 1.2.0 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/core | 2026-12-03 | A0, A7, A8 |
| androidx.activity:activity | 1.13.0 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/activity | 2026-12-03 | A0, A5, A7, A8 |
| androidx.fragment:fragment | 1.9.1 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/fragment | 2026-12-03 | A0, A8 |
| androidx.webkit:webkit | 1.17.1 | AndroidX runtime | Apache-2.0 | https://developer.android.com/jetpack/androidx/releases/webkit | 2026-12-03 | A0, A8 |

Gradle test-only dependencies (`junit:junit` 4.13.2 under EPL-1.0, `androidx.test.ext:junit` 1.3.0 under Apache-2.0, and `androidx.test.espresso:espresso-core` 3.7.0 under Apache-2.0) are declared as `testImplementation` / `androidTestImplementation` only and do NOT ship in the release APK.
