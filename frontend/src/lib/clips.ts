import type { Clip, Job } from '../api/types.ts'
import { formatClock } from './time.ts'

/** "7:10 to 7:40": where the clip is in the original video. */
export function clipRange(clip: Clip): string {
  return `${formatClock(clip.start)} to ${formatClock(clip.end)}`
}

/** "0.40". The raw score, for now. */
export function scoreText(score: number): string {
  return score.toFixed(2)
}

/** A safe file name for the Download button, like "KSI_GTA_V_clip_1.mp4". */
export function downloadName(job: Job, clip: Clip): string {
  const base = job.filename.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '')
  return `${base || 'clipforge'}_clip_${clip.number}.mp4`
}
