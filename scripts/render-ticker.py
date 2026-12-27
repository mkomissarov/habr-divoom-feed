#!/usr/bin/env python3
"""Render a wide TimesFrame ticker JPEG with Habr logo separators."""

from __future__ import annotations

import json
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FEED_PATH = PUBLIC / "habr.json"
LOGO_PATH = PUBLIC / "habr-logo.png"
OUT_PATH = PUBLIC / "t.jpg"
LOGO_OUT = PUBLIC / "h.jpg"

HEIGHT = 96
FONT_SIZE = 52
PAD_X = 28
LOGO_SIZE = 64
BG = (18, 24, 34)
FG = (244, 241, 234)
MAX_WIDTH = 28000


def load_font() -> ImageFont.FreeTypeFont:
    candidates = [
        os.environ.get("TICKER_FONT"),
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
    ]
    for path in candidates:
        if path and Path(path).is_file():
            return ImageFont.truetype(path, FONT_SIZE)
    raise SystemExit("No bold TTF font found for ticker rendering")


def headlines_from_feed() -> list[str]:
    payload = json.loads(FEED_PATH.read_text(encoding="utf-8"))
    rows = payload.get("DispData") or []
    titles = []
    for row in rows[1:]:
        title = str(row.get("AppData") or "").strip()
        if title:
            titles.append(title)
    if not titles and rows:
        titles.append(str(rows[0].get("AppData") or "").strip())
    if not titles:
        raise SystemExit("habr.json contained no headlines")
    return titles


def make_logo(size: int) -> Image.Image:
    logo = Image.open(LOGO_PATH).convert("RGBA")
    logo.thumbnail((size, size), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), BG + (255,))
    x = (size - logo.width) // 2
    y = (size - logo.height) // 2
    canvas.paste(logo, (x, y), logo)
    return canvas.convert("RGB")


def main() -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    font = load_font()
    titles = headlines_from_feed()
    logo = make_logo(LOGO_SIZE)
    logo.resize((72, 72), Image.Resampling.LANCZOS).save(LOGO_OUT, "JPEG", quality=90)

    dummy = Image.new("RGB", (8, 8), BG)
    measure = ImageDraw.Draw(dummy)
    pieces: list[tuple[str, int]] = []
    total = PAD_X
    for title in titles:
        width = int(measure.textlength(title, font=font))
        pieces.append((title, width))
        total += width + PAD_X + LOGO_SIZE + PAD_X
    total = min(max(total, 800), MAX_WIDTH)

    image = Image.new("RGB", (total, HEIGHT), BG)
    draw = ImageDraw.Draw(image)
    x = PAD_X
    text_y = (HEIGHT - FONT_SIZE) // 2 - 4
    logo_y = (HEIGHT - LOGO_SIZE) // 2
    for title, width in pieces:
        draw.text((x, text_y), title, font=font, fill=FG)
        x += width + PAD_X
        image.paste(logo, (x, logo_y))
        x += LOGO_SIZE + PAD_X
        if x >= total:
            break

    image.save(OUT_PATH, "JPEG", quality=82, optimize=True)
    print(f"Wrote {OUT_PATH} ({image.width}x{image.height}) and {LOGO_OUT}")


if __name__ == "__main__":
    main()
