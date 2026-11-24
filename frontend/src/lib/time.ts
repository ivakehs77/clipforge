// Helpers for times and sizes. Times are seconds (numbers) in the API, and
// strings like "4:00" in what the user types.

// Same format the backend accepts: 4:00, 04:00, or 1:04:00.
const TIME_FORMAT = /^(?:(\d+):)?(\d+):(\d{2})$/

/**
 * Turns "4:00", "04:00" or "1:04:00" into seconds.
 * Returns null when it is not a real time (like "4", "4:60" or "7:0").
 */
export function parseTime(text: string): number | null {
  const m = TIME_FORMAT.exec(text.trim())
  if (!m) return null
  const hours = Number(m[1] ?? 0)
  const minutes = Number(m[2])
  const seconds = Number(m[3])
  // Seconds go up to 59, and so do minutes when there is an hours part.
  if (seconds >= 60 || (m[1] !== undefined && minutes >= 60)) return null
  return hours * 3600 + minutes * 60 + seconds
}

/** Seconds to "7:10" or "1:04:00". */
export function formatClock(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const ss = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Bytes to "61 MB" or "1.2 GB". */
export function formatFileSize(bytes: number): string {
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`
}

export type TimeCheck = { ok: true; seconds: number } | { ok: false; message: string }

/**
 * Checks one time the user typed and explains what is wrong, in words for the user.
 * `label` is "start" or "end".
 */
export function checkTime(text: string, label: 'start' | 'end'): TimeCheck {
  const typed = text.trim()
  if (typed === '') return { ok: false, message: `Enter the ${label} time, like 4:00.` }
  const seconds = parseTime(typed)
  if (seconds !== null) return { ok: true, seconds }

  const shown = typed.length > 12 ? `${typed.slice(0, 12)}…` : typed
  const m = TIME_FORMAT.exec(typed)
  if (m) {
    return {
      ok: false,
      message: Number(m[3]) >= 60
        ? `${shown} is not a real time: seconds go up to 59.`
        : `${shown} is not a real time: minutes go up to 59 when there are hours.`,
    }
  }
  return { ok: false, message: `${shown} is not a time. Use minutes:seconds like 4:00, or hours:minutes:seconds like 1:04:00.` }
}
