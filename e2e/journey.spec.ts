import { expect, test, type Page } from '@playwright/test'

// The spec §39 demo journey in a real browser, against the production build (with its real CSP and service worker),
// at 390 / 820 / 1440 px. Each project starts with an empty browser profile, so the demo data is seeded fresh.
// The unit-level version of this walk is src/features/journey.test.tsx; this one adds what jsdom can't:
// a real canvas (photo compression), real file inputs, real focus, the map, offline mode and the CSP.

const primaryNav = (page: Page) => page.locator('nav[aria-label="Primary"]:visible')

/** Uses the Settings demo date simulator, the way a person demoing the app would. */
async function setDemoDate(page: Page, preset: '7 days before' | 'Day 1, 08:30' | 'Day after trip') {
  await page.goto('/settings')
  await page.getByRole('button', { name: preset }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Demo date:' })).toBeVisible()
}

// A real (1×1) PNG, so the browser's image pipeline runs for real when it is chosen.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test.describe('Goa journey', () => {
  test('prepare → live → capture → publish → reuse', async ({ page }) => {
    test.setTimeout(120_000)
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => ((window as unknown as { __csp: string[] }).__csp ??= []).push(`${e.violatedDirective} ${e.blockedURI}`))
    })

    // Seven days out: countdown, checklist and the first reminder.
    await setDemoDate(page, '7 days before')
    await page.goto('/trips/trip-goa')
    await expect(page.getByRole('heading', { level: 1, name: '5 Days in Goa' })).toBeVisible()
    await expect(page.getByText('7 days to go')).toBeVisible()
    await page.goto('/trips/trip-goa/checklist')
    await expect(page.getByRole('heading', { name: 'Before you go' })).toBeVisible()
    await page.goto('/notifications')
    await expect(page.getByText('Your Goa trip starts in 7 days.')).toBeVisible({ timeout: 15_000 })

    // Trip day: Live appears in the navigation, with the first-activity greeting and a directions link.
    await setDemoDate(page, 'Day 1, 08:30')
    await page.goto('/')
    await primaryNav(page).getByRole('link', { name: 'Live' }).click()
    await expect(page).toHaveURL(/\/trips\/trip-goa\/live$/)
    await expect(page.getByText('Good morning. Your first activity starts at 9:30 AM.')).toBeVisible()
    await expect(page.getByRole('link', { name: /Navigate to Next/ })).toHaveAttribute('target', '_blank')

    // On the way → arrived → done.
    await page.getByRole('button', { name: /on my way/ }).click()
    await page.getByRole('button', { name: /I.ve arrived/ }).click()
    await expect(page.getByText('Happening now')).toBeVisible()
    await page.getByRole('button', { name: /Mark done/ }).click()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible() // the "done" toast

    // A note, then a photo (compressed by the real browser, uploaded in the background).
    await page.getByRole('link', { name: /Add memory/ }).click()
    await page.getByRole('button', { name: /Note/ }).click()
    await page.getByLabel('Your note').fill('Landed. Humid, golden light.')
    await page.getByRole('button', { name: 'Save memory' }).click()
    await expect(page).toHaveURL(/\/trips\/trip-goa\/memories$/)
    await expect(page.getByRole('heading', { name: /Day 1/ })).toBeVisible()
    await expect(page.getByText('Landed. Humid, golden light.')).toBeVisible()

    await page.getByRole('link', { name: 'Add memory' }).click()
    await page.getByLabel('Choose photos').setInputFiles({ name: 'sunset.png', mimeType: 'image/png', buffer: PNG })
    await page.getByLabel('Caption (optional)').fill('Sunset at Candolim Beach')
    await page.getByRole('button', { name: 'Save memory' }).click()
    // Saving offers to share the photo to other apps; the photo is ready once the platform buttons are enabled.
    const share = page.getByRole('dialog', { name: 'Saved. Share it too?' })
    await expect(share.getByRole('button', { name: 'Instagram' })).toBeEnabled({ timeout: 15_000 })
    await expect(share.getByLabel('Caption')).toHaveValue('Sunset at Candolim Beach')
    await share.getByRole('button', { name: 'Not now' }).click()
    await expect(share).toBeHidden()
    await expect(page.getByRole('img', { name: 'Sunset at Candolim Beach' })).toBeVisible()
    await expect(page.getByText('Waiting to upload')).toHaveCount(0, { timeout: 15_000 })

    // A story from the photo.
    await page.getByRole('link', { name: /Create story/ }).click()
    await page.getByLabel('Title').fill('Day 1 — Goa')
    await page.getByRole('button', { name: /Sunset at Candolim Beach/ }).click()
    await page.getByRole('button', { name: 'Save story' }).click()
    const story = page.getByRole('dialog', { name: 'Story: Day 1 — Goa' })
    await expect(story).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(story).toBeHidden()

    // After the trip: the prompt, then publish.
    await setDemoDate(page, 'Day after trip')
    await page.goto('/trips/trip-goa')
    await expect(page.getByText('Turn your memories into a shareable trip?')).toBeVisible()
    await page.getByRole('link', { name: 'Share this trip' }).click()
    await page.getByRole('radio', { name: /^Public/ }).check()
    await page.getByLabel('Description').fill('Five days of sunsets, temples and street food in Goa.')
    await page.getByRole('button', { name: 'Publish trip' }).click()
    await expect(page.getByText('Your trip is live')).toBeVisible()
    const link = (await page.locator('p.font-mono').innerText()).trim()
    expect(link).toMatch(/\/t\/5-days-in-goa-[a-z0-9]{4}$/)

    // Someone opens the link: a public page with its own title and preview tags, then copies it.
    await page.goto(link)
    await expect(page.getByRole('heading', { level: 1, name: '5 Days in Goa' })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', '5 Days in Goa')
    await expect(page.getByRole('img', { name: 'Sunset at Candolim Beach' })).toBeVisible() // their photo is on the public page
    await page.getByRole('button', { name: 'Use This Itinerary' }).click()
    const dialog = page.getByRole('dialog', { name: 'Use this itinerary' })
    // Open the calendar, page forward to February 2027 and pick the 1st.
    await dialog.getByRole('button', { name: /^When do you want to start\?/ }).click()
    const calendar = page.getByRole('dialog', { name: 'Choose when do you want to start?' })
    for (let i = 0; i < 36 && !(await calendar.getByRole('grid', { name: 'February 2027' }).isVisible()); i++) {
      await calendar.getByRole('button', { name: 'Next month' }).click()
    }
    await calendar.getByRole('button', { name: 'Monday, 1 February 2027' }).click()
    await dialog.getByRole('button', { name: 'Copy to my trips' }).click()
    // Copying writes every day and activity to the device; Playwright's WebKit (in-memory IndexedDB) takes ~8 s for it, real browsers far less.
    await expect(page).toHaveURL(/\/trips\/[^/]+\/itinerary(\/day\/1)?$/, { timeout: 30_000 }) // the itinerary opens on its first day
    await expect(page.getByRole('heading', { level: 1, name: /\(copy\)/ })).toBeVisible()

    // Nothing the journey did was blocked by the content security policy.
    expect(await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])).toEqual([])
  })

  test('a signed-out visitor can read a public trip and is asked to sign in only to save', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('demo-signed-out', '1'))
    const url = '/t/7-days-in-kerala-food-backwaters-k7p2'
    await page.goto(url)
    await expect(page.getByRole('heading', { level: 1, name: /7 Days in Kerala/ })).toBeVisible()
    await page.getByRole('button', { name: /^Save$/ }).click()
    await expect(page).toHaveURL(/\/signin$/)
    await page.getByRole('button', { name: 'Continue as demo traveller' }).click()
    await expect(page).toHaveURL(new RegExp(`${url}$`)) // straight back where they were
    await page.getByRole('button', { name: /^Save$/ }).click()
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
  })

  test('works offline: edits are kept on the device and sync when the connection returns', async ({ page, context, browserName }) => {
    // The offline banner follows `navigator.onLine`. In Firefox under automation that value stays true whatever the offline
    // switch says (checked: it stays true even with Firefox's own offline preference set), so this cannot be driven here.
    // Not covered for Firefox: check by hand (Firefox menu → Work Offline, or airplane mode) before relying on it.
    test.skip(browserName === 'firefox', 'navigator.onLine cannot be driven in Firefox under automation')
    await page.goto('/trips/trip-goa/memories/new')
    await page.getByRole('button', { name: /Note/ }).click()
    await expect(page.getByLabel('Your note')).toBeVisible()
    await context.setOffline(true)
    await expect(page.getByText(/Offline mode/)).toBeVisible()

    await page.getByLabel('Your note').fill('Written with no signal')
    await page.getByRole('button', { name: 'Save memory' }).click()
    await expect(page.getByText('Written with no signal')).toBeVisible()
    await expect(page.getByRole('status', { name: /waiting for a connection/ })).toBeVisible()

    await context.setOffline(false)
    await expect(page.getByText(/Offline mode/)).toBeHidden()
    await expect(page.getByRole('status', { name: /waiting for a connection|waiting to sync|Syncing/ })).toBeHidden({ timeout: 20_000 })
  })
})
