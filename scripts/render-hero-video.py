"""Render the hero's moving architectural landscape from its original artwork.

Optional build dependencies: Pillow and imageio-ffmpeg. Neither is required to
run the web app. All animation is rendered locally and loops seamlessly.
"""
from pathlib import Path
import random
import subprocess

from PIL import Image, ImageDraw, ImageOps
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT, FPS, DURATION = 1280, 720, 24, 12
background = Image.open(ROOT / 'public/hero-atmosphere.png').convert('RGB').resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
background_rgba = background.convert('RGBA')
rng = random.Random(84)

# Structures sit in rows on the original horizon and become larger towards the
# viewer. Their fixed bases and moving tops make them feel like architecture,
# not floating cards. The per-structure phase makes neighboring blocks move in
# opposing directions, while the common timing gives each phrase a quiet beat.
blocks = []
for row, (y, count, width, depth, travel) in enumerate([
    (455, 17, 47, 9, 24),
    (482, 13, 66, 13, 42),
    (520, 10, 90, 18, 65),
    (571, 8, 124, 24, 94),
    (643, 7, 160, 32, 130),
    (718, 6, 200, 40, 155),
]):
    for column in range(count):
        # Leave the bright vanishing point readable; movement frames the copy.
        x = (column + .5 + rng.uniform(-.17, .17)) * WIDTH / count
        if row < 3 and .42 * WIDTH < x < .58 * WIDTH:
            continue
        if rng.random() < .28:
            continue
        w = width * rng.uniform(.68, .92)
        d = depth * rng.uniform(.85, 1.12)
        h = travel * rng.uniform(.72, 1.1)
        phase = (column + row) % 2
        delay = rng.uniform(0, .75)
        tone = rng.randint(-5, 6)
        blocks.append((x, y + rng.uniform(-4, 4), w, d, h, phase, delay, tone))


# A restrained, fixed surface texture helps the new structures blend into the
# original landscape rather than looking like flat vector shapes.
noise = Image.effect_noise((WIDTH, HEIGHT), 35).convert('L')
texture = ImageOps.colorize(noise, black='#07090c', white='#646a70').convert('RGB')


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def movement(t):
    # At every end of the movement the structures rest before reversing.
    # Delay is wrapped into the cycle so the first and final frame match.
    if t < 1.2:
        return 0
    if t < 4.0:
        return smooth((t - 1.2) / 2.8)
    if t < 6.2:
        return 1
    if t < 9.0:
        return 1 - smooth((t - 6.2) / 2.8)
    return 0


def clamp(value):
    return max(0, min(255, value))


def draw_block(draw, x, y, width, depth, height, tone):
    """Draw an anchored, shaded cuboid, with seams and beveled highlights."""
    left, right = x - width / 2, x + width / 2
    # Top plane is a receding trapezoid; lower points remain fixed to the floor.
    front_left = (left, y - height)
    front_right = (right, y - height)
    back_left = (left + depth * .72, y - height - depth)
    back_right = (right + depth * .72, y - height - depth)
    foot_left = (left, y)
    foot_right = (right, y)
    foot_back_right = (right + depth * .72, y - depth)
    def color(r, g, b, alpha=255):
        return (clamp(r + tone), clamp(g + tone), clamp(b + tone), alpha)
    # Contact shadow grounds the moving building in the photograph.
    draw.polygon([(left - 6, y + 2), (right + 7, y + 2), (right + depth + 12, y - depth + 5), (left + depth, y - depth + 5)], fill=(0, 0, 0, 95))
    draw.polygon([front_right, back_right, foot_back_right, foot_right], fill=color(12, 15, 19, 250))
    draw.polygon([front_left, front_right, foot_right, foot_left], fill=color(23, 26, 30, 252))
    draw.polygon([front_left, back_left, back_right, front_right], fill=color(48, 52, 56, 255))
    draw.line([back_left, back_right], fill=color(118, 125, 131, 150), width=1)
    draw.line([front_left, front_right, back_right], fill=color(106, 116, 122, 135), width=1)
    draw.line([front_left, foot_left], fill=color(81, 89, 96, 85), width=1)
    # Subtle architectural joints and reflected light, clipped to front face.
    if height > 12:
        seam = y - height * .45
        draw.line([(left + 1, seam), (right - 1, seam)], fill=color(72, 77, 82, 75), width=1)
    if width > 95 and height > 25:
        for fraction in (.28, .7):
            sx = left + width * fraction
            draw.line([(sx, y - height + 2), (sx, y - 1)], fill=color(58, 65, 71, 55), width=1)


command = [imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(ROOT / 'public/hero-motion.mp4')]
process = subprocess.Popen(command, stdin=subprocess.PIPE)
try:
    for frame in range(FPS * DURATION):
        t = frame / FPS
        layer = Image.new('RGBA', (WIDTH, HEIGHT))
        draw = ImageDraw.Draw(layer, 'RGBA')
        for x, y, width, depth, travel, phase, delay, tone in blocks:
            progress = movement((t - delay) % DURATION)
            if phase:
                progress = 1 - progress
            # Some remain above the ground even at their lowest position.
            height = 5 + travel * (.12 + .88 * progress)
            draw_block(draw, x, y, width, depth, height, tone)
        alpha = layer.getchannel('A')
        textured = Image.blend(layer.convert('RGB'), texture, .22).convert('RGBA')
        textured.putalpha(alpha)
        picture = Image.alpha_composite(background_rgba, textured).convert('RGB')
        process.stdin.write(picture.tobytes())
finally:
    process.stdin.close()
if process.wait():
    raise SystemExit('Video encoding failed')
print('Rendered public/hero-motion.mp4')
