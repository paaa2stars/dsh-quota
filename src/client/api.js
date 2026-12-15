/**
 * Browser HTTP + SSE store & shared display helpers for `dsh-model-quota` ("模型余量").
 */

const API_BASE = 'dsh-model-quota/api';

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

export function formatCountdownClient(iso, nowMs = Date.now()) {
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

export function formatRelativeTime(ts, nowMs = Date.now()) {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 30) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m 前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h 前`;
  return `${Math.floor(diffSec / 86400)}d 前`;
}

/** Short human tag for a window (5h / 周 / 月 / 积分 / 余额). */
export function shortWindowTag(win) {
  const id = String(win?.id || '').toLowerCase();
  const label = String(win?.label || '').trim();
  const lower = label.toLowerCase();
  if (id === '5h' || /5\s*h|5\s*小时/i.test(lower)) return '5h';
  if (id === '7d' || /7\s*d|7\s*天|week|周/i.test(lower)) return '周';
  if (id === 'monthly' || /month|月/i.test(lower)) return '月';
  if (id === 'balance' || /余额|balance/i.test(lower)) return '余额';
  if (id === 'credits' || /credit|积分/i.test(lower)) return '积分';
  return label.length <= 4 ? label : label.slice(0, 4);
}

/**
 * Semantic health level based on true remaining percentage (always consistent
 * whether displaying remaining % or used %).
 *   - 'high'   (> 50% left)   -> emerald green
 *   - 'mid'    (30%..50% left)-> vivid blue
 *   - 'warn'   (15%..30% left)-> warm amber
 *   - 'danger' (<= 15% left)  -> coral red
 */
export function healthLevelOfWindow(win) {
  if (!win || typeof win.usedPercent !== 'number' || !Number.isFinite(win.usedPercent)) return 'neutral';
  const rem = 100 - win.usedPercent;
  if (rem <= 15) return 'danger';
  if (rem <= 30) return 'warn';
  if (rem <= 50) return 'mid';
  return 'high';
}

export function ringColorOfLevel(level) {
  switch (level) {
    case 'danger':
      return '#ef4444';
    case 'warn':
      return '#f59e0b';
    case 'mid':
      return '#3b82f6';
    case 'high':
      return '#10b981';
    default:
      return '#64748b';
  }
}

export function displayPct(win, displayMode) {
  if (!win || typeof win.usedPercent !== 'number' || !Number.isFinite(win.usedPercent)) return null;
  const val = displayMode === 'used' ? win.usedPercent : (win.remainingPercent ?? 100 - win.usedPercent);
  return Math.round(Math.max(0, Math.min(100, val)));
}

/**
 * Flatten, filter, and order visible items + windows across all enabled sources.
 * Also returns raw status placeholders for enabled sources in loading/error states.
 */
export function selectVisibleEntries(snap) {
  const cfg = snap?.config || {};
  const hiddenItems = new Set(cfg.hiddenItemIds || []);
  const hiddenWindows = new Set(cfg.hiddenWindowKeys || []);
  const order = Array.isArray(cfg.itemOrder) ? cfg.itemOrder : [];
  const orderIndex = new Map(order.map((id, i) => [id, i]));
  const refreshingSet = new Set(snap?.refreshingIds || []);

  const items = [];
  const statusEntries = [];
  let latestFetchedAt = 0;

  for (const src of snap?.sources || []) {
    if (src.fetchedAt > latestFetchedAt) latestFetchedAt = src.fetchedAt;
    const isRefreshing = refreshingSet.has(src.sourceId);

    if (Array.isArray(src.items) && src.items.length > 0) {
      for (const item of src.items) {
        if (hiddenItems.has(item.id)) continue;
        const visibleWindows = (item.windows || []).filter(
          (w) => !hiddenWindows.has(windowKeyOf(item.id, w.id)),
        );
        if (visibleWindows.length === 0 && (item.windows || []).length > 0) continue;
        items.push({
          kind: 'item',
          sourceId: src.sourceId,
          sourceLabel: src.label || src.sourceId,
          item: { ...item, windows: visibleWindows },
          isRefreshing,
        });
      }
    } else if (src.status === 'error' || src.status === 'loading') {
      statusEntries.push({
        kind: 'status',
        sourceId: src.sourceId,
        label: src.label || src.sourceId,
        status: src.status,
        message: src.message || '',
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

export function createQuotaClientStore(ctx) {
  let state = {
    status: 'idle',
    saving: false,
    error: null,
    config: {
      version: 1,
      initialized: false,
      placement: 'corner',
      cornerCollapsed: false,
      sidebarCollapsed: false,
      displayMode: 'remaining',
      autoRefreshOnTurnEnd: true,
      refreshIntervalMinutes: 10,
      hiddenItemIds: [],
      hiddenWindowKeys: [],
      itemOrder: [],
      providers: {},
    },
    sources: [],
    providers: [],
    refreshingIds: [],
  };

  const listeners = new Set();
  const triggeredClientRefresh = new Map();
  let eventSource = null;
  let reconnectTimer = null;
  let disposed = false;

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

  function maybeTriggerClientHelper(snapshot) {
    const trigger = snapshot?.needsClientTrigger;
    if (!trigger?.path) return;
    const key = `${snapshot.sourceId}:${trigger.path}`;
    const last = triggeredClientRefresh.get(key) || 0;
    if (Date.now() - last < 15_000) return;
    triggeredClientRefresh.set(key, Date.now());

    const url = new URL(trigger.path.replace(/^\//, ''), document.baseURI).href;
    fetch(url, {
      method: trigger.method || 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
      .then(() => {
        setTimeout(() => {
          if (!disposed) {
            apiRequest('refresh', {
              method: 'POST',
              body: JSON.stringify({ sourceIds: [snapshot.sourceId], force: false }),
            })
              .then((res) => applyFullState(res))
              .catch(() => {});
          }
        }, 2500);
      })
      .catch(() => {});
  }

  function applyFullState(res) {
    if (!res) return;
    const sources = Array.isArray(res.sources) ? res.sources : state.sources;
    for (const s of sources) maybeTriggerClientHelper(s);
    setState({
      status: 'ready',
      error: null,
      config: res.config ?? state.config,
      sources,
      providers: Array.isArray(res.providers) ? res.providers : state.providers,
      refreshingIds: Array.isArray(res.refreshingIds) ? res.refreshingIds : [],
    });
  }

  async function load(silent = false) {
    if (!silent && state.status === 'idle') {
      setState({ status: 'loading', error: null });
    }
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
    // Optimistically apply lightweight UI preferences so collapse/placement/filter feels instant.
    const prevConfig = state.config;
    setState({
      saving: true,
      error: null,
      config: { ...prevConfig, ...patch },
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

      es.addEventListener('quota', (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'refreshing') {
            setState({
              refreshingIds: Array.isArray(msg.refreshingIds) ? msg.refreshingIds : state.refreshingIds,
            });
          } else if (msg.type === 'updated' && msg.snapshot) {
            maybeTriggerClientHelper(msg.snapshot);
            const nextSources = state.sources.some((s) => s.sourceId === msg.sourceId)
              ? state.sources.map((s) => (s.sourceId === msg.sourceId ? msg.snapshot : s))
              : [...state.sources, msg.snapshot];
            setState({
              sources: nextSources,
              refreshingIds: Array.isArray(msg.refreshingIds) ? msg.refreshingIds : [],
            });
          } else if (msg.type === 'config' && msg.config) {
            setState({ config: msg.config });
            load(true).catch(() => {});
          }
        } catch {
          // Ignore malformed SSE event.
        }
      });

      es.onerror = () => {
        es.close();
        if (eventSource === es) eventSource = null;
        if (!disposed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectSse();
          }, 5000);
        }
      };
    } catch {
      // Fallback: manual / periodic loads still work.
    }
  }

  connectSse();

  const dispose = () => {
    disposed = true;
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
    dispose,
  };
}
