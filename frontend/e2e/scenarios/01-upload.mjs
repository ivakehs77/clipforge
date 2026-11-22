// Upload screen checks (PR: upload page). `real: true` ones need the backend on port 8000.

import {
  assert, chosenFileName, chooseFile, fakeVideo, JOB_URL, openManualTab, SAMPLE_VIDEO, setTime, startButton, textOf,
} from '../helpers.mjs'

export const scenarios = [
  {
    name: 'upload page starts empty with AI mode and 3 clips',
    async run({ page }) {
      await page.goto('/')
      await page.getByRole('heading', { name: 'Upload a video' }).waitFor()
      assert.equal(await page.getByRole('tab', { name: 'AI Highlights' }).getAttribute('aria-selected'), 'true')
      assert.equal(await textOf(page.locator('output')), '3')
      assert.equal(await startButton(page).isDisabled(), true)
      assert.match(await textOf(page.locator('.hint')), /Choose a video/)
    },
  },
  {
    name: 'a text file is refused with a message next to the drop area',
    async run({ page }) {
      await page.goto('/')
      await chooseFile(page, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') })
      await page.getByText('notes.txt is not a video').waitFor()
      assert.equal(await startButton(page).isDisabled(), true)
    },
  },
  {
    name: 'a dropped video shows its name, size, and length',
    async run({ page }) {
      await page.goto('/')
      const bytes = (await import('node:fs')).readFileSync(SAMPLE_VIDEO).toString('base64')
      const data = await page.evaluateHandle((b64) => {
        const file = new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dropped.mp4', { type: 'video/mp4' })
        const transfer = new DataTransfer()
        transfer.items.add(file)
        return transfer
      }, bytes)
      await page.dispatchEvent('.drop', 'drop', { dataTransfer: data })
      await chosenFileName(page, 'dropped.mp4').waitFor()
      await page.getByText('0:02 long').waitFor()
      assert.equal(await startButton(page).isDisabled(), false)
    },
  },
  {
    name: 'AI mode: the clip count is sent and the job page opens',
    async run({ page, stats }) {
      await page.goto('/')
      await chooseFile(page, SAMPLE_VIDEO)
      await page.getByText('0:02 long').waitFor()
      await page.locator('#num-clips').fill('5')
      assert.equal(await textOf(page.locator('output')), '5')
      await startButton(page).click()
      await page.waitForURL(JOB_URL)
      assert.equal(stats.uploads.length, 1)
      // The server answers with what it received, so this proves what was sent.
      const id = new URL(page.url()).pathname.split('/').pop()
      const job = await (await page.request.get(`/jobs/${id}`)).json()
      assert.equal(job.mode, 'ai')
      assert.equal(job.num_clips, 5)
      assert.equal(job.filename, 'sample.mp4')
    },
  },
  {
    name: 'manual mode: bad times show a message and nothing is uploaded',
    async run({ page, stats }) {
      await page.goto('/')
      await openManualTab(page)
      await chooseFile(page, SAMPLE_VIDEO)
      await page.getByText('0:02 long').waitFor()
      const start = startButton(page)

      await setTime(page, 'Start', '4')
      await page.getByText('4 is not a time').waitFor()
      assert.equal(await start.isDisabled(), true)

      await setTime(page, 'Start', '4:60')
      await page.getByText('4:60 is not a real time: seconds go up to 59').waitFor()

      await setTime(page, 'Start', '0:01')
      await setTime(page, 'End', '0:01')
      await page.getByText('The end time must be after the start time').waitFor()

      await setTime(page, 'End', '0:09')
      await page.getByText('This video is only 0:02 long').waitFor()
      assert.equal(await start.isDisabled(), true)

      await setTime(page, 'Start', '0:00')
      await setTime(page, 'End', '0:02')
      assert.equal(await start.isDisabled(), false)
      assert.equal(await page.locator('.field-error:not(:empty)').count(), 0)
      assert.equal(stats.uploads.length, 0, 'nothing should be uploaded while the times are wrong')
    },
  },
  {
    name: 'manual mode: a video whose length cannot be read skips the length check',
    async run({ page }) {
      await page.goto('/')
      await openManualTab(page)
      await chooseFile(page, fakeVideo())
      await page.getByText('cannot read the length of this video').waitFor()
      await setTime(page, 'Start', '4:00')
      await setTime(page, 'End', '7:00')
      assert.equal(await startButton(page).isDisabled(), false)
      await setTime(page, 'End', '3:00')
      await page.getByText('The end time must be after the start time').waitFor()
      assert.equal(await startButton(page).isDisabled(), true)
    },
  },
  {
    name: 'the server refusing the upload shows its message and keeps the file and times',
    async run({ page }) {
      await page.goto('/')
      await openManualTab(page)
      await chooseFile(page, fakeVideo('bad-clip.mp4'))
      await setTime(page, 'Start', '4:00')
      await setTime(page, 'End', '5:00')
      await startButton(page).click()
      await page.getByText('FFmpeg could not read this video').waitFor()
      assert.equal(new URL(page.url()).pathname, '/')
      assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '4:00')
      assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '5:00')
      await chosenFileName(page, 'bad-clip.mp4').waitFor()
    },
  },
  {
    name: 'tabs work with arrow keys and keep the chosen file',
    async run({ page }) {
      await page.goto('/')
      await chooseFile(page, fakeVideo('keep-me.mp4'))
      await page.getByRole('tab', { name: 'AI Highlights' }).focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.getByRole('tab', { name: 'Manual Clip' }).getAttribute('aria-selected'), 'true')
      await page.getByLabel('Start', { exact: true }).waitFor()
      await chosenFileName(page, 'keep-me.mp4').waitFor()
      await page.keyboard.press('ArrowLeft')
      assert.equal(await page.getByRole('tab', { name: 'AI Highlights' }).getAttribute('aria-selected'), 'true')
    },
  },
  {
    name: 'phone width: no sideways scrolling on either tab, with messages showing',
    viewport: { width: 375, height: 667 },
    async run({ page }) {
      await page.goto('/')
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      assert.equal(await overflow(), 0)
      await chooseFile(page, fakeVideo('a-rather-long-gameplay-recording-file-name-2026-11-22-final-version.mp4'))
      assert.equal(await overflow(), 0)
      await openManualTab(page)
      await setTime(page, 'Start', '4:60')
      await setTime(page, 'End', 'this is not a time at all, really')
      assert.equal(await overflow(), 0)
    },
  },

  // ---- Real backend (npm run check:ui -- --real --video <file>) ----
  {
    real: true,
    name: 'real video: its length is read, and an end past it is blocked without uploading',
    async run({ page, stats, video }) {
      await page.goto('/')
      await page.getByText('Server online').waitFor()
      await openManualTab(page)
      await chooseFile(page, video)
      await page.getByText(/\d+:\d\d long/).waitFor({ timeout: 15000 })
      await setTime(page, 'Start', '0:10')
      await setTime(page, 'End', '99:00')
      await page.getByText(/This video is only \d+:\d\d long/).waitFor()
      assert.equal(await startButton(page).isDisabled(), true)
      assert.equal(stats.uploads.length, 0)
    },
  },
  {
    real: true,
    name: 'real video: a manual clip is uploaded to the backend and the job page opens',
    async run({ page, video }) {
      await page.goto('/')
      await page.getByText('Server online').waitFor()
      await openManualTab(page)
      await chooseFile(page, video)
      await page.getByText(/\d+:\d\d long/).waitFor({ timeout: 15000 })
      await setTime(page, 'Start', '0:30')
      await setTime(page, 'End', '1:30')
      await startButton(page).click()
      await page.waitForURL(JOB_URL, { timeout: 120000 })
      const id = new URL(page.url()).pathname.split('/').pop()
      const job = await (await page.request.get(`/jobs/${id}`)).json()
      assert.equal(job.mode, 'manual')
      assert.equal(job.total_steps, 3)
      console.log(`    (real job ${id} created)`)
    },
  },
]
