import { useConnection, type Connection } from '../state/connection.ts'

const LABELS: Record<Connection, string> = {
  checking: 'Checking server',
  online: 'Server online',
  offline: 'Server offline',
}

/** Small dot in the header that shows whether the backend answers. */
export default function ConnectionBadge() {
  const connection = useConnection()
  return (
    <span className="connection" data-state={connection} role="status">
      <span className="connection-dot" aria-hidden="true" />
      {LABELS[connection]}
      {__MOCK_API__ && <span className="connection-mock">mock API</span>}
    </span>
  )
}
