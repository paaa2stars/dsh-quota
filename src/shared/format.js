/**
 * Shared provider metadata, normalization, and formatting utilities.
 */

export const PROVIDER_CATALOG = [
  {
    id: 'agy-link',
    label: 'Antigravity',
    shortLabel: 'Antigravity',
    kind: 'local-pool',
    credentialRefs: [],
    description: '自动读取 Antigravity 已登录账号（Gemini / Claude 5小时与周额度）',
  },
  {
    id: 'magpie',
    label: 'Magpie 网关',
    shortLabel: 'Magpie',
    kind: 'gateway',
    credentialRefs: ['MAGPIE_GATEWAY_KEY'],
    piAiProviderIds: ['magpie'],
    description: '自动读取 DSH 中已配置的 Magpie 网关额度卡片',
    hasBaseUrl: true,
  },
  {
    id: 'deepseek-account',
    label: 'DeepSeek 账号',
    shortLabel: 'DeepSeek 账号',
    kind: 'account-balance',
    credentialRefs: [],
    description: '自动读取 DSH 已登录 DeepSeek 账号余额（总额 / 余额 / 赠金）',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek API',
    shortLabel: 'DeepSeek API',
    kind: 'balance',
    credentialRefs: ['DEEPSEEK_API_KEY'],
    piAiProviderIds: ['deepseek'],
    pluginCredentialRef: 'DSH_QUOTA_DEEPSEEK_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_DEEPSEEK_KEY',
    description: 'DeepSeek 开放平台 API 账户余额（总额 / 余额 / 赠金）',
  },
  {
    id: 'zai-cn',
    label: '智谱 GLM（国内）',
    shortLabel: '智谱 GLM',
    kind: 'coding-plan',
    credentialRefs: ['ZAI_CODING_CN_API_KEY', 'BIGMODEL_API_KEY', 'ZHIPU_API_KEY'],
    piAiProviderIds: ['zai-coding-cn'],
    pluginCredentialRef: 'DSH_QUOTA_ZAI_CN_KEY',
    description: '智谱 BigModel（open.bigmodel.cn）5小时与周额度',
  },
  {
    id: 'zai',
    label: 'Z.ai（海外）',
    shortLabel: 'Z.ai',
    kind: 'coding-plan',
    credentialRefs: ['ZAI_API_KEY'],
    piAiProviderIds: ['zai'],
    pluginCredentialRef: 'DSH_QUOTA_ZAI_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_ZAI_KEY',
    description: 'Z.ai 海外版（api.z.ai）5小时与周额度',
  },
  {
    id: 'kimi',
    label: 'Kimi Code',
    shortLabel: 'Kimi',
    kind: 'coding-plan',
    credentialRefs: ['KIMI_CODING_API_KEY', 'KIMI_CODING_KEY', 'KIMI_API_KEY'],
    piAiProviderIds: ['kimi-coding'],
    pluginCredentialRef: 'DSH_QUOTA_KIMI_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_KIMI_KEY',
    description: 'Kimi Code 订阅套餐 5小时 / 周 / 月额度（全球统一）',
  },
  {
    id: 'moonshot-cn',
    label: 'Moonshot 余额（国内）',
    shortLabel: 'Moonshot 国内',
    kind: 'balance',
    credentialRefs: ['MOONSHOT_CN_API_KEY', 'MOONSHOT_API_KEY'],
    piAiProviderIds: ['moonshotai-cn'],
    pluginCredentialRef: 'DSH_QUOTA_MOONSHOT_CN_KEY',
    description: '月之暗面开放平台（moonshot.cn）人民币余额',
  },
  {
    id: 'moonshot',
    label: 'Moonshot 余额（海外）',
    shortLabel: 'Moonshot 海外',
    kind: 'balance',
    credentialRefs: ['MOONSHOT_AI_API_KEY', 'MOONSHOT_GLOBAL_API_KEY', 'MOONSHOT_API_KEY'],
    piAiProviderIds: ['moonshotai'],
    pluginCredentialRef: 'DSH_QUOTA_MOONSHOT_KEY',
    description: 'Moonshot AI 海外版（moonshot.ai）美元余额',
  },
  {
    id: 'anthropic',
    label: 'Claude Pro / Max',
    shortLabel: 'Claude',
    kind: 'coding-plan',
    credentialRefs: ['ANTHROPIC_OAUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN'],
    // Only a subscription login has usage to show: an Anthropic API key is pay-as-you-go.
    piAiProviderIds: ['anthropic'],
    oauthOnly: true,
    pluginCredentialRef: 'DSH_QUOTA_ANTHROPIC_TOKEN',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_ANTHROPIC_TOKEN',
    description: 'Claude Pro / Max 订阅额度（自动读取本机已登录的 Claude 账号）',
  },
  {
    id: 'codex',
    label: 'Codex / ChatGPT',
    shortLabel: 'Codex',
    kind: 'coding-plan',
    credentialRefs: ['OPENAI_CODEX_API_KEY'],
    // ChatGPT sign-in only: there is no API key for the subscription quota endpoint.
    piAiProviderIds: ['openai-codex'],
    oauthOnly: true,
    pluginCredentialRef: 'DSH_QUOTA_CODEX_TOKEN',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_CODEX_TOKEN',
    description: 'ChatGPT Plus / Pro 5小时与周额度（自动读取已登录的 Codex / ChatGPT 账号）',
  },
  {
    id: 'minimax-cn',
    label: 'MiniMax（国内）',
    shortLabel: 'MiniMax 国内',
    kind: 'coding-plan',
    credentialRefs: ['MINIMAX_CN_API_KEY'],
    piAiProviderIds: ['minimax-cn'],
    pluginCredentialRef: 'DSH_QUOTA_MINIMAX_CN_KEY',
    description: 'MiniMax 国内版（minimaxi.com）订阅套餐额度',
  },
  {
    id: 'minimax',
    label: 'MiniMax（海外）',
    shortLabel: 'MiniMax 海外',
    kind: 'coding-plan',
    credentialRefs: ['MINIMAX_API_KEY'],
    piAiProviderIds: ['minimax'],
    pluginCredentialRef: 'DSH_QUOTA_MINIMAX_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_MINIMAX_KEY',
    description: 'MiniMax 海外版（minimax.io）订阅套餐额度',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    kind: 'balance',
    credentialRefs: ['OPENROUTER_API_KEY'],
    piAiProviderIds: ['openrouter'],
    pluginCredentialRef: 'DSH_QUOTA_OPENROUTER_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_OPENROUTER_KEY',
    description: 'OpenRouter 预付积分余额与使用比例',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    shortLabel: '硅基流动',
    kind: 'balance',
    credentialRefs: ['SILICONFLOW_API_KEY'],
    pluginCredentialRef: 'DSH_QUOTA_SILICONFLOW_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_SILICONFLOW_KEY',
    description: '硅基流动账户余额',
  },
  {
    id: 'commandcode',
    label: 'CommandCode',
    shortLabel: 'CommandCode',
    kind: 'coding-plan',
    credentialRefs: ['COMMANDCODE_API_KEY'],
    pluginCredentialRef: 'DSH_QUOTA_COMMANDCODE_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_COMMANDCODE_KEY',
    description: 'CommandCode 5小时 / 周额度与月度积分',
  },
  {
    id: 'clinepass',
    label: 'Cline Pass',
    shortLabel: 'Cline',
    kind: 'coding-plan',
    credentialRefs: ['CLINE_PASS_API_KEY'],
    pluginCredentialRef: 'DSH_QUOTA_CLINEPASS_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_CLINEPASS_KEY',
    description: 'Cline Pass 5小时 / 周 / 月额度',
  },
  {
    id: 'ollama-cloud',
    label: 'Ollama Cloud',
    shortLabel: 'Ollama',
    kind: 'balance',
    credentialRefs: ['OLLAMA_API_KEY'],
    pluginCredentialRef: 'DSH_QUOTA_OLLAMA_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_OLLAMA_KEY',
    description: 'Ollama Cloud 账户余额',
  },
  {
    id: 'openkodo',
    label: 'OpenKodo',
    shortLabel: 'OpenKodo',
    kind: 'coding-plan',
    credentialRefs: ['OPENKODO_API_KEY'],
    pluginCredentialRef: 'DSH_QUOTA_OPENKODO_KEY',
    legacyPluginCredentialRef: 'DSH_MODEL_QUOTA_OPENKODO_KEY',
    description: 'OpenKodo 订阅额度',
  },
  {
    id: 'github-copilot',
    label: 'GitHub Copilot',
    shortLabel: 'Copilot',
    kind: 'coding-plan',
    credentialRefs: ['COPILOT_GITHUB_TOKEN', 'GITHUB_COPILOT_API_KEY'],
    piAiProviderIds: ['github-copilot'],
    pluginCredentialRef: 'DSH_QUOTA_GITHUB_COPILOT_TOKEN',
    description: 'GitHub Copilot 本月高级请求额度（自动读取 DSH 已登录的 GitHub 账号）',
  },
  {
    id: 'opencode-go',
    label: 'OpenCode Go',
    shortLabel: 'OpenCode Go',
    kind: 'coding-plan',
    credentialRefs: ['OPENCODE_API_KEY', 'OPENCODE_GO_API_KEY'],
    piAiProviderIds: ['opencode-go'],
    pluginCredentialRef: 'DSH_QUOTA_OPENCODE_GO_KEY',
    description: 'OpenCode Go 订阅的 5 小时 / 周 / 月额度',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    shortLabel: 'Mistral',
    kind: 'coding-plan',
    credentialRefs: ['MISTRAL_API_KEY'],
    piAiProviderIds: ['mistral'],
    pluginCredentialRef: 'DSH_QUOTA_MISTRAL_KEY',
    description: 'Mistral API 月度预算与 Vibe 5 小时 / 周 / 月额度',
  },
  {
    id: 'xiaomi',
    label: '小米 MiMo 余额',
    shortLabel: 'MiMo 余额',
    kind: 'balance',
    credentialRefs: ['XIAOMI_API_KEY'],
    piAiProviderIds: ['xiaomi'],
    pluginCredentialRef: 'DSH_QUOTA_XIAOMI_KEY',
    description: '小米 MiMo 开放平台账户余额（总额 / 余额 / 赠金）',
  },
  {
    id: 'xiaomi-plan-cn',
    label: '小米 Token Plan（国内）',
    shortLabel: 'MiMo 套餐',
    kind: 'coding-plan',
    credentialRefs: ['XIAOMI_TOKEN_PLAN_CN_API_KEY'],
    piAiProviderIds: ['xiaomi-token-plan-cn'],
    pluginCredentialRef: 'DSH_QUOTA_XIAOMI_PLAN_CN_KEY',
    description: '小米 MiMo Token Plan 国内站本周期积分额度',
  },
  {
    id: 'xiaomi-plan-sgp',
    label: '小米 Token Plan（新加坡）',
    shortLabel: 'MiMo 套餐',
    kind: 'coding-plan',
    credentialRefs: ['XIAOMI_TOKEN_PLAN_SGP_API_KEY'],
    piAiProviderIds: ['xiaomi-token-plan-sgp'],
    pluginCredentialRef: 'DSH_QUOTA_XIAOMI_PLAN_SGP_KEY',
    description: '小米 MiMo Token Plan 新加坡站本周期积分额度',
  },
  {
    id: 'xiaomi-plan-ams',
    label: '小米 Token Plan（阿姆斯特丹）',
    shortLabel: 'MiMo 套餐',
    kind: 'coding-plan',
    credentialRefs: ['XIAOMI_TOKEN_PLAN_AMS_API_KEY'],
    piAiProviderIds: ['xiaomi-token-plan-ams'],
    pluginCredentialRef: 'DSH_QUOTA_XIAOMI_PLAN_AMS_KEY',
    description: '小米 MiMo Token Plan 阿姆斯特丹站本周期积分额度',
  },
  {
    id: 'huggingface',
    label: 'Hugging Face',
    shortLabel: 'Hugging Face',
    kind: 'balance',
    credentialRefs: ['HF_TOKEN', 'HUGGINGFACE_API_KEY'],
    piAiProviderIds: ['huggingface'],
    pluginCredentialRef: 'DSH_QUOTA_HUGGINGFACE_KEY',
    description: 'Hugging Face 推理积分余额（Token 需有账单读取权限）',
  },
  {
    id: 'radius',
    label: 'Radius',
    shortLabel: 'Radius',
    kind: 'balance',
    credentialRefs: ['RADIUS_API_KEY'],
    piAiProviderIds: ['radius'],
    pluginCredentialRef: 'DSH_QUOTA_RADIUS_KEY',
    description: 'Radius 账户可用余额',
  },
  {
    id: 'vercel-ai-gateway',
    label: 'Vercel AI Gateway',
    shortLabel: 'Vercel',
    kind: 'balance',
    credentialRefs: ['AI_GATEWAY_API_KEY', 'VERCEL_AI_GATEWAY_API_KEY'],
    piAiProviderIds: ['vercel-ai-gateway'],
    pluginCredentialRef: 'DSH_QUOTA_VERCEL_AI_GATEWAY_KEY',
    description: 'Vercel AI Gateway 积分余额与 Token Pass 5 小时窗口',
  },
];

export const PROVIDER_BY_ID = Object.fromEntries(PROVIDER_CATALOG.map((p) => [p.id, p]));

const DECIMAL_SCALE = 8;
const DECIMAL_UNIT = 10n ** BigInt(DECIMAL_SCALE);
const DECIMAL_CENT = 10n ** BigInt(DECIMAL_SCALE - 2);

/**
 * Parse a decimal string or number (including scientific notation like `0E-16`) into
 * a fixed-scale BigInt (`10^8` units) without floating-point precision loss.
 * Returns `null` when invalid.
 */
export function parseScaledDecimal(raw) {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  const s = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : '') : String(raw).trim();
  if (!s) return null;
  const m = s.match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i);
  if (!m) return null;
  const neg = m[1] === '-';
  const intPart = m[2] || '0';
  const fracPart = m[3] ?? m[4] ?? '';
  const exp = m[5] ? Number(m[5]) : 0;
  if (!Number.isSafeInteger(exp) || Math.abs(exp) > 100) return null;

  const digits = `${intPart}${fracPart}`.replace(/^0+/, '');
  if (!digits) return 0n;

  const shift = exp - fracPart.length + DECIMAL_SCALE;
  let scaled;
  if (shift >= 0) {
    scaled = BigInt(digits) * 10n ** BigInt(shift);
  } else {
    const divisor = 10n ** BigInt(-shift);
    scaled = BigInt(digits) / divisor;
    if (scaled === 0n) scaled = 1n; // Preserve non-zero sub-scale magnitude for `<¥0.01` display.
  }
  return neg ? -scaled : scaled;
}

/**
 * Format a fixed-scale BigInt balance (`10^8` units) using two-decimal / sub-cent rules.
 */
export function formatScaledCurrency(scaled, currency = 'CNY') {
  const sym = currency === 'USD' ? '$' : '¥';
  if (scaled === null || scaled === undefined) return `${sym}0.00`;
  if (scaled === 0n) return `${sym}0.00`;
  if (scaled < 0n) {
    const abs = -scaled;
    if (abs < DECIMAL_CENT) return `-${sym}0.01`;
    const cents = abs / DECIMAL_CENT;
    const whole = cents / 100n;
    const frac = String(cents % 100n).padStart(2, '0');
    return `-${sym}${whole}.${frac}`;
  }
  if (scaled < DECIMAL_CENT) return `<${sym}0.01`;
  const cents = scaled / DECIMAL_CENT;
  const whole = cents / 100n;
  const frac = String(cents % 100n).padStart(2, '0');
  return `${sym}${whole}.${frac}`;
}

/**
 * Build individually toggleable DeepSeek balance windows (`总额` / `余额` / `赠金`) per currency.
 */
export function buildDeepSeekBalanceWindows(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const multiCurrency = list.length > 1;
  const windows = [];

  for (const entry of list) {
    const currency = entry?.currency === 'USD' ? 'USD' : 'CNY';
    const suffix = currency === 'CNY' ? '' : `-${currency.toLowerCase()}`;
    const prefix = multiCurrency ? `${currency} ` : '';

    const hasTotal = entry?.totalScaled !== null && entry?.totalScaled !== undefined;
    const hasBalance = entry?.balanceScaled !== null && entry?.balanceScaled !== undefined;
    const hasBonus = entry?.bonusScaled !== null && entry?.bonusScaled !== undefined;

    if (hasTotal) {
      windows.push({
        id: `total${suffix}`,
        label: `${prefix}总额`,
        text: formatScaledCurrency(entry.totalScaled, currency),
        resetsAt: '',
      });
    }
    if (hasBalance) {
      windows.push({
        id: `balance${suffix}`,
        label: `${prefix}余额`,
        text: formatScaledCurrency(entry.balanceScaled, currency),
        resetsAt: '',
      });
    }
    if (hasBonus) {
      windows.push({
        id: `bonus${suffix}`,
        label: `${prefix}赠金`,
        text: formatScaledCurrency(entry.bonusScaled, currency),
        resetsAt: '',
      });
    }
  }

  return windows;
}

/** Clamp a 0-100 percentage to one decimal place. */
export function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

/** Normalize either 0..1 fraction or 0..100 percentage into 0..100 usedPercent. */
export function normalizePercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  const pct = n <= 1 ? n * 100 : n;
  return clampPercent(pct);
}

/** Normalize unix seconds / unix ms / ISO string into canonical ISO string (or ''). */
export function normalizeResetAt(value) {
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
    const asNum = Number(value);
    if (Number.isFinite(asNum) && asNum > 0) {
      return new Date(asNum > 1e12 ? asNum : asNum * 1000).toISOString();
    }
    return '';
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  return new Date(n > 1e12 ? n : n * 1000).toISOString();
}

/**
 * Format an ISO reset time as a compact duration string (e.g. "2h15m", "25m", "即将重置").
 */
export function formatResetDuration(iso, nowMs = Date.now()) {
  if (!iso) return '';
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return '';
  const diffMs = target - nowMs;
  if (diffMs <= 0) return '即将重置';
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const remMin = totalMinutes % 60;
  if (totalHours < 24) {
    return remMin > 0 ? `${totalHours}h${remMin}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d${remHours}h` : `${days}d`;
}

/**
 * Format an ISO reset time as a compact Chinese countdown (e.g. "2h15m 后重置").
 */
export function formatResetCountdown(iso, nowMs = Date.now()) {
  const dur = formatResetDuration(iso, nowMs);
  if (!dur) return '';
  return dur === '即将重置' ? dur : `${dur} 后重置`;
}

/**
 * Compute severity tone ('ok' | 'warn' | 'danger') from usedPercent (0..100).
 */
export function severityOfUsedPercent(usedPercent) {
  if (typeof usedPercent !== 'number' || !Number.isFinite(usedPercent)) return 'ok';
  const remaining = 100 - usedPercent;
  if (remaining <= 15) return 'danger';
  if (remaining <= 30) return 'warn';
  return 'ok';
}
