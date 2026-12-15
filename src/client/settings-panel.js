/**
 * Clean settings card mounted in DSH's official `settings.models.footer` slot ("设置 → 模型").
 */

export function createSettingsPanelComponent(React, store) {
  const h = React.createElement;

  return function ModelQuotaSettingsCard() {
    const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const [expanded, setExpanded] = React.useState(false);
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
      'section',
      { className: 'dsh-mq-card', 'aria-label': '模型订阅额度设置' },
      h(
        'div',
        { className: 'dsh-mq-card-head' },
        h(
          'div',
          null,
          h('h3', { className: 'dsh-mq-card-title' }, '模型订阅额度'),
          h(
            'p',
            { className: 'dsh-mq-card-sub' },
            '在窗口底部状态栏常驻显示各模型订阅剩余额度，并在每次会话结束后自动刷新所用模型的额度。',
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
          anyRefreshing ? '刷新中…' : '立即刷新',
        ),
      ),

      snap.error ? h('div', { className: 'dsh-mq-error-text', style: { marginBottom: '8px' } }, snap.error) : null,

      // General toggles
      h(
        'div',
        { className: 'dsh-mq-section' },
        h(
          'div',
          { className: 'dsh-mq-row' },
          h(
            'label',
            { className: 'dsh-mq-toggle' },
            h('input', {
              type: 'checkbox',
              checked: cfg.showBar !== false,
              disabled: snap.saving,
              onChange: (e) => store.updateConfig({ showBar: e.target.checked }).catch(() => {}),
            }),
            h('span', null, '显示底部常驻额度栏'),
          ),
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
            h('span', null, '会话完成后自动刷新所用模型额度'),
          ),
        ),
        h(
          'div',
          { className: 'dsh-mq-row' },
          h(
            'div',
            { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
            h('span', { style: { fontSize: '12.5px' } }, '百分比显示'),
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

      // Providers list
      h(
        'div',
        { className: 'dsh-mq-section' },
        h(
          'div',
          { className: 'dsh-mq-row' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-btn',
              onClick: () => setExpanded((v) => !v),
            },
            `${expanded ? '▾' : '▸'} 订阅渠道配置（已启用 ${enabledCount}/${providers.length}）`,
          ),
          h('span', { className: 'dsh-mq-prov-desc' }, '自动复用 DSH 凭据库，无需重复填写已有 Key'),
        ),
        expanded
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
