"""Shared setup. pytest runs the autouse fixtures below around every test, so that no test can
download a Whisper model, use the internet, or write into the real jobs/ folder."""

import socket

import pytest
import whisper
from fastapi.testclient import TestClient

from backend import main
from pipeline import find_highlights


@pytest.fixture(autouse=True)
def no_whisper_models(monkeypatch):
    """Loading a real Whisper model would download hundreds of MB, so make it an error."""

    def blocked(*args, **kwargs):
        pytest.fail("This test tried to load a real Whisper model. Use FakeWhisper instead.")

    monkeypatch.setattr(whisper, "load_model", blocked)
    monkeypatch.setattr(find_highlights, "openai_whisper", blocked)
    # On Apple Silicon captions use mlx-whisper. Turn it off so every computer runs the same code.
    monkeypatch.setattr(find_highlights, "mlx_whisper", None)


@pytest.fixture(autouse=True)
def no_internet(monkeypatch):
    """Looking up any internet address is an error."""
    tried = []

    def blocked(address, *args, **kwargs):
        tried.append(address)
        raise OSError("The tests are not allowed to use the internet")

    monkeypatch.setattr(socket, "getaddrinfo", blocked)
    monkeypatch.setattr(socket, "create_connection", blocked)
    yield
    # Checked at the end, because yt-dlp catches the error above.
    assert tried == [], f"This test tried to use the internet: {tried}"


class FakeWorker:
    """Remembers jobs instead of running them in the background. Tests call run_all() to run them."""

    def __init__(self):
        self.waiting = []

    def submit(self, function, *args):
        self.waiting.append((function, args))

    def run_all(self):
        while self.waiting:
            function, args = self.waiting.pop(0)
            function(*args)


@pytest.fixture(autouse=True)
def worker(monkeypatch, tmp_path):
    """Every test starts with no jobs, a fake worker, and its own temporary folders."""
    fake = FakeWorker()
    monkeypatch.setattr(main, "worker", fake)
    monkeypatch.setattr(main, "jobs", {})
    monkeypatch.setattr(main, "JOBS_DIR", tmp_path / "jobs")
    monkeypatch.setattr(main, "FRONTEND_DIST", tmp_path / "dist")
    return fake


@pytest.fixture
def client():
    """Sends requests to the backend without starting a server. A crash shows up as a 500 answer."""
    return TestClient(main.app, raise_server_exceptions=False)


@pytest.fixture
def post_job(client):
    """post_job(mode="manual", ...) uploads a tiny fake video with these form fields."""

    def post(filename="gta.mp4", **fields):
        return client.post("/jobs", files={"file": (filename, b"not a real video")}, data=fields)

    return post
