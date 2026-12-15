/**
 * Three switchable always-visible UI placements for "模型余量":
 *   1. `corner`  — Bottom-right collapsible overview card (`shell.overlay`)
 *   2. `sidebar` — Left sidebar footer collapsible card (`sidebar.footer.action`)
 *   3. `bottom`  — Horizontally scrollable bottom status bar with per-window numbered rings + countdown (`shell.bottom`)
 *
 * All 3 placements share consistent controls (placement, 余/用, 刷新, and 1-click jump to "设置 → 模型余量").
 */

import {
  displayPct,
  formatCountdownClient,
  formatRelativeTime,
  healthLevelOfWindow,
  selectVisibleEntries,
  shortWindowTag,
} from './api.js';
import {
  ChevronIcon,
  GearIcon,
  QuotaNavIcon,
  RefreshIcon,
  renderQuotaItemCard,
  RingGauge,
} from './rings.js';

const PLACEMENT_OPTIONS = [
  { id: 'corner', label: '右下角' },
  { id: 'sidebar', label: '侧栏' },
  { id: 'bottom', label: '底栏' },
];

function useNowTick(intervalMs, React) {
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return nowMs;
}

function renderPlacementBar(React, currentPlacement, store) {
  const h = React.createElement;
  return h(
    'div',
    { className: 'dsh-mq-seg', role: 'group', 'aria-label': '展示位置' },
    PLACEMENT_OPTIONS.map((opt) =>
      h(
        'button',
        {
          key: opt.id,
          type: 'button',
          className: 'dsh-mq-seg-btn',
          'data-active': currentPlacement === opt.id ? 'true' : 'false',
          onClick: (e) => {
            e.stopPropagation();
            store.updateConfig({ placement: opt.id }).catch(() => {});
          },
        },
        opt.label,
      ),
    ),
  );
}

function renderOverviewBody(React, { items, statusEntries, displayMode, nowMs, compact, store }) {
  const h = React.createElement;
  if (items.length === 0 && statusEntries.length === 0) {
    return h(
      'div',
      { className: 'dsh-mq-prov-desc', style: { padding: '6px 2px' } },
      '暂无展示项。可点击上方齿轮进入「设置 → 模型余量」勾选渠道。',
    );
  }
  return h(
    React.Fragment,
    null,
    items.map((entry) =>
      renderQuotaItemCard(React, {
        entry,
        displayMode,
        nowMs,
        compact,
        onRefreshSource: (sid) => store.refresh([sid], true).catch(() => {}),
      }),
    ),
    statusEntries.map((st) =>
      h(
        'div',
        { key: `st:${st.sourceId}`, className: compact ? 'dsh-mq-item dsh-mq-item-compact' : 'dsh-mq-item' },
        h(
          'div',
          { className: 'dsh-mq-item-head', style: { marginBottom: st.message ? '4px' : 0 } },
          h(
            'div',
            { className: 'dsh-mq-item-title' },
            h('span', null, st.label),
            st.sourceBadge ? h('span', { className: 'dsh-mq-pill' }, st.sourceBadge) : null,
            st.isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '刷新',
              disabled: st.isRefreshing,
              onClick: () => store.refresh([st.sourceId], true).catch(() => {}),
            },
            RefreshIcon(React, st.isRefreshing, 12),
          ),
        ),
        h(
          'div',
          { className: st.status === 'error' ? 'dsh-mq-error-text' : 'dsh-mq-prov-desc' },
          st.message || (st.status === 'loading' ? '查询中…' : '暂无数据'),
        ),
      ),
    ),
  );
}

/**
 * 1. Bottom-Right Collapsible Overview Card (`placement === 'corner'`).
 */
export function createCornerWidgetComponent(React, store) {
  const h = React.createElement;

  return function CornerQuotaWidget() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const nowMs = useNowTick(30_000, React);

    React.useEffect(() => {
      if (snap.status === 'idle') store.load(false).catch(() => {});
    }, []);

    if ((snap.config?.placement || 'corner') !== 'corner') return null;

    const collapsed = Boolean(snap.config?.cornerCollapsed);
    const displayMode = snap.config?.displayMode === 'used' ? 'used' : 'remaining';
    const anyRefreshing = (snap.refreshingIds || []).length > 0;
    const { items, statusEntries, latestFetchedAt } = selectVisibleEntries(snap);

    if (collapsed) {
      const previewRings = items
        .slice(0, 4)
        .map((entry) => {
          const win = entry.item.windows?.find((w) => displayPct(w, displayMode) !== null);
          if (!win) return null;
          return RingGauge(React, {
            percent: displayPct(win, displayMode),
            level: healthLevelOfWindow(win),
            size: 14,
            strokeWidth: 2.2,
            showNumber: false,
            title: `${entry.displayShortName} ${displayPct(win, displayMode)}%`,
          });
        })
        .filter(Boolean);

      return h(
        'div',
        { className: 'dsh-mq-corner-wrap', 'data-testid': 'dsh-model-quota-corner' },
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mq-corner-pill',
            title: '展开模型余量总览',
            onClick: () => store.updateConfig({ cornerCollapsed: false }).catch(() => {}),
          },
          anyRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
          h('span', { style: { fontWeight: 600 } }, '模型余量'),
          previewRings.length > 0
            ? h('span', { className: 'dsh-mq-corner-pill-rings' }, ...previewRings)
            : null,
          ChevronIcon(React, 'up', 12),
        ),
      );
    }

    return h(
      'div',
      { className: 'dsh-mq-corner-wrap', 'data-testid': 'dsh-model-quota-corner' },
      h(
        'div',
        { className: 'dsh-mq-corner-card', role: 'region', 'aria-label': '模型余量总览' },
        h(
          'div',
          { className: 'dsh-mq-card-topbar' },
          h(
            'div',
            { className: 'dsh-mq-card-topbar-title' },
            h('span', null, '模型余量'),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mq-icon-btn',
                title: '打开模型余量设置',
                onClick: () => store.openSettings(),
              },
              GearIcon(React, 12.5),
            ),
            anyRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
          ),
          h(
            'div',
            { className: 'dsh-mq-card-topbar-actions' },
            h(
              'div',
              { className: 'dsh-mq-seg' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mq-seg-btn',
                  'data-active': displayMode === 'remaining' ? 'true' : 'false',
                  onClick: () => store.updateConfig({ displayMode: 'remaining' }).catch(() => {}),
                },
                '余',
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mq-seg-btn',
                  'data-active': displayMode === 'used' ? 'true' : 'false',
                  onClick: () => store.updateConfig({ displayMode: 'used' }).catch(() => {}),
                },
                '用',
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mq-text-btn',
                disabled: anyRefreshing,
                onClick: () => store.refresh(undefined, true).catch(() => {}),
              },
              RefreshIcon(React, anyRefreshing, 12),
              h('span', null, '刷新'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mq-icon-btn',
                title: '收起',
                onClick: () => store.updateConfig({ cornerCollapsed: true }).catch(() => {}),
              },
              ChevronIcon(React, 'down', 13),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dsh-mq-card-scroll' },
          renderOverviewBody(React, { items, statusEntries, displayMode, nowMs, compact: false, store }),
        ),
        h(
          'div',
          { className: 'dsh-mq-card-foot' },
          renderPlacementBar(React, 'corner', store),
          h('span', null, latestFetchedAt ? formatRelativeTime(latestFetchedAt, nowMs) : ''),
        ),
      ),
    );
  };
}

/**
 * 2. Left Sidebar Footer Collapsible Card (`placement === 'sidebar'`).
 */
export function createSidebarWidgetComponent(React, ReactDOM, store) {
  const h = React.createElement;

  return function SidebarQuotaWidget({ wide = true } = {}) {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const nowMs = useNowTick(30_000, React);
    const [popoverOpen, setPopoverOpen] = React.useState(false);

    React.useEffect(() => {
      if (snap.status === 'idle') store.load(false).catch(() => {});
    }, []);

    if (snap.config?.placement !== 'sidebar') return null;

    const collapsed = Boolean(snap.config?.sidebarCollapsed);
    const displayMode = snap.config?.displayMode === 'used' ? 'used' : 'remaining';
    const anyRefreshing = (snap.refreshingIds || []).length > 0;
    const { items, statusEntries, latestFetchedAt } = selectVisibleEntries(snap);

    if (!wide) {
      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-mq-sb-collapsed-btn',
            title: '模型余量',
            onClick: () => setPopoverOpen((v) => !v),
          },
          QuotaNavIcon(React, 17),
        ),
        popoverOpen
          ? ReactDOM.createPortal(
              h(
                'div',
                { className: 'dsh-mq-popover', style: { left: '56px', bottom: '16px' } },
                h(
                  'div',
                  { className: 'dsh-mq-card-topbar' },
                  h(
                    'div',
                    { className: 'dsh-mq-card-topbar-title' },
                    h('span', null, '模型余量'),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mq-icon-btn',
                        title: '打开模型余量设置',
                        onClick: () => {
                          setPopoverOpen(false);
                          store.openSettings();
                        },
                      },
                      GearIcon(React, 12.5),
                    ),
                  ),
                  h(
                    'div',
                    { className: 'dsh-mq-card-topbar-actions' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mq-text-btn',
                        disabled: anyRefreshing,
                        onClick: () => store.refresh(undefined, true).catch(() => {}),
                      },
                      RefreshIcon(React, anyRefreshing, 12),
                      h('span', null, '刷新'),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-mq-icon-btn',
                        title: '关闭',
                        onClick: () => setPopoverOpen(false),
                      },
                      '×',
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: 'dsh-mq-card-scroll' },
                  renderOverviewBody(React, { items, statusEntries, displayMode, nowMs, compact: true, store }),
                ),
              ),
              document.body,
            )
          : null,
      );
    }

    return h(
      'div',
      { className: 'dsh-mq-sb-card', 'data-testid': 'dsh-model-quota-sidebar' },
      h(
        'div',
        {
          className: 'dsh-mq-sb-head',
          onClick: () => store.updateConfig({ sidebarCollapsed: !collapsed }).catch(() => {}),
        },
        h(
          'div',
          { className: 'dsh-mq-card-topbar-title', style: { fontSize: '12px', gap: '4px' } },
          h('span', null, '模型余量'),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '打开模型余量设置',
              onClick: (e) => {
                e.stopPropagation();
                store.openSettings();
              },
            },
            GearIcon(React, 12),
          ),
          anyRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
          collapsed && latestFetchedAt
            ? h('span', { className: 'dsh-mq-prov-desc', style: { margin: 0 } }, formatRelativeTime(latestFetchedAt, nowMs))
            : null,
        ),
        h(
          'div',
          { className: 'dsh-mq-card-topbar-actions' },
          !collapsed
            ? h(
                'div',
                {
                  className: 'dsh-mq-seg',
                  onClick: (e) => e.stopPropagation(),
                },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mq-seg-btn',
                    'data-active': displayMode === 'remaining' ? 'true' : 'false',
                    onClick: () => store.updateConfig({ displayMode: 'remaining' }).catch(() => {}),
                  },
                  '余',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mq-seg-btn',
                    'data-active': displayMode === 'used' ? 'true' : 'false',
                    onClick: () => store.updateConfig({ displayMode: 'used' }).catch(() => {}),
                  },
                  '用',
                ),
              )
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '刷新',
              disabled: anyRefreshing,
              onClick: (e) => {
                e.stopPropagation();
                store.refresh(undefined, true).catch(() => {});
              },
            },
            RefreshIcon(React, anyRefreshing, 12),
          ),
          ChevronIcon(React, collapsed ? 'up' : 'down', 12),
        ),
      ),
      !collapsed
        ? h(
            React.Fragment,
            null,
            h(
              'div',
              { className: 'dsh-mq-sb-body' },
              renderOverviewBody(React, { items, statusEntries, displayMode, nowMs, compact: true, store }),
            ),
            h(
              'div',
              { className: 'dsh-mq-card-foot' },
              renderPlacementBar(React, 'sidebar', store),
              h('span', null, latestFetchedAt ? formatRelativeTime(latestFetchedAt, nowMs) : ''),
            ),
          )
        : null,
    );
  };
}

/**
 * 3. Horizontally Scrollable Bottom Status Bar (`placement === 'bottom'`).
 * - Ring shows pure integer inside; next to the ring shows window tag + reset countdown.
 * - Clicking a chip opens ONLY that model's single card directly above it.
 * - Gear menu has: 位置 + 显示 + "更多设置" button jumping to Settings -> 模型余量.
 */
export function createBottomBarComponent(React, ReactDOM, store) {
  const h = React.createElement;

  return function BottomQuotaBar() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const nowMs = useNowTick(30_000, React);
    const [selected, setSelected] = React.useState(null);
    const [menuOpen, setMenuOpen] = React.useState(false);
    const [scrollState, setScrollState] = React.useState({ left: false, right: false });
    const scrollerRef = React.useRef(null);
    const popoverRef = React.useRef(null);
    const menuRef = React.useRef(null);
    const barRef = React.useRef(null);

    React.useEffect(() => {
      if (snap.status === 'idle') store.load(false).catch(() => {});
    }, []);

    const placement = snap.config?.placement || 'corner';
    const { items, statusEntries, latestFetchedAt } = selectVisibleEntries(snap);

    const updateScrollHints = React.useCallback(() => {
      const el = scrollerRef.current;
      if (!el) return;
      const canLeft = el.scrollLeft > 2;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setScrollState((prev) =>
        prev.left === canLeft && prev.right === canRight ? prev : { left: canLeft, right: canRight },
      );
    }, []);

    React.useEffect(() => {
      if (placement !== 'bottom') return undefined;
      updateScrollHints();
      const el = scrollerRef.current;
      if (!el) return undefined;
      el.addEventListener('scroll', updateScrollHints, { passive: true });
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollHints) : null;
      ro?.observe(el);
      window.addEventListener('resize', updateScrollHints);
      return () => {
        el.removeEventListener('scroll', updateScrollHints);
        ro?.disconnect();
        window.removeEventListener('resize', updateScrollHints);
      };
    }, [placement, items.length, statusEntries.length, updateScrollHints]);

    React.useEffect(() => {
      if (!selected && !menuOpen) return undefined;
      const onPointerDown = (e) => {
        if (
          popoverRef.current?.contains(e.target) ||
          menuRef.current?.contains(e.target) ||
          barRef.current?.contains(e.target)
        ) {
          return;
        }
        setSelected(null);
        setMenuOpen(false);
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          setSelected(null);
          setMenuOpen(false);
        }
      };
      window.addEventListener('mousedown', onPointerDown, true);
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.removeEventListener('mousedown', onPointerDown, true);
        window.removeEventListener('keydown', onKeyDown);
      };
    }, [selected, menuOpen]);

    if (placement !== 'bottom') return null;

    const displayMode = snap.config?.displayMode === 'used' ? 'used' : 'remaining';
    const anyRefreshing = (snap.refreshingIds || []).length > 0;

    function handleWheel(e) {
      const el = scrollerRef.current;
      if (!el) return;
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    }

    function scrollByDir(dir) {
      const el = scrollerRef.current;
      if (!el) return;
      el.scrollBy({ left: dir * 220, behavior: 'smooth' });
    }

    function toggleChip(key, event) {
      setMenuOpen(false);
      if (selected?.key === key) {
        setSelected(null);
        return;
      }
      const rect = event.currentTarget?.getBoundingClientRect?.();
      const rawLeft = rect ? rect.left : 12;
      const maxLeft = Math.max(10, (window.innerWidth || 800) - 340);
      setSelected({ key, anchorLeft: Math.max(10, Math.min(rawLeft, maxLeft)) });
    }

    // Single-model popover card (ONLY the clicked item)
    let singlePopover = null;
    if (selected) {
      const matchedItem = items.find((e) => e.item.id === selected.key);
      const matchedStatus = !matchedItem
        ? statusEntries.find((s) => `st:${s.sourceId}` === selected.key)
        : null;

      let cardNode = null;
      if (matchedItem) {
        cardNode = renderQuotaItemCard(React, {
          entry: matchedItem,
          displayMode,
          nowMs,
          compact: false,
          onRefreshSource: (sid) => store.refresh([sid], true).catch(() => {}),
        });
      } else if (matchedStatus) {
        cardNode = h(
          'div',
          { className: 'dsh-mq-item' },
          h(
            'div',
            { className: 'dsh-mq-item-head', style: { marginBottom: matchedStatus.message ? '4px' : 0 } },
            h(
              'div',
              { className: 'dsh-mq-item-title' },
              h('span', null, matchedStatus.label),
              matchedStatus.sourceBadge ? h('span', { className: 'dsh-mq-pill' }, matchedStatus.sourceBadge) : null,
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mq-icon-btn',
                title: '刷新',
                disabled: matchedStatus.isRefreshing,
                onClick: () => store.refresh([matchedStatus.sourceId], true).catch(() => {}),
              },
              RefreshIcon(React, matchedStatus.isRefreshing, 12),
            ),
          ),
          h(
            'div',
            { className: matchedStatus.status === 'error' ? 'dsh-mq-error-text' : 'dsh-mq-prov-desc' },
            matchedStatus.message || (matchedStatus.status === 'loading' ? '查询中…' : '暂无数据'),
          ),
        );
      }

      if (cardNode) {
        singlePopover = ReactDOM.createPortal(
          h(
            'div',
            {
              ref: popoverRef,
              className: 'dsh-mq-single-popover',
              style: { left: `${selected.anchorLeft}px` },
              role: 'dialog',
              'aria-label': '模型余量卡片',
            },
            cardNode,
          ),
          document.body,
        );
      }
    }

    // Consistent quick settings menu: 位置 + 显示 + 更多设置
    const settingsMenu = menuOpen
      ? ReactDOM.createPortal(
          h(
            'div',
            { ref: menuRef, className: 'dsh-mq-bar-menu', role: 'dialog', 'aria-label': '模型余量设置' },
            h(
              'div',
              { className: 'dsh-mq-bar-menu-row' },
              h('span', { className: 'dsh-mq-bar-menu-label' }, '位置'),
              renderPlacementBar(React, 'bottom', store),
            ),
            h(
              'div',
              { className: 'dsh-mq-bar-menu-row' },
              h('span', { className: 'dsh-mq-bar-menu-label' }, '显示'),
              h(
                'div',
                { className: 'dsh-mq-seg' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mq-seg-btn',
                    'data-active': displayMode === 'remaining' ? 'true' : 'false',
                    onClick: () => store.updateConfig({ displayMode: 'remaining' }).catch(() => {}),
                  },
                  '余',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-mq-seg-btn',
                    'data-active': displayMode === 'used' ? 'true' : 'false',
                    onClick: () => store.updateConfig({ displayMode: 'used' }).catch(() => {}),
                  },
                  '用',
                ),
              ),
            ),
            h('div', { className: 'dsh-mq-bar-menu-divider' }),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mq-bar-menu-more',
                onClick: () => {
                  setMenuOpen(false);
                  store.openSettings();
                },
              },
              GearIcon(React, 12),
              h('span', null, '更多设置'),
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
          { className: 'dsh-mq-bar-scroller-wrap' },
          scrollState.left
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mq-bar-scroll-btn',
                  title: '向左滚动',
                  onClick: () => scrollByDir(-1),
                },
                ChevronIcon(React, 'left', 12),
              )
            : null,
          h(
            'div',
            { ref: scrollerRef, className: 'dsh-mq-chips', onWheel: handleWheel },
            items.length === 0 && statusEntries.length === 0
              ? h(
                  'span',
                  { className: 'dsh-mq-chip', style: { cursor: 'default' } },
                  h('span', { className: 'dsh-mq-chip-name' }, '模型余量'),
                  h('span', { className: 'dsh-mq-chip-tag' }, snap.status === 'loading' ? '加载中…' : '暂无展示项'),
                )
              : [
                  ...items.map((entry, idx) =>
                    h(
                      React.Fragment,
                      { key: entry.item.id },
                      idx > 0 ? h('span', { className: 'dsh-mq-sep' }) : null,
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-mq-chip',
                          'data-active': selected?.key === entry.item.id ? 'true' : 'false',
                          title: `${entry.displayName} · ${entry.sourceBadge}（点击查看卡片）`,
                          onClick: (e) => toggleChip(entry.item.id, e),
                        },
                        entry.isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                        h('span', { className: 'dsh-mq-chip-name' }, entry.displayShortName),
                        ...(entry.item.windows || []).map((win) => {
                          const pct = displayPct(win, displayMode);
                          const level = healthLevelOfWindow(win);
                          const tag = shortWindowTag(win);
                          const cd = formatCountdownClient(win.resetsAt, nowMs);
                          if (pct === null) {
                            return h(
                              'span',
                              { key: win.id, className: 'dsh-mq-chip-win' },
                              h('span', { className: 'dsh-mq-chip-val' }, win.text || '—'),
                            );
                          }
                          return h(
                            'span',
                            { key: win.id, className: 'dsh-mq-chip-win' },
                            RingGauge(React, {
                              percent: pct,
                              level,
                              size: 20,
                              strokeWidth: 2.1,
                              showNumber: true,
                            }),
                            h('span', { className: 'dsh-mq-chip-tag' }, cd ? `${tag} ${cd}` : tag),
                          );
                        }),
                      ),
                    ),
                  ),
                  ...statusEntries.map((st, idx) =>
                    h(
                      React.Fragment,
                      { key: `st:${st.sourceId}` },
                      items.length > 0 || idx > 0 ? h('span', { className: 'dsh-mq-sep' }) : null,
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-mq-chip',
                          'data-active': selected?.key === `st:${st.sourceId}` ? 'true' : 'false',
                          onClick: (e) => toggleChip(`st:${st.sourceId}`, e),
                        },
                        st.isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                        h('span', { className: 'dsh-mq-chip-name' }, st.label),
                        h(
                          'span',
                          { className: st.status === 'error' ? 'dsh-mq-error-text' : 'dsh-mq-chip-tag' },
                          st.status === 'loading' ? '…' : '异常',
                        ),
                      ),
                    ),
                  ),
                ],
          ),
          scrollState.right
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-mq-bar-scroll-btn',
                  title: '向右滚动',
                  onClick: () => scrollByDir(1),
                },
                ChevronIcon(React, 'right', 12),
              )
            : null,
        ),
        h(
          'div',
          { className: 'dsh-mq-bar-right' },
          latestFetchedAt > 0
            ? h('span', { className: 'dsh-mq-bar-time' }, formatRelativeTime(latestFetchedAt, nowMs))
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '刷新',
              disabled: anyRefreshing,
              onClick: () => store.refresh(undefined, true).catch(() => {}),
            },
            RefreshIcon(React, anyRefreshing, 12),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '设置',
              'aria-expanded': menuOpen ? 'true' : 'false',
              onClick: () => {
                setSelected(null);
                setMenuOpen((v) => !v);
              },
            },
            GearIcon(React, 12.5),
          ),
        ),
      ),
      singlePopover,
      settingsMenu,
    );
  };
}
