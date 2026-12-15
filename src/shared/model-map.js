/**
 * Deterministic mapper from a DSH session's `(provider, model)` pair to the
 * quota source IDs that should be refreshed right after that session completes a turn.
 */

/**
 * Match enabled quota source IDs corresponding to the model used in a completed turn.
 *
 * Examples:
 *   - ('antigravity', 'gemini-4-neon')       -> ['agy-link']
 *   - ('magpie', 'zcode/GLM-5.4')            -> ['magpie', 'zai'] (whichever are enabled)
 *   - ('magpie', 'kimi/k3.1-pro')            -> ['magpie', 'kimi']
 *   - ('zai-coding-cn', 'glm-5.4')           -> ['zai']
 *   - ('deepseek-api-key', 'deepseek-chat')  -> ['deepseek']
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

  // 2. Vendor / model family matching (also covers proxied models like magpie/kimi/* or magpie/zcode/GLM-*)
  if (
    provider.includes('zai') ||
    provider.includes('zhipu') ||
    provider.includes('bigmodel') ||
    provider.includes('zcode') ||
    model.startsWith('zcode/') ||
    /\bglm[-_0-9]/i.test(model)
  ) {
    addIfEnabled('zai');
  }

  if (
    provider.includes('kimi') ||
    provider.includes('moonshot') ||
    model.startsWith('kimi/') ||
    /\b(kimi|moonshot|k2|k3)\b/i.test(model)
  ) {
    addIfEnabled('kimi');
  }

  if (
    provider === 'anthropic' ||
    provider.includes('claude') ||
    (provider !== 'antigravity' && /\bclaude\b/i.test(model))
  ) {
    addIfEnabled('anthropic');
  }

  if (
    provider.includes('codex') ||
    provider.includes('chatgpt') ||
    provider === 'openai-codex' ||
    /\bcodex\b/i.test(model)
  ) {
    addIfEnabled('codex');
  }

  if (provider.includes('minimax') || /\bminimax\b/i.test(model)) {
    addIfEnabled('minimax');
  }

  if (provider.includes('deepseek') || /\bdeepseek\b/i.test(model)) {
    addIfEnabled('deepseek');
  }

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

  // Also check if an enabled source ID itself appears in provider or model prefix
  for (const id of enabledSourceIds) {
    if (combined.includes(id)) matched.add(id);
  }

  return [...matched];
}
