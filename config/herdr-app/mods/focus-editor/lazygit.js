import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { closeOverlay, exec, hc, notify, openOverlay, spaces } from "herdr";

let session;

// Herdr passes Esc through to terminal overlays. Layer Lazygit's own
// top-level Escape setting over its normal config for this invocation.
const launch = `set -e
config=$(mktemp /tmp/focus-lazygit.XXXXXXXX)
trap 'rm -f -- "$config"' EXIT
trap 'exit 129' HUP
trap 'exit 143' TERM
printf '%s\\n' 'quitOnTopLevelReturn: true' > "$config"
if [ -z "\${LG_CONFIG_FILE:-}" ]; then
  default=$(lazygit --print-config-dir)/config.yml
  if [ -f "$default" ]; then LG_CONFIG_FILE=$default; fi
fi
LG_CONFIG_FILE="\${LG_CONFIG_FILE:+$LG_CONFIG_FILE,}$config" lazygit`;

function current({ space, tab }) {
  return spaces().some(s => s.active && s.id === space && s.tabs.some(t => t.active && t.id === tab));
}

function error(result) {
  try { return JSON.parse(result.stderr || result.stdout).error.message; }
  catch { return result.stderr.trim() || result.stdout.trim() || `hc exited with status ${result.code}`; }
}

async function stop(terminal) {
  // Start the kill inside close(), so it can finish even if Herdr is quitting.
  const result = await exec("hc", ["kill", terminal, "--json"]);
  if (result.code !== 0 && result.code !== 3) throw new Error(error(result));
}

export async function toggleLazygit(at) {
  if (session) {
    if (session.overlay) closeOverlay(session.overlay);
    else session.cancelled = true;
    return;
  }
  if (!at?.terminal) throw new Error("Focus a terminal to open Lazygit");
  const pending = { cancelled: false, overlay: null };
  session = pending;
  let terminal;
  try {
    const pane = await hc(["get", at.terminal, "--json"]);
    if (pane.code !== 0) throw new Error(error(pane));
    const cwd = JSON.parse(pane.stdout).foreground?.cwd || at.cwd;
    if (!cwd) throw new Error("Could not determine the active pane's directory");
    if (pending.cancelled || !current(at)) return;
    // The destination core resolves the parent as one of its own terminals.
    const [machine, parent] = at.terminal.includes("/") ? at.terminal.split("/", 2) : [null, at.terminal];
    const args = ["run", "--bg", "--json", "--rm", "--no-notify", "--parent", parent, "--cwd", cwd];
    if (machine) args.push("--on", machine);
    const started = await hc([...args, "sh", "-c", launch, "focus-lazygit"]);
    if (started.code !== 0) throw new Error(error(started));
    terminal = JSON.parse(started.stdout).address;
    if (!pending.cancelled && current(at)) pending.overlay = openOverlay({ kind: "dialog", width: 0.86, height: 0.84, layout: {
      type: "column",
      children: [
        { type: "block", size: { px: 34 }, content: { mod: "focus-editor", props: { mode: "lazygit", at, terminal, cwd } } },
        { type: "block", content: { terminal } },
      ],
    } });
    if (!pending.overlay) await stop(terminal);
  } catch (cause) {
    if (terminal) await stop(terminal).catch(() => {});
    notify({ title: "Lazygit", body: cause.message || String(cause), level: "error" });
  } finally {
    // A mounted header takes over ownership until the popup closes.
    if (!pending.overlay) session = undefined;
  }
}

export class Lazygit {
  constructor({ at, terminal, cwd, overlay }, cx) {
    Object.assign(this, { at, terminal, cwd, overlay });
    cx.spawn(async () => {
      try {
        while (!this.closed) {
          const result = await hc(["wait", terminal, "--timeout", "20", "--json"]);
          if (this.closed) return;
          if (result.code !== 0 && result.code !== 3) throw new Error(error(result));
          if (result.code === 3 || JSON.parse(result.stdout).ended) {
            this.ended = true;
            closeOverlay(overlay);
            return;
          }
        }
      } catch (cause) {
        if (this.closed) return;
        notify({ title: "Lazygit", body: cause.message || String(cause), level: "error" });
        closeOverlay(overlay);
      }
    });
  }

  render(t) {
    if (!current(this.at)) closeOverlay(this.overlay);
    return h_flex().size_full().items_center().gap(8).px(12).bg(t.surface).border_b(1).border_color(t.border).text_size(12)
      .child(div().font_semibold().text_color(t.foreground).child("Lazygit"))
      .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(this.cwd))
      .child(div().id("close-lazygit").p(5).rounded(4).cursor_pointer().text_color(t.muted)
        .hover(el => el.bg(t.hover)).on_click(() => closeOverlay(this.overlay))
        .tooltip("Close Lazygit").child(svg("mods/pane/close.svg").size(14)));
  }

  async close() {
    this.closed = true;
    if (session?.overlay === this.overlay) session = undefined;
    if (!this.ended) await stop(this.terminal);
  }
}
