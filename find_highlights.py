# find_highlights.py
# Give it a video. Your trained model finds the best moments and makes captioned clips.
# Usage: python find_highlights.py video.mp4 3
#        (the number is how many clips you want, default is 3)

import json
import os
import re
import subprocess
import sys

import joblib
import numpy as np
import pandas as pd
import whisper
from scipy.io import wavfile

VIDEO = sys.argv[1]
NUM_CLIPS = int(sys.argv[2]) if len(sys.argv) > 2 else 3
CLIP_LENGTH = 30       # seconds per clip
LEAD_IN = 10           # start the clip this many seconds before the peak moment
SECTIONS = 100         # same as training (Most Replayed uses 100 sections)
FRAME = 0.5            # loudness measured every half second
SKIP_EDGES = 0.03      # ignore the first and last 3% (intros and outros)
OUT = "output"
os.makedirs(OUT, exist_ok=True)

HYPE = re.compile(r"\b(bro|bruh|no way|what|oh my god|omg|let'?s go|holy|yo|wait|"
                  r"dude|crazy|insane|run|shoot|cops|police|dead)\b")
LAUGH = re.compile(r"\b(ha){2,}\b|\bhaha|\blol\b|laugh")


def clock(seconds):
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    return f"{h}:{m:02}:{s:02}" if h else f"{m}:{s:02}"


def srt_time(t):
    h = int(t // 3600)
    m = int(t % 3600 // 60)
    s = int(t % 60)
    ms = int((t - int(t)) * 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


# STEP 1: pull out the audio
print("Step 1: extracting audio...")
audio_path = f"{OUT}/audio.wav"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", VIDEO,
                "-ac", "1", "-ar", "16000", audio_path], check=True)

# STEP 2: loudness every half second (same math as training)
print("Step 2: measuring loudness...")
sr, data = wavfile.read(audio_path)
data = data.astype(np.float32) / 32768
n = int(sr * FRAME)
count = len(data) // n
rms = np.sqrt((data[:count * n].reshape(count, n) ** 2).mean(axis=1)) + 1e-9
db = 20 * np.log10(rms)
duration = len(data) / sr
print(f"         video length: {clock(duration)}")

# STEP 3: transcribe once with Whisper
print("Step 3: transcribing with Whisper (this is the slow part)...")
whisper_model = whisper.load_model("small.en")
result = whisper_model.transcribe(audio_path, fp16=False, language="en")
segments = [{"start": s["start"], "end": s["end"], "text": s["text"].strip()}
            for s in result["segments"]]

# STEP 4: measure every section (same features as training)
print("Step 4: measuring every section...")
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
df["talk_z"] = (df.words_per_sec - df.words_per_sec.mean()) / (df.words_per_sec.std() + 1e-9)

# STEP 5: your model scores every section
print("Step 5: your model is scoring every moment...")
bundle = joblib.load("models/highlight_model_final.pkl")
df["score"] = bundle["model"].predict(df[bundle["features"]])

# STEP 6: pick the best moments (no intros, outros, or overlapping clips)
candidates = df[(df.position > SKIP_EDGES) & (df.position < 1 - SKIP_EDGES)]
picked = []
for _, row in candidates.sort_values("score", ascending=False).iterrows():
    peak = (row.start + row.end) / 2
    if all(abs(peak - p["peak"]) > CLIP_LENGTH for p in picked):
        start = max(0.0, min(peak - LEAD_IN, duration - CLIP_LENGTH))
        picked.append({"peak": peak, "start": start, "score": float(row.score)})
    if len(picked) == NUM_CLIPS:
        break
picked.sort(key=lambda p: p["start"])

# STEP 7: cut each clip with captions
print(f"Step 6: making {len(picked)} clips...\n")
for i, clip in enumerate(picked, 1):
    start, end = clip["start"], clip["start"] + CLIP_LENGTH

    srt_path = f"{OUT}/clip_{i}.srt"
    with open(srt_path, "w", encoding="utf-8") as f:
        k = 1
        for s in segments:
            if s["end"] <= start or s["start"] >= end:
                continue
            a = max(s["start"] - start, 0)
            b = min(s["end"] - start, CLIP_LENGTH)
            f.write(f"{k}\n{srt_time(a)} --> {srt_time(b)}\n{s['text']}\n\n")
            k += 1

    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(start), "-i", VIDEO,
                    "-t", str(CLIP_LENGTH), "-vf", f"subtitles={srt_path}",
                    "-c:v", "libx264", "-c:a", "aac", f"{OUT}/clip_{i}.mp4"], check=True)
    clip["file"] = f"{OUT}/clip_{i}.mp4"
    print(f"  clip_{i}.mp4   {clock(start)} to {clock(end)}   score {clip['score']:.2f}")

with open(f"{OUT}/highlights.json", "w") as f:
    json.dump(picked, f, indent=2)
os.remove(audio_path)
print(f"\nDone! Your clips are in the '{OUT}' folder.")
