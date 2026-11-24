// Results screen checks (PR: results page): clip cards, players, downloads.

import { readFileSync, statSync } from 'node:fs'
import {
  assert, chosenFileName, chooseFile, fakeVideo, JOB_URL, jobIdOf, openManualTab, overflow, SAMPLE_VIDEO, setTime, startAiJob, startButton, textOf,
} from '../helpers.mjs'

/** Plays each clip for a moment, then seeks it. Returns what the browser saw. */
function checkPlayers(page) {
  return page.locator('.clip video').evaluateAll((videos) => Promise.all(videos.map(async (v) => {
    if (v.readyState < 1) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true }))
    v.muted = true
    await v.play()
    await new Promise((r) => setTimeout(r, 700))
    const played = v.currentTime
    v.pause()
    const target = v.duration / 2
    const seeked = new Promise((r) => v.addEventListener('seeked', r, { once: true }))
    v.currentTime = target
    await seeked
    return { width: v.videoWidth, duration: v.duration, played, target, at: v.currentTime, error: v.error?.code ?? null }
  })))
}

const clipResponses = (page) => {
  const seen = []
  page.on('response', (res) => {
    if (/\/jobs\/[0-9a-f]{32}\/clips\/\d+$/.test(new URL(res.url()).pathname)) seen.push(res.status())
  })
  return seen
}

/** Starts a job from a tiny fake file named for the mock scenario, and waits for the results. */
async function resultsFor(page, name, { manual = false } = {}) {
  await page.goto('/')
  if (manual) await openManualTab(page)
  await chooseFile(page, fakeVideo(name))
  await chosenFileName(page, name).waitFor()
  if (manual) {
    await setTime(page, 'Start', '0:10')
    await setTime(page, 'End', '0:40')
  }
  await startButton(page).click()
  await page.waitForURL(JOB_URL)
  await page.getByRole('heading', { level: 2, name: /Your clips? (is|are) ready|No clips were made/ }).waitFor({ timeout: 20000 })
}

export const scenarios = [
  {
    name: 'AI results: 3 cards, each with a working player, time range, score, and Download',
    async run({ page }) {
      const statuses = clipResponses(page)
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await page.getByText(/3 clips from sample.mp4 · took \d+:\d\d/).waitFor()
      const id = jobIdOf(page)
      const cards = page.locator('.clip')
      assert.equal(await cards.count(), 3)

      for (let n = 1; n <= 3; n++) {
        const card = cards.nth(n - 1)
        assert.equal(await textOf(card.locator('h3')), `Clip ${n}`)
        assert.match(await textOf(card.locator('.time')), /^\d+:\d\d to \d+:\d\d$/)
        assert.match(await textOf(card.locator('.score')), /^score 0\.\d\d$/)
        assert.equal(await card.locator('video').getAttribute('src'), `/jobs/${id}/clips/${n}`)
        const link = card.getByRole('link', { name: /Download/ })
        assert.equal(await link.getAttribute('href'), `/jobs/${id}/clips/${n}`)
        assert.notEqual(await link.getAttribute('download'), null)
      }
      assert.equal(await cards.nth(0).locator('.time').textContent(), '7:10 to 7:40')

      const players = await checkPlayers(page)
      for (const p of players) {
        assert.equal(p.error, null)
        assert.equal(p.width, 320)
        assert.ok(p.played > 0, 'the clip did not play')
        assert.ok(Math.abs(p.at - p.target) < 0.5, `seek went to ${p.at}, wanted ${p.target}`)
      }
      assert.ok(statuses.includes(206), `the player should use range requests, got ${statuses}`)

      const [download] = await Promise.all([
        page.waitForEvent('download'),
        cards.nth(1).getByRole('link', { name: /Download/ }).click(),
      ])
      // The server names the file (Content-Disposition), like the real backend.
      assert.equal(download.suggestedFilename(), 'clip_2.mp4')
      assert.equal(statSync(await download.path()).size, readFileSync(SAMPLE_VIDEO).length)
    },
  },
  {
    name: 'manual results: one card without a score badge',
    async run({ page }) {
      await resultsFor(page, 'ok-manual.mp4', { manual: true })
      await page.getByRole('heading', { name: 'Your clip is ready' }).waitFor()
      await page.getByText('0:10 to 0:40 from ok-manual.mp4').waitFor()
      assert.equal(await page.locator('.clip').count(), 1)
      assert.equal(await textOf(page.locator('.clip h3')), 'Manual clip')
      assert.equal(await textOf(page.locator('.clip .time')), '0:10 to 0:40')
      assert.equal(await page.locator('.score').count(), 0)
      await page.getByRole('link', { name: /Download/ }).waitFor()
    },
  },
  {
    name: 'fewer clips than asked for: says why',
    async run({ page }) {
      await resultsFor(page, 'short-video.mp4')
      await page.getByText('The model found 2 clips in this video, not the 3 you asked for').waitFor()
      assert.equal(await page.locator('.clip').count(), 2)
    },
  },
  {
    name: 'no clips: says so and offers another video',
    async run({ page }) {
      await resultsFor(page, 'empty-video.mp4')
      await page.getByRole('heading', { name: 'No clips were made' }).waitFor()
      assert.equal(await page.locator('.clip').count(), 0)
      await page.getByRole('button', { name: 'Clip another video' }).waitFor()
    },
  },
  {
    name: 'Clip another video: back to an empty upload screen, mode kept',
    async run({ page }) {
      await resultsFor(page, 'ok-manual.mp4', { manual: true })
      await page.getByRole('button', { name: 'Clip another video' }).click()
      await page.getByRole('heading', { name: 'Upload a video' }).waitFor()
      assert.equal(new URL(page.url()).pathname, '/')
      await page.getByText('Drop your gameplay video here').waitFor()
      assert.equal(await page.getByRole('tab', { name: 'Manual Clip' }).getAttribute('aria-selected'), 'true')
      assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '')
      assert.equal(await startButton(page).isDisabled(), true)
    },
  },
  {
    name: 'refreshing a finished job shows the results again',
    async run({ page }) {
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await page.reload()
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor()
      assert.equal(await page.locator('.clip').count(), 3)
      await page.getByRole('button', { name: 'Clip another video' }).click()
      await page.getByText('Drop your gameplay video here').waitFor()
    },
  },
  {
    name: 'a clip that cannot be loaded shows a message and keeps the Download link',
    async run({ page }) {
      await page.route(/\/jobs\/[0-9a-f]{32}\/clips\/2$/, (route) =>
        route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"This job has clips 1 to 3"}' }))
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await page.getByText('This clip could not be loaded').waitFor()
      assert.equal(await page.getByText('This clip could not be loaded').count(), 1)
      assert.equal(await page.getByRole('link', { name: /Download/ }).count(), 3)
    },
  },
  {
    name: 'phone width: the results do not scroll sideways',
    viewport: { width: 375, height: 667 },
    async run({ page }) {
      await startAiJob(page, fakeVideo('an-extremely-long-gameplay-recording-name-2026-11-22-final-cut-v2.mp4'), 'an-extremely-long-gameplay-recording-name-2026-11-22-final-cut-v2.mp4')
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      assert.equal(await overflow(page), 0)
      const widest = await page.locator('.clip').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().width)))
      assert.ok(widest <= 375 - 32 + 1, `a card is ${widest}px wide`)
    },
  },

  // ---- Real backend: npm run check:ui -- --real --video <file> ----
  {
    real: true,
    name: 'real: an AI job with 3 clips ends on 3 cards that play, seek, and download',
    async run({ page, video }) {
      const statuses = clipResponses(page)
      await page.goto('/')
      await page.getByText('Server online').waitFor()
      await chooseFile(page, video)
      await page.getByText(/\d+:\d\d long/).waitFor({ timeout: 15000 })
      await startButton(page).click()
      await page.waitForURL(JOB_URL, { timeout: 120000 })
      const id = jobIdOf(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 6 * 60 * 1000 })
      console.log(`    (real job ${id})`)

      const job = await (await page.request.get(`/jobs/${id}`)).json()
      assert.equal(job.clips.length, 3)
      const cards = page.locator('.clip')
      assert.equal(await cards.count(), 3)
      for (const [i, clip] of job.clips.entries()) {
        const card = cards.nth(i)
        assert.equal(await card.locator('video').getAttribute('src'), clip.url)
        assert.match(await textOf(card.locator('.time')), /^\d+:\d\d to \d+:\d\d$/)
        assert.equal(await textOf(card.locator('.score')), `score ${clip.score.toFixed(2)}`)
      }

      const players = await checkPlayers(page)
      console.log(`    (players: ${players.map((p) => `${p.width}px ${p.duration.toFixed(1)}s`).join(', ')})`)
      for (const p of players) {
        assert.equal(p.error, null)
        assert.ok(p.width >= 640, `clip is only ${p.width}px wide`)
        assert.ok(p.duration > 20 && p.duration < 40, `unexpected clip length ${p.duration}`)
        assert.ok(p.played > 0, 'the clip did not play')
        assert.ok(Math.abs(p.at - p.target) < 0.5, `seek went to ${p.at}, wanted ${p.target}`)
      }
      assert.ok(statuses.includes(206), `the player should use range requests, got ${statuses}`)

      const [download] = await Promise.all([
        page.waitForEvent('download'),
        cards.nth(0).getByRole('link', { name: /Download/ }).click(),
      ])
      const size = statSync(await download.path()).size
      console.log(`    (downloaded ${download.suggestedFilename()}, ${(size / 1e6).toFixed(1)} MB)`)
      assert.equal(download.suggestedFilename(), 'clip_1.mp4')
      assert.ok(size > 100_000)
    },
  },
  {
    real: true,
    name: 'real: opening a finished job by its address shows its results, and Download names the file clip_N.mp4',
    async run({ page, jobId }) {
      assert.ok(jobId, 'pass --job-id <id> of a finished real job')
      await page.goto(`/job/${jobId}`)
      await page.getByRole('heading', { name: /Your clips? (is|are) ready/ }).waitFor()
      const job = await (await page.request.get(`/jobs/${jobId}`)).json()
      assert.equal(await page.locator('.clip').count(), job.clips.length)
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('.clip').first().getByRole('link', { name: /Download/ }).click(),
      ])
      assert.equal(download.suggestedFilename(), 'clip_1.mp4')
      assert.ok(statSync(await download.path()).size > 100_000)
    },
  },
]
