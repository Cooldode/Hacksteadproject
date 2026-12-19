// Live mode, several simulated phones, real Supabase services running locally.
// Run with: npm run db:start, then npm run e2e:live

import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

const API = process.env.LIVE_API_URL!
const ANON = process.env.LIVE_ANON_KEY!

interface Phone {
  ctx: BrowserContext
  page: Page
}

async function phone(browser: Browser, opts: { clockStart?: number; path?: string; permissions?: string[] } = {}): Promise<Phone> {
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
    geolocation: { latitude: 45.0275, longitude: -84.6748 },
    permissions: ['geolocation', ...(opts.permissions ?? [])],
  })
  if (opts.clockStart) await ctx.clock.install({ time: opts.clockStart })
  const page = await ctx.newPage()
  await page.goto(opts.path ?? '/')
  // An invite link opens the join screen directly; otherwise pick live mode on the landing page.
  if (!opts.path) await page.getByRole('button', { name: /Live mode/ }).click()
  return { ctx, page }
}

async function startNeighborhood(page: Page, name: string): Promise<string> {
  await page.getByRole('button', { name: 'Start a neighborhood' }).click()
  await page.getByLabel('Your name (shown to the group)').fill(name)
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByText(/join code/).first()).toBeVisible({ timeout: 20_000 })
  return (await page.locator('body').innerText()).match(/[Jj]oin code:?\s+([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})/)![1]
}

async function join(page: Page, name: string, code: string, role: 'Resident' | 'Caregiver' | 'Neighbor') {
  await page.getByRole('button', { name: 'Join with a code' }).click()
  await page.getByLabel('Your name (shown to the group)').fill(name)
  await page.getByLabel('Join code').fill(code)
  await page.getByLabel(new RegExp(role)).check()
  await page.getByRole('button', { name: 'Join', exact: true }).click()
}

/** Call Supabase's REST API as the user signed in on this page. */
async function api(page: Page, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  return page.evaluate(
    async ([url, method, anon, body]) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))!
      const token = JSON.parse(localStorage.getItem(key)!).access_token
      const r = await fetch(url as string, {
        method: method as string,
        headers: { apikey: anon as string, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: body ? JSON.stringify(body) : undefined,
      })
      let json = null
      try {
        json = await r.json()
      } catch {
        // no body
      }
      return { status: r.status, body: json }
    },
    [API + path, method, ANON, body] as const,
  )
}

/** Caregiver sets up Walt's household and links Walt's phone. */
async function setUpWalt(maria: Page, walt: Page, devices: { poc?: number; wheelchair?: number; cylinder?: boolean } = { poc: 3 }) {
  await expect(maria.getByLabel(/Resident's phone/).locator('option', { hasText: 'Walt T.' })).toHaveCount(1, { timeout: 20_000 })
  await maria.getByLabel('Name', { exact: true }).fill('Walt T.')
  await maria.getByLabel(/Resident's phone/).selectOption({ label: 'Walt T.' })
  await maria.getByLabel(/^Address/).fill('1 Test Rd (fictional)')
  await maria.getByLabel('Access notes').fill('Side door')
  let runtimeFields = 0
  if (devices.poc) {
    await maria.getByLabel('Add a device or backup').selectOption('poc')
    await maria.getByLabel('Backup runtime in hours').nth(runtimeFields++).fill(String(devices.poc))
  }
  if (devices.cylinder) await maria.getByLabel('Add a device or backup').selectOption('oxygen_cylinder')
  if (devices.wheelchair) {
    await maria.getByLabel('Add a device or backup').selectOption('power_wheelchair')
    await maria.getByLabel('Backup runtime in hours').nth(runtimeFields++).fill(String(devices.wheelchair))
  }
  await maria.getByRole('button', { name: 'Save' }).click()
  await expect(walt.getByText('Hi, Walt.')).toBeVisible({ timeout: 30_000 })
}

async function verify(denise: Page, jordan: Page) {
  await denise.getByRole('tab', { name: 'Neighbors' }).click()
  await denise.locator('section', { hasText: 'Jordan' }).getByRole('button', { name: 'Verify' }).click()
  await expect(jordan.getByText('Requests near you')).toBeVisible({ timeout: 30_000 })
  const optIn = jordan.getByLabel('I can receive nearby wellness requests')
  await optIn.click()
  await expect(optIn).toBeChecked() // saved locally first, so the box updates a moment later
  await denise.getByRole('tab', { name: 'Dashboard' }).click()
}

test('sync, airplane mode, and address privacy across five phones', async ({ browser }) => {
  const denise = await phone(browser)
  const code = await startNeighborhood(denise.page, 'Denise')
  const walt = await phone(browser)
  await join(walt.page, 'Walt T.', code, 'Resident')
  await expect(walt.page.getByText('Welcome, Walt T.')).toBeVisible({ timeout: 20_000 })
  const maria = await phone(browser)
  await join(maria.page, 'Maria', code, 'Caregiver')
  const jordan = await phone(browser)
  await join(jordan.page, 'Jordan', code.toLowerCase(), 'Neighbor') // codes are case-insensitive
  const eve = await phone(browser)
  await join(eve.page, 'Eve', code, 'Neighbor')
  await expect(eve.page.getByText(/hasn't verified you/)).toBeVisible({ timeout: 20_000 })

  await setUpWalt(maria.page, walt.page, { poc: 3, cylinder: true })
  await verify(denise.page, jordan.page)

  // Power out and a check-in reach the caregiver.
  await walt.page.getByRole('button', { name: 'My power is out' }).click()
  await expect(maria.page.getByRole('button', { name: /Power's back on/ })).toBeVisible({ timeout: 20_000 })
  await walt.page.getByRole('button', { name: "I'm OK" }).click()
  await expect(maria.page.getByText(/Checked in at/)).toBeVisible({ timeout: 20_000 })

  // Airplane mode: both writes queue on the phone, then arrive after reconnecting (spec test 5).
  await walt.ctx.setOffline(true)
  await jordan.ctx.setOffline(true)
  await walt.page.getByRole('button', { name: 'I need help' }).click()
  await walt.page.getByRole('button', { name: 'Yes, ask for help' }).click()
  await expect(walt.page.getByText(/Offline · 1 update waiting to sync/)).toBeVisible({ timeout: 15_000 })
  await jordan.page.getByRole('tab', { name: 'Needs & offers' }).click()
  await jordan.page.getByRole('button', { name: 'Post a need or offer' }).click()
  await jordan.page.getByLabel('Post text').fill('Need to charge a battery')
  await jordan.page.getByRole('button', { name: 'Post', exact: true }).click()
  await expect(jordan.page.getByText(/Offline · 1 update waiting to sync/)).toBeVisible({ timeout: 15_000 })
  await walt.ctx.setOffline(false)
  await jordan.ctx.setOffline(false)
  await jordan.page.getByRole('tab', { name: 'Wellness checks' }).click()
  await expect(jordan.page.getByRole('button', { name: 'Accept wellness check' })).toBeVisible({ timeout: 10_000 })
  await denise.page.getByRole('tab', { name: 'Board', exact: true }).click()
  await expect(denise.page.getByText('Need to charge a battery')).toBeVisible({ timeout: 10_000 })

  // Privacy: an unverified neighbor gets nothing, even after recording an "accept" through the API.
  const hid = (await api(eve.page, 'GET', '/rest/v1/households?select=id')).body[0].id
  const eveId = (await api(eve.page, 'GET', '/rest/v1/members?select=id&display_name=eq.Eve')).body[0].id
  const groupId = (await api(eve.page, 'GET', '/rest/v1/groups?select=id')).body[0].id
  const now = Date.now()
  const accept = await api(eve.page, 'POST', '/rest/v1/events', {
    id: crypto.randomUUID(), group_id: groupId, household_id: hid, actor_member_id: eveId,
    type: 'neighbor_accept', at: now, note: '', created_at: now, updated_at: now,
  })
  expect(accept.status).toBe(400)
  expect((await api(eve.page, 'POST', '/rest/v1/rpc/get_household_private', { p_household_id: hid })).body).toEqual([])
  expect([401, 403]).toContain((await api(eve.page, 'GET', '/rest/v1/household_private?select=*')).status)

  // A verified neighbor who accepts sees the address; the reveal is logged for the captain only.
  await jordan.page.getByRole('button', { name: 'Accept wellness check' }).click()
  await expect(jordan.page.getByText('1 Test Rd (fictional)')).toBeVisible({ timeout: 20_000 })
  await jordan.page.getByRole('button', { name: 'Checked: OK' }).click()
  await expect(maria.page.getByText(/Checked by Jordan/)).toBeVisible({ timeout: 20_000 })
  expect((await api(denise.page, 'GET', '/rest/v1/reveal_log?select=member_id')).body.length).toBeGreaterThanOrEqual(1)
  expect((await api(jordan.page, 'GET', '/rest/v1/reveal_log?select=member_id')).body).toEqual([])
})

test('escalation over time: missed check-in, caregiver timeout, unreachable phone', async ({ browser }) => {
  const start = Date.now()
  const denise = await phone(browser, { clockStart: start })
  const code = await startNeighborhood(denise.page, 'Denise')
  const walt = await phone(browser, { clockStart: start })
  await join(walt.page, 'Walt T.', code, 'Resident')
  await expect(walt.page.getByText('Welcome, Walt T.')).toBeVisible({ timeout: 20_000 })
  const maria = await phone(browser, { clockStart: start })
  await join(maria.page, 'Maria', code, 'Caregiver')
  const jordan = await phone(browser, { clockStart: start })
  await join(jordan.page, 'Jordan', code, 'Neighbor')
  await setUpWalt(maria.page, walt.page, { cylinder: true })
  await verify(denise.page, jordan.page)
  // Shorten check-ins to the database minimum (15 min) to keep the test short.
  const hid = (await api(maria.page, 'GET', '/rest/v1/households?select=id')).body[0].id
  expect((await api(maria.page, 'PATCH', `/rest/v1/households?id=eq.${hid}`, { check_in_interval_min: 15, updated_at: Date.now() + 10_000 })).status).toBe(200)
  await maria.page.waitForTimeout(2500)

  const everyone = [denise, walt, maria, jordan]
  const advance = async (phones: Phone[], minutes: number) => {
    for (const p of phones) await p.ctx.clock.fastForward(`${String(minutes).padStart(2, '0')}:00`)
  }

  await walt.page.getByRole('button', { name: 'My power is out' }).click()
  await expect(maria.page.getByRole('button', { name: /Power's back on/ })).toBeVisible({ timeout: 20_000 })

  // Walt's phone is online but nobody taps "I'm OK".
  await advance(everyone, 16)
  await expect(maria.page.getByText(/phone is online, but nobody tapped/)).toBeVisible({ timeout: 30_000 })
  await expect(jordan.page.getByRole('button', { name: 'Accept wellness check' })).toHaveCount(0)
  // Caregiver doesn't respond within 15 minutes: neighbors are asked.
  await advance(everyone, 16)
  await expect(jordan.page.getByRole('button', { name: 'Accept wellness check' })).toBeVisible({ timeout: 30_000 })

  // "I'm OK" cancels the request; then Walt's phone dies and he becomes Unreachable.
  await walt.page.getByRole('button', { name: "I'm OK" }).click()
  await expect(jordan.page.getByRole('button', { name: 'Accept wellness check' })).toHaveCount(0, { timeout: 20_000 })
  await walt.page.close()
  await advance([denise, maria, jordan], 17)
  await expect(maria.page.getByText(/phone isn't reachable/)).toBeVisible({ timeout: 30_000 })
  await expect(denise.page.locator('ol li').first()).toContainText('Walt T.')

  // Live mode reopens offline with last-known data.
  await jordan.ctx.setOffline(true)
  await jordan.page.reload()
  await expect(jordan.page.getByRole('tab', { name: /Wellness checks/ })).toBeVisible({ timeout: 10_000 })
  await expect(jordan.page.getByText(/Offline/)).toBeVisible({ timeout: 20_000 })
  await jordan.ctx.setOffline(false)
})

test('removing a device in Setup removes it on the resident\'s phone', async ({ browser }) => {
  const denise = await phone(browser)
  const code = await startNeighborhood(denise.page, 'Denise')
  const walt = await phone(browser)
  await join(walt.page, 'Walt T.', code, 'Resident')
  await expect(walt.page.getByText('Welcome, Walt T.')).toBeVisible({ timeout: 20_000 })
  const maria = await phone(browser)
  await join(maria.page, 'Maria', code, 'Caregiver')
  await setUpWalt(maria.page, walt.page, { poc: 3, wheelchair: 10 })
  await expect(walt.page.getByRole('heading', { name: 'Mobility' })).toBeVisible({ timeout: 30_000 })
  await maria.page.getByRole('tab', { name: 'Setup' }).click()
  await expect(maria.page.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(2, { timeout: 10_000 })
  await maria.page.getByRole('button', { name: 'Remove', exact: true }).nth(1).click()
  await maria.page.getByRole('button', { name: 'Save' }).click()
  await expect(walt.page.getByRole('heading', { name: 'Mobility' })).toHaveCount(0, { timeout: 30_000 })
  await expect(walt.page.getByRole('heading', { name: 'Oxygen' })).toBeVisible()
})

test('Flood with the power on reaches the caregiver and captain (911 link blocked in the test)', async ({ browser }) => {
  const denise = await phone(browser)
  const code = await startNeighborhood(denise.page, 'Denise')
  const walt = await phone(browser)
  await join(walt.page, 'Walt T.', code, 'Resident')
  await expect(walt.page.getByText('Welcome, Walt T.')).toBeVisible({ timeout: 20_000 })
  const maria = await phone(browser)
  await join(maria.page, 'Maria', code, 'Caregiver')
  await setUpWalt(maria.page, walt.page)

  // Live mode's Flood button is a real tel:911 link. The test browser must never follow it.
  const dialed: string[] = []
  walt.page.on('framenavigated', (f) => f.url().startsWith('tel:') && dialed.push(f.url()))
  await walt.page.evaluate(() =>
    document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a[href^="tel:"]')) e.preventDefault()
    }, true),
  )
  const flood = walt.page.getByRole('link', { name: 'Flood' })
  await expect(flood).toHaveAttribute('href', 'tel:911')
  await flood.click()

  await expect(walt.page.getByText(/You reported an emergency/)).toBeVisible()
  await expect(walt.page.getByText('The power is on.')).toBeVisible()
  await expect(maria.page.getByText(/Walt T\. reported an emergency/)).toBeVisible({ timeout: 30_000 })
  await expect(denise.page.getByText('Emergency: 911').first()).toBeVisible({ timeout: 30_000 })

  await maria.page.getByRole('button', { name: /Close this case/ }).click()
  await expect(walt.page.getByText(/You reported an emergency/)).toHaveCount(0, { timeout: 30_000 })
  expect(dialed).toEqual([])
})

test('invite link + opt-in at join; verification never undoes the opt-in', async ({ browser }) => {
  const denise = await phone(browser, { permissions: ['clipboard-read', 'clipboard-write'] })
  const code = await startNeighborhood(denise.page, 'Denise')
  expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/)
  // Share falls back to copying the link when the browser has no share sheet.
  await denise.page.getByRole('button', { name: 'Share invite link' }).click()
  await expect(denise.page.getByText('Invite link copied. Paste it in a text message.')).toBeVisible()
  const link = await denise.page.evaluate(() => navigator.clipboard.readText())
  expect(link).toContain(`/?join=${code}`)
  await denise.page.getByRole('button', { name: 'Copy code' }).click()
  await expect(denise.page.getByText('Code copied.')).toBeVisible()

  // Jordan opens the link: the join screen opens with the code filled in.
  const jordan = await phone(browser, { path: new URL(link).pathname + new URL(link).search })
  await expect(jordan.page.getByLabel('Join code')).toHaveValue(code)
  await jordan.page.getByLabel('Your name (shown to the group)').fill('Jordan')
  await jordan.page.getByLabel(/Neighbor/).check()
  await jordan.page.getByLabel(/I can receive nearby wellness requests/).check()
  await jordan.page.getByRole('button', { name: 'Join', exact: true }).click()
  await expect(jordan.page.getByText(/hasn't verified you/)).toBeVisible({ timeout: 20_000 })
  expect(new URL(jordan.page.url()).searchParams.has('join')).toBe(false)

  // Denise verifies right away. Her phone's copy of Jordan's profile may be stale;
  // that must not undo his opt-in (it used to).
  await denise.page.getByRole('tab', { name: 'Neighbors' }).click()
  await denise.page.locator('section', { hasText: 'Jordan' }).getByRole('button', { name: 'Verify' }).click()
  await expect(jordan.page.getByText(/You won't get wellness-check requests yet/)).toHaveCount(0, { timeout: 30_000 })
  await expect(jordan.page.getByLabel('I can receive nearby wellness requests')).toBeChecked()

  // Jordan turns it off and on again right after; the verification survives.
  const optIn = jordan.page.getByLabel('I can receive nearby wellness requests')
  await optIn.click()
  await expect(optIn).not.toBeChecked()
  await optIn.click()
  await expect(optIn).toBeChecked()
  await jordan.page.waitForTimeout(3000)
  await jordan.page.reload()
  await expect(jordan.page.getByLabel('I can receive nearby wellness requests')).toBeChecked({ timeout: 20_000 })
  await expect(jordan.page.getByText(/You won't get wellness-check requests yet/)).toHaveCount(0)
  const row = (await api(jordan.page, 'GET', '/rest/v1/members?select=verified,opted_in_wellness&display_name=eq.Jordan')).body[0]
  expect(row).toEqual({ verified: true, opted_in_wellness: true })
})

test('leave-by in live mode: assumed travel without a place, then the captain\'s place', async ({ browser }) => {
  const denise = await phone(browser)
  const code = await startNeighborhood(denise.page, 'Denise')
  const walt = await phone(browser)
  await join(walt.page, 'Walt T.', code, 'Resident')
  await expect(walt.page.getByText('Welcome, Walt T.')).toBeVisible({ timeout: 20_000 })
  const maria = await phone(browser)
  await join(maria.page, 'Maria', code, 'Caregiver')
  await setUpWalt(maria.page, walt.page)
  await walt.page.getByRole('button', { name: 'My power is out' }).click()
  await expect(walt.page.getByText('Leave by (estimate)')).toBeVisible()
  await expect(walt.page.getByText(/No place with power is set in Porchlight yet/)).toBeVisible()

  // The captain adds a confirmed place; Walt's leave-by now names it.
  await denise.page.getByRole('button', { name: 'Add a place with power' }).click()
  await denise.page.getByLabel('Name').fill('Public library')
  await denise.page.getByRole('button', { name: 'Save place' }).click()
  await expect(denise.page.getByText('Public library')).toBeVisible()
  await expect(walt.page.getByText(/Nearest place with power: Public library/)).toBeVisible({ timeout: 30_000 })

  // Removing it syncs too.
  await denise.page.getByRole('button', { name: 'Remove Public library' }).click()
  await expect(walt.page.getByText(/No place with power is set in Porchlight yet/)).toBeVisible({ timeout: 30_000 })
})
