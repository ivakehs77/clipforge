# 07 The jobs API

**MVC part:** Controller. **Became:** `backend/main.py` (`create_job`, `process`, `public`, `list_jobs`, `get_job`, `get_clip`, `now`).

## Context
`CLAUDE.md`, `pipeline/__init__.py` (`run_pipeline`, `make_clip`, `parse_time`).

## Stage 1, plan (no code)
```text
You are a senior backend architect. Plan a FastAPI controller for ClipForge: upload a video,
start a background job, check which step it is on, and download the finished clips. Keep it
simple: jobs in memory, files on disk. Output only the endpoints and function signatures
with one line docstrings. No bodies.
```

Plan we used:
```text
POST /jobs        create_job(file, url, mode, num_clips, start, end)  "Check the request, save the video, queue a job."
GET  /jobs        list_jobs()                    "Every job since the server started, newest first."
GET  /jobs/{id}   get_job(job_id)                "Status (queued, running, done, failed), step, message."
GET  /jobs/{id}/clips/{n}  get_clip(job_id, number)  "Download one finished clip."
process(job_id) -> None    "Run on the worker: call run_pipeline or make_clip, record steps, done or failed."
public(job) -> dict        "The job as the API shows it, without file paths."
now() -> str               "UTC time for created_at and finished_at."
```

## Stage 2, implement
```text
Implement it with one worker thread (ThreadPoolExecutor(max_workers=1)), because Whisper uses
the whole CPU, so a second upload waits as queued. Check everything before a job exists:
video file type, mode, num_clips 1 to 10, manual times with parse_time, end after start, end
not past the video. Every error is {"detail": "a message a user can read"} with status 400.
A failed FFmpeg run becomes a plain message, and the full error only goes to the server log.
Only take the file extension from the upload, never the name, for the path on disk.
```

## Verify
* `pytest tests/test_backend_errors.py tests/test_backend_jobs.py` passes.
* `curl -F "file=@gta.mp4" -F "num_clips=3" http://localhost:8000/jobs`, then poll `GET /jobs/<id>`: queued, running 1 to 6, done with 3 clips.
* A second upload waits as `queued`. A text file renamed to `.mp4` ends `failed` with "FFmpeg could not process this video".

## From the real session
> "New branch: feature/backend. Build a simple FastAPI backend in backend/ that uses run_pipeline from the pipeline folder. I need: upload a video, start a background job, check the job's progress (which step it's on), and get the finished clips. Keep it simple, no database yet, just store jobs in memory and files on disk." (PR #3)
