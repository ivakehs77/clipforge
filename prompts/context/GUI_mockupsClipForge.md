# ASCII GUI mockups for ClipForge

These mockups are the screens described in `ClipForgeReqPrompt.txt`. They match the real app; the screenshots of every screen are in `docs/acceptance-tests/screenshots/`.

ClipForge is a web app, so every screen is one page in the browser with the same header (logo, name, and the server badge) and footer.

## 1. Upload screen, AI Highlights tab

```
┌──────────────────────────────────────────────────────────────────┐
│ [▶] ClipForge                                  ● Server online   │
│     AI highlight clips for gameplay videos                       │
├──────────────────────────────────────────────────────────────────┤
│                     ( ClipForge for creators )                   │
│              Turn hours of gameplay into                         │
│                 clips worth posting.                             │
│   Drop in a long video. ClipForge finds the moments viewers      │
│   rewatch, cuts them into short clips, and adds captions.        │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │            [ AI Highlights ]  [ Manual Clip ]              │  │
│  │                                                            │  │
│  │  Upload a video                                            │  │
│  │  The model listens for the loudest, most hyped moments...  │  │
│  │  ┌──────────────────────────────────────────────────────┐  │  │
│  │  │                        ⇪                             │  │  │
│  │  │                     gta.mp4                          │  │  │
│  │  │     806 MB · 35:46 long · choose a different file    │  │  │
│  │  └──────────────────────────────────────────────────────┘  │  │
│  │  ──────────────────── OR PASTE A LINK ──────────────────── │  │
│  │  ┌──────────────────────────────────────────────────────┐  │  │
│  │  │ 🔗 https://www.youtube.com/watch?v=...               │  │  │
│  │  └──────────────────────────────────────────────────────┘  │  │
│  │  YouTube, Twitch, and most video sites.                    │  │
│  │                                                            │  │
│  │  How many clips                 3   ┌──────────────────┐   │  │
│  │  ━━━━━━━●─────────────────────      │ Find highlights  │   │  │
│  │                                     └──────────────────┘   │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  RECENT JOBS                                         Clear list  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ gta.mp4                                  [DONE · 3 CLIPS]  │  │
│  │ AI Highlights · 1 min ago                                  │  │
│  └────────────────────────────────────────────────────────────┘  │
├──────────────────────────────────────────────────────────────────┤
│                 ClipForge · CS 4398 · Texas State                │
└──────────────────────────────────────────────────────────────────┘
```

## 2. Upload screen, Manual Clip tab (with a time error)

```
┌────────────────────────────────────────────────────────────┐
│            [ AI Highlights ]  [ Manual Clip ]              │
│                                                            │
│  Upload a video                                            │
│  Type a start and end time to get exactly that part...     │
│  ┌──────────────────────────────────────────────────────┐  │
│  │                  short_test.mp4                      │  │
│  │       75 MB · 3:00 long · choose a different file    │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                            │
│  Start                    End                              │
│  ┌──────────────┐   to   ┌──────────────┐                  │
│  │ 4            │        │ 2:00         │                  │
│  └──────────────┘        └──────────────┘                  │
│  4 is not a time. Use minutes:seconds like 4:00,           │
│  or hours:minutes:seconds like 1:04:00.                    │
│                                         ┌──────────────┐   │
│  Enter a valid start and end time       │  Make clip   │   │
│  to continue.                           └──────────────┘   │
│                                          (grayed out)      │
└────────────────────────────────────────────────────────────┘
```

**Variant, end past the video:** the message under End says the video is only 3:00 long, and **Make clip** stays grayed out.

## 3. Job page, running

```
┌────────────────────────────────────────────────────────────────┐
│  Finding highlights                                 [RUNNING]  │
│  gta.mp4                                                       │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━──────────────────────────── │
│  Step 3 of 6: Transcribing 35:46 of audio with Whisper base    │
│  (the slow part)                                         0:02  │
│                                                                │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐         │
│  │ ✓ Extracting  │ │ ✓ Measuring   │ │ 3 Transcribing│         │
│  │   audio       │ │   loudness    │ │   speech      │         │
│  └───────────────┘ └───────────────┘ └───────────────┘         │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐         │
│  │ 4 Measuring   │ │ 5 Scoring     │ │ 6 Making      │         │
│  │   sections    │ │   moments     │ │   clips       │         │
│  └───────────────┘ └───────────────┘ └───────────────┘         │
│                                                                │
│  ┌───────────────────────┐  This one keeps running. The next   │
│  │ Upload another video  │  video waits in line.               │
│  └───────────────────────┘                                     │
└────────────────────────────────────────────────────────────────┘
```

**Variant, Manual Clip:** title "Making your clip" and 3 steps: Extracting audio, Transcribing captions, Cutting the clip.

**Variant, pasted link:** one more first step, "Downloading video", so "Step 1 of 7: Downloading the video (42%)".

**Variant, queued:** badge [QUEUED] and "Waiting for another video to finish".

## 4. Job page, results

```
┌──────────────────────────────────────────────────────────────────┐
│  Your clips are ready                                            │
│  3 clips from gta.mp4 · took 1:12          ┌───────────────────┐ │
│                                            │ Clip another video│ │
│                                            └───────────────────┘ │
│  ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐  │
│  │ ▶ ━━━━──── 0:30  │ │ ▶ ━━━━──── 0:30  │ │[Top pick]        │  │
│  │   (captions)     │ │   (captions)     │ │ ▶ ━━━━──── 0:30  │  │
│  ├──────────────────┤ ├──────────────────┤ ├──────────────────┤  │
│  │ Clip 1 [score    │ │ Clip 2 [score    │ │ Clip 3 [score    │  │
│  │         0.40]    │ │         0.34]    │ │         0.51]    │  │
│  │ 7:10 to 7:40     │ │ 14:19 to 14:49   │ │ 23:37 to 24:07   │  │
│  │ "my turn to stop │ │ "If you were to  │ │ "Jesus, that ... │  │
│  │  at Frisk..."    │ │  connect a tow.."│ │  ..."            │  │
│  │ ┌──────────────┐ │ │ ┌──────────────┐ │ │ ┌──────────────┐ │  │
│  │ │ ⤓ Download   │ │ │ │ ⤓ Download   │ │ │ │ ⤓ Download   │ │  │
│  │ └──────────────┘ │ │ └──────────────┘ │ │ └──────────────┘ │  │
│  └──────────────────┘ └──────────────────┘ └──────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

**Variant, Manual Clip:** one card with no score badge (scores are only for AI picks).

## 5. Error and warning screens

### Not a video (before uploading)
```
┌──────────────────────────────────────────────────────┐
│                        ⇪                             │
│            Drop your gameplay video here             │
│   or click to choose a file (MP4, MOV, MKV, WEBM)    │
└──────────────────────────────────────────────────────┘
 notes.txt is not a video. Choose an .mp4, .mov, .mkv,
 .webm file.
                                  ┌──────────────────┐
 Choose a video or paste a link   │ Find highlights  │
 to continue.                     └──────────────────┘
                                     (grayed out)
```

### Failed job
```
┌────────────────────────────────────────────────────────────┐
│  Finding highlights                              [FAILED]  │
│  broken.mp4                                                │
│  ━━━━━━──────────────────────────────────────────────────  │
│  Extracting audio                                    0:00  │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐     │
│  │ ! Extracting  │ │ 2 Measuring   │ │ 3 Transcribing│ ... │
│  │   audio       │ │   loudness    │ │   speech      │     │
│  └───────────────┘ └───────────────┘ └───────────────┘     │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ FFmpeg could not process this video. Check that it   │  │
│  │ is a valid video file.                               │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────┐  Your video and times are kept, so   │
│  │ Back to upload   │  you can fix them and try again.     │
│  └──────────────────┘                                      │
└────────────────────────────────────────────────────────────┘
```

### Server offline
```
┌──────────────────────────────────────────────────────────────┐
│ [▶] ClipForge                               ● Server offline │
├──────────────────────────────────────────────────────────────┤
│  ...upload card, Find highlights grayed out...               │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ The server is not answering, so an upload will not     │  │
│  │ work yet. It is checked again every few seconds.       │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

### Job gone after a server restart
```
┌────────────────────────────────────────────────────────────┐
│  This job no longer exists                                 │
│  The server may have restarted. Jobs are kept in memory,   │
│  so it forgets them when it does.                          │
│  ┌────────────────────┐                                    │
│  │ Upload a new video │                                    │
│  └────────────────────┘                                    │
└────────────────────────────────────────────────────────────┘
```

### Leave site? (browser pop-up)
```
┌──────────────────────────────────────────────┐
│  Leave site?                                 │
│  Changes you made may not be saved.          │
│                    ┌────────┐ ┌──────────┐   │
│                    │ Cancel │ │  Leave   │   │
│                    └────────┘ └──────────┘   │
└──────────────────────────────────────────────┘
```
Shown by the browser when the user closes the tab while a video is still uploading.
