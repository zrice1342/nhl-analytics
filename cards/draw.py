"""Drawing primitives for the share cards: fonts, colours, text, bars.

Everything is drawn from data with Pillow (never a screenshot), with the fonts bundled in
cards/fonts, so the same inputs give the same PNG bytes on any machine.
"""

import io
import re
from functools import cache
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont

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
def team_colors() -> dict[str, tuple[tuple[int, int, int], tuple[int, int, int]]]:
    """Each team's (main colour, accent), read from the website's teams.ts so there is one
    list of team colours. The accent is bright enough to read on the navy background."""
    text = TEAMS_TS.read_text(encoding="utf-8")
    return {
        abbrev: (hex_rgb(color), hex_rgb(accent))
        for abbrev, color, accent in re.findall(
            r"(\w{3}): \{ color: '(#\w+)', accent: '(#\w+)' \}", text
        )
    }


def team_accent(abbrev: str) -> tuple[int, int, int]:
    return team_colors().get(abbrev, (NAVY_LIGHT, SKY))[1]


def team_color(abbrev: str) -> tuple[int, int, int]:
    return team_colors().get(abbrev, ((51, 65, 85), SKY))[0]


def team_glow(abbrev: str) -> tuple[int, int, int]:
    """The colour of the background wash: the team's main colour, or its accent when the
    main one is too dark to show on navy (Leafs, Oilers, Kraken)."""
    color = team_color(abbrev)
    r, g, b = (c / 255 for c in color)
    return color if 0.299 * r + 0.587 * g + 0.114 * b > 0.22 else team_accent(abbrev)


def ink_on(rgb) -> tuple[int, int, int]:
    """White or navy text, whichever reads on this colour (Nashville gold, Leafs navy)."""
    r, g, b = (c / 255 for c in rgb)
    return NAVY if 0.299 * r + 0.587 * g + 0.114 * b > 0.6 else WHITE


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

    def wrap(self, s: str, f, width) -> list[str]:
        """Greedy word wrap to a pixel width, or to width(i) for line i (lines beside the
        badge are narrower than the ones below it)."""
        lines: list[str] = []
        line = ""
        for word in s.split():
            trial = f"{line} {word}".strip()
            w = width(len(lines)) if callable(width) else width
            if line and self.text_width(trial, f) > w:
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

    def glow(self, center, radius: float, color, strength: float = 0.32) -> None:
        """A soft round wash of the team colour fading into the navy."""
        size = round(radius * 2)
        mask = Image.radial_gradient("L").resize((size, size), Image.Resampling.BILINEAR)
        # radial_gradient is 0 at the centre and 181 at the middle of each side (255 in
        # the corners): fade to nothing by the side, eased so there is no visible rim
        mask = mask.point(lambda v: round(255 * strength * max(0.0, 1 - v / 181) ** 2))
        layer = Image.new("RGB", (size, size), color)
        cx, cy = center
        self.img.paste(layer, (round(cx - radius), round(cy - radius)), mask)

    def badge(self, center, radius: int, abbrev: str, headshot: bytes | None = None) -> None:
        """The card's who: the player's headshot on a disc of his team's colour with a
        small team chip, or (teams, no headshot) the team abbreviation on that disc. Drawn
        4x and scaled down for smooth edges."""
        s = 4
        r = radius * s
        ring = max(3, round(radius * 0.06)) * s
        color, accent = team_color(abbrev), team_accent(abbrev)
        chip_r = round(r * 0.34) if headshot else 0
        # room around the disc for the chip, which hangs off its lower right
        pad = chip_r // 2
        size = 2 * r + pad
        img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.ellipse((0, 0, 2 * r - 1, 2 * r - 1), fill=accent)
        d.ellipse((ring, ring, 2 * r - 1 - ring, 2 * r - 1 - ring), fill=color)

        if headshot:
            photo = Image.open(io.BytesIO(headshot)).convert("RGBA")
            inner = 2 * (r - ring)
            photo = photo.resize((inner, inner), Image.Resampling.LANCZOS)
            circle = Image.new("L", (inner, inner), 0)
            ImageDraw.Draw(circle).ellipse((0, 0, inner - 1, inner - 1), fill=255)
            # the photo's own cut-out transparency, clipped to the circle
            photo.putalpha(ImageChops.multiply(photo.getchannel("A"), circle))
            img.alpha_composite(photo, (ring, ring))
            # the team chip
            cx = cy = round(2 * r * 0.86)
            d.ellipse((cx - chip_r, cy - chip_r, cx + chip_r, cy + chip_r), fill=NAVY)
            cr = chip_r - ring
            d.ellipse((cx - cr, cy - cr, cx + cr, cy + cr), fill=color)
            f = font("display", round(chip_r * 0.82))
            d.text((cx, cy), abbrev, font=f, fill=ink_on(color), anchor="mm")
        else:
            f = font("display", round(r * 0.78))
            d.text((r, r + r * 0.04), abbrev, font=f, fill=ink_on(color), anchor="mm")

        img = img.resize((size // s, size // s), Image.Resampling.LANCZOS)
        cx, cy = center
        self.img.paste(img, (round(cx - radius), round(cy - radius)), img)

    def png(self) -> bytes:
        buf = io.BytesIO()
        # no timestamps or other metadata: identical pixels -> identical bytes. Level 6:
        # the team-colour wash makes level 9 a third slower for 3% smaller files
        self.img.save(buf, format="PNG", optimize=False, compress_level=6)
        return buf.getvalue()


def signed(v: float, digits: int = 1) -> str:
    s = f"{v:+.{digits}f}"
    return s.replace("-", "−")


def ordinal(n: int) -> str:
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"
