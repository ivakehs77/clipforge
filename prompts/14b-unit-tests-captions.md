# 14b Unit tests: captions

**MVC part:** tests for the Model (`pipeline/find_highlights.py`) and the Controller (`caption_text` in `backend/main.py`). **Became:** `tests/test_captions.py`, `FakeWhisper`, `FakeFFmpeg`, and `words()` in `tests/helpers.py`. **Owner:** Diego. **Part of:** `14-unit-tests.md`.

**Honest note:** like the other numbered files, this file was written after the work, from the real tests in `tests/test_captions.py`. It breaks prompt 14 down by feature. The real prompts are in `session-log-diego.md`.

## Why this module matters
Both modes (AI and manual) caption clips with the same helpers. `caption_chunks` decides which words appear together and when, `write_captions` writes the `.srt`, `cut_with_captions` burns it in with FFmpeg, and `caption_text` shows the words as a quote on the results screen.

## Context
`CLAUDE.md` (captions of about 3 to 5 words; a pause over 0.8 s or the end of a sentence starts a new caption; an empty `.srt` skips the subtitles filter), `pipeline/find_highlights.py`, `backend/main.py`.

## Stage 1, plan (no code)
```text
You are a senior test engineer. Plan pytest unit tests for caption_chunks, write_captions,
cut_with_captions, and caption_text. They must run without Whisper models or FFmpeg:
plan a FakeWhisper that returns prepared words with timestamps, a words("hello there")
helper, and a FakeFFmpeg that records each command instead of running it. List the test
names with a one line docstring, grouped by function. No test bodies yet.
```

Plan we used:
```text
caption_chunks
  test_no_words / test_one_word_keeps_its_times
  test_at_most_five_words
  test_chunk_times_come_from_first_and_last_word
  test_sentence_end_starts_a_new_caption          ". ? !"
  test_sentence_end_is_ignored_before_three_words
  test_long_pause_starts_a_new_caption / test_short_pause_does_not   (0.8 s rule)
  test_pieces_of_a_word_are_joined_without_a_space
  test_word_limit_does_not_cut_a_number_in_half
write_captions
  test_srt_format / test_no_speech_writes_an_empty_file
  test_captions_after_the_clip_are_dropped / test_captions_do_not_run_past_the_clip
  test_captions_keep_special_letters
cut_with_captions
  test_captions_are_burned_in / test_silent_clip_skips_the_subtitles_filter
  test_real_ffmpeg_can_open_a_full_srt_path       (skipped when FFmpeg is not installed)
caption_text
  test_caption_text_joins_the_captions / _of_a_silent_clip / _without_a_file
  test_long_caption_text_is_cut_between_words / test_blank_caption_does_not_leak_times
```

## Stage 2, implement
```text
Implement tests/test_captions.py and the fakes in tests/helpers.py. Build word lists with
exact start and end times so every rule (5 word limit, 0.8 s pause, sentence end) is
tested right at its boundary. For cut_with_captions, check the recorded FFmpeg command
for the subtitles filter, not a real video. Only test_real_ffmpeg_can_open_a_full_srt_path
may call real FFmpeg, and it must skip when FFmpeg is missing (CI). Do not change the code;
mark real bugs xfail(strict=True) and list them for Avi.
```

## Verify
* `python -m pytest tests/test_captions.py -v`: all pass, one skipped without FFmpeg.
* Change the pause limit from 0.8 to 2.0 in `caption_chunks`: `test_long_pause_starts_a_new_caption` fails.
* Remove the empty file check in `cut_with_captions`: `test_silent_clip_skips_the_subtitles_filter` fails.
* These tests found bugs 1, 2, and 8 in issue #20: burning in captions failed on Windows with a full `.srt` path, the 5 word limit cut "1,037" in half, and a blank caption leaked the next caption's time. Avi fixed them in PR #23.

## From the real session
> "Add pytest tests ... for example parse_time, caption_chunks, srt_time ..." (11-24 08:21, PR #21)
