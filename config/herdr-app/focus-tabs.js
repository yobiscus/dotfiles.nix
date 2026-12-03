import { svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { appHome, checking, nextCommand, notify, readTextFile, run, shared, terminals, writeTextFile } from "herdr";
import { recoverableEditors } from "./recovery.js";

const panesAreTranslucent = t => t.raised?.length === 9 && !t.raised.toLowerCase().endsWith("ff");

export function listenForTransparencyToggle(cx) {
  if (checking()) return;
  cx.spawn(async () => {
    for (;;) {
      if (await nextCommand() !== "transparency") continue;
      try {
        if (shared("layout") !== "focus") continue;
        const file = `${appHome()}/layouts/focus.json`;
        const previous = await readTextFile(file);
        const tree = JSON.parse(previous);
        tree.terminal_opacity = 0;
        tree.theme = tree.theme === "focus-opaque" ? "focus" : "focus-opaque";
        await writeTextFile(file, `${JSON.stringify(tree, null, 2)}\n`, previous);
      } catch (error) {
        notify({ title: "Could not toggle transparency", body: String(error), level: "error" });
      }
    }
  });
}

export function toolbarTheme(t) {
  const colors = { ...t, selected: t.muted, activeText: t.chrome.slice(0, 7) };
  if (!panesAreTranslucent(t)) return colors;
  return { ...colors, hover: t.toolbar_hover ?? t.surface.slice(0, 7), idleIcon: t.ansi8 };
}

export function toolbarIconColor(t, on) {
  return on ? t.activeText : t.idleIcon ?? t.muted;
}

export function transparencyButton(t, stop) {
  const on = panesAreTranslucent(t);
  return h_flex().id("focus-transparency").size(26).flex_none().items_center().justify_center().rounded(6)
    .bg(on ? t.selected : t.chrome).text_color(toolbarIconColor(t, on)).cursor_pointer()
    .hover(el => el.bg(on ? t.selected : t.hover)).on_mouse_down("left", stop)
    .on_click(() => run("focus-tabs.transparency"))
    .tooltip(`${on ? "Make panes opaque" : "Show wallpaper through panes"} (Ctrl+Space, then Shift+O)`)
    .child(svg("mods/workspace-chrome/layers.svg").size(14));
}

export function recoveryButtons(stop) {
  const count = recoverableEditors().length;
  if (!count) return [];
  return [h_flex().id("panel-neovim-recovery").h(18).min_w(18).px(4).flex_none().items_center().justify_center().rounded(4)
    .text_size(11).font_semibold().bg("#f38ba8").text_color("#17191d").cursor_pointer()
    .hover(el => el.bg("#f6a4ba")).on_mouse_down("left", stop)
    .on_click(() => run("mod.open", { name: "focus-editor" }))
    .tooltip("Recover Neovim editors from closed spaces").child(String(count))];
}

export function editorButton(space, theme, stop) {
  if (!space) return null;
  const address = shared("focus-editor.visibility")?.[space.id];
  const showingImage = shared("focus-editor.image-preview")?.space === space.id;
  const on = !showingImage && address && terminals().some(t => t.address === address && t.state === "live");
  return h_flex().id("panel-neovim").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
    .text_size(12).bg(on ? theme.selected : theme.chrome).text_color(on ? theme.activeText : theme.muted).cursor_pointer()
    .hover(el => el.bg(on ? theme.selected : theme.hover)).on_mouse_down("left", stop)
    .on_click(() => run("focus-editor.toggle"))
    .tooltip(on ? "Hide Neovim (Alt+E)" : "Show Neovim (Alt+E)")
    .child(svg("mods/workspace-chrome/terminal.svg").size(14).text_color(toolbarIconColor(theme, on))).child("Neovim");
}

export function lazygitButton(theme, stop) {
  return h_flex().id("panel-lazygit").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
    .text_size(12).bg(theme.chrome).text_color(theme.muted).cursor_pointer()
    .hover(el => el.bg(theme.hover)).on_mouse_down("left", stop)
    .on_click(() => run("focus-editor.lazygit"))
    .child(svg("mods/changes/changes.svg").size(14).text_color(toolbarIconColor(theme, false))).child("Lazygit");
}
