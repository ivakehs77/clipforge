import type { Job, Mode } from '../api/types.ts'

// Short names for the steps in docs/api.md. The server's own `message` has the
// details (like the video length), so it is shown next to the progress bar.
const STEP_NAMES: Record<Mode, string[]> = {
  ai: ['Extracting audio', 'Measuring loudness', 'Transcribing speech', 'Measuring sections', 'Scoring moments', 'Making clips'],
  manual: ['Extracting audio', 'Transcribing captions', 'Cutting the clip'],
}

/** The step names for a job. If the server ever has a different number of steps, fall back to "Step n". */
export function stepNames(mode: Mode, totalSteps: number, source: Job['source'] = 'upload'): string[] {
  const names = source === 'link' ? ['Downloading video', ...STEP_NAMES[mode]] : STEP_NAMES[mode]
  return names.length === totalSteps ? names : Array.from({ length: totalSteps }, (_, i) => `Step ${i + 1}`)
}

export const TITLES: Record<Mode, string> = {
  ai: 'Finding highlights',
  manual: 'Making your clip',
}
