"""Captions: grouping words, writing the .srt file, burning it in, and reading it back."""

import shutil
import subprocess
import sys

import pytest

from backend.main import caption_text
from pipeline import find_highlights
from pipeline.find_highlights import caption_chunks, cut_with_captions, write_captions

from .helpers import FakeWhisper, word, words


def texts(chunks):
    return [c["text"] for c in chunks]


# ---------- caption_chunks ----------

def test_no_words():
    assert caption_chunks([]) == []


def test_one_word_keeps_its_times():
    assert caption_chunks([word(" hello", 1.0, 1.5)]) == [{"start": 1.0, "end": 1.5, "text": "hello"}]


def test_at_most_five_words():
    assert texts(caption_chunks(words("a b c d e f g h i j k l"))) == ["a b c d e", "f g h i j", "k l"]


def test_chunk_times_come_from_first_and_last_word():
    first, second = caption_chunks(words("a b c d e f", seconds_each=0.5))
    assert (first["start"], first["end"]) == (0.0, 2.5)
    assert (second["start"], second["end"]) == (2.5, 3.0)


@pytest.mark.parametrize("mark", [".", "?", "!", ","])
def test_sentence_end_starts_a_new_caption(mark):
    assert texts(caption_chunks(words(f"run from them{mark} go now"))) == [f"run from them{mark}", "go now"]


def test_sentence_end_is_ignored_before_three_words():
    assert texts(caption_chunks(words("oh no! the cops"))) == ["oh no! the cops"]


def test_long_pause_starts_a_new_caption():
    assert texts(caption_chunks([word(" wait", 0, 0.5), word(" what", 1.5, 2)])) == ["wait", "what"]


def test_short_pause_does_not():
    assert texts(caption_chunks([word(" wait", 0, 0.5), word(" what", 1.0, 1.5)])) == ["wait what"]


def test_pieces_of_a_word_are_joined_without_a_space():
    # Whisper really returns numbers and contractions in pieces like this.
    pieces = [word(" Let", 0, 0.2), word("'s", 0.2, 0.3), word(" 1", 0.3, 0.5), word(",037", 0.5, 0.9)]
    assert texts(caption_chunks(pieces)) == ["Let's 1,037"]


@pytest.mark.xfail(strict=True, raises=AssertionError,
                   reason='BUG: the 5 word limit can cut a number in half ("... 1" then ",037 dollars")')
def test_word_limit_does_not_cut_a_number_in_half():
    pieces = words("I have got like 1") + [word(",037", 1.5, 1.8), word(" dollars", 1.8, 2.1)]
    assert not any(text.startswith(",") for text in texts(caption_chunks(pieces)))


# ---------- write_captions ----------

@pytest.fixture
def write(monkeypatch, tmp_path):
    """write(list_of_words, length) runs write_captions with a fake Whisper and returns the .srt text."""

    def run(whisper_words, length=30):
        fake = FakeWhisper([{"words": whisper_words}] if whisper_words else [])
        loaded = []
        monkeypatch.setattr(find_highlights, "openai_whisper", lambda name: loaded.append(name) or fake)
        path = tmp_path / "clip.srt"
        write_captions(None, length, str(path))
        assert loaded == ["small.en"]
        assert fake.options == {"fp16": False, "language": "en", "word_timestamps": True}
        return path.read_text(encoding="utf-8")

    return run


def test_srt_format(write):
    assert write([word(" hello", 0, 0.5), word(" again", 2, 2.5)]) == (
        "1\n00:00:00,000 --> 00:00:00,500\nhello\n\n"
        "2\n00:00:02,000 --> 00:00:02,500\nagain\n\n"
    )


def test_no_speech_writes_an_empty_file(write):
    assert write([]) == ""


def test_captions_after_the_clip_are_dropped(write):
    assert "late" not in write([word(" early", 0, 0.5), word(" late", 10, 11)], length=10)


def test_captions_do_not_run_past_the_clip(write):
    assert "00:00:09,500 --> 00:00:10,000" in write([word(" hello", 9.5, 12)], length=10)


def test_captions_keep_special_letters(write):
    assert "señor" in write([word(" señor", 0, 1)])


# ---------- cut_with_captions ----------

@pytest.fixture
def ffmpeg_commands(monkeypatch):
    """The FFmpeg commands that would have run."""
    commands = []
    monkeypatch.setattr(subprocess, "run", lambda command, **kwargs: commands.append(command))
    return commands


def test_captions_are_burned_in(ffmpeg_commands, tmp_path):
    srt = tmp_path / "clip.srt"
    srt.write_text("1\n00:00:00,000 --> 00:00:01,000\nhello\n\n", encoding="utf-8")
    cut_with_captions("gta.mp4", 240, 30, str(srt), "clip_1.mp4")
    command = ffmpeg_commands[0]
    assert command[command.index("-ss") + 1] == "240"
    assert command[command.index("-t") + 1] == "30"
    assert "subtitles" in command[command.index("-vf") + 1]


def test_silent_clip_skips_the_subtitles_filter(ffmpeg_commands, tmp_path):
    srt = tmp_path / "clip.srt"
    srt.write_text("", encoding="utf-8")
    cut_with_captions("gta.mp4", 0, 30, str(srt), "clip_1.mp4")
    assert "-vf" not in ffmpeg_commands[0]


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="FFmpeg is not installed here (CI leaves it out to stay small)")
@pytest.mark.xfail(sys.platform == "win32", strict=True, raises=subprocess.CalledProcessError,
                   reason=r"BUG: on Windows FFmpeg misreads the : and \ in a full path like C:\...\clip_1.srt")
def test_real_ffmpeg_can_open_a_full_srt_path(tmp_path):
    # The backend always passes a full path (jobs/<id>/clips/clip_1.srt inside the project folder).
    video, srt, out = tmp_path / "in.mp4", tmp_path / "clip_1.srt", tmp_path / "clip_1.mp4"
    make_video = ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=d=1:s=160x120",
                  "-f", "lavfi", "-i", "sine=d=1", str(video)]
    assert subprocess.run(make_video).returncode == 0
    srt.write_text("1\n00:00:00,000 --> 00:00:01,000\nhello\n\n", encoding="utf-8")
    cut_with_captions(str(video), 0, 1, str(srt), str(out))
    assert out.stat().st_size > 0


# ---------- caption_text (the "text" field of each clip in the API) ----------

def test_caption_text_joins_the_captions(write, tmp_path):
    write(words("we are running from the cops right now"))
    assert caption_text(tmp_path / "clip.srt") == "we are running from the cops right now"


def test_caption_text_of_a_silent_clip(write, tmp_path):
    write([])
    assert caption_text(tmp_path / "clip.srt") == ""


def test_caption_text_without_a_file(tmp_path):
    assert caption_text(tmp_path / "missing.srt") == ""


def test_long_caption_text_is_cut_between_words(write, tmp_path):
    write(words("police " * 80, seconds_each=0.1))
    text = caption_text(tmp_path / "clip.srt")
    assert len(text) <= 221
    assert text.endswith("police…")


@pytest.mark.xfail(strict=True, raises=AssertionError,
                   reason="BUG: a caption with no text makes the next caption's time show up in the clip text")
def test_blank_caption_does_not_leak_times(write, tmp_path):
    write([word(" hi", 0, 0.5), word(" ", 2, 2.5), word(" bye", 4, 4.5)])
    assert caption_text(tmp_path / "clip.srt") == "hi bye"
