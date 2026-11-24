import { useState } from 'react'
import { isLikelyVideoLink } from '../lib/buildJobForm.ts'

interface Props {
  value: string
  onChange: (url: string) => void
  disabled?: boolean
}

/** "Or paste a video link": the server downloads the video instead of the user uploading it. */
export default function LinkField({ value, onChange, disabled }: Props) {
  const [touched, setTouched] = useState(false)
  const error = touched && value.trim() !== '' && !isLikelyVideoLink(value)
    ? 'Paste a full link that starts with https://, like a YouTube or Twitch video.'
    : null

  return (
    <div className="link-field">
      <div className="or" aria-hidden="true"><span>or paste a link</span></div>
      <label>
        <span className="visually-hidden">Video link</span>
        <span className="link-input">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
          </svg>
          <input
            type="url"
            inputMode="url"
            placeholder="https://www.youtube.com/watch?v=..."
            autoComplete="off"
            spellCheck={false}
            value={value}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby="link-help"
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setTouched(true)}
          />
        </span>
      </label>
      <p id="link-help" className={error ? 'field-error' : 'link-help'} role={error ? 'alert' : undefined}>
        {error ?? 'YouTube, Twitch, and most video sites. Only clip videos you own or have permission to use.'}
      </p>
    </div>
  )
}
