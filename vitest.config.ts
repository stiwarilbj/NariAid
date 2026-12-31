import { configDefaults, defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    environment: 'node',
    clearMocks: true,
    exclude: [...configDefaults.exclude, 'tests/**'],
    setupFiles: ['./tests/vitest-setup.ts'],
    coverage: { reporter: ['text', 'json', 'html'] },
  },
})
