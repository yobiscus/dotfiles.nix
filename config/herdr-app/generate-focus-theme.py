#!/usr/bin/env python3
"""Generate Focus's opaque palette and an abstract desktop backdrop."""
import hashlib
import json
import os
import shutil
import struct
import subprocess
import sys
import zlib
from pathlib import Path
from tempfile import TemporaryDirectory


def write_if_changed(path, data, previous=None):
    if path.exists() and path.read_bytes() == data:
        return True
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".focus-", dir=path.parent) as directory:
        temporary = Path(directory) / path.name
        temporary.write_bytes(data)
        if previous is not None and path.read_bytes() != previous:
            return False
        temporary.replace(path)
    return True


def png_chunk(kind, payload):
    checksum = zlib.crc32(kind + payload)
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", checksum)


def palette_ramp(theme):
    base = bytes.fromhex(theme["background"].lstrip("#"))
    tertiary = bytes.fromhex(theme["colors"].get("backdrop_tertiary", theme["ansi"][2]).lstrip("#"))
    primary = bytes.fromhex(theme["ansi"][4].lstrip("#"))
    midpoint = [a * 0.91 + b * 0.09 for a, b in zip(base, tertiary)]
    highlight = [a * 0.77 + b * 0.23 for a, b in zip(base, primary)]
    return bytes(
        round(start + (end - start) * step / 128)
        for left, right in ((base, midpoint), (midpoint, highlight))
        for step in range(128)
        for start, end in zip(left, right)
    )


def desktop_wallpaper():
    if selected := os.environ.get("HERDR_FOCUS_WALLPAPER"):
        return Path(selected).expanduser().resolve()
    state = Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state")
    saved = state / "dotfiles/wallpaper"
    if saved.is_file():
        image = Path(saved.read_text().rstrip("\n")).expanduser()
        if image.is_file():
            return image.resolve()
    config = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    return (config / "wallpapers/fall-echo-tries.png").resolve()


def abstract_wallpaper(theme):
    ramp = palette_ramp(theme)
    source = desktop_wallpaper()
    magick = os.environ.get("HERDR_FOCUS_MAGICK") or shutil.which("magick")
    if magick and source.is_file():
        return subprocess.run([
            magick, f"{source}[0]", "-auto-orient", "-alpha", "off", "-resize", "720x440^",
            "-gravity", "center", "-extent", "720x440", "-colorspace", "Gray",
            "-virtual-pixel", "mirror", "-swirl", "125", "-wave", "16x240",
            "-crop", "704x396+0+0", "+repage", "-blur", "0x12", "-contrast-stretch", "2%x2%",
            "ppm:-", "-clut", "-resize", "1600x900!", "-strip", "-depth", "8",
            "-define", "png:color-type=2", "png:-",
        ], input=b"P6\n256 1\n255\n" + ramp, stdout=subprocess.PIPE, check=True).stdout

    width, height = 256, 144
    rows = (b"\0" + ramp) * height
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", header)
            + png_chunk(b"IDAT", zlib.compress(rows)) + png_chunk(b"IEND", b""))


home = Path(sys.argv[1])
theme = json.loads((home / "themes/focus.json").read_text())
wallpaper = abstract_wallpaper(theme)
identifier = hashlib.sha256(wallpaper).hexdigest()[:12]
image = f"layouts/focus-background-{identifier}.png"
write_if_changed(home / image, wallpaper)
for name in ("background", "canvas", "chrome", "surface", "raised", "popover"):
    if name in theme["colors"]:
        theme["colors"][name] = theme["colors"][name][:7]
write_if_changed(home / "themes/focus-opaque.json", (json.dumps(theme, indent=2) + "\n").encode())

if "--refresh-layout" in sys.argv[2:]:
    layout = home / "layouts/focus.json"
    if layout.is_file():
        for _ in range(5):
            previous = layout.read_bytes()
            tree = json.loads(previous)
            background = tree.get("background")
            old = background.get("image", "") if isinstance(background, dict) else ""
            if old == image or not (old == "layouts/focus-background.png" or old.startswith("layouts/focus-background-")):
                break
            background["image"] = image
            if write_if_changed(layout, (json.dumps(tree, indent=2) + "\n").encode(), previous):
                break
        else:
            raise RuntimeError("Focus changed during the wallpaper update")
else:
    print(image)
