import { checkTime, formatClock } from './time.ts'

export interface RangeCheck {
  /** Seconds, when the start time is fine. */
  startSeconds: number | null
  /** Seconds, when the end time is fine. */
  endSeconds: number | null
  /** A message for the start field, or null when it is fine. */
  startError: string | null
  /** A message for the end field, or null when it is fine. */
  endError: string | null
  /** True when both times can be sent to the server. */
  valid: boolean
}

/**
 * Checks the manual clip times: both must be real times, the end must be after
 * the start, and the end must not be past the video length (when it is known).
 *
 * The browser can round the length a little compared to the server, so the end
 * may be up to a second past it here. The server makes the final decision.
 */
export function checkRange(start: string, end: string, videoLength: number | null): RangeCheck {
  const s = checkTime(start, 'start')
  const e = checkTime(end, 'end')
  const startSeconds = s.ok ? s.seconds : null
  const endSeconds = e.ok ? e.seconds : null

  let startError = s.ok ? null : s.message
  let endError = e.ok ? null : e.message
  if (startSeconds !== null && endSeconds !== null && endSeconds <= startSeconds) {
    endError = 'The end time must be after the start time.'
  } else if (endSeconds !== null && videoLength !== null && endSeconds > Math.floor(videoLength) + 1) {
    endError = `This video is only ${formatClock(videoLength)} long, so the end time must be ${formatClock(videoLength)} or earlier.`
  }
  if (startSeconds !== null && videoLength !== null && startSeconds > Math.floor(videoLength) + 1 && endError === null) {
    startError = `This video is only ${formatClock(videoLength)} long.`
  }

  return { startSeconds, endSeconds, startError, endError, valid: startError === null && endError === null }
}
