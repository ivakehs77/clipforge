# ClipForge backend: upload a video, run the highlight pipeline in the background,
# check progress, and download the finished clips.
#
# Run from the project root:
#   uvicorn backend.main:app --port 8000
# Then open http://localhost:8000 for the web app (after `cd frontend && npm run build`)
# or http://localhost:8000/docs to try every endpoint in the browser.
#
# Jobs are kept in memory, so they are forgotten when the server restarts.
# Files are saved on disk in jobs/<job_id>/.

import re
import shutil
import subprocess
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse

from pipeline import make_clip, parse_time, run_pipeline, video_duration
from pipeline.find_highlights import CLIP_LENGTH, clock
from pipeline.find_highlights import TOTAL_STEPS as AI_STEPS
from pipeline.manual_clip import TOTAL_STEPS as MANUAL_STEPS

ROOT = Path(__file__).resolve().parent.parent
JOBS_DIR = ROOT / "jobs"
FRONTEND_DIST = ROOT / "frontend" / "dist"  # made by: cd frontend && npm run build
VIDEO_TYPES = {".mp4", ".mov", ".mkv", ".webm"}
MAX_CLIPS = 10

app = FastAPI(title="ClipForge")
jobs = {}

# One job at a time: two Whisper runs at once would just fight over the CPU.
worker = ThreadPoolExecutor(max_workers=1)


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def public(job):
    """The job as the API shows it (no file paths on disk)."""
    return {
        "id": job["id"],
        "mode": job["mode"],
        "status": job["status"],
        "filename": job["filename"],
        "num_clips": job["num_clips"],
        "step": job["step"],
        "total_steps": job["total_steps"],
        "message": job["message"],
        "created_at": job["created_at"],
        "finished_at": job["finished_at"],
        "error": job["error"],
        "clips": [
            {
                "number": i,
                "start": round(c["start"], 2),
                "end": round(c["end"], 2),
                "score": None if c["score"] is None else round(c["score"], 3),
                "url": f"/jobs/{job['id']}/clips/{i}",
            }
            for i, c in enumerate(job["clips"], 1)
        ],
    }


def process(job_id):
    job = jobs[job_id]
    job["status"] = "running"

    def on_progress(step, total, message):
        job["step"], job["total_steps"], job["message"] = step, total, message

    try:
        if job["mode"] == "manual":
            clips = [make_clip(job["video_path"], job["start"], job["end"], job["clips_dir"], on_progress=on_progress)]
        else:
            clips = run_pipeline(job["video_path"], job["num_clips"], job["clips_dir"], on_progress=on_progress)
        job["clips"] = [
            {
                "start": float(c["start"]),
                "end": float(c.get("end", c["start"] + CLIP_LENGTH)),
                "score": float(c["score"]) if "score" in c else None,
                "file": c["file"],
            }
            for c in clips
        ]
        job["status"] = "done"
        job["message"] = f"Finished, made {len(clips)} clip{'' if len(clips) == 1 else 's'}"
    except subprocess.CalledProcessError:
        traceback.print_exc()
        job["status"] = "failed"
        job["error"] = "FFmpeg could not process this video. Check that it is a valid video file."
    except Exception as e:
        traceback.print_exc()
        job["status"] = "failed"
        job["error"] = f"{type(e).__name__}: {e}"
    job["finished_at"] = now()


def time_label(seconds):
    """4:00 -> "4m00s", 1:04:00 -> "1h04m00s" (safe in file names, unlike ":")."""
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    return f"{h}h{m:02}m{s:02}s" if h else f"{m}m{s:02}s"


def download_name(job, number):
    """For example gta_clip1_7m10s_to_7m40s.mp4."""
    stem = re.sub(r"[^A-Za-z0-9]+", "_", Path(job["filename"] or "").stem).strip("_")[:40] or "video"
    clip = job["clips"][number - 1]
    return f"{stem}_clip{number}_{time_label(clip['start'])}_to_{time_label(clip['end'])}.mp4"


@app.post("/jobs", status_code=201)
def create_job(
    file: UploadFile = File(...),
    mode: str = Form("ai"),
    num_clips: int = Form(3),
    start: str = Form(""),
    end: str = Form(""),
):
    """Upload a video and start a job.

    mode "ai": the model picks num_clips highlight clips.
    mode "manual": cut exactly from start to end (times like 4:00, 04:00, or 1:04:00).
    """
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in VIDEO_TYPES:
        raise HTTPException(400, f"Upload a video file ({', '.join(sorted(VIDEO_TYPES))})")
    if mode not in ("ai", "manual"):
        raise HTTPException(400, 'mode must be "ai" or "manual"')

    start_sec = end_sec = None
    if mode == "ai":
        if not 1 <= num_clips <= MAX_CLIPS:
            raise HTTPException(400, f"num_clips must be between 1 and {MAX_CLIPS}")
    else:
        try:
            start_sec = parse_time(start)
        except ValueError as e:
            raise HTTPException(400, f"Start time: {e}")
        try:
            end_sec = parse_time(end)
        except ValueError as e:
            raise HTTPException(400, f"End time: {e}")
        if end_sec <= start_sec:
            raise HTTPException(400, "The end time must be after the start time")

    job_id = uuid.uuid4().hex
    job_dir = JOBS_DIR / job_id
    job_dir.mkdir(parents=True)
    video_path = job_dir / f"input{suffix}"
    with open(video_path, "wb") as f:
        shutil.copyfileobj(file.file, f, length=16 * 1024 * 1024)

    if mode == "manual":
        try:
            duration = video_duration(str(video_path))
        except (subprocess.CalledProcessError, ValueError):
            shutil.rmtree(job_dir)
            raise HTTPException(400, "FFmpeg could not read this video. Check that it is a valid video file.")
        if end_sec > duration:
            shutil.rmtree(job_dir)
            raise HTTPException(400, f"This video is only {clock(duration)} long, so the end time must be {clock(duration)} or earlier")

    jobs[job_id] = {
        "id": job_id,
        "mode": mode,
        "status": "queued",
        "filename": file.filename,
        "num_clips": num_clips if mode == "ai" else 1,
        "start": start_sec,
        "end": end_sec,
        "step": 0,
        "total_steps": AI_STEPS if mode == "ai" else MANUAL_STEPS,
        "message": "Waiting for the worker",
        "created_at": now(),
        "finished_at": None,
        "error": None,
        "clips": [],
        "video_path": str(video_path),
        "clips_dir": str(job_dir / "clips"),
    }
    worker.submit(process, job_id)
    return public(jobs[job_id])


@app.get("/jobs")
def list_jobs():
    """Every job since the server started, newest first."""
    return [public(j) for j in sorted(jobs.values(), key=lambda j: j["created_at"], reverse=True)]


@app.get("/jobs/{job_id}")
def get_job(job_id: str):
    """Check a job's status and which step it is on."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    return public(jobs[job_id])


@app.get("/jobs/{job_id}/clips/{number}")
def get_clip(job_id: str, number: int):
    """Download one finished clip (number starts at 1)."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    job = jobs[job_id]
    if job["status"] != "done":
        raise HTTPException(409, f"Job is not finished yet (status: {job['status']})")
    if not 1 <= number <= len(job["clips"]):
        raise HTTPException(404, f"This job has clips 1 to {len(job['clips'])}")
    return FileResponse(job["clips"][number - 1]["file"], media_type="video/mp4", filename=download_name(job, number))


# The React app (frontend/). Registered last, so the API routes above always win.
NOT_BUILT = """<!doctype html><meta charset="utf-8"><title>ClipForge</title>
<body style="font-family:system-ui;background:#0a0b10;color:#e8eaf2;padding:40px">
<h1>The web app is not built yet</h1>
<p>Run <code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code>, then refresh this page.</p>
<p>The API is running: try <a style="color:#7c5cff" href="/docs">/docs</a>.</p></body>"""


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    """Serve the built React app: real files (like /assets/...) as they are, every page route as index.html."""
    if path == "jobs" or path.startswith("jobs/"):
        raise HTTPException(404, "Not found")
    index = FRONTEND_DIST / "index.html"
    if not index.exists():
        return HTMLResponse(NOT_BUILT, status_code=503)
    file = (FRONTEND_DIST / path).resolve()
    if path and file.is_file() and file.is_relative_to(FRONTEND_DIST.resolve()):
        return FileResponse(file)
    return FileResponse(index)
