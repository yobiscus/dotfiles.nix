import { View, div, svg } from "gpui-kit";
import { h_flex, ScrollHandle, v_flex } from "gpui-base";
import { checking, closeOverlay, focused, hc, layout, nextCommand, panes, props, run, theme, window } from "herdr";
import {
  activeSpace, context, currentSpace, editorFor, editorPanel, editorPreview, editorSource, editorStack,
  editorVisible, findNode, hide, mount, openFile, previewImageFor, reconcileEditors, rememberedEditor, rememberEditor,
  report, requestPreview, resolveFile, show, toggle,
} from "./editor.js";
import { Picker, togglePicker } from "./picker.js";
import { Preview } from "./preview.js";
import { recoverableEditors } from "./recovery.js";
import { Lazygit, toggleLazygit } from "./lazygit.js";

export default class SpaceEditor extends View {
  init(_props, cx) {
    const { mode, at, overlay } = props() ?? {};
    this.mode = mode;
    this.overlay = overlay;
    if (checking()) return;
    if (mode === "picker") this.view = new Picker(at, overlay, cx);
    if (mode === "preview") this.view = new Preview(cx);
    if (mode === "lazygit") this.view = new Lazygit(props(), cx);
    if (mode === "picker" || mode === "lazygit") return;
    if (mode === "recovery") {
      this.recoveryIndex = 0;
      this.recoveryScroll = ScrollHandle.new();
      this.recoveryFocus = cx.focus_handle();
      this.recoveryFocus.focus();
      return;
    }
    cx.spawn(async cx => {
      for (;;) {
        const command = await nextCommand();
        if (mode === "controller") {
          cx.spawn(async cx => {
            try { await this.command(command, cx); }
            catch (error) { report(error); }
          });
        } else if (command === "focus") {
          this.focusEditor();
        }
      }
    });
    if (mode !== "controller") return;
    this.lastPane = new Map();
    cx.timer.every(300, cx => this.sync(cx));
    const warned = new Set();
    cx.timer.every(2000, cx => reconcileEditors(cx, warned));
  }

  async command(command, cx) {
    if (command === "lazygit") {
      const at = context(), focus = focused();
      const terminal = focus?.shown || focus?.terminal;
      return toggleLazygit(at && terminal && focus.space === at.space
        ? { ...at, terminal, cwd: focus.cwd || at.cwd } : at);
    }
    if (command === "toggle") return toggle();
    if (command === "hide") return hide();
    if (command === "left" || command === "right" || command.startsWith("arrow-")) return this.navigate(command);
    if (command === "pick") return togglePicker(context());
    if (command === "focus-source") {
      this.focusSpace = activeSpace()?.id;
      return this.sync(cx);
    }
    if (command.startsWith("open:")) {
      const at = JSON.parse(command.slice(5)), space = currentSpace(at.space);
      if (!space || space.machine !== at.machine) return;
      if (at.preview === true && activeSpace()?.id === space.id) {
        this.space = space.id;
        this.focusSpace = undefined;
      }
      const file = await resolveFile(space, at.file, at.cwd);
      if (!file) throw new Error("This file is no longer available");
      return openFile(space, file, { cwd: at.cwd, preview: at.preview === true });
    }
  }

  focusEditor() {
    const space = activeSpace();
    if (editorFor(space)) run(previewImageFor(space) ? "focus-editor.toggle" : "focus-editor.focus-source");
  }

  navigate(command) {
    const f = focused(), arrow = command.startsWith("arrow-"), direction = arrow ? command.slice(6) : command;
    const editor = editorFor(activeSpace());
    if (arrow && !editorVisible()) {
      if (f?.terminal) return hc(["keys", f.terminal, direction === "left" ? "alt+b" : "alt+f"]);
      return;
    }
    if (!editor || f?.terminal !== editor.address) {
      if (f?.pane && f.tab) this.lastPane.set(f.tab, f.pane);
      return run("pane.go", { direction });
    }
    if (direction === "left") {
      const tab = f.tab, candidates = panes().filter(p => p.tab === tab && p.terminal);
      const pane = candidates.find(p => p.pane === this.lastPane.get(tab)) ?? candidates.at(-1);
      if (pane) run("pane.focus", { pane: pane.pane });
    }
  }

  sync(cx) {
    const tree = layout(), space = activeSpace();
    const source = findNode(tree, editorSource), stack = findNode(tree, editorStack);
    const address = editorFor(space)?.address ?? null;
    const image = previewImageFor(space);
    const visible = editorVisible(tree), focus = focused();
    if (focus?.pane && focus.tab) this.lastPane.set(focus.tab, focus.pane);
    if (!stack) return;
    // Migrate the shown editor once for installations with a global toggle.
    if (space && !image && !this.space && rememberedEditor(space) === undefined && visible && address
      && source?.content?.terminal === address) rememberEditor(space, address);
    if (this.space && this.space !== space?.id) {
      if (this.focusSpace !== space?.id) this.focusSpace = undefined;
      if (!image && source && stack.active !== editorSource) run("layout.select", { stack: editorStack, child: editorSource });
    }
    this.space = space?.id;
    if (image) {
      this.focusSpace = undefined;
      if (stack.active !== editorPreview) run("layout.select", { stack: editorStack, child: editorPreview });
      if (!visible) run("layout.show", { id: editorPanel });
      return;
    }
    const wanted = space && address && rememberedEditor(space) === address;
    if (!wanted) {
      if (visible) run("layout.hide", { id: editorPanel });
      return;
    }
    if (this.mounting) return;
    if (!source || (source.content?.terminal ?? null) !== address) {
      if (visible) run("layout.hide", { id: editorPanel });
      this.mounting = true;
      cx.spawn(async () => {
        try { await mount(address); }
        catch (error) {
          report(error);
          run("layout.hide", { id: editorPanel });
        } finally { this.mounting = false; }
      });
      return;
    }
    if (!visible) {
      run("layout.show", { id: editorPanel });
      return;
    }
    if (this.focusSpace === space.id) {
      if (stack.active !== editorSource) {
        run("layout.select", { stack: editorStack, child: editorSource });
        return;
      }
      this.focusSpace = undefined;
      run("pane.focus", { terminal: address });
    }
  }

  render(cx) {
    const t = theme();
    if (this.view) return this.view.render(t, cx);
    if (this.mode === "recovery") return this.renderRecovery(t);
    const space = activeSpace(), editor = editorFor(space);
    const edge = editor && focused()?.terminal === editor.address && window()?.active !== false ? t.accent : t.border;
    if (this.mode === "edge" || this.mode === "footer") return div().size_full().bg(edge);
    if (this.mode === "header") {
      const image = previewImageFor(space);
      const source = findNode(layout(), editorStack)?.active !== editorPreview;
      const icon = image ? svg("mods/files/file.svg").text_color(t.dim) : svg("mods/workspace-chrome/terminal.svg").text_color(t.dim);
      const subtitle = image ? image.path.split("/").at(-1) : editor?.foreground?.cwd || editor?.cwd || space?.folder || "";
      const button = (id, label, action) => div().id(id).px(7).py(3).rounded(4).cursor_pointer()
        .text_color(t.muted).hover(el => el.bg(t.hover).text_color(t.foreground)).on_click(action).child(label);
      const header = h_flex().size_full().items_center().gap(8).px(10).border_b(1).border_color(t.border).text_size(12)
        .on_click(() => this.focusEditor())
        .child(icon.size(14).flex_none())
        .child(div().font_medium().text_color(t.foreground).child(image ? "Image preview" : "Neovim"))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(subtitle))
        .when(Boolean(editor), row => row.child(button("focus-editor-swap", image ? "Neovim" : source ? "Preview" : "Source", (_event, cx) => {
          cx.stop_propagation();
          if (image) run("focus-editor.toggle");
          else if (source) {
            requestPreview();
            run("layout.select", { stack: editorStack, child: editorPreview });
          } else run("focus-editor.focus-source");
        })))
        .child(button("focus-editor-hide", svg("mods/pane/close.svg").size(14), (_event, cx) => {
          cx.stop_propagation();
          hide();
        }).tooltip(image ? "Close image preview" : "Hide Neovim"));
      return div().size_full().rounded_t(10).bg(t.background).overflow_hidden().border_t(1).border_l(1).border_r(1).border_color(edge).child(header);
    }
    if (this.mode === "empty") {
      return div().id("focus-editor-start").p(12).cursor_pointer().text_color(t.muted).child("Start Neovim")
        .on_click((_event, cx) => cx.spawn(async () => {
          try { await show(); } catch (error) { report(error); }
        }));
    }
    return div();
  }

  renderRecovery(t) {
    const editors = recoverableEditors();
    const index = Math.min(this.recoveryIndex, editors.length - 1);
    return v_flex().size_full().p(12).gap(8).bg(t.surface)
      .track_focus(this.recoveryFocus).on_key_down((event, cx) => {
        const key = event.keystroke.key;
        if (!editors.length || !["up", "down", "enter"].includes(key)) return;
        cx.stop_propagation();
        if (key === "enter") return this.openRecovery(editors[index]);
        this.recoveryIndex = Math.max(0, Math.min(editors.length - 1, index + (key === "up" ? -1 : 1)));
        this.recoveryScroll.scroll_to_item(this.recoveryIndex);
        cx.notify();
      })
      .child(h_flex().h(28).flex_none().items_center().justify_between()
        .child(div().font_medium().text_color(t.foreground).child("Recover Neovim editors"))
        .child(div().id("close-neovim-recovery").p(5).rounded(4).cursor_pointer().text_color(t.muted)
          .hover(el => el.bg(t.hover)).on_click(() => closeOverlay(this.overlay))
          .tooltip("Close").child(svg("mods/pane/close.svg").size(14))))
      .child(v_flex().id("neovim-recovery-list").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.recoveryScroll)
        .children(editors.map((editor, i) => h_flex().id(editor.address).h(32).flex_none().px(8).gap(12).items_center()
          .rounded(4).cursor_pointer().bg(i === index ? t.raised : t.surface).hover(el => el.bg(t.hover))
          .on_click(() => this.openRecovery(editor))
          .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(editor.foreground?.cwd || editor.cwd || "Neovim"))
          .child(div().flex_none().text_color(t.muted).child(editor.address))))
        .when(!editors.length, el => el.child(div().p(8).text_color(t.muted).child("No Neovim editors from closed spaces."))));
  }

  openRecovery(editor) {
    closeOverlay(this.overlay);
    run("terminal.peek", { terminal: editor.address });
  }

  close() {
    this.recoveryScroll?.release();
    return this.view?.close();
  }
}
