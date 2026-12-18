/**
 * Three switchable always-visible UI placements for "模型额度":
 *   1. `corner`  — Bottom-right collapsible floating card (`shell.overlay`)
 *   2. `sidebar` — Left sidebar footer collapsible card (`sidebar.footer.action`)
 *   3. `bottom`  — Horizontally scrollable bottom status bar with per-window numbered rings + countdown (`shell.bottom`)
 *
 * All 3 placements share consistent controls:
 *   - Gear icon always opens "设置 → 模型额度" directly
 *   - Pure-icon refresh button across all headers
 *   - Consistent 剩余/已用 toggle with clear tooltips, placement switcher, and update time
 */

import {
  displayPct,
  displayWindowLabel,
  formatResetLabel,
  formatRelativeTime,
  healthLevelOfWindow,
  mostUrgentWindowOf,
  selectVisibleEntries,
  shortWindowTag,
} from './api.js';
import {
  ChevronIcon,
  CloseIcon,
  GearIcon,
  MoreIcon,
  QuotaNavIcon,
  RefreshIcon,
  renderQuotaItemCard,
  RingGauge,
  windowSubText,
} from './rings.js';

const PLACEMENT_OPTIONS = [
  { id: 'sidebar', label: '侧栏' },
  { id: 'bottom', label: '底栏' },
  { id: 'corner', label: '浮窗' },
];

function useNowTick(intervalMs, React, active = true) {
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!active) return undefined;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, active]);
  return nowMs;
}

function renderPlacementBar(React, currentPlacement, store) {
  const h = React.createElement;
  return h(
    'div',
    { className: 'dsh-q-seg', role: 'group', 'aria-label': '显示位置' },
    PLACEMENT_OPTIONS.map((opt) =>
      h(
        'button',
        {
          key: opt.id,
          type: 'button',
          className: 'dsh-q-seg-btn',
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

function renderDisplayModeToggle(React, displayMode, store, { stopProp = false } = {}) {
  const h = React.createElement;
  return h(
    'div',
    {
      className: 'dsh-q-seg',
      role: 'group',
      'aria-label': '显示方式',
      onClick: stopProp ? (e) => e.stopPropagation() : undefined,
    },
    h(
      'button',
      {
        type: 'button',
        className: 'dsh-q-seg-btn',
        title: '显示剩余比例',
        'aria-label': '显示剩余比例',
        'data-active': displayMode === 'remaining' ? 'true' : 'false',
        onClick: () => store.updateConfig({ displayMode: 'remaining' }).catch(() => {}),
      },
      '剩余',
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'dsh-q-seg-btn',
        title: '显示已用比例',
        'aria-label': '显示已用比例',
        'data-active': displayMode === 'used' ? 'true' : 'false',
        onClick: () => store.updateConfig({ displayMode: 'used' }).catch(() => {}),
      },
      '已用',
    ),
  );
}

function renderStatusCard(React, st, { compact, store }) {
  const h = React.createElement;
  const refreshTitle = `刷新数据源：${st.sourceBadge || st.label}`;
  return h(
    'div',
    { key: `st:${st.sourceId}`, className: compact ? 'dsh-q-item dsh-q-item-compact' : 'dsh-q-item' },
    h(
      'div',
      { className: 'dsh-q-item-head', style: { marginBottom: st.message ? '4px' : 0 } },
      h(
        'div',
        { className: 'dsh-q-item-title' },
        h('span', { className: 'dsh-q-item-name' }, st.label),
        st.showBadge && st.sourceBadge ? h('span', { className: 'dsh-q-pill' }, st.sourceBadge) : null,
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dsh-q-icon-btn',
          title: refreshTitle,
          disabled: st.isRefreshing,
          onClick: () => store.refresh([st.sourceId], true).catch(() => {}),
        },
        RefreshIcon(React, st.isRefreshing, 12),
      ),
    ),
    h(
      'div',
      { className: st.status === 'error' ? 'dsh-q-error-text' : 'dsh-q-prov-desc' },
      st.message || (st.status === 'loading' ? '查询中…' : '暂无数据'),
    ),
  );
}

function renderOverviewBody(
  React,
  { items, statusEntries, displayMode, showRatio, nowMs, compact, store },
) {
  const h = React.createElement;
  if (items.length === 0 && statusEntries.length === 0) {
    return h(
      'div',
      { className: 'dsh-q-prov-desc', style: { padding: '6px 2px' } },
      '暂无额度项。可点击上方齿轮进入「设置 → 模型额度」启用数据源。',
    );
  }
  return h(
    React.Fragment,
    null,
    items.map((entry) =>
      renderQuotaItemCard(React, {
        entry,
        displayMode,
        showRatio,
        nowMs,
        compact,
        onRefreshSource: (sid) => store.refresh([sid], true).catch(() => {}),
      }),
    ),
    statusEntries.map((st) => renderStatusCard(React, st, { compact, store })),
  );
}

/**
 * 1. Bottom-Right Collapsible Floating Card (`placement === 'corner'`).
 */
export function createCornerWidgetComponent(React, store) {
  const h = React.createElement;

  return function CornerQuotaWidget() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const placement = snap.config?.placement || 'corner';
    const nowMs = useNowTick(30_000, React, placement === 'corner');

    React.useEffect(() => {
      if (placement === 'corner' && snap.status === 'idle') store.load(false).catch(() => {});
    }, [placement]);

    if (placement !== 'corner') return null;

    const collapsed = Boolean(snap.config?.cornerCollapsed);
    const displayMode = snap.config?.displayMode === 'used' ? 'used' : 'remaining';
    const showRatio = snap.config?.showRatio === true;
    const anyRefreshing = (snap.refreshingIds || []).length > 0;
    const { items, statusEntries, latestFetchedAt } = selectVisibleEntries(snap);

    if (collapsed) {
      // Prioritize the most urgent (lowest remaining %) window per item, sorted by urgency
      const previewRings = items
        .map((entry, idx) => {
          const urgent = mostUrgentWindowOf(entry.item.windows);
          if (!urgent) return null;
          return { entry, win: urgent.win, remaining: urgent.remaining, idx };
        })
        .filter(Boolean)
        .sort((a, b) => (a.remaining !== b.remaining ? a.remaining - b.remaining : a.idx - b.idx))
        .slice(0, 4)
        .map(({ entry, win }) =>
          RingGauge(React, {
            percent: displayPct(win, displayMode),
            level: healthLevelOfWindow(win),
            size: 14,
            strokeWidth: 2.2,
            showNumber: false,
            title: `${entry.displayShortName} ${displayWindowLabel(win)} ${displayPct(win, displayMode)}%`,
          }),
        );

      return h(
        'div',
        { className: 'dsh-q-corner-wrap', 'data-testid': 'dsh-quota-corner' },
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-q-corner-pill',
            title: '展开模型额度',
            onClick: () => store.updateConfig({ cornerCollapsed: false }).catch(() => {}),
          },
          anyRefreshing ? h('span', { className: 'dsh-q-dot-live' }) : null,
          h('span', { style: { fontWeight: 600 } }, '模型额度'),
          previewRings.length > 0
            ? h('span', { className: 'dsh-q-corner-pill-rings' }, ...previewRings)
            : null,
          ChevronIcon(React, 'up', 12),
        ),
      );
    }

    return h(
      'div',
      { className: 'dsh-q-corner-wrap', 'data-testid': 'dsh-quota-corner' },
      h(
        'div',
        { className: 'dsh-q-corner-card', role: 'region', 'aria-label': '模型额度总览' },
        h(
          'div',
          { className: 'dsh-q-card-topbar' },
          h(
            'div',
            { className: 'dsh-q-card-topbar-title' },
            h('span', null, '模型额度'),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-q-icon-btn',
                title: '打开设置',
                onClick: () => store.openSettings(),
              },
              GearIcon(React, 12.5),
            ),
          ),
          h(
            'div',
            { className: 'dsh-q-card-topbar-actions' },
            renderDisplayModeToggle(React, displayMode, store),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-q-icon-btn',
                title: '刷新额度',
                disabled: anyRefreshing,
                onClick: () => store.refresh(undefined, true).catch(() => {}),
              },
              RefreshIcon(React, anyRefreshing, 12.5),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-q-icon-btn',
                title: '收起',
                onClick: () => store.updateConfig({ cornerCollapsed: true }).catch(() => {}),
              },
              ChevronIcon(React, 'down', 13),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dsh-q-card-scroll' },
          renderOverviewBody(
            React,
            { items, statusEntries, displayMode, showRatio, nowMs, compact: false, store },
          ),
        ),
        h(
          'div',
          { className: 'dsh-q-card-foot' },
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
    const placement = snap.config?.placement || 'corner';
    const nowMs = useNowTick(30_000, React, placement === 'sidebar');
    const [popoverOpen, setPopoverOpen] = React.useState(false);
    const triggerRef = React.useRef(null);
    const popoverRef = React.useRef(null);

    React.useEffect(() => {
      if (placement === 'sidebar' && snap.status === 'idle') store.load(false).catch(() => {});
    }, [placement]);

    React.useEffect(() => {
      if (!popoverOpen) return undefined;
      const onPointerDown = (e) => {
        if (popoverRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) {
          return;
        }
        setPopoverOpen(false);
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          setPopoverOpen(false);
        }
      };
      window.addEventListener('mousedown', onPointerDown, true);
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.removeEventListener('mousedown', onPointerDown, true);
        window.removeEventListener('keydown', onKeyDown);
      };
    }, [popoverOpen]);

    if (placement !== 'sidebar') return null;

    const collapsed = Boolean(snap.config?.sidebarCollapsed);
    const displayMode = snap.config?.displayMode === 'used' ? 'used' : 'remaining';
    const showRatio = snap.config?.showRatio === true;
    const anyRefreshing = (snap.refreshingIds || []).length > 0;
    const { items, statusEntries, latestFetchedAt } = selectVisibleEntries(snap);

    if (!wide) {
      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            ref: triggerRef,
            type: 'button',
            className: 'dsh-q-sb-collapsed-btn',
            title: '模型额度',
            'aria-expanded': popoverOpen ? 'true' : 'false',
            onClick: () => setPopoverOpen((v) => !v),
          },
          QuotaNavIcon(React, 17),
        ),
        popoverOpen
          ? ReactDOM.createPortal(
              h(
                'div',
                {
                  ref: popoverRef,
                  className: 'dsh-q-popover',
                  style: { left: '56px', bottom: '16px' },
                  role: 'dialog',
                  'aria-label': '模型额度总览',
                },
                h(
                  'div',
                  { className: 'dsh-q-card-topbar' },
                  h(
                    'div',
                    { className: 'dsh-q-card-topbar-title' },
                    h('span', null, '模型额度'),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-q-icon-btn',
                        title: '打开设置',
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
                    { className: 'dsh-q-card-topbar-actions' },
                    renderDisplayModeToggle(React, displayMode, store),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-q-icon-btn',
                        title: '刷新额度',
                        disabled: anyRefreshing,
                        onClick: () => store.refresh(undefined, true).catch(() => {}),
                      },
                      RefreshIcon(React, anyRefreshing, 12.5),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-q-icon-btn',
                        title: '关闭',
                        onClick: () => setPopoverOpen(false),
                      },
                      CloseIcon(React, 12),
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: 'dsh-q-card-scroll' },
                  renderOverviewBody(
                    React,
                    { items, statusEntries, displayMode, showRatio, nowMs, compact: true, store },
                  ),
                ),
                h(
                  'div',
                  { className: 'dsh-q-card-foot' },
                  renderPlacementBar(React, 'sidebar', store),
                  h('span', null, latestFetchedAt ? formatRelativeTime(latestFetchedAt, nowMs) : ''),
                ),
              ),
              document.body,
            )
          : null,
      );
    }

    return h(
      'div',
      { className: 'dsh-q-sb-card', 'data-testid': 'dsh-quota-sidebar' },
      h(
        'div',
        {
          className: 'dsh-q-sb-head',
          onClick: () => store.updateConfig({ sidebarCollapsed: !collapsed }).catch(() => {}),
        },
        h(
          'div',
          { className: 'dsh-q-card-topbar-title', style: { fontSize: '12px', gap: '4px' } },
          h('span', null, '模型额度'),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-q-icon-btn',
              title: '打开设置',
              onClick: (e) => {
                e.stopPropagation();
                store.openSettings();
              },
            },
            GearIcon(React, 12),
          ),
          collapsed && latestFetchedAt
            ? h('span', { className: 'dsh-q-prov-desc', style: { margin: 0 } }, formatRelativeTime(latestFetchedAt, nowMs))
            : null,
        ),
        h(
          'div',
          { className: 'dsh-q-card-topbar-actions' },
          !collapsed ? renderDisplayModeToggle(React, displayMode, store, { stopProp: true }) : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-q-icon-btn',
              title: '刷新额度',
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
              { className: 'dsh-q-sb-body' },
              renderOverviewBody(
                React,
                { items, statusEntries, displayMode, showRatio, nowMs, compact: true, store },
              ),
            ),
            h(
              'div',
              { className: 'dsh-q-card-foot' },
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
 * - 22px crisp rings with pure integer inside + single-line styled window tag & reset countdown
 * - Clicking a chip opens ONLY that item's detail card directly above it (clamped within viewport)
 * - `⋯` icon opens quick options (显示位置 / 显示方式); Gear icon opens "设置 → 模型额度" directly
 */
export function createBottomBarComponent(React, ReactDOM, store) {
  const h = React.createElement;

  return function BottomQuotaBar() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const placement = snap.config?.placement || 'corner';
    const nowMs = useNowTick(30_000, React, placement === 'bottom');
    const [selected, setSelected] = React.useState(null);
    const [menuOpen, setMenuOpen] = React.useState(false);
    const [scrollState, setScrollState] = React.useState({ left: false, right: false });
    const scrollerRef = React.useRef(null);
    const popoverRef = React.useRef(null);
    const menuRef = React.useRef(null);
    const barRef = React.useRef(null);

    React.useEffect(() => {
      if (placement === 'bottom' && snap.status === 'idle') store.load(false).catch(() => {});
    }, [placement]);

    const { items, statusEntries, latestFetchedAt } =
      placement === 'bottom'
        ? selectVisibleEntries(snap)
        : { items: [], statusEntries: [], latestFetchedAt: 0 };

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

    // Clamp single-item popover strictly within the viewport right edge after mount.
    React.useLayoutEffect(() => {
      if (!selected || !popoverRef.current) return;
      const rect = popoverRef.current.getBoundingClientRect();
      const vw = window.innerWidth || 800;
      const maxLeft = Math.max(10, vw - rect.width - 10);
      if (selected.anchorLeft > maxLeft) {
        setSelected((prev) => (prev && prev.key === selected.key ? { ...prev, anchorLeft: maxLeft } : prev));
      }
    }, [selected]);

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
    const showRatio = snap.config?.showRatio === true;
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
      const vw = window.innerWidth || 800;
      const maxLeft = Math.max(10, vw - Math.min(380, vw - 20) - 10);
      setSelected({ key, anchorLeft: Math.max(10, Math.min(rawLeft, maxLeft)) });
    }

    // Single-item popover card (ONLY the clicked item)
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
          showRatio,
          nowMs,
          compact: false,
          onRefreshSource: (sid) => store.refresh([sid], true).catch(() => {}),
        });
      } else if (matchedStatus) {
        cardNode = renderStatusCard(React, matchedStatus, { compact: false, store });
      }

      if (cardNode) {
        singlePopover = ReactDOM.createPortal(
          h(
            'div',
            {
              ref: popoverRef,
              className: 'dsh-q-single-popover',
              style: { left: `${selected.anchorLeft}px` },
              role: 'dialog',
              'aria-label': '模型额度详情',
            },
            cardNode,
          ),
          document.body,
        );
      }
    }

    // Quick options menu (triggered by `⋯` icon): 显示位置 + 显示方式
    const quickMenu = menuOpen
      ? ReactDOM.createPortal(
          h(
            'div',
            { ref: menuRef, className: 'dsh-q-bar-menu', role: 'dialog', 'aria-label': '显示选项' },
            h(
              'div',
              { className: 'dsh-q-bar-menu-row' },
              h('span', { className: 'dsh-q-bar-menu-label' }, '显示位置'),
              renderPlacementBar(React, 'bottom', store),
            ),
            h(
              'div',
              { className: 'dsh-q-bar-menu-row' },
              h('span', { className: 'dsh-q-bar-menu-label' }, '显示方式'),
              renderDisplayModeToggle(React, displayMode, store),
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
        { ref: barRef, className: 'dsh-q-bar', 'data-testid': 'dsh-quota-bar' },
        h(
          'div',
          { className: 'dsh-q-bar-scroller-wrap' },
          scrollState.left
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-q-bar-scroll-btn',
                  title: '向左滚动',
                  onClick: () => scrollByDir(-1),
                },
                ChevronIcon(React, 'left', 12),
              )
            : null,
          h(
            'div',
            { ref: scrollerRef, className: 'dsh-q-chips', onWheel: handleWheel },
            items.length === 0 && statusEntries.length === 0
              ? h(
                  'span',
                  { className: 'dsh-q-chip', style: { cursor: 'default' } },
                  h('span', { className: 'dsh-q-chip-name' }, '模型额度'),
                  h('span', { className: 'dsh-q-chip-tag' }, snap.status === 'loading' ? '加载中…' : '暂无额度项'),
                )
              : [
                  ...items.map((entry, idx) => {
                    const chipTitle = `${entry.displayName}${
                      entry.showBadge && entry.sourceBadge ? ` · ${entry.sourceBadge}` : ''
                    }（点击查看详情）${entry.isStale ? ' · 刷新失败，显示上次数据' : ''}`;
                    return h(
                      React.Fragment,
                      { key: entry.item.id },
                      idx > 0 ? h('span', { className: 'dsh-q-sep' }) : null,
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-q-chip',
                          'data-active': selected?.key === entry.item.id ? 'true' : 'false',
                          title: chipTitle,
                          onClick: (e) => toggleChip(entry.item.id, e),
                        },
                        entry.isRefreshing ? h('span', { className: 'dsh-q-dot-live' }) : null,
                        h('span', { className: 'dsh-q-chip-name' }, entry.displayShortName),
                        entry.isStale ? h('span', { className: 'dsh-q-error-text' }, '刷新失败') : null,
                        ...(entry.item.windows || []).map((win) => {
                          const pct = displayPct(win, displayMode);
                          const level = healthLevelOfWindow(win);
                          const tag = shortWindowTag(win);
                          const subText = windowSubText(win, nowMs, showRatio);
                          const resetLabel = formatResetLabel(win.resetsAt, nowMs);
                          if (pct === null) {
                            const showTextTag =
                              Boolean(tag) &&
                              ((entry.item.windows || []).length > 1 || tag !== '余额');
                            return h(
                              'span',
                              { key: win.id, className: 'dsh-q-chip-win' },
                              h(
                                'span',
                                { className: 'dsh-q-chip-win-meta' },
                                showTextTag ? h('span', { className: 'dsh-q-chip-win-tag' }, tag) : null,
                                h('span', { className: 'dsh-q-chip-val' }, win.text || '—'),
                                // Text windows always show their value above, so only the countdown goes here.
                                resetLabel
                                  ? h('span', { className: 'dsh-q-chip-win-reset' }, resetLabel)
                                  : null,
                              ),
                            );
                          }
                          return h(
                            'span',
                            { key: win.id, className: 'dsh-q-chip-win' },
                            RingGauge(React, {
                              percent: pct,
                              level,
                              size: 22,
                              strokeWidth: 2.0,
                              showNumber: true,
                            }),
                            h(
                              'span',
                              { className: 'dsh-q-chip-win-meta' },
                              h('span', { className: 'dsh-q-chip-win-tag' }, tag),
                              subText
                                ? h('span', { className: 'dsh-q-chip-win-reset' }, subText)
                                : null,
                            ),
                          );
                        }),
                      ),
                    );
                  }),
                  ...statusEntries.map((st, idx) =>
                    h(
                      React.Fragment,
                      { key: `st:${st.sourceId}` },
                      items.length > 0 || idx > 0 ? h('span', { className: 'dsh-q-sep' }) : null,
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-q-chip',
                          'data-active': selected?.key === `st:${st.sourceId}` ? 'true' : 'false',
                          onClick: (e) => toggleChip(`st:${st.sourceId}`, e),
                        },
                        st.isRefreshing ? h('span', { className: 'dsh-q-dot-live' }) : null,
                        h('span', { className: 'dsh-q-chip-name' }, st.label),
                        h(
                          'span',
                          { className: st.status === 'error' ? 'dsh-q-error-text' : 'dsh-q-chip-tag' },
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
                  className: 'dsh-q-bar-scroll-btn',
                  title: '向右滚动',
                  onClick: () => scrollByDir(1),
                },
                ChevronIcon(React, 'right', 12),
              )
            : null,
        ),
        h(
          'div',
          { className: 'dsh-q-bar-right' },
          latestFetchedAt > 0
            ? h('span', { className: 'dsh-q-bar-time' }, formatRelativeTime(latestFetchedAt, nowMs))
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-q-icon-btn',
              title: '刷新额度',
              disabled: anyRefreshing,
              onClick: () => store.refresh(undefined, true).catch(() => {}),
            },
            RefreshIcon(React, anyRefreshing, 12),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-q-icon-btn',
              title: '显示选项',
              'aria-expanded': menuOpen ? 'true' : 'false',
              onClick: () => {
                setSelected(null);
                setMenuOpen((v) => !v);
              },
            },
            MoreIcon(React, 13),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-q-icon-btn',
              title: '打开设置',
              onClick: () => {
                setSelected(null);
                setMenuOpen(false);
                store.openSettings();
              },
            },
            GearIcon(React, 12.5),
          ),
        ),
      ),
      singlePopover,
      quickMenu,
    );
  };
}
