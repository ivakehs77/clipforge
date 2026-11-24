import { createContext, useContext } from 'react'
import type { Mode } from '../api/types.ts'

/**
 * What the user has chosen on the upload screen. It lives above the routes, so
 * it survives moving between pages: after a failed job, "back to upload" still
 * has the file and the times. The File is only kept in memory, so a refresh
 * loses it.
 */
export interface Draft {
  file: File | null
  /** A video link (YouTube, Twitch, ...) instead of a file. Choosing one clears the other. */
  url: string
  mode: Mode
  numClips: number
  /** What the user typed, like "4:00". */
  start: string
  end: string
}

export const EMPTY_DRAFT: Draft = { file: null, url: '', mode: 'ai', numClips: 3, start: '', end: '' }

export interface DraftApi {
  draft: Draft
  update: (patch: Partial<Draft>) => void
  /** Forget the file and the times (keeps the mode and the number of clips). */
  clearFile: () => void
}

export const DraftContext = createContext<DraftApi | null>(null)

export function useDraft(): DraftApi {
  const api = useContext(DraftContext)
  if (!api) throw new Error('useDraft must be used inside <DraftProvider>')
  return api
}
