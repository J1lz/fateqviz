// Pure so it can be unit tested without Electron. A smoke run must never fall back to the real data folder.
export function resolveDataDir(env: Record<string, string | undefined>, defaultDir: string): string {
  const override = env['FATEQVIZ_DATA_DIR']
  if (override) return override
  if (env['FATEQVIZ_SMOKE'] === '1') {
    throw new Error('FATEQVIZ_SMOKE=1 requires FATEQVIZ_DATA_DIR (a temp folder); refusing to use the real data folder')
  }
  return defaultDir
}
