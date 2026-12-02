import { focused, panes, spaces } from "herdr";

const lastPane = new Map();

export function filesFocus() {
  const focus = focused();
  if (focus?.pane && focus.tab) {
    lastPane.set(focus.tab, focus.pane);
    return focus;
  }
  // A layout terminal has no model pane. Keep browsing the active tab's
  // workspace folder when Neovim or a sidebar takes the keyboard.
  const space = spaces().find(s => s.active);
  const tab = space?.tabs.find(t => t.active)?.id;
  const candidates = panes().filter(p => p.tab === tab && p.terminal);
  const pane = candidates.find(p => p.pane === lastPane.get(tab)) ?? candidates[0];
  return pane ? { ...focus, pane: pane.pane, cwd: pane.cwd || space.folder } : null;
}
