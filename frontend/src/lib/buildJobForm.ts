import type { Draft } from '../state/draft.ts'

/** The multipart form for POST /jobs, from what the user chose: a file or a link. */
export function buildJobForm(draft: Draft): FormData {
  const url = draft.url.trim()
  if (!draft.file && !url) throw new Error('No file or link chosen')
  const form = new FormData()
  if (draft.file) form.append('file', draft.file)
  else form.append('url', url)
  form.append('mode', draft.mode)
  if (draft.mode === 'ai') {
    form.append('num_clips', String(draft.numClips))
  } else {
    form.append('start', draft.start.trim())
    form.append('end', draft.end.trim())
  }
  return form
}

/** A quick check before sending: the server does the real one. */
export function isLikelyVideoLink(text: string): boolean {
  try {
    const url = new URL(text.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')
  } catch {
    return false
  }
}
