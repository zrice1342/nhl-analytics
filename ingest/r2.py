"""Keep raw/ in sync with the R2 bucket, the permanent copy of every NHL API response.

raw/ is a local working copy: fetch.py writes to it, load.py reads from it. R2 holds the
same files gzipped, under the same relative path plus ".gz" (raw/shifts/2024020001.json ->
shifts/2024020001.json.gz). Files are never changed after they are fetched, so syncing is
just "copy whatever the other side is missing" - no timestamps or checksums to compare.

    uv run python -m ingest.r2 push   # upload local files R2 doesn't have yet
    uv run python -m ingest.r2 pull   # download R2 files raw/ doesn't have yet
"""

import gzip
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


def remote_keys(s3, bucket: str) -> set[str]:
    """Every object key in the bucket (the listing comes back 1,000 keys per page)."""
    keys = set()
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        keys.update(obj["Key"] for obj in page.get("Contents", []))
    return keys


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

    def upload(key: str) -> None:
        body = gzip.compress((RAW / key.removesuffix(".gz")).read_bytes())
        s3.put_object(Bucket=bucket, Key=key, Body=body)

    run("push", local_keys() - remote_keys(s3, bucket), upload)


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

    run("pull", remote_keys(s3, bucket) - local_keys(), download)


if __name__ == "__main__":
    commands = {"push": push, "pull": pull}
    if len(sys.argv) != 2 or sys.argv[1] not in commands:
        sys.exit("usage: python -m ingest.r2 push|pull")
    commands[sys.argv[1]]()
