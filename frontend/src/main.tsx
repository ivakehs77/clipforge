import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import ConnectionProvider from './state/ConnectionProvider.tsx'
import DraftProvider from './state/DraftProvider.tsx'
import './styles/index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ConnectionProvider>
        <DraftProvider>
          <App />
        </DraftProvider>
      </ConnectionProvider>
    </BrowserRouter>
  </StrictMode>,
)
