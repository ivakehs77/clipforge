import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Mode } from '../api/types.ts'
import ClipCountField from '../components/ClipCountField.tsx'
import FileDrop from '../components/FileDrop.tsx'
import ModeTabs from '../components/ModeTabs.tsx'
import ProgressCard from '../components/ProgressCard.tsx'
import RecentJobs from '../components/RecentJobs.tsx'
import { panelId, tabId } from '../components/modePanel.ts'
import TimeField from '../components/TimeField.tsx'
import { useDocumentTitle } from '../hooks/useDocumentTitle.ts'
import { useUploadJob } from '../hooks/useUploadJob.ts'
import { useVideoLength } from '../hooks/useVideoLength.ts'
import { buildJobForm, isLikelyVideoLink } from '../lib/buildJobForm.ts'
import LinkField from '../components/LinkField.tsx'
import RotatingWord from '../components/RotatingWord.tsx'
import { checkRange } from '../lib/clipRange.ts'
import { rememberJob } from '../lib/recentJobs.ts'
import { TITLES } from '../lib/steps.ts'
import { formatFileSize } from '../lib/time.ts'
import { useConnection } from '../state/connection.ts'
import { useDraft } from '../state/draft.ts'
import '../styles/upload.css'

const COPY: Record<Mode, { sub: string; button: string }> = {
  ai: {
    sub: 'The model listens for the loudest, most hyped moments and cuts them into captioned clips.',
    button: 'Find highlights',
  },
  manual: {
    sub: 'Type a start and end time to get exactly that part of the video, with word by word captions.',
    button: 'Make clip',
  },
}

/** Stops the browser from opening a video that is dropped next to the drop area. */
function useIgnoreStrayDrops() {
  useEffect(() => {
    const stop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => {
      window.removeEventListener('dragover', stop)
      window.removeEventListener('drop', stop)
    }
  }, [])
}

export default function UploadPage() {
  const { draft, update } = useDraft()
  const navigate = useNavigate()
  const upload = useUploadJob()
  const connection = useConnection()
  const length = useVideoLength(draft.file)
  const [touched, setTouched] = useState({ start: false, end: false })
  useIgnoreStrayDrops()

  const manual = draft.mode === 'manual'
  const range = checkRange(draft.start, draft.end, length.state === 'known' ? length.seconds : null)
  const busy = upload.state.phase === 'uploading' || upload.state.phase === 'processing'

  const link = draft.file ? '' : draft.url.trim()
  let blocker: string | null = null
  if (!draft.file && !link) blocker = 'Choose a video or paste a link to continue.'
  else if (link && !isLikelyVideoLink(link)) blocker = 'Paste a full video link to continue.'
  else if (manual && !range.valid) blocker = 'Enter a valid start and end time to continue.'
  const canStart = blocker === null && !busy

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (manual) setTouched({ start: true, end: true })
    if (!canStart) return
    const job = await upload.start(buildJobForm(draft))
    if (job) {
      rememberJob(job)
      navigate(`/job/${job.id}`, { state: { justUploaded: true } })
    }
  }

  useDocumentTitle(link && busy ? 'Checking the link' : upload.state.phase === 'uploading' ? `Uploading ${upload.state.percent}%` : busy ? 'Processing upload' : null)

  // Closing the tab during an upload would lose it, so ask first.
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  if (busy && link) {
    return (
      <ProgressCard
        title={TITLES[draft.mode]}
        subtitle={link}
        pill={{ label: 'Checking', tone: 'running' }}
        percent={5}
        active
        message="Checking the link: the server is looking the video up"
      >
        <div className="actions">
          <button type="button" className="btn ghost" onClick={upload.cancel}>Cancel</button>
        </div>
      </ProgressCard>
    )
  }

  if (busy && draft.file) {
    const uploading = upload.state.phase === 'uploading'
    const percent = upload.state.phase === 'uploading' ? upload.state.percent : 100
    return (
      <ProgressCard
        title={TITLES[draft.mode]}
        subtitle={draft.file.name}
        pill={{ label: uploading ? 'Uploading' : 'Processing', tone: 'running' }}
        percent={percent}
        active
        message={uploading ? `Uploading ${percent}% of ${formatFileSize(draft.file.size)}` : 'Processing upload: the server is saving and checking your video'}
      >
        <div className="actions">
          <button type="button" className="btn ghost" onClick={upload.cancel}>Cancel upload</button>
        </div>
      </ProgressCard>
    )
  }

  return (
    <>
    <section className="hero" aria-labelledby="hero-title">
      <p className="eyebrow"><span className="rec" aria-hidden="true" />ClipForge for <RotatingWord /></p>
      <h1 id="hero-title">Turn hours of gameplay into <em>clips worth posting.</em></h1>
      <p>Drop in a long video. ClipForge finds the moments viewers rewatch, cuts them into short clips, and adds captions. Or cut an exact part yourself.</p>
      <ul className="hero-facts">
        <li>Trained on 10,300 moments from 103 GTA videos</li>
        <li>YouTube Most Replayed data</li>
        <li>Word by word captions</li>
      </ul>
    </section>
    <form className="card" onSubmit={submit} noValidate>
      <ModeTabs mode={draft.mode} onChange={(mode) => { update({ mode }); upload.reset() }} disabled={busy} />

      <div role="tabpanel" id={panelId} aria-labelledby={tabId(draft.mode)}>
        <h2>Upload a video</h2>
        <p className="sub">{COPY[draft.mode].sub}</p>

        <FileDrop file={draft.file} length={length} disabled={busy} onFile={(file) => { update({ file, url: '' }); upload.reset() }} />
        {manual && draft.file && length.state === 'unknown' && (
          <p className="note">This browser cannot read the length of this video, so the server checks your times instead.</p>
        )}
        <LinkField
          value={draft.url}
          disabled={busy}
          onChange={(url) => { update(url.trim() ? { url, file: null } : { url }); upload.reset() }}
        />
        {manual && link && (
          <p className="note">The server checks your times against the video's length when you start.</p>
        )}

        <div className="options">
          {manual ? (
            <div className="times">
              <div className="times-row">
                <TimeField
                  label="Start"
                  placeholder="4:00"
                  value={draft.start}
                  error={touched.start ? range.startError : null}
                  disabled={busy}
                  onChange={(start) => update({ start })}
                  onBlur={() => setTouched((t) => ({ ...t, start: true }))}
                  onEnter={() => setTouched({ start: true, end: true })}
                />
                <span className="to" aria-hidden="true">to</span>
                <TimeField
                  label="End"
                  placeholder="7:00"
                  value={draft.end}
                  error={touched.end ? range.endError : null}
                  disabled={busy}
                  onChange={(end) => update({ end })}
                  onBlur={() => setTouched((t) => ({ ...t, end: true }))}
                  onEnter={() => setTouched({ start: true, end: true })}
                />
              </div>
              <p className="hint">Use minutes:seconds or hours:minutes:seconds, like 4:00, 04:00, or 1:04:00.</p>
            </div>
          ) : (
            <ClipCountField value={draft.numClips} disabled={busy} onChange={(numClips) => update({ numClips })} />
          )}

          <button type="submit" className="btn start" disabled={!canStart}>{COPY[draft.mode].button}</button>
        </div>

        {blocker && !busy && <p className="hint">{blocker}</p>}
        {upload.state.phase === 'error' && (
          <div className="error-box" role="alert">{upload.state.message}</div>
        )}
        {connection === 'offline' && upload.state.phase !== 'error' && (
          <p className="notice warn" role="status">The server is not answering, so an upload will not work yet. It is checked again every few seconds.</p>
        )}
      </div>
    </form>
    <RecentJobs />
    </>
  )
}
