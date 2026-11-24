"""Every error message in docs/api.md (link errors are in test_video_links.py).
The frontend shows these to the user as they are, so the exact words matter."""

import subprocess

import pytest

from backend import main

BAD_VIDEO = "FFmpeg could not read this video. Check that it is a valid video file."


def assert_error(response, status, detail):
    assert (response.status_code, response.json()) == (status, {"detail": detail})


@pytest.fixture(autouse=True)
def nothing_is_left_behind(worker):
    """After every failed request: no job was made, nothing is waiting, and no files are left on disk."""
    yield
    assert main.jobs == {}
    assert worker.waiting == []
    assert not main.JOBS_DIR.exists() or list(main.JOBS_DIR.iterdir()) == []


# ---------- what to clip ----------

def test_no_file_and_no_link(client):
    assert_error(client.post("/jobs"), 400, "Upload a video file or paste a video link")


def test_blank_link(client):
    assert_error(client.post("/jobs", data={"url": "   "}), 400, "Upload a video file or paste a video link")


def test_both_a_file_and_a_link(post_job):
    assert_error(post_job(url="https://youtu.be/abc"), 400, "Upload a file or paste a link, not both")


@pytest.mark.parametrize("filename", ["notes.txt", "song.mp3", "video", "video.mp4.exe", ".mp4"])
def test_not_a_video_file(post_job, filename):
    assert_error(post_job(filename), 400, "Upload a video file (.mkv, .mov, .mp4, .webm)")


def test_unknown_mode(post_job):
    assert_error(post_job(mode="magic"), 400, 'mode must be "ai" or "manual"')


# ---------- AI mode ----------

@pytest.mark.parametrize("num_clips", [-1, 0, 11, 1000])
def test_num_clips_out_of_range(post_job, num_clips):
    assert_error(post_job(num_clips=num_clips), 400, "num_clips must be between 1 and 10")


@pytest.mark.parametrize("num_clips", ["abc", "2.5"])
def test_num_clips_is_not_a_whole_number(post_job, num_clips):
    response = post_job(num_clips=num_clips)
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], list)


# ---------- manual mode ----------

def test_bad_start_time(post_job):
    assert_error(post_job(mode="manual", start="4:60", end="7:00"), 400,
                 'Start time: "4:60" is not a real time (minutes and seconds go up to 59)')


def test_bad_end_time(post_job):
    assert_error(post_job(mode="manual", start="4:00", end="7:0"), 400,
                 'End time: "7:0" is not a time like 4:00 or 1:04:00')


def test_missing_times(post_job):
    assert_error(post_job(mode="manual"), 400, 'Start time: "" is not a time like 4:00 or 1:04:00')


@pytest.mark.parametrize("start, end", [("7:00", "4:00"), ("4:00", "4:00")])
def test_end_is_not_after_start(post_job, start, end):
    assert_error(post_job(mode="manual", start=start, end=end), 400, "The end time must be after the start time")


def test_end_is_past_the_video(post_job, monkeypatch):
    monkeypatch.setattr(main, "video_duration", lambda path: 2146.0)
    assert_error(post_job(mode="manual", start="4:00", end="40:00"), 400,
                 "This video is only 35:46 long, so the end time must be 35:46 or earlier")


@pytest.mark.parametrize("problem", [subprocess.CalledProcessError(1, "ffprobe"), ValueError("N/A")])
def test_file_is_not_really_a_video(post_job, monkeypatch, problem):
    def fail(path):
        raise problem

    monkeypatch.setattr(main, "video_duration", fail)
    assert_error(post_job(mode="manual", start="0:00", end="0:10"), 400, BAD_VIDEO)


# ---------- looking up jobs ----------

@pytest.mark.parametrize("address", ["/jobs/nope", "/jobs/nope/clips/1"])
def test_unknown_job(client, address):
    assert_error(client.get(address), 404, "Job not found")


def test_clip_number_is_not_a_number(client):
    assert client.get("/jobs/nope/clips/abc").status_code == 422


@pytest.mark.parametrize("address", ["/jobs/", "/jobs/a/b/c"])
def test_unknown_jobs_address_is_json_not_the_web_app(client, address):
    assert_error(client.get(address), 404, "Not found")
