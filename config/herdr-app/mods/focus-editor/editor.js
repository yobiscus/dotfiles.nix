import { appHome, exec, focused, hc, layout, notify, panes, run, setShared, shared, spaces, terminals, writeTextFile, readTextFile } from "herdr";
import { closedLabel } from "./recovery.js";

export const editorPanel = "focus-editor";
export const editorStack = "focus-editor-body";
export const editorSource = "focus-editor-source";
export const editorPreview = "focus-editor-preview";
export const previewRequest = "focus-editor.preview-request";
export const editorVisibility = "focus-editor.visibility";
const editorMode = "focus-editor.mode";
const imagePreview = "focus-editor.image-preview";
const imageFormats = new Map([
  ["image/png", "png"], ["image/jpeg", "jpg"], ["image/gif", "gif"],
  ["image/webp", "webp"], ["image/svg+xml", "svg"], ["image/bmp", "bmp"],
  ["image/tiff", "tiff"], ["image/vnd.microsoft.icon", "ico"],
]);
const label = "focus.editor";
const socketLabel = "focus.editor.socket";
const starting = new Map();
const opening = new Map();
const watching = new Map();
let mounting = Promise.resolve();

export const activeSpace = () => spaces().find(s => s.active);
export const currentSpace = id => spaces().find(s => s.id === id);
export function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of [...(node?.children ?? []), ...(node?.floating ?? [])]) {
    const match = findNode(child, id);
    if (match) return match;
  }
  return null;
}

export function editorVisible(tree = layout()) {
  const node = findNode(tree, editorPanel);
  return Boolean(node && !node.hidden);
}

export function rememberedEditor(space) {
  return shared(editorVisibility)?.[space.id];
}

export function rememberEditor(space, terminal) {
  if (rememberedEditor(space) !== terminal) {
    setShared(editorVisibility, { ...shared(editorVisibility), [space.id]: terminal });
  }
}

export function rememberedMode(space) {
  return shared(editorMode)?.[space.id];
}

export function rememberMode(space, mode) {
  if (rememberedMode(space) !== mode) {
    setShared(editorMode, { ...shared(editorMode), [space.id]: mode });
  }
}

export function hide(space = activeSpace()) {
  if (!space) return;
  if (previewImageFor(space)) requestPreview();
  rememberEditor(space, null);
  if (activeSpace()?.id === space.id && editorVisible()) run("layout.hide", { id: editorPanel });
}

export function context() {
  const space = activeSpace(), focus = focused();
  if (!space) return null;
  const tab = focus?.tab ?? space.tabs.find(t => t.active)?.id;
  const candidates = panes().filter(p => p.tab === tab && p.terminal);
  const pane = candidates.find(p => p.pane === focus?.pane) ?? candidates.find(p => p.app) ?? candidates[0];
  return { space: space.id, machine: space.machine, tab, terminal: pane?.terminal, cwd: pane?.cwd || space.folder };
}

const localId = space => space.machine ? space.id.slice(space.machine.length + 1) : space.id;
const address = (space, name) => space.machine ? `${space.machine}/${name}` : name;
const terminalMachine = address => address.includes("/") ? address.split("/")[0] : null;
const options = (space, cwd) => ({ on: space.machine, cwd: cwd || undefined, timeout: 8000 });

export function terminalName(id) {
  // A new space ID has 128 bits. Base 36 keeps all of them within hc's
  // 32-character terminal name limit, with room for the prefix.
  if (/^sp[0-9a-f]{32}$/.test(id)) return `focus-${BigInt(`0x${id.slice(2)}`).toString(36)}`;
  if (/^[a-z0-9_-]{1,21}$/.test(id)) return `focus-nvim-${id}`;
  throw new Error(`Unsupported space ID ${id}`);
}

function liveEditor(terminal) {
  return terminal.state === "live" && terminal.labels?.[label] && terminal.labels?.[socketLabel];
}

export function editorFor(space) {
  if (!space) return null;
  return terminals().find(t => liveEditor(t) && t.labels[label] === localId(space)
    && terminalMachine(t.address) === space.machine) ?? null;
}

async function checked(result) {
  const { code, stdout, stderr } = await result;
  if (code === 0) return stdout;
  throw new Error(stderr.trim() || stdout.trim() || `Command exited with status ${code}`);
}

const serve = `trap 'rm -f -- "$1/editor.sock"; rmdir -- "$1"' EXIT
nvim --listen "$1/editor.sock"`;

async function lookup(space, name) {
  const result = await hc(["get", address(space, name), "--json"]);
  if (result.code === 3) return null;
  const editor = JSON.parse(await checked(result));
  if (editor.state !== "live") return null;
  if (editor.labels?.[label] !== localId(space) || !editor.labels?.[socketLabel]) {
    throw new Error(`The terminal name ${name} is already in use`);
  }
  return editor;
}

async function start(space, cwd) {
  const id = localId(space), name = terminalName(id);
  let editor = await lookup(space, name);
  if (!editor) {
    const dir = (await checked(exec("mktemp", ["-d", "/tmp/focus-nvim.XXXXXXXX"], options(space)))).trimEnd();
    const socket = `${dir}/editor.sock`;
    const args = ["run", "--bg", "--no-parent", "--json", "--name", name,
      "--label", `${label}=${id}`, "--label", `${socketLabel}=${socket}`];
    if (space.machine) args.push("--on", space.machine);
    if (cwd) args.push("--cwd", cwd);
    try {
      const started = JSON.parse(await checked(hc([...args, "sh", "-c", serve, "focus-nvim", dir])));
      editor = { ...started, labels: { [label]: id, [socketLabel]: socket } };
    } catch (error) {
      await exec("rmdir", ["--", dir], options(space)).catch(() => {});
      editor = await lookup(space, name);
      if (!editor) throw error;
    }
  }
  const wait = `for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  if nvim --server "$1" --remote-expr '1' >/dev/null 2>&1; then exit 0; fi
  sleep 0.15
done
printf '%s\n' 'Neovim did not start its socket. Check nvim and its configuration on this machine.' >&2
exit 1`;
  await checked(exec("sh", ["-c", wait, "focus-nvim", editor.labels[socketLabel]], options(space)));
  await watchEditor(editor);
  return editor;
}

function ensureEditor(space, cwd) {
  if (!starting.has(space.id)) {
    const folder = cwd || (activeSpace()?.id === space.id ? context()?.cwd : null) || space.folder;
    starting.set(space.id, start(space, folder).finally(() => starting.delete(space.id)));
  }
  return starting.get(space.id);
}

export function rpc(space, editor, expression) {
  return checked(exec("nvim", ["--server", editor.labels[socketLabel], "--remote-expr", expression], options(space)));
}

export const vimData = value => `json_decode('${JSON.stringify(value).replaceAll("'", "''")}')`;

const watchKey = editor => JSON.stringify([editor.address, editor.labels[socketLabel]]);

function watchEditor(editor) {
  const key = watchKey(editor);
  if (!watching.has(key)) {
    const task = (async () => {
      const source = await readTextFile(`${appHome()}/mods/focus-editor/lifecycle.lua`);
      if (!source) throw new Error("The space editor lifecycle script is missing");
      const on = { machine: terminalMachine(editor.address) };
      await rpc(on, editor, `luaeval('assert(load(_A[1]))()(_A[2])', ${vimData([source, editor.labels[label]])})`);
    })().catch(error => {
      watching.delete(key);
      throw error;
    });
    watching.set(key, task);
  }
  return watching.get(key);
}

export function reconcileEditors(cx, warned) {
  const live = terminals().filter(liveEditor);
  const keys = new Set(live.map(watchKey));
  for (const key of watching.keys()) if (!keys.has(key)) watching.delete(key);
  for (const key of warned) if (!keys.has(key)) warned.delete(key);
  for (const editor of live) {
    const key = watchKey(editor);
    // Also register editors that were already open when the mod was reloaded.
    if (!watching.has(key)) cx.spawn(async () => { await watchEditor(editor).catch(() => {}); });
    if (editor.labels[closedLabel] !== "unsaved") {
      warned.delete(key);
    } else if (!warned.has(key)) {
      warned.add(key);
      notify({ title: "Neovim has unsaved changes", level: "warning", timeout: 30000,
        body: `The space closed. Click here or use the red count beside Neovim to reopen ${editor.address}.`,
        action: { name: "terminal.peek", args: { terminal: editor.address } } });
    }
  }
}

export function previewKind(path) {
  const ext = /\.([^.\/]+)$/.exec(path)?.[1].toLowerCase();
  if (["md", "markdown", "mdx"].includes(ext)) return "markdown";
  return ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext) ? ext : null;
}

export function previewImageFor(space) {
  const target = shared(imagePreview);
  return space && target?.space === space.id ? target : null;
}

export function requestPreview(image = null) {
  setShared(imagePreview, image);
  setShared(previewRequest, (shared(previewRequest) ?? 0) + 1);
}

async function showImage(space, file) {
  // On hosts without file(1), use the formats already known to Preview.
  const result = await exec("file", ["-b", "--mime-type", "--", file], options(space)).catch(() => null);
  const mime = result?.code === 0 ? result.stdout.trim() : "";
  const kind = mime ? imageFormats.get(mime) : previewKind(file);
  if (!(mime.startsWith("image/") || (!mime && kind && kind !== "markdown"))) return false;
  if (shared("layout") === "focus" && activeSpace()?.id === space.id) {
    requestPreview({ space: space.id, path: file, kind: kind ?? null, mime });
    run("layout.select", { stack: editorStack, child: editorPreview });
    if (!editorVisible()) run("layout.show", { id: editorPanel });
  }
  return true;
}

export async function resolveFile(space, path, cwd) {
  if (!path || path.includes("\0") || (!cwd && !path.startsWith("/") && !path.startsWith("~/"))) return null;
  const command = 'p=$1; case "$p" in "~/"*) p=$HOME/${p#"~/"};; esac; test -f "$p" || exit 3; realpath -- "$p"';
  const result = await exec("sh", ["-c", command, "focus-nvim", path], options(space, path.startsWith("/") || path.startsWith("~/") ? null : cwd));
  return result.code === 3 ? null : (await checked(result)).replace(/\n$/, "");
}

// Herdr 0.1.18 accepts fixed terminal addresses in layout blocks. Change only
// the mount in the installed Focus layout, keeping its saved click/size state.
export function mount(terminal) {
  const task = mounting.catch(() => {}).then(async () => {
    if (shared("layout") !== "focus") return;
    const file = `${appHome()}/layouts/focus.json`;
    const previous = await readTextFile(file);
    const tree = JSON.parse(previous);
    if (!findNode(tree, "focus-editor-controller")?.content?.props?.installed) {
      throw new Error("Run install-focus.py to install the writable Focus layout");
    }
    const stack = findNode(tree, editorStack);
    const source = findNode(stack, editorSource);
    const content = terminal ? { terminal } : { mod: "focus-editor", props: { mode: "empty" } };
    if (source && JSON.stringify(source.content) === JSON.stringify(content)) return;
    if (source) source.content = content;
    else {
      stack.children.unshift({ id: editorSource, type: "block", content });
      stack.active = editorSource;
    }
    await writeTextFile(file, `${JSON.stringify(tree, null, 2)}\n`, previous);
  });
  mounting = task;
  return task;
}

export async function reveal(space, editor, mode = rememberedMode(space) ?? editorSource) {
  if (shared("layout") !== "focus") return;
  rememberEditor(space, editor.address);
  rememberMode(space, mode);
  if (activeSpace()?.id !== space.id) return;
  if (previewImageFor(space)) requestPreview();
  await mount(editor.address);
  if (activeSpace()?.id !== space.id) return;
  if (mode === editorPreview) {
    requestPreview();
    run("layout.select", { stack: editorStack, child: editorPreview });
  }
  if (findNode(layout(), editorSource)?.content?.terminal === editor.address && !editorVisible()) {
    run("layout.show", { id: editorPanel });
  }
  if (mode === editorSource) run("focus-editor.focus-source");
}

export async function toggle() {
  const space = activeSpace();
  if (!space) return;
  if (previewImageFor(space)) return show(space);
  if (rememberedEditor(space) && rememberedEditor(space) === editorFor(space)?.address) hide(space);
  else await show(space);
}

export async function show(space = activeSpace()) {
  if (space) await reveal(space, await ensureEditor(space));
}

export function openFile(space, file, { line, column, cwd, preview } = {}) {
  const task = (opening.get(space.id) ?? Promise.resolve()).catch(() => {}).then(async () => {
    if (await showImage(space, file)) return;
    const editor = await ensureEditor(space, cwd);
    const open = `function(a)
  if vim.fn.filereadable(a[1])~=1 then error('File is no longer available') end
  -- :drop parses its argument as a file list, even through nvim_cmd.
  vim.api.nvim_cmd({cmd='drop',args={vim.fn.fnameescape(a[1])},magic={file=false}}, {})
  if a[2]>0 then
    local line=math.min(a[2],vim.api.nvim_buf_line_count(0))
    local text=vim.api.nvim_buf_get_lines(0,line-1,line,false)[1]
    vim.api.nvim_win_set_cursor(0,{line,math.min(a[3],#text)})
  end
  return 1
end`;
    await rpc(space, editor, `luaeval('(${open.replaceAll("'", "''")})(_A)', ${vimData([file, line || 0, Math.max(0, (column || 1) - 1)])})`);
    await reveal(space, editor, preview && previewKind(file) ? editorPreview : editorSource);
  });
  opening.set(space.id, task);
  return task.finally(() => { if (opening.get(space.id) === task) opening.delete(space.id); });
}

export function report(error) {
  notify({ title: "Space editor", body: error.message || String(error), level: "error" });
}
