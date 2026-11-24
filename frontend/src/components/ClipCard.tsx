import { useState } from 'react'
import type { Clip, Job } from '../api/types.ts'
import { clipRange, scoreText } from '../lib/clips.ts'

interface Props {
  job: Job
  clip: Clip
  /** The clip the model rates highest in this job. */
  top?: boolean
}

/** One finished clip: a player, where it is in the original video, the score (AI mode), what is said, and a Download button. */
export default function ClipCard({ job, clip, top }: Props) {
  const [broken, setBroken] = useState(false)
  const range = clipRange(clip)
  const title = job.mode === 'manual' ? 'Manual clip' : `Clip ${clip.number}`

  return (
    <article className="clip">
      <div className="clip-player">
        <video
          src={clip.url}
          controls
          preload="metadata"
          playsInline
          aria-label={`${title}, ${range}`}
          onError={() => setBroken(true)}
        />
        {top && <span className="top-pick">Top pick</span>}
        {broken && (
          <p className="clip-broken" role="alert">
            This clip could not be loaded. The server may have restarted, or the file is gone.
          </p>
        )}
      </div>
      <div className="info">
        <div className="meta">
          <div>
            <h3>{title}</h3>
            <div className="time">{range}</div>
          </div>
          {clip.score !== null && (
            <span className="score" aria-label={`Model score ${scoreText(clip.score)}`}>score {scoreText(clip.score)}</span>
          )}
        </div>
        {clip.text ? <p className="quote">“{clip.text}”</p> : clip.text === '' ? <p className="quote empty">No speech in this clip</p> : null}
        <a className="btn download" href={clip.url} download>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v12M7 11l5 5 5-5" /><path d="M5 20h14" />
          </svg>
          Download
          <span className="visually-hidden"> {title}</span>
        </a>
      </div>
    </article>
  )
}
