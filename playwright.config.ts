import { defineConfig, devices } from '@playwright/test';

import 'dotenv/config';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Limit requests to the shared site by default. */
  retries: 0,
  workers: 1,
  /* Keep Playwright reports and collect Allure results for local and CI runs. */
  reporter: process.env.CI
    ? [
        ['list'],
        ['html', { open: 'never' }],
        ['junit', { outputFile: 'test-results/junit.xml' }],
        // Only when a CI step names an output file, so other runs don't print JSON to stdout.
        ...(process.env.PLAYWRIGHT_JSON_OUTPUT_NAME ? ([['json']] as const) : []),
        ['allure-playwright', { detail: false }],
      ]
    : [['list'], ['html', { open: 'never' }], ['allure-playwright', { detail: false }]],
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Application origin; UI tests can navigate to /shop. */
    baseURL: process.env.BASE_URL || 'https://playwright-playground.com/',

    /* Retain traces for failed tests even when retries are disabled. */
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  /* Configure API, desktop browser, and mobile projects. */
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      testIgnore: '**/api/**',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'playwright/.auth/user.json',
      },
      dependencies: ['setup'],
    },
    {
      name: 'api',
      testMatch: '**/api/**/*.spec.ts',
    },
    {
      name: 'firefox',
      testIgnore: '**/api/**',
      use: {
        ...devices['Desktop Firefox'],
        storageState: 'playwright/.auth/user.json',
      },
      dependencies: ['setup'],
    },
    {
      name: 'webkit',
      testIgnore: '**/api/**',
      use: { ...devices['Desktop Safari'], storageState: 'playwright/.auth/user.json' },
      dependencies: ['setup'],
    },
    {
      name: 'mobile',
      testIgnore: '**/api/**',
      use: { ...devices['Pixel 7'], storageState: 'playwright/.auth/user.json' },
      dependencies: ['setup'],
    },
    {
      name: 'mobile-iphone',
      testIgnore: '**/api/**',
      grep: /@smoke/,
      use: { ...devices['iPhone 14'], storageState: 'playwright/.auth/user.json' },
      dependencies: ['setup'],
    },
  ],

  /* Run your local dev server before starting the tests */
  // webServer: {
  //   command: 'npm run start',
  //   url: 'http://localhost:3000',
  //   reuseExistingServer: !process.env.CI,
  // },
});
