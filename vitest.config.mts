import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

// Tests de la logique sans interface : calcul des axes, lecture MetaTFT, stockage local.
export default defineConfig({
  resolve: { alias: { '@shared': resolve('src/shared') } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' }
})
