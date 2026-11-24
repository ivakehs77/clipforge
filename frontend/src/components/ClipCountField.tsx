import type { CSSProperties } from 'react'

const MIN = 1
const MAX = 10

interface Props {
  value: number
  onChange: (value: number) => void
  disabled?: boolean
}

/** How many clips the AI should make, 1 to 10. */
export default function ClipCountField({ value, onChange, disabled }: Props) {
  const fill = `${((value - MIN) / (MAX - MIN)) * 100}%`
  return (
    <div className="count">
      <label htmlFor="num-clips">
        How many clips <output htmlFor="num-clips">{value}</output>
      </label>
      <input
        id="num-clips"
        type="range"
        min={MIN}
        max={MAX}
        value={value}
        disabled={disabled}
        style={{ '--fill': fill } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
