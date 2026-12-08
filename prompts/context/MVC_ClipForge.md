# Model View Controller in ClipForge

A summary of the MVC architectural style as ClipForge uses it, with ASCII diagrams. The full description is in `docs/structure-and-algorithm.md`, and the class diagrams generated from the code are in `docs/uml/class-diagram.md`.

## Core components

| Part | Folders | What it does | What it must never do |
|---|---|---|---|
| **Model** | `training/`, `models/`, `pipeline/` | Holds the application logic: features, the trained model, picking moments, captions, cutting clips. Reports progress through a callback. | Know about HTTP, jobs or the browser |
| **Controller** | `backend/` | Maps user actions (HTTP requests) to Model calls. Checks input, creates jobs, runs one job at a time, serves clips. One endpoint per user action. | Do video or model work itself |
| **View** | `frontend/` | Renders the state of a job, sends user gestures (upload, start, download) to the Controller. | Call the Model directly, or trust its own checks only |

## Benefits we got from it

* Three people worked in parallel, each in their own folder, with few merge conflicts.
* The Model runs from the command line (`python pipeline/find_highlights.py gta.mp4 3`), so it was built and tested before any server or GUI existed.
* The View was built only against `docs/api.md`, even with a mock API, while the Controller was still changing.
* The Model and Controller have unit tests with fakes for FFmpeg, Whisper and the internet.

## Interaction pattern

```
┌──────────────────────────────────────────────────────────────┐
│ MODEL  (pipeline/)                                           │
│  - run_pipeline(video, num_clips, out, on_progress)          │
│  - make_clip(video, start, end, out, on_progress)            │
│  - the trained model: models/highlight_model_final.pkl       │
└──────────────┬──────────────────────────────▲────────────────┘
               │ on_progress(step, total, msg)│ method call
               │ and the list of clips        │ (in the worker thread)
               ▼                              │
┌──────────────────────────────────────────────────────────────┐
│ CONTROLLER  (backend/main.py, backend/video_links.py)        │
│  POST /jobs  GET /jobs/{id}  GET /jobs/{id}/clips/{n}        │
│  GET /jobs   jobs dict + one worker thread                   │
└──────────────▲──────────────────────────────┬────────────────┘
               │ user gestures (HTTP)         │ job state (JSON)
               │                              ▼
┌──────────────────────────────────────────────────────────────┐
│ VIEW  (frontend/)                                            │
│  UploadPage → JobPage (polls every 1 s) → ResultsView        │
└──────────────────────────────────────────────────────────────┘
```

## Communication flow for one job

```
User picks a video and presses "Find highlights"
        │
        ▼
┌─────────────┐  (1) POST /jobs (file or url, mode, num_clips)
│    VIEW     │──────────────────────────────────────────┐
└─────────────┘                                          ▼
        ▲                                         ┌─────────────┐
        │ (5) GET /jobs/{id} every second         │ CONTROLLER  │
        │     returns status, step, message       │ checks input│
        │     and finally the clips               │ queues job  │
        │                                         └──────┬──────┘
        │                                                │ (2) worker calls
        │                                                ▼
        │                                         ┌─────────────┐
        │                                         │    MODEL    │
        │      (4) job dict updated               │ run_pipeline│
        └──────────────────────────────────────── │ (3) on_progress
                                                  └─────────────┘
```

## How ClipForge differs from the classic (Java Swing) MVC

The classic MVC in the course notes is a **push** model: the Model notifies registered Views with events (Observer). A web app cannot push to the browser without extra machinery, so ClipForge uses **pull**:

* The Model "notifies" through the `on_progress` callback, which the Controller passes in and which writes into the job dict.
* The View asks for changes by polling `GET /jobs/{id}` about once a second.

The idea is the same: the Model stays unaware of which View or Controller uses it, and the View only shows what the Model reports.
