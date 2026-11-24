import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

/** The 2 second sample clip made by `npm run mock:sample`. A real video the browser can read. */
export const SAMPLE_VIDEO = fileURLToPath(new URL('../mock/sample.mp4', import.meta.url))

/** A file that is not really a video, with a name like one. The browser cannot read its length. */
export const fakeVideo = (name = 'fake.mp4') => ({ name, mimeType: 'video/mp4', buffer: Buffer.from('this is not a video') })

export const startButton = (page) => page.locator('button.start')

/** The name shown in the drop area (not the same name in Recent jobs). */
export const chosenFileName = (page, name) => page.locator('.drop .file-name', { hasText: name })

export async function chooseFile(page, file) {
  await page.getByTestId('file-input').setInputFiles(file)
}

export async function openManualTab(page) {
  await page.getByRole('tab', { name: 'Manual Clip' }).click()
}

/** Types into a time box and leaves it, which is when its message shows. */
export async function setTime(page, label, value) {
  const box = page.getByLabel(label, { exact: true })
  await box.fill(value)
  await box.blur()
}

export async function textOf(locator) {
  return (await locator.textContent())?.trim() ?? ''
}

export { assert }

/** The 32 hex characters of /job/<id>. */
export const JOB_URL = /\/job\/[0-9a-f]{32}$/

export const jobIdOf = (page) => new URL(page.url()).pathname.split('/').pop()

/** How far the page is wider than the window. 0 means no sideways scrolling. */
export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** Chooses a video in AI mode and presses Start. Lands on /job/:id. */
export async function startAiJob(page, file = SAMPLE_VIDEO, label = 'sample.mp4') {
  await page.goto('/')
  await chooseFile(page, file)
  await chosenFileName(page, label).waitFor()
  await startButton(page).click()
  await page.waitForURL(JOB_URL)
}
