"""Build and verify the upload archive without modifying a previous valid build."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    "manifest.json", "service-worker.js", "offscreen.html", "offscreen.js",
    "popup.html", "popup.css", "popup.js", "device-permission.html",
    "device-permission.css", "device-permission.js",
    *(f"icons/icon-{size}.png" for size in (16, 32, 48, 128)),
]


def build():
    payload = {name: (ROOT / name).read_bytes() for name in FILES}
    manifest = json.loads(payload["manifest.json"])
    version = manifest["version"]
    refs = [manifest["background"]["service_worker"], manifest["action"]["default_popup"],
            *manifest["icons"].values(), *manifest["action"]["default_icon"].values()]
    if not all(payload.values()) or not set(refs).issubset(payload):
        raise ValueError("Empty resource or missing manifest dependency")
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    target = dist / f"tab-audio-router-{version}.zip"
    with TemporaryDirectory(dir=dist) as folder:
        temp = Path(folder) / "upload.zip"
        with ZipFile(temp, "w", ZIP_DEFLATED) as archive:
            for name, content in payload.items():
                archive.writestr(name, content)
        with ZipFile(temp) as archive:
            if archive.namelist() != FILES or any(archive.read(k) != v for k, v in payload.items()):
                raise ValueError("Archive verification failed")
        temp.replace(target)
    print(target)


if __name__ == "__main__":
    build()
