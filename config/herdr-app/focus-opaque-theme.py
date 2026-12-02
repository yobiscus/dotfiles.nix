#!/usr/bin/env python3
"""Generate opaque Focus fills from its current Matugen palette."""
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


source = Path(sys.argv[1])
target = source.with_name("focus-opaque.json")
theme = json.loads(source.read_text())
for name in ("background", "canvas", "chrome", "surface", "raised", "popover"):
    if name in theme["colors"]:
        theme["colors"][name] = theme["colors"][name][:7]
text = json.dumps(theme, indent=2) + "\n"
if not target.exists() or target.read_text() != text:
    with TemporaryDirectory(prefix=".focus-theme-", dir=target.parent) as directory:
        temporary = Path(directory) / target.name
        temporary.write_text(text)
        temporary.replace(target)
