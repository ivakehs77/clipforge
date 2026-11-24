import type { Clip } from '../api/types.ts'
import { formatClock } from './time.ts'

/** "7:10 to 7:40": where the clip is in the original video. */
export function clipRange(clip: Clip): string {
  return `${formatClock(clip.start)} to ${formatClock(clip.end)}`
}

/** "0.40". The raw score, for now. */
export function scoreText(score: number): string {
  return score.toFixed(2)
}
