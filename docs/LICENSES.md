# License tracking table

All entries are devDependencies. The three fonts are bundled into the renderer build (latin and cyrillic subsets, no runtime network); OFL text is in each package's LICENSE file, to be copied into notices at stage 16. Check date: 2026-11-15, tool: `license-checker-rseidelsohn`.

| Name | Version | Type | License | Link | Checked on | Used in stage |
|---|---|---|---|---|---|---|
| @fontsource/literata | 5.3.0 | font | OFL-1.1 | https://github.com/fontsource/font-files | 2026-11-15 | 0c |
| @fontsource/underdog | 5.3.0 | font | OFL-1.1 | https://github.com/fontsource/font-files | 2026-11-15 | 0c |
| @fontsource/yeseva-one | 5.3.0 | font | OFL-1.1 | https://github.com/fontsource/font-files | 2026-11-15 | 0c |
| @types/node | 26.6.6 | npm | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 2026-11-15 | 0a |
| @types/react | 19.3.0 | npm | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 2026-11-15 | 0a |
| @types/react-dom | 19.3.0 | npm | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 2026-11-15 | 0a |
| @vitejs/plugin-react | 6.3.0 | npm | MIT | https://github.com/vitejs/vite-plugin-react | 2026-11-15 | 0a |
| electron | 45.3.2 | npm | MIT | https://github.com/electron/electron | 2026-11-15 | 0a |
| electron-vite | 6.0.0 | npm | MIT | https://github.com/alex8088/electron-vite | 2026-11-15 | 0a |
| license-checker-rseidelsohn | 5.0.1 | npm | BSD-3-Clause | https://github.com/RSeidelsohn/license-checker-rseidelsohn | 2026-11-15 | 0a |
| react | 19.3.1 | npm | MIT | https://github.com/react/react | 2026-11-15 | 0a |
| react-dom | 19.3.1 | npm | MIT | https://github.com/react/react | 2026-11-15 | 0a |
| typescript | 7.0.2 | npm | Apache-2.0 | https://github.com/microsoft/TypeScript | 2026-11-15 | 0a |
| vite | 8.3.8 | npm | MIT | https://github.com/vitejs/vite | 2026-11-15 | 0a |
| vitest | 5.1.0 | npm | MIT | https://github.com/vitest-dev/vitest | 2026-11-15 | 0a |

## Transitive exceptions (231 packages checked, all dev-only, none shipped yet)
Summary: MIT 122, ISC 60, Apache-2.0 15, BlueOak-1.0.0 12, BSD-2/3-Clause 4, MPL-2.0 2, CC-BY-4.0 1, CC-BY-3.0 1, CC0-1.0 1, (MIT AND CC-BY-3.0) 1. The project itself shows UNLICENSED because package.json is private (LICENSE file is MIT).

| Package | License | Note |
|---|---|---|
| lightningcss, lightningcss-win32-x64-msvc 1.33.0 | MPL-2.0 | Pulled in by Vite. File-level copyleft, unmodified, build tool only. Decide at stage 16 whether it ships. |
| caniuse-lite 1.0.30001826 | CC-BY-4.0 | Browser data, build tool only. Attribution goes to notices at stage 16. |
| spdx-exceptions 2.5.0, spdx-ranges 2.1.1 | CC-BY-3.0 | License checker's own helpers, dev only. |
| glob, minimatch, tar, lru-cache and 8 others | BlueOak-1.0.0 | Permissive, not on the plan's list but equivalent to MIT/ISC. |

Electron bundles Chromium and other components under their own licenses (`LICENSES.chromium.html` in the Electron distribution). Include it in the installer at stage 16.
