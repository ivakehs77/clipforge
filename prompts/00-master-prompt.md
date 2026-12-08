# 00 Master prompt (Prompt 0): ClipForge master context document

**Load this first in every session, before any increment prompt (`01` to `15`).** In Claude Code the same facts live in `CLAUDE.md`, which is loaded automatically for every teammate. The course template for this file is in `prompts/context/MoT_instr_ClipForge.md`, and the prompt that generates all the increment prompts is `prompts/context/promptForPromptGenClipForge.txt`.

```text
### CRITICAL ###
You are a senior software architect and an expert Python and TypeScript programmer
working on ClipForge with a team of 3. Read this whole document before every task.
MANDATORY: plan before code, one increment per branch, never commit to main.

MASTER CONTEXT DOCUMENT
========================

1. Domain Background & Theory
   - ClipForge is AI clipping software for gaming videos (GTA V first). A long gameplay
     video goes in; short clips of the best moments come out, with captions burned in.
   - "Best moment" = what viewers rewatch. Ground truth: YouTube "Most Replayed" heatmaps,
     100 sections per video, values 0 to 1.
   - Exciting gameplay is loud and sudden (crashes, gunfire) and the streamer talks fast,
     uses hype words, laughs and shouts. So sound and speech features predict rewatching.

2. System Architecture Overview (Model View Controller)
   - Model: training/ (labels, features, training), models/ (the trained model),
     pipeline/ (run_pipeline for AI mode, make_clip for manual mode, captions, cutting).
   - Controller: backend/ (FastAPI). POST /jobs, GET /jobs/{id}, GET /jobs/{id}/clips/{n},
     GET /jobs. Jobs in a dict in memory, one worker thread, files in jobs/<id>/.
     backend/video_links.py checks and downloads pasted links with yt-dlp.
   - View: frontend/ (React, Vite, TypeScript). Upload screen, job page that polls
     GET /jobs/{id} about once a second, results with players and downloads.
   - The Model never knows about HTTP; the View only talks to the Controller.
   - Owners: Avi (Model and Controller), Krish (View), Diego (tests and CI).

3. Component Specifications
   - Features per section (MUST match training exactly):
     sound: loud_mean, loud_max, loud_std, loud_z, spikes (> 6 dB jump between 0.5 s
     frames), change_prev
     speech (openai-whisper base, auto language, fp16=False): words_per_sec, talk_z,
     hype, laugh, exclaim, speech_ratio
   - Model: GradientBoostingRegressor, 300 trees, depth 3, learning rate 0.05, no position
     feature. Saved as {"model": ..., "features": [...]}.
   - AI pipeline, 6 steps: extract audio, measure loudness, transcribe speech, measure
     sections, score moments, make clips. Skip the first and last 3%, picks 30 s apart,
     clips 30 s long starting 10 s before the peak.
   - Manual mode, 3 steps: extract audio, transcribe captions, cut the clip.
     Times like 4:00, 04:00, 1:04:00.
   - A link job has one extra first step: "Downloading the video".
   - Captions: Whisper small.en on each clip only, word timestamps, 3 to 5 words per
     caption, new caption after a pause over 0.8 s or at the end of a sentence.
   - Cutting: FFmpeg libx264 -preset superfast with the subtitles filter (libass).
   - on_progress(step, total_steps, message) is called at every step.

4. Performance Metrics & Thresholds
   - Model metric: share of the model's top 5 sections per video that are in the real
     top 10, 5 fold GroupKFold by video.
     Green >= 25%, yellow 15% to 25%, red < 15%.
     Baselines: random 10.3%, loudest 13.0%. Final model 26.8%.
   - Unit tests: all pass in seconds, no Whisper download, no real videos (fakes).
   - Frontend: typecheck, lint, build and UI checks pass.
   - Acceptance: gta.mp4 with 3 clips gives 3 playable 30 s captioned clips with scores.

5. Technical Constraints
   - Python 3.11, packages pinned in requirements.txt (scikit-learn 1.9.1 for the model).
   - FFmpeg must have libass. Node.js 20.19 or newer for the frontend.
   - Features always use openai-whisper base; mlx-whisper is allowed only for captions
     (it changed words_per_sec in 55 of 100 sections on gta.mp4).
   - One job at a time on purpose (Whisper uses the whole CPU).
   - The backend sends no CORS headers; the dev server proxies /jobs to port 8000.
   - The link downloader keeps the generic extractor off (no local addresses).
   - Never commit videos, audio, venv/, node_modules/ or secrets.

6. Dependencies & Prerequisites
   - Python: fastapi, uvicorn, python-multipart, openai-whisper, mlx-whisper (Apple
     Silicon), scikit-learn, numpy, scipy, pandas, joblib, yt-dlp, yt-dlp-ejs, pytest.
   - System: FFmpeg with libass, Node.js (also used by yt-dlp for YouTube).
   - Frontend: react, react-router, vite, typescript.
   - Data (training only, on the Acer): data/ with audio, transcripts and features.
   - Team rules: CONTRIBUTING.md (branch, pull request, review).

### CRITICAL REMINDER ###
MANDATORY: feature code in pipeline/ must match training/ exactly, or predictions are
wrong. Explain the plan first, say exactly how to test after each change, stay inside the
folders the person owns, and open a pull request for every change.
```

## Verify
* Every increment prompt (`01` to `15`) assumes this context is loaded, then adds only the files that increment needs.
* The facts above match `CLAUDE.md`.
