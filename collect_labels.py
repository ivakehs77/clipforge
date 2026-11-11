import json
import os
import time

import yt_dlp

# What to search for on YouTube
SEARCHES = [
    "GTA 5 funny moments",
    "GTA 5 RP highlights",
    "GTA 5 police chase commentary",
    "GTA online funny moments",
    "GTA 5 streamer reaction",
]
PER_SEARCH = 40          # how many results to check per search
MIN_MINUTES = 5          # skip videos shorter than this
MAX_MINUTES = 90         # skip videos longer than this
OUT = os.path.join("data", "labels")
os.makedirs(OUT, exist_ok=True)

opts = {"quiet": True, "no_warnings": True}


def find_ids(query):
    # Search YouTube and return video IDs (no downloading)
    with yt_dlp.YoutubeDL({**opts, "extract_flat": True}) as ydl:
        res = ydl.extract_info(f"ytsearch{PER_SEARCH}:{query}", download=False)
    return [e["id"] for e in res.get("entries", []) if e]


# Step 1: find videos
ids = []
for q in SEARCHES:
    print(f"Searching: {q}")
    for vid in find_ids(q):
        if vid not in ids:
            ids.append(vid)
print(f"\nFound {len(ids)} videos. Checking for Most Replayed data...\n")

# Step 2: save Most Replayed data for each good video
saved = skipped = 0
with yt_dlp.YoutubeDL({**opts, "skip_download": True}) as ydl:
    for i, vid in enumerate(ids, 1):
        path = os.path.join(OUT, f"{vid}.json")
        if os.path.exists(path):
            saved += 1
            continue
        try:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False)
        except Exception:
            print(f"[{i}/{len(ids)}] error, skipping")
            skipped += 1
            continue

        duration = info.get("duration") or 0
        heatmap = info.get("heatmap")
        if not heatmap or not (MIN_MINUTES * 60 <= duration <= MAX_MINUTES * 60):
            print(f"[{i}/{len(ids)}] skip: {info.get('title', '')[:50]}")
            skipped += 1
            continue

        with open(path, "w", encoding="utf-8") as f:
            json.dump({
                "id": vid,
                "title": info["title"],
                "duration": duration,
                "view_count": info.get("view_count"),
                "heatmap": heatmap,
            }, f, indent=2)
        saved += 1
        print(f"[{i}/{len(ids)}] saved: {info['title'][:50]}")
        time.sleep(1.5)  # small pause so YouTube doesn't block us

print(f"\nDone! Saved {saved}, skipped {skipped}. Files are in {OUT}")