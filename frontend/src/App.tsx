import { Route, Routes } from 'react-router'
import Layout from './components/Layout.tsx'
import JobPage from './pages/JobPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import UploadPage from './pages/UploadPage.tsx'

// "/" is the upload screen, "/job/:id" shows a job (progress, then results).
// The page route is "/job/:id" and not "/jobs/:id" on purpose: the dev server
// forwards everything under "/jobs" to the backend, so a refresh on a job page
// has to be a different path.
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<UploadPage />} />
        <Route path="job/:id" element={<JobPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
