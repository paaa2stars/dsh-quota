/**
 * Client-side localization for `dsh-quota` (Simplified Chinese & English).
 *
 * Follows DSH's official `@deepseek-ai/dsh-client-locale` service (`ctx.locale`)
 * so all views (floating card, sidebar, bottom bar, settings page, and settings nav label)
 * update live whenever the user switches the DSH UI language.
 */

const I18N_NAMESPACE = 'dshQuota';

const MESSAGES = {
  zh: {
    pluginTitle: '模型额度',
    overviewAria: '模型额度总览',
    detailsAria: '模型额度详情',
    settingsAria: '模型额度设置',
    expandTitle: '展开模型额度',
    openSettings: '打开设置',
    refreshQuotas: '刷新额度',
    refreshing: '刷新中…',
    collapse: '收起',
    close: '关闭',
    displayOptions: '显示选项',
    placementLabel: '显示位置',
    placementDesc: '选择额度面板的显示位置',
    placementSidebar: '侧栏',
    placementBottom: '底栏',
    placementCorner: '浮窗',
    placementOff: '隐藏',
    displayModeLabel: '显示方式',
    displayModeDesc: '选择额度比例的显示方式',
    modeRemaining: '剩余',
    modeUsed: '已用',
    modeRemainingTooltip: '显示剩余比例',
    modeUsedTooltip: '显示已用比例',
    showRatioLabel: '显示比例数值',
    showRatioDesc: '在圆环下方常驻显示具体用量（如 0 / 12000），有重置时间时一并显示',
    autoRefreshTurnLabel: '会话完成后刷新',
    autoRefreshTurnDesc: '每次会话完成后刷新所用模型的额度',
    periodicRefreshLabel: '定时刷新',
    periodicRefreshDesc: '按固定间隔刷新已勾选额度项所属数据源',
    intervalOff: '关闭',
    interval1m: '每 1 分钟',
    interval5m: '每 5 分钟',
    interval15m: '每 15 分钟',
    interval1h: '每 1 小时',
    interval6h: '每 6 小时',
    interval1d: '每 1 天',
    groupGeneral: '常规',
    groupItems: '额度项',
    groupItemsSub: '勾选要在面板显示的额度项与窗口，支持编辑别名和排序',
    groupSources: '数据源',
    groupSourcesSub: '默认复用 DSH 凭据库，也可配置独立凭据',
    enableSourceFirst: '请先在下方启用数据源',
    itemsSummary: '已勾选 {checked} / {total} 个额度项',
    itemsAllChecked: '全部额度项均已勾选',
    itemsShowingAll: '当前显示全部额度项',
    itemsShowingChecked: '当前仅显示已勾选额度项，展开可管理全部',
    itemsClickToSelect: '点击展开选择要显示的额度项',
    showCheckedOnly: '仅显示已勾选',
    showAll: '显示全部',
    sourcesSummary: '已启用 {enabled} / {total} 个数据源',
    sourcesAllEnabled: '全部数据源均已启用',
    sourcesPriorityHint: '已启用与已配置凭据的数据源优先置顶',
    sourcesShowingEnabled: '当前仅显示已启用数据源，展开可添加其他数据源',
    sourcesClickToSelect: '点击展开选择要启用的数据源',
    showEnabledOnly: '仅显示已启用',
    aliasPlaceholder: '输入别名，留空恢复默认',
    aliasTitle: '显示在面板上的名称，回车保存，留空恢复默认',
    editAlias: '编辑别名',
    cancelEditAlias: '取消编辑别名',
    editAliasOf: '编辑 {name} 别名',
    moveUp: '上移',
    moveDown: '下移',
    configure: '配置',
    enableSourceAria: '启用 {label}',
    gatewayUrlPlaceholder: '网关地址（留空则自动读取 DSH 配置）',
    credentialPlaceholder: '输入独立 API Key / Token（保存为 {ref}）',
    save: '保存',
    clearCustomCredential: '清除独立凭据',
    emptyOverviewHint: '暂无额度项。可点击上方齿轮进入「设置 → 模型额度」启用数据源。',
    refreshSourceTitle: '刷新数据源：{name}',
    loading: '加载中…',
    querying: '查询中…',
    noData: '暂无数据',
    noItems: '暂无额度项',
    noQuotaData: '暂无额度数据',
    unconfiguredHint: '未配置凭据，请在下方配置',
    statusErrorShort: '异常',
    refreshFailed: '刷新失败',
    staleBanner: '刷新失败，显示上次数据：{reason}',
    retryLater: '请稍后重试',
    clickForDetails: '（点击查看详情）',
    staleTooltipSuffix: ' · 刷新失败，显示上次数据',
    scrollLeft: '向左滚动',
    scrollRight: '向右滚动',
    resettingSoon: '即将重置',
    resetsIn: '{duration} 后重置',
    justNow: '刚刚',
    minutesAgo: '{n}m 前',
    hoursAgo: '{n}h 前',
    daysAgo: '{n}d 前',
    credSignedOut: '未登录',
    credNotConfigured: '未配置',
    credLocalPool: '本地账号池',
    credDshAccount: 'DSH 账号登录',
    credCustomWithRef: '独立凭据 · {ref}',
    credCustom: '已配置独立凭据',
    credEnvWithRef: '环境变量 · {ref}',
    credEnv: '环境变量',
    credClaudeSettingsWithRef: 'Claude 设置 · {ref}',
    credLocalLoginWithRef: '本地登录 · {ref}',
    credLocalLogin: '本地登录',
    credDshSignIn: 'DSH 登录',
    credDshWithRef: 'DSH 凭据 · {ref}',
    credDsh: 'DSH 凭据',
    unlimited: '无限',
  },
  en: {
    pluginTitle: 'Model quotas',
    overviewAria: 'Model quotas overview',
    detailsAria: 'Model quota details',
    settingsAria: 'Model quotas settings',
    expandTitle: 'Expand model quotas',
    openSettings: 'Open settings',
    refreshQuotas: 'Refresh quotas',
    refreshing: 'Refreshing…',
    collapse: 'Collapse',
    close: 'Close',
    displayOptions: 'Display options',
    placementLabel: 'Placement',
    placementDesc: 'Choose where the quota panel appears',
    placementSidebar: 'Sidebar',
    placementBottom: 'Bottom',
    placementCorner: 'Floating',
    placementOff: 'Hidden',
    displayModeLabel: 'Display mode',
    displayModeDesc: 'Choose whether rings show remaining or used quota',
    modeRemaining: 'Remaining',
    modeUsed: 'Used',
    modeRemainingTooltip: 'Show remaining percentage',
    modeUsedTooltip: 'Show used percentage',
    showRatioLabel: 'Show usage values',
    showRatioDesc: 'Always show exact usage (e.g. 0 / 12000) under rings, alongside reset countdowns',
    autoRefreshTurnLabel: 'Refresh after turn',
    autoRefreshTurnDesc: 'Refresh quotas for the active model after each agent turn finishes',
    periodicRefreshLabel: 'Auto-refresh',
    periodicRefreshDesc: 'Periodically refresh sources that have checked quota items',
    intervalOff: 'Off',
    interval1m: 'Every 1 min',
    interval5m: 'Every 5 min',
    interval15m: 'Every 15 min',
    interval1h: 'Every 1 hour',
    interval6h: 'Every 6 hours',
    interval1d: 'Every 1 day',
    groupGeneral: 'General',
    groupItems: 'Quota items',
    groupItemsSub: 'Select items and windows to show, rename aliases, or reorder them',
    groupSources: 'Data sources',
    groupSourcesSub: 'Reuses DSH credentials by default, or configure a custom credential',
    enableSourceFirst: 'Enable a data source below first',
    itemsSummary: '{checked} / {total} quota items selected',
    itemsAllChecked: 'All quota items are selected',
    itemsShowingAll: 'Showing all quota items',
    itemsShowingChecked: 'Showing selected items only; expand to manage all',
    itemsClickToSelect: 'Expand to select quota items to display',
    showCheckedOnly: 'Selected only',
    showAll: 'Show all',
    sourcesSummary: '{enabled} / {total} data sources enabled',
    sourcesAllEnabled: 'All data sources are enabled',
    sourcesPriorityHint: 'Enabled and configured sources appear first',
    sourcesShowingEnabled: 'Showing enabled sources only; expand to add more',
    sourcesClickToSelect: 'Expand to choose data sources to enable',
    showEnabledOnly: 'Enabled only',
    aliasPlaceholder: 'Custom alias (leave empty to reset)',
    aliasTitle: 'Display name shown on panels. Press Enter to save; leave empty to reset.',
    editAlias: 'Edit alias',
    cancelEditAlias: 'Cancel editing alias',
    editAliasOf: 'Edit alias for {name}',
    moveUp: 'Move up',
    moveDown: 'Move down',
    configure: 'Configure',
    enableSourceAria: 'Enable {label}',
    gatewayUrlPlaceholder: 'Gateway URL (leave empty to auto-detect from DSH)',
    credentialPlaceholder: 'Enter custom API key / token (saved as {ref})',
    save: 'Save',
    clearCustomCredential: 'Clear custom credential',
    emptyOverviewHint: 'No quota items yet. Click the gear icon above to open Settings → Model quotas and enable a data source.',
    refreshSourceTitle: 'Refresh source: {name}',
    loading: 'Loading…',
    querying: 'Fetching…',
    noData: 'No data',
    noItems: 'No quota items',
    noQuotaData: 'No quota data',
    unconfiguredHint: 'Not configured. Set up credentials below.',
    statusErrorShort: 'Error',
    refreshFailed: 'Refresh failed',
    staleBanner: 'Refresh failed, showing previous data: {reason}',
    retryLater: 'Please try again later',
    clickForDetails: ' (click for details)',
    staleTooltipSuffix: ' · Refresh failed, showing previous data',
    scrollLeft: 'Scroll left',
    scrollRight: 'Scroll right',
    resettingSoon: 'Resetting soon',
    resetsIn: 'Resets in {duration}',
    justNow: 'Just now',
    minutesAgo: '{n}m ago',
    hoursAgo: '{n}h ago',
    daysAgo: '{n}d ago',
    credSignedOut: 'Signed out',
    credNotConfigured: 'Not configured',
    credLocalPool: 'Local pool',
    credDshAccount: 'DSH account',
    credCustomWithRef: 'Custom · {ref}',
    credCustom: 'Custom credential',
    credEnvWithRef: 'Env · {ref}',
    credEnv: 'Env var',
    credClaudeSettingsWithRef: 'Claude settings · {ref}',
    credLocalLoginWithRef: 'Local login · {ref}',
    credLocalLogin: 'Local login',
    credDshSignIn: 'DSH sign-in',
    credDshWithRef: 'DSH · {ref}',
    credDsh: 'DSH credential',
    unlimited: 'Unlimited',
  },
};

const PROVIDER_EN_META = {
  'agy-link': {
    label: 'Antigravity',
    shortLabel: 'Antigravity',
    description: 'Automatically reads signed-in Antigravity accounts (Gemini / Claude 5-hour & weekly quotas)',
  },
  magpie: {
    label: 'Magpie Gateway',
    shortLabel: 'Magpie',
    description: 'Automatically reads quota cards from the Magpie gateway configured in DSH',
  },
  'deepseek-account': {
    label: 'DeepSeek Account',
    shortLabel: 'DeepSeek Account',
    description: 'Automatically reads the signed-in DSH DeepSeek account balance (total / cash / bonus)',
  },
  deepseek: {
    label: 'DeepSeek API',
    shortLabel: 'DeepSeek API',
    description: 'DeepSeek Open Platform API account balance (total / cash / bonus)',
  },
  'zai-cn': {
    label: 'Zhipu GLM (CN)',
    shortLabel: 'Zhipu GLM',
    description: 'Zhipu BigModel (open.bigmodel.cn) 5-hour & weekly quotas',
  },
  zai: {
    label: 'Z.ai (Global)',
    shortLabel: 'Z.ai',
    description: 'Z.ai Global (api.z.ai) 5-hour & weekly quotas',
  },
  kimi: {
    label: 'Kimi Code',
    shortLabel: 'Kimi',
    description: 'Kimi Code subscription 5-hour / weekly / monthly quotas (global)',
  },
  'moonshot-cn': {
    label: 'Moonshot Balance (CN)',
    shortLabel: 'Moonshot CN',
    description: 'Moonshot Open Platform (moonshot.cn) CNY balance',
  },
  moonshot: {
    label: 'Moonshot Balance (Global)',
    shortLabel: 'Moonshot Global',
    description: 'Moonshot AI Global (moonshot.ai) USD balance',
  },
  anthropic: {
    label: 'Claude Pro / Max',
    shortLabel: 'Claude',
    description: 'Claude Pro / Max subscription quotas (automatically reads DSH or local Claude sign-in)',
  },
  codex: {
    label: 'Codex / ChatGPT',
    shortLabel: 'Codex',
    description: 'ChatGPT Plus / Pro 5-hour & weekly quotas (automatically reads DSH or local Codex sign-in)',
  },
  'minimax-cn': {
    label: 'MiniMax (CN)',
    shortLabel: 'MiniMax CN',
    description: 'MiniMax China (minimaxi.com) subscription quotas',
  },
  minimax: {
    label: 'MiniMax (Global)',
    shortLabel: 'MiniMax Global',
    description: 'MiniMax Global (minimax.io) subscription quotas',
  },
  openrouter: {
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    description: 'OpenRouter prepaid credit balance and usage ratio',
  },
  siliconflow: {
    label: 'SiliconFlow',
    shortLabel: 'SiliconFlow',
    description: 'SiliconFlow account balance',
  },
  commandcode: {
    label: 'CommandCode',
    shortLabel: 'CommandCode',
    description: 'CommandCode 5-hour / weekly quotas and monthly credits',
  },
  clinepass: {
    label: 'Cline Pass',
    shortLabel: 'Cline',
    description: 'Cline Pass 5-hour / weekly / monthly quotas',
  },
  'ollama-cloud': {
    label: 'Ollama Cloud',
    shortLabel: 'Ollama',
    description: 'Ollama Cloud account balance',
  },
  openkodo: {
    label: 'OpenKodo',
    shortLabel: 'OpenKodo',
    description: 'OpenKodo subscription quotas',
  },
  'github-copilot': {
    label: 'GitHub Copilot',
    shortLabel: 'Copilot',
    description: 'GitHub Copilot monthly premium requests quota (automatically reads DSH GitHub sign-in)',
  },
  'opencode-go': {
    label: 'OpenCode Go',
    shortLabel: 'OpenCode Go',
    description: 'OpenCode Go subscription 5-hour / weekly / monthly quotas',
  },
  mistral: {
    label: 'Mistral',
    shortLabel: 'Mistral',
    description: 'Mistral API monthly budget and Vibe 5-hour / weekly / monthly quotas',
  },
  xiaomi: {
    label: 'Xiaomi MiMo Balance',
    shortLabel: 'MiMo Balance',
    description: 'Xiaomi MiMo Open Platform account balance (total / cash / bonus)',
  },
  'xiaomi-plan-cn': {
    label: 'Xiaomi Token Plan (CN)',
    shortLabel: 'MiMo Plan',
    description: 'Xiaomi MiMo Token Plan (China) credit quota for the current cycle',
  },
  'xiaomi-plan-sgp': {
    label: 'Xiaomi Token Plan (Singapore)',
    shortLabel: 'MiMo Plan',
    description: 'Xiaomi MiMo Token Plan (Singapore) credit quota for the current cycle',
  },
  'xiaomi-plan-ams': {
    label: 'Xiaomi Token Plan (Amsterdam)',
    shortLabel: 'MiMo Plan',
    description: 'Xiaomi MiMo Token Plan (Amsterdam) credit quota for the current cycle',
  },
  huggingface: {
    label: 'Hugging Face',
    shortLabel: 'Hugging Face',
    description: 'Hugging Face inference credit balance (token needs billing read permission)',
  },
  radius: {
    label: 'Radius',
    shortLabel: 'Radius',
    description: 'Radius available account balance',
  },
  'vercel-ai-gateway': {
    label: 'Vercel AI Gateway',
    shortLabel: 'Vercel',
    description: 'Vercel AI Gateway credit balance and Token Pass 5-hour window',
  },
};

const HOST_MESSAGE_EN_MAP = {
  请求超时: 'Request timed out',
  网络请求失败: 'Network request failed',
  请求失败: 'Request failed',
  刷新失败: 'Refresh failed',
  查询失败: 'Query failed',
  未配置凭据: 'Not configured',
  暂无额度数据: 'No quota data',
  '接口返回成功，但未识别到额度数据': 'Response succeeded, but no quota data was recognized',
  未能解析额度响应: 'Could not parse quota response',
  '未检测到 Antigravity 已登录账号': 'No signed-in Antigravity account detected',
  'Antigravity 登录已过期，请重新登录': 'Antigravity sign-in expired. Please sign in again.',
  'DSH DeepSeek 账号服务不可用': 'DSH DeepSeek account service is unavailable',
  '请先在 DSH 中登录 DeepSeek 账号': 'Please sign in to your DeepSeek account in DSH first',
  'DeepSeek 账号未登录或登录已过期': 'DeepSeek account is signed out or session expired',
  '获取 DeepSeek 账号余额失败': 'Failed to fetch DeepSeek account balance',
  '未配置 Magpie 网关地址': 'Magpie gateway URL is not configured',
  'Magpie 凭据认证失败': 'Magpie credential authentication failed',
  'Magpie 暂无额度卡片': 'No quota cards returned by Magpie',
  'Claude 登录已过期，请重新登录': 'Claude sign-in expired. Please sign in again.',
  'Codex 登录已过期，请重新登录': 'Codex sign-in expired. Please sign in again.',
  'GitHub 令牌无效：需要 GitHub OAuth 令牌（如 `gh auth token`），不支持个人访问令牌':
    'Invalid GitHub token: requires a GitHub OAuth token (e.g. `gh auth token`); personal access tokens are not supported',
  '密钥无效，或该密钥没有 OpenCode Go 订阅': 'Invalid API key, or this key does not have an OpenCode Go subscription',
  'API Key 无效，或没有查看预算的权限': 'Invalid API key, or it lacks permission to view billing budgets',
  'Token 无效，或没有账单读取权限': 'Invalid token, or it lacks billing read permission',
  '无法从密钥中识别 Radius 组织': 'Could not identify a Radius organization from the key',
};

let localeServiceRef = null;
let localeOverride = null;
const localeListeners = new Set();

function emitLocaleChange() {
  for (const fn of localeListeners) {
    try {
      fn();
    } catch {
      // Isolate listener errors.
    }
  }
}

function normalizeLocaleId(raw) {
  if (typeof raw !== 'string') return '';
  const lower = raw.trim().toLowerCase();
  if (!lower) return '';
  return lower.startsWith('zh') ? 'zh' : 'en';
}

export function getActiveLocale() {
  if (localeOverride) return normalizeLocaleId(localeOverride) || 'en';
  try {
    const snap = localeServiceRef?.getSnapshot?.();
    const active = snap?.active ?? snap?.locale ?? snap?.lang;
    const norm = normalizeLocaleId(active);
    if (norm) return norm;
  } catch {
    // Ignore locale service read errors.
  }
  if (typeof window !== 'undefined') {
    const htmlLang = normalizeLocaleId(typeof document !== 'undefined' ? document?.documentElement?.lang : '');
    if (htmlLang) return htmlLang;
    const navLang = normalizeLocaleId(typeof navigator !== 'undefined' ? navigator?.language : '');
    if (navLang) return navLang;
    return 'en';
  }
  return 'zh';
}

export function isZhLocale() {
  return getActiveLocale() === 'zh';
}

export function setLocaleOverride(next) {
  const normalized = next ? normalizeLocaleId(next) : null;
  if (localeOverride === normalized) return;
  localeOverride = normalized;
  emitLocaleChange();
}

export function attachLocaleService(service) {
  if (!service) return () => {};
  localeServiceRef = service;
  const cleanups = [];

  if (typeof service.register === 'function') {
    try {
      const offZh = service.register(I18N_NAMESPACE, 'zh', MESSAGES.zh);
      if (typeof offZh === 'function') cleanups.push(offZh);
    } catch {
      // Ignore registration error on incompatible hosts.
    }
    try {
      const offEn = service.register(I18N_NAMESPACE, 'en', MESSAGES.en);
      if (typeof offEn === 'function') cleanups.push(offEn);
    } catch {
      // Ignore registration error on incompatible hosts.
    }
  }

  if (typeof service.subscribe === 'function') {
    try {
      const offSub = service.subscribe(() => emitLocaleChange());
      if (typeof offSub === 'function') cleanups.push(offSub);
    } catch {
      // Ignore subscription error.
    }
  }

  emitLocaleChange();

  return () => {
    for (const off of cleanups) {
      try {
        off();
      } catch {
        // Ignore cleanup errors.
      }
    }
    if (localeServiceRef === service) {
      localeServiceRef = null;
      emitLocaleChange();
    }
  };
}

export function subscribeLocale(listener) {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

export function useLocale(React) {
  return React.useSyncExternalStore(subscribeLocale, getActiveLocale, getActiveLocale);
}

export function t(key, params) {
  const lang = getActiveLocale();
  const dict = MESSAGES[lang] || MESSAGES.en;
  let text = dict[key] ?? MESSAGES.en[key] ?? key;
  if (params && typeof params === 'object') {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

export function localizeProviderMeta(prov) {
  if (!prov || typeof prov !== 'object' || isZhLocale()) return prov;
  const en = PROVIDER_EN_META[prov.id];
  if (!en) return prov;
  return {
    ...prov,
    label: en.label,
    shortLabel: en.shortLabel,
    description: en.description,
  };
}

export function localizeProviderLabel(sourceId, fallback = '') {
  if (!isZhLocale()) {
    const en = PROVIDER_EN_META[sourceId];
    if (en?.label) return en.label;
  }
  return fallback || sourceId || '';
}

export function localizeProviderShortLabel(sourceId, fallback = '') {
  if (!isZhLocale()) {
    const en = PROVIDER_EN_META[sourceId];
    if (en?.shortLabel) return en.shortLabel;
  }
  return fallback || sourceId || '';
}

export function localizeItemLabel(item, preferShort = false) {
  const raw = preferShort
    ? item?.shortLabel || item?.groupLabel || ''
    : item?.groupLabel || item?.shortLabel || '';
  if (isZhLocale()) return raw;

  const providerId =
    item?.provider ||
    (typeof item?.id === 'string' && item.id.endsWith(':default') ? item.id.slice(0, -':default'.length) : '');
  if (item?.id === `${providerId}:default` && PROVIDER_EN_META[providerId]) {
    return preferShort ? PROVIDER_EN_META[providerId].shortLabel : PROVIDER_EN_META[providerId].label;
  }
  if (typeof raw === 'string' && raw.includes('账号 ')) {
    return raw.replace(/账号\s+(\d+)/g, 'Account $1');
  }
  return raw;
}

export function localizeWindowText(text) {
  const s = String(text ?? '').trim();
  if (!s) return '';
  if (!isZhLocale() && s === '无限') return MESSAGES.en.unlimited;
  return s;
}

export function localizeHostMessage(message) {
  const raw = String(message ?? '').trim();
  if (!raw || isZhLocale()) return raw;
  if (HOST_MESSAGE_EN_MAP[raw]) return HOST_MESSAGE_EN_MAP[raw];

  const authMatch = raw.match(/^凭据认证失败\s*\(HTTP\s*(\d+)\)$/);
  if (authMatch) return `Credential authentication failed (HTTP ${authMatch[1]})`;

  const redirectMatch = raw.match(/^拒绝重定向\s*\(HTTP\s*(\d+)\)$/);
  if (redirectMatch) return `Redirect rejected (HTTP ${redirectMatch[1]})`;

  const missingCredMatch = raw.match(/^未配置凭据\s*\(([^)]+)\)$/);
  if (missingCredMatch) return `Credential not configured (${missingCredMatch[1]})`;

  const unsupportedMatch = raw.match(/^不支持的数据源[:：]\s*(.+)$/);
  if (unsupportedMatch) return `Unsupported data source: ${unsupportedMatch[1]}`;

  return raw;
}
