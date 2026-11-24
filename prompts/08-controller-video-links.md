# 08 Video links instead of uploads

**MVC part:** Controller. **Became:** `backend/video_links.py` (`LinkError`, `check_link`, `download_video`) and the `url` field of `POST /jobs`.

## Context
`CLAUDE.md`, `docs/api.md`, prompt 07.

## Stage 1, plan (no code)
```text
You are a senior backend architect. Creators upload their own videos, but clippers want to
paste a link (YouTube, Twitch). Plan a module that checks a link before a job starts and
downloads the video as the job's first step. Signatures and one line docstrings only.
```

Plan we used:
```text
class LinkError(ValueError)           "A problem with the link, with a message for the user."
check_link(url) -> {"title", "duration"}   "Look the video up without downloading. Raises LinkError."
download_video(url, folder, on_percent=None) -> Path   "Download as MP4 (H.264 up to 1080p preferred)."
```

## Stage 2, implement
```text
Implement it with yt-dlp. Refuse: anything that does not start with http(s), plain web pages,
playlists, live streams, and videos over 3 hours, each with a clear message. Turn off yt-dlp's
generic extractor, so only real video sites work and nobody can point the server at a local
address. In create_job accept file or url (not both). A link job has one extra first step,
"Downloading the video (45%)", so every pipeline step moves up by one.
```

## Verify
* `pytest tests/test_video_links.py` passes (no internet is used in tests).
* `http://127.0.0.1:8000/jobs` as a link is refused. A playlist and a live stream are refused.
* A real 10:47 YouTube video gives 3 clips in about 1 minute, named after the video's title.

## From the real session
> "i have better idea insteda of uploadig a video can we make it just the link as well i mean the iuser can also have option to paste the video link its more easrier" (PR #18)

> "Cause yes for cerwators they can uplaod their original video and do clipping but but the clippers tehy will paste the link and do it"
