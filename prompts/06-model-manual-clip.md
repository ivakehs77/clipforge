# 06 Manual clips

**MVC part:** Model. **Became:** `pipeline/manual_clip.py`.

## Context
`CLAUDE.md`, the helpers from prompt 05.

## Stage 1, plan (no code)
```text
You are a senior software architect. Besides AI picks, a user can type a start and end time
like 4:00 to 7:00 and get exactly that clip, with the same captions as AI clips. Plan the
module: signatures and one line docstrings only.
```

Plan we used:
```text
parse_time(text) -> int          "4:00, 04:00, or 1:04:00 to seconds. Raises ValueError with a message."
video_duration(video_path) -> float   "Length of the video in seconds (ffprobe)."
make_clip(video_path, start, end, output_dir="output", on_progress=None) -> dict
    "Cut start to end with word by word captions. 3 steps through on_progress."
```

## Stage 2, implement
```text
Implement it, reusing write_captions and cut_with_captions from find_highlights.py, so both
modes caption the same way. parse_time must reject 4, 4:0, 4:60, 1:60:00, and anything that
is not a time, with a message a user can read. make_clip extracts only that part of the audio.
```

## Verify
* `pytest tests/test_times.py` passes (accepts 4:00, 04:00, 1:04:00, 75:00; rejects bad times).
* A manual clip of `gta.mp4` from 4:00 to 7:00 is exactly 180 s with captions all the way through.

## From the real session
> "New branch: feature/manual-clip. Add a manual clipping option to the backend and the demo page. The user can either let the AI pick clips (current mode) or type a start and end time like 4:00 to 7:00 and get that exact clip with the same short word by word captions. ... Accept times like 4:00, 04:00, and 1:04:00." (PR #5)
