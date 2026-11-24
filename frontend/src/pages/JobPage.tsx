import { Link, useParams } from 'react-router'

// Placeholder. Progress comes in the progress PR, clip cards in the results PR.
export default function JobPage() {
  const { id } = useParams()
  return (
    <section className="card">
      <h2>Job</h2>
      <p className="sub">Job {id}. The progress and results screens are coming in later PRs.</p>
      <Link to="/" className="btn ghost">Back to upload</Link>
    </section>
  )
}
