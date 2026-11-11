import sys
import yt_dlp

url = sys.argv[1]

with yt_dlp.YoutubeDL({"skip_download": True, "quiet": True}) as ydl:
    info = ydl.extract_info(url, download=False)

heatmap = info.get("heatmap")
if not heatmap:
    print("This video has no Most Replayed data. Try a more popular video.")
    sys.exit()

print(f"Video: {info['title']}")
print(f"Found {len(heatmap)} sections\n")

top = sorted(heatmap, key=lambda h: h["value"], reverse=True)[:5]
print("Top 5 most replayed moments:")
for h in top:
    m, s = divmod(int(h["start_time"]), 60)
    print(f"  {m}:{s:02}  score {h['value']:.2f}")