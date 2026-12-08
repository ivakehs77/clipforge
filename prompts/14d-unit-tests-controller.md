# 14d Unit tests: the backend (jobs, errors, video links)

**MVC part:** tests for the Controller (`backend/main.py`, `backend/video_links.py`). **Became:** `tests/test_backend_errors.py`, `tests/test_backend_jobs.py`, `tests/test_video_links.py`, the `FakeWorker`, `client`, and `post_job` fixtures in `tests/conftest.py`. **Owner:** Diego. **Part of:** `14-unit-tests.md`.

**Honest note:** like the other numbered files, this file was written after the work, from the real tests. It breaks prompt 14 down by feature. The real prompts are in `session-log-diego.md`.

## Why this module matters
The Controller is what the React app talks to. It must give the exact error messages in `docs/api.md`, run jobs through every status (`queued`, `running`, `done`, `failed`), serve clips and the built app, and refuse links that are not real video sites (including local addresses).

## Context
`CLAUDE.md` (Backend section), `docs/api.md` (every endpoint and error message), `backend/main.py`, `backend/video_links.py`.

## Stage 1, plan (no code)
```text
You are a senior test engineer. Plan pytest unit tests for the backend with FastAPI's
TestClient (no server, no real pipeline). Plan the fakes: a FakeWorker that remembers jobs
and runs them only when the test calls run_all(), a fake pipeline that writes tiny clips
at once, and a fake yt-dlp. Split the tests into three files: every error message, jobs
that work, and video links. List test names with one line docstrings. No test bodies yet.
```

Plan we used:
```text
test_backend_errors.py  (after every failed request: no job, nothing queued, no files left)
  no file and no link, blank link, both, not a video file, unknown mode,
  num_clips out of range / not a whole number, bad start / end, missing times,
  end not after start, end past the video, file is not really a video,
  unknown job, clip number not a number, unknown /jobs address returns JSON
test_backend_jobs.py
  new AI / manual job, manual clip ending exactly at the video end, num_clips limits,
  allowed video types, upload saved, answer has no file paths,
  AI / manual job finishes, failed job, link job, link job failing while downloading,
  download a clip, seeking works, clip of an unfinished job, clip number that does not exist,
  download_name (and a title with a slash), job list (empty, newest first, same second),
  app not built (503), app served, API wins over the app,
  files outside the app stay private, null byte in the address
test_video_links.py
  good link, video without a title, exactly three hours allowed, not a link,
  links that cannot be clipped (live, playlist, too long), private or deleted video,
  local addresses and plain pages refused, download reports percent, download fails
```

## Stage 2, implement
```text
Implement the three files. Compare each error answer to the exact text in docs/api.md,
and after each failed request check that nothing was created. Use the FakeWorker so a test
can look at a job while it is queued, then run it and check done or failed. Test path
traversal (/../) and a null byte to make sure only frontend/dist is served. Do not change
backend/; mark real bugs xfail(strict=True) and list them in a GitHub issue for Avi.
```

## Verify
* `python -m pytest tests/test_backend_errors.py tests/test_backend_jobs.py tests/test_video_links.py -v`: all pass with no internet.
* Change one error message in `backend/main.py`: its test in `test_backend_errors.py` fails, which reminds you to update `docs/api.md`.
* These files found bugs 4, 5, and 6 in issue #20: a "/" in a video title cut the download name, jobs made in the same second were listed oldest first, and `GET /%00` returned 500. Avi fixed them in PR #23 and the `xfail` marks were removed.

## From the real session
> "... and the backend's error messages using FastAPI's TestClient. Then add a GitHub Actions workflow that runs them on every PR, and keep its install small (CPU only PyTorch)." (11-24 08:21, PR #21)
> "logged in, create the issue and the PR" (11-24 09:05, PR #21 and issue #20)
