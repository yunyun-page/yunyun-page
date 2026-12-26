// @ts-check
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: 'e2e/**/*.spec.mjs',
  // CI에서 실패 시 재시도 없음 — 예산 위반은 회귀로 간주한다.
  retries: 0,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8787',
    trace: 'retain-on-failure',
  },
  expect: {
    timeout: 10_000,
  },
  webServer: {
    // Worker 라우트(/projects.json, /version.json, /health)까지 실제 환경으로 검증하기 위해
    // astro preview 대신 wrangler dev(Static Assets + Worker 바인딩)를 기동한다.
    command: 'npx wrangler dev --port 8787',
    url: 'http://127.0.0.1:8787/',
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
