#!/usr/bin/env python3
"""Install only the personal Focus files; leave bundled Herdr files alone."""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

source = Path(__file__).resolve().parent
target = Path(os.environ.get("HERDR_APP_HOME", str(Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "herdr-app")))
files = [source / "layouts/focus.svg"]
for file in files:
    destination = target / file.relative_to(source)
    if destination.exists() and destination.resolve() != file.resolve() and destination.read_bytes() != file.read_bytes():
        raise SystemExit(f"Personal file differs; preserve it before installing: {destination}")
for file in files:
    destination = target / file.relative_to(source)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_symlink() and destination.resolve() == file.resolve():
        continue
    if destination.exists() and destination.read_bytes() != file.read_bytes():
        raise SystemExit(f"Personal file differs; preserve it before installing: {destination}")
    destination.unlink(missing_ok=True)
    destination.symlink_to(file)

# Link the whole personal mod directory. Herdr canonicalizes the module root:
# individual helper-file links escape that boundary and imports are refused.
def link_module(name):
    module_source = source / "mods" / name
    module_target = target / "mods" / name
    module_target.parent.mkdir(parents=True, exist_ok=True)
    if module_target.is_symlink() and module_target.resolve() == module_source.resolve():
        return
    backup = module_target.with_name(f".{name}-install-{os.getpid()}")
    if module_target.exists() or module_target.is_symlink():
        if module_target.is_dir() and not module_target.is_symlink():
            for file in module_target.rglob("*"):
                if not file.is_file():
                    continue
                expected = module_source / file.relative_to(module_target)
                generated = file.suffix == ".ts" or file.name == "jsconfig.json"
                if not generated and (not expected.exists() or expected.read_bytes() != file.read_bytes()):
                    raise SystemExit(f"Personal file differs; preserve it before installing: {file}")
        module_target.rename(backup)
    try:
        module_target.symlink_to(module_source, target_is_directory=True)
    except OSError:
        if backup.exists() or backup.is_symlink():
            backup.rename(module_target)
        raise
    if backup.is_symlink():
        backup.unlink()
    elif backup.exists():
        shutil.rmtree(backup)


def node(layout, name):
    if layout.get("id") == name:
        return layout
    for child in (*layout.get("children", []), *layout.get("floating", [])):
        if found := node(child, name):
            return found
    return None


def replace_text(path, text):
    if not path.is_symlink() and path.exists() and path.read_text() == text:
        return
    temporary = path.with_name(f".{path.name}.focus-install-{os.getpid()}")
    temporary.write_text(text)
    temporary.replace(path)


# Herdr's Linux watcher sees the installed symlink entry. Updates to its
# out-of-tree source can otherwise leave the running mod on its old code.
for name in ("focus", "focus-editor"):
    link_module(name)
    os.utime(target / "mods" / name, None, follow_symlinks=False)


def install_companion(name, title, files):
    folder = target / "mods" / name
    marker = folder / ".focus-generated"
    if folder.exists() and not marker.is_file():
        raise SystemExit(f"Personal mod already exists: {folder}")
    folder.mkdir(exist_ok=True)
    marker.touch()
    for file, text in files.items():
        replace_text(folder / file, text)
    replace_text(folder / "mod.json", json.dumps({"place": "none", "title": title}) + "\n")


def replace_anchor(text, anchor, replacement, name):
    if text.count(anchor) != 1:
        raise SystemExit(f"Herdr's shipped {name} mod changed. Update its Focus override before installing.")
    return text.replace(anchor, replacement, 1)


# Keep Herdr's implementations and insert just the Focus hooks.
files_base = target / "mods/files/main.js"
if files_base.is_file():
    browser = replace_anchor(files_base.read_text(), "panes, focused, exec", "panes, exec", "Files")
    browser = replace_anchor(browser, ".overflow_hidden().bg(t.background)", ".overflow_hidden()", "Files")
    install_companion("focus-files", "Focus Files", {
        "files-context.js": (source / "focus-files-context.js").read_text(),
        "files-base.js": 'import { filesFocus as focused } from "./files-context.js";\n' + browser,
        "main.js": (source / "focus-files.js").read_text(),
    })

pane_base = target / "mods/pane/main.js"
if pane_base.is_file():
    pane = replace_anchor(pane_base.read_text(), "      .bg(t.background)\n", "", "Pane")
    install_companion("focus-pane", "Focus Pane", {"main.js": pane})

tabs_base = target / "mods/tabs/main.js"
if tabs_base.is_file():
    before_files = '      .when(enabled.includes("files"),'
    tabs = replace_anchor(tabs_base.read_text(), before_files,
                          '      .when(Boolean(space), el => el.child(editorButton(space, t, stop)))\n'
                          '      .children(recoveryButtons(stop))\n' + before_files, "Tabs")
    tabs = replace_anchor(tabs, "  init() {", "  init(_props, cx) {\n    listenForTransparencyToggle(cx);", "Tabs")
    tabs = replace_anchor(tabs, "const t = theme();", "const t = toolbarTheme(theme());", "Tabs")
    tabs = replace_anchor(tabs, ".items_center().bg(t.chrome).border_b(1).border_color(t.border)",
                          ".items_center()", "Tabs")
    tabs = replace_anchor(tabs, '.hover(s => s.bg(t.hover)).on_mouse_down("left", stop)',
                          '.cursor_pointer().hover(s => s.bg(on ? t.selected : t.hover)).on_mouse_down("left", stop)', "Tabs")
    tabs = replace_anchor(tabs, ".text_color(on ? t.foreground : t.muted)",
                          ".text_color(on ? t.activeText : t.muted)", "Tabs")
    tabs = replace_anchor(tabs, ".child(svg(icon).size(14)).child(label)",
                          ".child(svg(icon).size(14).text_color(toolbarIconColor(t, on))).child(label)", "Tabs")
    tabs = replace_anchor(tabs, 'const enabled = shared("workspace.panels") ?? ["files", "changes"];',
                          'const enabled = (shared("workspace.panels") ?? ["files"]).filter(id => id === "files");', "Tabs")
    tabs = replace_anchor(tabs, '      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))',
                          '      .when(Boolean(space), el => el.child(lazygitButton(t, stop)))\n'
                          '      .child(transparencyButton(t, stop))', "Tabs")
    install_companion("focus-tabs", "Focus Tabs", {
        "editor-button.js": (source / "focus-tabs.js").read_text(),
        "recovery.js": (source / "mods/focus-editor/recovery.js").read_text(),
        "main.js": ('import { editorButton, lazygitButton, listenForTransparencyToggle, recoveryButtons,'
                    ' toolbarIconColor, toolbarTheme, transparencyButton }'
                    ' from "./editor-button.js";\n' + tabs),
    })
    old_store = target / "data/tabs/store.json"
    new_store = target / "data/focus-tabs/store.json"
    if old_store.is_file() and not new_store.exists():
        new_store.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(old_store, new_store)

theme_target = target / "themes/focus.json"
if not theme_target.exists():
    theme_target.parent.mkdir(parents=True, exist_ok=True)
    replace_text(theme_target, (source / "themes/focus.json").read_text())
else:
    theme = json.loads(theme_target.read_text())
    colors = theme.get("colors", {})
    if colors.get("background") == theme["background"] + "00":
        del colors["background"]
        replace_text(theme_target, json.dumps(theme, indent=2) + "\n")
generated_wallpaper = subprocess.check_output(
    [sys.executable, str(source / "generate-focus-theme.py"), str(target)], text=True,
).strip()

# The app can hot-reload changing terminal addresses from this installed
# copy. The checkout remains the template, and layout click state stays in
# Herdr's usual .state file.
layout_source = source / "layouts/focus.json"
layout_target = target / "layouts/focus.json"
layout = json.loads(layout_source.read_text())
layout["background"]["image"] = generated_wallpaper
controller = node(layout, "focus-editor-controller")
controller["content"]["props"]["installed"] = True
if layout_target.exists() and layout_target.resolve() != layout_source.resolve():
    old = json.loads(layout_target.read_text())
    old_controller = node(old, "focus-editor-controller")
    managed = old_controller and old_controller.get("content", {}).get("props", {}).get("installed")
    if not managed and old != json.loads(layout_source.read_text()):
        raise SystemExit(f"Personal file differs; preserve it before installing: {layout_target}")
    if old.get("theme") == "focus-opaque":
        layout["theme"] = "focus-opaque"
    background = old.get("background")
    if isinstance(background, dict) and background.get("image") and background["image"] not in {
        "backgrounds/Nocturne-of-Steel-and-Glass.jpg", "layouts/focus-background.png",
    } and not background["image"].startswith("layouts/focus-background-"):
        layout["background"] = background
    mount = node(old, "focus-editor-source")
    if mount and mount.get("content", {}).get("terminal"):
        node(layout, "focus-editor-source")["content"] = mount["content"]
if files_base.is_file():
    node(layout, "files")["content"]["mod"] = "focus-files"
if pane_base.is_file():
    node(layout, "focus-terminal")["content"]["pane"]["header"]["content"]["mod"] = "focus-pane"
if tabs_base.is_file():
    node(layout, "tabs")["content"]["mod"] = "focus-tabs"
replace_text(layout_target, json.dumps(layout, indent=2, ensure_ascii=False) + "\n")

# Older app versions bound SVG reads to the config directory even though their
# module loader follows the directory link. Keep assets inside that boundary.
shutil.copytree(source / "mods/focus/icons", target / "focus-icons", dirs_exist_ok=True)

# Home Manager already links this user's keys to the checkout. For a regular
# config file, merge the Focus bindings and keep unrelated custom shortcuts.
keys_file = target / "keys.json"
source_keys = source / "keys.json"
if not keys_file.exists() or not keys_file.samefile(source_keys):
    keys = json.loads(keys_file.read_text()) if keys_file.exists() else json.loads(source_keys.read_text())
    source_bindings = json.loads(source_keys.read_text())
    keys["layout:focus"] = source_bindings["layout:focus"]
    for key, action in source_bindings["mod:frame-settings"].items():
        if keys.get("global", {}).get(key) == "app.settings":
            keys.setdefault("mod:frame-settings", {}).setdefault(key, action)
    for key in ("ctrl-left", "ctrl-right"):
        terminal = keys.get("terminal", {})
        word_motion = source_bindings["global"][key]
        if terminal.get(key) == word_motion:
            keys.setdefault("global", {}).setdefault(key, word_motion)
            del terminal[key]
    temporary = keys_file.with_name("keys.focus-install.tmp")
    temporary.write_text(json.dumps(keys, indent=2) + "\n")
    temporary.replace(keys_file)
else:
    # Herdr skips bindings for mods whose directories do not exist when it
    # reads keys.json. Force a fresh read after linking the mods, even when
    # Home Manager already points keys.json at the right content.
    os.utime(keys_file, None)
print(f"Installed Focus in {target}")
