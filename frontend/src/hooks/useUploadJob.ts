import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, createJob, type UploadHandle } from '../api/client.ts'
import type { Job } from '../api/types.ts'

export type UploadState =
  | { phase: 'idle' }
  | { phase: 'uploading'; percent: number }
  /** The whole file is sent and we wait for the server to save and check it. */
  | { phase: 'processing' }
  | { phase: 'error'; message: string }

/** Uploads the form and tracks the progress. Leaving the page cancels an upload that is still running. */
export function useUploadJob() {
  const [state, setState] = useState<UploadState>({ phase: 'idle' })
  const handle = useRef<UploadHandle | null>(null)

  const stop = useCallback(() => {
    handle.current?.cancel()
    handle.current = null
  }, [])

  useEffect(() => stop, [stop])

  /** Resolves with the new job, or null when it failed (the message is in `state`) or was cancelled. */
  const start = useCallback(async (form: FormData): Promise<Job | null> => {
    stop()
    setState({ phase: 'uploading', percent: 0 })
    const upload = createJob(form, (p) => {
      setState(p.phase === 'uploading' ? { phase: 'uploading', percent: p.percent } : { phase: 'processing' })
    })
    handle.current = upload
    try {
      const job = await upload.promise
      handle.current = null
      return job
    } catch (e) {
      if (handle.current !== upload) return null // cancelled or replaced
      handle.current = null
      setState({ phase: 'error', message: e instanceof ApiError ? e.message : 'The upload failed.' })
      return null
    }
  }, [stop])

  /** Stops an upload that is running and goes back to idle. */
  const cancel = useCallback(() => {
    stop()
    setState({ phase: 'idle' })
  }, [stop])

  const reset = useCallback(() => setState({ phase: 'idle' }), [])

  return { state, start, cancel, reset }
}
