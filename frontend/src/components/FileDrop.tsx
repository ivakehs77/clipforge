import { useRef, useState, type DragEvent } from 'react'
import type { VideoLength } from '../hooks/useVideoLength.ts'
import { formatClock, formatFileSize } from '../lib/time.ts'
import { isVideoFile, VIDEO_EXTENSIONS } from '../lib/video.ts'

interface Props {
  file: File | null
  length: VideoLength
  onFile: (file: File) => void
  disabled?: boolean
}

/** Drag and drop area plus a file picker. Shows the name, size, and length of the chosen video. */
export default function FileDrop({ file, length, onFile, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const choose = (files: FileList | File[]) => {
    const list = Array.from(files)
    if (list.length === 0) return
    const video = list.find(isVideoFile)
    if (!video) {
      setProblem(`${list[0].name} is not a video. Choose an ${VIDEO_EXTENSIONS.join(', ')} file.`)
      return
    }
    setProblem(null)
    onFile(video)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled) choose(e.dataTransfer.files)
  }

  const details = file && [
    formatFileSize(file.size),
    length.state === 'known' ? `${formatClock(length.seconds)} long` : length.state === 'reading' ? 'reading length…' : null,
  ].filter(Boolean).join(' · ')

  return (
    <div>
      <button
        type="button"
        className={`drop${dragging ? ' over' : ''}${file ? ' has-file' : ''}`}
        disabled={disabled}
        aria-describedby={problem ? 'file-problem' : undefined}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        <strong className={file ? 'file-name' : undefined}>{file ? file.name : 'Drop your gameplay video here'}</strong>
        <span>{file ? `${details} · choose a different file` : `or click to choose a file (${VIDEO_EXTENSIONS.map((e) => e.slice(1).toUpperCase()).join(', ')})`}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={VIDEO_EXTENSIONS.join(',')}
        hidden
        data-testid="file-input"
        onChange={(e) => {
          choose(e.target.files ?? [])
          e.target.value = '' // so choosing the same file again still fires
        }}
      />
      <p id="file-problem" className="field-error" role="alert">{problem}</p>
    </div>
  )
}
