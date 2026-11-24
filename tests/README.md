# ClipForge unit tests

The tests use **pytest**, the Python equivalent of JUnit. They need no Whisper models, no videos, and no internet, because FFmpeg, Whisper, and yt-dlp are replaced with fakes (`helpers.py`, `conftest.py`). The trained highlight model is the real one.

## Run them

From the project root, with the venv active:
```
pip install -r requirements.txt -r tests/requirements.txt
pytest
```
GitHub Actions runs the same tests on every Pull Request (`.github/workflows/tests.yml`).

## What is tested

ClipForge is mostly functions in modules instead of classes, so a "unit" here is one function. The React frontend is the View and is not tested here (it has its own checks in `frontend/e2e/`).

### Model (decides which moments are highlights and makes the clips)

| Unit | Code | Tests |
|---|---|---|
| Trained highlight model | `models/highlight_model_final.pkl` | `test_pipeline.py` |
| `run_pipeline`, the features, `HYPE`, `LAUGH` | `pipeline/find_highlights.py` | `test_pipeline.py` |
| `openai_whisper`, `main` (command line) | `pipeline/find_highlights.py` | `test_pipeline.py` |
| `caption_chunks`, `write_captions`, `cut_with_captions` | `pipeline/find_highlights.py` | `test_captions.py` |
| `clock`, `srt_time` | `pipeline/find_highlights.py` | `test_times.py` |
| `parse_time` | `pipeline/manual_clip.py` | `test_times.py` |
| `make_clip`, `video_duration` | `pipeline/manual_clip.py` | `test_pipeline.py` |

### Controller (takes requests, runs jobs, returns answers)

| Unit | Code | Tests |
|---|---|---|
| `create_job` (`POST /jobs`) | `backend/main.py` | `test_backend_errors.py`, `test_backend_jobs.py` |
| `process` (runs a job) | `backend/main.py` | `test_backend_jobs.py` |
| `list_jobs`, `get_job`, `get_clip` | `backend/main.py` | `test_backend_jobs.py`, `test_backend_errors.py` |
| `public`, `download_name`, `frontend` | `backend/main.py` | `test_backend_jobs.py` |
| `time_label` | `backend/main.py` | `test_times.py` |
| `caption_text` | `backend/main.py` | `test_captions.py` |
| `check_link`, `download_video`, `LinkError` | `backend/video_links.py` | `test_video_links.py` |

## Reading the result

* `.` passed, `F` failed, `s` skipped (one test needs FFmpeg, which CI does not have).
* `x` is an **expected failure**: the test found a bug that is not fixed yet. `pytest -rx` lists them with the reason.
* When a bug gets fixed, its test fails with `XPASS(strict)`. Delete the `@pytest.mark.xfail(...)` lines above that test, and it becomes a normal test.
