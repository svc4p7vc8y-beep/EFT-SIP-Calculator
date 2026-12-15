"""Beget forced SSH command. Install outside public_html, never from a release."""
import fcntl
import hashlib
import os
from pathlib import Path
import re
import shutil
import stat
import sys
import tempfile
from zipfile import ZipFile

LIMIT = 512 * 1024 * 1024
ROOTS = {
    "calculator": ("calc", "calc.eftsip.ru/public_html", "build-info.json"),
    "site": ("web", "mishin7t.beget.tech/public_html", "index.html"),
    "api": ("web", "mishin7t.beget.tech/public_html/api", "api.php"),
}
STATIC = set(".js .css .png .jpg .jpeg .webp .svg .ico .woff .woff2 .txt .json .webmanifest .html .xml .avif .gif .pdf .wasm".split())
ENTRY_POINTS = ["react.html", "index.html", "sw.js", "build-info.json"]


def allowed(name, scope):
    parts = name.split("/")
    if any(not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]*", p) for p in parts):
        return False
    if scope == "api":
        return len(parts) == 1 and (name in {"schema.sql", "price-catalog.seed.json"} or
                                    re.fullmatch(r"[A-Za-z0-9_-]+(?:\.example)?\.php", name))
    folders = {"assets", "icons", "knowledge"} if scope == "calculator" else {"assets", "icons", "projects", "site-assets"}
    return (len(parts) == 1 or parts[0] in folders) and Path(name).suffix in STATIC


def receive(stream, dest, checksum):
    digest = hashlib.sha256()
    with dest.open("xb") as output:
        while chunk := stream.read(1024 * 1024):
            if output.tell() + len(chunk) > LIMIT:
                raise ValueError("Oversized transfer")
            digest.update(chunk)
            output.write(chunk)
    if digest.hexdigest() != checksum:
        raise ValueError("Transfer checksum mismatch")


def deploy(home, role, command, stream):
    mode, scope, checksum = command.split()
    key, directory, required = ROOTS[scope]
    root = home / directory
    if key != role or mode not in {"publish", "check"} or not re.fullmatch(r"[a-f0-9]{64}", checksum):
        raise ValueError("Unexpected deploy command")
    if root.resolve(strict=True) != root:
        raise ValueError("Unexpected deployment directory")
    with tempfile.TemporaryDirectory(dir=home) as tmp:
        archive = Path(tmp) / "release.zip"
        receive(stream, archive, checksum)
        outputs = {}
        with ZipFile(archive) as package:
            if len(package.filelist) > 5000 or sum(m.file_size for m in package.filelist) > LIMIT:
                raise ValueError("Oversized release")
            for item in package.filelist:
                name = item.filename
                dest = root / name
                if not allowed(name, scope) or stat.S_ISLNK(item.external_attr >> 16) or name in outputs:
                    raise ValueError("Invalid release entry: " + name)
                if dest.resolve() != dest or (dest.exists() and not dest.is_file()):
                    raise ValueError("Unexpected target")
                stage = Path(tmp) / str(len(outputs))
                with package.open(item) as source, stage.open("xb") as output:
                    shutil.copyfileobj(source, output)
                outputs[name] = stage
        if required not in outputs or not outputs[required].stat().st_size:
            raise ValueError("Incomplete release")
        if mode == "publish":
            with (home / ".eft-deploy.lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                for name in sorted(outputs, key=lambda n: ENTRY_POINTS.index(n) if n in ENTRY_POINTS else -1):
                    dest = root / name
                    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                    if dest.resolve() != dest:
                        raise ValueError("Target changed")
                    stage = outputs[name]
                    stage.chmod(0o700)
                    os.replace(stage, dest)
        print(mode, scope, len(outputs), "files verified", checksum)


if __name__ == "__main__":
    os.umask(0o077)
    deploy(Path.home(), sys.argv[1], os.environ.get("SSH_ORIGINAL_COMMAND", ""), sys.stdin.buffer)
