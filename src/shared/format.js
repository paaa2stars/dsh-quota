/**
 * Shared provider metadata, normalization, and formatting utilities.
 */

export const PROVIDER_CATALOG = [
  {
    id: 'agy-link',
    label: 'Antigravity',
    shortLabel: 'AGY',
    kind: 'local-pool',
    credentialRefs: [],
    description: '读取 dsh-agy-link 账号池（Gemini / Claude 5h 与 7d 订阅额度）',
  },
  {
    id: 'magpie',
    label: 'Magpie 网关',
    shortLabel: 'Magpie',
    kind: 'gateway',
    credentialRefs: ['MAGPIE_GATEWAY_KEY'],
    description: '自动读取 DSH 中已配置的 Magpie 网关订阅额度卡片',
    hasBaseUrl: true,
  },
  {
    id: 'zai',
    label: '智谱 GLM / Z.ai',
    shortLabel: 'GLM',
    kind: 'coding-plan',
    credentialRefs: ['ZAI_CODING_CN_API_KEY', 'ZAI_API_KEY', 'BIGMODEL_API_KEY', 'ZHIPU_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_ZAI_KEY',
    description: '智谱 BigModel / Z.ai Coding Plan 5h 与周窗口额度',
  },
  {
    id: 'kimi',
    label: 'Kimi Code',
    shortLabel: 'Kimi',
    kind: 'coding-plan',
    credentialRefs: ['KIMI_CODING_API_KEY', 'MOONSHOT_API_KEY', 'KIMI_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_KIMI_KEY',
    description: 'Kimi Code 5h / 周 / 月配额，无订阅 Key 时回落至 Moonshot 余额',
  },
  {
    id: 'anthropic',
    label: 'Claude Pro / Max',
    shortLabel: 'Claude',
    kind: 'coding-plan',
    credentialRefs: ['ANTHROPIC_OAUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_ANTHROPIC_TOKEN',
    description: 'Anthropic OAuth 用量（自动探测 ~/.claude/.credentials.json）',
  },
  {
    id: 'codex',
    label: 'Codex / ChatGPT',
    shortLabel: 'Codex',
    kind: 'coding-plan',
    credentialRefs: ['OPENAI_CODEX_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_CODEX_TOKEN',
    description: 'ChatGPT Plus / Pro 5h 与周额度（自动探测 DSH pi-ai / ~/.codex）',
  },
  {
    id: 'minimax',
    label: 'MiniMax',
    shortLabel: 'MiniMax',
    kind: 'coding-plan',
    credentialRefs: ['MINIMAX_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_MINIMAX_KEY',
    description: 'MiniMax M Plan / Token Plan 剩余额度',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek 余额',
    shortLabel: 'DeepSeek',
    kind: 'balance',
    credentialRefs: ['DEEPSEEK_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_DEEPSEEK_KEY',
    description: 'DeepSeek 开放平台账户余额',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    kind: 'balance',
    credentialRefs: ['OPENROUTER_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_OPENROUTER_KEY',
    description: 'OpenRouter 预付 Credits 余额与已用比例',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    shortLabel: '硅基流动',
    kind: 'balance',
    credentialRefs: ['SILICONFLOW_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_SILICONFLOW_KEY',
    description: '硅基流动账户余额',
  },
  {
    id: 'commandcode',
    label: 'CommandCode',
    shortLabel: 'CmdCode',
    kind: 'coding-plan',
    credentialRefs: ['COMMANDCODE_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_COMMANDCODE_KEY',
    description: 'CommandCode 5h / 周额度与月度 Credits',
  },
  {
    id: 'clinepass',
    label: 'Cline Pass',
    shortLabel: 'Cline',
    kind: 'coding-plan',
    credentialRefs: ['CLINE_PASS_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_CLINEPASS_KEY',
    description: 'Cline Pass 5h / 周 / 月窗口额度',
  },
  {
    id: 'ollama-cloud',
    label: 'Ollama Cloud',
    shortLabel: 'Ollama',
    kind: 'balance',
    credentialRefs: ['OLLAMA_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_OLLAMA_KEY',
    description: 'Ollama Cloud 账户余额',
  },
  {
    id: 'openkodo',
    label: 'OpenKodo',
    shortLabel: 'OpenKodo',
    kind: 'coding-plan',
    credentialRefs: ['OPENKODO_API_KEY'],
    pluginCredentialRef: 'DSH_MODEL_QUOTA_OPENKODO_KEY',
    description: 'OpenKodo 订阅额度',
  },
];

export const PROVIDER_BY_ID = Object.fromEntries(PROVIDER_CATALOG.map((p) => [p.id, p]));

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
 * Format an ISO reset time as a compact Chinese countdown (e.g. "2h 15m 后重置").
 */
export function formatResetCountdown(iso, nowMs = Date.now()) {
  if (!iso) return '';
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return '';
  const diffMs = target - nowMs;
  if (diffMs <= 0) return '即将重置';
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m 后重置`;
  const totalHours = Math.floor(totalMinutes / 60);
  const remMin = totalMinutes % 60;
  if (totalHours < 24) {
    return remMin > 0 ? `${totalHours}h ${remMin}m 后重置` : `${totalHours}h 后重置`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d ${remHours}h 后重置` : `${days}d 后重置`;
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
