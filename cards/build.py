"""Render every share card and (optionally) upload them to the public R2 bucket.

Run in the nightly job after dbt build, alongside the publish step:

    uv run python -m cards.build --out cards/out            # render to a folder
    uv run python -m cards.build --out cards/out --upload   # ...and sync to R2

Bucket layout (served publicly at CARDS_PUBLIC_URL, e.g. https://cards.hockeygdb.com):

    og/{kind}/{id}.png          1200x630 link preview (og:image), fetched as ...png?v={as_of}
    portrait/{kind}/{id}.png    1080x1350 download, served as an attachment
    portrait/player/{id}-position.png
                                the same download vs his position's average, for a player
                                whose page can show both (its "Position avg" toggle)
    meta/{kind}/{id}.json       title, description, alt text and image URL for the
                                website's link-preview middleware (web/middleware.ts)
    manifest.json               {"as_of": ..., "season": ...}

kind is team, goalie, player or event; id is the NHL team or player id, or the What
Changed event id (events from the last feed.config.CARD_DAYS days only). The cache key is entity +
format + as-of date: the date is in the og:image URL (?v=), so a new day's card gets a new
URL and social sites fetch it again, while unchanged images keep their bytes (rendering
is deterministic) and are not re-uploaded.
"""

import argparse
import hashlib
import json
import os
import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from dotenv import load_dotenv

from cards import data, templates

load_dotenv()

WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@127.0.0.1:5433/warehouse")
FORMATS = ("og", "portrait")
HEADSHOT_CACHE = Path(__file__).parent / ".cache" / "headshots"


def render_all(out: Path) -> dict:
    """Write every card and its meta JSON under out/. Returns the manifest."""
    if out.exists():
        shutil.rmtree(out)
    with data.connect(WAREHOUSE_URL) as conn:
        season, as_of = data.current_season(conn)
        entities = [
            ("team", t["team_id"], t, templates.team_card, f"{t['abbrev']} goal differential")
            for t in data.teams(conn, season, as_of)
        ]
        entities += [
            ("goalie", g["player_id"], g, templates.goalie_card, f"{g['name']}: goaltending")
            for g in data.goalies(conn, season, as_of)
        ]
        skaters = data.players(conn, season, as_of)
        entities += [
            ("player", p["card_id"], p, templates.player_card, f"{p['name']}: scoring breakdown")
            for p in skaters
            if p["main"]
        ]
        # download only: the link preview and meta always show the page's main card
        extra = [
            ("player", p["card_id"], p, templates.player_card, None)
            for p in skaters
            if not p["main"]
        ]
        entities += [
            ("event", e["event_id"], e, templates.event_card, f"{_who(e)}: {_tag(e)}")
            for e in data.events(conn, season)
        ]

    headshots = fetch_headshots(
        sorted({row["headshot_url"] for *_, row, _, _ in entities if row.get("headshot_url")})
    )
    for *_, row, _, _ in entities + extra:
        row["headshot"] = headshots.get(row.get("headshot_url"))

    manifest = {"season": season, "as_of": as_of.isoformat()}
    for kind, entity_id, row, render, title in entities:
        headline = ""
        for fmt in FORMATS:
            png, headline = render(row, fmt)
            path = out / fmt / kind / f"{entity_id}.png"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(png)
        meta = {
            "title": f"{title} · HockeygDB",
            # the headline is the claim and the alt text
            "description": headline,
            "alt": headline,
            "image": f"og/{kind}/{entity_id}.png?v={manifest['as_of']}",
        }
        meta_path = out / "meta" / kind / f"{entity_id}.json"
        meta_path.parent.mkdir(parents=True, exist_ok=True)
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    for kind, card_id, row, render, _ in extra:
        path = out / "portrait" / kind / f"{card_id}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(render(row, "portrait")[0])
    (out / "manifest.json").write_text(json.dumps(manifest, sort_keys=True), encoding="utf-8")
    counts = {
        k: sum(1 for e in entities if e[0] == k) for k in ("team", "goalie", "player", "event")
    }
    print(f"rendered {counts} (+{len(extra)} position downloads) for {season} as of {as_of}")
    return manifest


def fetch_headshots(urls: list[str]) -> dict[str, bytes]:
    """The NHL headshots (transparent 336x336 PNGs), downloaded once and kept in
    HEADSHOT_CACHE: a URL names the season, team and player, so a cached file never goes
    stale. A missing photo isn't an error: that card draws the team disc instead."""
    import httpx

    HEADSHOT_CACHE.mkdir(parents=True, exist_ok=True)

    def get(url: str) -> tuple[str, bytes | None]:
        path = HEADSHOT_CACHE / url.split("://", 1)[-1].replace("/", "_")
        if path.exists():
            return url, path.read_bytes()
        try:
            r = client.get(url)
            r.raise_for_status()
        except httpx.HTTPError:
            return url, None
        path.write_bytes(r.content)
        return url, r.content

    with (
        httpx.Client(timeout=20, follow_redirects=True) as client,
        ThreadPoolExecutor(16) as pool,
    ):
        got = dict(pool.map(get, urls))
    missing = sum(1 for v in got.values() if v is None)
    print(f"headshots: {len(got) - missing} of {len(got)}")
    return {url: png for url, png in got.items() if png is not None}


def _who(e: dict) -> str:
    return e["entity_name"] if e["entity_type"] == "player" else f"{e['team_abbrev']} team"


def _tag(e: dict) -> str:
    return templates.EVENT_TAGS.get((e["change_type"], e["direction"]), e["change_type"]).lower()


def upload(out: Path) -> None:
    """Sync out/ to the cards bucket: upload new or changed files (by MD5, which R2
    reports as the ETag of a single-part upload) and delete cards that no longer exist
    (a player who dropped below the games floor, last season's goalie)."""
    from ingest.r2 import client

    bucket = os.environ["R2_CARDS_BUCKET"]
    s3 = client()
    remote: dict[str, str] = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        for obj in page.get("Contents", []):
            remote[obj["Key"]] = obj["ETag"].strip('"')

    local = {p.relative_to(out).as_posix(): p for p in out.rglob("*") if p.is_file()}
    changed = [
        key
        for key, path in sorted(local.items())
        if remote.get(key) != hashlib.md5(path.read_bytes()).hexdigest()
    ]

    def put(key: str) -> None:
        extra = {"CacheControl": "public, max-age=3600"}
        if key.endswith(".png"):
            extra["ContentType"] = "image/png"
            if key.startswith("portrait/"):
                kind, name = key.split("/")[1:]
                extra["ContentDisposition"] = f'attachment; filename="hockeygdb-{kind}-{name}"'
        else:
            extra["ContentType"] = "application/json; charset=utf-8"
            # the manifest says which day the cards are from: never stale for long
            if key == "manifest.json":
                extra["CacheControl"] = "public, max-age=300"
        s3.put_object(Bucket=bucket, Key=key, Body=local[key].read_bytes(), **extra)

    with ThreadPoolExecutor(16) as pool:
        list(pool.map(put, changed))
    # only our own prefixes are ever deleted
    stale = sorted(
        k for k in remote if k not in local and k.split("/")[0] in ("og", "portrait", "meta")
    )
    for i in range(0, len(stale), 1000):
        s3.delete_objects(
            Bucket=bucket, Delete={"Objects": [{"Key": k} for k in stale[i : i + 1000]]}
        )
    print(f"uploaded {len(changed)} changed of {len(local)}; deleted {len(stale)} stale")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--out", type=Path, default=Path("cards/out"))
    parser.add_argument("--upload", action="store_true", help="sync to the R2 cards bucket")
    args = parser.parse_args()
    render_all(args.out)
    if args.upload:
        upload(args.out)


if __name__ == "__main__":
    main()
