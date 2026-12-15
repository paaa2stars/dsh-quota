/**
 * Standalone Settings Page (`settings.section`, id: 'model-quota', label: '模型余量').
 *
 * Sections:
 *   1. 展示与刷新（常驻位置：右下角浮卡 / 左侧栏底部 / 底部状态栏 / 隐藏；余量/已用；自动刷新）
 *   2. 余量项与窗口精细选取（支持 Magpie 全部子渠道 & 全部渠道的单卡勾选、排序与单窗口开关）
 *   3. 渠道与凭据配置（安全写入 DSH 凭据库）
 */

import { shortWindowTag, windowKeyOf } from './api.js';
import { RefreshIcon } from './rings.js';

export function createSettingsPanelComponent(React, store) {
  const h = React.createElement;

  return function ModelQuotaSettingsPage() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const [showProviders, setShowProviders] = React.useState(false);
    const [editingId, setEditingId] = React.useState(null);
    const [secretInput, setSecretInput] = React.useState('');
    const [urlInput, setUrlInput] = React.useState('');

    React.useEffect(() => {
      store.load(false).catch(() => {});
    }, []);

    const cfg = snap.config || {};
    const providers = snap.providers || [];
    const enabledCount = providers.filter((p) => p.enabled).length;
    const anyRefreshing = (snap.refreshingIds || []).length > 0;

    const hiddenItems = new Set(cfg.hiddenItemIds || []);
    const hiddenWindows = new Set(cfg.hiddenWindowKeys || []);

    // Collect every discovered item across all enabled sources (respecting itemOrder).
    const rawItems = [];
    for (const src of snap.sources || []) {
      for (const item of src.items || []) {
        rawItems.push({ sourceId: src.sourceId, sourceLabel: src.label || src.sourceId, item });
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

      // Card 1: Display & Refresh Preferences
      h(
        'section',
        { className: 'dsh-mq-card' },
        h(
          'div',
          { className: 'dsh-mq-card-head' },
          h(
            'div',
            null,
            h('h3', { className: 'dsh-mq-card-title' }, '模型余量'),
            h(
              'p',
              { className: 'dsh-mq-card-sub' },
              '随时查看各模型订阅配额、积分与余额，并在会话完成后自动刷新所用模型的余量。',
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-btn',
              disabled: anyRefreshing || snap.saving,
              onClick: () => store.refresh(undefined, true).catch(() => {}),
            },
            RefreshIcon(React, anyRefreshing, 12),
            h('span', null, '刷新'),
          ),
        ),

        snap.error ? h('div', { className: 'dsh-mq-error-text', style: { marginBottom: '8px' } }, snap.error) : null,

        h(
          'div',
          { className: 'dsh-mq-section' },
          h(
            'div',
            { className: 'dsh-mq-row' },
            h(
              'div',
              { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
              h('span', { style: { fontSize: '12.5px' } }, '常驻展示位置'),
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
              { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
              h('span', { style: { fontSize: '12.5px' } }, '进度显示'),
              h(
                'select',
                {
                  className: 'dsh-mq-select',
                  value: cfg.displayMode === 'used' ? 'used' : 'remaining',
                  disabled: snap.saving,
                  onChange: (e) => store.updateConfig({ displayMode: e.target.value }).catch(() => {}),
                },
                h('option', { value: 'remaining' }, '剩余百分比'),
                h('option', { value: 'used' }, '已用百分比'),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-mq-row' },
            h(
              'label',
              { className: 'dsh-mq-toggle' },
              h('input', {
                type: 'checkbox',
                checked: cfg.autoRefreshOnTurnEnd !== false,
                disabled: snap.saving,
                onChange: (e) =>
                  store.updateConfig({ autoRefreshOnTurnEnd: e.target.checked }).catch(() => {}),
              }),
              h('span', null, '会话完成后自动刷新所用模型余量'),
            ),
            h(
              'div',
              { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
              h('span', { style: { fontSize: '12.5px' } }, '后台定时刷新'),
              h(
                'select',
                {
                  className: 'dsh-mq-select',
                  value: String(cfg.refreshIntervalMinutes ?? 10),
                  disabled: snap.saving,
                  onChange: (e) =>
                    store.updateConfig({ refreshIntervalMinutes: Number(e.target.value) }).catch(() => {}),
                },
                h('option', { value: '0' }, '仅会话结束 / 手动'),
                h('option', { value: '5' }, '每 5 分钟'),
                h('option', { value: '10' }, '每 10 分钟'),
                h('option', { value: '15' }, '每 15 分钟'),
                h('option', { value: '30' }, '每 30 分钟'),
              ),
            ),
          ),
        ),
      ),

      // Card 2: Fine-grained item & window picker (covers Magpie sub-accounts & all other sources)
      h(
        'section',
        { className: 'dsh-mq-card' },
        h(
          'div',
          { className: 'dsh-mq-card-head', style: { marginBottom: '8px' } },
          h(
            'div',
            null,
            h('h3', { className: 'dsh-mq-card-title' }, '展示项与窗口精细选取'),
            h(
              'p',
              { className: 'dsh-mq-card-sub' },
              '可逐项勾选要展示的渠道与子项（含 Magpie 内所有模型卡片），以及每个时间窗口（5h / 周 / 月 / 余额），并支持调整顺序。',
            ),
          ),
        ),
        rawItems.length === 0
          ? h(
              'div',
              { className: 'dsh-mq-prov-desc' },
              '尚未拉取到余量项。请先在下方启用对应渠道并点右上角「刷新」。',
            )
          : h(
              'div',
              { className: 'dsh-mq-prov-list' },
              rawItems.map(({ sourceLabel, item }, idx) => {
                const visible = !hiddenItems.has(item.id);
                const windows = item.windows || [];
                return h(
                  'div',
                  { key: item.id, className: 'dsh-mq-prov-item' },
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
                      h('span', { style: { fontWeight: 500 } }, item.groupLabel || item.shortLabel),
                      h('span', { className: 'dsh-mq-pill' }, sourceLabel),
                      item.plan ? h('span', { className: 'dsh-mq-pill' }, item.plan) : null,
                    ),
                    h(
                      'div',
                      { style: { display: 'inline-flex', gap: '4px' } },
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
                  visible && windows.length > 0
                    ? h(
                        'div',
                        { className: 'dsh-mq-win-toggles' },
                        windows.map((win) => {
                          const wVisible = !hiddenWindows.has(windowKeyOf(item.id, win.id));
                          const label = win.label || shortWindowTag(win);
                          return h(
                            'label',
                            { key: win.id, className: 'dsh-mq-toggle', style: { fontSize: '12px' } },
                            h('input', {
                              type: 'checkbox',
                              checked: wVisible,
                              disabled: snap.saving,
                              onChange: (e) => toggleWindowVisibility(item.id, win.id, e.target.checked),
                            }),
                            h('span', null, label),
                          );
                        }),
                      )
                    : null,
                );
              }),
            ),
      ),

      // Card 3: Provider Sources & Credentials
      h(
        'section',
        { className: 'dsh-mq-card' },
        h(
          'div',
          { className: 'dsh-mq-row' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-btn',
              onClick: () => setShowProviders((v) => !v),
            },
            `${showProviders ? '▾' : '▸'} 数据源与凭据配置（已启用 ${enabledCount}/${providers.length}）`,
          ),
          h('span', { className: 'dsh-mq-prov-desc' }, '自动复用 DSH 凭据库，无需重复填写已有 Key'),
        ),
        showProviders
          ? h(
              'div',
              { className: 'dsh-mq-prov-list' },
              providers.map((prov) => {
                const isEditing = editingId === prov.id;
                const cred = prov.credential || { configured: false, source: 'none', mask: '' };
                const canConfigure = Boolean(prov.pluginCredentialRef || prov.hasBaseUrl);

                return h(
                  'div',
                  { key: prov.id, className: 'dsh-mq-prov-item' },
                  h(
                    'div',
                    { className: 'dsh-mq-row' },
                    h(
                      'label',
                      { className: 'dsh-mq-toggle' },
                      h('input', {
                        type: 'checkbox',
                        checked: Boolean(prov.enabled),
                        disabled: snap.saving,
                        onChange: (e) =>
                          store
                            .updateConfig({ providers: { [prov.id]: { enabled: e.target.checked } } })
                            .catch(() => {}),
                      }),
                      h('span', { style: { fontWeight: 500 } }, prov.label),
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
                  ),
                  h('div', { className: 'dsh-mq-prov-desc' }, prov.description),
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
              }),
            )
          : null,
      ),
    );
  };
}
