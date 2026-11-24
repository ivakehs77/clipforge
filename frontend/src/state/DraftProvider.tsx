import { useMemo, useState, type ReactNode } from 'react'
import { DraftContext, EMPTY_DRAFT, type Draft, type DraftApi } from './draft.ts'

export default function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)

  const api = useMemo<DraftApi>(() => ({
    draft,
    update: (patch) => setDraft((d) => ({ ...d, ...patch })),
    clearFile: () => setDraft((d) => ({ ...d, file: null, url: '', start: '', end: '' })),
  }), [draft])

  return <DraftContext.Provider value={api}>{children}</DraftContext.Provider>
}
