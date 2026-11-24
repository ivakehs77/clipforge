import { useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import type { Job } from '../api/types.ts'
import ProgressCard from '../components/ProgressCard.tsx'
import StepList from '../components/StepList.tsx'
import { useJob } from '../hooks/useJob.ts'
import { useNow } from '../hooks/useNow.ts'
import { stepNames, TITLES } from '../lib/steps.ts'
import { formatClock } from '../lib/time.ts'
import { useDraft } from '../state/draft.ts'

function elapsedText(job: Job, now: number): string {
  const end = job.finished_at ? Date.parse(job.finished_at) : now
  return formatClock(Math.max(0, (end - Date.parse(job.created_at)) / 1000))
}

/** /job/:id. Shows progress while the job runs, and later the clips. */
export default function JobPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { draft } = useDraft()
  const { job, notFound, reconnecting, lastError } = useJob(id)
  const finished = job?.status === 'done' || job?.status === 'failed'
  const now = useNow(job !== null && !finished)

  // Coming straight from the upload, we say "Processing upload" until the first answer.
  const justUploaded = (location.state as { justUploaded?: boolean } | null)?.justUploaded === true
  useEffect(() => {
    // Forget it, so a refresh does not show "Processing upload" again.
    if (job && justUploaded) navigate(location.pathname, { replace: true, state: null })
  }, [job, justUploaded, location.pathname, navigate])

  if (notFound) {
    return (
      <section className="card" aria-labelledby="gone-title">
        <h2 id="gone-title">This job no longer exists</h2>
        <p className="sub">The server may have restarted. Jobs are kept in memory, so it forgets them when it does.</p>
        <Link to="/" className="btn">Upload a new video</Link>
      </section>
    )
  }

  const trouble = reconnecting && (
    <p className="notice warn" role="status">
      Having trouble reaching the server{lastError ? ` (${lastError})` : ''}. Still trying…
    </p>
  )

  if (!job) {
    return (
      <ProgressCard
        title={justUploaded ? TITLES[draft.mode] : 'Your job'}
        subtitle={justUploaded ? draft.file?.name : undefined}
        pill={{ label: justUploaded ? 'Processing' : 'Loading', tone: 'running' }}
        percent={justUploaded ? 100 : 0}
        active
        message={justUploaded ? 'Processing upload' : 'Loading your job'}
      >
        {trouble}
      </ProgressCard>
    )
  }

  const names = stepNames(job.mode, job.total_steps)
  const percent = job.status === 'done' ? 100 : (job.step / job.total_steps) * 100
  const steps = <StepList names={names} step={job.step} status={job.status} />
  const common = {
    title: TITLES[job.mode],
    subtitle: job.filename,
    percent,
    elapsed: elapsedText(job, now),
  }

  if (job.status === 'queued') {
    return (
      <ProgressCard {...common} pill={{ label: 'Queued', tone: 'queued' }} active message="Waiting for another video to finish.">
        {steps}
        {trouble}
      </ProgressCard>
    )
  }

  if (job.status === 'running') {
    return (
      <ProgressCard {...common} pill={{ label: 'Running', tone: 'running' }} active message={`Step ${job.step} of ${job.total_steps}: ${job.message}`}>
        {steps}
        {trouble}
      </ProgressCard>
    )
  }

  if (job.status === 'failed') {
    return (
      <ProgressCard {...common} pill={{ label: 'Failed', tone: 'failed' }} active={false} message={job.message}>
        {steps}
        <div className="error-box" role="alert">{job.error ?? 'Something went wrong.'}</div>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={() => navigate('/')}>Back to upload</button>
          <span className="hint">
            {draft.file ? 'Your video and times are kept, so you can fix them and try again.' : 'Your video is not kept after a refresh, so you will need to choose it again.'}
          </span>
        </div>
      </ProgressCard>
    )
  }

  // Done. The clip cards come in the results PR; for now just link to the clips.
  return (
    <ProgressCard {...common} pill={{ label: 'Done', tone: 'done' }} active={false} message={job.message}>
      {steps}
      <ul className="clip-links">
        {job.clips.map((clip) => (
          <li key={clip.number}><a href={clip.url}>Clip {clip.number}</a></li>
        ))}
      </ul>
      <p className="hint">The clip cards come in the next PR.</p>
    </ProgressCard>
  )
}
