# dsh-key-nodes

Mark a conversation turn in DeepSeek Harness (`dsh`) as a **key node**, and get back to it without scanning the turn list again.

- A flag in the answer's action row marks that turn.
- A marked turn ends with a permanently visible amber bar (`★ 关键节点`) — it sits outside the hover-revealed action row, so it stays on screen while you scroll.
- The session header gains a `★ N` button; it opens a list of **only the marked turns** (turn number + that turn's prompt and reply previews) and jumps to the one you pick. Older turns that are not loaded yet are paged in first.

## Install

```sh
dsh plugin add github:manbo-chen/dsh-key-nodes
```

Then enable it in **Settings → Plugins** and reload the Web UI.

Requires DSH `0.2.2-rc.1` through `0.3.x` and the Web UI (`platform: web`). Verified on 0.2.2-rc.5 and 0.3.0-rc.2.

## Usage

1. Hover an answer's action row (the row with copy and feedback) and click the flag.
2. The end of that turn shows the amber key-node bar; the flag itself becomes an amber pill while the row is visible.
3. Click `★ N` in the session header to list the marked turns, then click a row to jump there. Clicking the bar's **取消标记** removes every mark in that turn.

## How it works

A client-only bundle that registers into four DSH slots:

| Slot | Entry | Purpose |
| --- | --- | --- |
| `conversation.chat.assistant-actions` | flag / pill | mark and unmark one answer |
| `conversation.chat.turnTail` | amber bar | the always-visible mark |
| `conversation.session.header.actions` | `★ N` | open the marked-turn list |
| `shell.overlay` | popover | the list itself (the header clips overflow, so the panel lives in the frame overlay) |

Marks are keyed by session, turn and assistant message id, and written to the Web app's local storage — so a reload or an app restart keeps them. They are **not** written into the session log, so they do not travel with an exported or forked session, and clearing the site's data removes them.

Turn previews come from the `turnOutline` session projection, the same data the built-in navigation rail shows, so a row reads like the rail card it replaces.

## Limits

- The right-hand turn rail is drawn by DSH's own chat UI and has no plugin slot; this plugin does not restyle it.
- Jumping is DOM-based (`[data-conversation-scroll]` + `[data-chat-turn="N"]`) because the host does not expose a scroll API to plugins. A turn that is not loaded is paged in with at most 12 `loadOlder()` calls before the plugin gives up.
- Web UI only.

## Files

```
client.js          the whole UI (slot registrations, popover, storage)
index.js           Host half: an empty apply(), which is all `dsh plugin add` needs
cordis.patch.yml   bundle row
locale/            en + zh metadata for the Plugins page
docs/DETAIL.md     the detail page shown in Plugins
icon.svg           plugin icon
```

## License

MIT
