import { useEffect } from 'react'

const NAME = 'ClipForge'

/** Sets the browser tab title, like "42% · Making your clip · ClipForge". Handy when the tab is in the background. */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    document.title = title ? `${title} · ${NAME}` : NAME
    return () => { document.title = NAME }
  }, [title])
}
