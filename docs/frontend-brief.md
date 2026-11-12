# Frontend brief (owner: Krish)

Build the real ClipForge web app in `frontend/`. It replaces the quick demo page in `backend/static/index.html`, which already shows the whole flow working. Open http://localhost:8000 while the backend runs to try it, and use it as the reference for behavior, not for code.

## What the app does

A gamer uploads a long gameplay video and gets short captioned clips back, in one of two ways:

* **AI Highlights:** pick how many clips (1 to 10) and the model finds the best moments.
* **Manual Clip:** type a start and end time (like 4:00 to 7:00) and get exactly that part.

Both kinds of clips get short word by word captions burned in.

## Tech choices

* React with Vite, in `frontend/`. TypeScript is recommended, because `docs/api.md` maps directly to types.
* Styling is your call (Tailwind CSS is a good fit). Dark theme by default, since this is a gaming product.
* No backend changes in your PRs. If you need something new from the API, tell Avi or open an issue.

## Talking to the backend

Read `docs/api.md` first. It has every endpoint with real example responses.

In development, run both servers:
```
uvicorn backend.main:app --port 8000      (from the project root, with the venv active)
npm run dev                               (from frontend/, usually on port 5173)
```

The backend sends no CORS headers, so use a Vite proxy. The browser then only talks to port 5173, and Vite forwards API calls:
```ts
// frontend/vite.config.ts
server: {
  proxy: { "/jobs": "http://localhost:8000" },
}
```
With that, `fetch("/jobs/...")` and clip URLs like `/jobs/<id>/clips/1` work as they are.

## Screens

### 1. Upload
* Two clear tabs or a toggle: **AI Highlights** and **Manual Clip**
* Drag and drop area plus a file picker. Accept `.mp4`, `.mov`, `.mkv`, `.webm`, and show the file name, size, and length (read the length with a hidden `<video>` element from the chosen file).
* AI tab: how many clips, 1 to 10, default 3.
* Manual tab: start and end boxes. Accept `4:00`, `04:00`, and `1:04:00`. Check the format, that the end is after the start, and that the end is not past the video length, **before** uploading, and show a clear message next to the field.
* Start button, disabled until a valid file (and valid times) are chosen.

### 2. Progress
* Upload percent while the file uploads (use `XMLHttpRequest` or axios, because `fetch` cannot report upload progress).
* Then poll `GET /jobs/{id}` about once a second: show the step list for the mode (6 steps for AI, 3 for manual), a progress bar from `step / total_steps`, the backend's `message`, and the elapsed time.
* `queued`: say it is waiting for another video to finish.
* `failed`: show `error` and a button back to the upload screen that **keeps** the chosen file and times, so the user can fix them.
* Put the job ID in the URL (for example `/jobs/:id`), so a refresh or a shared link opens the same job. If the job returns 404 (the server restarted), say so and offer a new upload.

### 3. Results
* One card per clip: a `<video>` player, the time range in the original video (like 7:10 to 7:40), the score as a small badge (AI mode only, `score` is `null` in manual mode), and a Download button (`<a href={clip.url} download>`).
* A button to clip another video.

### Nice to have, after the above works
* A "Recent jobs" list from `GET /jobs`
* Upload more than one video in a row (the backend queues them)
* Keyboard friendly and good on a phone screen

## Suggested PR plan

Small PRs are easier to review. One branch and one PR each:

1. `feature/frontend-setup`: Vite, React, TypeScript, the proxy, a basic layout, and a README section on how to run it
2. `feature/upload-page`: the upload screen with both tabs and all the checks
3. `feature/progress-page`: upload progress, polling, steps, errors, and the job URL
4. `feature/results-page`: clip cards, players, and downloads
5. `feature/frontend-polish`: mobile layout, empty and error states, recent jobs

## Done means

* [ ] AI mode on `gta.mp4` with 3 clips: steps move 1 to 6, then 3 clips play and download
* [ ] Manual mode `4:00` to `7:00`: steps 1 to 3, then one 3 minute clip with no score badge
* [ ] Manual checks in the browser: `4`, `4:60`, end before start, and end past the video all show a message without uploading
* [ ] A text file renamed to `.mp4` ends in the failed screen with the backend's message
* [ ] Refreshing on the progress screen picks the job up again. Restarting the backend then shows "this job no longer exists".
* [ ] Two uploads in a row: the second shows "queued" until the first finishes
* [ ] Works at phone width with no sideways scrolling, and there are no errors in the browser console

## Starting with Claude Code

Open Claude Code in the `clipforge` folder and paste:

> Read CLAUDE.md, CONTRIBUTING.md, docs/api.md, and docs/frontend-brief.md. I'm Krish and I own the React frontend in frontend/. Start with PR 1 from the PR plan: create the branch feature/frontend-setup from an up to date main, then set up React, Vite, and TypeScript in frontend/ with the Vite proxy to the backend on port 8000. Don't change anything outside frontend/ except the README. Explain your plan before writing code, and tell me exactly how to test it. When it works, push the branch and open a PR for Avi to review.
