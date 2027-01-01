"""把原始立绘整理成网页可直接使用的透明底 PNG。

原始文件 1798634192713.png 实际是 WebP 编码，这里会：
1. 将其还原为真正的 PNG（同名覆盖根目录文件，原文件备份在 public/assets/character-source.webp）；
2. 从四边做泛洪填充，去掉纯白背景；
3. 对轮廓边缘做一次颜色去白（color-to-alpha），避免放在深色场景里出现白边；
4. 输出 public/assets/1798634192713.png 供游戏使用。
"""

from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "1798634192713.png"
ARCHIVE = ROOT / "public" / "assets" / "character-source.webp"
OUTPUT = ROOT / "public" / "assets" / "1798634192713.png"


def save_archived_source_as_png() -> Image.Image:
    """根目录文件可能是被错误命名的 WebP，统一整理成真 PNG。"""
    archive = Image.open(ARCHIVE)
    if archive.format != "WEBP":
        raise RuntimeError("character-source.webp 不是 WebP 文件")
    image = archive.convert("RGB")
    image.save(SOURCE, "PNG", optimize=True)
    return image


def build_background_mask(rgb: np.ndarray) -> np.ndarray:
    """从四条边出发，只吃掉与画布边缘连通的白色区域。"""
    height, width, _ = rgb.shape
    minimum = rgb.min(axis=2)
    maximum = rgb.max(axis=2)
    # 够白且不偏色，才算背景候选。阈值稍宽，可以把 WebP 压缩产生的灰白边一并吃掉。
    candidate = (minimum >= 230) & ((maximum - minimum) <= 18)

    visited = np.zeros((height, width), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    def push(y: int, x: int) -> None:
        if 0 <= y < height and 0 <= x < width and candidate[y, x] and not visited[y, x]:
            visited[y, x] = True
            queue.append((y, x))

    for x in range(width):
        push(0, x)
        push(height - 1, x)
    for y in range(height):
        push(y, 0)
        push(y, width - 1)

    while queue:
        y, x = queue.popleft()
        push(y - 1, x)
        push(y + 1, x)
        push(y, x - 1)
        push(y, x + 1)

    return visited


def dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    result = mask.copy()
    for _ in range(radius):
        expanded = result.copy()
        expanded[1:, :] |= result[:-1, :]
        expanded[:-1, :] |= result[1:, :]
        expanded[:, 1:] |= result[:, :-1]
        expanded[:, :-1] |= result[:, 1:]
        result = expanded
    return result


def make_cutout(image: Image.Image) -> Image.Image:
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    background = build_background_mask(rgb.astype(np.uint8))
    # 离背景 2px 以内、且偏白的像素是抗锯齿边缘
    near_background = dilate(background, 4) & ~background
    brightness = rgb.min(axis=2)
    chroma = rgb.max(axis=2) - brightness
    # 轮廓外侧的抗锯齿像素有时不是“很白”，而是带一点灰棕的过渡色；
    # 用更宽的阈值把它们也纳入颜色去白，否则放到深色场景上会有一圈浅边。
    fringe = near_background & (brightness >= 90) & (chroma <= 52)

    alpha = np.ones((*background.shape,), dtype=np.float32)
    alpha[background] = 0.0

    # 粗略估计边缘下方的前景色：找附近最暗的 3x3 邻域颜色。
    height, width, _ = rgb.shape
    base = rgb.copy()
    if fringe.any():
        ys, xs = np.where(fringe)
        for y, x in zip(ys, xs):
            y0, y1 = max(0, y - 2), min(height, y + 3)
            x0, x1 = max(0, x - 2), min(width, x + 3)
            neighborhood = rgb[y0:y1, x0:x1]
            neighbor_alpha = alpha[y0:y1, x0:x1]
            neighbor_min = neighborhood.min(axis=2)
            # 只参考真正的前景像素，避免把别的白边当参考
            opaque = neighbor_alpha > 0.95
            mask = opaque & (neighbor_min < brightness[y, x] - 20)
            if not mask.any():
                continue
            candidates = neighborhood[mask]
            # 最暗的邻居最接近轮廓线颜色
            darkest = candidates[candidates.min(axis=1).argmin()]
            white = np.array([255.0, 255.0, 255.0], dtype=np.float32)
            direction = white - darkest
            denominator = float(np.dot(direction, direction))
            if denominator < 1.0:
                continue
            coverage = float(np.dot(white - rgb[y, x], direction) / denominator)
            coverage = min(1.0, max(0.0, coverage))
            alpha[y, x] = coverage
            base[y, x] = darkest

    rgba = np.dstack([base, alpha * 255.0]).clip(0, 255).astype(np.uint8)
    cutout = Image.fromarray(rgba, "RGBA")

    # 轻微模糊 alpha 可以让 1px 的锯齿更柔和，但 RGB 保持不变
    alpha_image = cutout.getchannel("A").filter(ImageFilter.GaussianBlur(0.35))
    cutout.putalpha(alpha_image)

    # 裁掉四周过分宽裕的透明边，保留 24px 呼吸空间
    bbox = cutout.getbbox()
    if bbox:
        left, top, right, bottom = bbox
        pad = 24
        box = (
            max(0, left - pad),
            max(0, top - pad),
            min(cutout.width, right + pad),
            min(cutout.height, bottom + pad),
        )
        cutout = cutout.crop(box)
    return cutout


def main() -> None:
    image = save_archived_source_as_png()
    cutout = make_cutout(image)
    cutout.save(OUTPUT, "PNG", optimize=True)
    print(f"原始立绘：{image.size[0]}x{image.size[1]} -> {SOURCE.name}")
    print(f"透明底立绘：{cutout.size[0]}x{cutout.size[1]} -> {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
