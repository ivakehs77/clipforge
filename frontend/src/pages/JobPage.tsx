import { useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import type { Job } from '../api/types.ts'
import ProgressCard from '../components/ProgressCard.tsx'
import ResultsView from '../components/ResultsView.tsx'
import StepList from '../components/StepList.tsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.ts'
import { useJob } from '../hooks/useJob.ts'
import { useNow } from '../hooks/useNow.ts'
import { markJobGone, rememberJob } from '../lib/recentJobs.ts'
import { stepNames, TITLES } from '../lib/steps.ts'
import { formatClock } from '../lib/time.ts'
import { useDraft } from '../state/draft.ts'

function titleFor(job: Job | null, notFound: boolean): string | null {
  if (notFound) return 'Job not found'
  if (!job) return null
  if (job.status === 'queued') return 'Queued'
  if (job.status === 'failed') return 'Failed'
  if (job.status === 'done') return job.clips.length === 1 ? 'Clip ready' : 'Clips ready'
  return `${Math.round((job.step / job.total_steps) * 100)}% · ${TITLES[job.mode]}`
}

function elapsedText(job: Job, now: number): string {
  const end = job.finished_at ? Date.parse(job.finished_at) : now
  return formatClock(Math.max(0, (end - Date.parse(job.created_at)) / 1000))
}

/** /job/:id. Shows progress while the job runs, and later the clips. */
export default function JobPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { draft, clearFile } = useDraft()
  const { job, notFound, reconnecting, lastError } = useJob(id)
  const finished = job?.status === 'done' || job?.status === 'failed'
  useDocumentTitle(titleFor(job, notFound))

  // Keep the recent jobs list up to date with what we see here.
  useEffect(() => { if (job) rememberJob(job) }, [job])
  useEffect(() => { if (notFound) markJobGone(id) }, [notFound, id])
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

  const anotherVideo = (
    <div className="actions">
      <button type="button" className="btn ghost" onClick={() => { clearFile(); navigate('/') }}>Upload another video</button>
      <span className="hint">This one keeps running. The next video waits in line, and this job stays in Recent jobs.</span>
    </div>
  )

  const names = stepNames(job.mode, job.total_steps, job.source)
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
        {anotherVideo}
      </ProgressCard>
    )
  }

  if (job.status === 'running') {
    return (
      <ProgressCard {...common} pill={{ label: 'Running', tone: 'running' }} active message={`Step ${job.step} of ${job.total_steps}: ${job.message}`}>
        {steps}
        {trouble}
        {anotherVideo}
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

  return <ResultsView job={job} />
}
