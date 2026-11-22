import { useEffect, useState } from 'react'
import { listJobs } from '../api/client.ts'

type Connection = 'checking' | 'online' | 'offline'

const LABELS: Record<Connection, string> = {
  checking: 'Checking server',
  online: 'Server online',
  offline: 'Server offline',
}

const CHECK_EVERY_MS = 15_000

/** Small dot in the header that shows whether the backend answers. */
export default function ConnectionBadge() {
  const [connection, setConnection] = useState<Connection>('checking')

  useEffect(() => {
    const controller = new AbortController()
    const check = () => {
      listJobs(controller.signal).then(
        () => setConnection('online'),
        (e: unknown) => {
          if (!controller.signal.aborted) setConnection('offline')
          else if (!(e instanceof DOMException)) console.error(e)
        },
      )
    }
    check()
    const timer = setInterval(check, CHECK_EVERY_MS)
    return () => {
      clearInterval(timer)
      controller.abort()
    }
  }, [])

  return (
    <span className="connection" data-state={connection} role="status">
      <span className="connection-dot" aria-hidden="true" />
      {LABELS[connection]}
      {__MOCK_API__ && <span className="connection-mock">mock API</span>}
    </span>
  )
}
