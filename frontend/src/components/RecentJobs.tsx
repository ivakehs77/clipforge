import { Link } from 'react-router'
import { useRecentJobs, useVerifyRecentJobs } from '../hooks/useRecentJobs.ts'
import { clearRecentJobs, timeAgo, type RecentJob } from '../lib/recentJobs.ts'
import '../styles/recent.css'

function statusPill(job: RecentJob): { label: string; tone: string } {
  switch (job.status) {
    case 'queued': return { label: 'Queued', tone: 'queued' }
    case 'running': return { label: 'Running', tone: 'running' }
    case 'done': return { label: job.clips === 1 ? 'Done · 1 clip' : `Done · ${job.clips} clips`, tone: 'done' }
    case 'failed': return { label: 'Failed', tone: 'failed' }
    case 'gone': return { label: 'No longer on server', tone: 'queued' }
  }
}

/** The jobs this browser started recently. Shows nothing when there are none. */
export default function RecentJobs() {
  const jobs = useRecentJobs()
  useVerifyRecentJobs()
  if (jobs.length === 0) return null

  return (
    <section className="recent" aria-labelledby="recent-title">
      <div className="recent-head">
        <h2 id="recent-title">Recent jobs</h2>
        <button type="button" className="link-button" onClick={clearRecentJobs}>Clear list</button>
      </div>
      <ul className="recent-list">
        {jobs.map((job) => {
          const pill = statusPill(job)
          return (
            <li key={job.id}>
              <Link className="recent-item" to={`/job/${job.id}`}>
                <span className="recent-text">
                  <span className="recent-name">{job.filename}</span>
                  <span className="recent-meta">{job.mode === 'ai' ? 'AI Highlights' : 'Manual Clip'} · {timeAgo(job.createdAt)}</span>
                </span>
                <span className={`pill ${pill.tone}`}>{pill.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
