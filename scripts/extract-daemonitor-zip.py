#!/usr/bin/env python3
"""Extract a Daemonitor release zip, including Windows archives that use backslashes."""

import os
import sys
import zipfile


def main() -> None:
    archive, dest = sys.argv[1], sys.argv[2]
    root = os.path.abspath(dest)
    os.makedirs(root, exist_ok=True)
    with zipfile.ZipFile(archive) as zf:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/").lstrip("/")
            if not name:
                continue
            target = os.path.normpath(os.path.join(root, name))
            if os.path.commonpath([root, os.path.abspath(target)]) != root:
                raise SystemExit(f"zip entry escapes destination: {info.filename}")
            if name.endswith("/"):
                os.makedirs(target, exist_ok=True)
                continue
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                out.write(src.read())


if __name__ == "__main__":
    main()
