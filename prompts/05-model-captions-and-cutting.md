# 05 Captions and cutting

**MVC part:** Model. **Became:** `srt_time`, `caption_chunks`, `write_captions`, `cut_with_captions` in `pipeline/find_highlights.py`.

## Context
`CLAUDE.md` ("The pipeline uses two Whisper models on purpose").

## Stage 1, plan (no code)
```text
You are a senior software architect. Captions must be short (3 to 5 words) and appear
exactly when the words are spoken, and both AI clips and manual clips must use the same
caption code. Plan the helpers only: signatures and one line docstrings, no bodies.
```

Plan we used:
```text
srt_time(t) -> str                          "Seconds to 00:00:04,100 (rounded to milliseconds)."
caption_chunks(words) -> list[dict]         "Group Whisper words into captions of about 3 to 5 words."
write_captions(clip_audio, length, srt_path) -> None
    "Transcribe one clip with Whisper small.en word timestamps and write the .srt."
cut_with_captions(video_path, start, length, srt_path, out_path) -> None
    "Cut the clip with FFmpeg and burn in the captions (if anyone speaks)."
```

## Stage 2, implement
```text
Implement them:
* caption_chunks starts a new caption after 5 words, after a pause over 0.8 s, or at the end
  of a sentence once there are 3 words. A word piece with no space in front ("1" + ",037")
  always stays with the word before it.
* write_captions uses mlx-whisper small.en on Apple Silicon (fp16) and openai-whisper
  elsewhere. Skip captions with no text.
* cut_with_captions uses libx264 -preset superfast. Skip the subtitles filter for an empty
  .srt, and run FFmpeg inside the caption's folder so Windows paths like C:\... work.
```

## Verify
* `pytest tests/test_captions.py tests/test_times.py` passes.
* A 30 s clip from `gta.mp4` shows "No loitering. Show some respect" exactly when it is said.
* Timing on gta.mp4: AI mode about 78 s (was 108 s), a 3 minute manual clip about 32 s (was 84 s).

## From the real session
> "The captions are too long. Use Whisper word timestamps (word_timestamps=True) for the clip captions and split them into short chunks of about 3 to 5 words, so each caption appears exactly when those words are spoken." (PR #2)

> "Yes, fix them" (PR #23: the 8 bugs Diego's tests found, including Windows paths, numbers cut in half, and rounding)
