import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type PluginOption } from 'vite'

// https://vite.dev/config/
export default defineConfig(async ({ command, mode }) => {
  // The mock API (frontend/mock) only exists in the dev server. Turn it on with
  // `npm run dev:mock` or `VITE_MOCK_API=1 npm run dev`. The real backend is the default.
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const mock = command === 'serve' && (mode === 'mock' || env.VITE_MOCK_API === '1')

  const plugins: PluginOption[] = [react()]
  if (mock) {
    const { mockApi } = await import('./mock/mockApi.ts')
    plugins.push(mockApi())
  }

  return {
    plugins,
    define: { __MOCK_API__: JSON.stringify(mock) },
    server: {
      // The backend sends no CORS headers, so the browser only talks to this server
      // and Vite forwards API calls to the backend (uvicorn backend.main:app --port 8000).
      // Only "/jobs" is forwarded. Page routes use "/job/:id" so a refresh loads the app.
      proxy: mock ? undefined : { '/jobs': 'http://localhost:8000' },
    },
  }
})
