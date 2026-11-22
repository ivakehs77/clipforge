import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import DraftProvider from './state/DraftProvider.tsx'
import './styles/index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <DraftProvider>
        <App />
      </DraftProvider>
    </BrowserRouter>
  </StrictMode>,
)
