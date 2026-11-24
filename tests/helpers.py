"""Small helpers used by more than one test file."""

from types import SimpleNamespace

import numpy as np
from scipy.io import wavfile

SAMPLE_RATE = 16000


def word(text, start, end):
    """One word the way Whisper returns it (a new word starts with a space)."""
    return {"word": text, "start": start, "end": end}


def words(text, seconds_each=0.3):
    """Turn "hello there" into Whisper words, one after another with no pauses."""
    return [word(f" {w}", i * seconds_each, (i + 1) * seconds_each) for i, w in enumerate(text.split())]


class FakeWhisper:
    """Stands in for a Whisper model: transcribe() returns whatever the test prepared."""

    def __init__(self, segments):
        self.segments = segments
        self.options = None

    def transcribe(self, audio, **options):
        self.options = options
        return {"language": "en", "segments": self.segments}


class FakeFFmpeg:
    """Stands in for subprocess.run. Writes a prepared .wav or a tiny fake .mp4, and remembers each command."""

    def __init__(self, samples):
        self.samples = samples
        self.commands = []

    def __call__(self, command, **kwargs):
        self.commands.append(command)
        if command[-1].endswith(".wav"):
            wavfile.write(command[-1], SAMPLE_RATE, self.samples)
        else:
            with open(command[-1], "wb") as f:
                f.write(b"fake video")
        return SimpleNamespace(returncode=0, stdout="", stderr="")


def noise(seconds):
    """Made up 16 kHz game audio that gets louder and quieter. Always the same, so tests are repeatable."""
    rng = np.random.default_rng(4398)
    volume = np.repeat(rng.uniform(0.005, 0.5, int(seconds * 2)), SAMPLE_RATE // 2)
    return (rng.standard_normal(len(volume)) * volume * 8000).clip(-32000, 32000).astype(np.int16)
