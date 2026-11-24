"""parse_time, clock, srt_time, and time_label: turning text into seconds and back."""

import pytest

from backend.main import time_label
from pipeline import parse_time
from pipeline.find_highlights import clock, srt_time


@pytest.mark.parametrize("text, seconds", [
    ("0:00", 0),
    ("4:00", 240),
    ("04:00", 240),
    ("4:59", 299),
    ("1:04:00", 3840),
    ("01:04:09", 3849),
    ("90:00", 5400),     # without hours, minutes may go past 59
    ("  4:00  ", 240),   # spaces around it are fine
])
def test_parse_time_good(text, seconds):
    assert parse_time(text) == seconds


@pytest.mark.parametrize("text", ["", "   ", "abc", "4", "4:0", "4:000", ":30", "4:", "-4:00", "4.5:00",
                                  "1:2:3:04", "4:00pm", "4 :00"])
def test_parse_time_wrong_format(text):
    with pytest.raises(ValueError, match="is not a time like 4:00 or 1:04:00"):
        parse_time(text)


@pytest.mark.parametrize("text", ["4:60", "0:99", "1:60:00", "1:04:60"])
def test_parse_time_impossible_time(text):
    with pytest.raises(ValueError, match="is not a real time"):
        parse_time(text)


@pytest.mark.parametrize("seconds, text", [
    (0, "0:00"),
    (9.9, "0:09"),
    (60, "1:00"),
    (2146, "35:46"),
    (3599.99, "59:59"),
    (3600, "1:00:00"),
    (3849, "1:04:09"),
])
def test_clock(seconds, text):
    assert clock(seconds) == text


@pytest.mark.parametrize("seconds", [0, 59, 60, 2146, 3600, 3849])
def test_parse_time_reads_what_clock_writes(seconds):
    assert parse_time(clock(seconds)) == seconds


@pytest.mark.parametrize("seconds, text", [
    (0, "00:00:00,000"),
    (0.5, "00:00:00,500"),
    (1.25, "00:00:01,250"),
    (61.75, "00:01:01,750"),
    (3661, "01:01:01,000"),
])
def test_srt_time(seconds, text):
    assert srt_time(seconds) == text


@pytest.mark.xfail(strict=True, raises=AssertionError,
                   reason="BUG: srt_time cuts the milliseconds off instead of rounding, so 4.1 becomes ,099")
@pytest.mark.parametrize("seconds, text", [(4.1, "00:00:04,100"), (2.3, "00:00:02,300")])
def test_srt_time_rounds_milliseconds(seconds, text):
    assert srt_time(seconds) == text


@pytest.mark.parametrize("seconds, text", [(0, "0m00s"), (430, "7m10s"), (3840, "1h04m00s")])
def test_time_label(seconds, text):
    assert time_label(seconds) == text
