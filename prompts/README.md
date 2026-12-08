# ClipForge implementation guide (Module of Thought)

ClipForge was built with Claude Code using **Module of Thought (MoT)** prompting: every part of the system was first planned as a list of modules (function signatures and one line docstrings, no code), then each module was implemented, then it was verified with tests before moving on.

The numbered files in this folder are those prompts, one file per module, in the order the system was built. Each file has:

1. **Context:** which files the agent must read first (mostly `CLAUDE.md`, `docs/api.md`, and `docs/frontend-brief.md`).
2. **Stage 1, plan:** a prompt that asks only for the module plan, and the plan we used (it matches the real code).
3. **Stage 2, implement:** the prompt that fills in the bodies, with the rules the code must follow.
4. **Verify:** what must pass before the next prompt.
5. **From the real session:** the prompt that started this work in our Claude Code session, and the pull request it became.

**Honest note:** these files were written at the end of the project from our real Claude Code session, our pull requests, and `CLAUDE.md`, in the MoT format taught in class. The work itself happened in one long session where Avi typed shorter prompts (see `session-log.md` for all 67 of them, exactly as typed; Diego's prompts for the tests, CI, and UML are in `session-log-diego.md`) and the agent always answered with a plan before writing code. The signatures in these files match the code at the time they were written.

## Master prompt and context files

Like the course example (`MoTtutorial/PythonAcctMgr/Context`), the prompts start from a master prompt and a context folder:

| File | What it is | Course example it matches |
|---|---|---|
| `00-master-prompt.md` | **Prompt 0**, the master context document in the six sections of the MoT template. Loaded before every increment | Master Prompt (Prompt 0) in `Module of Thought_instr.md` |
| `context/promptForPromptGenClipForge.txt` | The prompt that tells the agent to **generate** the increment prompts `01` to `15` | `promptForPromptGenActMgr.txt` |
| `context/ClipForgeReqPrompt.txt` | The requirements: what the system must do, the process, the implementation plan by MVC part, the acceptance tests | `AcctMgrReqPrompt.txt` |
| `context/GUI_mockupsClipForge.md` | ASCII mockups of every screen and pop up | `GUI_mockupsAcntMgr.md` |
| `context/MoT_instr_ClipForge.md` | How ClipForge applies MoT: the 15 increments, the critical checkpoints chosen a priori, the tracking matrix, the degradation protocol | `Module of Thought_instr.md` |
| `context/MVC_ClipForge.md` | MVC as ClipForge uses it, with ASCII diagrams | `MVC_JohnHunt.md` |

**Honest note:** like the increment prompts, these files were written at the end of the project from the real code, `CLAUDE.md`, and our session, in the format of the course example. During the project, `CLAUDE.md` played the role of the master prompt.

## Context given to every agent

| File | What it tells the agent |
|---|---|
| `CLAUDE.md` | What ClipForge is, the team and who owns which folder, the environment, how the model works, the rule that pipeline features must match training exactly, every file, the backend rules, the roadmap |
| `CONTRIBUTING.md` | The team workflow: a branch per task, never commit to `main`, a pull request reviewed by a teammate |
| `docs/api.md` | The exact contract between the backend and the frontend, with real example responses |
| `docs/frontend-brief.md` | What the React frontend must do, screen by screen, and a done checklist |
| Personal memory (Avi only) | Explain simply, give the plan before big changes, say how to test after each change, no Claude co author lines |

## Execution order

| # | Prompt | MVC part | Became |
|---|---|---|---|
| 01 | `01-project-setup-and-context.md` | all | `CLAUDE.md`, folders, `requirements.txt` |
| 02 | `02-training-data.md` | Model (training) | `training/collect_labels.py`, `collect_features.py`, `collect_speech.py` |
| 03 | `03-train-model.md` | Model (training) | `training/train_model_v2.py`, `models/highlight_model_final.pkl` |
| 04 | `04-model-highlight-pipeline.md` | Model | `pipeline/find_highlights.py` (`run_pipeline`) |
| 05 | `05-model-captions-and-cutting.md` | Model | `caption_chunks`, `write_captions`, `cut_with_captions` |
| 06 | `06-model-manual-clip.md` | Model | `pipeline/manual_clip.py` |
| 07 | `07-controller-jobs-api.md` | Controller | `backend/main.py` (jobs, worker, API) |
| 08 | `08-controller-video-links.md` | Controller | `backend/video_links.py` |
| 09 | `09-controller-serve-app-and-downloads.md` | Controller | serving `frontend/dist`, download names, clip text |
| 10 | `10-view-react-setup-and-api-client.md` | View | `frontend/` setup, `api/client.ts`, `api/types.ts` |
| 11 | `11-view-upload-screen.md` | View | `UploadPage.tsx` and its components |
| 12 | `12-view-job-page-and-results.md` | View | `JobPage.tsx`, `useJob.ts`, `ResultsView.tsx` |
| 13 | `13-view-visual-design.md` | View | the styles, logo, and headline |
| 14 | `14-unit-tests.md` | tests | `tests/`, `.github/workflows/tests.yml` |
| 14a | `14a-unit-tests-times.md` | tests (Model, Controller) | `tests/test_times.py` |
| 14b | `14b-unit-tests-captions.md` | tests (Model, Controller) | `tests/test_captions.py` |
| 14c | `14c-unit-tests-pipeline-and-model.md` | tests (Model) | `tests/test_pipeline.py` |
| 14d | `14d-unit-tests-controller.md` | tests (Controller) | `tests/test_backend_errors.py`, `test_backend_jobs.py`, `test_video_links.py` |
| 15 | `15-uml-and-statecharts.md` | docs | `docs/uml/` |

## Verification between steps

After every prompt, before the next one:

1. The agent explains what changed and exactly how to test it.
2. The checks in that file's **Verify** section pass.
3. From prompt 14 on: `python -m pytest` passes, and for the frontend `npm run typecheck`, `npm run lint`, `npm run build`, and `npm run check:ui` pass.
4. The work goes on its own branch and into a pull request. A teammate (or Avi) reviews it before it is merged into `main`.

## Final acceptance testing

After all steps, with `uvicorn backend.main:app --port 8000` running and the frontend built:

1. Open http://localhost:8000. The upload screen shows, and the badge says "Server online".
2. **AI Highlights** with `gta.mp4` and 3 clips: the job goes through 6 steps and shows 3 playable 30 second clips at 7:10, 14:19, and 23:37, with scores, quotes, a Top pick badge, and Download buttons.
3. **Manual Clip** from `4:00` to `7:00`: 3 steps, one 3 minute clip, no score badge.
4. **Paste a YouTube link** instead of a file: an extra "Downloading video" step, then clips named after the video title.
5. Bad input: `4`, `4:60`, an end before the start, and an end past the video each show a message without uploading. A text file renamed to `.mp4` ends in the failed screen.
6. Refresh on a job page: the job comes back. Restart the server: the page says "This job no longer exists".

## Architecture verification (MVC)

| Part | Folder | Responsibility |
|---|---|---|
| **Model** | `pipeline/`, `models/`, `training/` | Business logic: finding highlights (features, trained model), captions, cutting clips |
| **Controller** | `backend/` | Receives requests, checks them, runs jobs on a worker, answers with JSON, serves clips and the app |
| **View** | `frontend/` | The React screens: upload, progress, results. Talks to the Controller only through `docs/api.md` |

The View never imports Model code, and the Model never knows about HTTP. The Controller is the only part that calls the Model (`run_pipeline`, `make_clip`).

## Success criteria

* Every Verify section passes, and `python -m pytest` reports no failures.
* The final acceptance test above works end to end.
* The features the pipeline gives the model match the training scripts exactly (checked by `test_features_match_training`).
* The class diagrams in `docs/uml/class-diagram.md` are up to date (`python docs/uml/generate_uml.py --check`).
