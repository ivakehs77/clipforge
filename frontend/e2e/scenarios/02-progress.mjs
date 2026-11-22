// Progress screen checks (PR: progress page): upload progress, polling, steps, queued, failed, 404, refresh.

import {
  assert, chooseFile, fakeVideo, JOB_URL, openManualTab, SAMPLE_VIDEO, setTime, startButton, textOf,
} from '../helpers.mjs'

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const jobIdOf = (page) => new URL(page.url()).pathname.split('/').pop()

/** Chooses a video in AI mode and presses Start. Lands on /job/:id. */
async function startAiJob(page, file = SAMPLE_VIDEO, label = 'sample.mp4') {
  await page.goto('/')
  await chooseFile(page, file)
  await page.getByText(label).waitFor()
  await startButton(page).click()
  await page.waitForURL(JOB_URL)
}

export const scenarios = [
  {
    name: 'AI job: steps move on, the bar fills, and it ends Done with the clips',
    async run({ page }) {
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Finding highlights' }).waitFor()
      await page.getByText('sample.mp4').first().waitFor()
      await page.getByText(/Step \d of 6:/).waitFor()
      assert.equal(await page.locator('.steps li').count(), 6)
      // The bar only goes up.
      const values = []
      for (let i = 0; i < 12; i++) {
        values.push(Number(await page.getByRole('progressbar').getAttribute('aria-valuenow')))
        if (await page.locator('.pill.done').count()) break
        await page.waitForTimeout(500)
      }
      assert.deepEqual(values, [...values].sort((a, b) => a - b), `bar went backwards: ${values}`)
      await page.locator('.pill.done').waitFor({ timeout: 15000 })
      assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '100')
      assert.equal(await page.locator('.steps li.done').count(), 6)
      assert.equal(await page.locator('.clip-links li').count(), 3)
      assert.match(await textOf(page.locator('.elapsed')), /^\d+:\d\d$/)
    },
  },
  {
    name: 'manual job: 3 steps, ends Done with one clip',
    async run({ page }) {
      await page.goto('/')
      await openManualTab(page)
      await chooseFile(page, SAMPLE_VIDEO)
      await page.getByText('0:02 long').waitFor()
      await setTime(page, 'Start', '0:00')
      await setTime(page, 'End', '0:02')
      await startButton(page).click()
      await page.waitForURL(JOB_URL)
      await page.getByRole('heading', { name: 'Making your clip' }).waitFor()
      assert.equal(await page.locator('.steps li').count(), 3)
      await page.locator('.pill.done').waitFor({ timeout: 10000 })
      assert.equal(await page.locator('.clip-links li').count(), 1)
    },
  },
  {
    name: 'upload shows its percent and then "Processing upload"; a refresh later does not',
    async run({ page }) {
      await page.goto('/')
      await chooseFile(page, { name: 'slow-big.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(40 * 1024 * 1024, 1) })
      await page.getByText('slow-big.mp4').waitFor()
      await startButton(page).click()
      await page.getByText(/Uploading \d+% of 42 MB/).waitFor()
      assert.equal(await page.getByRole('progressbar').count(), 1)
      assert.equal(await page.locator('.pill').textContent(), 'Uploading')
      await page.getByRole('button', { name: 'Cancel upload' }).waitFor()
      await page.getByText('Processing upload').first().waitFor({ timeout: 20000 })
      await page.waitForURL(JOB_URL, { timeout: 20000 })
      await page.getByText(/Step 1 of 6/).waitFor()
      // The very first state on the job page, right after the upload, was "Processing upload". After a reload it must say loading, then show the job.
      await page.reload()
      await page.getByText(/Step \d of 6/).waitFor()
      assert.equal(await page.getByText('Processing upload').count(), 0)
    },
  },
  {
    name: 'cancelling an upload goes back to the form with the file kept, and nothing is created',
    async run({ page, app }) {
      await page.goto('/')
      await chooseFile(page, { name: 'cancel-me.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(40 * 1024 * 1024, 1) })
      await page.getByText('cancel-me.mp4').waitFor()
      await startButton(page).click()
      await page.getByText(/Uploading \d+%/).waitFor()
      await page.getByRole('button', { name: 'Cancel upload' }).click()
      await startButton(page).waitFor()
      await page.getByText('cancel-me.mp4').waitFor()
      assert.equal(await startButton(page).isDisabled(), false)
      await page.waitForTimeout(800) // the mock would only create the job once it had the whole file
      const jobs = await (await page.request.get(`${app.url}/jobs`)).json()
      assert.equal(jobs.length, 0)
    },
  },
  {
    name: 'failed job: shows the error, the failed step, and Back keeps the file and times',
    async run({ page }) {
      await page.goto('/')
      await openManualTab(page)
      await chooseFile(page, fakeVideo('fail-clip.mp4'))
      await setTime(page, 'Start', '1:00')
      await setTime(page, 'End', '2:00')
      await startButton(page).click()
      await page.waitForURL(JOB_URL)
      await page.locator('.pill.failed').waitFor({ timeout: 10000 })
      await page.getByText('FFmpeg could not process this video').waitFor()
      assert.equal(await page.locator('.steps li.failed').count(), 1)
      assert.equal(await page.locator('.steps li.done').count(), 1)
      assert.equal(await page.locator('.bar.active').count(), 0)
      await page.getByRole('button', { name: 'Back to upload' }).click()
      await page.getByText('fail-clip.mp4').waitFor()
      assert.equal(new URL(page.url()).pathname, '/')
      assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '1:00')
      assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '2:00')
      assert.equal(await startButton(page).isDisabled(), false)
    },
  },
  {
    name: 'queued: a second upload waits until the first one finishes',
    async run({ page }) {
      await startAiJob(page)
      const first = jobIdOf(page)
      await page.getByText(/Step \d of 6/).waitFor()
      await page.getByRole('link', { name: /ClipForge/ }).click() // back to upload, the file is still chosen
      await page.getByText('sample.mp4').waitFor()
      await startButton(page).click()
      await page.waitForURL((url) => JOB_URL.test(url.pathname) && !url.pathname.endsWith(first))
      await page.locator('.pill.queued').waitFor()
      await page.getByText('Waiting for another video to finish.').waitFor()
      assert.equal(await page.locator('.steps li.active').count(), 0)
      await page.locator('.pill.running').waitFor({ timeout: 15000 }) // the first one finished
      await page.locator('.pill.done').waitFor({ timeout: 15000 })
    },
  },
  {
    name: 'a job the server does not know says so and offers a new upload',
    async run({ page }) {
      await page.goto(`/job/${'0'.repeat(32)}`)
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor()
      await page.getByRole('link', { name: 'Upload a new video' }).click()
      await page.getByRole('heading', { name: 'Upload a video' }).waitFor()
    },
  },
  {
    name: 'server restart: a refresh, and a job that is being followed, both say the job no longer exists',
    async run({ page, app }) {
      await startAiJob(page, fakeVideo('slow-restart.mp4'), 'slow-restart.mp4')
      await page.getByText(/Step 1 of 6/).waitFor()
      await page.reload() // refreshing picks the job up again
      await page.getByText(/Step 1 of 6/).waitFor()
      await page.request.post(`${app.url}/jobs/__restart`) // the "backend" forgets everything
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor({ timeout: 5000 })
      await page.reload()
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor()
    },
  },
  {
    name: 'losing the server while following a job: shows trouble, then recovers by itself',
    async run({ page, stats }) {
      await startAiJob(page, fakeVideo('slow-flaky.mp4'), 'slow-flaky.mp4')
      await page.getByText(/Step 1 of 6/).waitFor()
      stats.allowNetworkErrors = true
      const jobUrl = /\/jobs\/[0-9a-f]{32}$/
      await page.route(jobUrl, (route) => route.abort('connectionrefused'))
      await page.getByText(/Having trouble reaching the server/).waitFor({ timeout: 15000 })
      await page.unroute(jobUrl)
      await page.getByText(/Having trouble reaching the server/).waitFor({ state: 'detached', timeout: 8000 })
      await page.getByText(/Step \d of 6/).waitFor()
    },
  },
  {
    name: 'a server refusal on upload stays on the upload screen (no job page)',
    async run({ page }) {
      await page.goto('/')
      await openManualTab(page)
      await chooseFile(page, fakeVideo('bad-x.mp4'))
      await setTime(page, 'Start', '4:00')
      await setTime(page, 'End', '7:00')
      await startButton(page).click()
      await page.getByText('FFmpeg could not read this video').waitFor()
      assert.equal(new URL(page.url()).pathname, '/')
      assert.equal(await page.locator('.bar').count(), 0)
    },
  },
  {
    name: 'phone width: upload progress, running, and failed screens do not scroll sideways',
    viewport: { width: 375, height: 667 },
    async run({ page }) {
      await page.goto('/')
      await chooseFile(page, { name: 'a-rather-long-gameplay-recording-file-name-2026-11-22-slow-final.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(30 * 1024 * 1024, 1) })
      await startButton(page).click()
      await page.getByText(/Uploading \d+%/).waitFor()
      assert.equal(await overflow(page), 0)
      await page.waitForURL(JOB_URL, { timeout: 20000 })
      await page.getByText(/Step \d of 6/).waitFor()
      assert.equal(await overflow(page), 0)

      await page.request.post(`${page.url().split('/job')[0]}/jobs/__restart`)
      await startAiJob(page, fakeVideo('fail-phone.mp4'), 'fail-phone.mp4')
      await page.locator('.pill.failed').waitFor({ timeout: 10000 })
      assert.equal(await overflow(page), 0)
    },
  },

  // ---- Real backend: npm run check:ui -- --real --video <file> ----
  {
    real: true,
    name: 'real: a text file renamed to .mp4 ends on the failed screen with the backend message',
    async run({ page }) {
      await page.goto('/')
      await page.getByText('Server online').waitFor()
      await chooseFile(page, { name: 'notes-renamed.mp4', mimeType: 'video/mp4', buffer: Buffer.from('this is only text, not a video\n'.repeat(50)) })
      await page.getByText('notes-renamed.mp4').waitFor()
      await startButton(page).click()
      await page.waitForURL(JOB_URL, { timeout: 30000 })
      await page.locator('.pill.failed').waitFor({ timeout: 120000 })
      await page.getByText('FFmpeg could not process this video. Check that it is a valid video file.').waitFor()
      await page.getByRole('button', { name: 'Back to upload' }).click()
      await page.getByText('notes-renamed.mp4').waitFor()
    },
  },
  {
    real: true,
    name: 'real: AI job with 3 clips goes through the steps, survives a refresh, and ends Done',
    async run({ page, video }) {
      await page.goto('/')
      await page.getByText('Server online').waitFor()
      await chooseFile(page, video)
      await page.getByText(/\d+:\d\d long/).waitFor({ timeout: 15000 })
      assert.equal(await textOf(page.locator('output')), '3')
      await startButton(page).click()
      await page.getByText(/Uploading \d+%|Processing upload/).first().waitFor({ timeout: 30000 })
      await page.waitForURL(JOB_URL, { timeout: 120000 })
      const id = jobIdOf(page)
      console.log(`    (real job ${id})`)

      const seen = new Set()
      const note = async () => {
        const m = (await textOf(page.locator('.status-message'))).match(/^Step (\d) of 6/)
        if (m) seen.add(Number(m[1]))
      }
      let reloaded = false
      let lastChange = Date.now()
      let last = ''
      for (;;) {
        await note()
        if (await page.locator('.pill.done').count()) break
        assert.equal(await page.locator('.pill.failed').count(), 0, 'the real job failed')
        const text = await textOf(page.locator('.status-message'))
        if (text !== last) { last = text; lastChange = Date.now() }
        assert.ok(Date.now() - lastChange < 4 * 60 * 1000, `the job status has not changed for 4 minutes (${text})`)
        if (!reloaded && seen.has(3)) { // refresh in the middle of the slow step
          reloaded = true
          await page.reload()
          await page.getByText(/Step 3 of 6/).waitFor()
          assert.equal(await page.getByText('Processing upload').count(), 0)
        }
        await page.waitForTimeout(500)
      }
      assert.ok(reloaded, 'never reached step 3 to test the refresh')
      console.log(`    (steps seen: ${[...seen].sort().join(', ')})`)
      assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '100')
      assert.equal(await page.locator('.steps li.done').count(), 6)
      assert.equal(await page.locator('.clip-links li').count(), 3)
    },
  },
  {
    real: true,
    name: 'restart: after the backend restarted, an old job says it no longer exists',
    async run({ page, jobId }) {
      assert.ok(jobId, 'pass --job-id <id> of a job from before the restart')
      await page.goto(`/job/${jobId}`)
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor()
    },
  },
]
