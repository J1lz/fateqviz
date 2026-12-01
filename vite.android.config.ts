import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

// Standalone web build for Capacitor Android, separate from electron.vite.config.ts.
// assetsInlineLimit 0: fonts stay separate files so font-src 'self' works without data: URIs.
export default defineConfig({
  root: resolve(rootDir, 'src/renderer'),
  publicDir: false,
  base: './',
  plugins: [react()],
  build: {
    outDir: resolve(rootDir, 'out/android-web'),
    emptyOutDir: true,
    assetsInlineLimit: 0
  }
})
