import type { MouseEvent } from 'react'
import { Link, Outlet } from 'react-router'
import ConnectionBadge from './ConnectionBadge.tsx'

function BoltIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
    </svg>
  )
}

/** The frame around every page: skip link, header, the page itself, footer. */
export default function Layout() {
  // A plain "#main" link would change the address, so move the focus ourselves.
  const skip = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    document.getElementById('main')?.focus()
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#main" onClick={skip}>Skip to content</a>
      <header className="site-header">
        <Link to="/" className="brand">
          <span className="logo"><BoltIcon size={22} /></span>
          <span>
            <span className="brand-name">ClipForge</span>
            <span className="tagline">AI highlight clips for gameplay videos</span>
          </span>
        </Link>
        <ConnectionBadge />
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">ClipForge · CS 4398 · Texas State</footer>
    </div>
  )
}
