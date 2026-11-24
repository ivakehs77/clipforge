import { Link } from 'react-router'
import { useDocumentTitle } from '../hooks/useDocumentTitle.ts'

export default function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <section className="card">
      <h2>Page not found</h2>
      <p className="sub">There is nothing at this address.</p>
      <Link to="/" className="btn ghost">Back to upload</Link>
    </section>
  )
}
