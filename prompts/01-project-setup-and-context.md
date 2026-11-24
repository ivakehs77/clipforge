# 01 Project setup and agent context

**MVC part:** all. **Became:** `CLAUDE.md`, the folder layout, `requirements.txt`, `CONTRIBUTING.md`.

## Context
None yet. This prompt creates the context every later prompt uses.

## Stage 1, plan (no code)
```text
You are a senior software architect. ClipForge is AI clipping software for gaming videos:
a long gameplay video goes in, a trained highlight model finds the best moments, and the
app cuts them into short clips with captions. Team of 3, MVC architecture.

Plan the project structure only. Output:
1. The folders, one line each on what belongs there, grouped as Model, View, Controller.
2. The sections CLAUDE.md needs so that any teammate's agent can work safely.
No code.
```

Plan we used:
```text
training/   Model (offline): collect labels and features, train the model
models/     Model: the trained model file (committed)
pipeline/   Model: video in, picked moments, captioned clips out
backend/    Controller: FastAPI server, jobs, downloads
frontend/   View: React app
tests/      unit tests for Model and Controller
docs/       API contract, frontend brief, UML
CLAUDE.md sections: what the project is, team and folder owners, environment, how the model
works, the rule that pipeline features must match training, files, backend rules, roadmap
```

## Stage 2, implement
```text
Create the folders and CLAUDE.md from the plan. Pin every Python package in requirements.txt
(the model file needs scikit-learn 1.9.1). Add CONTRIBUTING.md with the team workflow:
a new branch for every task, never commit to main, a pull request reviewed by a teammate.
Keep personal preferences out of CLAUDE.md, because every teammate's agent reads it.
```

## Verify
* `pip install -r requirements.txt` works in a fresh Python 3.11 venv.
* `ffmpeg -filters` lists `subtitles` (FFmpeg with libass).
* CLAUDE.md names an owner for every folder.

## From the real session
> "so this is all my work but as you knwo i. m wokring with team help me instruct them and i don know can you teach me how cna we all work together"

Became PR #8 (team guide, API reference, frontend brief) and PR #9 (owners). The folder layout came from PR #2 ("Let's reorganize now while it's just me. New branch: refactor/folders...").
