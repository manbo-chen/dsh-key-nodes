window.__ModuleLoader__.load({
  id: 'dsh-key-nodes',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Local storage key holding this browser's marks. */
    const MIRROR_KEY = 'dsh.key-nodes.v2';

    const STRINGS = {
      zh: {
        mark: '标记为关键节点',
        unmark: '取消关键节点标记',
        badge: '关键节点',
        hint: '已标记，回看时按这条找',
        clear: '取消标记',
        menuTitle: '关键节点',
        menuEmpty: '这个会话还没有标记',
        jump: '点击跳到这一轮',
        turnLabel: '第',
        turnSuffix: '轮',
        unresolved: '未定位的旧标记',
        remove: '取消',
      },
      en: {
        mark: 'Mark as key node',
        unmark: 'Remove key node mark',
        badge: 'Key node',
        hint: 'Marked as a key node',
        clear: 'Unmark',
        menuTitle: 'Key nodes',
        menuEmpty: 'No marks in this session',
        jump: 'Jump to this turn',
        turnLabel: 'Turn',
        turnSuffix: '',
        unresolved: 'Unplaced older mark',
        remove: 'Remove',
      },
    };

    const EMPTY = [];

    /** Floating panel state shared by the header trigger and the shell overlay. */
    const panel = { open: false, rect: null, sessionId: null, items: [], triggerEl: null };
    const panelListeners = new Set();
    let panelVersion = 0;

    function setPanel(patch) {
      Object.assign(panel, patch);
      panelVersion += 1;
      for (const fn of Array.from(panelListeners)) {
        try {
          fn();
        } catch (error) {
          /* one broken subscriber must not block the others */
        }
      }
    }

    function subscribePanel(listener) {
      panelListeners.add(listener);
      return () => {
        panelListeners.delete(listener);
      };
    }

    /** Visible rows of one Turn, skipping rows the flow keeps hidden. */
    function rowsOfTurn(scroller, turn) {
      const rows = scroller.querySelectorAll(`[data-chat-turn="${turn}"]`);
      for (const row of rows) {
        if (row.closest('[hidden]')) continue;
        return row;
      }
      return null;
    }

    function jumpToTurn(turn) {
      try {
        if (typeof document === 'undefined') return false;
        const scrollers = document.querySelectorAll('[data-conversation-scroll]');
        for (const scroller of scrollers) {
          const row = rowsOfTurn(scroller, turn);
          if (!row) continue;
          const top = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
          if (!Number.isFinite(top)) continue;
          const max = scroller.scrollHeight - scroller.clientHeight;
          scroller.scrollTop = Math.max(0, Math.min(max, scroller.scrollTop + top - 24));
          return true;
        }
      } catch (error) {
        /* fall through */
      }
      return false;
    }

    const store = new Map();
    const listeners = new Set();

    function notify() {
      for (const fn of Array.from(listeners)) {
        try {
          fn();
        } catch (error) {
          /* one broken subscriber must not block the others */
        }
      }
    }

    function subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }

    /**
     * Mark keys: `sessionId|turn|messageId`. The turn is resolved where the
     * snapshot is live (the Chat action row), so the header list can group marks
     * without any Chat access. Older keys `sessionId|messageId` still parse.
     */
    function markKey(sessionId, turn, messageId) {
      return [String(sessionId), String(turn), String(messageId)].join('|');
    }

    function legacyKey(sessionId, messageId) {
      return String(sessionId) + '|' + String(messageId);
    }

    function parseKey(key) {
      const parts = String(key).split('|');
      if (parts.length < 3) {
        return { sessionId: parts[0], turn: null, messageId: parts.slice(1).join('|') };
      }
      const turn = Number(parts[1]);
      return {
        sessionId: parts[0],
        turn: Number.isFinite(turn) ? turn : null,
        messageId: parts.slice(2).join('|'),
      };
    }

    function entriesFor(sessionId) {
      const prefix = String(sessionId) + '|';
      const list = [];
      for (const [key, stamp] of store.entries()) {
        if (!key.startsWith(prefix)) continue;
        const parsed = parseKey(key);
        list.push({ key, turn: parsed.turn, messageId: parsed.messageId, stamp });
      }
      return list;
    }

    function hasMark(sessionId, turn, messageId) {
      if (turn !== null) {
        const value = store.get(markKey(sessionId, turn, messageId));
        if (typeof value === 'number' && value > 0) return 1;
      }
      const legacy = store.get(legacyKey(sessionId, messageId));
      return typeof legacy === 'number' && legacy > 0 ? 1 : 0;
    }

    const turnCache = new Map();

    /** Resolve the owning Turn of one assistant message from the live Chat snapshot. */
    function turnOfMessage(snapshot, messageId) {
      if (messageId === null || !snapshot || !snapshot.nodes) return null;
      const cached = turnCache.get(messageId);
      if (cached !== undefined) return cached;
      try {
        for (const node of snapshot.nodes.values()) {
          const data = node && node.data;
          if (!data || !data.finalNode || data.finalNode.messageId !== messageId) continue;
          if (typeof data.turn !== 'number') continue;
          turnCache.set(messageId, data.turn);
          return data.turn;
        }
      } catch (error) {
        /* a snapshot shape change must not break the action row */
      }
      return null;
    }

    function readMirror() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(MIRROR_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (error) {
        return [];
      }
    }

    function writeMirror() {
      try {
        window.localStorage.setItem(MIRROR_KEY, JSON.stringify(Array.from(store.entries())));
      } catch (error) {
        /* private mode or quota: marks stay in memory for this page */
      }
    }

    /** Number of marks in one session; a stable scalar the slot hooks can subscribe to. */
    function countFor(sessionId) {
      const prefix = String(sessionId) + '|';
      let count = 0;
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) count++;
      }
      return count;
    }

    function languageOf(ctx) {
      try {
        const snapshot = ctx.locale && ctx.locale.getLocale ? ctx.locale.getLocale() : null;
        if (snapshot) {
          const id = String(snapshot.locale || snapshot.id || snapshot.language || '');
          if (id) return id.toLowerCase().startsWith('zh') ? 'zh' : 'en';
        }
      } catch (error) {
        /* fall through to the document language */
      }
      try {
        const lang = String(
          document.documentElement.getAttribute('lang') || navigator.language || '',
        ).toLowerCase();
        return lang.startsWith('zh') ? 'zh' : 'en';
      } catch (error) {
        return 'zh';
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        /** The session's Conversation service, when the injected face exposes paging. */
        function conversationService(sessionId) {
          try {
            const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : null;
            if (!sessions || typeof sessions.scope !== 'function') return null;
            const scope = sessions.scope(sessionId);
            if (!scope || typeof scope.get !== 'function') return null;
            return scope.get('conversation') || null;
          } catch (error) {
            return null;
          }
        }

        /**
         * Older Turns are not mounted until paged in, so a mark far back has no row
         * to scroll to. Pull a few history pages, retrying the jump after each.
         */
        async function jumpWithLoad(turn, sessionId) {
          if (jumpToTurn(turn)) return true;
          const service = conversationService(sessionId);
          if (!service || typeof service.loadOlder !== 'function') return false;
          for (let page = 0; page < 12; page++) {
            try {
              await service.loadOlder();
            } catch (error) {
              return false;
            }
            await new Promise((resolve) => {
              setTimeout(resolve, 180);
            });
            if (jumpToTurn(turn)) return true;
          }
          return false;
        }

        /** Restore this browser's marks before the first paint. */
        for (const entry of readMirror()) {
          if (Array.isArray(entry) && typeof entry[1] === 'number') store.set(String(entry[0]), entry[1]);
        }
        notify();

        function useLang() {
          const [lang, setLang] = React.useState(() => languageOf(ctx));
          React.useEffect(() => {
            if (!ctx.locale || !ctx.locale.subscribe) return undefined;
            return ctx.locale.subscribe(() => setLang(languageOf(ctx)));
          }, []);
          return lang;
        }

        function useMarkCount(sessionId) {
          const getSnapshot = React.useCallback(
            () => (sessionId === null ? 0 : countFor(sessionId)),
            [sessionId],
          );
          const subscribeFn = React.useCallback((listener) => subscribe(listener), []);
          if (typeof React.useSyncExternalStore === 'function') {
            return React.useSyncExternalStore(subscribeFn, getSnapshot);
          }
          const [value, setValue] = React.useState(getSnapshot);
          React.useEffect(() => {
            setValue(getSnapshot());
            return subscribe(() => setValue(getSnapshot()));
          }, [getSnapshot]);
          return value;
        }

        function useMarkState(sessionId, turn, messageId) {
          const getSnapshot = React.useCallback(
            () =>
              sessionId === null || messageId === null ? 0 : hasMark(sessionId, turn, messageId),
            [sessionId, turn, messageId],
          );
          const subscribeFn = React.useCallback((listener) => subscribe(listener), []);
          if (typeof React.useSyncExternalStore === 'function') {
            return React.useSyncExternalStore(subscribeFn, getSnapshot);
          }
          const [value, setValue] = React.useState(getSnapshot);
          React.useEffect(() => {
            setValue(getSnapshot());
            return subscribe(() => setValue(getSnapshot()));
          }, [getSnapshot]);
          return value;
        }

        const fontDelta = 'var(--dsh-content-font-delta, 0px)';
        const ACCENT = 'var(--dsw-alias-state-warn-primary, #f59e0b)';

        function toggleMark(sessionId, turn, messageId, marked) {
          const key = turn === null ? legacyKey(sessionId, messageId) : markKey(sessionId, turn, messageId);
          const legacy = legacyKey(sessionId, messageId);
          if (marked) {
            store.set(key, Date.now());
            if (legacy !== key) store.delete(legacy);
          } else {
            store.delete(key);
            store.delete(legacy);
          }
          writeMirror();
          notify();
        }

        function iconStyle(marked, hover) {
          return {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: `calc(28px + ${fontDelta})`,
            height: `calc(28px + ${fontDelta})`,
            padding: 6,
            border: 'none',
            borderRadius: 6,
            background: hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
            color: marked ? ACCENT : 'var(--dsw-alias-label-secondary)',
            cursor: 'pointer',
          };
        }

        function flagGlyph(marked) {
          return h(
            'svg',
            {
              viewBox: '0 0 16 16',
              width: `calc(15px + ${fontDelta})`,
              height: `calc(15px + ${fontDelta})`,
              'aria-hidden': true,
              focusable: false,
            },
            h('path', {
              d: 'M4 1.75a.75.75 0 0 1 .75.75V3h6.9a.85.85 0 0 1 .66 1.38L10.6 7l1.71 2.62A.85.85 0 0 1 11.65 11H4.75v3.25a.75.75 0 0 1-1.5 0V2.5A.75.75 0 0 1 4 1.75Zm.75 2v5.75h6.5L9.6 7l1.65-2.62H4.75Z',
              fill: marked ? 'currentColor' : 'none',
              stroke: 'currentColor',
              strokeWidth: marked ? 0 : 1.1,
              strokeLinejoin: 'round',
            }),
          );
        }

        /** One action-row entry per finalized assistant message. */
        function MarkAction(props) {
          const lang = useLang();
          const t = STRINGS[lang] || STRINGS.zh;
          const sessionId = props && props.sessionId != null ? props.sessionId : null;
          const messageId = props && props.messageId != null ? props.messageId : null;
          const useChatHook = props && typeof props.useChat === 'function' ? props.useChat : null;
          const turn = useChatHook
            ? useChatHook((snapshot) => turnOfMessage(snapshot, messageId))
            : null;
          const marked = useMarkState(sessionId, turn, messageId);
          const [hover, setHover] = React.useState(false);

          if (sessionId === null || messageId === null) return null;

          const toggle = (event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            toggleMark(sessionId, turn, messageId, marked === 0);
          };

          if (marked !== 0) {
            return h(
              'button',
              {
                type: 'button',
                onClick: toggle,
                onMouseEnter: () => setHover(true),
                onMouseLeave: () => setHover(false),
                'aria-pressed': true,
                'aria-label': t.unmark,
                title: t.unmark,
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  height: `calc(22px + ${fontDelta})`,
                  padding: '0 8px',
                  marginRight: 2,
                  font: 'inherit',
                  fontSize: 12,
                  lineHeight: 1,
                  whiteSpace: 'nowrap',
                  color: ACCENT,
                  background: hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                  border: `1px solid ${ACCENT}`,
                  borderRadius: 999,
                  cursor: 'pointer',
                },
              },
              '★ ' + t.badge,
            );
          }

          return h(
            'button',
            {
              type: 'button',
              onClick: toggle,
              onMouseEnter: () => setHover(true),
              onMouseLeave: () => setHover(false),
              'aria-pressed': false,
              'aria-label': t.mark,
              title: t.mark,
              style: iconStyle(false, hover),
            },
            flagGlyph(false),
          );
        }

        /**
         * Turn tail: an always-visible bar under a marked turn. It is outside the
         * hover-revealed action row, so the mark stays visible while scrolling.
         */
        function KeyNodeStrip(props) {
          const lang = useLang();
          const t = STRINGS[lang] || STRINGS.zh;
          const sessionId = props && props.sessionId != null ? props.sessionId : null;
          const turnIndex = props && props.turn && typeof props.turn.turn === 'number'
            ? props.turn.turn
            : null;
          const useChatHook = props && typeof props.useChat === 'function' ? props.useChat : null;
          const count = useMarkCount(sessionId);
          const [hover, setHover] = React.useState(false);
          const nodes = useChatHook ? useChatHook((snapshot) => snapshot.nodes) : null;
          const keys = useChatHook
            ? useChatHook((snapshot) =>
                turnIndex === null ? EMPTY : snapshot.locations.getTurn(turnIndex),
              )
            : null;

          const marked = React.useMemo(() => {
            if (!nodes || !keys || count === 0 || sessionId === null) return false;
            const ids = new Set(entriesFor(sessionId).map((entry) => entry.messageId));
            if (ids.size === 0) return false;
            for (const key of keys) {
              const node = nodes.get(key);
              const data = node && node.data;
              const id = data && data.finalNode && data.finalNode.messageId;
              if (id && ids.has(id)) return true;
            }
            return false;
          }, [nodes, keys, count, sessionId]);

          if (!marked) return null;

          const clearTurn = (event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (!nodes || !keys) return;
            const entries = entriesFor(sessionId);
            for (const key of keys) {
              const node = nodes.get(key);
              const data = node && node.data;
              const id = data && data.finalNode && data.finalNode.messageId;
              if (!id) continue;
              for (const entry of entries) {
                if (entry.messageId === id) toggleMark(sessionId, entry.turn, id, false);
              }
            }
          };

          return h(
            'div',
            {
              'data-dsh-key-node': 'true',
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                margin: '4px 0 6px',
                padding: '8px 10px 8px 0',
                backgroundImage: `linear-gradient(to right, color-mix(in srgb, ${ACCENT} 12%, transparent), transparent)`,
                border: '1px solid var(--dsw-alias-border-l1)',
                borderLeft: `3px solid ${ACCENT}`,
                borderRadius: 6,
                color: 'var(--dsw-alias-label-primary)',
                fontSize: 12.5,
                lineHeight: '18px',
              },
            },
            h('span', { style: { fontWeight: 600, color: ACCENT } }, '★ ' + t.badge),
            h(
              'span',
              { style: { flex: 1, color: 'var(--dsw-alias-label-secondary)' } },
              t.hint,
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: clearTurn,
                onMouseEnter: () => setHover(true),
                onMouseLeave: () => setHover(false),
                title: t.unmark,
                style: {
                  font: 'inherit',
                  fontSize: 12,
                  lineHeight: '18px',
                  padding: '2px 8px',
                  border: 'none',
                  borderRadius: 6,
                  background: hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                  color: hover
                    ? 'var(--dsw-alias-label-primary)'
                    : 'var(--dsw-alias-label-secondary)',
                  cursor: 'pointer',
                },
              },
              t.clear,
            ),
          );
        }

        function usePanelSnapshot() {
          const getSnapshot = React.useCallback(() => panelVersion, []);
          const subscribeFn = React.useCallback((listener) => subscribePanel(listener), []);
          if (typeof React.useSyncExternalStore === 'function') {
            return React.useSyncExternalStore(subscribeFn, getSnapshot);
          }
          const [value, setValue] = React.useState(getSnapshot);
          React.useEffect(() => subscribePanel(() => setValue(panelVersion)), []);
          return value;
        }

        /** Header trigger: only appears while this session has marks. */
        function MarkedTurnsTrigger(props) {
          const lang = useLang();
          const t = STRINGS[lang] || STRINGS.zh;
          const sessionId = props && props.sessionId != null ? props.sessionId : null;
          const count = useMarkCount(sessionId);
          const useChatHook = props && typeof props.useChat === 'function' ? props.useChat : null;
          const nodes = useChatHook ? useChatHook((snapshot) => snapshot.nodes) : null;
          const outline = props && typeof props.useProjection === 'function'
            ? props.useProjection('turnOutline')
            : undefined;
          const [hover, setHover] = React.useState(false);
          const buttonRef = React.useRef(null);

          const items = React.useMemo(() => {
            if (count === 0 || sessionId === null) return [];
            const entries = entriesFor(sessionId);
            if (entries.length === 0) return [];

            // Legacy keys carry no turn: resolve what is materialized, keep the rest visible.
            const resolved = new Map();
            if (nodes) {
              const pending = new Set(
                entries.filter((entry) => entry.turn === null).map((entry) => entry.messageId),
              );
              if (pending.size > 0) {
                try {
                  for (const node of nodes.values()) {
                    const data = node && node.data;
                    const id = data && data.finalNode && data.finalNode.messageId;
                    if (!id || !pending.has(id) || typeof data.turn !== 'number') continue;
                    resolved.set(id, data.turn);
                  }
                } catch (error) {
                  /* ignore a snapshot shape change */
                }
              }
            }

            const previews = new Map();
            if (Array.isArray(outline)) {
              for (const entry of outline) {
                if (entry && typeof entry.turn === 'number') previews.set(entry.turn, entry);
              }
            }

            const byTurn = new Map();
            const unresolved = [];
            for (const entry of entries) {
              const turn = entry.turn === null ? resolved.get(entry.messageId) : entry.turn;
              if (turn === undefined || turn === null) {
                unresolved.push({
                  key: entry.key,
                  turn: null,
                  messageId: entry.messageId,
                  prompt: '',
                  response: '',
                });
                continue;
              }
              const current = byTurn.get(turn);
              if (current && current.stamp >= entry.stamp) continue;
              const preview = previews.get(turn);
              byTurn.set(turn, {
                key: entry.key,
                stamp: entry.stamp,
                turn,
                messageId: entry.messageId,
                prompt: (preview && preview.prompt) || '',
                response: (preview && preview.response) || '',
              });
            }
            const rows = Array.from(byTurn.values()).sort((a, b) => a.turn - b.turn);
            return rows.concat(unresolved);
          }, [nodes, outline, count, sessionId]);

          React.useEffect(() => () => setPanel({ open: false }), []);
          React.useEffect(() => {
            if (panel.open && panel.sessionId === sessionId) setPanel({ items });
          }, [items, sessionId]);
          // Rewrite legacy `session|message` keys once their turn is known.
          React.useEffect(() => {
            if (sessionId === null) return;
            for (const item of items) {
              if (item.turn === null) continue;
              if (item.key === legacyKey(sessionId, item.messageId)) {
                toggleMark(sessionId, item.turn, item.messageId, true);
              }
            }
          }, [items, sessionId]);

          if (items.length === 0 || sessionId === null) return null;

          const toggle = (event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (panel.open && panel.sessionId === sessionId) {
              setPanel({ open: false });
              return;
            }
            const element = buttonRef.current;
            const rect = element && element.getBoundingClientRect
              ? element.getBoundingClientRect()
              : null;
            setPanel({ open: true, rect, sessionId, items, triggerEl: element || null });
          };

          return h(
            'button',
            {
              ref: buttonRef,
              type: 'button',
              onClick: toggle,
              onMouseEnter: () => setHover(true),
              onMouseLeave: () => setHover(false),
              title: t.menuTitle,
              'aria-haspopup': 'dialog',
              'aria-expanded': Boolean(panel.open && panel.sessionId === sessionId),
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                height: 24,
                padding: '0 8px',
                font: 'inherit',
                fontSize: 12,
                whiteSpace: 'nowrap',
                color: ACCENT,
                background: hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                border: `1px solid ${ACCENT}`,
                borderRadius: 999,
                cursor: 'pointer',
              },
            },
            '★ ' + items.length,
          );
        }

        /** Frame-wide overlay, so the header's clipped title cluster cannot cut it off. */
        function MarkedTurnsPanel() {
          const lang = useLang();
          const t = STRINGS[lang] || STRINGS.zh;
          usePanelSnapshot();
          const panelRef = React.useRef(null);

          React.useEffect(() => {
            if (!panel.open) return undefined;
            const onPointerDown = (event) => {
              const element = panelRef.current;
              if (element && event.target && element.contains(event.target)) return;
              // The trigger toggles on click, so leave its own pointerdown alone.
              if (panel.triggerEl && event.target && panel.triggerEl.contains(event.target)) return;
              setPanel({ open: false });
            };
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setPanel({ open: false });
              }
            };
            document.addEventListener('pointerdown', onPointerDown, true);
            document.addEventListener('keydown', onKeyDown);
            return () => {
              document.removeEventListener('pointerdown', onPointerDown, true);
              document.removeEventListener('keydown', onKeyDown);
            };
          }, [panel.open]);

          if (!panel.open) return null;

          const width = 360;
          const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
          const rect = panel.rect || { bottom: 60, left: 160 };
          const left = Math.max(12, Math.min(rect.left || 12, viewportWidth - width - 12));
          const top = (rect.bottom || 60) + 6;

          function Row(rowProps) {
            const [rowHover, setRowHover] = React.useState(false);
            const unresolved = rowProps.item.turn === null;
            return h(
              'button',
              {
                type: 'button',
                onClick: (event) => {
                  if (event && event.stopPropagation) event.stopPropagation();
                  if (unresolved) {
                    toggleMark(panel.sessionId, null, rowProps.item.messageId, false);
                    setPanel({ items: panel.items.filter((entry) => entry !== rowProps.item) });
                    return;
                  }
                  jumpWithLoad(rowProps.item.turn, panel.sessionId);
                  setPanel({ open: false });
                },
                onMouseEnter: () => setRowHover(true),
                onMouseLeave: () => setRowHover(false),
                title: unresolved ? t.remove : t.jump,
                style: {
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  font: 'inherit',
                  border: 'none',
                  borderRadius: 6,
                  padding: '6px 8px',
                  background: rowHover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                  cursor: 'pointer',
                },
              },
              h(
                'div',
                { style: { fontSize: 12, fontWeight: 600, color: ACCENT } },
                unresolved
                  ? t.unresolved
                  : `${t.turnLabel} ${rowProps.item.turn}${t.turnSuffix ? ' ' + t.turnSuffix : ''}`,
              ),
              rowProps.item.prompt
                ? h(
                    'div',
                    {
                      style: {
                        fontSize: 12,
                        color: 'var(--dsw-alias-label-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      },
                    },
                    rowProps.item.prompt,
                  )
                : null,
              rowProps.item.response
                ? h(
                    'div',
                    {
                      style: {
                        fontSize: 12,
                        color: 'var(--dsw-alias-label-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      },
                    },
                    rowProps.item.response,
                  )
                : null,
            );
          }

          return h(
            'div',
            {
              ref: panelRef,
              role: 'dialog',
              'aria-label': t.menuTitle,
              style: {
                position: 'fixed',
                top,
                left,
                width,
                zIndex: 1000,
                pointerEvents: 'auto',
                maxHeight: 'min(480px, calc(100dvh - 140px))',
                overflow: 'auto',
                padding: '6px',
                background: 'var(--dsw-alias-bg-overlay)',
                border: '1px solid var(--dsw-alias-border-l1)',
                borderRadius: 8,
                boxShadow: 'var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.18))',
              },
            },
            h(
              'div',
              {
                style: {
                  padding: '4px 8px 6px',
                  fontSize: 12,
                  color: 'var(--dsw-alias-label-secondary)',
                },
              },
              t.menuTitle,
            ),
            panel.items.length === 0
              ? h(
                  'div',
                  { style: { padding: '4px 8px 8px', fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
                  t.menuEmpty,
                )
              : panel.items.map((item) => h(Row, { key: item.turn, item })),
          );
        }

        ctx.slots.inject('conversation.chat.assistant-actions', () =>
          ctx.slots.register(
            { name: 'conversation.chat.assistant-actions', id: 'dsh-key-nodes', order: 30 },
            MarkAction,
          ),
        );
        ctx.slots.inject('conversation.chat.turnTail', () =>
          ctx.slots.register(
            { name: 'conversation.chat.turnTail', id: 'dsh-key-nodes', order: 40 },
            KeyNodeStrip,
          ),
        );

        ctx.slots.inject('conversation.session.header.actions', () =>
          ctx.slots.register(
            { name: 'conversation.session.header.actions', id: 'dsh-key-nodes', order: 30 },
            MarkedTurnsTrigger,
          ),
        );

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'dsh-key-nodes-panel', order: 50 },
            MarkedTurnsPanel,
          ),
        );
      },
    };
  },
});
