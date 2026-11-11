import csv
import glob
import json
import os
import re
import time

import torch
import whisper

LABELS = "data/labels"
AUDIO = "data/audio"
TRANSCRIPTS = "data/transcripts"
OUT = "data/speech_features.csv"
os.makedirs(TRANSCRIPTS, exist_ok=True)

HYPE = re.compile(r"\b(bro|bruh|no way|what|oh my god|omg|let'?s go|holy|yo|wait|"
                  r"dude|crazy|insane|run|shoot|cops|police|dead)\b")
LAUGH = re.compile(r"\b(ha){2,}\b|\bhaha|\blol\b|laugh")

files = sorted(glob.glob(f"{LABELS}/*.json"))

# PART 1: transcribe every video (skips ones already done)
device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"Loading Whisper on {device}...")
model = whisper.load_model("base", device=device)
start = time.time()

for i, lf in enumerate(files, 1):
    with open(lf, encoding="utf-8") as f:
        label = json.load(f)
    vid = label["id"]
    tpath = f"{TRANSCRIPTS}/{vid}.json"
    if os.path.exists(tpath):
        continue
    audio = glob.glob(f"{AUDIO}/{vid}.*")
    if not audio:
        print(f"[{i}/{len(files)}] no audio, skipping")
        continue
    try:
        result = model.transcribe(audio[0], fp16=False)
    except Exception as e:
        print(f"[{i}/{len(files)}] failed: {e}")
        continue
    segments = [{"start": s["start"], "end": s["end"], "text": s["text"].strip()}
                for s in result["segments"]]
    with open(tpath, "w", encoding="utf-8") as f:
        json.dump({"language": result["language"], "segments": segments}, f)
    minutes = (time.time() - start) / 60
    print(f"[{i}/{len(files)}] done ({result['language']}): "
          f"{label['title'][:45]} | {minutes:.0f} min so far")

# PART 2: turn transcripts into features for each section
print("\nMeasuring speech features...")
rows = []
for lf in files:
    with open(lf, encoding="utf-8") as f:
        label = json.load(f)
    vid = label["id"]
    tpath = f"{TRANSCRIPTS}/{vid}.json"
    if not os.path.exists(tpath):
        continue
    with open(tpath, encoding="utf-8") as f:
        segments = json.load(f)["segments"]

    video_rows = []
    for j, sec in enumerate(label["heatmap"]):
        s0, s1 = sec["start_time"], sec["end_time"]
        length = max(s1 - s0, 1e-6)
        words = hype = laugh = exclaim = speech = 0.0
        for seg in segments:
            overlap = min(s1, seg["end"]) - max(s0, seg["start"])
            if overlap <= 0:
                continue
            frac = overlap / max(seg["end"] - seg["start"], 1e-6)
            text = seg["text"].lower()
            words += len(text.split()) * frac
            hype += len(HYPE.findall(text)) * frac
            laugh += len(LAUGH.findall(text)) * frac
            exclaim += text.count("!") * frac
            speech += overlap
        video_rows.append({
            "video_id": vid,
            "section": j,
            "words_per_sec": words / length,
            "hype": hype,
            "laugh": laugh,
            "exclaim": exclaim,
            "speech_ratio": min(speech / length, 1.0),
        })

    # How much more talking than usual for this video
    rates = [r["words_per_sec"] for r in video_rows]
    avg = sum(rates) / len(rates)
    std = (sum((r - avg) ** 2 for r in rates) / len(rates)) ** 0.5 + 1e-9
    for r in video_rows:
        r["talk_z"] = (r["words_per_sec"] - avg) / std
    rows.extend(video_rows)

with open(OUT, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)

print(f"\nAll done! {len(rows)} rows saved to {OUT}")