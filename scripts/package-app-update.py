#!/usr/bin/env python3
"""Build one GitHub Pages artifact containing the website and signed App update."""

import argparse
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


BASE = "https://zhongzhenjie4-tech.github.io/silkloop-2027/app-update/"
ALLOWED_NAME = re.compile(r"[A-Za-z0-9._-]+")
ZIP_LIMIT = 8 * 1024 * 1024
UNCOMPRESSED_LIMIT = 24 * 1024 * 1024
BUNDLE_VERSION = "bundle-version.txt"
SCRIPT_DIR = Path(__file__).resolve().parent
REQUIRED = {"index.html", "app.js", "app-android.js", "journal-print.html", "journal-print.js"}


class AssetReferences(HTMLParser):
    """Collect explicit relative file references in top-level application views."""

    def __init__(self):
        super().__init__()
        self.files = set()

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in {"src", "href"} and value and value.startswith("./"):
                path = unquote(urlsplit(value).path[2:])
                if path:
                    self.files.add(path)


def validate_assets(source, allowlist):
    names = allowlist.read_text(encoding="utf-8").splitlines()
    allowed = set(names)
    if len(names) != len({name.lower() for name in names}) or not REQUIRED <= allowed:
        raise ValueError("Public asset allowlist has duplicates or missing Android files")
    for name in names:
        parts = name.split("/")
        if not all(p not in {".", ".."} and ALLOWED_NAME.fullmatch(p) for p in parts):
            raise ValueError(f"Invalid asset name: {name}")
        asset = source.joinpath(*parts)
        if not asset.is_file() or asset.is_symlink() or not asset.resolve().is_relative_to(source):
            raise ValueError(f"Missing or linked public asset: {name}")
        if asset.stat().st_size > UNCOMPRESSED_LIMIT:
            raise ValueError(f"Public asset exceeds unpack limit: {name}")
    for page in ("index.html", "journal-print.html"):
        parser = AssetReferences()
        parser.feed((source / page).read_text(encoding="utf-8"))
        missing = parser.files - allowed
        if missing:
            raise ValueError(f"Unpackaged references in {page}: {', '.join(sorted(missing))}")
    if sum((source / name).stat().st_size for name in names) > UNCOMPRESSED_LIMIT:
        raise ValueError("Public assets exceed Android unpack limit")
    return sorted(allowed)


def create_zip(source, archive, names, version):
    with ZipFile(archive, "x", compression=ZIP_DEFLATED, compresslevel=9) as bundle:
        for name in [BUNDLE_VERSION, *names]:
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o644) << 16
            data = f"{version}\n".encode() if name == BUNDLE_VERSION else (source / name).read_bytes()
            bundle.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    if archive.stat().st_size > ZIP_LIMIT:
        raise ValueError("ZIP exceeds Android download limit")


@contextmanager
def artifact_staging(destination):
    if destination.exists():
        raise ValueError(f"Output path already exists: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".silkloop-pages-", dir=destination.parent) as temp:
        staging = Path(temp) / "artifact"
        staging.mkdir()
        yield staging
        staging.rename(destination)


def sign_manifest(manifest, public_key):
    private_key = os.environ.pop("SILKLOOP_OTA_SIGNING_KEY", "")
    if not private_key:
        raise ValueError("No OTA signing key provided")
    # The PEM travels only through memory and the signer's stdin.
    signer = """
const fs = require('node:fs');
const crypto = require('node:crypto');
try {
  const key = crypto.createPrivateKey(fs.readFileSync(0));
  const manifest = fs.readFileSync(process.argv[1]);
  const pub = fs.readFileSync(process.argv[2]);
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength !== 3072) process.exit(2);
  const signature = crypto.sign('sha256', manifest, key);
  if (!crypto.verify('sha256', manifest, pub, signature)) process.exit(3);
  process.stdout.write(signature);
} catch { process.exit(4); }"""
    result = subprocess.run(
        ["node", "-e", signer, str(manifest), str(public_key)],
        input=private_key.encode("utf-8"),
        capture_output=True,
        check=False,
    )
    if result.returncode or len(result.stdout) != 384:
        raise ValueError("Signing failed or did not match the public key embedded in the App")
    manifest.with_suffix(".sig").write_bytes(result.stdout)


def build(source, destination, version, updated_at, notes, allowlist, public_key):
    names = validate_assets(source, allowlist)
    if not 0 < version < 2**53 or len(notes.encode("utf-8")) > 1024:
        raise ValueError("Version or release notes are outside Android limits")
    with artifact_staging(destination) as target:
        for name in [*names, "README.md", "vercel.json"]:
            if name not in names and not (source / name).is_file():
                continue
            if (source / name).is_symlink():
                raise ValueError(f"Linked website file: {name}")
            copy = target / PurePosixPath(name)
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source / name, copy)
        (target / ".nojekyll").touch()
        update = target / "app-update"
        immutable = update / "bundles"
        immutable.mkdir(parents=True)
        archive = update / "bundle.zip"
        create_zip(target, archive, names, version)
        with archive.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        shutil.copyfile(archive, immutable / f"{digest}.zip")

        data = {
            "version": version,
            "sha256": digest,
            "size": archive.stat().st_size,
            "updatedAt": updated_at,
            "notes": notes,
            "bundleUrl": BASE + f"bundles/{digest}.zip",
        }
        manifest = update / "version.json"
        manifest.write_bytes((json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
        sign_manifest(manifest, public_key)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--version", required=True, type=int)
    parser.add_argument("--updated-at", required=True)
    parser.add_argument("--notes", default="更新行程与离线资源")
    parser.add_argument("--allowlist", type=Path, default=SCRIPT_DIR / "public-assets.txt")
    parser.add_argument("--public-key", type=Path, default=SCRIPT_DIR / "ota_public_key.pem")
    args = parser.parse_args()
    date = datetime.fromisoformat(args.updated_at)
    if date.tzinfo is None:
        parser.error("--updated-at needs an explicit time zone")
    updated_at = date.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    try:
        data = build(
            args.source.resolve(strict=True),
            args.out.resolve(),
            args.version,
            updated_at,
            args.notes,
            args.allowlist,
            args.public_key,
        )
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Packaged version {data['version']}: {data['size']:,} bytes, SHA-256 {data['sha256']}")


if __name__ == "__main__":
    main()
