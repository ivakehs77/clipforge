// A small browser check for the frontend, built on playwright-core and the Chrome
// that is already installed (nothing is downloaded).
//
// It starts the Vite dev server itself, drives the app in a headless Chrome, and
// FAILS if anything looks wrong that a person would only see in the browser
// console: uncaught errors, console errors and warnings (this includes React
// warnings, because the dev build is used), failed requests, or warnings and
// errors printed by the dev server.
//
// Expected 4xx answers (like a 404 for an unknown job) are not counted, because
// Chrome logs every failed HTTP status as a console error.

import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const EXPECTED_HTTP_ERROR = /Failed to load resource: the server responded with a status of 4\d\d/

/** Starts the dev server. With `real` it uses the proxy to the backend on port 8000, otherwise the mock API. */
export async function startApp({ real }) {
  const serverLog = []
  const customLogger = {
    hasWarned: false,
    info() {},
    warn(msg) { serverLog.push(`warn: ${msg}`) },
    warnOnce(msg) { serverLog.push(`warn: ${msg}`) },
    error(msg) { serverLog.push(`error: ${msg}`) },
    clearScreen() {},
    hasErrorLogged() { return false },
  }
  const server = await createServer({
    mode: real ? 'development' : 'mock',
    customLogger,
    server: { port: 5199, strictPort: false },
    logLevel: 'warn',
  })
  await server.listen()
  const url = server.resolvedUrls.local[0].replace(/\/$/, '')
  return { url, serverLog, close: () => server.close() }
}

export async function launchBrowser() {
  return chromium.launch({ channel: 'chrome', headless: true })
}

/**
 * A fresh page (its own storage and cookies) that records everything that would show up as a problem.
 * `problems` is a list of strings. `expected4xx` counts the ignored HTTP error statuses.
 */
export async function newPage(browser, app, { viewport = { width: 1280, height: 800 } } = {}) {
  const context = await browser.newContext({ viewport, baseURL: app.url })
  const page = await context.newPage()
  const problems = []
  // A scenario that breaks the network on purpose sets allowNetworkErrors = true.
  const stats = { expected4xx: 0, uploads: [], allowNetworkErrors: false }

  page.on('pageerror', (e) => problems.push(`uncaught error: ${e.message}`))
  page.on('console', (msg) => {
    const type = msg.type()
    if (type !== 'error' && type !== 'warning') return
    const text = msg.text()
    if (EXPECTED_HTTP_ERROR.test(text)) {
      stats.expected4xx++
      return
    }
    if (stats.allowNetworkErrors && /net::ERR_/.test(text)) return
    problems.push(`console.${type}: ${text}`)
  })
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? 'unknown'
    if (reason.includes('ERR_ABORTED')) return // the page cancelled it on purpose (video range requests, polling stopped)
    if (stats.allowNetworkErrors) return
    problems.push(`request failed: ${req.method()} ${req.url()} (${reason})`)
  })
  page.on('request', (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/jobs') stats.uploads.push(req)
  })

  return { page, context, problems, stats }
}
