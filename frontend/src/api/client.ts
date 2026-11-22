// The only place that talks to the backend. See docs/api.md.
//
// Every URL is relative (like "/jobs"), because in development the Vite dev
// server forwards "/jobs" to the backend on port 8000 (see vite.config.ts).

import type { Job } from './types.ts'

/** An error with a message that is safe to show to the user. */
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const UNREACHABLE = 'Could not reach the server. Is the backend running?'

/**
 * Errors look like {"detail": "message"}. When `detail` is a string it is meant
 * to be shown as is. For 422 it is a list (FastAPI validation), so we show a
 * general message instead.
 */
function errorFromResponse(status: number, text: string): ApiError {
  let detail: unknown
  try {
    detail = (JSON.parse(text) as { detail?: unknown }).detail
  } catch {
    // Not JSON (for example an HTML error page from a proxy).
  }
  if (typeof detail === 'string') return new ApiError(status, detail)
  if (status === 422) return new ApiError(status, 'The server did not accept this request. Check the file and the options.')
  return new ApiError(status, `The server returned an error (${status}).`)
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(0, UNREACHABLE)
  }
  const text = await res.text()
  if (!res.ok) throw errorFromResponse(res.status, text)
  return JSON.parse(text) as T
}

/** GET /jobs/{id}. A 404 means the job is unknown (for example the server restarted). */
export function getJob(id: string, signal?: AbortSignal): Promise<Job> {
  return getJson<Job>(`/jobs/${encodeURIComponent(id)}`, signal)
}

/** GET /jobs. Every job since the server started, newest first. */
export function listJobs(signal?: AbortSignal): Promise<Job[]> {
  return getJson<Job[]>('/jobs', signal)
}

export type UploadProgress =
  /** The file is being sent. `percent` is 0 to 100. */
  | { phase: 'uploading'; percent: number }
  /** The whole file has been sent and we are waiting for the server to answer. */
  | { phase: 'processing' }

export interface UploadHandle {
  /** Resolves with the new job (201). Rejects with ApiError, or with an AbortError after cancel(). */
  promise: Promise<Job>
  cancel: () => void
}

/**
 * POST /jobs with a multipart form (`file`, `mode`, and `num_clips` or `start` and `end`).
 * Uses XMLHttpRequest, because fetch cannot report upload progress.
 */
export function createJob(form: FormData, onProgress: (progress: UploadProgress) => void): UploadHandle {
  const xhr = new XMLHttpRequest()

  const promise = new Promise<Job>((resolve, reject) => {
    xhr.open('POST', '/jobs')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress({ phase: 'uploading', percent: Math.min(100, Math.round((e.loaded / e.total) * 100)) })
      }
    }
    // The file is fully sent. The server may still take a while to save and check it.
    xhr.upload.onload = () => onProgress({ phase: 'processing' })
    xhr.onload = () => {
      if (xhr.status === 201) {
        try {
          resolve(JSON.parse(xhr.responseText) as Job)
        } catch {
          reject(new ApiError(xhr.status, 'The server sent an answer we could not read.'))
        }
      } else {
        reject(errorFromResponse(xhr.status, xhr.responseText))
      }
    }
    xhr.onerror = () => reject(new ApiError(0, UNREACHABLE))
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
    xhr.send(form)
  })

  return { promise, cancel: () => xhr.abort() }
}
