# Changelog

## 0.1.1

- Declare support for DSH 0.3.x. The previous `engines.dsh` range (`<0.3.0-0`) rejected every 0.3.0 prerelease, so DSH 0.3.0 skipped the bundle; the new range accepts 0.2.2, 0.2.3 and 0.3.0 prereleases and releases.
- No API changes were needed: verified against DSH 0.3.0-rc.2 sources that the four slots (`conversation.chat.assistant-actions`, `conversation.chat.turnTail`, `conversation.session.header.actions`, `shell.overlay`), their owner props, the Chat snapshot shape, `data-chat-turn` / `data-conversation-scroll`, and the `turnOutline` projection are unchanged.
- Add a changelog and a tested-versions note in the README.

## 0.1.0

- First release: flag in the answer action row, always-visible amber key-node bar under the marked turn, and a session-header list of marked turns that jumps back to one (paging older history in when needed).
