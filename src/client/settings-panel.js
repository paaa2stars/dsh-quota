/**
 * Standalone Settings Page (`settings.section`, id: 'quota', label: '模型额度').
 *
 * Sections:
 *   1. 常规（显示位置、显示方式、会话完成后刷新、定时刷新）
 *   2. 展示项与窗口（支持立即刷新、逐项勾选与单窗口预览、轻量内联别名编辑、SVG 排序按钮）
 *   3. 数据源（已启用/已识别置顶，默认展示已启用项，一键展开全部，准确凭据状态与清除按钮）
 */

import {
  describeCredentialBadge,
  displayNameOfItem,
  shouldShowSourceBadge,
  sourceBadgeOf,
  windowKeyOf,
} from './api.js';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronIcon,
  EditIcon,
  RefreshIcon,
  renderWindowChips,
} from './rings.js';

const INTERVAL_OPTIONS = [
  { value: '0', label: '仅会话结束 / 手动' },
  { value: '15', label: '每 15 分钟' },
  { value: '30', label: '每 30 分钟' },
  { value: '60', label: '每 1 小时' },
];

function normalizeIntervalOption(minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n <= 20) return '15';
  if (n <= 45) return '30';
  return '60';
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

    function moveItem(index, delta) {
      const target = index + delta;
      if (target < 0 || target >= rawItems.length) return;
      const ids = rawItems.map((x) => x.item.id);
      const [moved] = ids.splice(index, 1);
      ids.splice(target, 0, moved);
      store.updateConfig({ itemOrder: ids }).catch(() => {});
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
                value: cfg.placement || 'corner',
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ placement: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'sidebar' }, '左侧栏'),
              h('option', { value: 'bottom' }, '底部状态栏'),
              h('option', { value: 'corner' }, '右下角浮窗'),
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
              h('div', { className: 'dsh-q-row-desc' }, '圆环进度条默认显示剩余比例，也可切换为已用比例'),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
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
              h('div', { className: 'dsh-q-row-title' }, '会话完成后刷新'),
              h('div', { className: 'dsh-q-row-desc' }, '每次对话完成后自动刷新本次所用模型的额度'),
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
              h('div', { className: 'dsh-q-row-desc' }, '按固定间隔自动同步已启用数据源的额度'),
            ),
            h(
              'select',
              {
                className: 'dsh-q-select',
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

      // Group 2: Fine-grained item & window picker + inline alias editing + live quota preview
      h(
        'section',
        { className: 'dsh-q-group' },
        h(
          'div',
          { className: 'dsh-q-group-head' },
          h(
            'div',
            { className: 'dsh-q-group-head-left' },
            h('h3', { className: 'dsh-q-group-title' }, '展示项与窗口'),
            h('span', { className: 'dsh-q-group-sub' }, '勾选要显示的展示项与时间窗口、设置别名和排序'),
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
                h('span', null, anyRefreshing ? '刷新中…' : '立即刷新'),
              )
            : null,
        ),
        h(
          'div',
          { className: 'dsh-q-card' },
          rawItems.length === 0 && emptySources.length === 0
            ? h('div', { className: 'dsh-q-empty-row' }, '尚未启用数据源，请先在下方启用。')
            : [
                ...rawItems.map(({ sourceId, sourceBadge, item }, idx) => {
                  const visible = !hiddenItems.has(item.id);
                  const windows = item.windows || [];
                  const shownName = displayNameOfItem(item, aliases, false);
                  const hasAlias = Boolean(aliases[item.id]);
                  const showBadge = shouldShowSourceBadge(sourceId, shownName, sourceBadge, hasAlias);
                  const isEditingAlias = editingAliasId === item.id;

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
                              title: '用以显示在面板上的名称，回车保存，留空恢复默认',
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
                        showBadge && sourceBadge ? h('span', { className: 'dsh-q-pill' }, sourceBadge) : null,
                        hasAlias && !isEditingAlias
                          ? h(
                              'span',
                              { className: 'dsh-q-prov-desc', style: { margin: 0 } },
                              `(${item.groupLabel || item.shortLabel})`,
                            )
                          : null,
                      ),
                      h(
                        'div',
                        { style: { display: 'inline-flex', alignItems: 'center', gap: '2px' } },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-icon-btn',
                            title: isEditingAlias ? '取消编辑' : '自定义别名',
                            disabled: snap.saving,
                            onClick: () => (isEditingAlias ? cancelAliasEdit() : startAliasEdit(item.id)),
                          },
                          EditIcon(React, 12),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-icon-btn',
                            title: '上移',
                            disabled: idx === 0 || snap.saving,
                            onClick: () => moveItem(idx, -1),
                          },
                          ArrowUpIcon(React, 12),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-q-icon-btn',
                            title: '下移',
                            disabled: idx === rawItems.length - 1 || snap.saving,
                            onClick: () => moveItem(idx, 1),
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
                            ? '正在拉取额度数据…'
                            : src.message || (src.status === 'unconfigured' ? '尚未配置凭据，请在下方配置' : '暂无可展示额度项'),
                        ),
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-q-icon-btn',
                          title: `刷新来源：${src.sourceBadge || src.label}`,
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

      // Group 3: Data Sources & Credentials (enabled/ready first; defaults to enabled items, expandable to all)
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
            h('span', { className: 'dsh-q-group-sub' }, '默认复用 DSH 凭据库，也可手动配置凭据'),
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
                showAllProviders
                  ? '已启用与已识别凭据的数据源优先置顶'
                  : enabledCount > 0
                    ? '当前仅展示已启用数据源，展开可添加其他数据源'
                    : '点击右侧按钮选择要启用的数据源',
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
            const cred = prov.credential || { configured: false, source: 'none', isPluginManaged: false, mask: '' };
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
                    h('span', { className: 'dsh-q-pill' }, describeCredentialBadge(cred)),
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
                          placeholder: '输入专属 API Key / OAuth Token（安全存入 DSH 凭据库）',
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
                          '清除自填凭据',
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
