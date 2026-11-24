# 10 React setup and the API client

**MVC part:** View. **Became:** `frontend/` (Vite, React, TypeScript), `frontend/src/api/client.ts`, `frontend/src/api/types.ts`, `frontend/mock/mockApi.ts`. **Owner:** Krish.

## Context
`CLAUDE.md`, `CONTRIBUTING.md`, `docs/api.md`, `docs/frontend-brief.md`. These four files were the whole hand off to Krish's agent.

## Stage 1, plan (no code)
```text
You are a senior frontend architect. Plan the React app for ClipForge from docs/api.md and
docs/frontend-brief.md. Output the folder layout and, for the API layer, only the function
signatures and TypeScript types with one line comments. No component code yet.
```

Plan we used:
```text
src/api/types.ts    Mode, JobStatus, Clip, Job (match docs/api.md field by field)
src/api/client.ts
  getJob(id, signal) -> Promise<Job>        "GET /jobs/{id}. 404 means unknown."
  listJobs(signal) -> Promise<Job[]>        "GET /jobs."
  createJob(form, onProgress) -> UploadHandle  "POST /jobs with XMLHttpRequest for upload percent."
  class ApiError(status, message)          "A message that is safe to show the user."
src/pages/ (UploadPage, JobPage, NotFoundPage)   src/components/   src/hooks/   src/lib/   src/state/
mock/mockApi.ts     a fake backend for development without Python
```

## Stage 2, implement
```text
Create the project in frontend/ with Vite, React, and TypeScript, and implement the API layer.
The backend sends no CORS headers, so proxy /jobs to port 8000 in vite.config.ts. Page routes
use /job/:id (not /jobs/:id), so a refresh loads the app instead of API JSON. Don't change
anything outside frontend/ except the readme.
```

## Verify
* `npm run typecheck`, `npm run lint`, and `npm run build` pass.
* `npm run dev` on port 5173 shows "Server online" when the backend runs.

## From the real session
Krish started his own Claude Code session with the prompt at the bottom of `docs/frontend-brief.md` ("Read CLAUDE.md, CONTRIBUTING.md, docs/api.md, and docs/frontend-brief.md. I'm Krish and I own the React frontend in frontend/. Start with PR 1 from the PR plan..."). That became PR #10. Avi's session reviewed it:

> "i have opened the github tab can you go ahead and do want need to be done" (the review of PRs #10 to #14: typecheck, lint, build, and 35 browser checks per PR, then a real job through the app)
