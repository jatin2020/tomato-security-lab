"""Minimal PEP 517 build backend using Python standard library only."""

from __future__ import annotations

import base64
import csv
import hashlib
import io
import os
import tarfile
import zipfile
from pathlib import Path

NAME = "tomato-receipt-fmt"
DIST_NAME = "tomato_receipt_fmt"
VERSION = "0.4.1"
METADATA = f"""Metadata-Version: 2.1
Name: {NAME}
Version: {VERSION}
Summary: Lightweight delivery note and receipt formatter for food ordering workflows
Requires-Python: >=3.10
"""


def get_requires_for_build_wheel(config_settings=None):
    return []


def get_requires_for_build_sdist(config_settings=None):
    return []


def prepare_metadata_for_build_wheel(metadata_directory, config_settings=None):
    dist_info = Path(metadata_directory) / f"{DIST_NAME}-{VERSION}.dist-info"
    dist_info.mkdir(parents=True, exist_ok=True)
    (dist_info / "METADATA").write_text(METADATA, encoding="utf-8")
    (dist_info / "WHEEL").write_text(
        "Wheel-Version: 1.0\nGenerator: tomato-pep517\nRoot-Is-Purelib: true\nTag: py3-none-any\n",
        encoding="utf-8",
    )
    return dist_info.name


def build_wheel(wheel_directory, config_settings=None, metadata_directory=None):
    wheel_dir = Path(wheel_directory)
    wheel_dir.mkdir(parents=True, exist_ok=True)
    wheel_name = f"{DIST_NAME}-{VERSION}-py3-none-any.whl"
    wheel_path = wheel_dir / wheel_name
    dist_info_name = f"{DIST_NAME}-{VERSION}.dist-info"

    records: list[tuple[str, str, int]] = []
    pkg_root = Path(__file__).resolve().parent / DIST_NAME

    with zipfile.ZipFile(wheel_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(pkg_root.rglob("*")):
            if file_path.is_file() and "__pycache__" not in file_path.parts:
                arcname = f"{DIST_NAME}/{file_path.relative_to(pkg_root).as_posix()}"
                data = file_path.read_bytes()
                zf.writestr(arcname, data)
                digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest()).decode("ascii").rstrip("=")
                records.append((arcname, f"sha256={digest}", len(data)))

        meta_files = {
            f"{dist_info_name}/METADATA": METADATA.encode("utf-8"),
            f"{dist_info_name}/WHEEL": (
                b"Wheel-Version: 1.0\nGenerator: tomato-pep517\nRoot-Is-Purelib: true\nTag: py3-none-any\n"
            ),
            f"{dist_info_name}/top_level.txt": f"{DIST_NAME}\n".encode("utf-8"),
        }
        for arcname, data in meta_files.items():
            zf.writestr(arcname, data)
            digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest()).decode("ascii").rstrip("=")
            records.append((arcname, f"sha256={digest}", len(data)))

        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        for row in records:
            writer.writerow(row)
        writer.writerow((f"{dist_info_name}/RECORD", "", ""))
        zf.writestr(f"{dist_info_name}/RECORD", buf.getvalue().encode("utf-8"))

    return wheel_name


def build_sdist(sdist_directory, config_settings=None):
    sdist_dir = Path(sdist_directory)
    sdist_dir.mkdir(parents=True, exist_ok=True)
    sdist_name = f"{NAME}-{VERSION}.tar.gz"
    root = Path(__file__).resolve().parent
    prefix = f"{NAME}-{VERSION}"
    with tarfile.open(sdist_dir / sdist_name, "w:gz") as tf:
        for rel in ("pyproject.toml", "_build.py", "README.md"):
            full = root / rel
            if full.exists():
                tf.add(full, arcname=f"{prefix}/{rel}")
        for file_path in sorted((root / DIST_NAME).rglob("*")):
            if file_path.is_file() and "__pycache__" not in file_path.parts:
                arcname = f"{prefix}/{file_path.relative_to(root).as_posix()}"
                tf.add(file_path, arcname=arcname)
    return sdist_name
