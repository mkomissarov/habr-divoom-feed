#!/usr/bin/env python3
"""Render full headline cards and pack them into a looping GIF."""

from __future__ import annotations

import json
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FEED_PATH = PUBLIC / "habr.json"
OUT_GIF = PUBLIC / "n.gif"
OUT_WEBP = PUBLIC / "n.webp"
PREVIEW_DIR = PUBLIC / "cards"

WIDTH = 800
HEIGHT = 640
PAD = 36
LOGO = 120
BG = (15, 25, 33)
FG = (244, 241, 234)
MUTED = (168, 180, 196)
FRAME_MS = 8000
MIN_FONT = 28
MAX_FONT = 44

SOURCES = {
    "habr": {"label": "Хабр", "logo": PUBLIC / "habr-logo.png"},
    "vc": {"label": "vc.ru", "logo": PUBLIC / "vc-logo.png"},
    "forbes": {"label": "Forbes", "logo": PUBLIC / "forbes-logo.png"},
}


def load_font(size: int) -> ImageFont.FreeTypeFont:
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
            return ImageFont.truetype(path, size)
    raise SystemExit("No bold TTF font found for headline cards")


def load_logo(path: Path) -> Image.Image:
    logo = Image.open(path).convert("RGBA")
    logo.thumbnail((LOGO, LOGO), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (LOGO, LOGO), (0, 0, 0, 0))
    x = (LOGO - logo.width) // 2
    y = (LOGO - logo.height) // 2
    canvas.paste(logo, (x, y), logo)
    return canvas


def wrap_text(text: str, font: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    draw = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    words = text.split()
    lines: list[str] = []
    current = ""

    def width_of(value: str) -> float:
        return float(draw.textlength(value, font=font))

    def push_broken(word: str) -> str:
        chunk = ""
        for char in word:
            trial = chunk + char
            if chunk and width_of(trial) > max_width:
                lines.append(chunk)
                chunk = char
            else:
                chunk = trial
        return chunk

    for word in words:
        trial = word if not current else f"{current} {word}"
        if width_of(trial) <= max_width:
            current = trial
            continue
        if current:
            lines.append(current)
            current = ""
        if width_of(word) <= max_width:
            current = word
        else:
            current = push_broken(word)
    if current:
        lines.append(current)
    return lines or [text]


def fit_headline(text: str) -> tuple[ImageFont.FreeTypeFont, list[str], int]:
    max_width = WIDTH - PAD * 2
    text_top = PAD + LOGO + 28
    available = HEIGHT - text_top - PAD
    for size in range(MAX_FONT, MIN_FONT - 1, -2):
        font = load_font(size)
        lines = wrap_text(text, font, max_width)
        line_h = size + 10
        if len(lines) * line_h <= available:
            return font, lines, line_h
    font = load_font(MIN_FONT)
    lines = wrap_text(text, font, max_width)
    line_h = MIN_FONT + 8
    if len(lines) * line_h > available:
        raise SystemExit(f"Headline does not fit on card: {text}")
    return font, lines, line_h


def source_of(app_title: str) -> str:
    prefix = app_title.split("-", 1)[0].strip().lower()
    if prefix not in SOURCES:
        raise SystemExit(f"Unknown headline source: {app_title}")
    return prefix


def render_card(source: str, title: str) -> Image.Image:
    meta = SOURCES[source]
    card = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(card)
    logo = load_logo(meta["logo"])
    card.paste(logo, (PAD, PAD), logo)
    label_font = load_font(32)
    draw.text((PAD + LOGO + 20, PAD + 40), meta["label"], font=label_font, fill=MUTED)

    font, lines, line_h = fit_headline(title)
    y = PAD + LOGO + 28
    for line in lines:
        draw.text((PAD, y), line, font=font, fill=FG)
        y += line_h
    return card


def headlines() -> list[tuple[str, str]]:
    payload = json.loads(FEED_PATH.read_text(encoding="utf-8"))
    rows = payload.get("DispData") or []
    items = []
    for row in rows:
        title = str(row.get("AppData") or "").strip()
        app_title = str(row.get("AppTitle") or "").strip()
        if app_title.startswith("meta-") or app_title.startswith("chunk-"):
            continue
        if title and app_title:
            items.append((source_of(app_title), title))
    if not items:
        raise SystemExit("habr.json contained no headlines")
    return items


def main() -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    frames = []
    for index, (source, title) in enumerate(headlines(), start=1):
        card = render_card(source, title)
        preview = PREVIEW_DIR / f"{index:02d}-{source}.png"
        card.save(preview)
        frames.append(card)
        print(f"{preview.name}: {title}")

    frames[0].save(
        OUT_GIF,
        save_all=True,
        append_images=frames[1:],
        duration=FRAME_MS,
        loop=0,
        optimize=False,
    )
    frames[0].save(
        OUT_WEBP,
        save_all=True,
        append_images=frames[1:],
        duration=FRAME_MS,
        loop=0,
        quality=80,
        method=4,
    )
    print(f"Wrote {OUT_GIF} ({len(frames)} frames, {OUT_GIF.stat().st_size} bytes)")
    print(f"Wrote {OUT_WEBP} ({len(frames)} frames, {OUT_WEBP.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
