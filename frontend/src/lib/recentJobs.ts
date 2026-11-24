// "Recent jobs": a short list of the jobs this browser started, kept in
// localStorage. The backend keeps its jobs in memory and forgets them when it
// restarts, so the browser remembers them itself and checks with the server.
//
// Storage can be missing or blocked (private windows, blocked site data), so
// every read and write is wrapped in try/catch. When writing fails, the list is
// kept in memory for this page visit instead.

import type { Job, JobStatus, Mode } from '../api/types.ts'

export type RecentStatus = JobStatus | 'gone'

export interface RecentJob {
  id: string
  filename: string
  mode: Mode
  /** The job's `created_at`. */
  createdAt: string
  status: RecentStatus
  clips: number
}

const KEY = 'clipforge.recentJobs'
const MAX_JOBS = 10
const STATUSES: RecentStatus[] = ['queued', 'running', 'done', 'failed', 'gone']

const EMPTY: RecentJob[] = []
let memory: RecentJob[] | null = null
let cache: { raw: string | null; list: RecentJob[] } = { raw: null, list: EMPTY }
const listeners = new Set<() => void>()

function isRecentJob(value: unknown): value is RecentJob {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.id === 'string' && /^[0-9a-f]{1,64}$/.test(v.id)
    && typeof v.filename === 'string'
    && (v.mode === 'ai' || v.mode === 'manual')
    && typeof v.createdAt === 'string'
    && STATUSES.includes(v.status as RecentStatus)
    && typeof v.clips === 'number'
}

function parse(raw: string | null): RecentJob[] {
  if (!raw) return EMPTY
  try {
    const data: unknown = JSON.parse(raw)
    return Array.isArray(data) ? data.filter(isRecentJob).slice(0, MAX_JOBS) : EMPTY
  } catch {
    return EMPTY
  }
}

/** The saved list, newest first. The same array is returned until something changes (needed by useSyncExternalStore). */
export function getRecentJobs(): RecentJob[] {
  if (memory) return memory
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    // Storage is blocked.
  }
  if (raw !== cache.raw) cache = { raw, list: parse(raw) }
  return cache.list
}

function save(list: RecentJob[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    memory = null
  } catch {
    memory = list
  }
  listeners.forEach((l) => l())
}

export function subscribeRecentJobs(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) listener() } // another tab changed it
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Adds the job, or updates it when its status or clips changed. */
export function rememberJob(job: Job) {
  const entry: RecentJob = {
    id: job.id,
    filename: job.filename,
    mode: job.mode,
    createdAt: job.created_at,
    status: job.status,
    clips: job.clips.length,
  }
  const list = getRecentJobs()
  const old = list.find((j) => j.id === entry.id)
  if (old && old.status === entry.status && old.clips === entry.clips && old.filename === entry.filename) return
  const rest = list.filter((j) => j.id !== entry.id)
  save([entry, ...rest].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, MAX_JOBS))
}

/** The server does not know this job any more (for example it restarted). */
export function markJobGone(id: string) {
  const list = getRecentJobs()
  if (list.some((j) => j.id === id && j.status !== 'gone')) {
    save(list.map((j) => (j.id === id ? { ...j, status: 'gone' as const } : j)))
  }
}

export function clearRecentJobs() {
  save([])
}

/** "just now", "5 min ago", "3 h ago", or a date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (Number.isNaN(seconds)) return ''
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`
  return new Date(iso).toLocaleDateString()
}
