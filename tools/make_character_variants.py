"""从默认立绘生成不同衬衫颜色的 Android/网页立绘变体。"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "static" / "assets" / "1798634192713.png"
OUTPUT = ROOT / "static" / "assets" / "characters"


def smoothstep(edge0: float, edge1: float, value: np.ndarray) -> np.ndarray:
    t = np.clip((value - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)


def rgb_to_hsv(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    max_channel = rgb.max(axis=2)
    min_channel = rgb.min(axis=2)
    diff = max_channel - min_channel
    hue = np.zeros_like(max_channel)
    visible = diff > 1e-6
    red, green, blue = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    red_max = visible & (max_channel == red)
    hue[red_max] = ((green[red_max] - blue[red_max]) / diff[red_max]) % 6
    green_max = visible & (max_channel == green)
    hue[green_max] = ((blue[green_max] - red[green_max]) / diff[green_max]) + 2
    blue_max = visible & (max_channel == blue)
    hue[blue_max] = ((red[blue_max] - green[blue_max]) / diff[blue_max]) + 4
    hue /= 6
    saturation = np.where(max_channel > 0, diff / np.where(max_channel == 0, 1, max_channel), 0)
    return hue, saturation, max_channel


def hsv_to_rgb(hue: np.ndarray, saturation: np.ndarray, value: np.ndarray) -> np.ndarray:
    hue = hue % 1.0
    i = np.floor(hue * 6).astype(np.int32)
    f = hue * 6 - i
    p = value * (1 - saturation)
    q = value * (1 - saturation * f)
    t = value * (1 - saturation * (1 - f))
    result = np.zeros(hue.shape + (3,), dtype=np.float32)
    for index, (red, green, blue) in enumerate(
        [
            (value, t, p),
            (q, value, p),
            (p, value, t),
            (p, q, value),
            (t, p, value),
            (value, p, q),
        ]
    ):
        mask = (i % 6) == index
        result[mask] = np.stack([red[mask], green[mask], blue[mask]], axis=1)
    return result


def recolor_shirt(icon: Image.Image, target_hue: float, saturation_scale: float = 1.0) -> Image.Image:
    pixels = np.array(icon.convert("RGBA"))
    rgb = pixels[:, :, :3].astype(np.float32) / 255
    alpha = pixels[:, :, 3]
    hue, saturation, value = rgb_to_hsv(rgb)
    weight = (
        smoothstep(0.42, 0.50, hue)
        * (1 - smoothstep(0.68, 0.76, hue))
        * smoothstep(0.05, 0.18, saturation)
        * (alpha > 0)
    )
    next_hue = (hue + weight * (target_hue - hue)) % 1.0
    next_saturation = saturation * (1 - weight * (1 - saturation_scale))
    pixels[:, :, :3] = np.clip(hsv_to_rgb(next_hue, next_saturation, value) * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(pixels, "RGBA")


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    icon = Image.open(SOURCE).convert("RGBA")
    recolor_shirt(icon, 0.97, 0.94).save(OUTPUT / "coral.png")
    recolor_shirt(icon, 0.38, 0.78).save(OUTPUT / "mint.png")
    print("character variants ready ->", OUTPUT)


if __name__ == "__main__":
    main()
