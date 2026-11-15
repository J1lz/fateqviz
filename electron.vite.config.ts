import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// Dev server needs inline scripts (React refresh) and a websocket (HMR); production keeps the strict policy.
const devCsp = {
  name: 'cardforge-dev-csp',
  apply: 'serve' as const,
  transformIndexHtml: (html: string) =>
    html
      .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
      .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
      .replace("connect-src 'none'", "connect-src 'self' ws://localhost:*")
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: { plugins: [react(), devCsp] }
})
