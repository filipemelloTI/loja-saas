import { defineConfig, devices } from '@playwright/test'
import { carregarEnvLocal } from './tests/e2e/env'

carregarEnvLocal()

/**
 * Loja de demonstração para prints de tela (antes/depois do visual). Não é teste: monta uma loja
 * com aparelhos, acessórios, vendas e OS no Supabase LOCAL e tira as fotos.
 *   npx playwright test -c playwright.demo.config.ts
 * Porta própria (3200) para não esbarrar no e2e (3100).
 */
const PORTA = Number(process.env.DEMO_PORT ?? 3200)

export default defineConfig({
  testDir: './tests/demo',
  globalSetup: './tests/e2e/global-setup.ts',
  workers: 1,
  timeout: 600_000,
  expect: { timeout: 30_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORTA}`,
    actionTimeout: 30_000,
    navigationTimeout: 90_000,
    viewport: { width: 1280, height: 860 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run dev -- --port ${PORTA}`,
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
