# ClipForge 🎬

**AI clipping software for gaming videos.** Give ClipForge a long gameplay video and it finds the best moments, cuts them into short clips, and adds captions automatically.

Built for CS 4398 Software Engineering at Texas State University (Fall 2026) by Avi (Abishek Puri), Krish, and Diego. The course deliverables (prompts, UML, statecharts, acceptance tests, unit tests) are listed in [Course deliverables](#course-deliverables).

## The idea

Clipping long streams and gameplay videos by hand takes hours. ClipForge does it automatically using a highlight prediction model trained on what real viewers actually rewatch. With GTA 6 launching in November 2026, gaming clips are about to be everywhere, so the project focuses on GTA content first.

## Features

| Feature | Status |
|---|---|
| Cut clips by time range | ✅ Working |
| Auto captions (Whisper) | ✅ Working |
| Highlight prediction model | ✅ Trained |
| Full pipeline: video in, best clips out | ✅ Working |
| Backend server (FastAPI) | ✅ Working (jobs in memory) |
| Web app: upload, progress, download | ✅ Working (React) |
| Paste a video link instead of uploading | ✅ Working (yt-dlp) |
| Unit tests and CI on every pull request | ✅ Working (pytest, GitHub Actions) |
| Acceptance tests with screenshots | ✅ 29 of 29 checks passed |
| Prompt box ("find every police chase") | ⬜ Planned |
| Vertical 9:16 clips for TikTok and Shorts | ⬜ Planned |

## How the highlight model works

1. **Labels:** YouTube's "Most Replayed" graph shows which parts of a video viewers rewatch the most. We collected this data from 103 GTA gameplay videos (10,300 labeled moments).
2. **Features:** for every moment, we measure the sound (loudness, sudden spikes, change from the moment before) and the speech (talking speed, hype words, laughing, shouting) using FFmpeg and Whisper.
3. **Training:** a Gradient Boosting model learns which features predict a highly rewatched moment.
4. **Prediction:** the model can then score moments in brand new videos that have no Most Replayed data yet.

### Results

Tested with 5 fold cross validation, split by video so the model is always tested on videos it has never seen. The score shows how often the model's top 5 picks land in a video's real top 10 most replayed moments.

| Method | Score |
|---|---|
| Random guessing | 10.3% |
| Just pick the loudest moments | 13.0% |
| Model v1: sound only | 25.5% |
| Model v2: sound + speech | 27.2% |
| **Final model: sound + speech, no position** | **26.8%** |

The final model ignores *where* a moment is in the video and predicts highlights only from what it hears, so it does not just pick intros.

## Tech stack

Python, FFmpeg, OpenAI Whisper, MLX Whisper (Apple Silicon, captions only), PyTorch (CUDA), scikit-learn, pandas, yt-dlp, FastAPI, React, TypeScript, Vite. Tests: pytest and GitHub Actions.

## Working on ClipForge (team)

| Person | Owns |
|---|---|
| Avi (Abishek Puri, project lead) | AI model, training, pipeline, backend: `training/`, `models/`, `pipeline/`, `backend/` |
| Krish | React frontend: `frontend/` |
| Diego | Unit tests and CI: `tests/`, `.github/`, and the UML class diagram generator |

New to the project? Start with [CONTRIBUTING.md](CONTRIBUTING.md): setup, branches, pull requests, and who owns which folder. The backend API is described in [docs/api.md](docs/api.md), and the React frontend plan is in [docs/frontend-brief.md](docs/frontend-brief.md).

## Setup

Mac or Windows (full steps in [CONTRIBUTING.md](CONTRIBUTING.md)):

```
git clone https://github.com/ivakehs77/clipforge.git
cd clipforge
python3.11 -m venv venv
source venv/bin/activate        (Windows: .\venv\Scripts\activate)
pip install -r requirements.txt
pip install -r tests/requirements.txt     (only needed to run the tests)
```

On a Mac with Apple Silicon this also installs MLX Whisper, which makes captions about 2x faster.

### Training machine (Windows with an NVIDIA GPU)

Requirements: Python 3.11+, an NVIDIA GPU is recommended for Whisper.

```
winget install Gyan.FFmpeg
winget install DenoLand.Deno
git clone https://github.com/ivakehs77/clipforge.git
cd clipforge
python -m venv venv
.\venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
pip install -r requirements.txt
```

Check that your GPU is detected:
```
python -c "import torch; print(torch.cuda.is_available())"
```

## Project structure

```
backend/     FastAPI server: upload a video, track the job, download clips
frontend/    React web app (see "Frontend" below)
pipeline/    turns a video into captioned highlight clips
training/    collects the dataset and trains the highlight model
models/      the trained model used by the pipeline
tests/       pytest unit tests for the Model and the Controller (see "Testing" below)
.github/     GitHub Actions: runs the tests and the UML check on every pull request
docs/        API reference, frontend plan, UML, statecharts, acceptance tests, structure and algorithm
prompts/     Module of Thought prompts and the real session logs
```

Run every script from the project root (the `clipforge` folder), not from inside these folders.

## Making clips

From the command line:

```
python pipeline/find_highlights.py gta.mp4 3
```

The number is how many clips you want (default 3). Clips, caption files, and `highlights.json` are saved to `output/`. Use `--output some_folder` to save them somewhere else.

The full video is transcribed with Whisper `base`, the same model used to build the training data, so the model sees the same kind of features it learned from. Captions are made with the more accurate Whisper `small.en`, but only for the picked clips (on Apple Silicon with MLX Whisper, which runs on the GPU). They use word timestamps, so each caption is a short chunk of 3 to 5 words that appears exactly when those words are spoken.

From Python code (for example the backend):

```python
from pipeline import run_pipeline

def show(step, total, message):
    print(f"{step}/{total} {message}")

clips = run_pipeline("gta.mp4", num_clips=3, output_dir="output", on_progress=show)
```

`run_pipeline` returns a list of clips, each with `start`, `peak`, `score`, and `file`. `on_progress` is optional and is called at each of the 6 steps, which is useful for a progress bar.

## Backend

The backend runs the pipeline for you as a background job, so a web app can upload a video, show progress, and download the clips.

The backend packages are already included in `requirements.txt`. Start the server from the project root:

```
uvicorn backend.main:app --port 8000
```

Open http://localhost:8000 for the web app (build it once first with `cd frontend && npm install && npm run build`). It has two tabs: **AI Highlights** (pick how many clips and let the model choose) and **Manual Clip** (type a start and end time like 4:00 to 7:00). You can drop in a video file or **paste a video link** (YouTube, Twitch, and most video sites), and the server downloads it for you. Both modes cut clips with the same short word by word captions. Watch the progress, then play or download the clips. Downloads are named after the video and the time range, like `gta_clip1_7m10s_to_7m40s.mp4`. To work on the frontend itself, see "Frontend" below.

Open http://localhost:8000/docs to try every endpoint in the browser.

| Endpoint | What it does |
|---|---|
| `POST /jobs` | Upload a video (form field `file`) or paste a link (form field `url`) and start a job. Returns the new job with its `id`. With `mode=ai` (default) the model picks `num_clips` clips (default 3). With `mode=manual` you get exactly the part from `start` to `end`, for example `start=4:00` and `end=7:00` (`04:00` and `1:04:00` work too) |
| `GET /jobs/{id}` | Job status (`queued`, `running`, `done`, `failed`), current `step` out of `total_steps`, and `message` |
| `GET /jobs/{id}/clips/{n}` | Download clip number `n` (starts at 1) once the job is `done` |
| `GET /jobs` | All jobs since the server started, newest first |

Jobs run one at a time, so a second upload waits as `queued` until the first one finishes. Jobs are kept in memory and are forgotten when the server restarts. The uploaded video and the clips are saved in `jobs/<id>/`, which is not stored on GitHub.

Test it from a second terminal:

```
curl -F "file=@gta.mp4" -F "num_clips=3" http://localhost:8000/jobs
curl -F "file=@gta.mp4" -F "mode=manual" -F "start=4:00" -F "end=7:00" http://localhost:8000/jobs
curl -F "url=https://www.youtube.com/watch?v=VIDEO_ID" -F "num_clips=3" http://localhost:8000/jobs
curl http://localhost:8000/jobs/PASTE_JOB_ID
curl -o clip_1.mp4 http://localhost:8000/jobs/PASTE_JOB_ID/clips/1
```

## Frontend

The React web app is in `frontend/` (React, TypeScript, and Vite). It needs Node.js 20.19 or newer. Unlike the Python scripts, the frontend commands run from inside the `frontend/` folder.

Install once:

```
cd frontend
npm install
```

Run both servers, each in its own terminal:

```
uvicorn backend.main:app --port 8000      (project root, venv active)
npm run dev                               (frontend/, opens on http://localhost:5173)
```

The backend sends no CORS headers, so the Vite dev server forwards `/jobs` calls to port 8000 (see `frontend/vite.config.ts`). Open http://localhost:5173, not port 8000. The small dot in the page header shows whether the backend answers.

The upload screen also lists your **recent jobs**. The backend forgets its jobs when it restarts, so the browser keeps its own short list (in localStorage, up to 10 jobs, with a Clear list button) and asks the server about each one, showing "No longer on server" for the ones it has forgotten.

Page addresses: `/` is the upload screen and `/job/:id` is a job. They are `/job`, not `/jobs`, on purpose, so only the API calls go to the backend and a refresh on a job page still loads the app.

| Command (in `frontend/`) | What it does |
|---|---|
| `npm run dev` | Dev server with the real backend |
| `npm run dev:mock` | Dev server with a fake backend, no Python and no real video needed (see below) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Lint |
| `npm run build` | Typecheck and build for production into `frontend/dist/` |
| `npm run mock:sample` | Make the 2 second sample clip the mock serves (needs FFmpeg) |
| `npm run check:ui` | Browser check: drives the app in a headless Chrome and fails on console errors, React warnings, uncaught errors, or failed requests (see below) |

**Mock API.** `npm run dev:mock` (or `VITE_MOCK_API=1 npm run dev`) answers the 4 endpoints from `docs/api.md` with fake jobs, so you can test failures, 404s, and slow steps without waiting for Whisper. It only exists in the dev server. Run `npm run mock:sample` once first: finished jobs serve `frontend/mock/sample.mp4` as every clip. It is ignored by Git like all videos, and without it clip requests return a 404 with a hint. Any small file named like a video works as an upload. The start of the file name picks what happens:

| File name starts with | What the mock does |
|---|---|
| `fail` | The job fails at step 2 with an error message |
| `slow` | Steps take about 10 seconds, and the upload answer is delayed |
| `queue` | The job waits about 15 seconds as `queued` first |
| `empty` | The job finishes `done` with no clips |
| `short` | AI mode makes one clip fewer than asked for |
| `bad` | Manual mode only: 400 "FFmpeg could not read this video" |
| anything else | A quick normal run |

**Browser check.** `npm run check:ui` starts the dev server with the mock API, opens the app in a headless Chrome (the one already installed on your computer, nothing is downloaded), clicks through the screens, and fails if anything shows up that you would only see in the browser console. It needs `npm run mock:sample` once. To check against the real backend, start it and run `npm run check:ui -- --real --video path/to/video.mp4` (this runs a real job). Add `--only some words` to run only the checks whose name has those words. (The real check that an old job is gone after a backend restart also needs `--job-id` of a job from before the restart.) The checks are in `frontend/e2e/scenarios/`.

Like the real backend, the mock runs one job at a time, so a second upload waits as `queued`. The pretend video is 35:46 long. `POST /jobs/__restart` makes the mock forget every job, like a backend restart.

## Testing

**Unit tests.** About 200 pytest tests in `tests/` check the Model (`pipeline/` and the trained model) and the Controller (`backend/`). They run in seconds, because FFmpeg, Whisper, and the internet are replaced with fakes, while the trained model is the real one. One test, `test_features_match_training`, runs the real training scripts and the pipeline on the same audio and checks that all 12 features match. [tests/README.md](tests/README.md) maps every test file to its part of MVC.

```
pip install -r requirements.txt -r tests/requirements.txt
python -m pytest
```

**CI.** [.github/workflows/tests.yml](.github/workflows/tests.yml) runs on every pull request: the unit tests (with CPU only PyTorch, to keep the install small), and a check that fails when [docs/uml/class-diagram.md](docs/uml/class-diagram.md) is out of date. After adding, renaming, or removing functions, classes, or imports, run `python docs/uml/generate_uml.py`.

**Acceptance tests.** `node docs/acceptance-tests/run_acceptance.mjs --video gta.mp4` runs the real app in Chrome through AT1 to AT6 and saves a screenshot of every screen. The report is [docs/acceptance-tests/README.md](docs/acceptance-tests/README.md).

## Scripts

| Script | What it does |
|---|---|
| `pipeline/find_highlights.py` | Full pipeline: video in, the model picks the best moments, captioned clips out |
| `pipeline/manual_clip.py` | Cuts an exact time range with the same word by word captions (`make_clip`, `parse_time`) |
| `pipeline/clip_test.py` | Cuts a clip and burns in captions. Usage: `python pipeline/clip_test.py video.mp4 0:10 0:40` |
| `training/get_heatmap.py` | Shows the top 5 most replayed moments of a YouTube video |
| `training/collect_labels.py` | Searches YouTube and saves Most Replayed data for many videos |
| `training/collect_features.py` | Downloads audio and measures sound features for every moment |
| `training/collect_speech.py` | Transcribes audio with Whisper and measures speech features |
| `training/train_model.py` | First model (sound only, single test split) |
| `training/train_model_v2.py` | Compares model versions with cross validation and saves the final model |

## Rebuilding the dataset

The `data/` folder is not stored on GitHub because the audio files are large. To rebuild it, run these in order from the project root:

```
python training/collect_labels.py
python training/collect_features.py
python training/collect_speech.py
python training/train_model_v2.py
```

`collect_features.py` and `collect_speech.py` can take a few hours. All of them can be stopped and rerun, and they continue where they left off.

## Course deliverables

| Deliverable | Where |
|---|---|
| Prompts (Module of Thought) | [prompts/](prompts/): master prompt `00`, prompts `01` to `15` (with `14a` to `14d` for the unit tests by feature), `context/`, and the guide [prompts/README.md](prompts/README.md) |
| Real session logs | [prompts/session-log.md](prompts/session-log.md) (Avi) and [prompts/session-log-diego.md](prompts/session-log-diego.md) (Diego) |
| Acceptance tests with screenshots | [docs/acceptance-tests/README.md](docs/acceptance-tests/README.md) |
| UML class diagram | [docs/uml/class-diagram.md](docs/uml/class-diagram.md) (generated from the code by `docs/uml/generate_uml.py`) |
| Statecharts | [docs/uml/statecharts.md](docs/uml/statecharts.md) |
| Structure and algorithm | [docs/structure-and-algorithm.md](docs/structure-and-algorithm.md) |
| API docs | [docs/api.md](docs/api.md), and the live docs at http://localhost:8000/docs |
| Unit tests | [tests/](tests/) (see "Testing" above) |

PNG pictures of every diagram are in [docs/uml/images/](docs/uml/images/).

## Roadmap

1. ✅ Pipeline script: any video in, top clips with captions out
2. ✅ FastAPI backend with a job queue for long videos
3. ✅ React web app
4. ✅ Unit tests, CI, and acceptance tests
5. ⬜ Prompt based clipping
6. ⬜ Vertical clips and caption styles
7. ⬜ Better model: sound type detection (laughter, explosions, gunshots), more training data, and skipping cutscenes


## Note

This is an educational project. YouTube data is used only for research and model training. Users should only clip videos they own or have permission to use.