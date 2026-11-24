// Polish checks (PR: polish): recent jobs, uploading more than one video, empty and error states,
// keyboard use, tab titles, and small phone screens.

import {
  assert, chooseFile, chosenFileName, fakeVideo, JOB_URL, jobIdOf, openManualTab, overflow, SAMPLE_VIDEO, setTime, startAiJob, startButton, textOf,
} from '../helpers.mjs'

const recentItem = (page, name) => page.locator('.recent-item', { hasText: name })
const aiStart = async (page) => {
  await startButton(page).click()
  await page.waitForURL(JOB_URL)
}

export const scenarios = [
  {
    name: 'recent jobs: lists the jobs started here, newest first, survives a refresh, and Clear empties it',
    async run({ page }) {
      await page.goto('/')
      assert.equal(await page.locator('.recent').count(), 0, 'no list before any job')

      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await page.getByRole('button', { name: 'Clip another video' }).click()
      await recentItem(page, 'sample.mp4').locator('.pill', { hasText: 'Done · 3 clips' }).waitFor()

      await chooseFile(page, fakeVideo('fail-recent.mp4'))
      await chosenFileName(page, 'fail-recent.mp4').waitFor()
      await aiStart(page)
      await page.locator('.pill.failed').waitFor({ timeout: 10000 })
      await page.getByRole('button', { name: 'Back to upload' }).click()

      const items = page.locator('.recent-item')
      await items.nth(1).waitFor()
      assert.equal(await items.count(), 2)
      assert.match(await textOf(items.nth(0)), /fail-recent\.mp4/) // newest first
      assert.match(await textOf(items.nth(0)), /Failed/)
      assert.match(await textOf(items.nth(1)), /sample\.mp4/)

      await page.goto('/') // a full reload: the list comes back from the browser's storage
      await page.locator('.recent-item').nth(1).waitFor()
      assert.equal(await page.locator('.recent-item').count(), 2)

      await recentItem(page, 'sample.mp4').click()
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor()
      assert.equal(await page.locator('.clip').count(), 3)

      await page.getByRole('button', { name: 'Clip another video' }).click()
      await page.getByRole('button', { name: 'Clear list' }).click()
      assert.equal(await page.locator('.recent').count(), 0)
      await page.reload()
      await page.getByText('Drop your gameplay video here').waitFor()
      assert.equal(await page.locator('.recent').count(), 0, 'cleared list must stay cleared')
    },
  },
  {
    name: 'recent jobs: after the server restarts they say "No longer on server", and opening one says so too',
    async run({ page, app }) {
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await page.request.post(`${app.url}/jobs/__restart`)
      await page.goto('/')
      await recentItem(page, 'sample.mp4').locator('.pill', { hasText: 'No longer on server' }).waitFor()
      await recentItem(page, 'sample.mp4').click()
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor()
    },
  },
  {
    name: 'uploading a second video while the first runs: it waits in line, both are listed, the first can be reopened',
    async run({ page }) {
      await startAiJob(page, fakeVideo('slow-first.mp4'), 'slow-first.mp4')
      await page.getByText(/Step \d of 6/).waitFor()
      const first = jobIdOf(page)
      await page.getByRole('button', { name: 'Upload another video' }).click()
      await page.getByText('Drop your gameplay video here').waitFor() // the old file is forgotten
      await recentItem(page, 'slow-first.mp4').locator('.pill', { hasText: 'Running' }).waitFor()

      await chooseFile(page, fakeVideo('second.mp4'))
      await chosenFileName(page, 'second.mp4').waitFor()
      await aiStart(page)
      await page.locator('.pill.queued').waitFor()
      await page.getByText('Waiting for another video to finish.').waitFor()
      const second = jobIdOf(page)
      assert.notEqual(first, second)

      await page.getByRole('link', { name: /ClipForge/ }).click()
      await page.locator('.recent-item').nth(1).waitFor()
      assert.equal(await page.locator('.recent-item').count(), 2)
      await recentItem(page, 'second.mp4').locator('.pill', { hasText: 'Queued' }).waitFor()
      await recentItem(page, 'slow-first.mp4').click()
      await page.waitForURL(new RegExp(`/job/${first}$`))
      await page.getByText(/Step \d of 6/).waitFor()
    },
  },
  {
    name: 'storage blocked (private window): everything still works, the list lasts for the visit',
    async run({ page }) {
      await page.addInitScript(() => {
        const blocked = () => { throw new DOMException('blocked', 'SecurityError') }
        Storage.prototype.getItem = blocked
        Storage.prototype.setItem = blocked
        Storage.prototype.removeItem = blocked
      })
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await page.getByRole('button', { name: 'Clip another video' }).click()
      await recentItem(page, 'sample.mp4').locator('.pill', { hasText: 'Done · 3 clips' }).waitFor()
    },
  },
  {
    name: 'server offline: the upload screen warns, and the warning goes away when the server is back',
    async run({ page, stats }) {
      await page.goto('/')
      await page.getByText('Server online').waitFor()
      stats.allowNetworkErrors = true
      const listUrl = /\/jobs$/
      await page.route(listUrl, (route) => route.abort('connectionrefused'))
      await page.evaluate(() => window.dispatchEvent(new Event('online'))) // the browser tells us the network is back, so we check
      await page.getByText('Server offline').waitFor()
      await page.getByText('The server is not answering').waitFor()
      await page.unroute(listUrl)
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await page.getByText('Server online').waitFor()
      assert.equal(await page.getByText('The server is not answering').count(), 0)
    },
  },
  {
    name: 'keyboard: the skip link works and the drop area opens the file picker',
    async run({ page }) {
      await page.goto('/')
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Skip to content')
      await page.waitForFunction(() => document.querySelector('.skip-link').getBoundingClientRect().top >= 0, null, { timeout: 2000 })
        .catch(() => assert.fail('the skip link should slide into view when it has focus'))
      await page.keyboard.press('Enter')
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'main')
      assert.equal(new URL(page.url()).hash, '', 'the address must not change')

      await page.locator('.drop').focus()
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Space')])
      await chooser.setFiles(SAMPLE_VIDEO)
      await chosenFileName(page, 'sample.mp4').waitFor()
      // Start can be reached and pressed with the keyboard alone.
      await page.locator('#num-clips').focus()
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement?.className.includes('start')), true)
      await page.keyboard.press('Enter')
      await page.waitForURL(JOB_URL)
    },
  },
  {
    name: 'keyboard: tab order on the upload screen',
    async run({ page }) {
      await page.goto('/')
      await page.locator('body').click({ position: { x: 2, y: 2 } }) // make sure the page has focus
      const order = []
      for (let i = 0; i < 7; i++) {
        await page.keyboard.press('Tab')
        order.push(await page.evaluate(() => {
          const el = document.activeElement
          if (!el || el === document.body) return 'body'
          if (el.matches('.skip-link')) return 'skip link'
          if (el.matches('.brand')) return 'logo'
          if (el.getAttribute('role') === 'tab') return 'tab'
          if (el.matches('.drop')) return 'drop area'
          if (el.id === 'num-clips') return 'clip count'
          if (el.matches('.link-input input')) return 'video link'
          return el.tagName.toLowerCase()
        }))
      }
      // Only the selected tab is a tab stop (arrow keys move between tabs), and Start is skipped while it is disabled.
      assert.deepEqual(order.filter((o) => o !== 'body').slice(0, 6), ['skip link', 'logo', 'tab', 'drop area', 'video link', 'clip count'])
    },
  },
  {
    name: 'the tab title follows the job: progress, then ready; and says when a job is gone',
    async run({ page }) {
      assert.equal(await (async () => { await page.goto('/'); return page.title() })(), 'ClipForge')
      await startAiJob(page, fakeVideo('slow-title.mp4'), 'slow-title.mp4')
      await page.waitForFunction(() => /^\d+% · Finding highlights · ClipForge$/.test(document.title))
      await page.goto(`/job/${'0'.repeat(32)}`)
      await page.waitForFunction(() => document.title === 'Job not found · ClipForge')
    },
  },
  {
    name: 'the tab title says Clips ready when the job is done',
    async run({ page }) {
      await startAiJob(page)
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      assert.equal(await page.title(), 'Clips ready · ClipForge')
    },
  },
  {
    name: 'smallest phone (320 px): every screen fits, and buttons and fields are big enough to tap',
    viewport: { width: 320, height: 568 },
    async run({ page }) {
      const tapTargets = () => page.evaluate(() => {
        const small = []
        for (const el of document.querySelectorAll('.btn, .tab, .time-field input, .recent-item, .drop')) {
          const box = el.getBoundingClientRect()
          if (box.width > 0 && box.height < 44) small.push(`${el.className} ${Math.round(box.height)}px`)
        }
        return small
      })
      const fits = async (what) => assert.equal(await overflow(page), 0, `${what} scrolls sideways`)

      await page.goto('/')
      await fits('empty upload screen')
      await chooseFile(page, fakeVideo('a-rather-long-gameplay-recording-name-2026-11-22-final-version.mp4'))
      await openManualTab(page)
      await setTime(page, 'Start', '4:60')
      await setTime(page, 'End', 'this is not a time at all, really')
      await fits('manual tab with messages')
      assert.deepEqual(await tapTargets(), [])

      await page.getByRole('tab', { name: 'AI Highlights' }).click()
      await aiStart(page)
      await page.getByText(/Step \d of 6/).waitFor()
      await fits('running job')
      assert.deepEqual(await tapTargets(), [])
      await page.getByRole('heading', { name: 'Your clips are ready' }).waitFor({ timeout: 20000 })
      await fits('results')
      assert.deepEqual(await tapTargets(), [])

      await page.getByRole('button', { name: 'Clip another video' }).click()
      await recentItem(page, 'a-rather-long').waitFor()
      await fits('upload screen with recent jobs')
      assert.deepEqual(await tapTargets(), [])

      await page.goto(`/job/${'0'.repeat(32)}`)
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor()
      await fits('job not found')
    },
  },

  // ---- Real backend: npm run check:ui -- --real --video <file> ----
  {
    real: true,
    name: 'real: a manual clip 0:30 to 1:30 with a second upload queued behind it, ends on the results, both in Recent jobs',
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
      const first = jobIdOf(page)
      console.log(`    (real manual job ${first})`)
      await page.getByRole('heading', { name: 'Making your clip' }).waitFor()
      await page.locator('.steps li').first().waitFor() // the first answer from the server
      assert.equal(await page.locator('.steps li').count(), 3)

      // While it runs, put a second upload behind it. A text file renamed to .mp4 fails quickly, once it gets its turn.
      await page.getByRole('button', { name: 'Upload another video' }).click()
      await page.getByRole('tab', { name: 'AI Highlights' }).click()
      await chooseFile(page, { name: 'notes-waiting.mp4', mimeType: 'video/mp4', buffer: Buffer.from('only text, not a video\n'.repeat(40)) })
      await chosenFileName(page, 'notes-waiting.mp4').waitFor()
      await startButton(page).click()
      await page.waitForURL((url) => JOB_URL.test(url.pathname) && !url.pathname.endsWith(first), { timeout: 60000 })
      await page.locator('.pill.queued').waitFor({ timeout: 10000 })
      await page.getByText('Waiting for another video to finish.').waitFor()
      console.log('    (second upload is Queued behind the first)')

      await page.getByRole('link', { name: /ClipForge/ }).click()
      await page.locator('.recent-item').nth(1).waitFor()
      assert.equal(await page.locator('.recent-item').count(), 2)
      await recentItem(page, 'notes-waiting.mp4').locator('.pill', { hasText: 'Queued' }).waitFor()
      await recentItem(page, video.split('/').pop()).click()

      const seen = new Set()
      for (let i = 0; i < 600; i++) {
        if (await page.locator('.results-head').count()) break
        const text = (await page.locator('.status-message').textContent({ timeout: 500 }).catch(() => null)) ?? ''
        const m = text.match(/^Step (\d) of 3/)
        if (m) seen.add(Number(m[1]))
        await page.waitForTimeout(500)
      }
      console.log(`    (steps seen: ${[...seen].sort().join(', ')})`)
      await page.getByRole('heading', { name: 'Your clip is ready' }).waitFor({ timeout: 10000 })
      assert.equal(await page.locator('.clip').count(), 1)
      assert.equal(await textOf(page.locator('.clip .time')), '0:30 to 1:30')
      assert.equal(await page.locator('.score').count(), 0, 'manual clips have no score badge')

      await page.getByRole('button', { name: 'Clip another video' }).click()
      await recentItem(page, video.split('/').pop()).locator('.pill', { hasText: 'Done · 1 clip' }).waitFor()
      await recentItem(page, 'notes-waiting.mp4').locator('.pill', { hasText: 'Failed' }).waitFor({ timeout: 120000 }) // it got its turn and failed
    },
  },
  {
    real: true,
    name: 'real: after the backend restarted, Recent jobs says the old job is no longer on the server',
    async run({ page, jobId }) {
      assert.ok(jobId, 'pass --job-id <id> of a job from before the restart')
      await page.addInitScript((id) => {
        localStorage.setItem('clipforge.recentJobs', JSON.stringify([
          { id, filename: 'before-restart.mp4', mode: 'manual', createdAt: new Date().toISOString(), status: 'done', clips: 1 },
        ]))
      }, jobId)
      await page.goto('/')
      await recentItem(page, 'before-restart.mp4').locator('.pill', { hasText: 'No longer on server' }).waitFor()
      await recentItem(page, 'before-restart.mp4').click()
      await page.getByRole('heading', { name: 'This job no longer exists' }).waitFor()
    },
  },
]
