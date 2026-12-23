/**
 * Standalone Settings Page (`settings.section`, id: 'quota', label: '模型额度').
 *
 * Sections:
 *   1. 常规（显示位置、显示方式、会话完成后刷新、定时刷新）
 *   2. 额度项（默认仅显示已勾选、支持展开全部、刷新额度、单项刷新、名称旁内联编辑别名、排序与窗口预览）
 *   3. 数据源（已启用/已配置置顶，默认仅显示已启用，展示凭据变量名/来源而非脱敏值）
 */

import {
  describeCredentialBadge,
  displayNameOfItem,
  mergeItemOrderPreservingMissing,
  shouldShowSourceBadge,
  sourceBadgeOf,
  windowKeyOf,
} from './api.js';
import {
  localizeHostMessage,
  localizeItemLabel,
  localizeProviderLabel,
  localizeProviderMeta,
  t,
  useLocale,
} from './i18n.js';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronIcon,
  CloseIcon,
  EditIcon,
  RefreshIcon,
  renderWindowChips,
} from './rings.js';

export const INTERVAL_OPTIONS = [
  { value: '0', label: '关闭', key: 'intervalOff' },
  { value: '1', label: '每 1 分钟', key: 'interval1m' },
  { value: '5', label: '每 5 分钟', key: 'interval5m' },
  { value: '15', label: '每 15 分钟', key: 'interval15m' },
  { value: '60', label: '每 1 小时', key: 'interval1h' },
  { value: '360', label: '每 6 小时', key: 'interval6h' },
  { value: '1440', label: '每 1 天', key: 'interval1d' },
];

export function getIntervalOptions() {
  return INTERVAL_OPTIONS.map((opt) => ({ value: opt.value, label: t(opt.key) }));
}

export function normalizeIntervalOption(minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n <= 2) return '1';
  if (n <= 10) return '5';
  if (n <= 30) return '15';
  if (n <= 180) return '60';
  if (n <= 720) return '360';
  return '1440';
}

export function createSettingsPanelComponent(React, store) {
  const h = React.createElement;

  function PillSwitch({ checked, disabled, onChange, ariaLabel }) {
    return h(
      'label',
      { className: 'dsh-q-switch', 'aria-label': ariaLabel },
      h('input', {
        type: 'checkbox',
        checked: Boolean(checked),
        disabled: Boolean(disabled),
        onChange: (e) => onChange(e.target.checked),
      }),
      h('span', { className: 'dsh-q-switch-track' }),
      h('span', { className: 'dsh-q-switch-thumb' }),
    );
  }

  return function QuotaSettingsPage() {
    useLocale(React);
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const [showAllItems, setShowAllItems] = React.useState(false);
    const [showAllProviders, setShowAllProviders] = React.useState(false);
    const [editingId, setEditingId] = React.useState(null);
    const [secretInput, setSecretInput] = React.useState('');
    const [urlInput, setUrlInput] = React.useState('');
    const [editingAliasId, setEditingAliasId] = React.useState(null);
    const [aliasDraft, setAliasDraft] = React.useState('');
    const [nowMs, setNowMs] = React.useState(() => Date.now());

    React.useEffect(() => {
      store.load(false).catch(() => {});
      const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
      return () => window.clearInterval(id);
    }, []);

    const cfg = snap.config || {};
    const providers = (snap.providers || []).map((p) => localizeProviderMeta(p));
    const enabledCount = providers.filter((p) => p.enabled).length;
    const displayMode = cfg.displayMode === 'used' ? 'used' : 'remaining';
    const showRatio = cfg.showRatio === true;
    const anyRefreshing = (snap.refreshingIds || []).length > 0;

    // Sort providers: enabled first, then credential configured, then unconfigured (preserving catalog order)
    const sortedProviders = providers
      .map((p, idx) => ({ p, idx }))
      .sort((a, b) => {
        const rank = (prov) => (prov.enabled ? 0 : prov.credential?.configured ? 1 : 2);
        const ra = rank(a.p);
        const rb = rank(b.p);
        return ra !== rb ? ra - rb : a.idx - b.idx;
      })
      .map((x) => x.p);

    const visibleProviders = showAllProviders
      ? sortedProviders
      : sortedProviders.filter((p) => p.enabled);

    const hiddenItems = new Set(cfg.hiddenItemIds || []);
    const hiddenWindows = new Set(cfg.hiddenWindowKeys || []);
    const aliases = cfg.itemAliases || {};
    const refreshingSet = new Set(snap.refreshingIds || []);

    const rawItems = [];
    const emptySources = [];
    for (const src of snap.sources || []) {
      const sourceBadge = sourceBadgeOf(src.sourceId, src.label);
      if (Array.isArray(src.items) && src.items.length > 0) {
        for (const item of src.items) {
          rawItems.push({
            sourceId: src.sourceId,
            sourceBadge,
            item,
            isStale: src.stale === true,
            sourceMessage: localizeHostMessage(src.message || ''),
          });
        }
      } else {
        const label = localizeProviderLabel(src.sourceId, src.label);
        emptySources.push({
          sourceId: src.sourceId,
          label,
          sourceBadge,
          showBadge: shouldShowSourceBadge(src.sourceId, label, sourceBadge, false),
          status: src.status || 'loading',
          message: localizeHostMessage(src.message || ''),
          isRefreshing: refreshingSet.has(src.sourceId) || src.status === 'loading',
        });
      }
    }
    const orderIndex = new Map((cfg.itemOrder || []).map((id, i) => [id, i]));
    rawItems.sort((a, b) => {
      const ra = orderIndex.has(a.item.id) ? orderIndex.get(a.item.id) : Number.MAX_SAFE_INTEGER;
      const rb = orderIndex.has(b.item.id) ? orderIndex.get(b.item.id) : Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });

    const checkedItemsCount = rawItems.filter(({ item }) => !hiddenItems.has(item.id)).length;
    const canToggleItems = checkedItemsCount < rawItems.length;
    const itemToggleLabel = showAllItems
      ? checkedItemsCount > 0
        ? t('showCheckedOnly')
        : t('collapse')
      : t('showAll');
    const visibleItems = showAllItems
      ? rawItems
      : rawItems.filter(({ item }) => !hiddenItems.has(item.id));

    function toggleItemVisibility(itemId, visible) {
      const next = new Set(hiddenItems);
      if (visible) next.delete(itemId);
      else next.add(itemId);
      store.updateConfig({ hiddenItemIds: [...next] }).catch(() => {});
    }

    function toggleWindowVisibility(itemId, winId, visible) {
      const key = windowKeyOf(itemId, winId);
      const next = new Set(hiddenWindows);
      if (visible) next.delete(key);
      else next.add(key);
      store.updateConfig({ hiddenWindowKeys: [...next] }).catch(() => {});
    }

    function moveItem(visibleIdx, delta) {
      const targetVisIdx = visibleIdx + delta;
      if (targetVisIdx < 0 || targetVisIdx >= visibleItems.length) return;
      const fromId = visibleItems[visibleIdx].item.id;
      const toId = visibleItems[targetVisIdx].item.id;
      const ids = rawItems.map((x) => x.item.id);
      const fromRawIdx = ids.indexOf(fromId);
      const toRawIdx = ids.indexOf(toId);
      if (fromRawIdx < 0 || toRawIdx < 0) return;
      const [moved] = ids.splice(fromRawIdx, 1);
      ids.splice(toRawIdx, 0, moved);
      store.updateConfig({ itemOrder: mergeItemOrderPreservingMissing(cfg.itemOrder, ids) }).catch(() => {});
    }

    function startAliasEdit(itemId) {
      setEditingAliasId(itemId);
      setAliasDraft(String(aliases[itemId] ?? ''));
    }

    function cancelAliasEdit() {
      setEditingAliasId(null);
      setAliasDraft('');
    }

    function commitAlias(itemId) {
      if (editingAliasId !== itemId) return;
      const nextVal = String(aliasDraft ?? '').trim();
      const prevVal = String(aliases[itemId] ?? '').trim();
      setEditingAliasId(null);
      setAliasDraft('');
      if (nextVal === prevVal) return;
      store.updateConfig({ itemAliases: { [itemId]: nextVal } }).catch(() => {});
    }

    function openEdit(prov) {
      if (editingId === prov.id) {
        setEditingId(null);
        return;
      }
      setEditingId(prov.id);
      setSecretInput('');
      setUrlInput(prov.baseUrl || '');
    }

    async function handleSaveEdit(prov) {
      if (prov.hasBaseUrl && urlInput.trim() !== (prov.baseUrl || '')) {
        await store.updateConfig({
          providers: { [prov.id]: { enabled: true, baseUrl: urlInput.trim() } },
        });
      }
      if (secretInput.trim()) {
        await store.saveCredential(prov.id, secretInput.trim());
      }
      setSecretInput('');
      setEditingId(null);
    }

    const canToggleProviders = enabledCount < providers.length;
    const providerToggleLabel = showAllProviders
      ? enabledCount > 0
        ? t('showEnabledOnly')
        : t('collapse')
      : t('showAll');

    return h(
      'div',
      { className: 'dsh-q-page', 'aria-label': t('settingsAria') },

      // Page title outside cards (matches native DSH settings pages)
      h('h2', { className: 'dsh-q-page-title' }, t('pluginTitle')),

      snap.error ? h('div', { className: 'dsh-q-error-text' }, localizeHostMessage(snap.error)) : null,

      // Group 1: General display & refresh preferences
      h(
        'section',
        { className: 'dsh-q-group' },
        h('h3', { className: 'dsh-q-group-title' }, t('groupGeneral')),
        h(
          'div',
          { className: 'dsh-q-card' },
          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, t('placementLabel')),
              h('div', { className: 'dsh-q-row-desc' }, t('placementDesc')),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
                'aria-label': t('placementLabel'),
                value: cfg.placement || 'corner',
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ placement: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'sidebar' }, t('placementSidebar')),
              h('option', { value: 'bottom' }, t('placementBottom')),
              h('option', { value: 'corner' }, t('placementCorner')),
              h('option', { value: 'off' }, t('placementOff')),
            ),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, t('displayModeLabel')),
              h('div', { className: 'dsh-q-row-desc' }, t('displayModeDesc')),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
                'aria-label': t('displayModeLabel'),
                value: displayMode,
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ displayMode: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'remaining' }, t('modeRemaining')),
              h('option', { value: 'used' }, t('modeUsed')),
            ),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, t('showRatioLabel')),
              h('div', { className: 'dsh-q-row-desc' }, t('showRatioDesc')),
            ),
            h(PillSwitch, {
              checked: showRatio,
              disabled: snap.saving,
              ariaLabel: t('showRatioLabel'),
              onChange: (checked) => store.updateConfig({ showRatio: checked }).catch(() => {}),
            }),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, t('autoRefreshTurnLabel')),
              h('div', { className: 'dsh-q-row-desc' }, t('autoRefreshTurnDesc')),
            ),
            h(PillSwitch, {
              checked: cfg.autoRefreshOnTurnEnd !== false,
              disabled: snap.saving,
              ariaLabel: t('autoRefreshTurnLabel'),
              onChange: (checked) => store.updateConfig({ autoRefreshOnTurnEnd: checked }).catch(() => {}),
            }),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, t('periodicRefreshLabel')),
              h('div', { className: 'dsh-q-row-desc' }, t('periodicRefreshDesc')),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
                'aria-label': t('periodicRefreshLabel'),
                value: normalizeIntervalOption(cfg.refreshIntervalMinutes ?? 15),
                disabled: snap.saving,
                onChange: (e) =>
                  store.updateConfig({ refreshIntervalMinutes: Number(e.target.value) }).catch(() => {}),
              },
              getIntervalOptions().map((opt) => h('option', { key: opt.value, value: opt.value }, opt.label)),
            ),
          ),
        ),
      ),

      // Group 2: Quota items & windows (defaults to checked items, expandable to all)
      h(
        'section',
        { className: 'dsh-q-group' },
        h(
          'div',
          { className: 'dsh-q-group-head' },
          h(
            'div',
            { className: 'dsh-q-group-head-left' },
            h('h3', { className: 'dsh-q-group-title' }, t('groupItems')),
            h('span', { className: 'dsh-q-group-sub' }, t('groupItemsSub')),
          ),
          enabledCount > 0
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-q-btn dsh-q-btn-sm',
                  disabled: anyRefreshing,
                  onClick: () => store.refresh(undefined, true).catch(() => {}),
                },
                RefreshIcon(React, anyRefreshing, 12),
                h('span', null, anyRefreshing ? t('refreshing') : t('refreshQuotas')),
              )
            : null,
        ),
        h(
          'div',
          { className: 'dsh-q-card' },
          rawItems.length === 0 && emptySources.length === 0
            ? h('div', { className: 'dsh-q-empty-row' }, t('enableSourceFirst'))
            : [
                rawItems.length > 0
                  ? h(
                      'div',
                      {
                        key: 'items-summary',
                        className: `dsh-q-setting-row${canToggleItems ? ' dsh-q-summary-expandable' : ''}`,
                        onClick: canToggleItems ? () => setShowAllItems((v) => !v) : undefined,
                      },
                      h(
                        'div',
                        { className: 'dsh-q-row-meta' },
                        h(
                          'div',
                          { className: 'dsh-q-row-title' },
                          t('itemsSummary', { checked: checkedItemsCount, total: rawItems.length }),
                        ),
                        h(
                          'div',
                          { className: 'dsh-q-row-desc' },
                          !canToggleItems
                            ? t('itemsAllChecked')
                            : showAllItems
                              ? t('itemsShowingAll')
                              : checkedItemsCount > 0
                                ? t('itemsShowingChecked')
                                : t('itemsClickToSelect'),
                        ),
                      ),
                      canToggleItems
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-q-btn',
                              'aria-expanded': showAllItems ? 'true' : 'false',
                              onClick: (e) => {
                                e.stopPropagation();
                                setShowAllItems((v) => !v);
                              },
                            },
                            h('span', null, itemToggleLabel),
                            h(
                              'span',
                              { className: `dsh-q-chevron${showAllItems ? ' dsh-q-chevron-open' : ''}` },
                              ChevronIcon(React, 'down', 12),
                            ),
                          )
                        : null,
                    )
                  : null,
                ...visibleItems.map(({ sourceId, sourceBadge, item, isStale, sourceMessage }, visibleIdx) => {
                  const visible = !hiddenItems.has(item.id);
                  const windows = item.windows || [];
                  const shownName = displayNameOfItem(item, aliases, false);
                  const defaultName = localizeItemLabel(item, false);
                  const hasAlias = Boolean(aliases[item.id]);
                  const showBadge = shouldShowSourceBadge(sourceId, shownName, sourceBadge, hasAlias);
                  const isEditingAlias = editingAliasId === item.id;
                  const itemRefreshing = refreshingSet.has(sourceId);
                  const refreshTitle = t('refreshSourceTitle', { name: sourceBadge || shownName });

                  return h(
                    'div',
                    { key: item.id, className: 'dsh-q-item-row' },
                    h(
                      'div',
                      { className: 'dsh-q-row' },
                      h(
                        'div',
                        { style: { display: 'inline-flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' } },
                        h(
                          'span',
                          { style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } },
                          h(
                            'label',
                            { className: 'dsh-q-toggle' },
                            h('input', {
                              type: 'checkbox',
                              checked: visible,
                              disabled: snap.saving,
                              onChange: (e) => toggleItemVisibility(item.id, e.target.checked),
                            }),
                            isEditingAlias
                              ? null
                              : h(
                                  'span',
                                  {
                                    style: { fontWeight: 500 },
                                    onDoubleClick: (e) => {
                                      e.preventDefault();
                                      startAliasEdit(item.id);
                                    },
                                  },
                                  shownName,
                                ),
                          ),
                          isEditingAlias
                            ? h('input', {
                                type: 'text',
                                className: 'dsh-q-alias-input',
                                placeholder: t('aliasPlaceholder'),
                                maxLength: 60,
                                autoFocus: true,
                                value: aliasDraft,
                                title: t('aliasTitle'),
                                onChange: (e) => setAliasDraft(e.target.value),
                                onBlur: () => commitAlias(item.id),
                                onKeyDown: (e) => {
                                  if (e.key === 'Enter') {
                                    e.currentTarget.blur();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    cancelAliasEdit();
                                  }
                                },
                              })
                            : null,
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-q-icon-btn',
                              title: isEditingAlias ? t('cancelEditAlias') : t('editAlias'),
                              'aria-label': isEditingAlias
                                ? t('cancelEditAlias')
                                : t('editAliasOf', { name: shownName }),
                              disabled: snap.saving,
                              onMouseDown: (e) => {
                                if (isEditingAlias) e.preventDefault();
                              },
                              onClick: () => (isEditingAlias ? cancelAliasEdit() : startAliasEdit(item.id)),
                            },
                            isEditingAlias ? CloseIcon(React, 12) : EditIcon(React, 12),
                          ),
                        ),
                        hasAlias && !isEditingAlias
                          ? h(
                              'span',
                              { className: 'dsh-q-prov-desc', style: { margin: 0 } },
                              `(${defaultName})`,
                            )
                          : null,
                        showBadge && sourceBadge ? h('span', { className: 'dsh-q-pill' }, sourceBadge) : null,
                      ),
                      h(
                        'div',
                        { style: { display: 'inline-flex', alignItems: 'center', gap: '2px' } },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-icon-btn',
                            title: refreshTitle,
                            'aria-label': refreshTitle,
                            disabled: itemRefreshing,
                            onClick: () => store.refresh([sourceId], true).catch(() => {}),
                          },
                          RefreshIcon(React, itemRefreshing, 12),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-icon-btn',
                            title: t('moveUp'),
                            disabled: visibleIdx === 0 || snap.saving,
                            onClick: () => moveItem(visibleIdx, -1),
                          },
                          ArrowUpIcon(React, 12),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-icon-btn',
                            title: t('moveDown'),
                            disabled: visibleIdx === visibleItems.length - 1 || snap.saving,
                            onClick: () => moveItem(visibleIdx, 1),
                          },
                          ArrowDownIcon(React, 12),
                        ),
                      ),
                    ),

                    // Unified 1-to-1 selectable window preview chips (each chip owns its own checkbox)
                    visible && windows.length > 0
                      ? h(
                          'div',
                          { className: 'dsh-q-preview-box' },
                          renderWindowChips(React, {
                            windows,
                            displayMode,
                            showRatio,
                            nowMs,
                            compact: true,
                            selectable: {
                              disabled: snap.saving,
                              isChecked: (win) => !hiddenWindows.has(windowKeyOf(item.id, win.id)),
                              onToggle: (win, checked) => toggleWindowVisibility(item.id, win.id, checked),
                            },
                          }),
                        )
                      : null,
                    isStale
                      ? h(
                          'div',
                          { className: 'dsh-q-error-text' },
                          t('staleBanner', { reason: sourceMessage || t('retryLater') }),
                        )
                      : null,
                  );
                }),
                ...emptySources.map((src) =>
                  h(
                    'div',
                    { key: `empty:${src.sourceId}`, className: 'dsh-q-item-row' },
                    h(
                      'div',
                      { className: 'dsh-q-row' },
                      h(
                        'div',
                        { className: 'dsh-q-row-meta' },
                        h(
                          'div',
                          { className: 'dsh-q-row-title' },
                          h('span', null, src.label),
                          src.showBadge && src.sourceBadge
                            ? h('span', { className: 'dsh-q-pill' }, src.sourceBadge)
                            : null,
                        ),
                        h(
                          'div',
                          {
                            className:
                              src.status === 'error' ? 'dsh-q-prov-desc dsh-q-status-err' : 'dsh-q-prov-desc',
                          },
                          src.isRefreshing
                            ? t('refreshing')
                            : src.message || (src.status === 'unconfigured' ? t('unconfiguredHint') : t('noQuotaData')),
                        ),
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-q-icon-btn',
                          title: t('refreshSourceTitle', { name: src.sourceBadge || src.label }),
                          disabled: src.isRefreshing,
                          onClick: () => store.refresh([src.sourceId], true).catch(() => {}),
                        },
                        RefreshIcon(React, src.isRefreshing, 12.5),
                      ),
                    ),
                  ),
                ),
              ],
        ),
      ),

      // Group 3: Data Sources & Credentials (enabled/configured first; defaults to enabled items, expandable to all)
      h(
        'section',
        { className: 'dsh-q-group' },
        h(
          'div',
          { className: 'dsh-q-group-head' },
          h(
            'div',
            { className: 'dsh-q-group-head-left' },
            h('h3', { className: 'dsh-q-group-title' }, t('groupSources')),
            h('span', { className: 'dsh-q-group-sub' }, t('groupSourcesSub')),
          ),
        ),
        h(
          'div',
          { className: 'dsh-q-card' },
          h(
            'div',
            {
              className: `dsh-q-setting-row${canToggleProviders ? ' dsh-q-summary-expandable' : ''}`,
              onClick: canToggleProviders ? () => setShowAllProviders((v) => !v) : undefined,
            },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h(
                'div',
                { className: 'dsh-q-row-title' },
                t('sourcesSummary', { enabled: enabledCount, total: providers.length }),
              ),
              h(
                'div',
                { className: 'dsh-q-row-desc' },
                !canToggleProviders
                  ? t('sourcesAllEnabled')
                  : showAllProviders
                    ? t('sourcesPriorityHint')
                    : enabledCount > 0
                      ? t('sourcesShowingEnabled')
                      : t('sourcesClickToSelect'),
              ),
            ),
            canToggleProviders
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-q-btn',
                    'aria-expanded': showAllProviders ? 'true' : 'false',
                    onClick: (e) => {
                      e.stopPropagation();
                      setShowAllProviders((v) => !v);
                    },
                  },
                  h('span', null, providerToggleLabel),
                  h(
                    'span',
                    { className: `dsh-q-chevron${showAllProviders ? ' dsh-q-chevron-open' : ''}` },
                    ChevronIcon(React, 'down', 12),
                  ),
                )
              : null,
          ),

          ...visibleProviders.map((prov) => {
            const isEditing = editingId === prov.id;
            const cred = prov.credential || { configured: false, source: 'none', ref: '', isPluginManaged: false };
            const credBadge = describeCredentialBadge(cred);
            const canConfigure = Boolean(prov.pluginCredentialRef || prov.hasBaseUrl);
            const hasManualCred = Boolean(cred.isPluginManaged && prov.pluginCredentialRef);

            return h(
              'div',
              { key: prov.id, className: 'dsh-q-item-row' },
              h(
                'div',
                { className: 'dsh-q-row' },
                h(
                  'div',
                  { className: 'dsh-q-row-meta' },
                  h(
                    'div',
                    { className: 'dsh-q-row-title' },
                    h('span', null, prov.label),
                    h('span', { className: 'dsh-q-pill', title: credBadge }, credBadge),
                  ),
                  h('div', { className: 'dsh-q-prov-desc' }, prov.description),
                ),
                h(
                  'div',
                  { style: { display: 'inline-flex', alignItems: 'center', gap: '10px' } },
                  canConfigure
                    ? h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-q-btn',
                          onClick: () => openEdit(prov),
                        },
                        isEditing ? t('collapse') : t('configure'),
                      )
                    : null,
                  h(PillSwitch, {
                    checked: Boolean(prov.enabled),
                    disabled: snap.saving,
                    ariaLabel: t('enableSourceAria', { label: prov.label }),
                    onChange: (checked) =>
                      store
                        .updateConfig({ providers: { [prov.id]: { enabled: checked } } })
                        .catch(() => {}),
                  }),
                ),
              ),
              isEditing
                ? h(
                    'div',
                    { className: 'dsh-q-prov-edit' },
                    prov.hasBaseUrl
                      ? h('input', {
                          type: 'url',
                          className: 'dsh-q-input',
                          placeholder: t('gatewayUrlPlaceholder'),
                          value: urlInput,
                          onChange: (e) => setUrlInput(e.target.value),
                        })
                      : null,
                    prov.pluginCredentialRef
                      ? h('input', {
                          type: 'password',
                          className: 'dsh-q-input',
                          placeholder: t('credentialPlaceholder', { ref: prov.pluginCredentialRef }),
                          value: secretInput,
                          onChange: (e) => setSecretInput(e.target.value),
                        })
                      : null,
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-q-btn dsh-q-btn-primary',
                        disabled: snap.saving,
                        onClick: () => handleSaveEdit(prov).catch(() => {}),
                      },
                      t('save'),
                    ),
                    hasManualCred
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-btn',
                            disabled: snap.saving,
                            onClick: () => {
                              store.saveCredential(prov.id, '').catch(() => {});
                              setEditingId(null);
                            },
                          },
                          t('clearCustomCredential'),
                        )
                      : null,
                  )
                : null,
            );
          }),
        ),
      ),
    );
  };
}
