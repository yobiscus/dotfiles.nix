import { terminals } from "herdr";

export const closedLabel = "focus.editor.closed";

export function recoverableEditors() {
  return terminals().filter(t => t.state === "live" && t.labels?.[closedLabel] === "unsaved");
}
