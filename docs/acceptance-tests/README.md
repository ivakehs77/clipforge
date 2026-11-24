# ClipForge acceptance tests

Acceptance tests check ClipForge the way a user sees it: a real browser opens the app, chooses a video or pastes a link, waits for the real pipeline, and looks at what is on screen. Nothing is faked. The real model, Whisper, FFmpeg, and yt-dlp all run.

**Last run:** 2026-11-24 on the MacBook (M4), **29 checks passed, 0 failed**, in 3 min 22 s. The full list of checks is in [`results.json`](results.json), and every screenshot is in [`screenshots/`](screenshots/).

## How to run them

You need the venv, FFmpeg, Google Chrome, the frontend build, and a long GTA video (we use `gta.mp4`, 35 minutes).

```bash
source venv/bin/activate
```

```bash
cd frontend && npm install && npm run build && cd ..
```

```bash
node docs/acceptance-tests/run_acceptance.mjs --video gta.mp4
```

The script:

1. Starts its own server on port 8017 (so it never touches a server you already have on 8000).
2. Makes a 3 minute test video from `gta.mp4` (4:00 to 7:00) for the manual and error tests.
3. Opens Chrome without a window, runs AT1 to AT6, and saves a screenshot of every screen and message.
4. Writes `results.json`, stops the server, and exits with code 1 if any check failed.

Options: `--skip-link` skips the YouTube test (AT3) when there is no internet, `--link <url>` uses another video, `--port <n>` uses another port.

## Summary

| ID | Requirement | Checks | Result |
|---|---|---|---|
| AT1 | AI Highlights finds the best moments in a long video and makes captioned clips | 9 | PASS |
| AT2 | Manual Clip cuts an exact time range, and bad times are caught before uploading | 6 | PASS |
| AT3 | A pasted video link works instead of a file | 3 | PASS |
| AT4 | Bad files fail with a clear message, and jobs wait in line | 5 | PASS |
| AT5 | The app tells the user when the server is offline or a job is gone | 4 | PASS |
| AT6 | The upload screen works on a phone | 1 | PASS |
| all | No errors in the page during the whole run | 1 | PASS |

---

## AT1 AI Highlights on a long video

**Requirement:** A user uploads a long gameplay video, the trained model picks the best moments, and the app shows short clips with captions, scores, and downloads.

**Steps**
1. Open the app.
2. Stay on **AI Highlights**, choose `gta.mp4` (35 min), keep 3 clips.
3. Press **Find highlights** and wait.
4. Press **Download** on clip 1.
5. Refresh the page.

**Expected:** "Server online" badge. The chosen video shows its name, size, and length. The job page shows 6 steps while it runs. 3 clips of 30 s with a score each, one **Top pick**, a quote of what is said, and a download named after the video and the times. After a refresh the results come back.

**Actual:** PASS. Clips start at 7:10, 14:19, and 23:37 (430, 859, 1417 s). The download was named `gta_clip1_7m10s_to_7m40s.mp4`. The job took 1:12.

| Upload screen | Video chosen |
|---|---|
| ![](screenshots/AT1-01-upload-screen.jpg) | ![](screenshots/AT1-02-video-chosen.jpg) |
| **Job running** | **Results** |
| ![](screenshots/AT1-03-job-running.jpg) | ![](screenshots/AT1-04-results.jpg) |

## AT2 Manual Clip and time checks

**Requirement:** A user types a start and end time and gets exactly that part of the video, with the same captions. Wrong times show a message before anything is uploaded.

**Steps**
1. Switch to **Manual Clip** and choose the 3 minute test video.
2. Type `4` as the start and `2:00` as the end.
3. Type `1:00` to `5:00` (past the end of the video).
4. Type `0:20` to `1:20` and press Start.

**Expected:** Step 2 says "4 is not a time" and Start stays off. Step 3 says the video is only 3:00 long and Start stays off. Step 4 makes one 60 s clip from 0:20 to 1:20 with no score badge (scores are only for AI picks).

**Actual:** PASS on all 6 checks.

| Manual tab | Bad time format |
|---|---|
| ![](screenshots/AT2-01-manual-tab.jpg) | ![](screenshots/AT2-02-bad-time-format.jpg) |
| **End past the video** | **Manual job running** |
| ![](screenshots/AT2-03-end-past-video.jpg) | ![](screenshots/AT2-04-manual-running.jpg) |
| **Manual result** | |
| ![](screenshots/AT2-05-manual-result.jpg) | |

## AT3 Paste a video link

**Requirement:** Instead of uploading a file, a user can paste a YouTube link. The server downloads the video and clips it.

**Steps**
1. Paste `https://www.youtube.com/watch?v=IgjIszAWVws` into the link box.
2. Press **Find highlights** and wait.

**Expected:** Start turns on without a file. The app checks the link first. The job has 7 steps, the first one is "Downloading video". The clips are named after the video title.

**Actual:** PASS. The job page showed "Step 1 of 7: Downloading the video" and finished with clips from "Best GTA V Clips of All time...😭 (part 4).mp4".

| Link entered | Checking the link |
|---|---|
| ![](screenshots/AT3-01-link-entered.jpg) | ![](screenshots/AT3-02-checking-link.jpg) |
| **Downloading (step 1 of 7)** | **Results** |
| ![](screenshots/AT3-03-downloading.jpg) | ![](screenshots/AT3-04-link-results.jpg) |

## AT4 Bad files and the job queue

**Requirement:** Files that are not videos are refused, a broken video ends with a clear message, and a second job waits while the first one runs (one worker, because Whisper uses the whole CPU).

**Steps**
1. Choose `notes.txt`.
2. Upload `broken.mp4` (a text file renamed to `.mp4`).
3. Start a manual job, press **Upload another video**, and start a second one right away.

**Expected:** Step 1 shows a message next to the drop area and nothing is uploaded. Step 2 ends on the failed screen with "FFmpeg could not process this video", the failed step marked, and a **Back to upload** button. Step 3 shows the second job as Queued ("Waiting for another video to finish"), and it runs when the first is done.

**Actual:** PASS on all 5 checks.

| Not a video | Failed job |
|---|---|
| ![](screenshots/AT4-01-not-a-video.jpg) | ![](screenshots/AT4-02-failed-job.jpg) |
| **Second job queued** | |
| ![](screenshots/AT4-03-second-job-queued.jpg) | |

## AT5 Server offline and restart

**Requirement:** The upload screen lists the user's recent jobs. If the server stops, the app says so. Jobs live in memory, so after a restart old jobs are gone, and the app says that clearly instead of breaking.

**Steps**
1. Open the upload screen after the jobs above.
2. Stop the server.
3. Start the server again and open the first job's page.
4. Go back to the upload screen.

**Expected:** Recent jobs lists every job from this browser. With the server stopped the badge says "Server offline" and a warning explains uploads will not work. After the restart the job page says "This job no longer exists", and recent jobs marks old jobs "No longer on server".

**Actual:** PASS on all 4 checks.

| Recent jobs | Server offline |
|---|---|
| ![](screenshots/AT5-01-recent-jobs.jpg) | ![](screenshots/AT5-02-server-offline.jpg) |
| **Job gone after restart** | **Recent jobs after restart** |
| ![](screenshots/AT5-03-job-gone-after-restart.jpg) | ![](screenshots/AT5-04-recent-jobs-gone.jpg) |

## AT6 Phone layout

**Requirement:** Creators often use their phone, so the upload screen must fit a phone screen.

**Steps:** Open the app at 375 px wide (iPhone size).

**Expected:** Everything fits, with no sideways scrolling.

**Actual:** PASS, the page is exactly 375 px wide.

<img src="screenshots/AT6-01-phone-upload.jpg" width="300">

---

## What the screenshots cannot show

Three windows belong to the browser itself, not to the page, so a browser without a window cannot take a picture of them:

* **The file picker** (when you click the drop area). The test gives the file to the page directly, which is what the picker does.
* **The download bar.** The test catches the download and checks its file name instead (AT1).
* **"Leave site?"** when you close the tab during an upload.

ClipForge has no other popups: every message (errors, warnings, the queue, offline) is shown inside the page, and all of them are in the screenshots above.
