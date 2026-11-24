import { useEffect, useState, type ReactNode } from 'react'
import { listJobs } from '../api/client.ts'
import { ConnectionContext, type Connection } from './connection.ts'

const CHECK_EVERY_MS = 15_000

/** Checks now and every 15 seconds whether the backend answers, and again when the window comes back or the network returns. */
export default function ConnectionProvider({ children }: { children: ReactNode }) {
  const [connection, setConnection] = useState<Connection>('checking')

  useEffect(() => {
    let controller = new AbortController()
    const check = () => {
      controller.abort()
      controller = new AbortController()
      const { signal } = controller
      listJobs(signal).then(
        () => setConnection('online'),
        () => { if (!signal.aborted) setConnection('offline') },
      )
    }
    check()
    const timer = setInterval(check, CHECK_EVERY_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      controller.abort()
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return <ConnectionContext.Provider value={connection}>{children}</ConnectionContext.Provider>
}
