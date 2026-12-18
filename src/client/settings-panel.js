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
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronIcon,
  CloseIcon,
  EditIcon,
  RefreshIcon,
  renderWindowChips,
} from './rings.js';

export const INTERVAL_OPTIONS = [
  { value: '0', label: '关闭' },
  { value: '1', label: '每 1 分钟' },
  { value: '5', label: '每 5 分钟' },
  { value: '15', label: '每 15 分钟' },
  { value: '60', label: '每 1 小时' },
  { value: '360', label: '每 6 小时' },
  { value: '1440', label: '每 1 天' },
];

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
    const providers = snap.providers || [];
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
            sourceMessage: src.message || '',
          });
        }
      } else {
        const label = src.label || src.sourceId;
        emptySources.push({
          sourceId: src.sourceId,
          label,
          sourceBadge,
          showBadge: shouldShowSourceBadge(src.sourceId, label, sourceBadge, false),
          status: src.status || 'loading',
          message: src.message || '',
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
        ? '仅显示已勾选'
        : '收起'
      : '显示全部';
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
        ? '仅显示已启用'
        : '收起'
      : '显示全部';

    return h(
      'div',
      { className: 'dsh-q-page', 'aria-label': '模型额度设置' },

      // Page title outside cards (matches native DSH settings pages)
      h('h2', { className: 'dsh-q-page-title' }, '模型额度'),

      snap.error ? h('div', { className: 'dsh-q-error-text' }, snap.error) : null,

      // Group 1: General display & refresh preferences
      h(
        'section',
        { className: 'dsh-q-group' },
        h('h3', { className: 'dsh-q-group-title' }, '常规'),
        h(
          'div',
          { className: 'dsh-q-card' },
          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, '显示位置'),
              h('div', { className: 'dsh-q-row-desc' }, '选择额度面板的显示位置'),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
                'aria-label': '显示位置',
                value: cfg.placement || 'corner',
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ placement: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'sidebar' }, '侧栏'),
              h('option', { value: 'bottom' }, '底栏'),
              h('option', { value: 'corner' }, '浮窗'),
              h('option', { value: 'off' }, '隐藏'),
            ),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, '显示方式'),
              h('div', { className: 'dsh-q-row-desc' }, '选择额度比例的显示方式'),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
                'aria-label': '显示方式',
                value: displayMode,
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ displayMode: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'remaining' }, '剩余'),
              h('option', { value: 'used' }, '已用'),
            ),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, '显示比例数值'),
              h(
                'div',
                { className: 'dsh-q-row-desc' },
                '在圆环下方常驻显示具体用量（如 0 / 12000），有重置时间时一并显示',
              ),
            ),
            h(PillSwitch, {
              checked: showRatio,
              disabled: snap.saving,
              ariaLabel: '显示比例数值',
              onChange: (checked) => store.updateConfig({ showRatio: checked }).catch(() => {}),
            }),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, '会话完成后刷新'),
              h('div', { className: 'dsh-q-row-desc' }, '每次会话完成后刷新所用模型的额度'),
            ),
            h(PillSwitch, {
              checked: cfg.autoRefreshOnTurnEnd !== false,
              disabled: snap.saving,
              ariaLabel: '会话完成后刷新',
              onChange: (checked) => store.updateConfig({ autoRefreshOnTurnEnd: checked }).catch(() => {}),
            }),
          ),

          h(
            'div',
            { className: 'dsh-q-setting-row' },
            h(
              'div',
              { className: 'dsh-q-row-meta' },
              h('div', { className: 'dsh-q-row-title' }, '定时刷新'),
              h('div', { className: 'dsh-q-row-desc' }, '按固定间隔刷新已勾选额度项所属数据源'),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
                'aria-label': '定时刷新',
                value: normalizeIntervalOption(cfg.refreshIntervalMinutes ?? 15),
                disabled: snap.saving,
                onChange: (e) =>
                  store.updateConfig({ refreshIntervalMinutes: Number(e.target.value) }).catch(() => {}),
              },
              INTERVAL_OPTIONS.map((opt) => h('option', { key: opt.value, value: opt.value }, opt.label)),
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
            h('h3', { className: 'dsh-q-group-title' }, '额度项'),
            h('span', { className: 'dsh-q-group-sub' }, '勾选要在面板显示的额度项与窗口，支持编辑别名和排序'),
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
                h('span', null, anyRefreshing ? '刷新中…' : '刷新额度'),
              )
            : null,
        ),
        h(
          'div',
          { className: 'dsh-q-card' },
          rawItems.length === 0 && emptySources.length === 0
            ? h('div', { className: 'dsh-q-empty-row' }, '请先在下方启用数据源')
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
                        h('div', { className: 'dsh-q-row-title' }, `已勾选 ${checkedItemsCount} / ${rawItems.length} 个额度项`),
                        h(
                          'div',
                          { className: 'dsh-q-row-desc' },
                          !canToggleItems
                            ? '全部额度项均已勾选'
                            : showAllItems
                              ? '当前显示全部额度项'
                              : checkedItemsCount > 0
                                ? '当前仅显示已勾选额度项，展开可管理全部'
                                : '点击展开选择要显示的额度项',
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
                  const hasAlias = Boolean(aliases[item.id]);
                  const showBadge = shouldShowSourceBadge(sourceId, shownName, sourceBadge, hasAlias);
                  const isEditingAlias = editingAliasId === item.id;
                  const itemRefreshing = refreshingSet.has(sourceId);
                  const refreshTitle = `刷新数据源：${sourceBadge || shownName}`;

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
                                placeholder: '输入别名，留空恢复默认',
                                maxLength: 60,
                                autoFocus: true,
                                value: aliasDraft,
                                title: '显示在面板上的名称，回车保存，留空恢复默认',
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
                              title: isEditingAlias ? '取消编辑别名' : '编辑别名',
                              'aria-label': isEditingAlias ? '取消编辑别名' : `编辑 ${shownName} 别名`,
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
                              `(${item.groupLabel || item.shortLabel})`,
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
                            title: '上移',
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
                            title: '下移',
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
                          `刷新失败，显示上次数据：${sourceMessage || '请稍后重试'}`,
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
                            ? '刷新中…'
                            : src.message || (src.status === 'unconfigured' ? '未配置凭据，请在下方配置' : '暂无额度数据'),
                        ),
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-q-icon-btn',
                          title: `刷新数据源：${src.sourceBadge || src.label}`,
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
            h('h3', { className: 'dsh-q-group-title' }, '数据源'),
            h('span', { className: 'dsh-q-group-sub' }, '默认复用 DSH 凭据库，也可配置独立凭据'),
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
              h('div', { className: 'dsh-q-row-title' }, `已启用 ${enabledCount} / ${providers.length} 个数据源`),
              h(
                'div',
                { className: 'dsh-q-row-desc' },
                !canToggleProviders
                  ? '全部数据源均已启用'
                  : showAllProviders
                    ? '已启用与已配置凭据的数据源优先置顶'
                    : enabledCount > 0
                      ? '当前仅显示已启用数据源，展开可添加其他数据源'
                      : '点击展开选择要启用的数据源',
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
                        isEditing ? '收起' : '配置',
                      )
                    : null,
                  h(PillSwitch, {
                    checked: Boolean(prov.enabled),
                    disabled: snap.saving,
                    ariaLabel: `启用 ${prov.label}`,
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
                          placeholder: '网关地址（留空则自动读取 DSH 配置）',
                          value: urlInput,
                          onChange: (e) => setUrlInput(e.target.value),
                        })
                      : null,
                    prov.pluginCredentialRef
                      ? h('input', {
                          type: 'password',
                          className: 'dsh-q-input',
                          placeholder: `输入独立 API Key / Token（保存为 ${prov.pluginCredentialRef}）`,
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
                      '保存',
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
                          '清除独立凭据',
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
