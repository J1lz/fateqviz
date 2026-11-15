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
