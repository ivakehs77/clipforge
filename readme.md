# ClipForge 🎬

**AI clipping software for gaming videos.** Give ClipForge a long gameplay video and it finds the best moments, cuts them into short clips, and adds captions automatically.

Built for CS 4398 Software Engineering at Texas State University (Fall 2026).

## The idea

Clipping long streams and gameplay videos by hand takes hours. ClipForge does it automatically using a highlight prediction model trained on what real viewers actually rewatch. With GTA 6 launching in November 2026, gaming clips are about to be everywhere, so the project focuses on GTA content first.

## Features

| Feature | Status |
|---|---|
| Cut clips by time range | ✅ Working |
| Auto captions (Whisper) | ✅ Working |
| Highlight prediction model | ✅ Trained |
| Full pipeline: video in, best clips out | 🔄 In progress |
| Backend server (FastAPI) | ⬜ Planned |
| Web app: upload, progress, download | ⬜ Planned |
| Prompt box ("find every police chase") | ⬜ Planned |
| Vertical 9:16 clips for TikTok and Shorts | ⬜ Planned |

## How the highlight model works

1. **Labels:** YouTube's "Most Replayed" graph shows which parts of a video viewers rewatch the most. We collected this data from 103 GTA gameplay videos (10,300 labeled moments).
2. **Features:** for every moment, we measure the sound (loudness, sudden spikes, change from the moment before) and the speech (talking speed, hype words, laughing, shouting) using FFmpeg and Whisper.
3. **Training:** a Gradient Boosting model learns which features predict a highly rewatched moment.
4. **Prediction:** the model can then score moments in brand new videos that have no Most Replayed data yet.

### Results

Tested with 5 fold cross validation, split by video so the model is always tested on videos it has never seen. The score shows how often the model's top 5 picks land in a video's real top 10 most replayed moments.

| Method | Score |
|---|---|
| Random guessing | 10.3% |
| Just pick the loudest moments | 13.0% |
| Model v1: sound only | 25.5% |
| Model v2: sound + speech | 27.2% |
| **Final model: sound + speech, no position** | **26.8%** |

The final model ignores *where* a moment is in the video and predicts highlights only from what it hears, so it does not just pick intros.

## Tech stack

Python, FFmpeg, OpenAI Whisper, PyTorch (CUDA), scikit-learn, pandas, yt-dlp. Planned: FastAPI, React.

## Setup (Windows)

Requirements: Python 3.11+, an NVIDIA GPU is recommended for Whisper.

```
winget install Gyan.FFmpeg
winget install DenoLand.Deno
git clone https://github.com/ivakehs77/clipforge.git
cd clipforge
python -m venv venv
.\venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
pip install openai-whisper yt-dlp numpy scipy pandas scikit-learn
```

Check that your GPU is detected:
```
python -c "import torch; print(torch.cuda.is_available())"
```

## Scripts

| Script | What it does |
|---|---|
| `clip_test.py` | Cuts a clip and burns in captions. Usage: `python clip_test.py video.mp4 0:10 0:40` |
| `get_heatmap.py` | Shows the top 5 most replayed moments of a YouTube video |
| `collect_labels.py` | Searches YouTube and saves Most Replayed data for many videos |
| `collect_features.py` | Downloads audio and measures sound features for every moment |
| `collect_speech.py` | Transcribes audio with Whisper and measures speech features |
| `train_model.py` | First model (sound only, single test split) |
| `train_model_v2.py` | Compares model versions with cross validation and saves the final model |

## Rebuilding the dataset

The `data/` folder is not stored on GitHub because the audio files are large. To rebuild it, run these in order:

```
python collect_labels.py
python collect_features.py
python collect_speech.py
python train_model_v2.py
```

`collect_features.py` and `collect_speech.py` can take a few hours. All of them can be stopped and rerun, and they continue where they left off.

## Roadmap

1. Pipeline script: any video in, top clips with captions out
2. FastAPI backend with a job queue for long videos
3. React web app
4. Prompt based clipping
5. Vertical clips and caption styles
6. Better model: sound type detection (laughter, explosions, gunshots) and more training data


## Note

This is an educational project. YouTube data is used only for research and model training. Users should only clip videos they own or have permission to use.