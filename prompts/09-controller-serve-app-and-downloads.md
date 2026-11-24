# 09 Serving the app, download names, and clip text

**MVC part:** Controller. **Became:** `frontend(path)`, `download_name`, `time_label`, `caption_text` in `backend/main.py`.

## Context
`CLAUDE.md`, `docs/api.md`, Krish's questions from Discord.

## Stage 1, plan (no code)
```text
You are a senior backend architect. Three needs: (1) serve the built React app from FastAPI
so everything runs on one port and a refresh on /job/<id> works, (2) download names that say
which video and which part, not clip_1.mp4 for every job, (3) give each clip the text that is
said in it. Signatures and one line docstrings only.
```

Plan we used:
```text
frontend(path) -> Response        "Serve frontend/dist: real files as they are, page routes as index.html."
time_label(seconds) -> str        "430 -> 7m10s (safe in file names, unlike ':')."
download_name(job, number) -> str "gta_clip1_7m10s_to_7m40s.mp4"
caption_text(srt_path, limit=220) -> str  "What is said in a clip, as one line, empty if nobody speaks."
```

## Stage 2, implement
```text
Register frontend() after every API route, so the API always wins. Never serve a file outside
frontend/dist, refuse a null byte, and answer 503 with build steps when there is no build.
In download_name keep only letters and numbers from the video name, and remove the extension
by hand so a "/" in a title is kept. caption_text reads only the lines after each "-->" line.
```

## Verify
* `/` and `/job/abc123` return the app, `/jobs` returns JSON, `/..%2F..%2Fbackend%2Fmain.py` returns only the app page.
* A video named `GTA V Funny Moments #3.mp4` downloads as `GTA_V_Funny_Moments_3_clip1_0m10s_to_1m04s.mp4`.

## From the real session
> "forget diego me and krish are gonna work on this Lets do it" (after the plan for Krish's questions 2 and 3: PR #15)

> "Merge and continue" (the design pass that added the quotes on clip cards: PR #19)
