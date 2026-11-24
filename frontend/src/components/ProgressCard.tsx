import { useEffect, useRef, type ReactNode } from 'react'
import '../styles/progress.css'

export type PillTone = 'running' | 'queued' | 'done' | 'failed'

interface Props {
  title: string
  subtitle?: string
  pill: { label: string; tone: PillTone }
  /** 0 to 100 */
  percent: number
  /** Show the moving stripes on the bar. */
  active: boolean
  message: string
  /** Text on the right of the message, like "1:23". */
  elapsed?: string
  /** The step list, error box, and buttons. */
  children?: ReactNode
}

/** The card used for every waiting screen: uploading, processing, queued, running, failed. */
export default function ProgressCard({ title, subtitle, pill, percent, active, message, elapsed, children }: Props) {
  const rounded = Math.round(percent)
  // Move keyboard focus to the heading when this card appears, so screen reader and
  // keyboard users land on it after pressing Start.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <section className="card" aria-labelledby="progress-title">
      <div className="top">
        <div>
          <h2 id="progress-title" ref={heading} tabIndex={-1}>{title}</h2>
          {subtitle && <p className="sub">{subtitle}</p>}
        </div>
        <span className={`pill ${pill.tone}`}>{pill.label}</span>
      </div>
      <div
        className={`bar${active ? ' active' : ''}`}
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
      >
        <div style={{ width: `${rounded}%` }} />
      </div>
      <div className="status-line">
        <span className="status-message" aria-live="polite">{message}</span>
        {elapsed && <span className="elapsed">{elapsed}</span>}
      </div>
      {children}
    </section>
  )
}
