"""check_link and download_video, with a fake yt-dlp so nothing is downloaded."""

import pytest
import yt_dlp

from backend import video_links
from backend.video_links import LinkError, check_link, download_video

URL = "https://www.youtube.com/watch?v=abc"
CANNOT_OPEN = "Could not open this link. Check that it is a public video on a site like YouTube or Twitch."
LIVE = "Live streams cannot be clipped. Wait until the stream has ended and use the video link."
PLAYLIST = "This link is a playlist. Paste the link of one video."


@pytest.fixture
def fake_ytdlp(monkeypatch):
    """fake_ytdlp(info) makes yt-dlp return info. fake_ytdlp(error=...) makes it fail."""

    def setup(info=None, error=None, on_download=None):
        class FakeYoutubeDL:
            def __init__(self, options):
                self.options = options

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def extract_info(self, url, download):
                assert download is False
                if error:
                    raise error
                return info

            def download(self, urls):
                if error:
                    raise error
                if on_download:
                    on_download(self.options)

        monkeypatch.setattr(video_links.yt_dlp, "YoutubeDL", FakeYoutubeDL)

    return setup


# ---------- check_link ----------

def test_good_link(fake_ytdlp):
    fake_ytdlp({"title": "GTA chase", "duration": 600})
    assert check_link(f"  {URL}  ") == {"title": "GTA chase", "duration": 600.0}


def test_video_without_a_title(fake_ytdlp):
    fake_ytdlp({"duration": 600})
    assert check_link(URL)["title"] == "video"


def test_exactly_three_hours_is_allowed(fake_ytdlp):
    fake_ytdlp({"title": "long", "duration": 3 * 60 * 60})
    assert check_link(URL)["duration"] == 10800


@pytest.mark.parametrize("url", [None, "", "youtube.com/watch?v=abc", "ftp://a.com/b.mp4", "file:///etc/passwd",
                                 "javascript:alert(1)", "https://a.com/" + "a" * 2000])
def test_not_a_link(url):
    with pytest.raises(LinkError, match="Paste a full video link that starts with https://"):
        check_link(url)


@pytest.mark.parametrize("info, message", [
    ({"_type": "playlist"}, PLAYLIST),
    ({"_type": "multi_video"}, PLAYLIST),
    ({"entries": []}, PLAYLIST),
    ({"is_live": True}, LIVE),
    ({"live_status": "is_upcoming"}, LIVE),
    ({"duration": None}, "Could not find out how long this video is, so it cannot be clipped."),
    ({"duration": 10801}, "This video is longer than 3 hours. Use a shorter video or cut it first."),
])
def test_links_that_cannot_be_clipped(fake_ytdlp, client, info, message):
    fake_ytdlp(info)
    response = client.post("/jobs", data={"url": URL})
    assert (response.status_code, response.json()) == (400, {"detail": message})


def test_private_or_deleted_video(fake_ytdlp, client):
    fake_ytdlp(error=yt_dlp.utils.DownloadError("Private video"))
    response = client.post("/jobs", data={"url": URL})
    assert (response.status_code, response.json()) == (400, {"detail": CANNOT_OPEN})


@pytest.mark.parametrize("url", ["http://localhost:8000/jobs", "http://127.0.0.1/a.mp4", "http://169.254.169.254/latest",
                                 "http://192.168.1.1/", "https://example.com/video.mp4"])
def test_local_addresses_and_plain_pages_are_refused(url):
    # Uses the real yt-dlp. The no_internet fixture fails this test if it tries to open the address.
    with pytest.raises(LinkError) as e:
        check_link(url)
    assert str(e.value) == CANNOT_OPEN


# ---------- download_video ----------

def test_download_returns_the_file_and_reports_percent(fake_ytdlp, tmp_path):
    def on_download(options):
        hook = options["progress_hooks"][0]
        hook({"status": "downloading", "total_bytes": 200, "downloaded_bytes": 50})
        hook({"status": "downloading"})  # size not known yet
        hook({"status": "finished", "total_bytes": 200})
        (tmp_path / "input.mp4").write_bytes(b"video")

    fake_ytdlp(on_download=on_download)
    percents = []
    path = download_video(URL, tmp_path, lambda percent, part: percents.append(percent))
    assert path == tmp_path / "input.mp4"
    assert percents == [25.0]


@pytest.mark.parametrize("error", [yt_dlp.utils.DownloadError("gone"), None])
def test_download_that_fails_or_makes_no_file(fake_ytdlp, tmp_path, error):
    fake_ytdlp(error=error)
    with pytest.raises(LinkError, match="The video could not be downloaded"):
        download_video(URL, tmp_path)
