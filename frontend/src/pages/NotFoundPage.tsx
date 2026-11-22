import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <section className="card">
      <h2>Page not found</h2>
      <p className="sub">There is nothing at this address.</p>
      <Link to="/" className="btn ghost">Back to upload</Link>
    </section>
  )
}
