import csv
import glob
import json
import os
import subprocess

import numpy as np
import yt_dlp
from scipy.io import wavfile

LABELS = "data/labels"
AUDIO = "data/audio"
OUT = "data/features.csv"
FRAME = 0.5  # measure loudness every half second
os.makedirs(AUDIO, exist_ok=True)

FIELDS = ["video_id", "section", "start", "end", "position", "loud_mean",
          "loud_max", "loud_std", "loud_z", "spikes", "change_prev", "label"]


def download_audio(vid):
    # Download audio only (skip if we already have it)
    existing = glob.glob(f"{AUDIO}/{vid}.*")
    if existing:
        return existing[0]
    opts = {"format": "bestaudio[ext=m4a]/bestaudio",
            "outtmpl": f"{AUDIO}/%(id)s.%(ext)s",
            "quiet": True, "no_warnings": True}
    with yt_dlp.YoutubeDL(opts) as ydl:
        ydl.download([f"https://www.youtube.com/watch?v={vid}"])
    return glob.glob(f"{AUDIO}/{vid}.*")[0]


def loudness(path):
    # Returns loudness (in decibels) for every half second of audio
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path,
                    "-ac", "1", "-ar", "16000", "temp.wav"], check=True)
    sr, data = wavfile.read("temp.wav")
    os.remove("temp.wav")
    data = data.astype(np.float32) / 32768
    n = int(sr * FRAME)
    count = len(data) // n
    frames = data[:count * n].reshape(count, n)
    rms = np.sqrt((frames ** 2).mean(axis=1)) + 1e-9
    return 20 * np.log10(rms)


# Skip videos we already processed (so you can rerun safely)
done = set()
if os.path.exists(OUT):
    with open(OUT, encoding="utf-8") as f:
        done = {row["video_id"] for row in csv.DictReader(f)}

new_file = not os.path.exists(OUT)
out = open(OUT, "a", newline="", encoding="utf-8")
writer = csv.DictWriter(out, fieldnames=FIELDS)
if new_file:
    writer.writeheader()

files = sorted(glob.glob(f"{LABELS}/*.json"))
for i, lf in enumerate(files, 1):
    with open(lf, encoding="utf-8") as f:
        label = json.load(f)
    vid = label["id"]
    if vid in done:
        continue
    try:
        db = loudness(download_audio(vid))
    except Exception as e:
        print(f"[{i}/{len(files)}] failed {vid}: {e}")
        continue

    video_mean, video_std = db.mean(), db.std() + 1e-9
    heatmap = label["heatmap"]
    prev = None
    for j, sec in enumerate(heatmap):
        a = int(sec["start_time"] / FRAME)
        b = max(a + 1, int(sec["end_time"] / FRAME))
        seg = db[a:b]
        if len(seg) == 0:
            continue
        jumps = np.diff(seg) if len(seg) > 1 else np.array([0])
        mean = float(seg.mean())
        writer.writerow({
            "video_id": vid,
            "section": j,
            "start": sec["start_time"],
            "end": sec["end_time"],
            "position": j / len(heatmap),
            "loud_mean": mean,
            "loud_max": float(seg.max()),
            "loud_std": float(seg.std()),
            "loud_z": (mean - video_mean) / video_std,
            "spikes": int((jumps > 6).sum()),
            "change_prev": 0.0 if prev is None else mean - prev,
            "label": sec["value"],
        })
        prev = mean
    out.flush()
    print(f"[{i}/{len(files)}] done: {label['title'][:50]}")

out.close()
print(f"\nAll done! Features saved to {OUT}")