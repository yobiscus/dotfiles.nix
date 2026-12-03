#!/usr/bin/env python3
"""Choose a desktop wallpaper and update its Matugen palette."""
import argparse
import configparser
import fcntl
import json
import os
import shlex
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory


def open_picker(config, state):
    path = config / "waypaper/config.ini"
    preferences = configparser.ConfigParser(interpolation=None)
    preferences.read(path, encoding="utf-8")
    if not preferences.has_section("Settings"):
        preferences.add_section("Settings")
    settings = preferences["Settings"]
    folders = [Path.home() / "Pictures/Wallpapers", config / "wallpapers"]
    for folder in settings.get("folder", "").splitlines():
        image_folder = Path(folder).expanduser()
        if folder and image_folder not in folders:
            folders.append(image_folder)
    folders[0].mkdir(parents=True, exist_ok=True)
    settings["folder"] = "\n".join(map(str, folders))
    settings["backend"] = "none"
    settings["post_command"] = f"python3 {shlex.quote(str(Path(__file__).resolve()))} $wallpaper"
    settings["use_xdg_state"] = "False"
    settings.setdefault("subfolders", "True")
    if state.is_file():
        settings["monitors"] = "All"
        settings["wallpaper"] = state.read_text().rstrip("\n")
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".waypaper-", dir=path.parent) as temporary:
        staged = Path(temporary) / path.name
        with staged.open("w", encoding="utf-8") as output:
            preferences.write(output)
        staged.replace(path)
    os.execvp("waypaper", ["waypaper"])


def active_wallpapers():
    reply = subprocess.check_output(["hyprctl", "hyprpaper", "listactive"], text=True)
    return dict(line.split(": ", 1) for line in reply.splitlines() if ": " in line)


def set_monitor(monitor, image):
    reply = subprocess.check_output(
        ["hyprctl", "hyprpaper", "wallpaper", f"{monitor},{image},cover"], text=True,
    ).strip()
    if reply and reply.lower() != "ok":
        raise RuntimeError(reply)
    expected = Path(image).resolve()
    for _ in range(20):
        actual = active_wallpapers().get(monitor)
        if actual and Path(actual).resolve() == expected:
            return
        time.sleep(0.1)
    raise RuntimeError(f"Hyprpaper did not set the wallpaper on {monitor}")


def apply(image, state, restore=False):
    if not image.is_file() or any(char in str(image) for char in ",\r\n"):
        raise RuntimeError(f"Hyprpaper needs an existing image path without commas or line breaks: {image}")
    monitors = json.loads(subprocess.check_output(["hyprctl", "-j", "monitors"], text=True))
    if not monitors:
        raise RuntimeError("Hyprland has no active monitors")
    previous = active_wallpapers()
    changed = []
    try:
        for monitor in monitors:
            name = monitor["name"]
            if name in previous and Path(previous[name]).resolve() == image.resolve():
                continue
            changed.append(name)
            set_monitor(name, image)
        if not restore:
            subprocess.run([str(Path(__file__).with_name("matugen.sh")), str(image), "--source-color-index", "0"],
                           check=True)
            with TemporaryDirectory(prefix=".wallpaper-", dir=state.parent) as temporary:
                selection = Path(temporary) / state.name
                selection.write_text(str(image) + "\n")
                selection.replace(state)
    except (OSError, RuntimeError, subprocess.CalledProcessError):
        for name in changed:
            if name in previous:
                try:
                    set_monitor(name, previous[name])
                except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
                    print(f"Could not restore wallpaper on {name}: {error}", file=sys.stderr)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", nargs="?", type=Path, help="set this image directly")
    parser.add_argument("--restore", action="store_true", help="restore the selection at login")
    args = parser.parse_args()
    config = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    state = Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "dotfiles/wallpaper"
    if args.restore:
        if not state.exists():
            return
        for _ in range(15):
            try:
                if active_wallpapers():
                    break
            except subprocess.CalledProcessError:
                pass
            time.sleep(0.2)
        else:
            raise RuntimeError("Hyprpaper did not start")
    image = args.image
    if image is None and not args.restore:
        return open_picker(config, state)
    state.parent.mkdir(parents=True, exist_ok=True)
    with state.with_suffix(".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if args.restore:
            image = Path(state.read_text().rstrip("\n"))
        apply(image.expanduser().absolute(), state, args.restore)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        print(error, file=sys.stderr)
        subprocess.run(["notify-send", "Wallpaper switch failed", str(error)], check=False)
        sys.exit(1)
