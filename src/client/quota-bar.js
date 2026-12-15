/**
 * Always-visible, non-blocking native bottom status bar (`shell.bottom`)
 * and anchored detail popover for `dsh-model-quota`.
 */

import {
  displayPct,
  formatCountdownClient,
  formatRelativeTime,
  toneOfWindow,
} from './api.js';

function RefreshIcon(React, spinning) {
  return React.createElement(
    'svg',
    {
      width: 13,
      height: 13,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className: spinning ? 'dsh-mq-spin' : undefined,
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.4-3.65' }),
    React.createElement('path', { d: 'M13.5 2.5v2.8h-2.8' }),
  );
}

export function createQuotaBarComponent(React, ReactDOM, store) {
  const h = React.createElement;

  return function ModelQuotaBar() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const [open, setOpen] = React.useState(false);
    const [nowMs, setNowMs] = React.useState(() => Date.now());
    const popoverRef = React.useRef(null);
    const barRef = React.useRef(null);

    React.useEffect(() => {
      if (snap.status === 'idle') {
        store.load(false).catch(() => {});
      }
    }, []);

    // Refresh relative timestamps once every 30s (lightweight, only updates state when visible).
    React.useEffect(() => {
      const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
      return () => window.clearInterval(id);
    }, []);

    // Dismiss popover on outside click or Escape key.
    React.useEffect(() => {
      if (!open) return undefined;
      const onPointerDown = (e) => {
        if (popoverRef.current?.contains(e.target) || barRef.current?.contains(e.target)) return;
        setOpen(false);
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape') setOpen(false);
      };
      window.addEventListener('mousedown', onPointerDown, true);
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.removeEventListener('mousedown', onPointerDown, true);
        window.removeEventListener('keydown', onKeyDown);
      };
    }, [open]);

    if (snap.config?.showBar === false) return null;

    const displayMode = snap.config?.displayMode === 'used' ? 'used' : 'remaining';
    const hiddenSet = new Set(snap.config?.hiddenItemIds || []);
    const refreshingSet = new Set(snap.refreshingIds || []);
    const anyRefreshing = refreshingSet.size > 0;

    // Flatten visible quota items across all enabled sources.
    const chips = [];
    let latestFetchedAt = 0;

    for (const src of snap.sources || []) {
      if (src.fetchedAt > latestFetchedAt) latestFetchedAt = src.fetchedAt;
      const isRefreshing = refreshingSet.has(src.sourceId);

      if (Array.isArray(src.items) && src.items.length > 0) {
        for (const item of src.items) {
          if (hiddenSet.has(item.id)) continue;
          chips.push({
            kind: 'item',
            sourceId: src.sourceId,
            item,
            isRefreshing,
          });
        }
      } else if (src.status === 'error' || src.status === 'loading') {
        chips.push({
          kind: 'status',
          sourceId: src.sourceId,
          label: src.label || src.sourceId,
          status: src.status,
          message: src.message || '',
          isRefreshing,
        });
      }
    }

    const popover = open
      ? ReactDOM.createPortal(
          h(
            'div',
            {
              ref: popoverRef,
              className: 'dsh-mq-popover',
              role: 'dialog',
              'aria-label': '模型订阅额度详情',
            },
            // Header
            h(
              'div',
              { className: 'dsh-mq-pop-head' },
              h('span', { className: 'dsh-mq-pop-title' }, '模型订阅额度'),
              h(
                'div',
                { className: 'dsh-mq-pop-actions' },
                h(
                  'div',
                  { className: 'dsh-mq-seg', role: 'group', 'aria-label': '显示模式' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-mq-seg-btn',
                      'data-active': displayMode === 'remaining' ? 'true' : 'false',
                      onClick: () => store.updateConfig({ displayMode: 'remaining' }).catch(() => {}),
                    },
                    '剩余',
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-mq-seg-btn',
                      'data-active': displayMode === 'used' ? 'true' : 'false',
                      onClick: () => store.updateConfig({ displayMode: 'used' }).catch(() => {}),
                    },
                    '已用',
                  ),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mq-icon-btn',
                    title: '刷新全部额度',
                    disabled: anyRefreshing,
                    onClick: () => store.refresh(undefined, true).catch(() => {}),
                  },
                  RefreshIcon(React, anyRefreshing),
                ),
              ),
            ),

            // Body
            h(
              'div',
              { className: 'dsh-mq-pop-body' },
              (snap.sources || []).length === 0
                ? h(
                    'div',
                    { className: 'dsh-mq-prov-desc', style: { padding: '8px 2px' } },
                    '暂无启用的订阅额度源。请前往「设置 → 模型」底部启用对应渠道或填写凭据。',
                  )
                : (snap.sources || []).map((src) => {
                    const srcRefreshing = refreshingSet.has(src.sourceId);
                    const visibleItems = (src.items || []).filter((it) => !hiddenSet.has(it.id));

                    if (visibleItems.length === 0) {
                      return h(
                        'div',
                        { key: src.sourceId, className: 'dsh-mq-group' },
                        h(
                          'div',
                          { className: 'dsh-mq-group-head', style: { marginBottom: src.message ? '4px' : 0 } },
                          h(
                            'div',
                            { className: 'dsh-mq-group-title' },
                            h('span', null, src.label || src.sourceId),
                            srcRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-mq-icon-btn',
                              title: '刷新此渠道',
                              disabled: srcRefreshing,
                              onClick: () => store.refresh([src.sourceId], true).catch(() => {}),
                            },
                            RefreshIcon(React, srcRefreshing),
                          ),
                        ),
                        h(
                          'div',
                          { className: src.status === 'error' ? 'dsh-mq-error-text' : 'dsh-mq-prov-desc' },
                          src.message || (src.status === 'loading' ? '正在查询额度…' : '暂无可用额度数据'),
                        ),
                      );
                    }

                    return visibleItems.map((item) =>
                      h(
                        'div',
                        { key: item.id, className: 'dsh-mq-group' },
                        h(
                          'div',
                          { className: 'dsh-mq-group-head' },
                          h(
                            'div',
                            { className: 'dsh-mq-group-title' },
                            h('span', null, item.groupLabel || item.shortLabel),
                            item.plan ? h('span', { className: 'dsh-mq-pill' }, item.plan) : null,
                            srcRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-mq-icon-btn',
                              title: '刷新此渠道',
                              disabled: srcRefreshing,
                              onClick: () => store.refresh([src.sourceId], true).catch(() => {}),
                            },
                            RefreshIcon(React, srcRefreshing),
                          ),
                        ),
                        item.message
                          ? h('div', { className: 'dsh-mq-error-text', style: { marginBottom: '6px' } }, item.message)
                          : null,
                        h(
                          'div',
                          { className: 'dsh-mq-win-list' },
                          (item.windows || []).map((win) => {
                            const pct = displayPct(win, displayMode);
                            const tone = toneOfWindow(win);
                            const countdown = formatCountdownClient(win.resetsAt, nowMs);
                            const fillWidth =
                              pct !== null
                                ? `${displayMode === 'used' ? win.usedPercent : win.remainingPercent ?? 100 - win.usedPercent}%`
                                : null;

                            return h(
                              'div',
                              { key: win.id, className: 'dsh-mq-win-row' },
                              h(
                                'div',
                                { className: 'dsh-mq-win-top' },
                                h('span', { className: 'dsh-mq-win-label' }, win.label || win.id),
                                h(
                                  'span',
                                  { className: 'dsh-mq-win-meta' },
                                  countdown ? h('span', { className: 'dsh-mq-win-reset' }, countdown) : null,
                                  h(
                                    'span',
                                    {
                                      className: `dsh-mq-win-pct ${
                                        tone === 'danger'
                                          ? 'dsh-mq-val-danger'
                                          : tone === 'warn'
                                            ? 'dsh-mq-val-warn'
                                            : ''
                                      }`,
                                    },
                                    pct !== null
                                      ? win.text
                                        ? `${pct}% (${win.text})`
                                        : `${pct}%`
                                      : win.text || '—',
                                  ),
                                ),
                              ),
                              fillWidth !== null
                                ? h(
                                    'div',
                                    { className: 'dsh-mq-bar-track' },
                                    h('div', {
                                      className: 'dsh-mq-bar-fill',
                                      'data-tone': tone,
                                      style: { width: fillWidth },
                                    }),
                                  )
                                : null,
                            );
                          }),
                        ),
                      ),
                    );
                  }),
            ),

            // Footer
            h(
              'div',
              { className: 'dsh-mq-pop-foot' },
              h(
                'label',
                { className: 'dsh-mq-toggle', style: { fontSize: '11.5px' } },
                h('input', {
                  type: 'checkbox',
                  checked: snap.config?.autoRefreshOnTurnEnd !== false,
                  onChange: (e) =>
                    store.updateConfig({ autoRefreshOnTurnEnd: e.target.checked }).catch(() => {}),
                }),
                h('span', null, '会话完成后自动刷新所用模型额度'),
              ),
              h('span', null, '可在「设置 → 模型」管理渠道'),
            ),
          ),
          document.body,
        )
      : null;

    return h(
      React.Fragment,
      null,
      h(
        'div',
        { ref: barRef, className: 'dsh-mq-bar', 'data-testid': 'dsh-model-quota-bar' },
        h(
          'div',
          { className: 'dsh-mq-chips' },
          chips.length === 0
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mq-chip',
                  'data-active': open ? 'true' : 'false',
                  onClick: () => setOpen((v) => !v),
                },
                h('span', { className: 'dsh-mq-chip-name' }, '模型额度'),
                h(
                  'span',
                  { className: 'dsh-mq-chip-sub' },
                  snap.status === 'loading' ? '加载中…' : '点击查看 / 前往设置启用',
                ),
              )
            : chips.map((entry, idx) => {
                if (entry.kind === 'status') {
                  return h(
                    React.Fragment,
                    { key: `st:${entry.sourceId}` },
                    idx > 0 ? h('span', { className: 'dsh-mq-sep' }) : null,
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mq-chip',
                        'data-active': open ? 'true' : 'false',
                        title: entry.message || entry.label,
                        onClick: () => setOpen((v) => !v),
                      },
                      entry.isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                      h('span', { className: 'dsh-mq-chip-name' }, entry.label),
                      h(
                        'span',
                        { className: entry.status === 'error' ? 'dsh-mq-val-danger' : 'dsh-mq-chip-sub' },
                        entry.status === 'loading' ? '…' : '异常',
                      ),
                    ),
                  );
                }

                const { item, isRefreshing } = entry;
                const primary = item.windows?.[0];
                const secondary = item.windows?.[1];
                const pPct = displayPct(primary, displayMode);
                const sPct = displayPct(secondary, displayMode);
                const tone = toneOfWindow(primary);
                const fillWidth =
                  pPct !== null
                    ? `${displayMode === 'used' ? primary.usedPercent : primary.remainingPercent ?? 100 - primary.usedPercent}%`
                    : null;

                return h(
                  React.Fragment,
                  { key: item.id },
                  idx > 0 ? h('span', { className: 'dsh-mq-sep' }) : null,
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-mq-chip',
                      'data-active': open ? 'true' : 'false',
                      title: `${item.groupLabel || item.shortLabel}（点击展开详情）`,
                      onClick: () => setOpen((v) => !v),
                    },
                    isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                    h('span', { className: 'dsh-mq-chip-name' }, item.shortLabel),
                    fillWidth !== null
                      ? h(
                          'span',
                          { className: 'dsh-mq-microbar' },
                          h('span', {
                            className: 'dsh-mq-microbar-fill',
                            'data-tone': tone,
                            style: { width: fillWidth },
                          }),
                        )
                      : null,
                    h(
                      'span',
                      {
                        className: `dsh-mq-chip-val ${
                          tone === 'danger' ? 'dsh-mq-val-danger' : tone === 'warn' ? 'dsh-mq-val-warn' : ''
                        }`,
                      },
                      pPct !== null ? `${pPct}%` : primary?.text || '—',
                    ),
                    sPct !== null
                      ? h('span', { className: 'dsh-mq-chip-sub' }, `${secondary.label} ${sPct}%`)
                      : null,
                  ),
                );
              }),
        ),
        h(
          'div',
          { className: 'dsh-mq-bar-right' },
          latestFetchedAt > 0
            ? h('span', { className: 'dsh-mq-updated' }, formatRelativeTime(latestFetchedAt, nowMs))
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '立即刷新全部订阅额度',
              disabled: anyRefreshing,
              onClick: () => store.refresh(undefined, true).catch(() => {}),
            },
            RefreshIcon(React, anyRefreshing),
          ),
        ),
      ),
      popover,
    );
  };
}
