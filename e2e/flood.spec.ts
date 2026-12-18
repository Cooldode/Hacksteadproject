// The Flood button on Walt's screen, in the demo (which never dials).
// Covers the bugs found reviewing PR #1: an alert with the power on, Walt's own
// wording, the panel surviving a power change, and stop-sign depths.

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const PHOTO = 'e2e/fixtures/flood-sample.jpg' // synthetic, with fake GPS data in EXIF

async function openDemo(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo' }).click()
  await expect(page.getByText('Hi, Walt.')).toBeVisible()
}

async function viewAs(page: Page, person: 'Walt' | 'Maria' | 'Jordan' | 'Denise') {
  await page.getByRole('tab', { name: new RegExp(person) }).first().click()
}

async function tapFlood(page: Page) {
  await page.getByRole('button', { name: 'Flood', exact: true }).click()
  await expect(page.getByText('Flood: what to do now')).toBeVisible()
}

async function noViolations(page: Page) {
  await page.waitForTimeout(400) // let button color transitions finish
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

test('Flood with the power on alerts Maria and Denise, and never dials', async ({ page }) => {
  await openDemo(page)
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
  await tapFlood(page)
  await expect(page.getByText(/Demo: this would open your phone's dialer/).first()).toBeVisible()
  await noViolations(page)

  // Walt's own tap: his screen must not say a neighbor is calling for him,
  // and the power is still on.
  await expect(page.getByText(/You reported an emergency\. Maria can see it in Porchlight/)).toBeVisible()
  await expect(page.getByText(/is calling 911 for you/)).toHaveCount(0)
  await expect(page.getByText('The power is on.')).toBeVisible()

  await viewAs(page, 'Maria')
  await expect(page.getByText(/Walt H\. reported an emergency/)).toBeVisible()
  await expect(page.getByRole('alert').getByText(/^Flood emergency\./)).toBeVisible()

  await viewAs(page, 'Denise')
  await expect(page.locator('ol li').first()).toContainText('Walt H.')
  await expect(page.locator('ol li').first()).toContainText('Emergency: 911')

  // Maria closes the case: back to normal everywhere.
  await viewAs(page, 'Maria')
  await page.getByRole('button', { name: /Close this case/ }).click()
  await viewAs(page, 'Walt')
  await expect(page.getByText('The power is on.')).toBeVisible()
  await expect(page.getByText(/You reported an emergency/)).toHaveCount(0)
})

test('the Flood alert and panel survive the power going out', async ({ page }) => {
  await openDemo(page)
  await tapFlood(page)
  await page.getByRole('button', { name: /Demo controls/ }).click()
  await page.getByRole('button', { name: 'Simulate outage' }).click()
  await expect(page.getByText('The power is out.')).toBeVisible()
  await expect(page.getByText('Flood: what to do now')).toBeVisible()
  await expect(page.getByText(/You reported an emergency/)).toBeVisible()
  await viewAs(page, 'Maria')
  await expect(page.getByText(/Walt H\. reported an emergency/)).toBeVisible()
})

test('flood photo: location data removed, stop-sign depth includes the sign height', async ({ page }) => {
  await openDemo(page)
  await tapFlood(page)
  await page.locator('input[type="file"]:not([capture])').setInputFiles(PHOTO)
  const photo = page.locator('img[alt^="Flood photo"]')
  await expect(photo).toBeVisible()
  const left = await photo.evaluate(async (img: HTMLImageElement) => {
    const text = new TextDecoder('latin1').decode(new Uint8Array(await (await fetch(img.src)).arrayBuffer()))
    return { exif: text.includes('Exif'), camera: text.includes('PorchlightTestCam') }
  })
  expect(left).toEqual({ exif: false, camera: false })
  await noViolations(page)

  // Center box, waterline halfway up the sign face.
  await page.getByRole('button', { name: 'Use a box in the center' }).click()
  await page.getByRole('button', { name: 'Stop sign' }).click()
  await page.getByRole('button', { name: 'Estimate depth' }).click()
  const estimate = await page.getByText(/Estimated water depth:/).first().innerText()
  const minCm = Number(/(\d+(?:\.\d+)?) to/.exec(estimate)?.[1])
  expect(minCm, estimate).toBeGreaterThanOrEqual(152) // 5 ft: the lowest a stop sign is mounted
  await expect(page.getByText(/^Confidence: medium/i)).toBeVisible()
  await noViolations(page)

  await page.getByRole('button', { name: 'Send to my contacts' }).click()
  await expect(page.getByRole('button', { name: 'Sent to my contacts' })).toBeVisible()
  await viewAs(page, 'Maria')
  await expect(page.getByText(/Flood depth estimate: \d+/).first()).toBeVisible()
})
