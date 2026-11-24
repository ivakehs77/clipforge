"""The pipeline with a fake FFmpeg and a fake Whisper, but the real trained model.

The most important test here is test_features_match_training: if the pipeline measures a video
differently from the training scripts, the model's predictions are silently wrong.
"""

import csv
import json
import os
import runpy
import subprocess
import sys
import warnings
from pathlib import Path
from types import SimpleNamespace

import joblib
import numpy as np
import pandas as pd
import pytest
import whisper
from scipy.io import wavfile

from pipeline import find_highlights, make_clip, run_pipeline, video_duration
from pipeline.find_highlights import openai_whisper  # the real one, before conftest.py blocks it

from .helpers import SAMPLE_RATE, FakeFFmpeg, FakeWhisper, noise, words

TRAINING = Path(__file__).resolve().parent.parent / "training"
SECONDS = 300
TALKING = [
    {"start": 5.0, "end": 9.5, "text": " Yo what's up guys, welcome back!"},
    {"start": 60.2, "end": 64.0, "text": " Oh my god, RUN! The cops! Let's go!"},
    {"start": 64.0, "end": 70.7, "text": " hahaha lol that was insane bro, no way"},
    {"start": 151.3, "end": 152.1, "text": " Okay."},
    {"start": 200.0, "end": 215.0, "text": " so I was just driving around here and then haha he laughed"},
]


@pytest.fixture
def fakes(monkeypatch):
    """Fake FFmpeg and Whisper. fakes(seconds) returns the FFmpeg and the names of the Whisper models used."""

    def setup(seconds=SECONDS, segments=TALKING):
        ffmpeg = FakeFFmpeg(noise(seconds))
        loaded = []

        def load(name):
            loaded.append(name)
            return FakeWhisper(segments if name == "base" else [{"words": words("run from the cops")}])

        monkeypatch.setattr(subprocess, "run", ffmpeg)
        monkeypatch.setattr(find_highlights, "openai_whisper", load)
        return ffmpeg, loaded

    return setup


# ---------- the model file ----------

def test_model_loads_with_the_pinned_scikit_learn():
    with warnings.catch_warnings():
        warnings.simplefilter("error")  # scikit-learn warns when the version is different
        bundle = joblib.load(find_highlights.MODEL_PATH)
    assert set(bundle) >= {"model", "features"}


def test_model_uses_content_features_only():
    features = joblib.load(find_highlights.MODEL_PATH)["features"]
    assert "position" not in features
    assert set(features) <= {"loud_mean", "loud_max", "loud_std", "loud_z", "spikes", "change_prev",
                             "words_per_sec", "talk_z", "hype", "laugh", "exclaim", "speech_ratio"}


def test_model_gives_one_finite_score_per_section():
    bundle = joblib.load(find_highlights.MODEL_PATH)
    table = pd.DataFrame(np.random.default_rng(1).normal(size=(100, len(bundle["features"]))), columns=bundle["features"])
    scores = bundle["model"].predict(table)
    assert scores.shape == (100,)
    assert np.isfinite(scores).all()
    assert len(set(scores)) > 1  # different moments get different scores
    assert (scores == bundle["model"].predict(table)).all()


# ---------- hype and laugh words ----------

@pytest.mark.parametrize("text, count", [
    ("bro no way", 2), ("let's go lets go", 2), ("oh my god the cops", 2), ("brother runs whatever", 0), ("", 0),
])
def test_hype_words(text, count):
    assert len(find_highlights.HYPE.findall(text)) == count


@pytest.mark.parametrize("text, count", [("haha", 1), ("hahaha lol", 2), ("he laughed", 1), ("lollipop what", 0), ("ha", 0)])
def test_laugh_words(text, count):
    assert len(find_highlights.LAUGH.findall(text)) == count


# ---------- features ----------

def read_csv(path):
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def test_features_match_training(fakes, monkeypatch, tmp_path):
    fakes()

    # Run the pipeline and keep the table it gives to the model.
    real = joblib.load(find_highlights.MODEL_PATH)
    tables = []

    class SpyModel:
        def predict(self, table):
            tables.append(table)
            return real["model"].predict(table)

    with monkeypatch.context() as m:
        m.setattr(joblib, "load", lambda path: {"model": SpyModel(), "features": real["features"]})
        run_pipeline("gta.mp4", 1, str(tmp_path / "out"))

    # Run the real training scripts on the same audio and the same transcript.
    for folder in ("labels", "audio", "transcripts"):
        (tmp_path / "data" / folder).mkdir(parents=True)
    heatmap = [{"start_time": j * SECONDS / 100, "end_time": (j + 1) * SECONDS / 100, "value": 0} for j in range(100)]
    (tmp_path / "data/labels/vid.json").write_text(json.dumps({"id": "vid", "title": "GTA", "heatmap": heatmap}))
    segments = [{**s, "text": s["text"].strip()} for s in TALKING]
    (tmp_path / "data/transcripts/vid.json").write_text(json.dumps({"language": "en", "segments": segments}))
    wavfile.write(tmp_path / "data/audio/vid.wav", SAMPLE_RATE, noise(SECONDS))
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(whisper, "load_model", lambda *args, **kwargs: None)  # the transcript is already there
    runpy.run_path(str(TRAINING / "collect_features.py"))
    training = runpy.run_path(str(TRAINING / "collect_speech.py"))
    assert find_highlights.HYPE.pattern == training["HYPE"].pattern
    assert find_highlights.LAUGH.pattern == training["LAUGH"].pattern
    sound, speech = read_csv("data/features.csv"), read_csv("data/speech_features.csv")
    assert len(sound) == len(speech) == len(tables[0]) == 100

    for feature in real["features"]:
        rows = sound if feature in sound[0] else speech
        expected = [float(row[feature]) for row in rows]
        np.testing.assert_allclose(tables[0][feature], expected, rtol=1e-6, atol=1e-6, err_msg=feature)
        assert len(set(expected)) > 1, f"{feature} never changes here, so this test could not notice a difference"


# ---------- run_pipeline ----------

def test_run_pipeline(fakes, tmp_path):
    ffmpeg, loaded = fakes()
    steps = []
    clips = run_pipeline("gta.mp4", 3, str(tmp_path), on_progress=lambda *args: steps.append(args))

    assert [(step, total) for step, total, message in steps] == [(i, 6) for i in range(1, 7)]
    assert loaded[0] == "base" and set(loaded[1:]) == {"small.en"}  # base for features, small.en for captions

    assert len(clips) == 3
    starts = [c["start"] for c in clips]
    assert starts == sorted(starts)
    for clip in clips:
        assert 0 <= clip["start"] <= SECONDS - 30
        assert clip["start"] <= clip["peak"] <= clip["start"] + 30
        assert 0.03 * SECONDS < clip["peak"] < 0.97 * SECONDS  # no intros or outros
        assert os.path.exists(clip["file"])
    peaks = [c["peak"] for c in clips]
    assert all(later - earlier > 30 for earlier, later in zip(peaks, peaks[1:]))

    assert json.loads((tmp_path / "highlights.json").read_text()) == clips
    assert not (tmp_path / "audio.wav").exists()
    assert len([c for c in ffmpeg.commands if c[-1].endswith(".mp4")]) == 3


def test_same_video_gives_the_same_clips(fakes, tmp_path):
    fakes()
    first, second = (run_pipeline("gta.mp4", 3, str(tmp_path)) for _ in range(2))
    assert first == second


def test_short_video_makes_fewer_clips(fakes, tmp_path):
    fakes(seconds=45, segments=[])
    assert 1 <= len(run_pipeline("gta.mp4", 10, str(tmp_path))) <= 2


def test_video_where_nobody_talks(fakes, tmp_path):
    fakes(segments=[])
    assert len(run_pipeline("gta.mp4", 3, str(tmp_path))) == 3


@pytest.fixture
def twelve_second_job(fakes, post_job, worker, client):
    fakes(seconds=12, segments=[])
    job_id = post_job(num_clips=1).json()["id"]
    worker.run_all()
    return client.get(f"/jobs/{job_id}").json()


def test_very_short_video_works(twelve_second_job):
    assert (twelve_second_job["status"], len(twelve_second_job["clips"])) == ("done", 1)


@pytest.mark.xfail(strict=True, raises=AssertionError,
                   reason="BUG: a video under 30 s gets a clip that says it ends at 30 s, after the video is over")
def test_clip_of_a_very_short_video_ends_with_the_video(twelve_second_job):
    assert twelve_second_job["clips"][0]["end"] <= 12


def test_command_line(monkeypatch, capsys):
    def fake_run(video, num_clips, output, on_progress):
        assert (video, num_clips, output) == ("gta.mp4", 2, "output")
        on_progress(1, 6, "Extracting audio")
        return [{"start": 430.0, "score": 0.398, "file": "output/clip_1.mp4"}]

    monkeypatch.setattr(find_highlights, "run_pipeline", fake_run)
    monkeypatch.setattr(sys, "argv", ["find_highlights.py", "gta.mp4", "2"])
    find_highlights.main()
    printed = capsys.readouterr().out
    assert "Step 1/6: Extracting audio..." in printed
    assert "clip_1.mp4   7:10 to 7:40   score 0.40" in printed


# ---------- Whisper ----------

def test_whisper_model_is_loaded_only_once(monkeypatch):
    loaded = []
    monkeypatch.setattr(whisper, "load_model", lambda name: loaded.append(name) or object())
    openai_whisper.cache_clear()
    try:
        assert openai_whisper("base") is openai_whisper("base")
        assert loaded == ["base"]
    finally:
        openai_whisper.cache_clear()  # do not leave the fake model behind for other tests


def test_captions_use_mlx_on_apple_silicon(monkeypatch, tmp_path):
    calls = []

    def transcribe(audio, **options):
        calls.append(options)
        return {"segments": [{"words": words("hello")}]}

    monkeypatch.setattr(find_highlights, "mlx_whisper", SimpleNamespace(transcribe=transcribe))
    find_highlights.write_captions(None, 30, str(tmp_path / "clip.srt"))
    assert calls == [{"path_or_hf_repo": "mlx-community/whisper-small.en-mlx", "fp16": True,
                      "language": "en", "word_timestamps": True}]
    assert "hello" in (tmp_path / "clip.srt").read_text(encoding="utf-8")


def test_features_never_use_mlx(fakes, monkeypatch, tmp_path):
    _, loaded = fakes()
    mlx = SimpleNamespace(transcribe=lambda audio, **options: {"segments": []})
    monkeypatch.setattr(find_highlights, "mlx_whisper", mlx)
    run_pipeline("gta.mp4", 1, str(tmp_path))
    assert loaded == ["base"]


# ---------- video_duration ----------

def test_video_duration(monkeypatch):
    commands = []

    def ffprobe(command, **options):
        commands.append((command, options))
        return SimpleNamespace(stdout="2146.133333\n")

    monkeypatch.setattr(subprocess, "run", ffprobe)
    assert video_duration("gta.mp4") == pytest.approx(2146.133333)
    command, options = commands[0]
    assert (command[0], command[-1], options["check"]) == ("ffprobe", "gta.mp4", True)


def test_video_duration_unknown(monkeypatch):
    monkeypatch.setattr(subprocess, "run", lambda command, **options: SimpleNamespace(stdout="N/A\n"))
    with pytest.raises(ValueError):
        video_duration("gta.mp4")


# ---------- make_clip (manual mode) ----------

def test_make_clip(fakes, tmp_path):
    ffmpeg, loaded = fakes(seconds=20)
    steps = []
    clip = make_clip("gta.mp4", 240, 260, str(tmp_path), on_progress=lambda *args: steps.append(args))
    assert clip == {"start": 240, "end": 260, "file": f"{tmp_path}/clip_1.mp4"}
    assert steps == [
        (1, 3, "Extracting audio from 4:00 to 4:20"),
        (2, 3, "Transcribing captions with Whisper small.en"),
        (3, 3, "Cutting the clip"),
    ]
    assert loaded == ["small.en"]
    for command in ffmpeg.commands:
        assert command[command.index("-ss") + 1] == "240"
        assert command[command.index("-t") + 1] == "20"
    assert not (tmp_path / "clip_audio.wav").exists()


@pytest.mark.parametrize("start, end", [(10, 10), (10, 5)])
def test_make_clip_end_must_be_after_start(start, end, tmp_path):
    with pytest.raises(ValueError, match="The end time must be after the start time"):
        make_clip("gta.mp4", start, end, str(tmp_path))
