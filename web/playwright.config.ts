import { defineConfig, devices } from '@playwright/test';
import { homedir } from 'node:os';

export default defineConfig({
  testDir: 'tests',
  // Kept out of the project folder, where a sync program can lock the files.
  outputDir: process.env.CI ? 'test-results' : `${homedir()}/.peg-and-hire/browser-tests`,
  // The booking journey is long, and a small server is slow.
  timeout: 60_000,
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:8120',
    trace: 'retain-on-failure',
    channel: process.env.CI ? undefined : 'chrome',
  },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
});
