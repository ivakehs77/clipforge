import subprocess
import sys

import torch
import whisper


def srt_time(t):
    h = int(t // 3600)
    m = int(t % 3600 // 60)
    s = int(t % 60)
    ms = int((t - int(t)) * 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


video, start, end = sys.argv[1], sys.argv[2], sys.argv[3]

print("Step 1: cutting the clip...")
subprocess.run(
    ["ffmpeg", "-y", "-i", video, "-ss", start, "-to", end,
     "-c:v", "libx264", "-c:a", "aac", "clip.mp4"],
    check=True,
)

device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"Step 2: making captions on {device}...")
model = whisper.load_model("small.en", device=device)
result = model.transcribe("clip.mp4", fp16=False, language="en")

with open("clip.srt", "w", encoding="utf-8") as f:
    for i, seg in enumerate(result["segments"], start=1):
        f.write(f"{i}\n{srt_time(seg['start'])} --> {srt_time(seg['end'])}\n{seg['text'].strip()}\n\n")

print("Step 3: adding captions to the video...")
subprocess.run(
    ["ffmpeg", "-y", "-i", "clip.mp4", "-vf", "subtitles=clip.srt",
     "-c:a", "copy", "clip_captioned.mp4"],
    check=True,
)

print("Done! Open clip_captioned.mp4")