# 02 Training data: labels and features

**MVC part:** Model (offline training, runs on the Acer). **Became:** `training/collect_labels.py`, `training/collect_features.py`, `training/collect_speech.py`.

## Context
`CLAUDE.md` ("How the highlight model works").

## Stage 1, plan (no code)
```text
You are a senior software architect. We want to learn which moments of a GTA video viewers
rewatch. YouTube's "Most Replayed" heatmap gives 100 sections per video with a value from
0 to 1. Plan the data collection as small Python modules. For each module give only the
function signatures and a one line docstring. No bodies.
```

Plan we used:
```text
collect_labels.py
  find_ids(query) -> list[str]        "Search YouTube and return video ids that have a heatmap."
  (script) saves data/labels/<id>.json with the 100 heatmap sections
collect_features.py
  download_audio(vid) -> str          "Download only the audio, skip it if we have it."
  loudness(path) -> np.ndarray        "Loudness in dB for every half second of audio."
  (script) writes data/features.csv: loud_mean, loud_max, loud_std, loud_z, spikes, change_prev, label
collect_speech.py
  (script) transcribes with Whisper base (auto language), then per section:
  words_per_sec, talk_z, hype, laugh, exclaim, speech_ratio -> data/speech_features.csv
```

## Stage 2, implement
```text
Implement the plan. Rules:
* 0.5 s loudness frames, 100 sections per video, the heatmap value is the label.
* spikes = jumps of more than 6 dB between frames. loud_z compares to the video's average.
* hype and laugh come from fixed regular expressions; talk_z uses the plain standard deviation.
* Every script can be stopped and rerun, and continues where it left off.
```

## Verify
* 103 videos, 10,300 rows in `data/features.csv` and `data/speech_features.csv`.
* Rerunning a script skips the videos that are done.

## From the real session
This work was done before the Claude Code session in this repository (commits "Add feature collection and first highlight model" and "Final model: content only features"). Later sessions moved it into `training/` (PR #2) and protected it with a test (prompt 14).
