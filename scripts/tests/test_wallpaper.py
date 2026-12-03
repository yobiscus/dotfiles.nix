import runpy
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "wallpaper.py"
apply = runpy.run_path(str(SCRIPT))["apply"]


class WallpaperTest(unittest.TestCase):
    def test_empty_success_reply_still_regenerates_the_palette(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            image = root / "new wallpaper.jpg"
            image.touch()
            state = root / "wallpaper"
            responses = [
                '[{"name": "eDP-1"}]',
                f"eDP-1: {root / 'old.jpg'}\n",
                "",  # Hyprpaper 0.8.5 acknowledges success with no text.
                f"eDP-1: {root / 'old.jpg'}\n",
                f"eDP-1: {image}\n",
            ]
            with (patch("subprocess.check_output", side_effect=responses),
                  patch("subprocess.run") as run, patch("time.sleep")):
                apply(image, state)

            run.assert_called_once_with(
                [str(SCRIPT.with_name("matugen.sh")), str(image), "--source-color-index", "0"],
                check=True,
            )
            self.assertEqual(state.read_text(), f"{image}\n")
