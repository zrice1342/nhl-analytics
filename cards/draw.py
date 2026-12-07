"""Drawing primitives for the share cards: fonts, colours, text, bars.

Everything is drawn from data with Pillow (never a screenshot), with the fonts bundled in
cards/fonts, so the same inputs give the same PNG bytes on any machine.
"""

import io
import re
from functools import cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONTS = Path(__file__).parent / "fonts"
TEAMS_TS = Path(__file__).resolve().parents[1] / "web" / "src" / "teams.ts"

# the site's palette: navy header, white text, slate greys, sky accent
NAVY = (11, 23, 48)
NAVY_LIGHT = (24, 40, 74)
WHITE = (255, 255, 255)
SLATE_200 = (226, 232, 240)
SLATE_300 = (203, 213, 225)
SLATE_400 = (148, 163, 184)
SLATE_500 = (100, 116, 139)
SKY = (56, 189, 248)
# the diverging pair, lightened to read on navy: blue = added, red = cost
POSITIVE = (96, 165, 250)
NEGATIVE = (248, 113, 113)
TOTAL = SLATE_200

FONT_FILES = {
    "display": "BarlowCondensed-Bold.ttf",
    "display_semi": "BarlowCondensed-SemiBold.ttf",
    "body": "Barlow-Regular.ttf",
    "body_semi": "Barlow-SemiBold.ttf",
}


@cache
def font(kind: str, size: int) -> ImageFont.FreeTypeFont:
    # BASIC layout on every machine: Pillow uses libraqm when it finds one (Linux usually
    # does, Windows doesn't), which shifts glyphs and breaks the snapshot hashes
    return ImageFont.truetype(
        str(FONTS / FONT_FILES[kind]), size, layout_engine=ImageFont.Layout.BASIC
    )


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


@cache
def team_accents() -> dict[str, tuple[int, int, int]]:
    """Each team's accent colour (bright enough for the navy background), read from the
    website's teams.ts so there is one list of team colours."""
    text = TEAMS_TS.read_text(encoding="utf-8")
    return {
        abbrev: hex_rgb(accent)
        for abbrev, accent in re.findall(r"(\w{3}): \{ color: '#\w+', accent: '(#\w+)' \}", text)
    }


def team_accent(abbrev: str) -> tuple[int, int, int]:
    return team_accents().get(abbrev, SKY)


class Canvas:
    def __init__(self, width: int, height: int):
        self.width = width
        self.height = height
        self.img = Image.new("RGB", (width, height), NAVY)
        self.d = ImageDraw.Draw(self.img)

    def text(self, xy, s: str, f, fill=WHITE, anchor: str = "la") -> None:
        self.d.text(xy, s, font=f, fill=fill, anchor=anchor)

    def text_width(self, s: str, f) -> float:
        return self.d.textlength(s, font=f)

    def wrap(self, s: str, f, width: float) -> list[str]:
        """Greedy word wrap to a pixel width."""
        lines: list[str] = []
        line = ""
        for word in s.split():
            trial = f"{line} {word}".strip()
            if line and self.text_width(trial, f) > width:
                lines.append(line)
                line = word
            else:
                line = trial
        if line:
            lines.append(line)
        return lines

    def rect(self, box, fill, radius: int = 0) -> None:
        x0, y0, x1, y1 = box
        if x1 - x0 < 1 or y1 - y0 < 1:
            return
        self.d.rounded_rectangle((x0, y0, x1, y1), radius=min(radius, (x1 - x0) // 2), fill=fill)

    def hatched(self, box, color, radius: int = 0) -> None:
        """A striped bar: the luck part of a bar (same colour, diagonal stripes)."""
        x0, y0, x1, y1 = (round(v) for v in box)
        w, h = x1 - x0, y1 - y0
        if w < 1 or h < 1:
            return
        faded = tuple(round(c * 0.45 + n * 0.55) for c, n in zip(color, NAVY, strict=True))
        tile = Image.new("RGB", (w, h), faded)
        td = ImageDraw.Draw(tile)
        for x in range(-h, w + h, 12):
            td.line((x, h, x + h, 0), fill=color, width=5)
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
        self.img.paste(tile, (x0, y0), mask)

    def dashed_vline(self, x: float, y0: float, y1: float, fill=SLATE_300, dash=10, width=3):
        y = y0
        while y < y1:
            self.d.line((x, y, x, min(y + dash, y1)), fill=fill, width=width)
            y += dash * 1.8

    def png(self) -> bytes:
        buf = io.BytesIO()
        # no timestamps or other metadata: identical pixels -> identical bytes
        self.img.save(buf, format="PNG", optimize=False, compress_level=9)
        return buf.getvalue()


def signed(v: float, digits: int = 1) -> str:
    s = f"{v:+.{digits}f}"
    return s.replace("-", "−")


def ordinal(n: int) -> str:
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"
