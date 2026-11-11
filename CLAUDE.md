# ClipForge

## What this project is
AI clipping software for gaming videos (GTA first). A user gives it a long gameplay video, a trained highlight model finds the best moments, and the app cuts them into short clips with captions. Later: prompt based clipping ("find every police chase") and vertical 9:16 clips for TikTok and Shorts.

This is a team project for CS 4398 Software Engineering at Texas State (Fall 2026). Team of 3. I (Avi) am the project lead and own the AI model and pipeline. Deadline is about 4 weeks from mid November 2026.

## About me
* I'm still learning, so explain things simply and step by step.
* Before making big changes, tell me the plan in a few sentences.
* After each change, tell me exactly how to test it.
* When I write docs or messages, don't use hyphens or dashes in the writing.

## Machines
* **MacBook (M4):** main development laptop. Whisper runs on CPU here.
* **Acer Nitro 5 (GTX 1650, Windows):** used only for heavy jobs like collecting data and retraining. It holds the full `data/` folder (audio, transcripts, features). The Mac does NOT have `data/`.

## Environment (Mac)
* Python 3.11 venv inside the project: `source venv/bin/activate`
* FFmpeg installed from the `homebrew-ffmpeg/ffmpeg` tap because it needs libass for the `subtitles` filter. The default Homebrew FFmpeg does not have it.
* Packages: openai-whisper, yt-dlp, numpy, scipy, pandas, scikit-learn, joblib
* Backend packages: `pip install -r backend/requirements.txt` (fastapi, uvicorn, python-multipart)
* Mac only: `pip install mlx-whisper` makes captions about 2x faster (runs Whisper on the GPU). Without it the pipeline still works with openai-whisper.

## How the highlight model works
1. **Labels:** YouTube "Most Replayed" heatmaps from 103 GTA videos (100 sections per video, 10,300 rows), collected with yt-dlp.
2. **Sound features (per section):** loud_mean, loud_max, loud_std, loud_z (vs video average), spikes (jumps over 6 dB between half second frames), change_prev.
3. **Speech features (per section, from Whisper):** words_per_sec, talk_z, hype (hype word regex), laugh, exclaim, speech_ratio.
4. **Model:** scikit-learn GradientBoostingRegressor (300 trees, depth 3, learning rate 0.05).
5. **Evaluation:** 5 fold GroupKFold split by video. Metric = share of the model's top 5 sections per video that are in the real top 10 most replayed.

Results:
| Method | Score |
|---|---|
| Random | 10.3% |
| Loudest | 13.0% |
| Sound only | 25.5% |
| Sound + speech | 27.2% |
| Position only | 23.9% |
| **Final: content only, no position** | **26.8%** |

The final model (`models/highlight_model_final.pkl`) excludes `position` on purpose so it judges moments by content, not by where they are in the video. The pickle is a dict: `{"model": ..., "features": [...]}`.

**IMPORTANT:** feature code in the pipeline must match the training feature code exactly (same 100 sections, 0.5 s frames, same formulas, same regexes), or predictions will be wrong.

## Files
| File | Purpose |
|---|---|
| `backend/main.py` | FastAPI server. Run with `uvicorn backend.main:app --port 8000`, try it at `/docs` |
| `backend/static/index.html` | Demo web page served at `/` (plain HTML, CSS, and JS in one file, no build step). Temporary until the React frontend |
| `pipeline/find_highlights.py` | Full pipeline. `run_pipeline(video_path, num_clips, output_dir, on_progress)` returns the picked clips; also runs from the command line |
| `pipeline/manual_clip.py` | Manual mode. `make_clip(video_path, start, end, output_dir, on_progress)` cuts an exact range (seconds) with the same captions. `parse_time` turns `4:00`, `04:00`, or `1:04:00` into seconds |
| `pipeline/__init__.py` | Lets other code do `from pipeline import run_pipeline, make_clip, parse_time` |
| `pipeline/clip_test.py` | Cut a clip by time range and burn in captions |
| `training/get_heatmap.py` | Show top Most Replayed moments for one YouTube video |
| `training/collect_labels.py` | Collect Most Replayed labels (Acer) |
| `training/collect_features.py` | Sound features (Acer) |
| `training/collect_speech.py` | Whisper transcripts and speech features (Acer) |
| `training/train_model.py`, `training/train_model_v2.py` | Training and model comparison |
| `models/` | Trained model (committed to Git) |

Run all scripts from the project root, for example `python pipeline/find_highlights.py gta.mp4 3`. The training scripts use paths like `data/features.csv` relative to the root. The pipeline finds the model relative to its own file, so `run_pipeline` works from any folder.

`on_progress` is called as `on_progress(step, total_steps, message)` at each step (6 steps for AI mode, 3 for manual mode).

Both modes caption and cut clips with the same helpers in `find_highlights.py`: `write_captions` and `cut_with_captions`. Change captions there so both modes stay the same.

The pipeline uses two Whisper models on purpose:
* **Features:** Whisper `base` with auto language on the full video, exactly like `training/collect_speech.py`. Always openai-whisper with `fp16=False`. Do not change this unless you retrain the model on new transcripts. We tried mlx-whisper `base` here: it gave different transcripts (words_per_sec changed in 55 of 100 sections on gta.mp4) and different picks, so it is not allowed for features.
* **Captions:** Whisper `small.en` runs only on each picked clip, so captions are more accurate without slowing down the full video. On Apple Silicon it uses mlx-whisper (`mlx-community/whisper-small.en-mlx`, `fp16=True`), about 2x faster; elsewhere openai-whisper. It uses `word_timestamps=True`, and `caption_chunks` groups the words into captions of about 3 to 5 words that appear exactly when they are spoken (a pause over 0.8 s or the end of a sentence starts a new caption).
* **Cutting:** libx264 with `-preset superfast`. On the M4 it was 2.9x faster than the default preset at almost the same quality, and 2x faster than the Mac hardware encoder (`h264_videotoolbox`).

## Backend
* `POST /jobs` (upload `file`, `mode` = `ai` with optional `num_clips`, or `manual` with `start` and `end` like `4:00`), `GET /jobs/{id}` (status and step), `GET /jobs/{id}/clips/{n}` (download), `GET /jobs` (list).
* Manual times are checked before the job starts: bad format, end before start, or end past the video length all return 400 with a plain message.
* The demo page has two tabs, AI Highlights and Manual Clip.
* Job status is `queued`, `running`, `done`, or `failed`. `step` and `message` come from `on_progress`.
* Jobs are stored in a Python dict (no database yet), so they are lost when the server restarts. Files go in `jobs/<id>/` (input video plus `clips/`).
* One worker thread runs one job at a time on purpose, because Whisper uses the whole CPU.

`data/`, `output/`, and `jobs/` are gitignored. Never commit videos, audio, or `venv/`.

## Folder structure
Monorepo:
```
training/   pipeline/   models/   backend/   frontend/ (planned)
```

## Team workflow
* Never commit directly to `main`. Use branches: `feature/...`, `fix/...`, `docs/...`
* Push the branch and open a Pull Request, a teammate reviews and merges
* Small commits with clear messages

## Roadmap
1. Pipeline: video in, best clips with captions out (done, `pipeline/find_highlights.py`)
2. Reorganize into folders (done)
3. FastAPI backend: upload video, job status, download clips (basic version done in `backend/main.py`, jobs in memory)
4. React frontend: upload page, progress page, results page (Teammate 3)
5. Prompt box: an LLM reads the transcript and returns timestamps
6. Vertical 9:16 clips and caption styles
7. Improve the model: sound type detection (laughter, explosions, gunshots), more data, better Whisper model, skip cutscenes when picking AI highlights
   * **Cutscenes need a better signal (paused).** In `gta.mp4` and `test.mp4`, GTA V cutscenes fill the whole frame with no black bars, and the minimap is hidden (turned off, or covered by a webcam). So black bar checks (FFmpeg cropdetect) and HUD checks would not find them.
   * A good later option: a pretrained image model like CLIP that labels keyframes as "cutscene" or "gameplay" without training our own classifier. Reading only keyframes (`ffmpeg -skip_frame nokey`) takes about 4 s for the 35 minute `gta.mp4` (about one frame every 5 s, so about 4 per section).
8. Tests, deployment, demo
