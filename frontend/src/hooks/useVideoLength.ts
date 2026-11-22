import { useEffect, useState } from 'react'

export type VideoLength =
  | { state: 'none' }
  | { state: 'reading' }
  | { state: 'known'; seconds: number }
  /** The browser cannot read this file (for example HEVC .mov or some .mkv). The server checks it instead. */
  | { state: 'unknown' }

const GIVE_UP_AFTER_MS = 10_000

/** Reads a video's length in the browser, with a hidden <video> element. */
export function useVideoLength(file: File | null): VideoLength {
  const [result, setResult] = useState<{ file: File; length: VideoLength } | null>(null)

  useEffect(() => {
    if (!file) return
    const probe = document.createElement('video')
    const url = URL.createObjectURL(file)
    let finished = false
    const finish = (length: VideoLength) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      probe.removeAttribute('src')
      probe.load()
      URL.revokeObjectURL(url)
      setResult({ file, length })
    }
    const timer = setTimeout(() => finish({ state: 'unknown' }), GIVE_UP_AFTER_MS)

    probe.preload = 'metadata'
    probe.muted = true
    probe.onloadedmetadata = () => {
      // Some files report Infinity or 0. Then we cannot check the length here.
      finish(Number.isFinite(probe.duration) && probe.duration > 0
        ? { state: 'known', seconds: probe.duration }
        : { state: 'unknown' })
    }
    probe.onerror = () => finish({ state: 'unknown' })
    probe.src = url

    return () => {
      finished = true
      clearTimeout(timer)
      probe.onloadedmetadata = null
      probe.onerror = null
      URL.revokeObjectURL(url)
    }
  }, [file])

  if (!file) return { state: 'none' }
  return result?.file === file ? result.length : { state: 'reading' }
}
