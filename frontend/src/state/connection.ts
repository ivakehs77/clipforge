import { createContext, useContext } from 'react'

export type Connection = 'checking' | 'online' | 'offline'

/** Whether the backend answers. Provided by <ConnectionProvider>. */
export const ConnectionContext = createContext<Connection>('checking')

export function useConnection(): Connection {
  return useContext(ConnectionContext)
}
