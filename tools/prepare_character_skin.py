"""把透明底原始立绘整理成游戏使用的 569×752 画布。"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = ROOT / "tools" / "character-sources" / "yiyuyu.png"
DEFAULT_OUTPUT = ROOT / "static" / "assets" / "characters" / "yiyuyu.png"
CANVAS = (569, 752)
MAX_CONTENT_HEIGHT = 706
MAX_CONTENT_WIDTH = 549


def build(source: Path, output: Path) -> None:
    image = Image.open(source).convert("RGBA")
    alpha = image.getchannel("A")
    bbox = alpha.point(lambda value: 255 if value > 8 else 0).getbbox()
    if not bbox:
        raise RuntimeError(f"{source} 没有可用的透明立绘内容")
    content = image.crop(bbox)
    scale = min(MAX_CONTENT_HEIGHT / content.height, MAX_CONTENT_WIDTH / content.width)
    width = round(content.width * scale)
    height = round(content.height * scale)
    content = content.resize((width, height), Image.LANCZOS)
    canvas = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    canvas.alpha_composite(content, ((CANVAS[0] - width) // 2, (CANVAS[1] - height) // 2))
    output.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(output, "PNG", optimize=True)
    print(f"{source.name} -> {output.relative_to(ROOT)} ({CANVAS[0]}x{CANVAS[1]})")


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SOURCE
    output = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUTPUT
    build(source, output)
