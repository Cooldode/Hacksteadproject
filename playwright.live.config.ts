// Live-mode end-to-end tests against a LOCAL Supabase (no account needed).
//   1. npm run db:start      (Docker must be running)
//   2. npm run e2e:live
// Each test simulates several phones (separate browser contexts) syncing through Supabase.

import { execSync } from 'node:child_process'
import { defineConfig, devices } from '@playwright/test'

function localSupabase(): { API_URL: string; ANON_KEY: string } {
  try {
    const out = execSync('npx --yes supabase@3 status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return JSON.parse(out)
  } catch {
    throw new Error('Local Supabase is not running. Start it with: npm run db:start')
  }
}

const sb = localSupabase()
process.env.LIVE_API_URL = sb.API_URL
process.env.LIVE_ANON_KEY = sb.ANON_KEY

export default defineConfig({
  testDir: './e2e-live',
  timeout: 180_000,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:4174',
    geolocation: { latitude: 45.0275, longitude: -84.6748 },
    permissions: ['geolocation'],
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
    timeout: 180_000,
    env: { VITE_SUPABASE_URL: sb.API_URL, VITE_SUPABASE_ANON_KEY: sb.ANON_KEY },
  },
})
