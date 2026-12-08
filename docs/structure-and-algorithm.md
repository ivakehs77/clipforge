# ClipForge structure and algorithm

ClipForge takes a long gameplay video (uploaded or from a link), finds the moments viewers are most likely to rewatch, and cuts them into short clips with word by word captions. A user can also cut an exact time range by hand.

This document has two parts:

1. **Structure:** how the system is split into parts, what each part does, and how a job moves through them.
2. **Algorithm:** how the highlight model was trained, and how the pipeline finds, captions, and cuts the clips.

---

## Part 1: Structure

### Architecture: Model, View, Controller

ClipForge follows MVC. Each part lives in its own folder and has one owner.

| Part | Folder | Language | What it does |
|---|---|---|---|
| **Model** | `pipeline/`, `models/`, `training/` | Python | The business logic: measures the video, scores every moment with the trained model, makes captions, cuts clips. Knows nothing about the web. |
| **Controller** | `backend/` | Python, FastAPI | Receives requests, checks them, runs jobs one at a time on a worker thread, reports progress as JSON, serves the clips and the web app. |
| **View** | `frontend/` | React, TypeScript | The screens: upload, progress, results. Talks to the Controller only through the HTTP API in `docs/api.md`. |

Rules that keep the parts apart:

* The View never imports Model code. It only calls the API.
* The Model never knows about HTTP. It gets a file path and returns a list of clips.
* The Controller is the only part that calls the Model (`run_pipeline` and `make_clip`).

```mermaid
flowchart LR
    subgraph View["View (frontend/)"]
        U[Upload screen] --> J[Job page]
    end
    subgraph Controller["Controller (backend/)"]
        API[FastAPI routes] --> Q[(jobs dict)]
        API --> W[Worker thread]
        W --> L[video_links.py<br/>yt-dlp]
    end
    subgraph Model["Model (pipeline/, models/)"]
        P[run_pipeline<br/>AI mode]
        M[make_clip<br/>manual mode]
        H[write_captions<br/>cut_with_captions]
        K[(highlight_model_final.pkl)]
        P --> H
        M --> H
        P --> K
    end
    U -- "POST /jobs" --> API
    J -- "GET /jobs/{id} every 1 s" --> API
    J -- "GET /jobs/{id}/clips/{n}" --> API
    W --> P
    W --> M
    P --> FF[FFmpeg, Whisper]
    H --> FF
```

<details><summary>Picture of this diagram (for viewers without Mermaid)</summary>

![structure-mvc](uml/images/structure-mvc.png)

</details>

### Folders and main files

```
clipforge/
  training/       Model (offline): collect labels and features, train and compare models
  models/         Model: the trained model file, highlight_model_final.pkl
  pipeline/       Model: find_highlights.py (AI mode), manual_clip.py (manual mode)
  backend/        Controller: main.py (API, jobs, worker), video_links.py (links)
  frontend/src/   View
    pages/        UploadPage, JobPage, NotFoundPage
    components/   FileDrop, LinkField, ModeTabs, TimeField, StepList, ClipCard, ResultsView, ...
    hooks/        useJob (asks for the job every second), useUploadJob, useRecentJobs, ...
    api/          client.ts (every API call), types.ts (Job, Clip)
    state/        server online check, the upload draft
  tests/          203 unit tests for the Model and Controller
  docs/           API docs, UML, statecharts, acceptance tests, this file
```

| File | Main functions or parts |
|---|---|
| `pipeline/find_highlights.py` | `run_pipeline`, `caption_chunks`, `write_captions`, `cut_with_captions`, `srt_time` |
| `pipeline/manual_clip.py` | `make_clip`, `parse_time`, `video_duration` |
| `backend/main.py` | `create_job` (POST /jobs), `get_job`, `list_jobs`, `get_clip`, `process` (the worker), `download_name`, `caption_text`, `frontend` |
| `backend/video_links.py` | `check_link`, `download_video`, `LinkError` |
| `frontend/src/hooks/useJob.ts` | Asks for the job every second until it is done or failed |
| `frontend/src/api/client.ts` | `createJob`, `getJob`, `listJobs`, clip URLs |

The full class diagrams are in `docs/uml/class-diagram.md`, and the statecharts are in `docs/uml/statecharts.md`.

### How a job moves through the system

```mermaid
sequenceDiagram
    actor User
    participant View as View (React)
    participant API as Controller (FastAPI)
    participant Worker as Worker thread
    participant Model as Model (pipeline)

    User->>View: choose a video or paste a link, press Start
    View->>API: POST /jobs (file or url, mode, num_clips or start and end)
    API->>API: check the input (type, mode, times, link)
    API-->>View: 201 job (status "queued")
    API->>Worker: submit(process, job_id)
    View->>View: go to /job/<id>
    loop every 1 s
        View->>API: GET /jobs/<id>
        API-->>View: status, step, total_steps, message
    end
    Worker->>Worker: download the video (link jobs only)
    Worker->>Model: run_pipeline or make_clip, with on_progress
    Model-->>Worker: on_progress(step, total, message)
    Model-->>Worker: clips (start, end, score, file)
    Worker->>Worker: status "done", read the caption text
    View->>API: GET /jobs/<id>
    API-->>View: status "done" and the clips
    User->>View: play or download a clip
    View->>API: GET /jobs/<id>/clips/<n>
    API-->>View: gta_clip1_7m10s_to_7m40s.mp4
```

<details><summary>Picture of this diagram (for viewers without Mermaid)</summary>

![structure-job-flow](uml/images/structure-job-flow.png)

</details>

Step by step:

1. **Start a job.** The View sends `POST /jobs` with either a file or a link, plus the mode.
2. **Check before starting.** The Controller refuses bad input right away with a plain message (status 400): not a video, both a file and a link, a bad time like `4`, an end before the start, an end past the video, a playlist, a live stream, a video over 3 hours. A link is looked up with yt-dlp (title and length) before the job is made.
3. **Queue.** The job is saved in a Python dict with status `queued` and handed to a worker that runs **one job at a time**, because Whisper uses the whole CPU. A second job waits in line.
4. **Run.** The worker sets status `running`. For a link it first downloads the video (one extra step). Then it calls the Model. The Model reports each step through `on_progress(step, total_steps, message)`, and the worker copies that into the job.
5. **Watch.** The job page asks `GET /jobs/<id>` every second and shows the steps. If the server stops answering, it asks every 2 seconds instead and says it is reconnecting, and the badge at the top turns to "Server offline".
6. **Finish.** The status becomes `done` (with the clips) or `failed` (with a message the user can read, for example "FFmpeg could not process this video").
7. **Download.** Each clip is served with a name made from the video and the times.

| Job status | Steps (AI) | Steps (manual) | Extra for a link |
|---|---|---|---|
| `queued`, `running`, `done`, `failed` | 6 | 3 | +1 (Downloading the video) |

Jobs live in memory, so they are forgotten when the server restarts. The View handles that: an old job page says "This job no longer exists", and recent jobs marks it "No longer on server".

---

## Part 2: Algorithm

### The idea

YouTube shows a **Most Replayed** graph for popular videos: it splits each video into 100 sections and gives each one a value from 0 to 1 for how often viewers rewatched it. That is a free label for "how good is this moment". We trained a model to predict it **from the sound and the speech alone**, so it works on any new video, even one nobody has watched yet.

### Training (offline, on the Acer)

| Step | Script | What it does |
|---|---|---|
| 1. Labels | `training/collect_labels.py` | Searches YouTube for GTA videos with a Most Replayed graph and saves the 100 values per video (yt-dlp). |
| 2. Sound features | `training/collect_features.py` | Downloads the audio and measures loudness every 0.5 s. |
| 3. Speech features | `training/collect_speech.py` | Transcribes with Whisper `base` and measures the speech in every section. |
| 4. Train and compare | `training/train_model.py`, `train_model_v2.py` | Trains and compares models, saves the final one. |

**Data:** 103 videos × 100 sections = **10,300 rows**, each with 12 features and one label.

**Model:** scikit-learn `GradientBoostingRegressor` with 300 trees, depth 3, and learning rate 0.05. Gradient boosting builds many small decision trees one after another, and each new tree fixes the mistakes of the trees before it.

**Evaluation:** 5 fold `GroupKFold` split **by video**, so the model is always tested on videos it has never seen. The score is: of the model's top 5 sections per video, what share are in that video's real top 10 most replayed.

| Method | Score |
|---|---|
| Random sections | 10.3% |
| The loudest sections | 13.0% |
| Sound features only | 25.5% |
| Sound and speech | 27.2% |
| Position in the video only | 23.9% |
| **Final model: content only, no position** | **26.8%** |

The final model is **2.6 times better than random** and **2 times better than "just pick the loudest part"**. Adding the position in the video scored a little higher (27.2%), but we removed it on purpose: position only says "the start and end of videos get rewatched", which is true on YouTube but says nothing about whether a moment is good. Without it, the model judges every moment by what happens in it.

### The 12 features

All features are measured per section (the video split into 100 equal parts), with loudness frames of 0.5 s.

| Feature | Formula (per section) | What it catches | Importance |
|---|---|---|---|
| `change_prev` | mean loudness minus the previous section's mean | something suddenly happening | 22.3% |
| `words_per_sec` | words spoken / section length | fast, excited talking | 14.1% |
| `talk_z` | words_per_sec compared to the video's average (z score) | more talking than usual for this streamer | 11.1% |
| `loud_std` | spread of loudness | lots of action | 10.3% |
| `loud_max` | loudest frame | the biggest bang | 10.2% |
| `loud_z` | mean loudness compared to the video's average (z score) | louder than usual for this video | 8.9% |
| `loud_mean` | average loudness in dB | loud overall | 7.8% |
| `exclaim` | number of "!" in the transcript | shouting | 5.8% |
| `speech_ratio` | share of the section with speech | someone is talking | 5.2% |
| `spikes` | jumps of more than 6 dB between frames | gunshots, crashes, screams | 2.0% |
| `hype` | hype words ("no way", "bro", "let's go", "cops", ...) | reactions | 1.7% |
| `laugh` | "haha", "lol", "laugh" | funny moments | 0.6% |

Importance is how much the trained model relies on each feature (from `feature_importances_`). The biggest signal is a **sudden change in loudness** followed by **how much the streamer talks**.

**Important rule:** the pipeline must compute every feature exactly like the training scripts (same 100 sections, same 0.5 s frames, same formulas, same word lists, same Whisper `base` model). If it does not, the model gets numbers it never saw in training and its picks are wrong. A unit test (`test_features_match_training`) checks this.

### AI mode: `run_pipeline` (6 steps)

```text
run_pipeline(video, num_clips):
  1. audio   = FFmpeg: video -> mono 16 kHz WAV
  2. db      = loudness in dB for every 0.5 s frame: 20 * log10(RMS)
  3. speech  = Whisper base transcript of the whole video (with start and end times)
  4. for each of the 100 sections:
         sound features from the db frames in the section
         speech features from the transcript parts that overlap it
            (a part that only half overlaps counts half)
     talk_z over all sections
  5. score   = model.predict(the 12 features) for every section
  6. picked  = []
     for each section from the highest score down:
         skip it if it is in the first or last 3% (intros and outros)
         peak = middle of the section
         skip it if it is within 30 s of a clip we already picked
         start = peak - 10 s (so the clip builds up to the moment), kept inside the video
         add {start, end = start + 30 s, score}
         stop when we have num_clips
     sort the picked clips by time
     for each clip:
         captions = Whisper small.en on the clip's 30 s of audio, word by word
         FFmpeg cuts the 30 s and burns in the captions
  return picked
```

Why the choices:

* **Skip the first and last 3%:** intros and outros ("subscribe", "see you next time") are rarely highlights.
* **At least 30 s apart:** so two clips never show the same moment.
* **Start 10 s before the peak:** viewers need the build up to understand the moment.
* **Two Whisper models:** `base` on the full video, because the features must match training. The more accurate `small.en` only on each 30 s clip, so captions are better without slowing down the whole video.

### Captions: `caption_chunks`

Whisper gives the time of every word. `caption_chunks` groups the words into short captions that appear exactly when they are said:

```text
for each word:
    if it has no space in front ("Let" + "'s"), it is the same word: keep it together
    start a new caption when:
        the caption already has 5 words, or
        there is a pause of more than 0.8 s, or
        the caption has at least 3 words and the last one ends with . ? ! or ,
```

`write_captions` writes them to an `.srt` file (times rounded to the millisecond), and `cut_with_captions` burns them into the video with FFmpeg's `subtitles` filter. A clip with no speech has an empty caption file, so the filter is skipped for it. Cutting uses `libx264 -preset superfast`, which was 2.9 times faster than the default with almost the same quality.

### Manual mode: `make_clip` (3 steps)

1. `parse_time` turns `4:00`, `04:00`, or `1:04:00` into seconds and refuses anything else (`4`, `4:60`, `1:60:00`) with a message.
2. Extract only that part of the audio and caption it with the same `write_captions`.
3. Cut it with the same `cut_with_captions`.

Both modes use the same caption and cutting helpers, so a manual clip looks exactly like an AI clip.

### Video links: `video_links.py`

* `check_link` looks the video up with yt-dlp without downloading it, and refuses playlists, live streams, videos without a length, and videos over 3 hours.
* `download_video` downloads H.264 up to 1080p when possible (fast for FFmpeg to read) and reports the percent.
* yt-dlp's "generic" extractor is turned off, so only real video sites work. Without that, a link could make the server request pages on its own network.

### How long it takes

The slow part is step 3 (Whisper `base` on the full video). Steps 4 and 5 take well under a second, because the model only scores 100 rows. Step 6 depends on the number of clips, since each one is captioned and cut on its own.

In the acceptance test on the MacBook (M4), the 35 minute `gta.mp4` with 3 clips finished in **1 min 12 s**, and it picked clips at 7:10, 14:19, and 23:37.

### Limits and next steps

* **Cutscenes:** GTA cutscenes can be loud and full of talking, so the model sometimes picks them. A pretrained image model (like CLIP) labeling keyframes as "cutscene" or "gameplay" is the planned fix.
* **Sound types:** the model hears "loud", not "explosion" or "laughter". A sound classifier would add better features.
* **More data:** 103 videos is small. More videos and other games would help.
* **Jobs in memory:** a restart forgets jobs. A small database would keep them.
