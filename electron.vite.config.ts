import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Dev server needs inline scripts (React refresh) and a websocket (HMR); production keeps the strict policy.
const devCsp = {
  name: 'fateqviz-dev-csp',
  apply: 'serve' as const,
  transformIndexHtml: (html: string) =>
    html
      .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
      .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
      .replace("connect-src 'none'", "connect-src 'self' ws://127.0.0.1:*")
}

export default defineConfig({
  main: {},
  preload: {},
  // assetsInlineLimit 0: fonts must stay files, data: URIs are not allowed by font-src 'self'.
  // Explicit IPv4 host: Vite's default 'localhost' bound only to ::1 while Electron dialed 127.0.0.1.
  renderer: { server: { host: '127.0.0.1', port: 5173, fs: { allow: [resolve('.')] } }, plugins: [react(), devCsp], build: { assetsInlineLimit: 0 } }
})
