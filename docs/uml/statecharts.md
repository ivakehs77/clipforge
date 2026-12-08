# ClipForge statecharts

How the system changes state, drawn from the code (GitHub draws these Mermaid diagrams). Unlike `class-diagram.md`, this file is written by hand, so update it when the states in the code change.

| Statechart | Part of MVC | Code |
|---|---|---|
| 1. A job on the server | Controller and Model | `backend/main.py` (`create_job`, `process`), `pipeline/find_highlights.py`, `pipeline/manual_clip.py`, `backend/video_links.py` |
| 2. The job page | View | `frontend/src/hooks/useJob.ts`, `frontend/src/pages/JobPage.tsx` |
| 3. The upload screen | View | `frontend/src/pages/UploadPage.tsx`, `frontend/src/hooks/useUploadJob.ts` |

## 1. A job on the server

A request is checked before a job exists. Only a valid request makes a job, which then waits for the one worker thread. While it runs, the steps come from `on_progress(step, total_steps, message)`.

```mermaid
stateDiagram-v2
  direction TB
  state request <<choice>>
  [*] --> request : POST /jobs
  request --> [*] : not valid, answer 400 or 422, no job is made
  request --> Queued : valid, video saved or link looked up

  Queued --> Running : the worker is free (one job at a time)

  state Running {
    state source <<choice>>
    state mode <<choice>>
    [*] --> source
    source --> Downloading : source is link
    source --> mode : source is upload
    Downloading --> mode : video downloaded

    mode --> AI : mode is ai
    mode --> Manual : mode is manual

    state "AI Highlights (6 steps)" as AI {
      [*] --> ExtractAudio
      ExtractAudio --> MeasureLoudness
      MeasureLoudness --> TranscribeVideo : Whisper base, like training
      TranscribeVideo --> MeasureSections : 12 features for 100 sections
      MeasureSections --> ScoreSections : model predicts a score
      ScoreSections --> MakeClips : best N, no overlap, no intro or outro
      MakeClips --> [*] : captions with Whisper small.en, cut with FFmpeg
    }

    state "Manual Clip (3 steps)" as Manual {
      [*] --> ExtractClipAudio
      ExtractClipAudio --> TranscribeCaptions : Whisper small.en
      TranscribeCaptions --> CutClip : FFmpeg
      CutClip --> [*]
    }

    AI --> [*]
    Manual --> [*]
  }

  Running --> Done : clips saved
  Running --> Failed : link error, FFmpeg error, or any other error
  Done --> [*]
  Failed --> [*]

  note right of Queued
    Jobs live in memory.
    A server restart forgets every job,
    so GET /jobs/id then answers 404.
  end note
```

<details><summary>Picture of this diagram (for viewers without Mermaid)</summary>

![statechart-1-job-on-server](images/statechart-1-job-on-server.png)

</details>

| State | `status` in the API | `step` / `total_steps` |
|---|---|---|
| Queued | `queued` | 0 / 6 (AI), 0 / 3 (manual), one more for a link |
| Downloading | `running` | 1 / 7 or 1 / 4, message "Downloading the video (45%)" |
| AI steps | `running` | 1 to 6 of 6 (2 to 7 of 7 for a link) |
| Manual steps | `running` | 1 to 3 of 3 (2 to 4 of 4 for a link) |
| Done | `done` | `clips` is filled in |
| Failed | `failed` | `error` has a message for the user, `step` stays where it failed |

## 2. The job page

The page at `/job/<id>` asks the server for the job once a second, one request at a time, and stops asking when the job is done, failed, or unknown.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Loading : open /job/id

  Loading --> Queued : status queued
  Loading --> Running : status running
  Loading --> Results : status done
  Loading --> FailedView : status failed
  Loading --> NotFound : 404

  Queued --> Running : the worker started it
  Running --> Results : status done
  Running --> FailedView : status failed
  Queued --> NotFound : 404, server restarted
  Running --> NotFound : 404, server restarted

  state "Asking every 1 s" as Asking {
    [*] --> Answering
    Answering --> Trouble : 3 failed requests in a row
    Trouble --> Answering : next request works
  }

  Results --> [*] : Clip another video
  FailedView --> [*] : Back to upload, file kept unless the page was refreshed
  NotFound --> [*] : Upload a new video

  note right of Asking
    Runs while the page is Loading, Queued, or Running.
    Trouble shows "Having trouble reaching the server"
    and asks every 2 s instead of every 1 s.
  end note
```

<details><summary>Picture of this diagram (for viewers without Mermaid)</summary>

![statechart-2-job-page](images/statechart-2-job-page.png)

</details>

## 3. The upload screen

The upload screen has two parallel parts (regions): what video the user picked, and which mode tab is open. Start only works when both are valid.

```mermaid
stateDiagram-v2
  direction TB
  [*] --> Editing

  state Editing {
    [*] --> NoVideo
    NoVideo --> FileChosen : drop or pick a video file
    NoVideo --> LinkEntered : paste a link
    FileChosen --> LinkEntered : paste a link, the file is cleared
    LinkEntered --> FileChosen : pick a file, the link is cleared
    --
    [*] --> AIMode
    AIMode --> ManualMode : Manual Clip tab
    ManualMode --> AIMode : AI Highlights tab
  }

  state start <<choice>>
  Editing --> start : Start clicked
  start --> Editing : not ready, show what is missing
  start --> Uploading : file, and AI mode or valid times
  start --> CheckingLink : valid link, and AI mode or valid times

  Uploading --> Processing : file fully sent
  Uploading --> Editing : Cancel, file kept
  Processing --> JobPage : 201, job made
  CheckingLink --> JobPage : 201, job made
  Processing --> Editing : 400, message shown, file kept
  CheckingLink --> Editing : 400, message shown
  CheckingLink --> Editing : Cancel

  JobPage --> [*] : statechart 2

  note left of Uploading
    Shows the upload percent.
    Closing the tab now asks first,
    because the upload would be lost.
  end note
```

<details><summary>Picture of this diagram (for viewers without Mermaid)</summary>

![statechart-3-upload-screen](images/statechart-3-upload-screen.png)

</details>

"Valid times" means both times look like `4:00`, `04:00`, or `1:04:00`, the end is after the start, and (when the browser can read the video's length) the end is not past the video. The server checks the same rules again.
