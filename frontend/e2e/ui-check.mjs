// Runs the browser checks in e2e/scenarios against the dev server.
//
//   npm run check:ui                              mock API, needs no backend (run `npm run mock:sample` once first)
//   npm run check:ui -- --real --video ../x.mp4   real backend on port 8000 and a real video
//   npm run check:ui -- --only manual             only scenarios whose name has "manual"
//   npm run check:ui -- --real --only restart --job-id <id>   after restarting the backend, check that an old job is gone
//
// Exit code 0 means every scenario passed and nothing bad showed up in the console.

import { readdirSync } from 'node:fs'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launchBrowser, newPage, startApp } from './harness.mjs'

const args = process.argv.slice(2)
const real = args.includes('--real')
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const only = option('--only')
const video = option('--video')
const jobId = option('--job-id')

if (real && !video) {
  console.error('--real needs a real video: npm run check:ui -- --real --video path/to/video.mp4')
  process.exit(2)
}
if (!real && !existsSync(fileURLToPath(new URL('../mock/sample.mp4', import.meta.url)))) {
  console.error('mock/sample.mp4 is missing. Run `npm run mock:sample` first.')
  process.exit(2)
}

const scenarioDir = new URL('./scenarios/', import.meta.url)
const scenarios = []
for (const file of readdirSync(scenarioDir).filter((f) => f.endsWith('.mjs')).sort()) {
  const mod = await import(new URL(file, scenarioDir))
  scenarios.push(...mod.scenarios)
}
const selected = scenarios.filter((s) => (real ? s.real : !s.real) && (!only || s.name.includes(only)))

const app = await startApp({ real })
const browser = await launchBrowser()
let failed = 0

console.log(`${real ? 'Real backend' : 'Mock API'}: ${selected.length} scenarios at ${app.url}\n`)
for (const scenario of selected) {
  // Every mock scenario starts with an empty mock (like a freshly started backend).
  if (!real) await fetch(`${app.url}/jobs/__restart`, { method: 'POST' })
  const { page, context, problems, stats } = await newPage(browser, app, { viewport: scenario.viewport })
  try {
    await scenario.run({ page, app, stats, video, jobId })
    if (problems.length) throw new Error(`the browser reported problems:\n    ${problems.join('\n    ')}`)
    console.log(`  PASS  ${scenario.name}${stats.expected4xx ? `  (${stats.expected4xx} expected 4xx)` : ''}`)
  } catch (e) {
    failed++
    console.log(`  FAIL  ${scenario.name}\n    ${String(e.message ?? e).split('\n').join('\n    ')}`)
    if (problems.length && !String(e.message).includes('browser reported')) console.log(`    also reported:\n    ${problems.join('\n    ')}`)
  } finally {
    await context.close()
  }
}

await browser.close()
await app.close()
if (app.serverLog.length) {
  failed++
  console.log(`\n  FAIL  dev server printed warnings or errors:\n    ${app.serverLog.join('\n    ')}`)
}
console.log(failed ? `\n${failed} failed` : '\nAll passed, no console errors, warnings, or failed requests.')
process.exit(failed ? 1 : 0)
