# 14c Unit tests: the highlight pipeline and the trained model

**MVC part:** tests for the Model (`pipeline/find_highlights.py`, `pipeline/manual_clip.py`, `models/highlight_model_final.pkl`). **Became:** `tests/test_pipeline.py`, `noise()` in `tests/helpers.py`, the `no_whisper_models` and `no_internet` fixtures in `tests/conftest.py`. **Owner:** Diego. **Part of:** `14-unit-tests.md`.

**Honest note:** like the other numbered files, this file was written after the work, from the real tests in `tests/test_pipeline.py`. It breaks prompt 14 down by feature. The real prompts are in `session-log-diego.md`.

## Why this module matters
This is the core of ClipForge: it decides which moments are highlights. `CLAUDE.md` says the pipeline's feature code must match the training code exactly, or the model's predictions are wrong. `test_features_match_training` is the test that checks that rule.

## Context
`CLAUDE.md` ("How the highlight model works", the IMPORTANT rule about matching training, the two Whisper models), `pipeline/find_highlights.py`, `pipeline/manual_clip.py`, `training/collect_features.py`, `training/collect_speech.py`.

## Stage 1, plan (no code)
```text
You are a senior test engineer. Plan pytest unit tests for run_pipeline, make_clip,
video_duration, the HYPE and LAUGH regexes, the command line, and the trained model.
Use the REAL model file but fake FFmpeg (writes a prepared .wav) and fake Whisper. Plan a
noise(seconds) helper that makes repeatable fake game audio that gets louder and quieter.
Plan one test that runs the real training feature scripts and the pipeline on the same
audio and transcript and compares all 12 features. List test names with one line
docstrings. No test bodies yet.
```

Plan we used:
```text
The model
  test_model_loads_with_the_pinned_scikit_learn     (the version pinned in requirements.txt)
  test_model_uses_content_features_only             ("position" is not a feature)
  test_model_gives_one_finite_score_per_section     (100 sections, no NaN)
Speech features
  test_hype_words / test_laugh_words                (parametrized: text -> count)
Matching training
  test_features_match_training                      spy on model.predict, compare its table
                                                    to the training scripts' CSV output
run_pipeline
  test_run_pipeline / test_same_video_gives_the_same_clips
  test_short_video_makes_fewer_clips / test_video_where_nobody_talks
  test_very_short_video_works / test_clip_of_a_very_short_video_ends_with_the_video
Whisper rules
  test_whisper_model_is_loaded_only_once
  test_captions_use_mlx_on_apple_silicon / test_features_never_use_mlx
Command line and manual mode
  test_command_line
  test_video_duration / test_video_duration_unknown
  test_make_clip / test_make_clip_end_must_be_after_start
```

## Stage 2, implement
```text
Implement tests/test_pipeline.py. Make loading a real Whisper model and any internet
lookup an error for every test (autouse fixtures in conftest.py). For
test_features_match_training, import the training scripts unchanged, run them on the same
noise() audio and fake transcript, and compare every feature column to the table the
pipeline passes to model.predict (spy on it). For the Whisper rules, record which model
names were loaded. Do not change pipeline/ or training/; mark real bugs
xfail(strict=True) and list them for Avi, who reviews all pipeline changes.
```

## Verify
* `python -m pytest tests/test_pipeline.py -v`: all pass, with no download and no video.
* Add a word to `HYPE` in the pipeline only: `test_features_match_training` fails.
* Switch the feature transcription to mlx-whisper: `test_features_never_use_mlx` fails.
* `test_clip_of_a_very_short_video_ends_with_the_video` found bug 3 in issue #20 (a 12 s video got a clip ending at 30 s). Avi fixed it in PR #23.

## From the real session
> "Add pytest tests that run in seconds without downloading Whisper models or using big videos ... Don't change code in pipeline/ or backend/. If a test finds a bug, tell me so I can ask Avi." (11-24 08:21, PR #21)
