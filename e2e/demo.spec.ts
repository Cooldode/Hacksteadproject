// The demo, end to end, the way a judge would use it on a phone.
// Mirrors the hand acceptance tests in SPEC.md Section 15.

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function openDemo(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo' }).click()
  await expect(page.getByText('Hi, Walt.')).toBeVisible()
}

async function openControls(page: Page) {
  const button = page.getByRole('button', { name: /Demo controls/ })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
}

async function viewAs(page: Page, person: 'Walt' | 'Maria' | 'Jordan' | 'Denise') {
  await page.getByRole('tab', { name: new RegExp(person) }).first().click()
}

test('full story: Walt misses a check-in, Maria is alerted, Jordan checks on him (tests 2, 3, 4e)', async ({ page }) => {
  const backendRequests: string[] = []
  page.on('request', (r) => {
    if (/supabase/i.test(r.url())) backendRequests.push(r.url())
  })
  await openDemo(page)
  await openControls(page)
  await page.getByRole('button', { name: 'Simulate outage' }).click()
  await expect(page.getByText('The power is out.')).toBeVisible()
  await expect(page.getByText(/Oxygen: ~6h 1\dm left/)).toBeVisible()

  await page.getByRole('button', { name: "Skip Walt's check-in" }).click()
  await viewAs(page, 'Maria')
  await expect(page.getByText(/Walt missed the/)).toBeVisible()

  // Caregiver timeout (15 min) passes in ~3 s at 300x.
  await page.getByRole('button', { name: '300×' }).click()
  await expect(page.getByText(/Wellness check open for nearby verified neighbors/)).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: '1×' }).click()

  await viewAs(page, 'Denise')
  await expect(page.locator('ol li').first()).toContainText('Walt H.')
  await expect(page.locator('ol li').first()).toContainText('No check-in for')

  await viewAs(page, 'Jordan')
  await expect(page.getByText(/Lantern Way/)).toHaveCount(0) // address hidden before accepting
  await page.getByRole('button', { name: 'Accept wellness check' }).first().click()
  await expect(page.getByText('1186 Lantern Way (fictional)')).toBeVisible()
  await page.getByRole('button', { name: 'Checked: OK' }).click()

  await viewAs(page, 'Maria')
  await expect(page.getByText(/Checked by Jordan/)).toBeVisible()
  expect(backendRequests).toEqual([])
})

test('demo mode never dials 911 or any phone number', async ({ page }) => {
  await openDemo(page)
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Call 911' }).click()
  await expect(page.getByText(/Demo: this would open your phone's dialer/)).toBeVisible()
})

test("Walt's phone goes silent: he shows as Unreachable, not 'missed check-in' (test 4c)", async ({ page }) => {
  await openDemo(page)
  await openControls(page)
  await page.getByRole('button', { name: 'Simulate outage' }).click()
  await page.getByRole('button', { name: "Walt's phone goes silent" }).click()
  await page.getByRole('button', { name: "Skip Walt's check-in" }).click()
  await viewAs(page, 'Maria')
  await expect(page.getByText(/phone isn't reachable/)).toBeVisible()
})

test('area network outage: one banner and no flood of wellness requests (test 4d)', async ({ page }) => {
  await openDemo(page)
  await openControls(page)
  await page.getByRole('button', { name: 'Simulate outage' }).click()
  await page.getByRole('button', { name: 'Simulate area network outage' }).click()
  await page.getByRole('button', { name: "Skip Walt's check-in" }).click()
  await viewAs(page, 'Denise')
  await expect(page.getByText(/Likely area network outage: 4 of 8/)).toBeVisible()
  await viewAs(page, 'Jordan')
  await expect(page.getByRole('button', { name: 'Accept wellness check' })).toHaveCount(0)
})

test('Reset demo returns to the starting state (test 7)', async ({ page }) => {
  await openDemo(page)
  await openControls(page)
  await page.getByRole('button', { name: 'Simulate outage' }).click()
  await expect(page.getByText('The power is out.')).toBeVisible()
  await page.getByRole('button', { name: 'Reset demo' }).click()
  await expect(page.getByText('Hi, Walt.')).toBeVisible()
  await expect(page.getByText('The power is on.')).toBeVisible()
})

test('opens offline after the first visit (test 6)', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await openDemo(page)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Hi, Walt.')).toBeVisible()
  await page.getByRole('button', { name: 'My power is out' }).click()
  await expect(page.getByText(/Oxygen: ~/)).toBeVisible()
  await context.setOffline(false)
})

test('no accessibility violations (WCAG 2.1 A/AA) on the main screens', async ({ page }) => {
  const check = async (label: string) => {
    // Let color transitions finish first; mid-fade colors are not what people see.
    await page.waitForTimeout(400)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations.map((v) => `${label}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  }
  await page.goto('/')
  await check('landing')
  await page.getByRole('button', { name: 'Try the demo' }).click()
  await expect(page.getByText('Hi, Walt.')).toBeVisible()
  await openControls(page)
  await page.getByRole('button', { name: 'Simulate outage' }).click()
  await page.getByRole('button', { name: "Skip Walt's check-in" }).click()
  await check('walt')
  for (const person of ['Maria', 'Jordan', 'Denise'] as const) {
    await viewAs(page, person)
    await check(person.toLowerCase())
  }
})


test('keyboard arrows move between demo roles', async ({ page }) => {
  await openDemo(page)
  await page.getByRole('tab', { name: /Walt/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: /Maria/ })).toBeFocused()
  await expect(page.getByRole('tab', { name: /Maria/ })).toHaveAttribute('aria-selected', 'true')
})
