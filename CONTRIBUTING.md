# Working together on ClipForge

This is how the three of us work on the same code without breaking each other's work. Read it once, then keep it open the first week.

## Who owns what

Everyone works mostly in their own folder. That keeps us from editing the same files at the same time, which is what causes merge conflicts.

| Area | Folders | Owner |
|---|---|---|
| AI model, training, pipeline | `training/`, `models/`, `pipeline/` | Avi |
| Backend API | `backend/` | Avi |
| React frontend | `frontend/` | Krish |
| Tests and CI (automatic checks on every PR) | `tests/`, `.github/` | Diego |

If you need a change in someone else's folder (for example the frontend needs a new field from the backend), ask that person or open a GitHub issue first. They can make the change, or agree that you make it in a small PR.

## One time setup

1. **Accept the GitHub invite** from Avi (the repo is private).
2. **Install the tools**
   * Git and the GitHub CLI: `brew install git gh` on Mac, or `winget install Git.Git` and `winget install GitHub.cli` on Windows. Then run `gh auth login`.
   * Python 3.11
   * FFmpeg **with libass** (needed to burn in captions)
     * Mac: `brew tap homebrew-ffmpeg/ffmpeg` then `brew install homebrew-ffmpeg/ffmpeg/ffmpeg` (the normal Homebrew FFmpeg does not have libass)
     * Windows: `winget install Gyan.FFmpeg`
     * Check it: `ffmpeg -filters` should list `subtitles`
   * Node.js 20.19 or newer (only for the frontend, Vite needs at least 20.19): `brew install node` or `winget install OpenJS.NodeJS.LTS`
   * Claude Code
3. **Get the code and the Python packages**
   ```
   git clone https://github.com/ivakehs77/clipforge.git
   cd clipforge
   python3.11 -m venv venv
   source venv/bin/activate        (Windows: .\venv\Scripts\activate)
   pip install -r requirements.txt
   ```
   The versions in `requirements.txt` are pinned on purpose. The trained model file only loads correctly with the same scikit-learn version.
4. **Get a test video.** Videos are never stored in Git. Ask Avi for the shared test videos (for example `gta.mp4`) and put them in the project folder. Any `.mp4` is ignored by Git automatically.
5. **Check that it works**
   ```
   uvicorn backend.main:app --port 8000
   ```
   Open http://localhost:8000, upload the test video, and make sure you get clips back.

## The everyday loop

Every change, big or small, goes through these steps.

1. **Start from the newest main**
   ```
   git checkout main
   git pull
   ```
2. **Make a branch** for one task. Name it after what you are doing:
   * `feature/...` for something new (`feature/upload-page`)
   * `fix/...` for a bug (`fix/progress-bar-stuck`)
   * `docs/...` for documentation
   * `perf/...` for speed
   ```
   git checkout -b feature/upload-page
   ```
3. **Work and commit in small steps.** Commit when one piece works, with a message that says what and why.
   ```
   git add frontend/src/UploadPage.tsx
   git commit -m "Add upload page with drag and drop"
   ```
4. **Push the branch to GitHub**
   ```
   git push -u origin feature/upload-page
   ```
5. **Open a Pull Request (PR)**: `gh pr create`, or the green button GitHub shows after a push. Write what changed, why, and **how to test it**.
6. **Review.** Another teammate reads the changes, runs it, and either approves or leaves comments. To fix something, just commit and push again on the same branch. The PR updates by itself.
7. **Merge.** When it is approved, click **Merge pull request** on GitHub, then **Delete branch**.
8. **Everyone updates**: `git checkout main` and `git pull`.

### If main changed while you were working

Before you open your PR (or when GitHub says there is a conflict), bring the new main into your branch:
```
git checkout main
git pull
git checkout feature/upload-page
git merge main
```
If Git reports a **conflict**, it means two people changed the same lines. Open the file, look for the `<<<<<<<`, `=======`, and `>>>>>>>` markers, keep the right version (or both), delete the markers, then `git add` the file and `git commit`. Ask the other person if you are not sure which version is right. Claude Code can also walk you through it.

### Stacked PRs (one PR built on top of another)

Sometimes PR 2 needs the code from PR 1, so PR 2 is opened against PR 1's branch instead of `main`. Merge them in order, and **before** you delete PR 1's branch, point PR 2 at `main`: on PR 2 click **Edit** next to the title and change the base branch to `main` (or run `gh pr edit 2 --base main`). If you delete the base branch first, GitHub closes PR 2 instead of moving it, and it has to be reopened by restoring the branch.

## Rules

* **Never commit straight to `main`.** Everything goes through a PR.
* **One PR is one idea.** Small PRs get reviewed and merged fast. Big ones get stuck.
* **Never commit** videos, audio, `venv/`, `node_modules/`, or secrets like API keys and `.env` files.
* **Pull main every day** before you start, so you do not drift away from the others.
* **Talk before changing someone else's folder.**
* **The pipeline feature code must match the training code exactly.** Avi reviews every change in `pipeline/` or `training/`, because a small change there silently makes the model's predictions wrong.

## Working with Claude Code

* `CLAUDE.md` is read automatically by **everyone's** Claude Code, so it only holds facts about the project. Put your personal preferences in your own `~/.claude/CLAUDE.md` instead.
* Start each task by telling Claude the branch name and the goal, for example: *"New branch feature/upload-page. Build the upload page from docs/frontend-brief.md. Tell me the plan first."*
* Ask for the plan before it writes code, then read the changes (the diff) before you commit. You are responsible for what you push, not Claude.
* Test it yourself in the browser or terminal. Claude can make mistakes.
* Claude Code can push and open the PR for you (it uses `gh`). Let a teammate review and merge it.

## Useful docs

* `docs/api.md`: every backend endpoint with real example responses
* `docs/frontend-brief.md`: what the React frontend should do
* `CLAUDE.md`: how the model and pipeline work
* http://localhost:8000/docs while the backend runs: try every endpoint in the browser
