# 14 Unit tests and CI

**MVC part:** tests for the Model and the Controller. **Became:** `tests/` (pytest), `.github/workflows/tests.yml`, `pytest.ini`. **Owner:** Diego.

**Split by feature:** `14a-unit-tests-times.md`, `14b-unit-tests-captions.md`, `14c-unit-tests-pipeline-and-model.md`, `14d-unit-tests-controller.md`. The real prompts are in `session-log-diego.md`.

## Context
`CLAUDE.md` (roadmap item 8: tests run in seconds, never download Whisper models, never change code), `CONTRIBUTING.md`.

## Stage 1, plan (no code)
```text
You are a senior test engineer. Plan pytest unit tests for the Model (pipeline/, the trained
model) and the Controller (backend/) that run in seconds with no FFmpeg, Whisper models,
videos, or internet. List the test files and, for each, the test function names with a one
line docstring. Also plan the fakes. No test bodies yet.
```

Plan we used:
```text
conftest.py   blocks Whisper models and the internet for every test; FakeWorker runs jobs on demand
helpers.py    FakeWhisper, FakeFFmpeg, noise(seconds) (repeatable fake game audio)
test_times.py           parse_time, srt_time, clock, time_label
test_captions.py        caption_chunks, write_captions, cut_with_captions, caption_text
test_pipeline.py        run_pipeline, make_clip, the command line, and
                        test_features_match_training: run the REAL training scripts and the
                        pipeline on the same audio and transcript, compare all 12 features
test_video_links.py     check_link, download_video with a fake yt-dlp
test_backend_errors.py  every 400 and 422 message of POST /jobs
test_backend_jobs.py    jobs, downloads, the job list, serving the React app
```

## Stage 2, implement
```text
Implement the tests. Tests check the code and never change it. When a test finds a bug,
mark it xfail(strict=True) with the reason, list it in a GitHub issue for the code owner,
and keep CI green. Add a GitHub Actions workflow that installs CPU only PyTorch first, then
runs pytest on every pull request.
```

## Verify
* `python -m pytest`: 203 passed in about 1 second (Mac). CI runs on every pull request.
* Break the code on purpose (for example `seconds >= 60` to `seconds > 60` in `parse_time`, or a new hype word): a test fails.

## Repair loop (MoT stage 5)
The tests found 8 bugs (issue #20). Each was fixed with a targeted prompt, and its `xfail` mark was removed in the same pull request:

> "Yes, fix them" (PR #23: 202 passed, 0 xfailed, then 203 with a new rounding case)

## From the real session
> "Could you please checkk the pull request of deigho review everthing" (review of PRs #21 and #22: the tests ran on the Mac, and 4 deliberate code changes were all caught)
