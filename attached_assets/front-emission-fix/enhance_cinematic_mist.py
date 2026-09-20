from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
import subprocess, math, shutil

assets = Path("artifacts/fmc-store/src/assets")
source = Path("attached_assets/front-emission-fix/cinematic-source.mp4")
shutil.copyfile(assets / "hero-motion.mp4", source)
w, h, fps = 1280, 394, 24
reader = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", str(source),
    "-vf", "fps=24,scale=1280:394", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    stdout=subprocess.PIPE)
writer = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo",
    "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
    "-an", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", str(assets / "hero-motion.mp4")], stdin=subprocess.PIPE)
i = 0
while True:
    pixels = reader.stdout.read(w*h*3)
    if len(pixels) != w*h*3:
        break
    frame = Image.frombytes("RGB", (w,h), pixels).convert("RGBA")
    mist = Image.new("RGBA", (w,h))
    draw = ImageDraw.Draw(mist)
    # Confine enhancement outside the front/left tip, never over the device.
    for j in range(32):
        t = (j/32 + i/100) % 1
        x = 350 - t*295
        y = 183 + math.sin(t*9 + i/18)*t*20
        r = 5 + t*24
        draw.ellipse((x-r*1.6,y-r,x+r*1.6,y+r),
                     fill=(248,255,252,int(85*(1-t))))
    mist = mist.filter(ImageFilter.GaussianBlur(8))
    frame = Image.alpha_composite(frame, mist).convert("RGB")
    if i == 24:
        frame.save(assets / "hero-fallback.jpg", quality=91)
    writer.stdin.write(frame.tobytes())
    i += 1
writer.stdin.close()
reader.stdout.close()
if writer.wait() or reader.wait():
    raise RuntimeError("Encoding failed")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i",
    str(assets / "hero-motion.mp4"), "-an", "-c:v", "libvpx-vp9",
    "-crf", "32", "-b:v", "0", str(assets / "hero-motion.webm")], check=True)