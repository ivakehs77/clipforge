# 11 The upload screen

**MVC part:** View. **Became:** `pages/UploadPage.tsx`, `components/ModeTabs.tsx`, `FileDrop.tsx`, `LinkField.tsx`, `ClipCountField.tsx`, `TimeField.tsx`, `RecentJobs.tsx`, `hooks/useUploadJob.ts`, `hooks/useVideoLength.ts`, `lib/buildJobForm.ts`, `lib/clipRange.ts`, `state/draft.ts`.

## Context
`docs/frontend-brief.md` ("Screens: 1. Upload"), `docs/api.md` (`POST /jobs`), `docs/uml/statecharts.md` (statechart 3).

## Stage 1, plan (no code)
```text
You are a senior frontend architect. Plan the upload screen: two modes (AI Highlights,
Manual Clip), a video from a file or a link, and checks before uploading. List the components,
hooks, and helpers with their props or signatures and a one line comment. No code.
```

Plan we used:
```text
ModeTabs({mode, onChange, disabled})         "Two tabs, arrow keys move between them."
FileDrop({file, length, onFile, disabled})   "Drag and drop or pick a file; shows name, size, length."
LinkField({value, onChange, disabled})       "Or paste a video link."
ClipCountField / TimeField                   "1 to 10 clips / start and end times."
useVideoLength(file) -> VideoLength          "Read the length in the browser with a hidden <video>."
checkRange(start, end, length) -> RangeCheck "Format, end after start, end not past the video."
buildJobForm(draft) -> FormData              "file or url, mode, num_clips or start and end."
useUploadJob() -> {state, start, cancel, reset}  "Upload with percent; cancel keeps the file."
Draft state above the routes                 "After a failed job, Back keeps the file and times."
```

## Stage 2, implement
```text
Implement the screen. Start is disabled until there is a video (file or valid link) and, in
manual mode, valid times. Check the times in the browser before uploading, so a wrong end
time never uploads an 800 MB file. Show the server's message on a 400 and keep the file.
A file and a link replace each other.
```

## Verify
* `npm run check:ui`: "manual mode: bad times show a message and nothing is uploaded", "tabs work with arrow keys", "cancelling an upload goes back to the form with the file kept", and the phone width checks pass.
* By hand: `4` as a start time shows "4 is not a time", and 5:00 on a 3:00 video shows "This video is only 3:00 long".

## From the real session
> "Make it look clean and modern, dark theme." (the demo page, PR #4, which Krish's React screen replaced)

> "Make the two modes clear on the page, like two tabs: "AI Highlights" and "Manual Clip"." (PR #5)
