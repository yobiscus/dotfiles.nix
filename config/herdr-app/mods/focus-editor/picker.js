import { div } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, ScrollHandle } from "gpui-base";
import { agents, closeOverlay, exec, hc, openOverlay, panes, terminals } from "herdr";
import { currentSpace, openFile, report, resolveFile } from "./editor.js";

const LIMIT = 80;
let pickerOverlay;

export function togglePicker(at) {
  if (pickerOverlay) return closeOverlay(pickerOverlay);
  if (at) pickerOverlay = openOverlay({ mod: "focus-editor", kind: "dialog", width: 690, height: 450, props: { mode: "picker", at } });
}

function normalized(path) {
  const parts = [];
  for (const part of path.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return `/${parts.join("/")}`;
}

const absolute = (path, cwd) => normalized(path.startsWith("/") ? path : `${cwd}/${path}`);

export function screenPaths(screen, cwd, known) {
  const found = new Map();
  for (const token of screen.matchAll(/(?:^|[\s`"'(<\[])([^\s`"'<>()\[\],;]+)(?=$|[\s`"'<>()[\],;])/gm)) {
    const raw = token[1].replace(/[.]$/, "");
    if (raw.includes("://")) continue;
    const suffix = /^(.*?):(\d+)(?::(\d+)|-\d+)?$/.exec(raw);
    const literal = absolute(raw, cwd);
    if (known.has(literal)) {
      found.delete(literal);
      found.set(literal, { file: literal });
    } else if (suffix && known.has(absolute(suffix[1], cwd))) {
      const file = absolute(suffix[1], cwd);
      found.delete(file);
      found.set(file, { file, line: +suffix[2], column: suffix[3] ? +suffix[3] : undefined });
    }
  }
  return [...found.values()].reverse();
}

// The same cwd-based log locations used by the upstream app picker.
const lastLog = `case "$1" in
  claude) root=\${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects;;
  pi) root=\${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/sessions;;
esac
latest=
for directory in "$root/$2" "$root/$3"; do
  for log in "$directory"/*.jsonl; do
    test -f "$log" || continue
    modified=$(stat -c %Y -- "$log") || continue
    test "$modified" -ge "$4" || continue
    if test -z "$latest" || test "$log" -nt "$latest"; then latest=$log; fi
  done
done
if test -n "$latest"; then tail -c 1048576 -- "$latest"; fi`;

export function logPaths(text, cwd, known) {
  const found = new Set();
  for (const line of text.split("\n").reverse()) {
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    const content = record.message?.content;
    if (!Array.isArray(content)) continue;
    for (const tool of [...content].reverse()) {
      if (tool.type !== "toolCall" && tool.type !== "tool_use") continue;
      if (!/^(read|edit|write|multiedit|notebookedit)$/i.test(tool.name)) continue;
      const input = tool.arguments ?? tool.input;
      const path = input?.file_path ?? input?.notebook_path ?? input?.path;
      if (typeof path === "string" && known.has(absolute(path, cwd))) found.add(absolute(path, cwd));
    }
  }
  return [...found].map(file => ({ file }));
}

function agentLog(agent, terminal, cwd, on) {
  const app = (agent?.app ?? agent?.program?.key ?? "").toLowerCase();
  if (!cwd || !terminal || (app !== "pi" && !app.includes("claude"))) return null;
  const kind = app === "pi" ? "pi" : "claude";
  const legacy = kind === "pi" ? `--${cwd.replace(/^\//, "").replace(/[\\/:]/g, "-")}--` : cwd.replaceAll("/", "-");
  const slug = kind === "pi" ? legacy : cwd.replace(/[^a-z0-9]/gi, "-");
  const started = terminals().find(t => t.address === terminal)?.created_ms;
  return exec("sh", ["-c", lastLog, "focus-picker", kind, legacy, slug, String(Math.floor((started ?? 0) / 1000))], { on })
    .catch(() => null);
}

export async function listFiles(space, at) {
  const active = agents().filter(a => a.tab === at.tab);
  const agent = active.find(a => a.address === at.terminal) ?? active[0];
  const terminal = agent?.address ?? at.terminal;
  const cwd = panes().find(p => p.terminal === terminal)?.cwd || at.cwd || space.folder;
  const on = space.machine;
  const git = (args, folder) => exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], { on, cwd: folder || undefined });
  const findRoot = folder => git(["rev-parse", "--show-toplevel"], folder);
  let top = await findRoot(space.folder || cwd);
  if (top.code !== 0 && space.folder && cwd && cwd !== space.folder) top = await findRoot(cwd);
  const root = top.code === 0 ? top.stdout.replace(/\n$/, "") : cwd || space.folder;
  if (!root) return { all: [], recent: [] };
  const [files, changes, history, log] = await Promise.all([
    top.code === 0 ? git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], root)
      : exec("sh", ["-c", "find . -maxdepth 4 -mindepth 1 -name '.*' -prune -o -type f -print0 | head -z -n 3000"], { on, cwd: root }),
    top.code === 0 ? git(["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"], root) : null,
    terminal ? hc(["read", terminal, "--lines", "120"]).catch(() => null) : null,
    agentLog(agent, terminal, cwd, on),
  ]);
  if (files.code !== 0) throw new Error(files.stderr || "Could not list files");
  const dirty = new Map((changes?.code === 0 ? changes.stdout.split("\0") : [])
    .filter(row => row.length > 3).map(row => [row.slice(3), row.slice(0, 2).trim()]));
  const all = [...new Set(files.stdout.split("\0").filter(Boolean).map(path => path.replace(/^\.\//, "")))].map(path => ({
    file: `${root.replace(/\/$/, "")}/${path}`, path, mark: dirty.get(path),
  }));
  const byFile = new Map(all.map(item => [item.file, item]));
  const fromLog = log?.code === 0 ? logPaths(log.stdout, cwd || root, byFile) : [];
  const found = fromLog.length ? fromLog : history?.code === 0 ? screenPaths(history.stdout, cwd || root, byFile) : [];
  const recent = found.map(item => ({ ...byFile.get(item.file), ...item }));
  const seen = new Set(recent.map(item => item.file));
  recent.push(...all.filter(item => item.mark && !seen.has(item.file)));
  return { all, recent };
}

function fuzzy(path, pattern) {
  const value = path.toLowerCase();
  const direct = value.indexOf(pattern);
  if (direct >= 0) return direct - 1000;
  let last = -1, score = 0;
  for (const character of pattern) {
    const next = value.indexOf(character, last + 1);
    if (next < 0) return Infinity;
    score += next - last - 1;
    last = next;
  }
  return score;
}

export function matches(data, query) {
  const pattern = query.trim().toLowerCase();
  if (!pattern) return (data.recent.length ? data.recent : data.all).slice(0, LIMIT);
  const recent = new Map(data.recent.map(item => [item.file, item]));
  return data.all.map(item => [recent.get(item.file) ?? item, fuzzy(item.path, pattern)])
    .filter(([, rank]) => Number.isFinite(rank)).sort((a, b) => a[1] - b[1]).slice(0, LIMIT).map(([item]) => item);
}

export class Picker {
  constructor(at, overlay, cx) {
    this.at = at;
    this.overlay = overlay;
    this.space = currentSpace(at.space);
    this.index = 0;
    this.rows = [];
    this.input = InputState.new({ placeholder: "Search files…" });
    this.scroll = ScrollHandle.new();
    this.input.on("change", (_event, cx) => {
      this.update();
      this.scroll.scroll_to_item(0);
      cx.notify();
    });
    this.input.on("submit", (_event, cx) => this.choose(this.rows[this.index], cx));
    this.input.focus();
    cx.spawn(async cx => {
      try { this.data = await listFiles(this.space, at); this.update(); }
      catch (error) { this.error = error.message || String(error); }
      cx.notify();
    });
  }

  update() {
    if (!this.data) return;
    this.rows = matches(this.data, this.input.value());
    this.index = 0;
  }

  choose(item, cx) {
    if (!item || this.opening) return;
    this.opening = true;
    cx.spawn(async cx => {
      try {
        const file = await resolveFile(this.space, item.file);
        if (!file) throw new Error("This file is no longer available");
        await openFile(this.space, file, { ...item, cwd: this.at.cwd });
        closeOverlay(this.overlay);
      } catch (error) { report(error); }
      finally { this.opening = false; cx.notify(); }
    });
  }

  render(t) {
    return v_flex().id("focus-file-picker").size_full().min_h(0).p(12).gap(8).bg(t.surface)
      .on_key_down((event, cx) => {
        const key = event.keystroke.key;
        if (!this.rows.length || (key !== "up" && key !== "down")) return;
        this.index = Math.max(0, Math.min(this.rows.length - 1, this.index + (key === "up" ? -1 : 1)));
        this.scroll.scroll_to_item(this.index);
        cx.stop_propagation();
        cx.notify();
      })
      .child(Input.new(this.input).h(34).w_full().flex_none())
      .child(v_flex().id("focus-file-results").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll)
        .children(this.rows.map((item, index) => h_flex().id(item.file).h(27).flex_none().px(8).gap(8).items_center().cursor_pointer()
          .bg(index === this.index ? t.raised : t.surface).hover(row => row.bg(t.hover))
          .on_click((_event, cx) => this.choose(item, cx))
          .child(div().min_w(0).flex_1().truncate().text_color(t.foreground).child(item.path))
          .child(div().text_color(t.muted).child(item.mark || (item.line ? `:${item.line}` : "")))))
        .when(!this.rows.length, el => el.child(div().p(8).text_color(t.muted).child(this.error || (this.data ? "No files found" : "Loading files…")))));
  }

  close() {
    if (this.overlay === pickerOverlay) pickerOverlay = undefined;
    this.scroll.release();
  }
}
