"""Jobs that work: creating them, running them, downloading clips, and serving the React app."""

import subprocess
from pathlib import Path

import pytest

from backend import main
from backend.main import download_name
from backend.video_links import LinkError

JOB_FIELDS = {"id", "mode", "source", "status", "filename", "num_clips", "step", "total_steps",
              "message", "created_at", "finished_at", "error", "clips"}


def make_fake_clips(clips_dir, clips):
    """Write clip_1.mp4 and clip_1.srt (and so on) like the pipeline does."""
    folder = Path(clips_dir)
    folder.mkdir(parents=True, exist_ok=True)
    for i, clip in enumerate(clips, 1):
        clip["file"] = str(folder / f"clip_{i}.mp4")
        Path(clip["file"]).write_bytes(b"fake video %d" % i)
        (folder / f"clip_{i}.srt").write_text("1\n00:00:00,000 --> 00:00:01,000\nhello there\n\n", encoding="utf-8")
    return clips


@pytest.fixture
def fake_pipeline(monkeypatch):
    """Both modes return clips at once, without FFmpeg or Whisper."""

    def ai(video_path, num_clips, output_dir, on_progress):
        on_progress(6, 6, "Making clips")
        return make_fake_clips(output_dir, [{"start": 430.0 + 60 * i, "score": 0.39841} for i in range(num_clips)])

    def manual(video_path, start, end, output_dir, on_progress):
        on_progress(3, 3, "Cutting the clip")
        return make_fake_clips(output_dir, [{"start": start, "end": end}])[0]

    monkeypatch.setattr(main, "run_pipeline", ai)
    monkeypatch.setattr(main, "make_clip", manual)
    monkeypatch.setattr(main, "video_duration", lambda path: 2146.0)


# ---------- new jobs ----------

def test_new_ai_job(post_job):
    response = post_job()
    job = response.json()
    assert response.status_code == 201
    assert set(job) == JOB_FIELDS
    assert (job["mode"], job["source"]) == ("ai", "upload")
    assert (job["status"], job["step"], job["total_steps"], job["num_clips"]) == ("queued", 0, 6, 3)
    assert (job["filename"], job["clips"], job["error"], job["finished_at"]) == ("gta.mp4", [], None, None)


def test_new_manual_job(post_job, fake_pipeline):
    job = post_job(mode="manual", start="4:00", end="7:00").json()
    assert (job["mode"], job["total_steps"], job["num_clips"]) == ("manual", 3, 1)


def test_manual_clip_may_end_exactly_at_the_end_of_the_video(post_job, fake_pipeline):
    assert post_job(mode="manual", start="0:00", end="35:46").status_code == 201


@pytest.mark.parametrize("num_clips", [1, 10])
def test_smallest_and_largest_num_clips(post_job, num_clips):
    assert post_job(num_clips=num_clips).json()["num_clips"] == num_clips


@pytest.mark.parametrize("filename", ["a.mp4", "a.mov", "a.mkv", "a.webm", "LOUD.MP4"])
def test_allowed_video_types(post_job, filename):
    assert post_job(filename).status_code == 201


def test_upload_is_saved(post_job):
    job = main.jobs[post_job().json()["id"]]
    assert Path(job["video_path"]).read_bytes() == b"not a real video"


def test_answer_has_no_file_paths(post_job, fake_pipeline, worker, client, tmp_path):
    job_id = post_job().json()["id"]
    worker.run_all()
    assert tmp_path.name not in client.get(f"/jobs/{job_id}").text


# ---------- finished jobs ----------

def test_ai_job_finishes(post_job, fake_pipeline, worker, client):
    job_id = post_job(num_clips=2).json()["id"]
    worker.run_all()
    job = client.get(f"/jobs/{job_id}").json()
    assert (job["status"], job["step"], job["message"]) == ("done", 6, "Finished, made 2 clips")
    assert job["finished_at"] is not None
    assert job["clips"][0] == {"number": 1, "start": 430.0, "end": 460.0, "score": 0.398,
                               "url": f"/jobs/{job_id}/clips/1", "text": "hello there"}


def test_manual_job_finishes(post_job, fake_pipeline, worker, client):
    job_id = post_job(mode="manual", start="4:00", end="7:00").json()["id"]
    worker.run_all()
    job = client.get(f"/jobs/{job_id}").json()
    assert job["message"] == "Finished, made 1 clip"
    assert (job["clips"][0]["start"], job["clips"][0]["end"], job["clips"][0]["score"]) == (240, 420, None)


# ---------- failed jobs ----------

@pytest.mark.parametrize("problem, message", [
    (subprocess.CalledProcessError(1, "ffmpeg"), "FFmpeg could not process this video. Check that it is a valid video file."),
    (RuntimeError("out of memory"), "RuntimeError: out of memory"),
])
def test_failed_job(post_job, worker, client, monkeypatch, problem, message):
    def fail(*args, on_progress, **kwargs):
        on_progress(1, 6, "Extracting audio")
        raise problem

    monkeypatch.setattr(main, "run_pipeline", fail)
    job_id = post_job().json()["id"]
    worker.run_all()
    job = client.get(f"/jobs/{job_id}").json()
    assert (job["status"], job["step"], job["error"]) == ("failed", 1, message)
    assert job["finished_at"] is not None


# ---------- link jobs (one extra step for the download) ----------

@pytest.fixture
def good_link(monkeypatch):
    monkeypatch.setattr(main, "check_link", lambda url: {"title": "GTA chase", "duration": 600.0})
    return {"url": "https://www.youtube.com/watch?v=abc"}


def test_link_job(client, worker, good_link, fake_pipeline, monkeypatch):
    monkeypatch.setattr(main, "download_video", lambda url, folder, on_percent: f"{folder}/input.mp4")
    job = client.post("/jobs", data=good_link).json()
    assert (job["source"], job["filename"], job["total_steps"]) == ("link", "GTA chase.mp4", 7)
    worker.run_all()
    job = client.get(f"/jobs/{job['id']}").json()
    assert (job["status"], job["step"], job["total_steps"]) == ("done", 7, 7)


def test_link_job_that_fails_while_downloading(client, worker, good_link, monkeypatch):
    def download(url, folder, on_percent):
        on_percent(45.2, "137")
        raise LinkError("The video could not be downloaded. Check the link and try again.")

    monkeypatch.setattr(main, "download_video", download)
    job_id = client.post("/jobs", data=good_link).json()["id"]
    worker.run_all()
    job = client.get(f"/jobs/{job_id}").json()
    assert (job["step"], job["message"]) == (1, "Downloading the video (45%)")
    assert (job["status"], job["error"]) == ("failed", "The video could not be downloaded. Check the link and try again.")


def test_manual_link_past_the_end_leaves_nothing_behind(client, worker, good_link):
    response = client.post("/jobs", data={**good_link, "mode": "manual", "start": "0:00", "end": "10:01"})
    assert response.status_code == 400
    assert response.json() == {"detail": "This video is only 10:00 long, so the end time must be 10:00 or earlier"}
    assert main.jobs == {} and worker.waiting == [] and list(main.JOBS_DIR.iterdir()) == []


# ---------- downloading clips ----------

def test_download_a_clip(post_job, fake_pipeline, worker, client):
    job_id = post_job("GTA V: Funny Moments #3.mp4").json()["id"]
    worker.run_all()
    response = client.get(f"/jobs/{job_id}/clips/2")
    assert (response.status_code, response.content) == (200, b"fake video 2")
    assert response.headers["content-type"] == "video/mp4"
    assert "GTA_V_Funny_Moments_3_clip2_8m10s_to_8m40s.mp4" in response.headers["content-disposition"]


def test_seeking_in_a_clip_works(post_job, fake_pipeline, worker, client):
    job_id = post_job().json()["id"]
    worker.run_all()
    response = client.get(f"/jobs/{job_id}/clips/1", headers={"Range": "bytes=0-3"})
    assert (response.status_code, response.content) == (206, b"fake")


@pytest.mark.parametrize("status", ["queued", "running", "failed"])
def test_clip_of_an_unfinished_job(post_job, client, status):
    job_id = post_job().json()["id"]
    main.jobs[job_id]["status"] = status
    response = client.get(f"/jobs/{job_id}/clips/1")
    assert (response.status_code, response.json()) == (409, {"detail": f"Job is not finished yet (status: {status})"})


@pytest.mark.parametrize("number", [-1, 0, 4])
def test_clip_number_that_does_not_exist(post_job, fake_pipeline, worker, client, number):
    job_id = post_job().json()["id"]
    worker.run_all()
    response = client.get(f"/jobs/{job_id}/clips/{number}")
    assert (response.status_code, response.json()) == (404, {"detail": "This job has clips 1 to 3"})


def name_for(filename):
    return download_name({"filename": filename, "clips": [{"start": 430, "end": 460}]}, 1)


@pytest.mark.parametrize("filename, start_of_name", [
    ("gta.mp4", "gta_clip1"),
    ("日本語.mp4", "video_clip1"),
    (None, "video_clip1"),
    ("a" * 100 + ".mp4", "a" * 40 + "_clip1"),
])
def test_download_name(filename, start_of_name):
    assert name_for(filename) == f"{start_of_name}_7m10s_to_7m40s.mp4"


@pytest.mark.xfail(strict=True, raises=AssertionError,
                   reason='BUG: a video title with a "/" loses everything before it ("GTA 24/7 cops" becomes "7_cops")')
def test_download_name_keeps_a_title_with_a_slash():
    assert name_for("GTA 24/7 cops.mp4").startswith("GTA_24_7_cops_clip1")


# ---------- the job list ----------

def test_no_jobs(client):
    assert client.get("/jobs").json() == []


def test_newest_job_is_first(post_job, client, monkeypatch):
    for second in (1, 2, 3):
        monkeypatch.setattr(main, "now", lambda: f"2026-11-24T00:00:0{second}+00:00")
        post_job(f"video{second}.mp4")
    assert [j["filename"] for j in client.get("/jobs").json()] == ["video3.mp4", "video2.mp4", "video1.mp4"]


@pytest.mark.xfail(strict=True, raises=AssertionError,
                   reason="BUG: jobs made in the same second are listed oldest first")
def test_newest_job_is_first_in_the_same_second(post_job, client, monkeypatch):
    monkeypatch.setattr(main, "now", lambda: "2026-11-24T00:00:00+00:00")
    post_job("first.mp4")
    post_job("second.mp4")
    assert [j["filename"] for j in client.get("/jobs").json()] == ["second.mp4", "first.mp4"]


# ---------- the React app ----------

@pytest.fixture
def built_app(tmp_path):
    (tmp_path / "dist" / "assets").mkdir(parents=True)
    (tmp_path / "dist" / "index.html").write_text("the app")
    (tmp_path / "dist" / "assets" / "app.js").write_text("the code")
    (tmp_path / "secret.txt").write_text("a secret outside dist")


def test_app_is_not_built(client):
    response = client.get("/")
    assert response.status_code == 503
    assert "npm run build" in response.text


@pytest.mark.parametrize("address, text", [
    ("/", "the app"),
    ("/job/abc123", "the app"),   # a page route, so refreshing the page works
    ("/assets/app.js", "the code"),
])
def test_app_is_served(client, built_app, address, text):
    response = client.get(address)
    assert (response.status_code, response.text) == (200, text)


def test_api_wins_over_the_app(client, built_app):
    assert client.get("/jobs").json() == []


@pytest.mark.parametrize("address", ["/..%2fsecret.txt", "/%2e%2e/secret.txt", "/..%5csecret.txt",
                                     "/assets/..%2f..%2fsecret.txt"])
def test_files_outside_the_app_stay_private(client, built_app, address):
    assert "secret" not in client.get(address).text


@pytest.mark.xfail(strict=True, raises=AssertionError, reason="BUG: an address with %00 in it crashes the frontend route (500)")
def test_null_byte_in_the_address(client, built_app):
    assert client.get("/%00").status_code < 500
