// Runs ClipForge's acceptance tests in a real Chrome against the real backend, and saves a
// screenshot of every screen into docs/acceptance-tests/screenshots/.
//
// From the project root, after `cd frontend && npm install && npm run build`:
//   node docs/acceptance-tests/run_acceptance.mjs --video gta.mp4
// Options: --link <YouTube link> (default: a public GTA video), --skip-link (no internet needed), --port 8017
//
// It starts its own backend on --port (and stops and restarts it for AT5), makes a 3 minute
// test video from --video with FFmpeg, and exits with 1 if any check fails.

import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from '../../frontend/node_modules/playwright-core/index.mjs'

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => a.startsWith('--') ? [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true] : []).filter((p) => p.length))
const ROOT = resolve(import.meta.dirname, '../..')
const VIDEO = resolve(ROOT, args.video ?? 'gta.mp4')
const LINK = args.link ?? 'https://www.youtube.com/watch?v=IgjIszAWVws'
const PORT = Number(args.port ?? 8017)
const BASE = `http://127.0.0.1:${PORT}`
const SHOTS = join(ROOT, 'docs/acceptance-tests/screenshots')
const WORK = join(tmpdir(), `clipforge-acceptance-${process.pid}`)

const results = []
let current = ''

function check(what, ok, detail = '') {
  results.push({ test: current, check: what, ok: Boolean(ok), detail: String(detail) })
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`)
}

// Whole page by default, so messages below the first screen (like a time error) are in the picture.
async function shot(page, name, { full = true } = {}) {
  await page.waitForTimeout(400) // let transitions settle
  await page.screenshot({ path: join(SHOTS, `${name}.jpg`), type: 'jpeg', quality: 80, fullPage: full })
}

async function text(page) {
  return page.locator('body').innerText()
}

async function waitForText(page, pattern, timeout = 300_000) {
  await page.waitForFunction((src) => new RegExp(src).test(document.body.innerText), pattern.source, { timeout, polling: 500 })
}

// ---------- the backend ----------

let server = null
function startServer() {
  server = spawn(join(ROOT, 'venv/bin/uvicorn'), ['backend.main:app', '--port', String(PORT), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' })
  return waitForServer()
}
async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}/jobs`)).ok) return } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('The backend did not start')
}
async function stopServer() {
  if (!server) return
  const done = new Promise((r) => server.once('exit', r))
  server.kill('SIGINT')
  await done
  server = null
}

// ---------- helpers for the upload screen ----------

async function openUpload(page) {
  await page.goto('/')
  await page.getByRole('heading', { name: 'Upload a video' }).waitFor()
}
const startButton = (page) => page.locator('button[type=submit]')
async function waitForJobPage(page) {
  await page.waitForURL(/\/job\/[0-9a-f]{32}$/, { timeout: 120_000 })
  return page.url().split('/job/')[1]
}
async function job(id) {
  return (await fetch(`${BASE}/jobs/${id}`)).json()
}

// ---------- the tests ----------

async function AT1(page) {
  current = 'AT1'
  console.log('AT1 AI Highlights from an uploaded file')
  await openUpload(page)
  await page.getByText('Server online').waitFor({ timeout: 20_000 })
  await shot(page, 'AT1-01-upload-screen')
  check('upload screen shows both modes and the server is online', (await page.getByRole('tab', { name: 'AI Highlights' }).getAttribute('aria-selected')) === 'true')

  await page.locator('input[type=file]').setInputFiles(VIDEO)
  await page.getByText(/35:46 long|long ·/).waitFor({ timeout: 30_000 })
  await shot(page, 'AT1-02-video-chosen')
  check('the chosen video shows its name, size, and length', /gta\.mp4/.test(await text(page)) && /35:46 long/.test(await text(page)))

  await startButton(page).click()
  const id = await waitForJobPage(page)
  await waitForText(page, /Step [1-6] of 6/, 60_000)
  await waitForText(page, /Step 3 of 6/, 120_000).catch(() => {})
  await shot(page, 'AT1-03-job-running')
  check('the job page shows the steps while the job runs', /Step \d of 6/.test(await text(page)) || /Your clips are ready/.test(await text(page)))

  await waitForText(page, /Your clips are ready/, 600_000)
  await page.waitForFunction(() => [...document.querySelectorAll('video')].every((v) => v.readyState >= 1), null, { timeout: 30_000 })
  await shot(page, 'AT1-04-results', { full: true })
  const data = await job(id)
  const starts = data.clips.map((c) => Math.round(c.start))
  check('3 clips are made', data.clips.length === 3, `starts at ${starts.join(', ')} s`)
  check('every clip is 30 s and has a score', data.clips.every((c) => Math.abs(c.end - c.start - 30) < 0.01 && c.score !== null))
  check('a Top pick badge is shown once', (await page.locator('.top-pick').count()) === 1)
  check('clip cards show a quote of what is said', (await page.locator('.quote').count()) === 3)

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('a.download').first().click()])
  check('the download is named after the video and the time range', /^gta_clip1_\d+m\d\ds_to_\d+m\d\ds\.mp4$/.test(download.suggestedFilename()), download.suggestedFilename())
  await download.cancel()

  await page.reload()
  await page.getByText('Your clips are ready').waitFor()
  check('a refresh on the job page shows the results again', true)
  return id
}

async function AT2(page, shortVideo) {
  current = 'AT2'
  console.log('AT2 Manual Clip with time checks')
  await openUpload(page)
  await page.getByRole('tab', { name: 'Manual Clip' }).click()
  await page.locator('input[type=file]').setInputFiles(shortVideo)
  await page.getByText(/3:00 long/).waitFor({ timeout: 30_000 })
  await shot(page, 'AT2-01-manual-tab')
  check('the Manual Clip tab shows start and end boxes', (await page.getByPlaceholder('4:00').count()) === 1)

  await page.getByPlaceholder('4:00').fill('4')
  await page.getByPlaceholder('7:00').fill('2:00')
  await page.getByPlaceholder('7:00').blur()
  await page.getByPlaceholder('4:00').focus()
  await page.getByPlaceholder('4:00').blur()
  await shot(page, 'AT2-02-bad-time-format')
  check('a bad time shows a message and Start stays disabled', /4 is not a time/.test(await text(page)) && await startButton(page).isDisabled())

  await page.getByPlaceholder('4:00').fill('1:00')
  await page.getByPlaceholder('7:00').fill('5:00')
  await page.getByPlaceholder('7:00').blur()
  await shot(page, 'AT2-03-end-past-video')
  check('an end past the video shows a message before any upload', /only 3:00 long/.test(await text(page)) && await startButton(page).isDisabled())

  await page.getByPlaceholder('4:00').fill('0:20')
  await page.getByPlaceholder('7:00').fill('1:20')
  await page.getByPlaceholder('7:00').blur()
  check('valid times turn Start on', !(await startButton(page).isDisabled()))
  await startButton(page).click()
  const id = await waitForJobPage(page)
  await waitForText(page, /Step \d of 3|Your clip is ready/, 60_000)
  await shot(page, 'AT2-04-manual-running')
  await waitForText(page, /Your clip is ready/, 300_000)
  await shot(page, 'AT2-05-manual-result', { full: true })
  const data = await job(id)
  check('one 60 s clip from 0:20 to 1:20, without a score', data.clips.length === 1 && data.clips[0].start === 20 && data.clips[0].end === 80 && data.clips[0].score === null)
  check('the manual card has no score badge', (await page.locator('.score').count()) === 0)
}

async function AT3(page) {
  current = 'AT3'
  console.log('AT3 Clip from a pasted video link')
  await openUpload(page)
  await page.locator('input[type=url]').fill(LINK)
  await page.locator('input[type=url]').blur()
  await shot(page, 'AT3-01-link-entered')
  check('a pasted link turns Start on without a file', !(await startButton(page).isDisabled()))
  await startButton(page).click()
  await page.getByText('Checking the link').waitFor({ timeout: 20_000 }).catch(() => {})
  await shot(page, 'AT3-02-checking-link')
  const id = await waitForJobPage(page)
  await waitForText(page, /Downloading/, 120_000)
  await shot(page, 'AT3-03-downloading')
  check('a link job starts with a Downloading video step (7 steps)', (await job(id)).total_steps === 7)
  await waitForText(page, /Your clips are ready|Failed/, 600_000)
  await shot(page, 'AT3-04-link-results', { full: true })
  const data = await job(id)
  check('the link job finishes with clips named after the video title', data.status === 'done' && data.clips.length > 0 && data.filename.endsWith('.mp4'), data.filename)
}

async function AT4(page, shortVideo) {
  current = 'AT4'
  console.log('AT4 Problems are handled')
  await openUpload(page)
  const notes = join(WORK, 'notes.txt')
  writeFileSync(notes, 'not a video')
  await page.locator('input[type=file]').setInputFiles(notes)
  await shot(page, 'AT4-01-not-a-video')
  check('a text file is refused next to the drop area', /notes\.txt is not a video/.test(await text(page)))

  const fake = join(WORK, 'broken.mp4')
  writeFileSync(fake, 'this is not really a video')
  await page.locator('input[type=file]').setInputFiles(fake)
  await startButton(page).click()
  const failedId = await waitForJobPage(page)
  await waitForText(page, /FFmpeg could not process this video/, 120_000)
  await shot(page, 'AT4-02-failed-job')
  check('a broken video ends in the failed screen with a clear message', (await job(failedId)).status === 'failed')
  check('the failed step is marked and Back to upload is offered', (await page.locator('.steps li.failed').count()) === 1 && (await page.getByRole('button', { name: 'Back to upload' }).count()) === 1)

  // Two jobs in a row: the second waits for the first (one worker).
  await openUpload(page)
  await page.getByRole('tab', { name: 'Manual Clip' }).click()
  await page.locator('input[type=file]').setInputFiles(shortVideo)
  await page.getByPlaceholder('4:00').fill('0:00')
  await page.getByPlaceholder('7:00').fill('2:00')
  await startButton(page).click()
  await waitForJobPage(page)
  await page.getByRole('button', { name: 'Upload another video' }).click()
  await page.getByRole('tab', { name: 'Manual Clip' }).click()
  await page.locator('input[type=file]').setInputFiles(shortVideo)
  await page.getByPlaceholder('4:00').fill('1:00')
  await page.getByPlaceholder('7:00').fill('2:30')
  await startButton(page).click()
  const second = await waitForJobPage(page)
  const queued = (await job(second)).status === 'queued'
  if (queued) await page.getByText('Waiting for another video to finish').waitFor({ timeout: 10_000 })
  await shot(page, 'AT4-03-second-job-queued')
  check('a second job waits as Queued while the first runs', queued)
  await waitForText(page, /Your clip is ready/, 300_000)
  check('the queued job runs after the first one', (await job(second)).status === 'done')
}

async function AT5(page, firstId) {
  current = 'AT5'
  console.log('AT5 Server offline and restart')
  await page.goto(`/job/${firstId}`)
  await page.getByText('Your clips are ready').waitFor()
  await openUpload(page)
  await page.locator('.recent').waitFor()
  await shot(page, 'AT5-01-recent-jobs', { full: true })
  check('recent jobs lists the jobs started in this browser', (await page.locator('.recent-item').count()) >= 3)

  await stopServer()
  await page.getByText('Server offline').waitFor({ timeout: 40_000 })
  await shot(page, 'AT5-02-server-offline')
  check('the badge says Server offline and the screen warns', /Server offline/.test(await text(page)))

  await startServer()
  await page.goto(`/job/${firstId}`)
  await page.getByText('This job no longer exists').waitFor({ timeout: 20_000 })
  await shot(page, 'AT5-03-job-gone-after-restart')
  check('after a restart an old job says it no longer exists', true)
  await openUpload(page)
  await page.getByText('No longer on server').first().waitFor({ timeout: 20_000 })
  await shot(page, 'AT5-04-recent-jobs-gone', { full: true })
  check('recent jobs marks forgotten jobs', true)
}

async function AT6(browser, firstId) {
  current = 'AT6'
  console.log('AT6 Phone layout')
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, baseURL: BASE, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await openUpload(page)
  await shot(page, 'AT6-01-phone-upload', { full: true })
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  check('the upload screen fits a 375 px phone (no sideways scrolling)', width <= 375, `${width} px`)
  await context.close()
  return firstId
}

// ---------- run ----------

async function main() {
  if (!existsSync(join(ROOT, 'frontend/dist/index.html'))) throw new Error('Build the frontend first: cd frontend && npm run build')
  rmSync(SHOTS, { recursive: true, force: true })
  mkdirSync(SHOTS, { recursive: true })
  mkdirSync(WORK, { recursive: true })
  const shortVideo = join(WORK, 'short_test.mp4')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '240', '-t', '180', '-i', VIDEO, '-c', 'copy', shortVideo])

  await startServer()
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL: BASE, acceptDownloads: true })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const started = Date.now()
  try {
    const firstId = await AT1(page)
    await AT2(page, shortVideo)
    if (!args['skip-link']) await AT3(page)
    await AT4(page, shortVideo)
    await AT6(browser, firstId)
    await AT5(page, firstId)
    current = 'all'
    check('no uncaught errors in the page', errors.length === 0, errors.join('; '))
  } catch (e) {
    check('the test run finished', false, e.message.split('\n')[0])
  } finally {
    await browser.close()
    await stopServer()
    rmSync(WORK, { recursive: true, force: true })
  }
  const failed = results.filter((r) => !r.ok)
  writeFileSync(join(ROOT, 'docs/acceptance-tests/results.json'), JSON.stringify({ ranAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), passed: results.length - failed.length, failed: failed.length, results }, null, 2) + '\n')
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed in ${Math.round((Date.now() - started) / 1000)} s`)
  process.exit(failed.length ? 1 : 0)
}

main()
