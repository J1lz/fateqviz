# STEP_REPORT: этап 0a (репозиторий и каркас)

## Проверка docs/PLAN.md
Все 9 разделов на месте, таблица этапов содержит 0a–16 (включая 12, статистика), строки не обрезаны. Исправлений в PLAN.md не потребовалось.

## Окружение
Node v24.21.0, npm 11.19.0 (больше 20, остановки не было).

## Что изменено (файлы)
package.json, package-lock.json, .gitignore, tsconfig.json, electron.vite.config.ts, LICENSE, README.md, STEP_REPORT.md,
src/main/index.ts, src/preload/index.ts, src/renderer/index.html, src/renderer/main.tsx, src/shared/countLabel.ts,
tests/countLabel.test.ts, tests/smoke.test.ts, docs/CHECKLIST.md, docs/LICENSES.md. `git init` выполнен, коммитов нет.

## Версии (точные, devDependencies)
electron 45.3.2, electron-vite 6.0.0, vite 8.3.8, @vitejs/plugin-react 6.3.0, react / react-dom 19.3.1, typescript 7.0.2, vitest 5.1.0, @types/node 26.6.6, @types/react / react-dom 19.3.0, license-checker-rseidelsohn 5.0.1. Версии взяты из `npm view`; настройка electron-vite сверена через Context7. Playwright не добавлялся (лишняя зависимость): smoke-тест использует флаг окружения CARDFORGE_SMOKE.

## Безопасность
contextIsolation: true, nodeIntegration: false, sandbox: true. CSP в index.html: `default-src 'none'; script-src 'self'; connect-src 'none'…`; в dev-режиме плагин ослабляет её только для inline-скриптов React и ws://localhost. Главный процесс отменяет любой запрос, кроме file:/devtools:/data:/blob: и (в dev) хоста dev-сервера; новые окна и навигация запрещены.

## Проверки (npm test = сборка + vitest, 3 прогона подряд)
- Прогон 1: Test Files 2 passed (2), Tests 2 passed (2)
- Прогон 2: Test Files 2 passed (2), Tests 2 passed (2)
- Прогон 3: Test Files 2 passed (2), Tests 2 passed (2)
Состав: unit-тест countLabel и smoke-тест (реальный запуск Electron): заголовок окна "CardForge", h1 "CardForge", заблокированных сетевых запросов 0, код выхода 0. `npm run typecheck` без ошибок.
`npm run dev` запущен по-настоящему: процесс Electron с окном "CardForge" найден через Get-Process; ERR_CONNECTION_REFUSED в логе появился только при завершении по таймауту.

## Лицензии
12 прямых зависимостей: MIT (typescript Apache-2.0, license-checker BSD-3-Clause). Из 231 пакета исключения (все dev-only): lightningcss MPL-2.0, caniuse-lite CC-BY-4.0, spdx-exceptions/spdx-ranges CC-BY-3.0, 12 пакетов BlueOak-1.0.0. GPL/AGPL не найдено. Подробности в docs/LICENSES.md.

## Не проверено
- Вид окна глазами (скриншоты не делались): проверены заголовок и h1 кодом.
- Отдельного теста на нарушения CSP нет.
- В LICENSE владелец оставлен заглушкой.
- Записи в Obsidian и graphify не делались (graphify-out отсутствует).
- /ponytail-review не запускался.
