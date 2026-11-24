# ClipForge backend API

The backend is a FastAPI server in `backend/main.py`. Start it from the project root:

```
uvicorn backend.main:app --port 8000
```

While it runs, http://localhost:8000/docs lets you try every endpoint in the browser.

## Important things to know first

* **Jobs live in memory.** When the server restarts, every job is forgotten, and `GET /jobs/{id}` returns 404 for old IDs. The frontend must handle that case nicely (for example "This job no longer exists, upload again").
* **One job runs at a time.** Whisper uses the whole CPU, so a second upload waits with status `queued` until the first one finishes.
* **There are no CORS headers.** In development, let the React dev server forward API calls to the backend (a Vite proxy for `/jobs`), so the browser sees one origin. See `docs/frontend-brief.md`.
* **Times are seconds** (numbers) in responses. Manual mode input times are strings like `"4:00"`.
* **Errors** always look like `{"detail": "message"}`. When `detail` is a string, it is written to be shown to the user as is.

## The job object

Every endpoint that returns a job returns this shape:

```json
{
  "id": "56f04f9e53d443af9ea38fbc6377c50b",
  "mode": "ai",
  "source": "upload",
  "status": "done",
  "filename": "gta.mp4",
  "num_clips": 3,
  "step": 6,
  "total_steps": 6,
  "message": "Finished, made 3 clips",
  "created_at": "2026-11-11T21:36:40+00:00",
  "finished_at": "2026-11-11T21:38:24+00:00",
  "error": null,
  "clips": [
    { "number": 1, "start": 430.0, "end": 460.0, "score": 0.398, "url": "/jobs/56f04f9e53d443af9ea38fbc6377c50b/clips/1",
      "text": "my turn to stop and frisk. No loitering. Show some respect for the law. You look like you're up to no good." },
    { "number": 2, "start": 859.28, "end": 889.28, "score": 0.338, "url": "/jobs/56f04f9e53d443af9ea38fbc6377c50b/clips/2",
      "text": "If you were to connect a tow truck to another tow truck, to another tow truck and so on." },
    { "number": 3, "start": 1417.33, "end": 1447.33, "score": 0.507, "url": "/jobs/56f04f9e53d443af9ea38fbc6377c50b/clips/3",
      "text": "" }
  ]
}
```

| Field | Meaning |
|---|---|
| `id` | Job ID (32 hex characters). Use it in the other URLs. |
| `mode` | `"ai"` (the model picks the clips) or `"manual"` (one exact time range) |
| `source` | `"upload"` (a file was uploaded) or `"link"` (the server downloads the video from a link) |
| `status` | `"queued"`, `"running"`, `"done"`, or `"failed"` |
| `filename` | Name of the uploaded file. For a link, the video's title plus `.mp4` |
| `num_clips` | Clips asked for (always 1 in manual mode). AI mode can return fewer if the video is short. |
| `step`, `total_steps` | Progress: step 0 means not started. AI mode has 6 steps, manual mode has 3. Link jobs have one more step first ("Downloading the video (45%)"), so 7 and 4. |
| `message` | What is happening now, ready to show the user |
| `created_at`, `finished_at` | UTC times in ISO format. `finished_at` is `null` until the job is done or failed. |
| `error` | `null`, or a message to show the user when `status` is `"failed"` |
| `clips` | Empty until `status` is `"done"` |
| `clips[].start`, `end` | Where the clip is in the original video, in seconds |
| `clips[].score` | How strongly the model rates this moment (AI mode). `null` in manual mode. |
| `clips[].url` | Relative URL of the MP4. Works directly in `<video src>` (seeking works) and in `<a download>`. |
| `clips[].text` | What is said in the clip, from its captions, as one line cut at about 220 characters (ending in `…`). Empty string if nobody speaks. |

### The steps

The `message` text can include details (like the video length), so show `message` and use `step` for the progress bar.

| Step | AI mode (`total_steps` 6) | Manual mode (`total_steps` 3) |
|---|---|---|
| 1 | Extracting audio | Extracting audio from 4:00 to 7:00 |
| 2 | Measuring loudness | Transcribing captions with Whisper small.en |
| 3 | Transcribing 35:46 of audio with Whisper base (the slow part) | Cutting the clip |
| 4 | Measuring every section | |
| 5 | Scoring every moment with the model | |
| 6 | Making 3 clips (captions with Whisper small.en) | |

For link jobs every step above moves down by one, and step 1 is "Downloading the video" with the percent in `message`.

Step 3 of AI mode takes most of the time (about 1 minute for a 35 minute video on an M4 Mac). A full AI job on that video takes about 80 seconds, and a 3 minute manual clip about 30 seconds. A link to an 11 minute YouTube video took about 1 minute in total (about 30 seconds of that is the download).

## Endpoints

### `POST /jobs`: start a job from a video file or a video link

Send `multipart/form-data` with **either** `file` **or** `url`:

| Field | Required | Value |
|---|---|---|
| `file` | one of the two | The video. `.mp4`, `.mov`, `.mkv`, or `.webm` |
| `url` | one of the two | A video link (YouTube, Twitch VODs, and most video sites yt-dlp supports). The server looks it up before answering (a few seconds), then downloads it as step 1. Plain web pages and local addresses are refused. |
| `mode` | no | `"ai"` (default) or `"manual"` |
| `num_clips` | AI mode | 1 to 10, default 3 |
| `start`, `end` | manual mode | Times like `"4:00"`, `"04:00"`, or `"1:04:00"` |

Returns **201** with the new job (status `"queued"`, or `"running"` if the worker picked it up right away).

Videos can be hundreds of MB, so show upload progress. `fetch` cannot report upload progress, so use `XMLHttpRequest` (`xhr.upload.onprogress`) or axios (`onUploadProgress`).

Examples:
```
curl -F "file=@gta.mp4" -F "num_clips=3" http://localhost:8000/jobs
curl -F "file=@gta.mp4" -F "mode=manual" -F "start=4:00" -F "end=7:00" http://localhost:8000/jobs
curl -F "url=https://www.youtube.com/watch?v=VIDEO_ID" -F "num_clips=3" http://localhost:8000/jobs
```

Errors (all **400** with a message for the user, unless noted):

| When | `detail` |
|---|---|
| Neither a file nor a link | `Upload a video file or paste a video link` |
| Both a file and a link | `Upload a file or paste a link, not both` |
| Link does not start with http(s) | `Paste a full video link that starts with https://` |
| Link is not a public video (or a plain page, or a local address) | `Could not open this link. Check that it is a public video on a site like YouTube or Twitch.` |
| Link is a playlist | `This link is a playlist. Paste the link of one video.` |
| Link is a live stream | `Live streams cannot be clipped. Wait until the stream has ended and use the video link.` |
| Link video longer than 3 hours | `This video is longer than 3 hours. Use a shorter video or cut it first.` |
| Not a video file type | `Upload a video file (.mkv, .mov, .mp4, .webm)` |
| Unknown mode | `mode must be "ai" or "manual"` |
| `num_clips` out of range | `num_clips must be between 1 and 10` |
| Bad start time | `Start time: "4:60" is not a real time (minutes and seconds go up to 59)` |
| Bad end time | `End time: "7:0" is not a time like 4:00 or 1:04:00` |
| End not after start | `The end time must be after the start time` |
| Manual mode, file is not a readable video | `FFmpeg could not read this video. Check that it is a valid video file.` |
| Manual mode, end past the video | `This video is only 35:46 long, so the end time must be 35:46 or earlier` |
| `num_clips` is not a number | **422**, and `detail` is a list (FastAPI validation). Show a general message. |

Tip: in manual mode, check the times in the browser first (and the video length, which a hidden `<video>` element can read from the chosen file). Then the user does not upload a big file just to get an error.

### `GET /jobs/{id}`: check progress

Returns **200** with the job, or **404** `{"detail": "Job not found"}` (for example after a server restart).

Poll it about once per second until `status` is `"done"` or `"failed"`. Then stop polling.

Example while running:
```json
{
  "id": "e28d9a9cc33d452190aace9a940d5152",
  "mode": "manual",
  "source": "upload",
  "status": "running",
  "filename": "gta.mp4",
  "num_clips": 1,
  "step": 2,
  "total_steps": 3,
  "message": "Transcribing captions with Whisper small.en",
  "created_at": "2026-11-11T23:00:42+00:00",
  "finished_at": null,
  "error": null,
  "clips": []
}
```

Example of a failed job:
```json
{
  "status": "failed",
  "step": 1,
  "message": "Extracting audio",
  "error": "FFmpeg could not process this video. Check that it is a valid video file."
}
```
(Other fields left out here. A failed job keeps the `step` where it failed.)

### `GET /jobs/{id}/clips/{n}`: the clip video

Returns the MP4 (`video/mp4`), `n` starts at 1. Supports range requests, so seeking in a `<video>` player works. Use `clips[].url` instead of building the URL yourself.

The download name comes from the server (`Content-Disposition`): the uploaded file name with only letters and numbers kept, the clip number, and the time range, for example `GTA_V_Funny_Moments_3_clip1_7m10s_to_7m40s.mp4` (hours show as `1h04m00s`). A plain `<a href download>` uses it, so the frontend should not set its own name.

| When | Status and `detail` |
|---|---|
| Unknown job | 404 `Job not found` |
| Job not done yet | 409 `Job is not finished yet (status: running)` |
| No clip with that number | 404 `This job has clips 1 to 3` |

### `GET /jobs`: all jobs

Returns a list of job objects since the server started, newest first. Useful for a "recent jobs" page.

### `GET /` and every other page address

The built React app from `frontend/dist` (run `cd frontend && npm run build` first). Real files like `/assets/...` and `/favicon.svg` are sent as they are, and every other address that does not start with `/jobs` (like `/job/<id>`) gets `index.html`, so a refresh on any page loads the app. Without a build, `/` answers **503** with a page that says how to build it. The API keeps working either way.
