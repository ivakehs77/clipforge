// A fake backend for development, so the frontend can be tested without a real
// video or the Python server: failed jobs, 404s, slow steps, queued jobs.
//
// It is a Vite dev server plugin, so it only exists while `npm run dev` runs
// and is never part of `npm run build`. Turn it on with either:
//   npm run dev:mock
//   VITE_MOCK_API=1 npm run dev
//
// It copies the 4 endpoints in docs/api.md (same JSON, status codes and
// messages). The scenario comes from the START of the uploaded file name:
//
//   fail-*.mp4    the job fails at step 2 with an error message
//   slow-*.mp4    steps take about 10 seconds, and the upload answer is delayed
//   queue-*.mp4   the job waits about 15 seconds in "queued" before it starts
//   empty-*.mp4   the job finishes "done" but with no clips
//   short-*.mp4   AI mode makes one clip fewer than asked for (like a short video)
//   bad-*.mp4     manual mode only: 400 "FFmpeg could not read this video..."
//   (anything else) a quick, normal run
//
// Finished jobs serve frontend/mock/sample.mp4 as every "clip". It is not in Git
// (videos never are), so create it once with:  npm run mock:sample
//
// Like the real backend, one job runs at a time: a second upload stays "queued"
// until the first one is finished.
//
// Extra for testing: POST /jobs/__restart forgets every job, like a backend restart.
// The pretend video is 35:46 long, so a manual end time past that is a 400.

import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import type { Clip, Job, Mode } from '../src/api/types.ts'

const VIDEO_LENGTH = 35 * 60 + 46
const CLIP_LENGTH = 30
const VIDEO_TYPES = ['.mkv', '.mov', '.mp4', '.webm']
const MAX_CLIPS = 10
const SAMPLE_CLIP_PATH = fileURLToPath(new URL('./sample.mp4', import.meta.url))

interface Scenario {
  stepMs: number
  queueMs: number
  uploadDelayMs: number
  failAtStep: number | null
  noClips: boolean
  oneFewer: boolean
  unreadable: boolean
}

function scenarioFor(filename: string): Scenario {
  const name = filename.toLowerCase()
  const slow = name.startsWith('slow')
  return {
    stepMs: slow ? 10_000 : 900,
    queueMs: name.startsWith('queue') ? 15_000 : 0,
    uploadDelayMs: slow ? 3_000 : 300,
    failAtStep: name.startsWith('fail') ? 2 : null,
    noClips: name.startsWith('empty'),
    oneFewer: name.startsWith('short'),
    unreadable: name.startsWith('bad'),
  }
}

interface MockJob {
  id: string
  mode: Mode
  filename: string
  numClips: number
  /** Manual mode only, in seconds. */
  range: { start: number; end: number } | null
  rangeText: string
  totalSteps: number
  scenario: Scenario
  createdAt: number
  startsAt: number
  /** When the job is finished, or when it fails. */
  endsAt: number
}

const jobs = new Map<string, MockJob>()
let workerFreeAt = 0

class HttpError extends Error {
  status: number
  detail: unknown
  constructor(status: number, detail: unknown) {
    super(typeof detail === 'string' ? detail : 'HTTP error')
    this.status = status
    this.detail = detail
  }
}

// ---------- Job state, worked out from the clock ----------

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, '+00:00')

function clock(seconds: number): string {
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const ss = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

function stepMessage(job: MockJob, step: number): string {
  if (job.mode === 'manual') {
    return [
      `Extracting audio from ${job.rangeText}`,
      'Transcribing captions with Whisper small.en',
      'Cutting the clip',
    ][step - 1]
  }
  return [
    'Extracting audio',
    'Measuring loudness',
    `Transcribing ${clock(VIDEO_LENGTH)} of audio with Whisper base (the slow part)`,
    'Measuring every section',
    'Scoring every moment with the model',
    `Making ${job.numClips} clips (captions with Whisper small.en)`,
  ][step - 1]
}

const AI_STARTS = [430, 859.28, 1417.33, 1700.5, 210.1, 640, 1010.4, 1250, 1900.2, 95]

function makeClips(job: MockJob): Clip[] {
  if (job.scenario.noClips) return []
  const count = job.mode === 'manual' ? 1 : job.scenario.oneFewer ? Math.max(1, job.numClips - 1) : job.numClips
  return Array.from({ length: count }, (_, i) => {
    const number = i + 1
    const start = job.range ? job.range.start : AI_STARTS[i]
    const end = job.range ? job.range.end : start + CLIP_LENGTH
    const score = job.range ? null : Math.round((0.3 + ((i * 37) % 25) / 100) * 1000) / 1000
    return { number, start, end, score, url: `/jobs/${job.id}/clips/${number}` }
  })
}

function viewOf(job: MockJob, now = Date.now()): Job {
  const base = {
    id: job.id,
    mode: job.mode,
    filename: job.filename,
    num_clips: job.mode === 'manual' ? 1 : job.numClips,
    total_steps: job.totalSteps,
    created_at: iso(job.createdAt),
  }
  if (now < job.startsAt) {
    return {
      ...base, status: 'queued', step: 0, message: 'Waiting for the worker',
      finished_at: null, error: null, clips: [],
    }
  }
  const { failAtStep } = job.scenario
  if (now >= job.endsAt) {
    if (failAtStep !== null) {
      return {
        ...base, status: 'failed', step: failAtStep, message: stepMessage(job, failAtStep),
        finished_at: iso(job.endsAt),
        error: 'FFmpeg could not process this video. Check that it is a valid video file.',
        clips: [],
      }
    }
    const clips = makeClips(job)
    return {
      ...base, status: 'done', step: job.totalSteps,
      message: `Finished, made ${clips.length} clip${clips.length === 1 ? '' : 's'}`,
      finished_at: iso(job.endsAt), error: null, clips,
    }
  }
  const step = Math.min(job.totalSteps, Math.floor((now - job.startsAt) / job.scenario.stepMs) + 1)
  return {
    ...base, status: 'running', step, message: stepMessage(job, step),
    finished_at: null, error: null, clips: [],
  }
}

// ---------- Reading the upload ----------

class UploadAborted extends Error {}

/** Reads the whole body. It is slowed down a little so the upload bar can be seen with a big file. */
function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      chunks.push(chunk)
      req.pause()
      setTimeout(() => req.resume(), 5)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    // The browser gave up (for example the user pressed Cancel upload).
    req.on('error', () => reject(new UploadAborted()))
    req.on('close', () => { if (!req.complete) reject(new UploadAborted()) })
  })
}

/** Finds the text fields and the file name in a multipart body, without reading the file itself. */
function parseMultipart(body: Buffer, contentType: string) {
  const fields: Record<string, string> = {}
  let filename: string | null = null
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType)
  if (!boundary) return { fields, filename }

  const delimiter = Buffer.from('--' + (boundary[1] ?? boundary[2]))
  let pos = body.indexOf(delimiter)
  while (pos !== -1) {
    const start = pos + delimiter.length
    if (body.subarray(start, start + 2).toString() === '--') break
    const next = body.indexOf(delimiter, start)
    if (next === -1) break
    const headerEnd = body.indexOf('\r\n\r\n', start)
    if (headerEnd !== -1 && headerEnd < next) {
      const headers = body.subarray(start, headerEnd).toString('utf8')
      const name = /(?:^|[;\s])name="([^"]*)"/.exec(headers)?.[1]
      const file = /filename="([^"]*)"/.exec(headers)?.[1]
      if (name === 'file' && file !== undefined) {
        filename = file
      } else if (name) {
        fields[name] = body.subarray(headerEnd + 4, next - 2).toString('utf8')
      }
    }
    pos = next
  }
  return { fields, filename }
}

// Same messages as the real backend's parse_time.
function parseBackendTime(text: string, label: string): number {
  const shown = text.trim()
  const m = /^(?:(\d+):)?(\d+):(\d{2})$/.exec(shown)
  if (!m) throw new HttpError(400, `${label}: "${shown}" is not a time like 4:00 or 1:04:00`)
  const hours = Number(m[1] ?? 0)
  const minutes = Number(m[2])
  const seconds = Number(m[3])
  if (seconds >= 60 || (m[1] !== undefined && minutes >= 60)) {
    throw new HttpError(400, `${label}: "${shown}" is not a real time (minutes and seconds go up to 59)`)
  }
  return hours * 3600 + minutes * 60 + seconds
}

// ---------- Endpoints ----------

async function createJob(req: IncomingMessage): Promise<{ delayMs: number; job: Job }> {
  const body = await readBody(req)
  const { fields, filename } = parseMultipart(body, req.headers['content-type'] ?? '')

  if (!filename) {
    throw new HttpError(422, [{ type: 'missing', loc: ['body', 'file'], msg: 'Field required' }])
  }
  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase()
  if (!VIDEO_TYPES.includes(extension)) {
    throw new HttpError(400, `Upload a video file (${VIDEO_TYPES.join(', ')})`)
  }

  const mode = fields.mode ?? 'ai'
  if (mode !== 'ai' && mode !== 'manual') throw new HttpError(400, 'mode must be "ai" or "manual"')

  let numClips = 3
  if (fields.num_clips !== undefined) {
    if (!/^-?\d+$/.test(fields.num_clips.trim())) {
      throw new HttpError(422, [{ type: 'int_parsing', loc: ['body', 'num_clips'], msg: 'Input should be a valid integer' }])
    }
    numClips = Number(fields.num_clips)
  }

  let range: MockJob['range'] = null
  let rangeText = ''
  if (mode === 'ai') {
    if (numClips < 1 || numClips > MAX_CLIPS) throw new HttpError(400, `num_clips must be between 1 and ${MAX_CLIPS}`)
  } else {
    const start = parseBackendTime(fields.start ?? '', 'Start time')
    const end = parseBackendTime(fields.end ?? '', 'End time')
    if (end <= start) throw new HttpError(400, 'The end time must be after the start time')
    rangeText = `${clock(start)} to ${clock(end)}`
    range = { start, end }
  }

  const scenario = scenarioFor(filename)
  if (mode === 'manual') {
    if (scenario.unreadable) {
      throw new HttpError(400, 'FFmpeg could not read this video. Check that it is a valid video file.')
    }
    if (range && range.end > VIDEO_LENGTH) {
      throw new HttpError(400, `This video is only ${clock(VIDEO_LENGTH)} long, so the end time must be ${clock(VIDEO_LENGTH)} or earlier`)
    }
  }

  const now = Date.now()
  const totalSteps = mode === 'ai' ? 6 : 3
  const startsAt = Math.max(now + scenario.queueMs, workerFreeAt)
  const runMs = scenario.failAtStep === null
    ? totalSteps * scenario.stepMs
    : (scenario.failAtStep - 0.5) * scenario.stepMs
  const job: MockJob = {
    id: randomUUID().replaceAll('-', ''),
    mode,
    filename,
    numClips: mode === 'ai' ? numClips : 1,
    range,
    rangeText,
    totalSteps,
    scenario,
    createdAt: now,
    startsAt,
    endsAt: startsAt + runMs,
  }
  workerFreeAt = job.endsAt
  jobs.set(job.id, job)
  return { delayMs: scenario.uploadDelayMs, job: viewOf(job, now) }
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

let warnedAboutSample = false

/** The sample clip, with range support so seeking works in a <video>. */
async function sendClip(req: IncomingMessage, res: ServerResponse, number: number) {
  let clip: Buffer
  try {
    clip = await readFile(SAMPLE_CLIP_PATH)
  } catch {
    if (!warnedAboutSample) {
      warnedAboutSample = true
      console.warn('\n  [mock api] frontend/mock/sample.mp4 is missing. Run `npm run mock:sample` to create it.\n')
    }
    throw new HttpError(404, 'The mock API has no sample clip yet. Run "npm run mock:sample" in the frontend folder to create it.')
  }
  warnedAboutSample = false

  res.setHeader('Content-Type', 'video/mp4')
  res.setHeader('Content-Disposition', `attachment; filename="clip_${number}.mp4"`) // like the real backend
  res.setHeader('Accept-Ranges', 'bytes')
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
  if (range && (range[1] || range[2])) {
    const size = clip.length
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    if (start >= size || start > end) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${size}`)
      res.end()
      return
    }
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
    res.setHeader('Content-Length', end - start + 1)
    res.end(clip.subarray(start, end + 1))
    return
  }
  res.setHeader('Content-Length', clip.length)
  res.end(clip)
}

async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = (req.url ?? '').split('?')[0]
  if (path !== '/jobs' && !path.startsWith('/jobs/')) return next()

  try {
    if (req.method === 'POST' && path === '/jobs') {
      const { delayMs, job } = await createJob(req)
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      return sendJson(res, 201, job)
    }
    if (req.method === 'POST' && path === '/jobs/__restart') {
      jobs.clear()
      workerFreeAt = 0
      res.statusCode = 204
      return res.end()
    }
    if (req.method === 'GET' && path === '/jobs') {
      const newestFirst = [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt)
      return sendJson(res, 200, newestFirst.map((j) => viewOf(j)))
    }

    const jobRoute = /^\/jobs\/([^/]+)$/.exec(path)
    if (req.method === 'GET' && jobRoute) {
      const job = jobs.get(jobRoute[1])
      if (!job) throw new HttpError(404, 'Job not found')
      return sendJson(res, 200, viewOf(job))
    }

    const clipRoute = /^\/jobs\/([^/]+)\/clips\/([^/]+)$/.exec(path)
    if (req.method === 'GET' && clipRoute) {
      const job = jobs.get(clipRoute[1])
      if (!job) throw new HttpError(404, 'Job not found')
      if (!/^-?\d+$/.test(clipRoute[2])) {
        throw new HttpError(422, [{ type: 'int_parsing', loc: ['path', 'number'], msg: 'Input should be a valid integer' }])
      }
      const view = viewOf(job)
      if (view.status !== 'done') throw new HttpError(409, `Job is not finished yet (status: ${view.status})`)
      const number = Number(clipRoute[2])
      if (number < 1 || number > view.clips.length) {
        throw new HttpError(404, `This job has clips 1 to ${view.clips.length}`)
      }
      return await sendClip(req, res, number)
    }

    throw new HttpError(path === '/jobs' || jobRoute || clipRoute ? 405 : 404, 'Not Found')
  } catch (e) {
    if (e instanceof UploadAborted) return // nobody is listening for an answer
    if (e instanceof HttpError) return sendJson(res, e.status, { detail: e.detail })
    console.error('[mock api]', e)
    sendJson(res, 500, { detail: 'Mock API error, see the terminal.' })
  }
}

export function mockApi(): Plugin {
  return {
    name: 'clipforge-mock-api',
    apply: 'serve',
    configureServer(server) {
      console.log('\n  Mock API is ON: /jobs is answered by frontend/mock/mockApi.ts, not the real backend.\n')
      server.middlewares.use((req, res, next) => {
        void handle(req, res, next)
      })
    },
  }
}
