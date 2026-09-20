from PIL import Image, ImageDraw, ImageFilter
import math
import subprocess
from pathlib import Path

out = Path("artifacts/fmc-store/src/assets")
source = Image.open("frame_original_1.png").convert("RGB")
w, h = 1280, 720
base = Image.new("RGB", (w, h), source.getpixel((0, 0)))
base.paste(source.resize((1060, 596), Image.Resampling.LANCZOS), (160, 62))
# Keep the complete original device; never mask either end of its silhouette.
tip_x, tip_y = 184, 342
proc = subprocess.Popen([
    "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo",
    "-pix_fmt", "rgb24", "-s", "1280x720", "-r", "24", "-i", "-",
    "-an", "-c:v", "libx264", "-crf", "24", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", str(out / "hero-motion.mp4")
], stdin=subprocess.PIPE)
for i in range(192):
    phase = i / 192 * 2 * math.pi
    haze = Image.new("RGBA", (w, h))
    draw = ImageDraw.Draw(haze)
    for j in range(24):
        travel = ((j / 24 + i / 96) % 1)
        x = tip_x - travel * 174
        y = tip_y + math.sin(travel * 8 + phase) * travel * 13
        radius = 3 + travel * 17
        alpha = int(40 * (1 - travel) * (0.75 + 0.25 * math.sin(phase)))
        draw.ellipse((x-radius*1.5, y-radius, x+radius*1.5, y+radius),
                     fill=(255, 255, 255, alpha))
    haze = haze.filter(ImageFilter.GaussianBlur(6))
    glow = Image.new("RGBA", (w, h))
    g = ImageDraw.Draw(glow)
    for r in range(12, 0, -1):
        g.ellipse((tip_x-r, tip_y-r, tip_x+r, tip_y+r),
                  fill=(230, 55, 55, int((13-r)*7)))
    glow = glow.filter(ImageFilter.GaussianBlur(2))
    frame = Image.alpha_composite(base.convert("RGBA"), haze)
    frame = Image.alpha_composite(frame, glow).convert("RGB")
    if i == 24:
        frame.save(out / "hero-fallback.jpg", quality=90)
    proc.stdin.write(frame.tobytes())
proc.stdin.close()
if proc.wait() != 0:
    raise RuntimeError("Video encode failed")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i",
    str(out / "hero-motion.mp4"), "-an", "-c:v", "libvpx-vp9",
    "-crf", "33", "-b:v", "0", str(out / "hero-motion.webm")], check=True)