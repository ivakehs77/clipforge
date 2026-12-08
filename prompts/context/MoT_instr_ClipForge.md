# How ClipForge applies Module of Thought (MoT)

This follows the course file "Module of Thought: A Domain-Independent Prompt Generation Framework" and shows how each part of it maps to ClipForge.

## Master Prompt (Prompt 0): context foundation

`prompts/00-master-prompt.md` is the master context document, in the six sections of the course template. In daily work the same facts live in `CLAUDE.md`, which Claude Code loads automatically at the start of **every** session, for every teammate. That is what kept three people's agents from drifting apart.

## Step 1: decompose into atomic capabilities

15 increments, each one independently testable, ordered from simple to complex. They are the files `prompts/01` to `prompts/15`:

| Inc | Capability | MVC part | Depends on |
|---|---|---|---|
| 01 | Project structure, team rules, pinned dependencies | all | none |
| 02 | Collect labels, sound and speech features | Model | 01 |
| 03 | Train and compare models, save the final model | Model | 02 |
| 04 | Highlight pipeline (`run_pipeline`) | Model | 03 |
| 05 | Captions and cutting | Model | 04 |
| 06 | Manual clip (`make_clip`, `parse_time`) | Model | 05 |
| 07 | Jobs API and worker | Controller | 04, 06 |
| 08 | Video links | Controller | 07 |
| 09 | Serve the app, download names, clip text | Controller | 07 |
| 10 | React setup and API client | View | 07 |
| 11 | Upload screen | View | 10 |
| 12 | Job page and results | View | 10, 11 |
| 13 | Visual design | View | 11, 12 |
| 14 | Unit tests and CI | tests | 01 to 09 |
| 15 | UML and statecharts | docs | all |

## Step 2: critical checkpoints, chosen a priori

5 of the 15 increments (33%) were marked critical before they were built:

| Inc | Why it is critical | Failure indicators | Mitigation and rollback |
|---|---|---|---|
| 03 | First use of a trained model; risk of a score that only looks good | Score close to random (10.3%), or the same video in train and test | GroupKFold by video; compare against random, loudest and position only; keep the previous model file |
| 04 | Architectural transition from training scripts to the live pipeline; features must match training exactly | Different picks for the same video, words_per_sec changes between runs | Copy the feature code from training, compare feature values section by section on gta.mp4; we rejected mlx-whisper for features because 55 of 100 sections changed |
| 07 | Concurrency: Whisper uses the whole CPU, many uploads at once | Jobs slow each other down, server stops answering | One worker thread, jobs wait as Queued; revert to the last merged main |
| 08 | Integration with an outside system (yt-dlp, YouTube) and a security risk | Server can be pointed at local addresses, YouTube downloads fail | Generic extractor off, link checked before the job; Node plus yt-dlp-ejs for YouTube |
| 12 | Integration of View, Controller and Model end to end | Steps stuck, refresh loses the job, wrong step count for link jobs | Job id in the URL, poll with back off, step names from the job's `total_steps` |

## Step 3: quantitative tracking matrix

Variants were tracked where it mattered most, in the model (increment 03):

| Variant | Top 5 in real top 10 | Zone |
|---|---|---|
| Random | 10.3% | Red |
| Loudest section | 13.0% | Red |
| Position only | 23.9% | Yellow |
| Sound only | 25.5% | Green |
| Sound + speech + position | 27.2% | Green, but judges by position, not content |
| **Final: content only, no position** | **26.8%** | **Green** |

Zones: green is 25% or more, yellow is 15% to 25%, red is under 15%.

Tracked for every increment from 14 on: all unit tests pass (203 at the end), the `uml` CI job passes, and for the frontend `npm run typecheck`, `lint`, `build` and `check:ui` pass.

## Step 4: individual increment prompts

Every file in `prompts/` has the same parts, matching the course template:

* **Header:** the MVC part, what it became, and its dependencies
* **Context:** only the files that increment needs
* **Stage 1, plan:** function signatures and one line docstrings, no bodies
* **Stage 2, implement:** the full code, with the rules it must follow
* **Verify:** what must pass before the next prompt
* **From the real session:** the prompt that started it and the pull request it became

## Step 5: degradation analysis protocol

When something got worse (a test failed, picks changed, a step got slower):

1. **Isolate:** run the Model alone from the command line, without the server.
2. **Test variants:** compare against the tracked variants (for example openai-whisper vs mlx-whisper, preset superfast vs default).
3. **Analyze component outputs:** print the per section features and scores.
4. **Verify correctness:** compare against the training code and the unit tests.
5. **Mitigate:** fix on a branch, or roll back to the last merged `main`.

## Session flow we used

```
SESSION START
├── Load: CLAUDE.md (the master context) automatically
├── New branch for one increment
├── Stage 1: plan only, reviewed by Avi
├── Stage 2: implement
├── Verify: tests, real video, metrics
├── Pull request, reviewed by a teammate, merged into main
└── Next increment
```
