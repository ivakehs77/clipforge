import type { Draft } from '../state/draft.ts'

/** The multipart form for POST /jobs, from what the user chose. */
export function buildJobForm(draft: Draft): FormData {
  if (!draft.file) throw new Error('No file chosen')
  const form = new FormData()
  form.append('file', draft.file)
  form.append('mode', draft.mode)
  if (draft.mode === 'ai') {
    form.append('num_clips', String(draft.numClips))
  } else {
    form.append('start', draft.start.trim())
    form.append('end', draft.end.trim())
  }
  return form
}
