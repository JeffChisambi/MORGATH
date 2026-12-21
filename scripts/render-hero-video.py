"""Render the looping hero video from the original artwork.

Optional build dependencies: Pillow and imageio-ffmpeg. The web app only needs
public/hero-motion.mp4, not these Python packages.
"""
from pathlib import Path
import math
import random
import subprocess
from PIL import Image, ImageDraw
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT, FPS, DURATION = 1280, 720, 20, 10
background = Image.open(ROOT / 'public/hero-atmosphere.png').convert('RGB').resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
rng = random.Random(48)
blocks = []
for row in range(7):
    depth = row / 6
    y = HEIGHT * (.592 + .34 * depth**1.45)
    width = WIDTH * (.019 + .071 * depth**1.5)
    for column in range(5 + row):
        x = WIDTH * ((column + .5 + rng.uniform(-.35, .35)) / (5 + row))
        size = width * rng.uniform(.65, 1.2)
        blocks.append((x, y + rng.uniform(-4, 4), size, rng.uniform(.75, 1.25), rng.choice((-1, 1)), rng.choice((0, .12, .24, .36, .48, .6))))


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def displacement(t, direction):
    # Each movement is preceded and followed by a deliberate moment of stillness.
    if t < .8:
        return 0
    if t < 2.8:
        return direction * smooth((t - .8) / 2)
    if t < 4:
        return direction
    if t < 6:
        return direction * (1 - 1.65 * smooth((t - 4) / 2))
    if t < 7.2:
        return -.65 * direction
    if t < 9.2:
        return -.65 * direction * (1 - smooth((t - 7.2) / 2))
    return 0


command = [imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(ROOT / 'public/hero-motion.mp4')]
process = subprocess.Popen(command, stdin=subprocess.PIPE)
try:
    for frame in range(FPS * DURATION):
        t = frame / FPS
        layer = Image.new('RGBA', (WIDTH, HEIGHT))
        draw = ImageDraw.Draw(layer, 'RGBA')
        for x, y, width, variation, direction, delay in blocks:
            d = width * .20
            height = width * .26
            shift = displacement((t - delay) % DURATION, direction) * width * .20 * variation
            x0, top = x - width / 2, y - height - shift
            # Rectangular top and two shaded vertical faces.
            a = (x0, top); b = (x0 + width * .76, top - d * .43)
            c = (x0 + width, top); e = (x0 + width * .24, top + d * .43)
            low_e = (e[0], e[1] + height + shift); low_c = (c[0], c[1] + height + shift); low_a = (a[0], a[1] + height + shift)
            draw.polygon([a, e, low_e, low_a], fill=(9, 11, 15, 165))
            draw.polygon([e, c, low_c, low_e], fill=(18, 21, 26, 175))
            draw.polygon([a, b, c, e], fill=(50, 53, 58, 130))
            draw.line([a, b, c], fill=(136, 149, 163, 48), width=1)
        picture = Image.alpha_composite(background.convert('RGBA'), layer).convert('RGB')
        process.stdin.write(picture.tobytes())
finally:
    process.stdin.close()
code = process.wait()
if code:
    raise SystemExit(code)
print('Rendered public/hero-motion.mp4')
