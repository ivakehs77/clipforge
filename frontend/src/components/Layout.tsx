import type { MouseEvent } from 'react'
import { Link, Outlet } from 'react-router'
import ConnectionBadge from './ConnectionBadge.tsx'

/** A clip between in and out marks, like on an editing timeline. */
function ClipMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="1.75" y="3.75" width="20.5" height="16.5" rx="4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7.5 8H6v8h1.5M16.5 8H18v8h-1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.5 9.3v5.4l4.3-2.7z" fill="#e0a245" />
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
          <span className="logo"><ClipMark size={28} /></span>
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
