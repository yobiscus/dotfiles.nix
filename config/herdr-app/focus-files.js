import { run, spaces } from "herdr";
import Files from "./files-base.js";

export default class FocusFiles extends Files {
  show(path, cx) {
    if (!path) return super.show(path, cx);
    const space = spaces().find(s => s.active);
    if (!this.root || !space || this.on !== space.machine) return;
    // Keep the inherited view in its tree state. Its file preview is only
    // used by the shipped Files mod.
    const request = { space: space.id, machine: this.on, file: `${this.root}/${path}`, cwd: this.root, preview: true };
    run(`focus-editor.open:${JSON.stringify(request)}`);
  }
}
