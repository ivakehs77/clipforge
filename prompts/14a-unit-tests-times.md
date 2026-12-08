# 14a Unit tests: time parsing and formatting

**MVC part:** tests for the Model (`pipeline/`) and the Controller (`backend/main.py`). **Became:** `tests/test_times.py`. **Owner:** Diego. **Part of:** `14-unit-tests.md`.

**Honest note:** like the other numbered files, this file was written after the work, from the real tests in `tests/test_times.py`. It breaks prompt 14 down by feature. The real prompts are in `session-log-diego.md`.

## Why this module matters
Every manual clip starts with `parse_time` (the user types `4:00`), every caption line uses `srt_time`, and every clip card and download name uses `clock` or `time_label`. A wrong second here gives the wrong clip or captions that are out of sync.

## Context
`CLAUDE.md` (manual times like `4:00`, `04:00`, `1:04:00`), `docs/api.md` (the 400 messages for bad times), `pipeline/manual_clip.py`, `pipeline/find_highlights.py`, `backend/main.py`.

## Stage 1, plan (no code)
```text
You are a senior test engineer. Plan pytest unit tests for the four time functions:
parse_time (manual_clip.py), clock and srt_time (find_highlights.py), time_label (main.py).
For each, list the test names with a one line docstring and the input groups to cover:
good inputs, wrong format, impossible times, rounding, and a round trip. Use
pytest.mark.parametrize so each case is one row. No test bodies yet.
```

Plan we used:
```text
test_parse_time_good                    4:00, 04:00, 1:04:00, 0:00, spaces around it
test_parse_time_wrong_format            "", "abc", "4", "4:0", ":30", "-4:00", "4:00pm", "1:2:3:04" ...
                                        -> ValueError "is not a time like 4:00 or 1:04:00"
test_parse_time_impossible_time         4:60, 0:99, 1:60:00, 1:04:60 -> ValueError "is not a real time"
test_clock                              seconds -> "m:ss" / "h:mm:ss"
test_parse_time_reads_what_clock_writes round trip: parse_time(clock(s)) == s
test_srt_time                           seconds -> "HH:MM:SS,mmm"
test_srt_time_rounds_milliseconds       4.1 -> "00:00:04,100" (rounded, not cut off)
test_time_label                         seconds -> "7m10s" for download names
```

## Stage 2, implement
```text
Implement the tests in tests/test_times.py. Import the real functions; no fakes are
needed because these are pure functions. Check the exact error text with
pytest.raises(ValueError, match=...), because the backend shows that text to the user.
Do not change pipeline/ or backend/. If a case fails because the code is wrong, mark it
xfail(strict=True) with the reason and tell me so I can report it to Avi.
```

## Verify
* `python -m pytest tests/test_times.py -v`: every case passes in well under a second.
* Change `seconds >= 60` to `seconds > 60` in `parse_time`: `test_parse_time_impossible_time` fails.
* `test_srt_time_rounds_milliseconds` found bug 7 in issue #20 (`srt_time` cut milliseconds off, so 4.1 became `00:00:04,099`). Avi fixed it in PR #23.

## From the real session
> "Add pytest tests that run in seconds without downloading Whisper models or using big videos, for example parse_time, caption_chunks, srt_time, and the backend's error messages using FastAPI's TestClient." (11-24 08:21, PR #21)
