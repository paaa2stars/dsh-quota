/**
 * Standalone Settings Page (`settings.section`, id: 'model-quota', label: '模型余量').
 *
 * Sections:
 *   1. 展示与刷新（常驻位置、进度显示、会话结束自动刷新、精简后台刷新梯度：关闭 / 15m / 30m / 1h）
 *   2. 展示项与窗口精细选取（支持 Magpie 全部子项：显示开关、自定义别名、排序、单窗口勾选 + 实时圆环余量预览）
 *   3. 数据源与凭据配置
 */

import {
  displayNameOfItem,
  sourceBadgeOf,
  windowKeyOf,
} from './api.js';
import { RefreshIcon, renderWindowChips } from './rings.js';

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
      { className: 'dsh-mq-switch', 'aria-label': ariaLabel },
      h('input', {
        type: 'checkbox',
        checked: Boolean(checked),
        disabled: Boolean(disabled),
        onChange: (e) => onChange(e.target.checked),
      }),
      h('span', { className: 'dsh-mq-switch-track' }),
      h('span', { className: 'dsh-mq-switch-thumb' }),
    );
  }

  return function ModelQuotaSettingsPage() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const [showProviders, setShowProviders] = React.useState(false);
    const [editingId, setEditingId] = React.useState(null);
    const [secretInput, setSecretInput] = React.useState('');
    const [urlInput, setUrlInput] = React.useState('');
    const [aliasDrafts, setAliasDrafts] = React.useState({});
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
        emptySources.push({
          sourceId: src.sourceId,
          label: src.label || src.sourceId,
          sourceBadge,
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

    function commitAlias(itemId) {
      if (!(itemId in aliasDrafts)) return;
      const nextVal = String(aliasDrafts[itemId] ?? '').trim();
      const prevVal = String(aliases[itemId] ?? '').trim();
      setAliasDrafts((prev) => {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      });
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

    return h(
      'div',
      { className: 'dsh-mq-page', 'aria-label': '模型余量设置' },

      // Page title outside cards (matches native DSH settings pages)
      h('h2', { className: 'dsh-mq-page-title' }, '模型余量'),

      snap.error ? h('div', { className: 'dsh-mq-error-text' }, snap.error) : null,

      // Group 1: General display & refresh preferences
      h(
        'section',
        { className: 'dsh-mq-group' },
        h('h3', { className: 'dsh-mq-group-title' }, '常规'),
        h(
          'div',
          { className: 'dsh-mq-card' },
          h(
            'div',
            { className: 'dsh-mq-setting-row' },
            h(
              'div',
              { className: 'dsh-mq-row-meta' },
              h('div', { className: 'dsh-mq-row-title' }, '常驻展示位置'),
              h('div', { className: 'dsh-mq-row-desc' }, '选择余量面板的展示位置，也可在浮窗或底栏随时切换'),
            ),
            h(
              'select',
              {
                className: 'dsh-mq-select',
                value: cfg.placement || 'corner',
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ placement: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'corner' }, '右下角可收拢总览卡片'),
              h('option', { value: 'sidebar' }, '左侧栏底部可收拢卡片'),
              h('option', { value: 'bottom' }, '底部状态栏（滚轮可横向滚动）'),
              h('option', { value: 'off' }, '隐藏（仅在设置页查看）'),
            ),
          ),

          h(
            'div',
            { className: 'dsh-mq-setting-row' },
            h(
              'div',
              { className: 'dsh-mq-row-meta' },
              h('div', { className: 'dsh-mq-row-title' }, '进度显示'),
              h('div', { className: 'dsh-mq-row-desc' }, '圆环进度条默认显示剩余比例，也可切换为已用比例'),
            ),
            h(
              'select',
              {
                className: 'dsh-mq-select',
                value: displayMode,
                disabled: snap.saving,
                onChange: (e) => store.updateConfig({ displayMode: e.target.value }).catch(() => {}),
              },
              h('option', { value: 'remaining' }, '剩余比例'),
              h('option', { value: 'used' }, '已用比例'),
            ),
          ),

          h(
            'div',
            { className: 'dsh-mq-setting-row' },
            h(
              'div',
              { className: 'dsh-mq-row-meta' },
              h('div', { className: 'dsh-mq-row-title' }, '会话完成后自动刷新'),
              h('div', { className: 'dsh-mq-row-desc' }, '每次对话结束自动刷新本次所用模型的余量'),
            ),
            h(PillSwitch, {
              checked: cfg.autoRefreshOnTurnEnd !== false,
              disabled: snap.saving,
              ariaLabel: '会话完成后自动刷新',
              onChange: (checked) => store.updateConfig({ autoRefreshOnTurnEnd: checked }).catch(() => {}),
            }),
          ),

          h(
            'div',
            { className: 'dsh-mq-setting-row' },
            h(
              'div',
              { className: 'dsh-mq-row-meta' },
              h('div', { className: 'dsh-mq-row-title' }, '后台定时刷新'),
              h('div', { className: 'dsh-mq-row-desc' }, '按固定间隔在后台自动同步全部启用渠道的余量'),
            ),
            h(
              'select',
              {
                className: 'dsh-mq-select',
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

      // Group 2: Fine-grained item & window picker + custom aliases + live quota preview
      h(
        'section',
        { className: 'dsh-mq-group' },
        h(
          'div',
          { className: 'dsh-mq-group-head' },
          h('h3', { className: 'dsh-mq-group-title' }, '展示项与窗口'),
          h('span', { className: 'dsh-mq-group-sub' }, '逐项勾选渠道与时间窗口、设置别名并实时预览'),
        ),
        h(
          'div',
          { className: 'dsh-mq-card' },
          rawItems.length === 0 && emptySources.length === 0
            ? h('div', { className: 'dsh-mq-empty-row' }, '尚未启用任何数据源，请在下方启用对应渠道。')
            : [
                ...rawItems.map(({ sourceBadge, item }, idx) => {
                  const visible = !hiddenItems.has(item.id);
                  const windows = item.windows || [];
                  const shownName = displayNameOfItem(item, aliases, false);
                  const hasAlias = Boolean(aliases[item.id]);
                  const aliasValue = item.id in aliasDrafts ? aliasDrafts[item.id] : aliases[item.id] || '';

                  return h(
                    'div',
                    { key: item.id, className: 'dsh-mq-item-row' },
                    h(
                      'div',
                      { className: 'dsh-mq-row' },
                      h(
                        'label',
                        { className: 'dsh-mq-toggle' },
                        h('input', {
                          type: 'checkbox',
                          checked: visible,
                          disabled: snap.saving,
                          onChange: (e) => toggleItemVisibility(item.id, e.target.checked),
                        }),
                        h('span', { style: { fontWeight: 500 } }, shownName),
                        h('span', { className: 'dsh-mq-pill' }, sourceBadge),
                        hasAlias
                          ? h(
                              'span',
                              { className: 'dsh-mq-prov-desc', style: { margin: 0 } },
                              `(${item.groupLabel || item.shortLabel})`,
                            )
                          : null,
                      ),
                      h(
                        'div',
                        { style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } },
                        h('input', {
                          type: 'text',
                          className: 'dsh-mq-alias-input',
                          placeholder: '自定义别名',
                          maxLength: 60,
                          value: aliasValue,
                          title: '设置别名（回车或失焦保存，留空恢复默认名）',
                          onChange: (e) =>
                            setAliasDrafts((prev) => ({ ...prev, [item.id]: e.target.value })),
                          onBlur: () => commitAlias(item.id),
                          onKeyDown: (e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            }
                          },
                        }),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-mq-icon-btn',
                            title: '上移',
                            disabled: idx === 0 || snap.saving,
                            onClick: () => moveItem(idx, -1),
                          },
                          '↑',
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-mq-icon-btn',
                            title: '下移',
                            disabled: idx === rawItems.length - 1 || snap.saving,
                            onClick: () => moveItem(idx, 1),
                          },
                          '↓',
                        ),
                      ),
                    ),

                    // Unified 1-to-1 selectable window preview chips (each chip owns its own checkbox)
                    visible && windows.length > 0
                      ? h(
                          'div',
                          { className: 'dsh-mq-preview-box' },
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
                    { key: `empty:${src.sourceId}`, className: 'dsh-mq-item-row' },
                    h(
                      'div',
                      { className: 'dsh-mq-row' },
                      h(
                        'div',
                        { className: 'dsh-mq-row-meta' },
                        h(
                          'div',
                          { className: 'dsh-mq-row-title' },
                          h('span', null, src.label),
                          h('span', { className: 'dsh-mq-pill' }, src.sourceBadge),
                          src.isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
                        ),
                        h(
                          'div',
                          {
                            className:
                              src.status === 'error' ? 'dsh-mq-prov-desc dsh-mq-status-err' : 'dsh-mq-prov-desc',
                          },
                          src.isRefreshing
                            ? '正在拉取余量数据…'
                            : src.message || (src.status === 'unconfigured' ? '尚未配置凭据，请在下方配置' : '暂无可展示余量项'),
                        ),
                      ),
                      !src.isRefreshing
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-mq-icon-btn',
                              title: '重试拉取',
                              onClick: () => store.refresh([src.sourceId], true).catch(() => {}),
                            },
                            RefreshIcon(React, false, 12.5),
                          )
                        : null,
                    ),
                  ),
                ),
              ],
        ),
      ),

      // Group 3: Provider Sources & Credentials
      h(
        'section',
        { className: 'dsh-mq-group' },
        h(
          'div',
          { className: 'dsh-mq-group-head' },
          h('h3', { className: 'dsh-mq-group-title' }, '数据源与凭据'),
          h('span', { className: 'dsh-mq-group-sub' }, '自动复用 DSH 凭据库，无需重复填写已有 Key'),
        ),
        h(
          'div',
          { className: 'dsh-mq-card' },
          h(
            'div',
            { className: 'dsh-mq-setting-row' },
            h(
              'div',
              { className: 'dsh-mq-row-meta' },
              h('div', { className: 'dsh-mq-row-title' }, '已启用数据源'),
              h(
                'div',
                { className: 'dsh-mq-row-desc' },
                `当前已启用 ${enabledCount} / ${providers.length} 个渠道，展开可单独启停或覆盖凭据`,
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-mq-btn',
                onClick: () => setShowProviders((v) => !v),
              },
              showProviders ? '收起列表' : '展开配置',
            ),
          ),

          showProviders
            ? providers.map((prov) => {
                const isEditing = editingId === prov.id;
                const cred = prov.credential || { configured: false, source: 'none', mask: '' };
                const canConfigure = Boolean(prov.pluginCredentialRef || prov.hasBaseUrl);

                return h(
                  'div',
                  { key: prov.id, className: 'dsh-mq-item-row' },
                  h(
                    'div',
                    { className: 'dsh-mq-row' },
                    h(
                      'div',
                      { className: 'dsh-mq-row-meta' },
                      h(
                        'div',
                        { className: 'dsh-mq-row-title' },
                        h('span', null, prov.label),
                        h(
                          'span',
                          { className: 'dsh-mq-pill' },
                          cred.configured
                            ? cred.mask
                              ? `已就绪 (${cred.mask})`
                              : '已自动识别'
                            : '未配置凭据',
                        ),
                      ),
                      h('div', { className: 'dsh-mq-prov-desc' }, prov.description),
                    ),
                    h(
                      'div',
                      { style: { display: 'inline-flex', alignItems: 'center', gap: '10px' } },
                      canConfigure
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'dsh-mq-btn',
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
                        { className: 'dsh-mq-prov-edit' },
                        prov.hasBaseUrl
                          ? h('input', {
                              type: 'url',
                              className: 'dsh-mq-input',
                              placeholder: '网关地址（留空则自动读取 DSH 配置）',
                              value: urlInput,
                              onChange: (e) => setUrlInput(e.target.value),
                            })
                          : null,
                        prov.pluginCredentialRef
                          ? h('input', {
                              type: 'password',
                              className: 'dsh-mq-input',
                              placeholder: '输入专属 API Key / OAuth Token（安全存入 DSH 凭据库）',
                              value: secretInput,
                              onChange: (e) => setSecretInput(e.target.value),
                            })
                          : null,
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-mq-btn dsh-mq-btn-primary',
                            disabled: snap.saving,
                            onClick: () => handleSaveEdit(prov).catch(() => {}),
                          },
                          '保存',
                        ),
                        cred.configured && prov.pluginCredentialRef
                          ? h(
                              'button',
                              {
                                type: 'button',
                                className: 'dsh-mq-btn',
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
              })
            : null,
        ),
      ),
    );
  };
}
