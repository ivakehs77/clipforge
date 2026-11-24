import { useEffect, useSyncExternalStore } from 'react'
import { ApiError, getJob } from '../api/client.ts'
import { getRecentJobs, markJobGone, rememberJob, subscribeRecentJobs, type RecentJob } from '../lib/recentJobs.ts'

const NONE: RecentJob[] = []

/** The recent jobs list (newest first). It updates when the list changes, also from another tab. */
export function useRecentJobs(): RecentJob[] {
  return useSyncExternalStore(subscribeRecentJobs, getRecentJobs, () => NONE)
}

/**
 * Asks the server about every remembered job once, so the list is true: a job
 * that finished while we were away shows as done, and one the server has
 * forgotten shows as "no longer on server".
 */
export function useVerifyRecentJobs() {
  useEffect(() => {
    const controller = new AbortController()
    for (const job of getRecentJobs()) {
      if (job.status === 'gone') continue
      getJob(job.id, controller.signal).then(rememberJob, (e: unknown) => {
        if (e instanceof ApiError && e.status === 404) markJobGone(job.id)
        // Any other problem (server down, aborted): keep what we knew.
      })
    }
    return () => controller.abort()
  }, [])
}
