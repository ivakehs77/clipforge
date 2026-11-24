# Clip a video from a link (YouTube, Twitch VODs, and the other sites yt-dlp supports)
# instead of uploading the file.

import shutil
from pathlib import Path

import yt_dlp

MAX_URL_LENGTH = 2000
MAX_SECONDS = 3 * 60 * 60  # 3 hours: longer videos take too long to download and transcribe

# Prefer H.264 at 1080p or less (fast for FFmpeg to decode), then anything up to 1080p.
FORMAT = "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b"


class LinkError(ValueError):
    """A problem with the link, with a message that can be shown to the user."""


def _options(**extra):
    opts = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        # Only real video sites. The "generic" extractor would fetch any address,
        # which would let a link make this server request pages on its own network.
        "allowed_extractors": ["default", "-generic"],
        **extra,
    }
    # YouTube needs a JavaScript runtime. yt-dlp only looks for Deno by default.
    if shutil.which("node") and not shutil.which("deno"):
        opts["js_runtimes"] = {"node": {}}
    return opts


def check_link(url):
    """Look the video up without downloading it. Returns {"title", "duration"} or raises LinkError."""
    url = (url or "").strip()
    if not url.startswith(("http://", "https://")) or len(url) > MAX_URL_LENGTH:
        raise LinkError("Paste a full video link that starts with https://")
    try:
        with yt_dlp.YoutubeDL(_options()) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError:
        raise LinkError("Could not open this link. Check that it is a public video on a site like YouTube or Twitch.")
    if info.get("_type") in ("playlist", "multi_video") or "entries" in info:
        raise LinkError("This link is a playlist. Paste the link of one video.")
    if info.get("is_live") or info.get("live_status") in ("is_live", "is_upcoming"):
        raise LinkError("Live streams cannot be clipped. Wait until the stream has ended and use the video link.")
    duration = info.get("duration")
    if not duration:
        raise LinkError("Could not find out how long this video is, so it cannot be clipped.")
    if duration > MAX_SECONDS:
        raise LinkError("This video is longer than 3 hours. Use a shorter video or cut it first.")
    return {"title": info.get("title") or "video", "duration": float(duration)}


def download_video(url, folder, on_percent=None):
    """Download the video into folder as an MP4 and return its path."""
    folder = Path(folder)

    def hook(d):
        if on_percent and d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            if total:
                on_percent(d.get("downloaded_bytes", 0) / total * 100, d.get("info_dict", {}).get("format_id"))

    opts = _options(format=FORMAT, merge_output_format="mp4", outtmpl=str(folder / "input.%(ext)s"), progress_hooks=[hook])
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])
    except yt_dlp.utils.DownloadError:
        raise LinkError("The video could not be downloaded. Check the link and try again.")
    files = sorted(folder.glob("input.*"))
    if not files:
        raise LinkError("The video could not be downloaded. Check the link and try again.")
    return files[0]
