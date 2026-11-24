import { useEffect, useState } from 'react'
import { ApiError, getJob } from '../api/client.ts'
import type { Job } from '../api/types.ts'

const POLL_EVERY_MS = 1000
/** After this many failed polls in a row, tell the user we are having trouble reaching the server. */
const TROUBLE_AFTER = 3

export interface JobState {
  /** The latest job we got, or null before the first answer. */
  job: Job | null
  /** The server says this job does not exist (for example it restarted). */
  notFound: boolean
  /** True after several polls in a row failed. We keep trying. */
  reconnecting: boolean
  /** Why the last poll failed, for the "reconnecting" message. */
  lastError: string | null
}

const INITIAL: JobState = { job: null, notFound: false, reconnecting: false, lastError: null }

/**
 * Follows a job: asks the server once a second until it is done or failed.
 * Polls one at a time (the next one waits for the answer), and stops when the page is left.
 */
export function useJob(id: string): JobState {
  const [tracked, setTracked] = useState<{ id: string; state: JobState }>({ id, state: INITIAL })

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let failures = 0
    const set = (state: JobState) => setTracked({ id, state })

    const poll = async () => {
      let delay = POLL_EVERY_MS
      try {
        const job = await getJob(id, controller.signal)
        failures = 0
        set({ job, notFound: false, reconnecting: false, lastError: null })
        if (job.status === 'done' || job.status === 'failed') return // finished, stop asking
      } catch (e) {
        if (controller.signal.aborted) return
        if (e instanceof ApiError && e.status === 404) {
          set({ job: null, notFound: true, reconnecting: false, lastError: null })
          return
        }
        failures++
        const message = e instanceof ApiError ? e.message : 'Something went wrong.'
        setTracked((t) => ({
          id,
          state: { ...(t.id === id ? t.state : INITIAL), reconnecting: failures >= TROUBLE_AFTER, lastError: message },
        }))
        delay = POLL_EVERY_MS * 2
      }
      timer = setTimeout(poll, delay)
    }
    void poll()

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [id])

  return tracked.id === id ? tracked.state : INITIAL
}
