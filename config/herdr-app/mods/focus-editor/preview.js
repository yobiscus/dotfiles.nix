import { div, image } from "gpui-kit";
import { TextView } from "gpui-base";
import { appHome, exec, layout, readTextFile, shared, window, writeTextFile } from "herdr";
import { activeSpace, editorFor, editorPreview, editorStack, editorVisible, findNode, previewImageFor, previewKind, previewRequest, rpc } from "./editor.js";

const cache = "data/focus-preview";
const maxBytes = 4 * 1024 * 1024;

async function imageFile(path, extension, on) {
  const relative = `${cache}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const target = `${appHome()}/${relative}`;
  const chunks = [];
  try {
    const directory = await exec("mkdir", ["-p", "-m", "700", `${appHome()}/${cache}`]);
    if (directory.code !== 0) throw new Error(directory.stderr || "Could not prepare the preview cache");
    if (!on) {
      const copy = await exec("cp", ["--", path, target]);
      if (copy.code !== 0) throw new Error(copy.stderr || "Could not copy image");
      return relative;
    }
    const script = 'test -f "$1" && test -r "$1" || exit 1; head -c "$2" -- "$1" | base64';
    const result = await exec("sh", ["-c", script, "focus-preview", path, String(maxBytes + 1)], { on });
    if (result.code !== 0) throw new Error(result.stderr || "Could not read image");
    const encoded = result.stdout.replace(/\s/g, "");
    const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
    if (encoded.length / 4 * 3 - padding > maxBytes) throw new Error("Remote image previews are limited to 4 MiB");
    if (!encoded) throw new Error("The image is empty");
    // writeTextFile accepts at most 1 MiB per write. Decode binary locally.
    for (let offset = 0; offset < encoded.length; offset += 524288) {
      const chunk = `${target}.${chunks.length}.b64`;
      await writeTextFile(chunk, encoded.slice(offset, offset + 524288), null);
      chunks.push(chunk);
    }
    const decode = 'umask 077; out=$1; shift; cat -- "$@" | base64 -d > "$out"';
    const converted = await exec("sh", ["-c", decode, "focus-preview", target, ...chunks]);
    if (converted.code !== 0) throw new Error(converted.stderr || "Could not decode image");
    return relative;
  } catch (error) {
    await exec("rm", ["-f", "--", target]).catch(() => {});
    throw error;
  } finally {
    if (chunks.length) await exec("rm", ["-f", "--", ...chunks]).catch(() => {});
  }
}

function showing() {
  return editorVisible() && findNode(layout(), editorStack)?.active === editorPreview;
}

export class Preview {
  constructor(cx) {
    this.refresh(cx);
    cx.timer.every(1800, cx => this.refresh(cx));
  }

  refresh(cx) {
    if (this.busy || !showing() || window()?.visible === false) return;
    const space = activeSpace(), target = previewImageFor(space), editor = editorFor(space);
    if (!target && !editor) return;
    const request = shared(previewRequest);
    this.request = request;
    this.space = space.id;
    this.busy = true;
    cx.spawn(async cx => {
      try {
        const path = target?.path ?? JSON.parse(await rpc(space, editor, "json_encode(expand('%:p'))"));
        const kind = target ? target.kind : previewKind(path);
        if (!kind) {
          const error = target ? `Preview does not support ${target.mime} images.` : "Open a Markdown, image, or SVG file to preview it.";
          this.replace({ request, space: space.id, error });
          return;
        }
        const stamp = await exec("stat", ["-Lc", "%y:%s", "--", path], { on: space.machine });
        if (stamp.code !== 0) throw new Error(target ? "The image is no longer available" : "Save the file in Neovim before previewing it");
        const version = JSON.stringify([space.id, path, stamp.stdout]);
        if (this.data?.version === version) {
          this.data.request = request;
          return;
        }
        const data = { version, request, space: space.id, path };
        if (kind === "markdown") {
          data.text = await readTextFile(path, { on: space.machine });
          if (data.text === null) throw new Error("The file is no longer available");
        } else data.image = await imageFile(path, kind, space.machine);
        this.replace(data);
      } catch (error) { this.replace({ request, space: space.id, error: error.message || String(error) }); }
      finally { this.busy = false; cx.notify(); }
    });
  }

  replace(data) {
    const old = this.data?.image;
    this.data = data;
    if (old) return exec("rm", ["-f", "--", `${appHome()}/${old}`]).catch(() => {});
  }

  render(t, cx) {
    const request = shared(previewRequest), space = activeSpace()?.id;
    if (request !== this.request || space !== this.space) this.refresh(cx);
    const data = this.data;
    if (!data || data.request !== request || data.space !== space) return div().p(12).text_color(t.muted).child("Loading preview…");
    if (data?.error) return div().p(12).text_color(t.muted).child(data.error);
    if (data.image) return div().size_full().min_h(0).p(10).child(image(data.image).size_full());
    return TextView.markdown("focus-preview-markdown", data.text).raw_html(false).selectable(true)
      .scrollable(true).size_full().min_h(0).p(12);
  }

  close() { return this.replace(null); }
}
