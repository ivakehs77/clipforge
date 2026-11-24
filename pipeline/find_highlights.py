# find_highlights.py
# Give it a video. The trained model finds the best moments and makes captioned clips.
#
# Command line (run from the project root):
#   python pipeline/find_highlights.py video.mp4 3
#   (the number is how many clips you want, default is 3)
#
# From Python:
#   from pipeline import run_pipeline
#   clips = run_pipeline("video.mp4", num_clips=3, output_dir="output")

import argparse
import json
import os
import re
import subprocess
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import whisper
from scipy.io import wavfile

try:
    import mlx_whisper  # Apple Silicon only: runs Whisper on the GPU
except ImportError:
    mlx_whisper = None

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "highlight_model_final.pkl"
CLIP_LENGTH = 30       # seconds per clip
LEAD_IN = 10           # start the clip this many seconds before the peak moment
SECTIONS = 100         # same as training (Most Replayed uses 100 sections)
FRAME = 0.5            # loudness measured every half second
SKIP_EDGES = 0.03      # ignore the first and last 3% (intros and outros)
TOTAL_STEPS = 6
CAPTION_MIN_WORDS = 3  # captions are about 3 to 5 words long
CAPTION_MAX_WORDS = 5
CAPTION_MAX_GAP = 0.8  # a pause longer than this (seconds) always starts a new caption

# small.en converted for Apple's MLX library. Only used for captions: MLX transcripts differ
# from openai-whisper, which changed the features, so features always use openai-whisper base.
MLX_CAPTION_MODEL = "mlx-community/whisper-small.en-mlx"
# superfast was 2.9x faster than the default preset with almost the same quality (SSIM 0.994 vs 0.995),
# and 2x faster than the Mac hardware encoder (h264_videotoolbox) on an M4
VIDEO_CODEC = ["-c:v", "libx264", "-preset", "superfast"]

HYPE = re.compile(r"\b(bro|bruh|no way|what|oh my god|omg|let'?s go|holy|yo|wait|"
                  r"dude|crazy|insane|run|shoot|cops|police|dead)\b")
LAUGH = re.compile(r"\b(ha){2,}\b|\bhaha|\blol\b|laugh")


def clock(seconds):
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    return f"{h}:{m:02}:{s:02}" if h else f"{m}:{s:02}"


def srt_time(t):
    # Round to whole milliseconds first: 4.1 is 4.0999... as a float and would become ",099".
    # Working in milliseconds also turns 59.9999 into 00:01:00,000 instead of ",1000".
    total_ms = round(t * 1000)
    h, rest = divmod(total_ms, 3_600_000)
    m, rest = divmod(rest, 60_000)
    s, ms = divmod(rest, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def caption_chunks(words):
    """Group Whisper word timestamps into short captions of about 3 to 5 words."""
    chunks = []
    current = []
    for w in words:
        # A piece with no space in front ("1" then ",037", "Let" then "'s") is the same word, so never split there.
        if current and not w["word"].startswith(" "):
            current.append(w)
            continue
        if current:
            full = len(current) == CAPTION_MAX_WORDS
            pause = w["start"] - current[-1]["end"] > CAPTION_MAX_GAP
            sentence_end = len(current) >= CAPTION_MIN_WORDS and current[-1]["word"].strip()[-1:] in ".?!,"
            if full or pause or sentence_end:
                chunks.append(current)
                current = []
        current.append(w)
    if current:
        chunks.append(current)
    return [{"start": c[0]["start"], "end": c[-1]["end"],
             # Whisper puts a space before each new word, but not inside one ("1" + ",037"), so join as is.
             "text": "".join(w["word"] for w in c).strip()} for c in chunks]


@lru_cache(maxsize=None)
def openai_whisper(model_name):
    """Load an openai-whisper model once and keep it for the next calls."""
    return whisper.load_model(model_name)


def write_captions(clip_audio, length, srt_path):
    """Caption one clip (16 kHz audio array) with short word by word chunks. Times start at 0.

    On Apple Silicon this uses mlx-whisper on the GPU (about 2x faster), elsewhere openai-whisper.
    """
    options = dict(language="en", word_timestamps=True)
    if mlx_whisper is not None:
        result = mlx_whisper.transcribe(clip_audio, path_or_hf_repo=MLX_CAPTION_MODEL, fp16=True, **options)
    else:
        result = openai_whisper("small.en").transcribe(clip_audio, fp16=False, **options)
    words = [w for s in result["segments"] for w in s.get("words", [])]
    with open(srt_path, "w", encoding="utf-8") as f:
        k = 1
        for c in caption_chunks(words):
            # A caption with no text would leave an empty line, which breaks the .srt format.
            if c["start"] >= length or not c["text"]:
                continue
            b = min(c["end"], length)
            f.write(f"{k}\n{srt_time(c['start'])} --> {srt_time(b)}\n{c['text']}\n\n")
            k += 1


def cut_with_captions(video_path, start, length, srt_path, out_path):
    """Cut length seconds of video_path from start and burn in the captions (if anyone speaks)."""
    # A clip with no speech has an empty caption file, and FFmpeg's subtitles filter cannot open those.
    captions = ["-vf", f"subtitles={os.path.basename(srt_path)}"] if os.path.getsize(srt_path) > 0 else []
    # The subtitles filter reads ":" and "\" in a path as filter syntax, so a Windows path like
    # C:\...\clip_1.srt breaks it. Run FFmpeg inside the caption's folder and pass only the file name.
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(start), "-i", os.path.abspath(video_path),
                    "-t", str(length), *captions,
                    *VIDEO_CODEC, "-c:a", "aac", os.path.abspath(out_path)],
                   check=True, cwd=os.path.dirname(os.path.abspath(srt_path)))


def run_pipeline(video_path, num_clips=3, output_dir="output", on_progress=None):
    """Find the best moments in video_path and cut captioned clips into output_dir.

    on_progress, if given, is called as on_progress(step, total_steps, message).
    Returns a list of clips: {"peak", "start", "score", "file"}.
    """
    def progress(step, message):
        if on_progress:
            on_progress(step, TOTAL_STEPS, message)

    os.makedirs(output_dir, exist_ok=True)

    # STEP 1: pull out the audio
    progress(1, "Extracting audio")
    audio_path = f"{output_dir}/audio.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video_path,
                    "-ac", "1", "-ar", "16000", audio_path], check=True)

    # STEP 2: loudness every half second (same math as training)
    progress(2, "Measuring loudness")
    sr, data = wavfile.read(audio_path)
    data = data.astype(np.float32) / 32768
    n = int(sr * FRAME)
    count = len(data) // n
    rms = np.sqrt((data[:count * n].reshape(count, n) ** 2).mean(axis=1)) + 1e-9
    db = 20 * np.log10(rms)
    duration = len(data) / sr

    # STEP 3: transcribe the full video for the features
    # (same Whisper model and settings as training/collect_speech.py: base, auto language)
    progress(3, f"Transcribing {clock(duration)} of audio with Whisper base (the slow part)")
    result = openai_whisper("base").transcribe(audio_path, fp16=False)
    segments = [{"start": s["start"], "end": s["end"], "text": s["text"].strip()}
                for s in result["segments"]]

    # STEP 4: measure every section (same features as training)
    progress(4, "Measuring every section")
    video_mean, video_std = db.mean(), db.std() + 1e-9
    rows = []
    prev = None
    for j in range(SECTIONS):
        s0 = j * duration / SECTIONS
        s1 = (j + 1) * duration / SECTIONS
        length = max(s1 - s0, 1e-6)

        a = int(s0 / FRAME)
        b = max(a + 1, int(s1 / FRAME))
        seg = db[a:b] if a < len(db) else db[-1:]
        jumps = np.diff(seg) if len(seg) > 1 else np.array([0])
        mean = float(seg.mean())

        words = hype = laugh = exclaim = speech = 0.0
        for s in segments:
            overlap = min(s1, s["end"]) - max(s0, s["start"])
            if overlap <= 0:
                continue
            frac = overlap / max(s["end"] - s["start"], 1e-6)
            text = s["text"].lower()
            words += len(text.split()) * frac
            hype += len(HYPE.findall(text)) * frac
            laugh += len(LAUGH.findall(text)) * frac
            exclaim += text.count("!") * frac
            speech += overlap

        rows.append({
            "section": j, "start": s0, "end": s1, "position": j / SECTIONS,
            "loud_mean": mean, "loud_max": float(seg.max()), "loud_std": float(seg.std()),
            "loud_z": (mean - video_mean) / video_std,
            "spikes": int((jumps > 6).sum()),
            "change_prev": 0.0 if prev is None else mean - prev,
            "words_per_sec": words / length, "hype": hype, "laugh": laugh,
            "exclaim": exclaim, "speech_ratio": min(speech / length, 1.0),
        })
        prev = mean

    df = pd.DataFrame(rows)
    # ddof=0 is the plain standard deviation, the same formula training used
    df["talk_z"] = (df.words_per_sec - df.words_per_sec.mean()) / (df.words_per_sec.std(ddof=0) + 1e-9)

    # STEP 5: the model scores every section
    progress(5, "Scoring every moment with the model")
    bundle = joblib.load(MODEL_PATH)
    df["score"] = bundle["model"].predict(df[bundle["features"]])

    # STEP 6: pick the best moments (no intros, outros, or overlapping clips), then cut them
    candidates = df[(df.position > SKIP_EDGES) & (df.position < 1 - SKIP_EDGES)]
    picked = []
    for _, row in candidates.sort_values("score", ascending=False).iterrows():
        peak = (row.start + row.end) / 2
        if all(abs(peak - p["peak"]) > CLIP_LENGTH for p in picked):
            start = max(0.0, min(peak - LEAD_IN, duration - CLIP_LENGTH))
            # A video shorter than CLIP_LENGTH gives a shorter clip, so end where the video ends.
            picked.append({"peak": peak, "start": start, "end": min(start + CLIP_LENGTH, duration), "score": float(row.score)})
        if len(picked) == num_clips:
            break
    picked.sort(key=lambda p: p["start"])

    # Captions use the more accurate small.en model, but only on each 30 second clip
    progress(6, f"Making {len(picked)} clips (captions with Whisper small.en)")
    for i, clip in enumerate(picked, 1):
        start = clip["start"]
        clip_audio = data[int(start * sr):int((start + CLIP_LENGTH) * sr)]
        srt_path = f"{output_dir}/clip_{i}.srt"
        write_captions(clip_audio, CLIP_LENGTH, srt_path)
        cut_with_captions(video_path, start, CLIP_LENGTH, srt_path, f"{output_dir}/clip_{i}.mp4")
        clip["file"] = f"{output_dir}/clip_{i}.mp4"

    with open(f"{output_dir}/highlights.json", "w") as f:
        json.dump(picked, f, indent=2)
    os.remove(audio_path)
    return picked


def main():
    parser = argparse.ArgumentParser(description="Find the best moments in a gameplay video and cut captioned clips.")
    parser.add_argument("video", help="path to the video file")
    parser.add_argument("num_clips", nargs="?", type=int, default=3, help="how many clips to make (default 3)")
    parser.add_argument("--output", default="output", help="folder for the clips (default: output)")
    args = parser.parse_args()

    def show(step, total, message):
        print(f"Step {step}/{total}: {message}...")

    clips = run_pipeline(args.video, args.num_clips, args.output, on_progress=show)

    print()
    for clip in clips:
        name = os.path.basename(clip["file"])
        print(f"  {name}   {clock(clip['start'])} to {clock(clip.get('end', clip['start'] + CLIP_LENGTH))}   score {clip['score']:.2f}")
    print(f"\nDone! Your clips are in the '{args.output}' folder.")


if __name__ == "__main__":
    main()
