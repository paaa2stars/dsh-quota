/**
 * Browser HTTP + SSE store for `dsh-model-quota`.
 * Uses `document.baseURI` so requests stay same-origin in both Electron (`dsh-app://app/`)
 * and Web deployments, carrying DSH authentication cookies automatically.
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

export function formatCountdownClient(iso, nowMs = Date.now()) {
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

export function formatRelativeTime(ts, nowMs = Date.now()) {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 30) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m 前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h 前`;
  return `${Math.floor(diffSec / 86400)}d 前`;
}

export function toneOfWindow(win) {
  if (!win || typeof win.usedPercent !== 'number') return 'ok';
  const rem = 100 - win.usedPercent;
  if (rem <= 15) return 'danger';
  if (rem <= 30) return 'warn';
  return 'ok';
}

export function displayPct(win, displayMode) {
  if (!win || typeof win.usedPercent !== 'number') return null;
  const val = displayMode === 'used' ? win.usedPercent : (win.remainingPercent ?? 100 - win.usedPercent);
  return Math.round(Math.max(0, Math.min(100, val)));
}

export function createQuotaClientStore(ctx) {
  let state = {
    status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    saving: false,
    error: null,
    config: {
      version: 1,
      initialized: false,
      showBar: true,
      displayMode: 'remaining',
      autoRefreshOnTurnEnd: true,
      refreshIntervalMinutes: 10,
      hiddenItemIds: [],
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

    // Browser session carries DSH auth cookies — trigger agy-link refresh, then re-read pool.json.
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
    setState({ saving: true, error: null });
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
