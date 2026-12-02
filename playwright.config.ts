import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:4184/astrophoto-anatomy/',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 980 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
  ],
  webServer: {
    command: 'npm run preview -- --port 4184 --strictPort --base=/astrophoto-anatomy/',
    url: 'http://127.0.0.1:4184/astrophoto-anatomy/',
    reuseExistingServer: !process.env.CI
  }
})
