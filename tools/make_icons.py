"""生成 PWA / iOS 主屏幕所需的 PNG 图标。

设计：深松绿渐变底 + 四瓣奶油色三叶草 + 金色茎。
所有尺寸都从一张 1024px 画布超采样缩小，保证手机主屏上边缘干净。
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUTPUT_DIR = ROOT / "public" / "assets" / "icons"
BASE = 1024


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def make_background() -> Image.Image:
    """松绿渐变 + 左上柔光 + 轻微暗角，避免纯色图标的呆板。"""
    yy, xx = np.mgrid[0:BASE, 0:BASE].astype(np.float32) / (BASE - 1)
    top_left = np.array(hex_to_rgb("#306b58"), dtype=np.float32)
    bottom_right = np.array(hex_to_rgb("#12352c"), dtype=np.float32)
    mix = np.clip(0.4 * xx + 0.6 * yy, 0, 1)[..., None]
    gradient = top_left * (1 - mix) + bottom_right * mix

    glow = np.exp(-(((xx - 0.28) ** 2) / 0.2 + ((yy - 0.19) ** 2) / 0.24))[..., None]
    gradient = gradient + np.array([38.0, 76.0, 58.0], dtype=np.float32) * glow * 0.55

    vignette = 1.0 - 0.26 * (((xx - 0.5) ** 2 + (yy - 0.5) ** 2) * 2.4)
    gradient = gradient * np.clip(vignette, 0.72, 1.0)[..., None]
    pixels = np.dstack([np.clip(gradient, 0, 255).astype(np.uint8), np.full((BASE, BASE), 255, dtype=np.uint8)])
    return Image.fromarray(pixels, "RGBA")


def heart_outline() -> list[tuple[float, float]]:
    """经典心形曲线。底部尖端在 (0, 17)，这里平移到“尖端在原点、花瓣朝上”。"""
    points = []
    for step in range(240):
        angle = (step / 240) * math.tau
        x = 16 * math.sin(angle) ** 3
        y = -(13 * math.cos(angle) - 5 * math.cos(2 * angle) - 2 * math.cos(3 * angle) - math.cos(4 * angle))
        points.append((x, y - 17))
    return points


def rotated(points: list[tuple[float, float]], angle: float) -> list[tuple[float, float]]:
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    return [(x * cos_a - y * sin_a, x * sin_a + y * cos_a) for x, y in points]


def draw_clover_layer(center_x: int, center_y: int, scale: float, color: tuple[int, int, int, int]) -> Image.Image:
    layer = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    outline = heart_outline()
    for index in range(4):
        angle = index * math.pi / 2
        polygon = [(center_x + x * scale, center_y + y * scale) for x, y in rotated(outline, angle)]
        draw.polygon(polygon, fill=color)
    return layer


def make_icon() -> Image.Image:
    icon = make_background()
    center_x, center_y = 512, 492
    scale = 10.2

    # 背景上的细金环，让图标在桌面上更精致；不会进入 maskable 安全区边缘之外。
    rings = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    ring_draw = ImageDraw.Draw(rings)
    for radius, alpha, width in ((382, 30, 4), (430, 16, 3)):
        ring_draw.ellipse(
            (center_x - radius, center_y - radius, center_x + radius, center_y + radius),
            outline=(230, 180, 95, alpha),
            width=width,
        )
    icon = Image.alpha_composite(icon, rings.filter(ImageFilter.GaussianBlur(0.6)))

    # 三叶草在背景上的投影
    shadow = draw_clover_layer(center_x, center_y + 18, scale, (6, 20, 16, 140))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    icon = Image.alpha_composite(icon, shadow)

    # 四瓣奶油色三叶草
    clover = draw_clover_layer(center_x, center_y, scale, (247, 231, 196, 255))
    icon = Image.alpha_composite(icon, clover)

    # 花瓣上的一点点高光，让奶油色不显得平
    highlight = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    highlight_draw = ImageDraw.Draw(highlight)
    highlight_draw.ellipse((center_x - 150, center_y - 320, center_x - 20, center_y - 150), fill=(255, 252, 240, 52))
    highlight = highlight.filter(ImageFilter.GaussianBlur(30))
    icon = Image.alpha_composite(icon, highlight)

    # 金色弯茎（从中心往左下弯曲）
    stem_layer = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    stem_draw = ImageDraw.Draw(stem_layer)
    bezier = []
    p0 = (center_x, center_y - 2)
    p1 = (center_x - 20, center_y + 138)
    p2 = (center_x - 88, center_y + 238)
    for step in range(80):
        t = step / 79
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
        bezier.append((x, y))
    stem_draw.line(bezier, fill=(230, 180, 92, 255), width=23, joint="curve")
    for x, y in (bezier[0], bezier[-1]):
        stem_draw.ellipse((x - 11.5, y - 11.5, x + 11.5, y + 11.5), fill=(230, 180, 92, 255))
    stem_layer = stem_layer.filter(ImageFilter.GaussianBlur(0.35))
    icon = Image.alpha_composite(icon, stem_layer)

    return icon


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    icon = make_icon()
    exports = {
        "icon-512.png": 512,
        "icon-maskable-512.png": 512,
        "icon-192.png": 192,
        "apple-touch-icon.png": 180,
        "favicon-32.png": 32,
    }
    for name, size in exports.items():
        resized = icon.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(OUTPUT_DIR / name, "PNG", optimize=True)
        print(f"{name}: {size}x{size} ({resized.size})")
    preview = icon.resize((512, 512), Image.Resampling.LANCZOS)
    preview.save(ROOT / "tools" / "icon-preview.png")
    print("preview -> tools/icon-preview.png")


if __name__ == "__main__":
    main()
