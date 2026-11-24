import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import type { Job } from '../api/types.ts'
import { clipRange } from '../lib/clips.ts'
import { formatClock } from '../lib/time.ts'
import { useDraft } from '../state/draft.ts'
import ClipCard from './ClipCard.tsx'
import '../styles/results.css'

/** What a finished job looks like: one card per clip, and a button to clip another video. */
export default function ResultsView({ job }: { job: Job }) {
  const navigate = useNavigate()
  const { clearFile } = useDraft()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  const count = job.clips.length
  const manual = job.mode === 'manual'
  // With 2 or more scored clips, mark the one the model rates highest.
  const scored = job.clips.filter((c) => c.score !== null)
  const topNumber = scored.length > 1 ? scored.reduce((best, c) => ((c.score ?? 0) > (best.score ?? 0) ? c : best)).number : null
  const took = job.finished_at ? formatClock(Math.max(0, (Date.parse(job.finished_at) - Date.parse(job.created_at)) / 1000)) : null

  let sub: string
  if (count === 0) sub = `from ${job.filename}`
  else if (manual) sub = `${clipRange(job.clips[0])} from ${job.filename}`
  else sub = `${count} clip${count === 1 ? '' : 's'} from ${job.filename}`
  if (took) sub += ` · took ${took}`

  const anotherVideo = () => {
    clearFile() // a new video, so forget the old file and times
    navigate('/')
  }

  return (
    <section aria-labelledby="results-title">
      <div className="results-head">
        <div>
          <h2 id="results-title" ref={heading} tabIndex={-1}>
            {count === 0 ? 'No clips were made' : manual ? 'Your clip is ready' : 'Your clips are ready'}
          </h2>
          <p className="sub results-sub">{sub}</p>
        </div>
        <button type="button" className="btn ghost" onClick={anotherVideo}>Clip another video</button>
      </div>

      {!manual && count > 0 && count < job.num_clips && (
        <p className="notice">The model found {count} clip{count === 1 ? '' : 's'} in this video, not the {job.num_clips} you asked for. A short video has fewer moments to pick from.</p>
      )}

      {count === 0 ? (
        <div className="card">
          <p className="sub">The job finished but there are no clips to show. Try another video.</p>
        </div>
      ) : (
        <div className="grid">
          {job.clips.map((clip) => <ClipCard key={clip.number} job={job} clip={clip} top={clip.number === topNumber} />)}
        </div>
      )}
    </section>
  )
}
