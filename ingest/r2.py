"""Keep raw/ in sync with the R2 bucket, the permanent copy of every NHL API response.

raw/ is a local working copy: fetch.py writes to it, load.py reads from it. R2 holds the
same files gzipped, under the same relative path plus ".gz" (raw/shifts/2024020001.json ->
shifts/2024020001.json.gz).

    uv run python -m ingest.r2 push   # upload new files, and corrected ones fetch.py listed
    uv run python -m ingest.r2 pull   # download R2 files raw/ doesn't have yet

Most files never change, so sync is mostly "copy whatever the other side is missing". The
exception is the last few days' games, which fetch.py re-downloads to pick up the NHL's
corrections and lists in raw/.fetched when their content changed: push also uploads
those, unless R2 already holds the same bytes (gzip with a fixed timestamp is
deterministic, so its MD5, R2's ETag, compares content). push writes how many data files
it uploaded to the GitHub Actions output `changed`, which decides whether the nightly
workflow rebuilds.

pull only fills in missing files: a raw/ folder kept between runs (your machine) keeps
its older copy of a corrected game. The nightly workflow starts from an empty raw/.
"""

import gzip
import hashlib
import os
import sys
from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import boto3
from dotenv import load_dotenv

load_dotenv()

RAW = Path(__file__).resolve().parent.parent / "raw"
# One request per file and ~9,000 files a season: sending them in parallel turns a
# ~15 minute sync into about one minute. boto3 clients are safe to share across threads.
WORKERS = 16


def client():
    # R2 speaks the S3 API, so the standard S3 client works once pointed at R2's endpoint
    return boto3.client(
        "s3",
        endpoint_url=os.environ["R2_ENDPOINT"],
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
    )


def remote_etags(s3, bucket: str) -> dict[str, str]:
    """Every object key in the bucket and its ETag, the MD5 of a single-part upload (the
    listing comes back 1,000 keys per page)."""
    etags = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        etags.update({obj["Key"]: obj["ETag"].strip('"') for obj in page.get("Contents", [])})
    return etags


def compress(data: bytes) -> bytes:
    # mtime=0: the same bytes always gzip to the same bytes, so ETags compare content
    return gzip.compress(data, mtime=0)


def fetched_keys() -> set[str]:
    """The files fetch.py wrote this run (raw/.fetched), as R2 keys."""
    listing = RAW / ".fetched"
    if not listing.exists():
        return set()
    return {line + ".gz" for line in listing.read_text(encoding="utf-8").split()}


def local_keys() -> set[str]:
    """raw/ files as their R2 key, e.g. "shifts/2024020001.json.gz"."""
    return {p.relative_to(RAW).as_posix() + ".gz" for p in RAW.rglob("*.json")}


def run(label: str, keys: Iterable[str], copy_one: Callable[[str], None]) -> None:
    keys = sorted(keys)
    print(f"{label}: {len(keys)} files")
    with ThreadPoolExecutor(WORKERS) as pool:
        # list() so an exception in any worker is raised here, not silently dropped
        list(pool.map(copy_one, keys))
    print(f"{label}: done")


def push() -> None:
    s3, bucket = client(), os.environ["R2_BUCKET"]
    remote = remote_etags(s3, bucket)
    local = local_keys()

    def is_meta(key: str) -> bool:
        return key.endswith(".meta.json.gz")

    # new files, plus what fetch.py rewrote - if R2 doesn't already hold the same bytes
    candidates = {k for k in local if k not in remote} | (fetched_keys() & local)
    bodies = {k: compress((RAW / k.removesuffix(".gz")).read_bytes()) for k in candidates}
    data = {
        k
        for k, body in bodies.items()
        if not is_meta(k) and remote.get(k) != hashlib.md5(body).hexdigest()
    }
    # a .meta.json (its fetched_at differs every download) goes up with its data file
    metas = {k.removesuffix(".json.gz") + ".meta.json.gz" for k in data} & local
    metas |= {k for k in candidates if is_meta(k) and k not in remote}

    def upload(key: str) -> None:
        body = bodies.get(key) or compress((RAW / key.removesuffix(".gz")).read_bytes())
        s3.put_object(Bucket=bucket, Key=key, Body=body)

    run("push", data | metas, upload)
    (RAW / ".fetched").unlink(missing_ok=True)
    print(f"push: {len(data)} new or changed data files")
    if output := os.environ.get("GITHUB_OUTPUT"):
        with open(output, "a", encoding="utf-8") as f:
            print(f"changed={len(data)}", file=f)


def pull() -> None:
    s3, bucket = client(), os.environ["R2_BUCKET"]

    def download(key: str) -> None:
        body = s3.get_object(Bucket=bucket, Key=key)["Body"].read()
        path = RAW / key.removesuffix(".gz")
        path.parent.mkdir(parents=True, exist_ok=True)
        # write to a temp name and rename, so an interrupted pull never leaves a
        # half-written file that a later run would mistake for a complete one
        tmp = path.with_name(path.name + ".part")
        tmp.write_bytes(gzip.decompress(body))
        tmp.replace(path)

    run("pull", set(remote_etags(s3, bucket)) - local_keys(), download)


if __name__ == "__main__":
    commands = {"push": push, "pull": pull}
    if len(sys.argv) != 2 or sys.argv[1] not in commands:
        sys.exit("usage: python -m ingest.r2 push|pull")
    commands[sys.argv[1]]()
