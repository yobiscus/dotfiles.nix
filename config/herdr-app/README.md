# Herdr app

## Focus layout

Focus replaces the separate Spaces and Agents lists with a sidebar of
single-line space rows. Each row shows aggregate agent status, the space
name, branch and Git drift. The details area below contains the freeform
note preview/editor, path actions, branch, and Git change counts.

Beside each status icon, `3/5` means three of five agents share the displayed
state, including subagents. Ordinary shells and build jobs do not count.
When all agents share that state, show only the count; a single agent shows
just the icon. Needs input precedes working, then new results, then idle.
New-result badges wait until no agents in that space are working. Hover over
the status for the full state breakdown. Spaces without agents show a
terminal icon and no counter; idle circles mean agents are present.

The leftmost icon is All, a view of every space. Every space belongs to
exactly one real panel. Priority, Work, Research, Blocked, and Parked are
initial panels; right-click an icon to rename it, choose an icon or color,
change its position, choose the default, or delete it. Deletion moves its
spaces to another chosen panel and keeps their terminals running. Existing
spaces initially belong to Work.

Drag one or more spaces onto a panel icon to reassign them. Pause over an
icon to preview its list; Escape or leaving the sidebar cancels the drag.
Ctrl-click toggles selection and Shift-click selects a range. Assigning a
panel preserves the space's position in All. Dropping onto another row
reorders within that machine; all panels share this saved order. All cannot
own spaces; reordering its rows preserves their panel assignments. Undo
restores the last move without reverting note edits.

Each panel keeps its machine sections, selected space, search settings, and
scroll position. Icon badges report input requests and unseen results from
hidden panels. Clicking a badge jumps to attention in that panel. Clicking
a row's status jumps to its most urgent agent; right-clicking the status
shows the full agent list, including subagents. Agent completion never
changes panel membership or edits a note.

Click the note preview or note button in the details area to edit the full
note. Save with the button or Ctrl+Enter; Escape cancels. Notes,
panel membership, display order, and panel settings are local to this app
installation and follow spaces between panels. Offline spaces retain their
assignments and notes. No new pinning, automatic routing, or snapshots.

New spaces use the active space's machine. Creation inside a named panel
assigns that panel; creation in All inherits the active space's owner, or
uses the default when nothing is active. Spaces discovered after a remote
reconnect receive the default if they have no saved assignment.

The arrow beside New space lets you choose any machine, including one with
no spaces. Loading and unavailable machines are listed but disabled. All
keeps empty machine sections with a `+` button on each header; named panels
show only machines with matching spaces. Searching hides empty sections.

Git follows the space's first terminal's current folder, falling back to
the space's configured folder. `↑`/`↓` compare against the locally known
upstream, and `Δ` counts changed files. Queries do not fetch or change the
index. Failed queries retain the last known values and mark them stale.

| Keys in Focus | Action |
| --- | --- |
| `Alt+1..9` | Select a space within this panel |
| `Alt+Up/Down` or `Alt+K/J` | Previous / next space, across machine sections |
| `Ctrl+Space`, then `t`, then `1..9` | Select a panel; 1 is All |
| `Ctrl+Space`, then Tab / Shift+Tab | Next / previous panel |
| `Ctrl+Space`, then `w` | Search this panel |
| `Ctrl+Space`, then `/` | Search all panels |
| `Ctrl+Space`, then `Shift+O` | Toggle transparency |
| `Ctrl+Space`, then `e` | Toggle the space note editor |
| `Ctrl+Space`, then `u` | Undo the last move |

After `Ctrl+Space`, `t`, numbers appear at the bottom right of the first
nine panel icons in their current order. Attention counts stay visible at
the top right. Choose a number or press Escape to cancel. Space
navigation follows the saved order inside each machine section, crosses to the
next section, and wraps at either end of the active panel's list. Local
spaces come first, followed by remote machines alphabetically. A folded
section opens when navigation selects one of its spaces.

Search matches names, paths, branches, notes, machine names, and agent
titles. Use Here/All beside the field to change its scope. Selecting a
global result reveals its owning panel, unless already viewing All.

Home Manager links the personal Focus directory as a unit, so relative
imports stay inside Herdr's module boundary. Its activation step copies the
SVGs to `focus-icons/` inside Herdr's config directory, because older running
app versions cannot read assets through links to the checkout. JavaScript
edits remain live; rerun the installer after changing icons. To install it
before the next Home Manager switch:

```sh
python3 ~/.dotfiles/config/herdr-app/install-focus.py
herdr-app do layout.switch '{"name":"focus"}'
```

The installer preserves the bundled layouts and merges only Focus's key
bindings into a regular key file. The mod follows Herdr's selected theme.
The sidebar builds the active panel's rows and keeps a separate native scroll
handle for each panel. The rows support dragging spaces between panels.

The layers icon beside **Lazygit** or `Ctrl+Space`, then `Shift+O`,
toggles whether the panes show the Focus wallpaper. Focus warps, blurs, and
recolors the desktop wallpaper with the Matugen palette when it changes.
The window has its own opaque backdrop in both modes. To pick a
different wallpaper for Herdr, copy an image into
`~/.config/herdr-app/backgrounds/` and set
`background.image` in `~/.config/herdr-app/layouts/focus.json` to its
relative path, such as `backgrounds/mountain.jpg`. Use a new filename when
replacing an image so Herdr picks it up immediately. Reinstalling Focus
preserves the chosen image and opacity mode.

Both modes use the same Matugen palette. Matugen
regenerates `~/.config/herdr-app/themes/focus.json` and `focus-opaque.json`
when you regenerate the desktop wallpaper palette. The last two digits of
`chrome`, `surface`, `raised`, and `popover` in the template set the
opacity of the sidebar, Files, terminal and Neovim panes, and menus respectively.
The tab bar and gutters show the Herdr wallpaper in both modes.

Validation:

```sh
node --experimental-vm-modules ~/.dotfiles/config/herdr-app/tests/focus.mjs
herdr-app check ~/.dotfiles/config/herdr-app/mods/focus
```

## Space editor

Focus opens one Neovim per space in a resizable right-hand panel. The editor
is shared by the space's tabs and runs on the core that owns the space. A new
editor starts in the directory of the terminal or Files view that opened it.
Each space remembers whether its editor is shown and whether it displays
Source or Preview. Hiding it keeps its buffers and unsaved edits. Quitting
with `:qa` closes the panel. Closing the space
quits the editor as soon as its buffers are saved. If edits are pending, Herdr
shows a notice that opens the editor so you can save or discard them. Click
the red count beside **Neovim** or choose **Recover Neovim editors** from the
command palette (`Ctrl+Shift+P`) to reopen it later. Each editing host needs
Neovim on the core's `PATH`. The `<leader>ff` file finder also needs `fzf` on
that host. The cleanup watcher finds `hc` on Neovim's `PATH` or at
`~/.local/bin/hc`.

| Key or action | Result |
| --- | --- |
| `Alt+E` or **Neovim** beside **Files** | Show or hide the space's editor |
| `Alt+O` | Toggle the file picker for the focused tab |
| `Ctrl+Space`, then `f` or `Alt+Shift+E` | Toggle Files at the far right |
| `Ctrl+Space`, then `g` or **Lazygit** | Toggle the floating Lazygit pane |
| `Ctrl+Right` or `Ctrl+L` | Move right toward the editor |
| `Ctrl+Left` or `Ctrl+H` | Move left from the editor back to the workspace pane |
| Ctrl-click a terminal path, such as `./src/main.rs:42:3` | Preview an image or jump to the file and line in Neovim |
| Click a file in Files | Preview images and Markdown, or open other files in Neovim |
| **Preview** / **Source** in the editor header | Swap between the saved file preview and Neovim |

Lazygit starts in the active pane's current directory on its core. `q` or
`Esc` from Lazygit's main view closes the popup and ends the process. `Esc`
also dismisses Lazygit's own menus. The `lazygit` executable must be on that
core's `PATH`.

When Neovim is hidden, `Ctrl+Left` and `Ctrl+Right` move by word in the
terminal. Files follows the workspace pane's directory while using Neovim.

The picker first shows paths from the focused agent's pi or Claude Code
session, or from its terminal output, plus uncommitted Git changes. Type to
fuzzy-search the checkout. Paths are resolved on the space's host. Preview
reloads saved Markdown and images as they change. Image previews read from
the core that owns the space and render in the desktop app. Remote images
up to 4 MiB are copied to the local preview cache while in use.

The Neovim mark is by Jason Long and uses the
[CC BY 3.0 license](https://creativecommons.org/licenses/by/3.0/). Focus
uses the PNG shipped with Neovim.

The installer generates a writable `layouts/focus.json` from the checkout
template and adds the editor controls to copies of Herdr's Files and Tabs
mods. Run `install-focus.py` after changing the layout or editor mod, or
after an app upgrade. On a fresh configuration, open Herdr once before
installing so those bundled mods are available to copy.

```sh
node --experimental-vm-modules ~/.dotfiles/config/herdr-app/tests/focus-editor.mjs
```

## Keys

The app's Linux defaults plus the native equivalents of the Herdr TUI's
effective keymap, including inherited defaults and personal overrides.

| Keys | Action |
| --- | --- |
| `Alt+1..9` | Select a space, already the app default |
| `Alt+Shift+1..9` | Select a tab |
| `Ctrl+h/j/k/l` | Focus the pane to the left/down/up/right |
| `Alt+Up/Down` or `Alt+K/J` | Previous or next space |
| `Ctrl+Space`, then `[` | Scroll mode |
| `Ctrl+Space`, then `v` or `-` | Split right or down |
| `Ctrl+Space`, then `Shift+n` | New workspace |
| `Ctrl+Space`, then `c` | New tab |
| `Ctrl+Space`, then `n` or `p` | Next or previous tab |
| `Ctrl+Space`, then `x` or `Shift+x` | Close pane or tab |
| `Ctrl+Space`, then `z` | Toggle pane zoom |
| `Ctrl+Space`, then `b` | Toggle sidebar |
| `Ctrl+Space`, then `s` or `Ctrl+,` | Toggle Settings |
| `Ctrl+Space`, then `w` | Space/tab picker or Focus search |
| `Ctrl+Space`, then `Shift+w` or `Shift+t` | Rename workspace or tab |
| `Ctrl+Space`, then `Shift+d` | Close workspace |
| `Ctrl+Space`, then `Shift+g` | New worktree dialog |
| `Ctrl+Space`, then `q` | Close app window, terminals keep running |
| `Ctrl+Space`, then `?` | Shortcut help |

Type `ctrl-space` in **Keybinds** to filter the list to prefix chords.

The `scroll-mode` mod captures the keyboard while its small popup is open.
`j`/`k` or Down/Up scroll one line; `Ctrl+d`/`Ctrl+u` scroll half a page;
`Ctrl+f`/`Ctrl+b` or PageDown/PageUp scroll a full page. `gg` jumps to the
oldest available scrollback and `G` to the live output. `q` or Escape closes
the popup and returns focus to the terminal, preserving the scroll position.
`Ctrl+c` or Enter jumps to the live output and closes the popup.
Pane navigation such as `Ctrl+h/j/k/l` and `Alt+h/l` closes scrolling
mode before moving focus. The original pane keeps its scroll position, and
the destination receives normal terminal input. Scrolling controls apply
only to the terminal where the mode opened.

While scrolling mode is open, its popup owns keyboard focus. Herdr App
therefore hides the terminal's native focus highlight and cursor. Keeping
those visible requires an app-side change.

Alternate-screen programs such as Vim and less have no host scrollback to
scroll. Text selection still uses the mouse.

The other bindings use native app commands. Numbered agent selection needs
separate extension work. Scoopr is omitted.
TUI pane cycling, pane renaming, resize mode, notification targeting and
scrollback editing have no matching native app command. Config reload is
automatic in the app.

Home Manager links `keys.json`, `settings.json`, the two `scroll-mode`
files, and the personal Focus mod directories with `mkOutOfStoreSymlink`. Their
targets are in this writable checkout, and changes apply live.

`~/.config/herdr-app` stays a regular directory. Herdr provisions and
updates its bundled files and runtime state there, regardless of which
is installed first.

If existing config files differ on the first switch, use `hms -b backup`
to preserve them while installing the links. Files with identical
contents do not block activation, though Home Manager may leave them
as regular files until their contents differ.
