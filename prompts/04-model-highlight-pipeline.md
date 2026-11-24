# 04 The highlight pipeline

**MVC part:** Model. **Became:** `pipeline/find_highlights.py` (`run_pipeline`, `clock`, `openai_whisper`, `main`).

## Context
`CLAUDE.md`, especially: "feature code in the pipeline must match the training feature code exactly".

## Stage 1, plan (no code)
```text
You are a senior software architect. Plan a Python module that takes any video, measures the
same 12 features as training for 100 sections, scores them with the saved model, picks the
best moments, and makes captioned clips. It must be importable (the backend will call it)
and also runnable from the command line. Output only signatures and one line docstrings.
```

Plan we used:
```text
clock(seconds) -> str                      "7:10 or 1:04:00 for messages."
openai_whisper(model_name)                 "Load a Whisper model once and keep it."
run_pipeline(video_path, num_clips=3, output_dir="output", on_progress=None) -> list[dict]
    "Find the best moments and cut captioned clips. Reports 6 steps through
     on_progress(step, total_steps, message). Returns {peak, start, end, score, file} per clip."
main()                                     "Command line: python pipeline/find_highlights.py video.mp4 3"
```

## Stage 2, implement
```text
Implement run_pipeline in 6 steps: extract 16 kHz mono audio, measure loudness every 0.5 s,
transcribe the whole video with openai-whisper base (auto language, fp16=False, exactly like
training), measure the 12 features for 100 sections, score them with the model, then pick
the best N: skip the first and last 3%, no two clips within 30 s, start 10 s before the peak.
Do not change any feature formula. Keep the command line version working.
```

## Verify
* `python pipeline/find_highlights.py gta.mp4 3` makes 3 clips at 7:10, 14:19, and 23:37.
* `test_features_match_training` passes (the features equal the training scripts' features).
* Importing works from another folder: `from pipeline import run_pipeline`.

## From the real session
> "Read CLAUDE.md. I'm on branch feature/pipeline. Help me run find_highlights.py on gta.mp4 and fix anything that breaks." (PR #1)

> "Turn the pipeline into a function I can import, like run_pipeline(video_path, num_clips, output_dir, on_progress), while keeping the command line version working. Don't change any of the feature math, it must match training." (PR #2)

> "use Whisper base with auto language (exactly like training) on the full video for the features ... fix talk_z to use the plain standard deviation (ddof=0) so it matches training exactly" (PR #2)

> "Make the pipeline faster on my M4 Mac. Try mlx-whisper ... Keep the feature math the same as training" (PR #7: mlx-whisper changed the features, so it is used only for captions)
