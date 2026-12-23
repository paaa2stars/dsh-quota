/**
 * Browser HTTP + SSE store & shared display helpers for `dsh-quota` ("模型额度" / "Model quotas").
 */

import {
  isZhLocale,
  localizeHostMessage,
  localizeItemLabel,
  localizeProviderLabel,
  localizeProviderShortLabel,
  t,
} from './i18n.js';

const API_BASE = 'dsh-quota/api';

const AGGREGATOR_SOURCES = new Set(['magpie', 'agy-link']);

const SOURCE_BADGE_MAP = {
  'agy-link': 'Antigravity',
  magpie: 'Magpie',
  'deepseek-account': 'DeepSeek 账号',
  deepseek: 'DeepSeek API',
  'zai-cn': '智谱 GLM',
  zai: 'Z.ai',
  kimi: 'Kimi',
  'moonshot-cn': 'Moonshot 国内',
  moonshot: 'Moonshot 海外',
  anthropic: 'Claude',
  codex: 'Codex',
  'minimax-cn': 'MiniMax 国内',
  minimax: 'MiniMax 海外',
  openrouter: 'OpenRouter',
  siliconflow: '硅基流动',
  commandcode: 'CommandCode',
  clinepass: 'Cline',
  'ollama-cloud': 'Ollama',
  openkodo: 'OpenKodo',
  'github-copilot': 'Copilot',
  'opencode-go': 'OpenCode Go',
  mistral: 'Mistral',
  xiaomi: 'MiMo 余额',
  'xiaomi-plan-cn': 'MiMo 套餐',
  'xiaomi-plan-sgp': 'MiMo 套餐',
  'xiaomi-plan-ams': 'MiMo 套餐',
  huggingface: 'Hugging Face',
  radius: 'Radius',
  'vercel-ai-gateway': 'Vercel',
};

function buildApiUrl(subpath) {
  const clean = subpath.startsWith('/') ? subpath.slice(1) : subpath;
  return new URL(`${API_BASE}/${clean}`, document.baseURI).href;
}

async function apiRequest(subpath, options = {}) {
  const res = await fetch(buildApiUrl(subpath), {
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data || data.ok === false) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export function windowKeyOf(itemId, winId) {
  return `${itemId}::${winId}`;
}

export function sourceBadgeOf(sourceId, fallbackLabel = '') {
  if (!isZhLocale()) {
    return localizeProviderShortLabel(sourceId, fallbackLabel || SOURCE_BADGE_MAP[sourceId] || sourceId || '');
  }
  return SOURCE_BADGE_MAP[sourceId] || fallbackLabel || sourceId || '';
}

/**
 * Only show source badge on multi-item aggregator sources (Magpie / Antigravity)
 * or when the user set a custom alias that differs from the source badge.
 */
export function shouldShowSourceBadge(sourceId, displayName, sourceBadge, hasAlias = false) {
  if (!sourceBadge) return false;
  if (AGGREGATOR_SOURCES.has(sourceId)) return true;
  if (!hasAlias) return false;
  return String(displayName || '').trim().toLowerCase() !== String(sourceBadge).trim().toLowerCase();
}

export function displayNameOfItem(item, itemAliases, preferShort = false) {
  const alias = itemAliases && typeof itemAliases[item?.id] === 'string' ? itemAliases[item.id].trim() : '';
  if (alias) return alias;
  return localizeItemLabel(item, preferShort);
}

/** Reorder currently loaded items without dropping IDs whose source is loading or unavailable. */
export function mergeItemOrderPreservingMissing(previousOrder, nextPresentIds) {
  const previous = Array.isArray(previousOrder) ? previousOrder : [];
  const present = new Set(nextPresentIds);
  const queue = [...nextPresentIds];
  const merged = previous.map((id) => (present.has(id) ? queue.shift() : id));
  return [...merged, ...queue.filter((id) => id !== undefined)];
}

/**
 * Jump directly to DSH's native Settings modal -> "模型额度" section using
 * `sidebar.settings`'s official shellStore (`actions.openSection('quota')`).
 * Note: SlotCore attaches `store` directly on `entry.store` (not `entry.options.store`).
 */
export function openQuotaSettings(ctx, slotsOverride = null) {
  try {
    const slots = slotsOverride ?? ctx?.get?.('slots') ?? ctx?.slots;
    const entries =
      (typeof slots?.entriesOfSlot === 'function' ? slots.entriesOfSlot('sidebar.settings') : null) ||
      (typeof slots?.entries === 'function' ? slots.entries('sidebar.settings') : null) ||
      [];
    for (const entry of entries) {
      const s = entry?.store ?? entry?.options?.store;
      if (s && typeof s.create === 'function') {
        const instance = s.create();
        if (typeof instance?.actions?.openSection === 'function') {
          instance.actions.openSection('quota');
          return true;
        }
        if (typeof instance?.actions?.open === 'function') {
          instance.actions.open();
          if (typeof instance?.actions?.select === 'function') {
            instance.actions.select('quota');
          }
          return true;
        }
      }
    }
  } catch {
    // Ignore if settings shell isn't mounted.
  }
  return false;
}

export function formatCountdownClient(iso, nowMs = Date.now()) {
  if (!iso) return '';
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return '';
  const diffMs = target - nowMs;
  if (diffMs <= 0) return t('resettingSoon');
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

export function formatResetLabel(iso, nowMs = Date.now()) {
  const cd = formatCountdownClient(iso, nowMs);
  if (!cd) return '';
  return cd === t('resettingSoon') ? cd : t('resetsIn', { duration: cd });
}

export function formatRelativeTime(ts, nowMs = Date.now()) {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 30) return t('justNow');
  if (diffSec < 3600) return t('minutesAgo', { n: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t('hoursAgo', { n: Math.floor(diffSec / 3600) });
  return t('daysAgo', { n: Math.floor(diffSec / 86400) });
}

function formatWindowLabel(win, { compact }) {
  const zh = isZhLocale();
  const id = String(win?.id || '').toLowerCase();
  const label = String(win?.label || '').trim();
  const lower = label.toLowerCase();

  // Multi-currency prefix (e.g. "USD 总额" -> "USD Total", "CNY 余额" -> "CNY Balance")
  const currencyMatch = label.match(/^(CNY|USD)\s+(.+)$/i);
  const currencyPrefix = currencyMatch ? `${currencyMatch[1].toUpperCase()} ` : '';
  const baseLabel = currencyMatch ? currencyMatch[2].trim() : label;
  const baseLower = baseLabel.toLowerCase();

  // Mistral product-prefixed windows (vibe-5h / vibe-7d / vibe-monthly / api-5h / api-7d / api-monthly)
  const productMatch = id.match(/^(vibe|api)-(5h|7d|monthly)$/);
  if (productMatch) {
    const product = productMatch[1] === 'vibe' ? 'Vibe' : 'API';
    const part = productMatch[2];
    if (zh) {
      const zhUnit = part === '5h' ? (compact ? '5小时' : '5小时额度') : part === '7d' ? '周额度' : '月额度';
      return `${product} ${zhUnit}`;
    }
    const enUnit = part === '5h' ? '5h' : part === '7d' ? 'Weekly' : 'Monthly';
    return `${product} ${enUnit}`;
  }

  if (id === '5h' || /^5\s*(h|hr|hrs|hour|hours|小时(?:额度)?)$/i.test(lower)) {
    return zh ? (compact ? '5小时' : '5小时额度') : compact ? '5h' : '5-hour';
  }
  if (id === '7d' || /^(7\s*(d|day|days|天(?:额度)?)|weekly|week|周(?:额度)?)$/i.test(lower)) {
    return zh ? '周额度' : 'Weekly';
  }
  if (id === '7d-sonnet' || /^sonnet\s*(7d|7天)$/i.test(lower)) {
    return zh ? 'Sonnet 7天' : 'Sonnet 7d';
  }
  if (id === '7d-opus' || /^opus\s*(7d|7天)$/i.test(lower)) {
    return zh ? 'Opus 7天' : 'Opus 7d';
  }
  if (id === 'monthly' || /^(monthly|month|月(?:度|额度)?)$/i.test(lower)) {
    return zh ? '月额度' : 'Monthly';
  }
  if (id === 'total' || /^total-(cny|usd)$/.test(id) || /^(总额|总余额|total)$/i.test(baseLower)) {
    return `${currencyPrefix}${zh ? '总额' : 'Total'}`;
  }
  if (id === 'balance' || /^balance-(cny|usd)$/.test(id) || /^(余额|balance)$/i.test(baseLower)) {
    return `${currencyPrefix}${zh ? '余额' : 'Balance'}`;
  }
  if (id === 'bonus' || /^bonus-(cny|usd)$/.test(id) || /^(赠金|赠送|bonus|granted)$/i.test(baseLower)) {
    return `${currencyPrefix}${zh ? '赠金' : 'Bonus'}`;
  }
  if (id === 'credits' || /^(credit|credits|积分)$/i.test(lower)) {
    return zh ? '积分' : 'Credits';
  }
  if (id === 'premium' || /^(高级请求|premium(?:\s+requests)?)$/i.test(lower)) {
    return zh ? '高级请求' : compact ? 'Premium' : 'Premium requests';
  }
  if (id === 'chat' || /^(对话|chat)$/i.test(lower)) {
    return zh ? '对话' : 'Chat';
  }
  if (id === 'completions' || /^(代码补全|completions)$/i.test(lower)) {
    return zh ? '代码补全' : 'Completions';
  }
  if (!zh) {
    const winNum = label.match(/^窗口\s*(\d+)$/);
    if (winNum) return `Window ${winNum[1]}`;
  }
  return label || id;
}

export function shortWindowTag(win) {
  return formatWindowLabel(win, { compact: true });
}

export function displayWindowLabel(win) {
  return formatWindowLabel(win, { compact: false });
}

export function describeCredentialBadge(cred) {
  if (!cred || !cred.configured) {
    if (cred?.source === 'dsh-account-signed-out') return t('credSignedOut');
    return t('credNotConfigured');
  }
  if (cred.source === 'local-pool') return t('credLocalPool');
  if (cred.source === 'dsh-account') return t('credDshAccount');
  const ref = typeof cred.ref === 'string' ? cred.ref.trim() : '';
  if (cred.isPluginManaged) {
    return ref ? t('credCustomWithRef', { ref }) : t('credCustom');
  }
  if (cred.source === 'env') {
    return ref ? t('credEnvWithRef', { ref }) : t('credEnv');
  }
  if (cred.source === 'claude-settings') {
    return ref ? t('credClaudeSettingsWithRef', { ref }) : '~/.claude/settings.json';
  }
  if (cred.source === 'claude-cli' || cred.source === 'codex-cli') {
    return ref ? t('credLocalLoginWithRef', { ref }) : t('credLocalLogin');
  }
  if (cred.source === 'dsh-pi-ai') return t('credDshSignIn');
  return ref ? t('credDshWithRef', { ref }) : t('credDsh');
}

export function parseRatioPercent(text) {
  if (typeof text !== 'string') return null;
  const m = text.trim().match(/^([\d,.]+)\s*\/\s*([\d,.]+)$/);
  if (!m) return null;
  const used = Number(m[1].replace(/,/g, ''));
  const limit = Number(m[2].replace(/,/g, ''));
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return null;
  return Math.max(0, Math.min(100, (used / limit) * 100));
}

export function resolveUsedPercent(win) {
  if (!win) return null;
  if (typeof win.usedPercent === 'number' && Number.isFinite(win.usedPercent)) {
    return Math.max(0, Math.min(100, win.usedPercent));
  }
  if (typeof win.remainingPercent === 'number' && Number.isFinite(win.remainingPercent)) {
    return Math.max(0, Math.min(100, 100 - win.remainingPercent));
  }
  return parseRatioPercent(win.text);
}

/**
 * Intuitive 3-tier traffic-light health level:
 *   - 'danger': remaining <= 15% (red)
 *   - 'warn'  : remaining <= 30% (amber)
 *   - 'ok'    : remaining > 30%  (emerald)
 *   - 'neutral': non-percentage text window
 */
export function healthLevelOfWindow(win) {
  const used = resolveUsedPercent(win);
  if (used === null) return 'neutral';
  const rem = 100 - used;
  if (rem <= 15) return 'danger';
  if (rem <= 30) return 'warn';
  return 'ok';
}

export function ringColorOfLevel(level) {
  switch (level) {
    case 'danger':
      return '#ef4444';
    case 'warn':
      return '#f59e0b';
    case 'ok':
      return '#10b981';
    default:
      return '#64748b';
  }
}

export function displayPct(win, displayMode) {
  const used = resolveUsedPercent(win);
  if (used === null) return null;
  const val =
    displayMode === 'used'
      ? used
      : typeof win?.remainingPercent === 'number' && Number.isFinite(win.remainingPercent)
        ? win.remainingPercent
        : 100 - used;
  return Math.round(Math.max(0, Math.min(100, val)));
}

/**
 * Pick the most urgent (lowest remaining percent) numeric window for an item.
 */
export function mostUrgentWindowOf(windows) {
  let bestWin = null;
  let bestRemaining = Infinity;
  for (const w of windows || []) {
    const used = resolveUsedPercent(w);
    if (used === null) continue;
    const rem = 100 - used;
    if (rem < bestRemaining) {
      bestRemaining = rem;
      bestWin = w;
    }
  }
  return bestWin ? { win: bestWin, remaining: bestRemaining } : null;
}

/**
 * Flatten, filter, alias, and order visible items + windows across all enabled sources.
 */
export function selectVisibleEntries(snap) {
  const cfg = snap?.config || {};
  const hiddenItems = new Set(cfg.hiddenItemIds || []);
  const hiddenWindows = new Set(cfg.hiddenWindowKeys || []);
  const aliases = cfg.itemAliases || {};
  const order = Array.isArray(cfg.itemOrder) ? cfg.itemOrder : [];
  const orderIndex = new Map(order.map((id, i) => [id, i]));
  const refreshingSet = new Set(snap?.refreshingIds || []);

  const items = [];
  const statusEntries = [];
  let latestFetchedAt = 0;

  for (const src of snap?.sources || []) {
    if (src.fetchedAt > latestFetchedAt) latestFetchedAt = src.fetchedAt;
    const isRefreshing = refreshingSet.has(src.sourceId);
    const sourceBadge = sourceBadgeOf(src.sourceId, src.label);

    if (Array.isArray(src.items) && src.items.length > 0) {
      for (const item of src.items) {
        if (hiddenItems.has(item.id)) continue;
        const visibleWindows = (item.windows || []).filter(
          (w) => !hiddenWindows.has(windowKeyOf(item.id, w.id)),
        );
        if (visibleWindows.length === 0 && (item.windows || []).length > 0) continue;
        const hasAlias = Boolean(typeof aliases[item.id] === 'string' && aliases[item.id].trim());
        const displayName = displayNameOfItem(item, aliases, false);
        const displayShortName = displayNameOfItem(item, aliases, true);
        items.push({
          kind: 'item',
          sourceId: src.sourceId,
          sourceLabel: localizeProviderLabel(src.sourceId, src.label),
          sourceBadge,
          showBadge: shouldShowSourceBadge(src.sourceId, displayName, sourceBadge, hasAlias),
          displayName,
          displayShortName,
          item: {
            ...item,
            ...(item.message ? { message: localizeHostMessage(item.message) } : {}),
            windows: visibleWindows,
          },
          isRefreshing,
          isStale: src.stale === true,
          sourceMessage: localizeHostMessage(src.message || ''),
        });
      }
    } else if (src.status === 'error' || src.status === 'loading') {
      const label = localizeProviderLabel(src.sourceId, src.label);
      statusEntries.push({
        kind: 'status',
        sourceId: src.sourceId,
        label,
        sourceBadge,
        showBadge: shouldShowSourceBadge(src.sourceId, label, sourceBadge, false),
        status: src.status,
        message: localizeHostMessage(src.message || ''),
        isRefreshing,
      });
    }
  }

  items.sort((a, b) => {
    const ra = orderIndex.has(a.item.id) ? orderIndex.get(a.item.id) : Number.MAX_SAFE_INTEGER;
    const rb = orderIndex.has(b.item.id) ? orderIndex.get(b.item.id) : Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });

  return { items, statusEntries, latestFetchedAt };
}

export function createQuotaClientStore(ctx, options = {}) {
  const clientPollScheduleMs = Array.isArray(options.clientPollScheduleMs)
    ? options.clientPollScheduleMs
    : [3500, 7500, 12500];
  const clientPendingMaxMs =
    typeof options.clientPendingMaxMs === 'number' && options.clientPendingMaxMs > 0
      ? options.clientPendingMaxMs
      : 15_000;
  const sseReconnectDelayMs =
    typeof options.sseReconnectDelayMs === 'number' && options.sseReconnectDelayMs >= 0
      ? options.sseReconnectDelayMs
      : 5000;

  let state = {
    status: 'idle',
    saving: false,
    error: null,
    config: {
      version: 2,
      initialized: false,
      placement: 'corner',
      cornerCollapsed: false,
      sidebarCollapsed: false,
      displayMode: 'remaining',
      showRatio: false,
      autoRefreshOnTurnEnd: true,
      refreshIntervalMinutes: 15,
      hiddenItemIds: [],
      hiddenWindowKeys: [],
      itemOrder: [],
      itemAliases: {},
      providers: {},
    },
    sources: [],
    providers: [],
    refreshingIds: [],
  };

  const listeners = new Set();
  const handledTriggerIds = new Set();
  const clientPending = new Map();
  let slotsRef = null;
  let eventSource = null;
  let reconnectTimer = null;
  let disposed = false;
  let loadPromise = null;
  let needsResyncAfterReconnect = false;

  function emit() {
    for (const fn of listeners) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  function setState(patch) {
    state = { ...state, ...patch };
    emit();
  }

  function mergeRefreshingIds(serverIds) {
    const out = new Set(Array.isArray(serverIds) ? serverIds : []);
    for (const id of clientPending.keys()) out.add(id);
    return [...out];
  }

  function clearClientPending(sourceId, emitUpdate = false) {
    const entry = clientPending.get(sourceId);
    if (!entry) return false;
    for (const t of entry.timers) clearTimeout(t);
    if (entry.maxTimer) clearTimeout(entry.maxTimer);
    clientPending.delete(sourceId);
    if (emitUpdate && !disposed) {
      setState({
        refreshingIds: state.refreshingIds.filter((id) => id !== sourceId || clientPending.has(id)),
      });
    }
    return true;
  }

  function checkClientPendingSettled(snapshot) {
    if (!snapshot?.sourceId) return;
    const entry = clientPending.get(snapshot.sourceId);
    if (!entry) return;
    const fetchedAt = Number(snapshot.fetchedAt || 0);
    if (fetchedAt > entry.baselineFetchedAt) {
      clearClientPending(snapshot.sourceId, false);
    }
  }

  function maybeTriggerClientHelper(snapshot) {
    const trigger = snapshot?.needsClientTrigger;
    if (!trigger?.path || !snapshot?.sourceId) return;
    const triggerId = trigger.id || `${snapshot.sourceId}:${trigger.path}:${snapshot.fetchedAt || 0}`;
    if (handledTriggerIds.has(triggerId)) return;
    handledTriggerIds.add(triggerId);
    if (handledTriggerIds.size > 60) {
      const oldest = handledTriggerIds.values().next().value;
      if (oldest !== undefined) handledTriggerIds.delete(oldest);
    }

    const sourceId = snapshot.sourceId;
    const baselineFetchedAt =
      typeof trigger.baselineUpdatedAt === 'number' && Number.isFinite(trigger.baselineUpdatedAt)
        ? trigger.baselineUpdatedAt
        : Number(snapshot.fetchedAt || 0);

    clearClientPending(sourceId, false);
    const entry = { baselineFetchedAt, timers: [], maxTimer: null };
    clientPending.set(sourceId, entry);

    const url = new URL(trigger.path.replace(/^\//, ''), document.baseURI).href;
    fetch(url, {
      method: trigger.method || 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
      .then((res) => {
        if (disposed || clientPending.get(sourceId) !== entry) return;
        if (!res || !res.ok) {
          clearClientPending(sourceId, true);
          return;
        }
        // Fallback polls in case SSE/fs.watch misses the pool.json write;
        // cancelled immediately once a snapshot with a newer fetchedAt arrives.
        for (const delay of clientPollScheduleMs) {
          const t = setTimeout(() => {
            if (disposed || clientPending.get(sourceId) !== entry) return;
            apiRequest('refresh', {
              method: 'POST',
              body: JSON.stringify({ sourceIds: [sourceId], force: false }),
            })
              .then((full) => applyFullState(full))
              .catch(() => {});
          }, delay);
          entry.timers.push(t);
        }
        entry.maxTimer = setTimeout(() => {
          if (disposed || clientPending.get(sourceId) !== entry) return;
          clearClientPending(sourceId, true);
        }, clientPendingMaxMs);
      })
      .catch(() => {
        if (!disposed && clientPending.get(sourceId) === entry) {
          clearClientPending(sourceId, true);
        }
      });
  }

  function applyFullState(res) {
    if (!res) return;
    const sources = Array.isArray(res.sources) ? res.sources : state.sources;
    for (const s of sources) {
      if (s?.needsClientTrigger) maybeTriggerClientHelper(s);
      else checkClientPendingSettled(s);
    }
    setState({
      status: 'ready',
      error: null,
      config: res.config ?? state.config,
      sources,
      providers: Array.isArray(res.providers) ? res.providers : state.providers,
      refreshingIds: mergeRefreshingIds(res.refreshingIds),
    });
  }

  async function load(silent = false) {
    if (!silent && state.status === 'idle') {
      setState({ status: 'loading', error: null });
    }
    if (loadPromise) return loadPromise;
    const job = (async () => {
      try {
        const res = await apiRequest('state', { method: 'GET' });
        applyFullState(res);
        return state;
      } catch (err) {
        setState({
          status: state.status === 'ready' ? 'ready' : 'error',
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
    })();
    loadPromise = job;
    try {
      return await job;
    } finally {
      if (loadPromise === job) loadPromise = null;
    }
  }

  async function refresh(sourceIds, force = true) {
    const ids = Array.isArray(sourceIds) && sourceIds.length > 0 ? sourceIds : undefined;
    if (ids) {
      setState({ refreshingIds: [...new Set([...state.refreshingIds, ...ids])] });
    } else {
      const enabled = state.sources.map((s) => s.sourceId);
      setState({ refreshingIds: [...new Set([...state.refreshingIds, ...enabled])] });
    }
    try {
      const res = await apiRequest('refresh', {
        method: 'POST',
        body: JSON.stringify({ ...(ids ? { sourceIds: ids } : {}), force }),
      });
      applyFullState(res);
      return res;
    } catch (err) {
      setState({
        refreshingIds: [],
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  async function updateConfig(patch) {
    const prevConfig = state.config;
    const prevProviders = state.providers;
    const prevSources = state.sources;
    const prevRefreshing = state.refreshingIds;

    const mergedAliases =
      patch.itemAliases && typeof patch.itemAliases === 'object'
        ? { ...(prevConfig.itemAliases || {}), ...patch.itemAliases }
        : prevConfig.itemAliases;

    const mergedProviderCfg =
      patch.providers && typeof patch.providers === 'object'
        ? (() => {
            const next = { ...(prevConfig.providers || {}) };
            for (const [id, pPatch] of Object.entries(patch.providers)) {
              if (!pPatch || typeof pPatch !== 'object') continue;
              next[id] = { ...(next[id] || {}), ...pPatch };
            }
            return next;
          })()
        : prevConfig.providers;

    let nextProviders = prevProviders;
    let nextSources = prevSources;
    let nextRefreshing = prevRefreshing;

    if (patch.providers && typeof patch.providers === 'object') {
      const enabledNow = new Set(
        Object.entries(mergedProviderCfg || {})
          .filter(([, entry]) => entry?.enabled === true)
          .map(([id]) => id),
      );
      nextProviders = (prevProviders || []).map((p) => {
        const pPatch = patch.providers[p.id];
        if (!pPatch || typeof pPatch !== 'object') return p;
        return {
          ...p,
          ...(typeof pPatch.enabled === 'boolean' ? { enabled: pPatch.enabled } : {}),
          ...(typeof pPatch.baseUrl === 'string' ? { baseUrl: pPatch.baseUrl } : {}),
        };
      });
      nextSources = (prevSources || []).filter((s) => enabledNow.has(s.sourceId));
      const existingIds = new Set(nextSources.map((s) => s.sourceId));
      const newlyEnabled = [];
      for (const [id, pPatch] of Object.entries(patch.providers)) {
        if (pPatch && pPatch.enabled === true && !existingIds.has(id)) {
          const meta = (prevProviders || []).find((p) => p.id === id);
          nextSources.push({
            sourceId: id,
            label: meta?.label || id,
            status: 'loading',
            message: '',
            fetchedAt: 0,
            items: [],
          });
          newlyEnabled.push(id);
        }
      }
      if (newlyEnabled.length > 0) {
        nextRefreshing = [...new Set([...(prevRefreshing || []), ...newlyEnabled])];
      }
    }

    setState({
      saving: true,
      error: null,
      config: { ...prevConfig, ...patch, itemAliases: mergedAliases, providers: mergedProviderCfg },
      providers: nextProviders,
      sources: nextSources,
      refreshingIds: nextRefreshing,
    });
    try {
      const res = await apiRequest('config', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      setState({ saving: false });
      applyFullState(res);
      return res;
    } catch (err) {
      setState({
        saving: false,
        config: prevConfig,
        providers: prevProviders,
        sources: prevSources,
        refreshingIds: prevRefreshing,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  async function saveCredential(providerId, value) {
    setState({ saving: true, error: null });
    try {
      const res = await apiRequest('credential', {
        method: 'POST',
        body: JSON.stringify({ providerId, value }),
      });
      setState({ saving: false });
      applyFullState(res);
      return res;
    } catch (err) {
      setState({
        saving: false,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  function connectSse() {
    if (disposed || typeof EventSource === 'undefined') return;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    try {
      const es = new EventSource(buildApiUrl('events'), { withCredentials: true });
      eventSource = es;

      es.addEventListener('ready', () => {
        if (!needsResyncAfterReconnect) return;
        needsResyncAfterReconnect = false;
        load(true).catch(() => {
          needsResyncAfterReconnect = true;
        });
      });

      es.addEventListener('quota', (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'refreshing') {
            setState({
              refreshingIds: mergeRefreshingIds(
                Array.isArray(msg.refreshingIds) ? msg.refreshingIds : state.refreshingIds,
              ),
            });
          } else if (msg.type === 'updated' && msg.snapshot) {
            const isEnabled = state.config?.providers?.[msg.sourceId]?.enabled === true;
            if (isEnabled) {
              if (msg.snapshot.needsClientTrigger) {
                maybeTriggerClientHelper(msg.snapshot);
              } else {
                checkClientPendingSettled(msg.snapshot);
              }
              const nextSources = state.sources.some((s) => s.sourceId === msg.sourceId)
                ? state.sources.map((s) => (s.sourceId === msg.sourceId ? msg.snapshot : s))
                : [...state.sources, msg.snapshot];
              setState({
                sources: nextSources,
                refreshingIds: mergeRefreshingIds(msg.refreshingIds),
              });
            } else {
              clearClientPending(msg.sourceId, false);
              setState({
                sources: state.sources.filter((s) => s.sourceId !== msg.sourceId),
                refreshingIds: mergeRefreshingIds(msg.refreshingIds),
              });
            }
          } else if (msg.type === 'config' && msg.config) {
            const enabledSet = new Set(
              Object.entries(msg.config.providers || {})
                .filter(([, entry]) => entry?.enabled === true)
                .map(([id]) => id),
            );
            for (const id of [...clientPending.keys()]) {
              if (!enabledSet.has(id)) clearClientPending(id, false);
            }
            applyFullState({
              ...msg,
              sources: (Array.isArray(msg.sources) ? msg.sources : state.sources).filter((s) =>
                enabledSet.has(s.sourceId),
              ),
              refreshingIds: (Array.isArray(msg.refreshingIds) ? msg.refreshingIds : state.refreshingIds).filter(
                (id) => enabledSet.has(id),
              ),
            });
          }
        } catch {
          // Ignore malformed SSE event.
        }
      });

      es.onerror = () => {
        needsResyncAfterReconnect = true;
        es.close();
        if (eventSource === es) eventSource = null;
        if (!disposed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectSse();
          }, sseReconnectDelayMs);
        }
      };
    } catch {
      // Fallback: manual / periodic loads still work.
    }
  }

  connectSse();

  const dispose = () => {
    disposed = true;
    for (const id of [...clientPending.keys()]) {
      clearClientPending(id, false);
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  };
  ctx?.effect?.(() => dispose);

  return {
    getSnapshot() {
      return state;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    load,
    refresh,
    updateConfig,
    saveCredential,
    setSlots(slots) {
      slotsRef = slots || null;
    },
    openSettings: () => openQuotaSettings(ctx, slotsRef),
    dispose,
  };
}
