# 12 The job page and results

**MVC part:** View. **Became:** `pages/JobPage.tsx`, `hooks/useJob.ts`, `components/ProgressCard.tsx`, `StepList.tsx`, `ResultsView.tsx`, `ClipCard.tsx`, `lib/steps.ts`, `state/ConnectionProvider.tsx`.

## Context
`docs/frontend-brief.md` ("2. Progress", "3. Results"), `docs/api.md` (`GET /jobs/{id}`, the steps table), `docs/uml/statecharts.md` (statechart 2).

## Stage 1, plan (no code)
```text
You are a senior frontend architect. Plan the page at /job/<id>: it follows a job until it is
done or failed, then shows the clips. Plan for a server restart (404) and for losing the
connection. Components and hooks with signatures and one line comments only.
```

Plan we used:
```text
useJob(id) -> {job, notFound, reconnecting, lastError}
    "Ask once a second, one request at a time; stop when done, failed, or 404.
     After 3 failed requests in a row, report trouble and ask every 2 s."
stepNames(mode, totalSteps, source) -> string[]   "6 AI steps, 3 manual, plus Downloading for a link."
ProgressCard({title, subtitle, pill, percent, active, message, elapsed})
StepList({names, step, status})      "Done steps checked, the failed one marked."
ResultsView({job})                   "One card per clip, a Top pick badge on the best score."
ClipCard({job, clip, top})           "Player, time range, score, quote, Download."
ConnectionProvider                   "Server online or offline badge, checked every 15 s."
```

## Stage 2, implement
```text
Implement them. Put the job id in the address, so a refresh or a shared link opens the same
job. Queued says it waits for another video. Failed shows the server's error and a way back
that keeps the file. 404 says the job no longer exists and offers a new upload. Use the
server's clip URL for the player and the Download link (the server names the file).
```

## Verify
* `npm run check:ui`: the AI and manual job checks, "server restart: a refresh, and a job that is being followed, both say the job no longer exists", "losing the server while following a job: shows trouble, then recovers by itself", and "AI results: 3 cards, each with a working player, time range, score, and Download".
* By hand with the real backend: a refresh on `/job/<id>` brings the results back.

## From the real session
> "Yes, merge all five" (after the review of Krish's PRs #10 to #14)

> "Merge and continue" (PR #19: the quote on each clip card and the Top pick badge)
