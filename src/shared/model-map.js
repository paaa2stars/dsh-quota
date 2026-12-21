/**
 * Deterministic mapper from a DSH session's `(provider, model)` pair to the
 * quota source IDs that should be refreshed right after that session completes a turn.
 */

/** Xiaomi Token Plan routes by region, each with its own key and its own quota source. */
const XIAOMI_PLAN_SOURCES = {
  'xiaomi-token-plan-cn': 'xiaomi-plan-cn',
  'xiaomi-token-plan-sgp': 'xiaomi-plan-sgp',
  'xiaomi-token-plan-ams': 'xiaomi-plan-ams',
};

/**
 * Match enabled quota source IDs corresponding to the model used in a completed turn.
 *
 * Examples:
 *   - ('antigravity', 'gemini-4-neon')       -> ['agy-link']
 *   - ('deepseek-account', 'deepseek-chat')  -> ['deepseek-account']
 *   - ('deepseek-api-key', 'deepseek-chat')  -> ['deepseek']
 *   - ('zai-coding-cn', 'glm-5.4')           -> ['zai-cn']
 *   - ('zai', 'glm-5.4')                     -> ['zai']
 *   - ('kimi-coding', 'k2p5')                -> ['kimi']
 *   - ('moonshotai-cn', 'kimi-k2')           -> ['moonshot-cn']
 *   - ('moonshotai', 'kimi-k2')              -> ['moonshot']
 *   - ('minimax-cn', 'MiniMax-M2.5')         -> ['minimax-cn']
 *   - ('minimax', 'MiniMax-M2.5')            -> ['minimax']
 *   - ('magpie', 'zcode/GLM-5.4')            -> ['magpie', 'zai-cn', 'zai'] (whichever are enabled)
 *   - ('opencode-go', 'grok-code')           -> ['opencode-go']
 *   - ('xiaomi-token-plan-cn', 'MiMo-V2.6')  -> ['xiaomi-plan-cn']
 *
 * @param {{ provider?: string, model?: string } | null | undefined} selection
 * @param {string[]} enabledSourceIds
 * @returns {string[]}
 */
export function matchSourcesForModel(selection, enabledSourceIds = []) {
  if (!selection || !Array.isArray(enabledSourceIds) || enabledSourceIds.length === 0) {
    return [];
  }
  const enabled = new Set(enabledSourceIds);
  const provider = String(selection.provider || '').trim().toLowerCase();
  const model = String(selection.model || '').trim().toLowerCase();
  const combined = `${provider}/${model}`;
  // These platforms bill their own account, regardless of which upstream model was used.
  // Magpie is intentionally excluded: it can also consume a user's direct subscription.
  const independentBillingProvider =
    provider === 'antigravity' ||
    provider === 'agy' ||
    provider === 'agy-link' ||
    provider.endsWith('/antigravity') ||
    provider.includes('openrouter') ||
    provider.includes('siliconflow') ||
    provider.includes('commandcode') ||
    provider.includes('cline') ||
    provider.includes('ollama') ||
    provider.includes('openkodo') ||
    provider.includes('opencode') ||
    provider.includes('copilot') ||
    provider.includes('github') ||
    provider.includes('mistral') ||
    provider.includes('xiaomi') ||
    provider.includes('mimo') ||
    provider.includes('huggingface') ||
    provider.includes('hugging') ||
    provider.includes('radius') ||
    provider.includes('vercel');
  const allowModelVendorFallback = !independentBillingProvider;

  /** @type {Set<string>} */
  const matched = new Set();
  const addIfEnabled = (id) => {
    if (enabled.has(id)) matched.add(id);
  };

  // 1. Direct gateway / local pool providers
  if (provider === 'antigravity' || provider.includes('agy')) {
    addIfEnabled('agy-link');
  }
  if (provider === 'magpie' || provider.startsWith('magpie')) {
    addIfEnabled('magpie');
  }

  // 2. DeepSeek (separate DSH account login vs API key)
  if (provider === 'deepseek-account') {
    addIfEnabled('deepseek-account');
  } else if (provider.includes('deepseek') || (allowModelVendorFallback && /\bdeepseek\b/i.test(model))) {
    addIfEnabled('deepseek');
  }

  // 3. Z.ai / 智谱 GLM (separate CN vs Global when provider specifies region)
  if (
    provider === 'zai-coding-cn' ||
    provider === 'zai-cn' ||
    provider.includes('bigmodel') ||
    provider.includes('zhipu')
  ) {
    addIfEnabled('zai-cn');
  } else if (provider === 'zai' || provider.includes('z.ai')) {
    addIfEnabled('zai');
  } else if (
    provider.includes('zcode') ||
    (allowModelVendorFallback && (model.startsWith('zcode/') || /\bglm[-_0-9]/i.test(model)))
  ) {
    addIfEnabled('zai-cn');
    addIfEnabled('zai');
  }

  // 4. Kimi Code vs Moonshot (CN / Global)
  if (provider === 'moonshotai-cn' || provider === 'moonshot-cn') {
    addIfEnabled('moonshot-cn');
  } else if (provider === 'moonshotai' || provider === 'moonshot') {
    addIfEnabled('moonshot');
  } else if (provider === 'kimi-coding' || provider.includes('kimi') || model.startsWith('kimi/')) {
    addIfEnabled('kimi');
  } else if (allowModelVendorFallback && /\bmoonshot\b/i.test(model)) {
    addIfEnabled('moonshot-cn');
    addIfEnabled('moonshot');
  } else if (allowModelVendorFallback && /\b(kimi|k2|k3)\b/i.test(model)) {
    addIfEnabled('kimi');
  }

  // 5. Anthropic / Codex
  if (
    provider === 'anthropic' ||
    provider.includes('claude') ||
    (allowModelVendorFallback && /\bclaude\b/i.test(model))
  ) {
    addIfEnabled('anthropic');
  }

  if (
    provider.includes('codex') ||
    provider.includes('chatgpt') ||
    provider === 'openai-codex' ||
    (allowModelVendorFallback && /\bcodex\b/i.test(model))
  ) {
    addIfEnabled('codex');
  }

  // 6. MiniMax (separate CN vs Global when provider specifies region)
  if (provider === 'minimax-cn' || provider.includes('minimaxi')) {
    addIfEnabled('minimax-cn');
  } else if (provider === 'minimax') {
    addIfEnabled('minimax');
  } else if (allowModelVendorFallback && /\bminimax\b/i.test(model)) {
    addIfEnabled('minimax-cn');
    addIfEnabled('minimax');
  }

  // 7. Other direct providers
  if (provider.includes('openrouter')) {
    addIfEnabled('openrouter');
  }
  if (provider.includes('siliconflow')) {
    addIfEnabled('siliconflow');
  }
  if (provider.includes('commandcode')) {
    addIfEnabled('commandcode');
  }
  if (provider.includes('cline')) {
    addIfEnabled('clinepass');
  }
  if (provider.includes('ollama') && !model.includes('lmstudio')) {
    addIfEnabled('ollama-cloud');
  }
  if (provider.includes('openkodo')) {
    addIfEnabled('openkodo');
  }

  // 8. Platforms that bill their own account, whatever model they serve
  if (provider.includes('opencode')) {
    addIfEnabled('opencode-go');
  }
  if (provider.includes('copilot') || provider.includes('github')) {
    addIfEnabled('github-copilot');
  }
  if (provider.includes('mistral')) {
    addIfEnabled('mistral');
  }
  const xiaomiPlanSource = XIAOMI_PLAN_SOURCES[provider];
  if (xiaomiPlanSource) {
    addIfEnabled(xiaomiPlanSource);
  } else if (provider.includes('xiaomi') || provider.includes('mimo')) {
    addIfEnabled('xiaomi');
  }
  if (provider.includes('huggingface') || provider.includes('hugging')) {
    addIfEnabled('huggingface');
  }
  if (provider.includes('radius')) {
    addIfEnabled('radius');
  }
  if (provider.includes('vercel')) {
    addIfEnabled('vercel-ai-gateway');
  }

  // Fallback exact provider ID match for custom/direct sources (skipping explicitly routed IDs that could over-match on model names)
  const routedOnlyIds = new Set([
    'deepseek',
    'deepseek-account',
    'zai',
    'zai-cn',
    'kimi',
    'moonshot',
    'moonshot-cn',
    'minimax',
    'minimax-cn',
    'github-copilot',
    'opencode-go',
    'mistral',
    'xiaomi',
    'xiaomi-plan-cn',
    'xiaomi-plan-sgp',
    'xiaomi-plan-ams',
    'huggingface',
    'radius',
    'vercel-ai-gateway',
  ]);
  if (allowModelVendorFallback) {
    for (const id of enabledSourceIds) {
      if (routedOnlyIds.has(id)) continue;
      if (combined.includes(id)) matched.add(id);
    }
  }

  return [...matched];
}
