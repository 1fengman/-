"""从 PWA 图标生成 Android 启动图标和启动图源资源。"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "static" / "assets" / "icons" / "icon-512.png"
OUTPUT = ROOT / "assets"

CREAM = (247, 239, 223, 255)
FOREST = (31, 71, 61, 255)


def extract_clover(icon: Image.Image) -> Image.Image:
    """把奶白色三叶草从深绿背景里抠出来，作为 Android 自适应前景。"""
    pixels = np.array(icon.convert("RGBA"))
    red = pixels[:, :, 0].astype(np.float32)
    alpha = np.clip((red - 100) / (230 - 100), 0, 1)
    pixels[:, :, 3] = (alpha * 255).astype(np.uint8)
    pixels[alpha <= 0] = (0, 0, 0, 0)
    cutout = Image.fromarray(pixels, "RGBA")
    return cutout.crop(cutout.getbbox())


def main() -> None:
    OUTPUT.mkdir(exist_ok=True)
    icon = Image.open(SOURCE).convert("RGBA")

    icon.resize((1024, 1024), Image.LANCZOS).save(OUTPUT / "icon-only.png")
    Image.new("RGBA", (1024, 1024), FOREST).save(OUTPUT / "icon-background.png")

    clover = extract_clover(icon)
    scale = 900 / max(clover.size)
    clover = clover.resize(
        (round(clover.width * scale), round(clover.height * scale)),
        Image.LANCZOS,
    )
    foreground = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    foreground.alpha_composite(
        clover,
        ((1024 - clover.width) // 2, (1024 - clover.height) // 2),
    )
    foreground.save(OUTPUT / "icon-foreground.png")

    splash = Image.new("RGBA", (2732, 2732), CREAM)
    splash_icon = icon.resize((760, 760), Image.LANCZOS)
    splash.alpha_composite(
        splash_icon,
        ((2732 - splash_icon.width) // 2, (2732 - splash_icon.height) // 2),
    )
    splash.save(OUTPUT / "splash.png")

    splash_dark = Image.new("RGBA", (2732, 2732), FOREST)
    splash_clover = foreground.resize((900, 900), Image.LANCZOS)
    splash_dark.alpha_composite(
        splash_clover,
        ((2732 - splash_clover.width) // 2, (2732 - splash_clover.height) // 2),
    )
    splash_dark.save(OUTPUT / "splash-dark.png")

    print("android assets ready ->", OUTPUT)


if __name__ == "__main__":
    main()
