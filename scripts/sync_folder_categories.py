#!/usr/bin/env python3
"""Fill static LANraragi categories from top-level content folders.

Dry-run by default. --apply creates missing categories and adds missing
archives; it never removes anything. The API key comes from LRR_API_KEY or
a hidden prompt.
"""
import argparse
import base64
import getpass
import hashlib
import json
import os
import pathlib
import urllib.parse
import urllib.request

FOLDERS = {
    "Official Translate": "Official",
    "Unofficial": "English Fan TL",
    "Japanese": "Japanese",
}
EXTENSIONS = {".cbz", ".zip", ".cbr", ".rar", ".7z", ".pdf"}


def archive_id(path):
    # LANraragi identifies an archive by the SHA1 of its first 512000 bytes.
    with open(path, "rb") as handle:
        return hashlib.sha1(handle.read(512000)).hexdigest()


def call(base, method, route, key=None):
    request = urllib.request.Request(base + route, method=method)
    if key:
        token = base64.b64encode(key.encode()).decode()
        request.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default="/mnt/hdd-backup/manga-raw/nsfw")
    parser.add_argument("--url", default="http://localhost:8123")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    known = {a["arcid"] for a in call(args.url, "GET", "/api/archives")}
    categories = {c["name"]: c for c in call(args.url, "GET", "/api/categories")}
    plan = []
    for folder, name in FOLDERS.items():
        base = pathlib.Path(args.root, folder)
        files = [p for p in base.rglob("*") if p.suffix.lower() in EXTENSIONS]
        ids = {archive_id(p) for p in files}
        current = set(categories.get(name, {}).get("archives", []))
        missing = sorted((ids & known) - current)
        print(f"{name}: files={len(files)} unique={len(ids)} "
              f"in_lrr={len(ids & known)} unknown={len(ids - known)} "
              f"already={len(current)} to_add={len(missing)}")
        plan.append((name, missing))

    if not args.apply:
        print("Dry-run only. Use --apply to write.")
        return

    key = os.environ.get("LRR_API_KEY") or getpass.getpass("LANraragi API key: ")
    for name, missing in plan:
        category = categories.get(name)
        if category:
            category_id = category["id"]
        else:
            query = urllib.parse.urlencode({"name": name})
            category_id = call(args.url, "PUT", "/api/categories?" + query,
                               key)["category_id"]
        for done, arcid in enumerate(missing, 1):
            call(args.url, "PUT", f"/api/categories/{category_id}/{arcid}", key)
            if done % 200 == 0 or done == len(missing):
                print(f"{name}: {done}/{len(missing)}", flush=True)


if __name__ == "__main__":
    main()
