// Run with node --experimental-vm-modules config/herdr-app/tests/focus-editor.mjs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

const root = new URL("../mods/focus-editor/", import.meta.url);
const template = readFileSync(new URL("../layouts/focus.json", import.meta.url), "utf8");
const lifecycle = readFileSync(new URL("lifecycle.lua", root), "utf8");
const raw = "spffffffffffffffffffffffffffffffff";
const space = { id: `box/${raw}`, machine: "box", folder: "/work", active: true, tabs: [{ id: "w1", active: true }] };
const otherSpace = { id: "box/w2", machine: "box", folder: "/other", active: false, tabs: [{ id: "w2", active: true }] };
const calls = [], commands = [], toasts = [];
const imageFile = "/work/src/Alaska - Lamplugh Glacier";
const previewWrites = [];
const ok = stdout => ({ code: 0, stdout, stderr: "" });
const missing = { code: 3, stdout: "", stderr: "missing" };
const context = createContext({});
const preferences = { layout: "focus" };
let disk = template, launchCount = 0, focus = null, paneList = [], terminalList = [];
const known = { address: "box/t8", state: "live", labels: { "focus.editor": raw, "focus.editor.socket": "/socket/editor.sock" } };
const exports = {
  "./files-base.js": { default: class { show(path) { this.file = path; } } },
  "gpui-kit": { View: class {}, div: null, image: null, svg: null },
  "gpui-base": { h_flex: null, v_flex: null, Input: null, InputState: null, ScrollHandle: null, TextView: null },
  herdr: {
    appHome: () => "/config", shared: name => preferences[name], setShared: (name, value) => { preferences[name] = value; },
    spaces: () => [space, otherSpace], panes: () => paneList, agents: () => [],
    focused: () => focus, terminals: () => terminalList, layout: () => JSON.parse(disk), window: () => null,
    checking: () => false, nextCommand: () => {}, openOverlay: () => {}, props: () => null, theme: () => null,
    closeOverlay: () => {}, notify: item => toasts.push(item), run: (...args) => commands.push(args),
    readTextFile: async path => path.endsWith("lifecycle.lua") ? lifecycle : disk,
    writeTextFile: async (file, text, expected) => {
      if (file.startsWith("/config/data/focus-preview/")) {
        assert.equal(expected, null);
        previewWrites.push([file, text]);
        return;
      }
      assert.equal(file, "/config/layouts/focus.json");
      assert.equal(disk, expected);
      disk = text;
    },
    hc: async args => {
      calls.push(["hc", ...args]);
      if (args[0] === "get") return launchCount ? ok(JSON.stringify(known)) : missing;
      assert.equal(args[0], "run");
      launchCount++;
      return ok(JSON.stringify({ address: known.address }));
    },
    exec: async (program, args, opts) => {
      calls.push([program, Array.from(args), { ...opts }]);
      if (program === "mkdir" || program === "rm" || program === "sh" && !opts?.on) return ok("");
      assert.equal(opts.on, "box");
      if (program === "file") return ok(args.at(-1) === imageFile ? "image/jpeg\n" : "text/plain\n");
      if (program === "stat") return ok("stamp\n");
      if (program === "mktemp") return ok("/socket\n");
      if (program === "nvim" || args[2] === "focus-nvim" && args[1].includes("attempt")) return ok("1");
      assert.equal(program, "sh");
      if (args[2] === "focus-preview") return ok("/9j/2Q==\n");
      assert.equal(opts.cwd, "/work/src");
      if (args[3] === "./Alaska - Lamplugh Glacier") return ok(`${imageFile}\n`);
      return args[3] === "./it's here.ts" ? ok("/work/src/it's here.ts\n") : missing;
    },
  },
};

const cached = new Map();
async function linker(name) {
  if (cached.has(name)) return cached.get(name);
  const values = exports[name];
  const module = values ? new SyntheticModule(Object.keys(values), function () {
    for (const [key, value] of Object.entries(values)) this.setExport(key, value);
  }, { context }) : new SourceTextModule(readFileSync(new URL(name, root), "utf8"), { context });
  cached.set(name, module);
  return module;
}
async function load(name) {
  const module = await linker(name);
  if (module.status === "unlinked") await module.link(linker);
  if (module.status === "linked") await module.evaluate();
  return module.namespace;
}
const editor = await load("./editor.js");
const link = await load("./link.js");
const picker = await load("./picker.js");
const { recoverableEditors } = await load("./recovery.js");
const { default: SpaceEditor } = await load("./main.js");
const { Preview } = await load("./preview.js");
const { default: Files } = await load("../../focus-files.js");
const { filesFocus } = await load("../../focus-files-context.js");
const plain = value => JSON.parse(JSON.stringify(value));

assert.match(editor.terminalName(raw), /^[a-z0-9-]{1,32}$/);
assert.notEqual(editor.terminalName(raw), editor.terminalName(`${raw.slice(0, -1)}e`));
assert.equal(editor.terminalName("w1"), "focus-nvim-w1");
await assert.rejects(editor.mount("box/t8"), /install-focus/);
assert.equal(disk, template);
const tree = JSON.parse(template);
editor.findNode(tree, "focus-editor-controller").content.props.installed = true;
disk = JSON.stringify(tree);

const click = {
  source: { machine: "box", space: space.id, cwd: "/work/src" },
  link: { kind: "file", raw: "./it's here.ts:8:4", line: 8, column: 4 },
};
assert.equal(await link.handleLink({ ...click, link: { kind: "file", raw: "./Alaska - Lamplugh Glacier" } }), "handled");
assert.equal(launchCount, 0);
assert.deepEqual(plain(editor.previewImageFor(space)), { space: space.id, path: imageFile, kind: "jpg", mime: "image/jpeg" });
assert.equal(editor.previewImageFor({ id: "other" }), null);
assert.ok(commands.some(([cmd, args]) => cmd === "layout.select" && args.child === editor.editorPreview));
assert.ok(commands.some(([cmd, args]) => cmd === "layout.show" && args.id === editor.editorPanel));
const imageLayout = JSON.parse(disk);
editor.findNode(imageLayout, editor.editorPanel).hidden = false;
editor.findNode(imageLayout, editor.editorStack).active = editor.editorPreview;
disk = JSON.stringify(imageLayout);
let refresh;
const preview = new Preview({ timer: { every() {} }, spawn: task => { refresh = task({ notify() {} }); } });
await refresh;
assert.match(preview.data.image, /^data\/focus-preview\/.*\.jpg$/);
assert.deepEqual(previewWrites.map(([, bytes]) => bytes), ["/9j/2Q=="]);
assert.ok(calls.some(([tool, args, opts]) => tool === "sh" && args[2] === "focus-preview" && args[3] === imageFile && opts.on === "box"));
assert.ok(calls.every(([tool]) => tool !== "hc" && tool !== "nvim"));
await preview.close();
editor.hide(space);
assert.equal(editor.previewImageFor(space), null);
disk = JSON.stringify(tree);
commands.length = 0;

assert.equal(await link.handleLink(click), "handled");
assert.deepEqual(toasts, []);
assert.equal(launchCount, 1);
const launch = calls.find(([tool, cmd]) => tool === "hc" && cmd === "run");
assert.equal(launch[launch.indexOf("--cwd") + 1], "/work/src");
assert.equal(editor.findNode(JSON.parse(disk), "focus-editor-source").content.terminal, "box/t8");
assert.equal(editor.findNode(JSON.parse(disk), "panel").size.px, editor.findNode(tree, "panel").size.px);
assert.ok(calls.some(([cmd, args]) => cmd === "nvim" && args.at(-1).includes("assert(load(_A[1]))")));
const rpc = calls.find(([cmd, args]) => cmd === "nvim" && args.at(-1).includes("nvim_cmd"));
assert.match(rpc[1].at(-1), /json_decode\('\["\/work\/src\/it''s here.ts",8,3\]'\)/);
const fixture = mkdtempSync(join(tmpdir(), "focus-editor-path-"));
try {
  const file = join(fixture, "it's here.ts");
  writeFileSync(file, "const value = 0;\n".repeat(8));
  const expression = rpc[1].at(-1).replace(editor.vimData(["/work/src/it's here.ts", 8, 3]), editor.vimData([file, 8, 3]));
  const script = join(fixture, "open.lua");
  writeFileSync(script, `vim.fn.eval(arg[1])
io.write(vim.json.encode({
  file = vim.api.nvim_buf_get_name(0),
  args = vim.fn.argv(),
  cursor = vim.api.nvim_win_get_cursor(0),
}))
`);
  const opened = execFileSync("nvim", ["--headless", "-u", "NONE", "-i", "NONE", "-l", script, expression], {
    cwd: fixture, encoding: "utf8",
  });
  assert.deepEqual(JSON.parse(opened), { file, args: [file], cursor: [8, 3] });
} finally {
  rmSync(fixture, { recursive: true });
}
assert.ok(commands.some(([cmd]) => cmd === "layout.show"));
assert.equal(await link.handleLink(click), "handled");
assert.equal(launchCount, 1);
editor.rememberEditor(otherSpace, "box/t9");
editor.hide(otherSpace);
assert.equal(editor.rememberedEditor(otherSpace), null);
assert.equal(editor.rememberedEditor(space), known.address);
assert.equal(await link.handleLink({ ...click, source: { ...click.source, machine: "other" } }), "pass");
assert.deepEqual(plain(link.candidates({ raw: "file://box/work/a%20b.md" }, "box")), [{ path: "/work/a b.md" }]);
assert.deepEqual(plain(link.candidates({ raw: "file://other/work/a%20b.md" }, "box")), []);

const browser = new Files();
browser.root = "/work";
browser.on = "box";
browser.show("src/main.rs");
assert.equal(browser.file, undefined);
const request = JSON.parse(commands.at(-1)[0].slice("focus-editor.open:".length));
assert.deepEqual(request, { space: space.id, machine: "box", file: "/work/src/main.rs", cwd: "/work", preview: true });
browser.show(null);
assert.equal(browser.file, null);
const first = { pane: "first", terminal: "box/t1", tab: "w1", cwd: "/work" };
const last = { pane: "last", terminal: "box/t2", tab: "w1", cwd: "/work/src" };
paneList = [first, last];
focus = last;
assert.equal(filesFocus().pane, "last");
focus = { pane: null, terminal: known.address, tab: "w1", cwd: "/home" };
assert.equal(filesFocus().cwd, "/work/src");
assert.equal(filesFocus().pane, "last");
const body = editor.findNode(tree, "work-body");
const [workPanes, filesPanel] = body.children;
// Herdr resizes the left child when both sides specify pixel widths.
assert.deepEqual(body.children.map(child => child.id), ["work-panes", "panel"]);
assert.deepEqual(workPanes.children.map(child => child.id), ["focus-content", "focus-editor"]);
assert.equal(workPanes.size?.px, undefined);
assert.equal(workPanes.children[0].size?.px, undefined);
assert.equal(typeof workPanes.children[1].size?.px, "number");
assert.equal(workPanes.children[1].max, undefined);
assert.equal(workPanes.children[1].radius, 10);
assert.deepEqual(workPanes.children[1].border, { width: 1, color: "border" });
assert.equal(typeof filesPanel.size?.px, "number");
assert.deepEqual(editor.findNode(filesPanel, "panel-body").children.map(child => child.id), ["files"]);
await editor.openFile(space, "/work/README.md", { preview: true });
assert.ok(commands.some(([cmd, args]) => cmd === "layout.select" && args.child === "focus-editor-preview"));
assert.equal(editor.rememberedMode(space), editor.editorPreview);
const controller = new SpaceEditor();
controller.lastPane = new Map();
const closed = { ...known, address: "box/t10", labels: { ...known.labels, "focus.editor.closed": "unsaved" } };
terminalList = [known, closed, { ...closed, address: "box/t11", state: "finished" }];
assert.deepEqual(plain(recoverableEditors().map(t => t.address)), [closed.address]);
terminalList = [known];
assert.equal(recoverableEditors().length, 0);
const shown = JSON.parse(disk);
editor.findNode(shown, editor.editorPanel).hidden = false;
const stack = editor.findNode(shown, editor.editorStack);
stack.active = editor.editorPreview;
disk = JSON.stringify(shown);
await controller.command("focus-source", {});
assert.deepEqual(plain(commands.at(-1)), ["layout.select", { stack: editor.editorStack, child: editor.editorSource }]);
stack.active = editor.editorSource;
disk = JSON.stringify(shown);
controller.sync({});
assert.deepEqual(plain(commands.at(-1)), ["pane.focus", { terminal: known.address }]);

await controller.command("preview", {});
assert.equal(editor.rememberedMode(space), editor.editorPreview);
assert.deepEqual(plain(commands.at(-1)), ["layout.select", { stack: editor.editorStack, child: editor.editorPreview }]);
const otherEditor = { ...known, address: "box/t9", labels: { ...known.labels, "focus.editor": "w2" } };
terminalList.push(otherEditor);
editor.rememberEditor(otherSpace, otherEditor.address);
const mounted = editor.findNode(shown, editor.editorSource);
space.active = false;
otherSpace.active = true;
mounted.content.terminal = otherEditor.address;
stack.active = editor.editorPreview;
disk = JSON.stringify(shown);
await controller.command("focus-source", {});
assert.equal(editor.rememberedMode(otherSpace), editor.editorSource);
assert.deepEqual(plain(commands.at(-1)), ["layout.select", { stack: editor.editorStack, child: editor.editorSource }]);

space.active = true;
otherSpace.active = false;
stack.active = editor.editorSource;
disk = JSON.stringify(shown);
const pendingMount = [];
controller.sync({ spawn: task => pendingMount.push(task()) });
assert.equal(pendingMount.length, 1);
await pendingMount[0];
assert.equal(editor.findNode(JSON.parse(disk), editor.editorSource).content.terminal, known.address);
controller.sync({});
assert.equal(editor.rememberedMode(space), editor.editorPreview);
assert.deepEqual(plain(commands.at(-1)), ["layout.select", { stack: editor.editorStack, child: editor.editorPreview }]);
editor.hide(space);
assert.equal(editor.rememberedMode(space), editor.editorPreview);
commands.length = 0;
await editor.show(space);
assert.ok(commands.some(([cmd, args]) => cmd === "layout.select" && args.child === editor.editorPreview));
assert.ok(commands.every(([cmd]) => cmd !== "focus-editor.focus-source"));
assert.equal(launchCount, 1);

const files = new Map(["/work/a file.md", "/work/src/main.rs", "/work/src/util.rs"].map(file => [file, { file }]));
assert.deepEqual(plain(picker.screenPaths("see ./main.rs:12:3 and `./util.rs`; ./main.rs:22", "/work/src", files)), [
  { file: "/work/src/main.rs", line: 22 }, { file: "/work/src/util.rs" },
]);
const log = ["truncated", JSON.stringify({ message: { content: [
  { type: "tool_use", name: "Read", input: { file_path: "/work/a file.md" } },
  { type: "toolCall", name: "edit", arguments: { path: "./main.rs" } },
  { type: "toolCall", name: "write", arguments: { path: "/other/main.rs" } },
] } })].join("\n");
assert.deepEqual(plain(picker.logPaths(log, "/work/src", files)), [{ file: "/work/src/main.rs" }, { file: "/work/a file.md" }]);
const all = [...files.keys()].map(file => ({ file, path: file.slice(6) }));
assert.equal(picker.matches({ all, recent: [] }, "smr")[0].file, "/work/src/main.rs");
assert.equal(editor.previewKind("/x/README.MDX"), "markdown");
assert.equal(editor.previewKind("/x/diagram.SVG"), "svg");
assert.equal(editor.previewKind("/x/src/main.rs"), null);
console.log("PASS: remote links, per-space editor visibility and mode, editor reuse, lifecycle, Files, picker, and previews");
