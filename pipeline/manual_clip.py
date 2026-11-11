# manual_clip.py
# Cut an exact time range from a video, with the same short word by word captions
# as the AI highlight clips.
#
# From Python:
#   from pipeline import make_clip, parse_time
#   clip = make_clip("gta.mp4", parse_time("4:00"), parse_time("7:00"), output_dir="output")

import os
import re
import subprocess

import numpy as np
import whisper
from scipy.io import wavfile

from .find_highlights import clock, cut_with_captions, write_captions

TOTAL_STEPS = 3
TIME_FORMAT = re.compile(r"^(?:(\d+):)?(\d+):(\d{2})$")


def parse_time(text):
    """Turn "4:00", "04:00", or "1:04:00" into seconds. Raises ValueError if the format is wrong."""
    match = TIME_FORMAT.match(text.strip())
    if not match:
        raise ValueError(f'"{text.strip()}" is not a time like 4:00 or 1:04:00')
    hours, minutes, seconds = int(match[1] or 0), int(match[2]), int(match[3])
    if seconds >= 60 or (match[1] is not None and minutes >= 60):
        raise ValueError(f'"{text.strip()}" is not a real time (minutes and seconds go up to 59)')
    return hours * 3600 + minutes * 60 + seconds


def video_duration(video_path):
    """Length of the video in seconds (raises if FFmpeg cannot read it)."""
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", video_path], capture_output=True, text=True, check=True)
    return float(out.stdout)


def make_clip(video_path, start, end, output_dir="output", on_progress=None):
    """Cut video_path from start to end (seconds) and burn in word by word captions.

    on_progress, if given, is called as on_progress(step, total_steps, message).
    Returns the clip: {"start", "end", "file"}.
    """
    def progress(step, message):
        if on_progress:
            on_progress(step, TOTAL_STEPS, message)

    if end <= start:
        raise ValueError("The end time must be after the start time")
    os.makedirs(output_dir, exist_ok=True)
    length = end - start

    # STEP 1: pull out only this part of the audio
    progress(1, f"Extracting audio from {clock(start)} to {clock(end)}")
    audio_path = f"{output_dir}/clip_audio.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(start), "-i", video_path,
                    "-t", str(length), "-ac", "1", "-ar", "16000", audio_path], check=True)
    sr, data = wavfile.read(audio_path)
    data = data.astype(np.float32) / 32768
    os.remove(audio_path)

    # STEP 2: captions with small.en, same as the AI highlight clips
    progress(2, "Transcribing captions with Whisper small.en")
    caption_model = whisper.load_model("small.en")
    srt_path = f"{output_dir}/clip_1.srt"
    write_captions(data, length, caption_model, srt_path)

    # STEP 3: cut the video and burn in the captions
    progress(3, "Cutting the clip")
    out_path = f"{output_dir}/clip_1.mp4"
    cut_with_captions(video_path, start, length, srt_path, out_path)
    return {"start": start, "end": end, "file": out_path}
