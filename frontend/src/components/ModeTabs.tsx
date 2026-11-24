import type { KeyboardEvent } from 'react'
import type { Mode } from '../api/types.ts'
import { panelId, tabId } from './modePanel.ts'

const TABS: { mode: Mode; label: string }[] = [
  { mode: 'ai', label: 'AI Highlights' },
  { mode: 'manual', label: 'Manual Clip' },
]

interface Props {
  mode: Mode
  onChange: (mode: Mode) => void
  disabled?: boolean
}

/** Two tabs: let the AI pick clips, or cut an exact time range. Arrow keys move between them. */
export default function ModeTabs({ mode, onChange, disabled }: Props) {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const current = TABS.findIndex((t) => t.mode === mode)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (current + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    onChange(TABS[next].mode)
    document.getElementById(tabId(TABS[next].mode))?.focus()
  }

  return (
    <div className="tabs" role="tablist" aria-label="Clipping mode">
      {TABS.map((tab) => (
        <button
          key={tab.mode}
          type="button"
          role="tab"
          id={tabId(tab.mode)}
          className="tab"
          aria-selected={tab.mode === mode}
          aria-controls={panelId}
          tabIndex={tab.mode === mode ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(tab.mode)}
          onKeyDown={onKeyDown}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
