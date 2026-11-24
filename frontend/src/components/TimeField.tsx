import { useId } from 'react'

interface Props {
  label: string
  value: string
  placeholder: string
  /** Shown under the field. Pass null while the user has not finished typing. */
  error: string | null
  disabled?: boolean
  onChange: (value: string) => void
  onBlur: () => void
  onEnter: () => void
}

/** One time box, like "4:00", with its message right under it. */
export default function TimeField({ label, value, placeholder, error, disabled, onChange, onBlur, onEnter }: Props) {
  const errorId = useId()
  return (
    <div className="time-field">
      <label>
        {label}
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error !== null}
          aria-describedby={errorId}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => { if (e.key === 'Enter') onEnter() }}
        />
      </label>
      <p id={errorId} className="field-error" role="alert">{error}</p>
    </div>
  )
}
