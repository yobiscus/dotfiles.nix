import { svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { run, shared, terminals } from "herdr";
import { recoverableEditors } from "./recovery.js";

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
  const on = address && terminals().some(t => t.address === address && t.state === "live");
  return h_flex().id("panel-neovim").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
    .text_size(12).bg(on ? theme.selected : theme.chrome).text_color(on ? theme.foreground : theme.muted)
    .hover(el => el.bg(theme.hover)).on_mouse_down("left", stop)
    .on_click(() => run("focus-editor.toggle"))
    .tooltip(on ? "Hide Neovim (Alt+E)" : "Show Neovim (Alt+E)")
    .child(svg("mods/workspace-chrome/terminal.svg").size(14)).child("Neovim");
}

export function lazygitButton(theme, stop) {
  return h_flex().id("panel-lazygit").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
    .text_size(12).bg(theme.chrome).text_color(theme.muted).cursor_pointer()
    .hover(el => el.bg(theme.hover)).on_mouse_down("left", stop)
    .on_click(() => run("focus-editor.lazygit"))
    .child(svg("mods/changes/changes.svg").size(14)).child("Lazygit");
}
