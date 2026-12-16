/**
 * Core QuotaManager for dsh-quota.
 *
 * Responsibilities:
 *   1. First-run auto-detection of available subscription providers.
 *   2. Deduplicated, timeout-bounded quota fetching with per-source cooldowns.
 *   3. Automatic post-turn refresh of ONLY the quota source(s) matching the model
 *      used in the completed session turn (`agent/status`: running -> idle).
 *   4. Optional periodic background refresh + real-time SSE subscriber broadcast.
 */

import { PROVIDER_CATALOG } from '../shared/format.js';
import { matchSourcesForModel } from '../shared/model-map.js';
import { describeProviderCredential, resolveProviderCredential } from './credentials.js';
import { isAgyLinkPresent, watchAgyPool } from './providers/agy-link.js';
import { isDeepSeekAccountSignedIn } from './providers/deepseek-account.js';
import { discoverMagpieConfig } from './providers/magpie.js';
import { detectAvailableProviders, queryProvider } from './providers/index.js';
import { CONFIG_VERSION } from './store.js';

const TURN_SETTLE_DELAY_MS = 3000;
const AUTO_REFRESH_COOLDOWN_MS = 10_000;

export class QuotaManager {
  /**
   * @param {any} ctx
   * @param {import('./store.js').QuotaConfigStore} store
   * @param {{ fetchImpl?: typeof fetch, turnSettleMs?: number, cooldownMs?: number, watchDebounceMs?: number }} [options]
   */
  constructor(ctx, store, options = {}) {
    this.ctx = ctx;
    this.store = store;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.turnSettleMs = options.turnSettleMs ?? TURN_SETTLE_DELAY_MS;
    this.cooldownMs = options.cooldownMs ?? AUTO_REFRESH_COOLDOWN_MS;
    this.watchDebounceMs = options.watchDebounceMs ?? 200;

    /** @type {Map<string, any>} */
    this.snapshots = new Map();
    /** @type {Map<string, Promise<any>>} */
    this.inFlight = new Map();
    /** @type {Map<string, { force: boolean, reason: string }>} */
    this.inFlightMeta = new Map();
    /** @type {Map<string, { force: boolean, reason: string, model: any }>} */
    this.pendingReruns = new Map();
    /** @type {Set<string>} */
    this.refreshingIds = new Set();
    /** @type {Map<string, number>} */
    this.lastAutoRefreshAt = new Map();
    /** @type {Map<string, ReturnType<typeof setTimeout>>} */
    this.pendingTimers = new Map();
    /** @type {Set<string>} */
    this.runningAgents = new Set();
    /** @type {Set<(event: any) => void>} */
    this.subscribers = new Set();
    /** @type {ReturnType<typeof setInterval> | null} */
    this.periodicTimer = null;
    /** @type {(() => void) | null} */
    this.agyPoolWatcherDispose = null;
    /** @type {Promise<void> | null} */
    this.bootstrapPromise = null;
    this.disposed = false;
  }

  /**
   * Mount Cordis hooks, auto-detect providers on first run, and kick off initial load.
   */
  mount() {
    const { ctx } = this;

    // Track running -> idle transitions globally across all agents (including subagents)
    // to refresh only the model's quota after each turn.
    const offStatus = ctx.on?.(
      'agent/status',
      ({ agent, status }) => {
        if (!agent?.id) return;
        if (status === 'running') {
          this.runningAgents.add(agent.id);
          return;
        }
        if (status === 'idle' && this.runningAgents.delete(agent.id)) {
          this.handleTurnCompleted(agent);
        }
      },
      { global: true },
    );

    const offDisposed = ctx.on?.(
      'agent/disposed',
      ({ agent }) => {
        if (agent?.id) this.runningAgents.delete(agent.id);
      },
      { global: true },
    );

    const refreshDeepSeekAccountIfEnabled = () => {
      if (this.store.getSnapshot().providers?.['deepseek-account']?.enabled) {
        this.refreshOne('deepseek-account', { force: true, reason: 'account-change' }).catch(() => {});
      }
    };
    const offAccountSignedOut = ctx.on?.('deepseek-account/signed-out', refreshDeepSeekAccountIfEnabled);
    const offAccountExpired = ctx.on?.('deepseek-account/session-expired', refreshDeepSeekAccountIfEnabled);
    const offCredRecord = ctx.on?.('credentials/record-updated', (key) => {
      if (typeof key === 'string' && key.includes('deepseek-account-platform')) {
        refreshDeepSeekAccountIfEnabled();
      }
    });

    ctx.effect?.(() => () => {
      this.dispose();
      offStatus?.();
      offDisposed?.();
      offAccountSignedOut?.();
      offAccountExpired?.();
      offCredRecord?.();
    });

    this.bootstrap().catch((err) => {
      ctx.logger?.warn?.(`dsh-quota: bootstrap failed: ${String(err)}`);
    });
  }

  async bootstrap() {
    if (this.bootstrapPromise) return this.bootstrapPromise;
    this.bootstrapPromise = (async () => {
      await this.store.migrateLegacyIfNeeded?.();
      let cfg = this.store.getSnapshot();
      if (!cfg.initialized) {
        const detected = await detectAvailableProviders(this.ctx);
        cfg = await this.store.update((draft) => {
          draft.version = CONFIG_VERSION;
          draft.initialized = true;
          for (const id of detected) {
            if (!draft.providers[id]) {
              draft.providers[id] = { enabled: true };
            }
          }
        });
      } else if ((cfg.version || 1) < CONFIG_VERSION) {
        cfg = await this.migrateConfigV1ToV2(cfg);
      }
      this.resetPeriodicTimer();
      await this.refreshEnabled({ force: false, reason: 'startup', includeState: false });
    })();
    return this.bootstrapPromise;
  }

  /**
   * Seamless one-time migration from v1 (combined zai/kimi/minimax) to v2
   * (region-split zai-cn/zai, kimi/moonshot-cn/moonshot, minimax-cn/minimax, and deepseek-account).
   */
  async migrateConfigV1ToV2(cfg) {
    const zaiWasEnabled = cfg.providers?.zai?.enabled === true && cfg.providers?.['zai-cn'] === undefined;
    const minimaxWasEnabled = cfg.providers?.minimax?.enabled === true && cfg.providers?.['minimax-cn'] === undefined;
    const kimiWasEnabled = cfg.providers?.kimi?.enabled === true && cfg.providers?.['moonshot-cn'] === undefined;
    const shouldCheckAccount = cfg.providers?.['deepseek-account'] === undefined;

    const [
      hasZaiCn,
      hasZaiGlobal,
      hasMiniMaxCn,
      hasMiniMaxGlobal,
      hasKimi,
      hasMoonshotCn,
      accountSignedIn,
    ] = await Promise.all([
      zaiWasEnabled ? resolveProviderCredential(this.ctx, 'zai-cn').then(Boolean) : false,
      zaiWasEnabled ? resolveProviderCredential(this.ctx, 'zai').then(Boolean) : false,
      minimaxWasEnabled ? resolveProviderCredential(this.ctx, 'minimax-cn').then(Boolean) : false,
      minimaxWasEnabled ? resolveProviderCredential(this.ctx, 'minimax').then(Boolean) : false,
      kimiWasEnabled ? resolveProviderCredential(this.ctx, 'kimi').then(Boolean) : false,
      kimiWasEnabled ? resolveProviderCredential(this.ctx, 'moonshot-cn').then(Boolean) : false,
      shouldCheckAccount ? isDeepSeekAccountSignedIn(this.ctx) : false,
    ]);

    const moveItemRefs = (draft, oldId, newId) => {
      if (Array.isArray(draft.itemOrder)) {
        draft.itemOrder = draft.itemOrder.map((id) => (id === oldId ? newId : id));
      }
      if (Array.isArray(draft.hiddenItemIds)) {
        draft.hiddenItemIds = draft.hiddenItemIds.map((id) => (id === oldId ? newId : id));
      }
      if (Array.isArray(draft.hiddenWindowKeys)) {
        const prefix = `${oldId}::`;
        draft.hiddenWindowKeys = draft.hiddenWindowKeys.map((k) =>
          k.startsWith(prefix) ? `${newId}::${k.slice(prefix.length)}` : k,
        );
      }
      if (draft.itemAliases && Object.prototype.hasOwnProperty.call(draft.itemAliases, oldId)) {
        if (!Object.prototype.hasOwnProperty.call(draft.itemAliases, newId)) {
          draft.itemAliases[newId] = draft.itemAliases[oldId];
        }
        delete draft.itemAliases[oldId];
      }
    };

    return this.store.update((draft) => {
      draft.version = CONFIG_VERSION;
      if (zaiWasEnabled && hasZaiCn) {
        draft.providers['zai-cn'] = { enabled: true };
        if (!hasZaiGlobal) {
          draft.providers.zai = { ...(draft.providers.zai || {}), enabled: false };
          moveItemRefs(draft, 'zai:default', 'zai-cn:default');
        }
      }
      if (minimaxWasEnabled && hasMiniMaxCn) {
        draft.providers['minimax-cn'] = { enabled: true };
        if (!hasMiniMaxGlobal) {
          draft.providers.minimax = { ...(draft.providers.minimax || {}), enabled: false };
          moveItemRefs(draft, 'minimax:default', 'minimax-cn:default');
        }
      }
      if (kimiWasEnabled && !hasKimi && hasMoonshotCn) {
        draft.providers['moonshot-cn'] = { enabled: true };
        draft.providers.kimi = { ...(draft.providers.kimi || {}), enabled: false };
        moveItemRefs(draft, 'kimi:default', 'moonshot-cn:default');
      }
      if (shouldCheckAccount && accountSignedIn) {
        draft.providers['deepseek-account'] = { enabled: true };
      }
    });
  }

  dispose() {
    this.disposed = true;
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
    if (this.agyPoolWatcherDispose) {
      this.agyPoolWatcherDispose();
      this.agyPoolWatcherDispose = null;
    }
    for (const t of this.pendingTimers.values()) clearTimeout(t);
    this.pendingTimers.clear();
    this.pendingReruns.clear();
    this.inFlightMeta.clear();
    this.subscribers.clear();
  }

  /**
   * Keep a lightweight directory watcher on `$DSH_HOME/agy-accounts/` whenever `agy-link`
   * is enabled so disk writes from async `agy usage` refreshes push over SSE immediately.
   */
  syncAgyPoolWatcher() {
    const enabled = !this.disposed && this.store.getSnapshot().providers?.['agy-link']?.enabled === true;
    if (!enabled) {
      if (this.agyPoolWatcherDispose) {
        this.agyPoolWatcherDispose();
        this.agyPoolWatcherDispose = null;
      }
      return;
    }
    if (this.agyPoolWatcherDispose) return;
    if (!isAgyLinkPresent(this.ctx)) return;
    this.agyPoolWatcherDispose = watchAgyPool(
      this.ctx,
      (snap) => this.handleAgyPoolChanged(snap),
      { debounceMs: this.watchDebounceMs },
    );
  }

  handleAgyPoolChanged(snap) {
    if (this.disposed || !snap) return;
    if (this.store.getSnapshot().providers?.['agy-link']?.enabled !== true) return;
    const prev = this.snapshots.get('agy-link');
    if (
      prev &&
      !prev.needsClientTrigger &&
      prev.fetchedAt === snap.fetchedAt &&
      JSON.stringify(prev.items) === JSON.stringify(snap.items)
    ) {
      return;
    }
    this.snapshots.set('agy-link', snap);
    this.broadcast({
      type: 'updated',
      sourceId: 'agy-link',
      reason: 'pool-watch',
      snapshot: snap,
      refreshingIds: [...this.refreshingIds],
    });
  }

  /** Subscribe to live state changes (used by SSE route). */
  subscribe(fn) {
    this.subscribers.add(fn);
    return () => {
      this.subscribers.delete(fn);
    };
  }

  broadcast(event) {
    for (const fn of this.subscribers) {
      try {
        fn(event);
      } catch {
        // Isolate broken SSE streams.
      }
    }
  }

  getEnabledSourceIds(cfg = this.store.getSnapshot()) {
    return Object.entries(cfg.providers || {})
      .filter(([, entry]) => entry?.enabled === true)
      .map(([id]) => id);
  }

  isSourceEnabled(sourceId) {
    return this.store.getSnapshot().providers?.[sourceId]?.enabled === true;
  }

  /** Cancel delayed work and remove state for a source disabled by the user. */
  invalidateSource(sourceId) {
    const timer = this.pendingTimers.get(sourceId);
    if (timer) clearTimeout(timer);
    this.pendingTimers.delete(sourceId);
    this.pendingReruns.delete(sourceId);
    this.lastAutoRefreshAt.delete(sourceId);
    this.refreshingIds.delete(sourceId);
    this.snapshots.delete(sourceId);
  }

  /**
   * Return enabled source IDs that have at least one visible (checked) item/window
   * for periodic refresh. Sources whose items (or all windows of those items) are all
   * unchecked by the user are skipped during background periodic refreshes.
   */
  getActivePeriodicSourceIds(cfg = this.store.getSnapshot()) {
    const enabled = this.getEnabledSourceIds(cfg);
    const hiddenItems = new Set(cfg.hiddenItemIds || []);
    const hiddenWindows = new Set(cfg.hiddenWindowKeys || []);

    return enabled.filter((sourceId) => {
      const snap = this.snapshots.get(sourceId);
      if (snap?.status === 'unconfigured') return false;
      if (!snap || !Array.isArray(snap.items) || snap.items.length === 0) {
        return true;
      }
      return snap.items.some((item) => {
        if (hiddenItems.has(item.id)) return false;
        const windows = Array.isArray(item.windows) ? item.windows : [];
        if (windows.length === 0) return true;
        return windows.some((w) => !hiddenWindows.has(`${item.id}::${w.id}`));
      });
    });
  }

  resetPeriodicTimer() {
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
    this.syncAgyPoolWatcher();
    if (this.disposed) return;
    const minutes = this.store.getSnapshot().refreshIntervalMinutes;
    if (!minutes || minutes <= 0) return;
    this.periodicTimer = setInterval(() => {
      const targets = this.getActivePeriodicSourceIds();
      if (targets.length === 0) return;
      this.refreshEnabled({ sourceIds: targets, force: false, reason: 'periodic', includeState: false }).catch(
        () => {},
      );
    }, minutes * 60_000);
    this.periodicTimer.unref?.();
  }

  /**
   * Called whenever an agent transitions from `running` to `idle`.
   * Identifies the model used in the completed turn and refreshes only its matching quota source(s).
   * If a source is still within its cooldown window, defers the refresh to run once cooldown expires
   * rather than dropping the turn's refresh.
   */
  handleTurnCompleted(agent) {
    const cfg = this.store.getSnapshot();
    if (!cfg.autoRefreshOnTurnEnd) return;

    const usedModel = this.extractUsedModel(agent);
    if (!usedModel) return;

    const enabledIds = this.getEnabledSourceIds(cfg);
    const matchedIds = matchSourcesForModel(usedModel, enabledIds);
    if (matchedIds.length === 0) return;

    const now = Date.now();
    for (const sourceId of matchedIds) {
      const last = this.lastAutoRefreshAt.get(sourceId) || 0;
      const remainingCooldown = Math.max(0, this.cooldownMs - (now - last));
      const delayMs = Math.max(this.turnSettleMs, remainingCooldown);

      this.ctx.logger?.debug?.(
        `dsh-quota: turn finished (${usedModel.provider}/${usedModel.model}) -> scheduling refresh for ${sourceId} in ${delayMs}ms`,
      );

      if (this.pendingTimers.has(sourceId)) {
        clearTimeout(this.pendingTimers.get(sourceId));
      }
      const timer = setTimeout(() => {
        this.pendingTimers.delete(sourceId);
        if (this.disposed) return;
        this.lastAutoRefreshAt.set(sourceId, Date.now());
        this.refreshOne(sourceId, { force: true, reason: 'turn-end', model: usedModel }).catch(() => {});
      }, delayMs);
      timer.unref?.();
      this.pendingTimers.set(sourceId, timer);
    }
  }

  extractUsedModel(agent) {
    try {
      const reqCfg = agent?.session?.requestHeader?.()?.config;
      if (reqCfg?.provider || reqCfg?.model) {
        return { provider: reqCfg.provider, model: reqCfg.model };
      }
    } catch {
      // Fall back to current selection.
    }
    try {
      const cur = agent?.model?.current?.();
      if (cur?.provider || cur?.model) {
        return { provider: cur.provider, model: cur.model };
      }
    } catch {
      // Fall back to agent options.
    }
    try {
      const opts = agent?.options;
      if (opts?.provider || opts?.model) {
        return { provider: opts.provider, model: opts.model };
      }
    } catch {
      // Ignore.
    }
    return null;
  }

  /**
   * Refresh a single quota source (deduplicated per sourceId, with trailing rerun
   * when a newer force/turn-end request arrives while an earlier fetch is in flight).
   */
  async refreshOne(sourceId, { force = true, reason = 'manual', model = null } = {}) {
    if (this.disposed || !this.isSourceEnabled(sourceId)) return null;
    if (sourceId === 'agy-link') {
      this.syncAgyPoolWatcher();
    }

    const existing = this.inFlight.get(sourceId);
    if (existing) {
      const meta = this.inFlightMeta.get(sourceId);
      const needsFollowUp =
        force &&
        (meta?.force === false ||
          reason === 'turn-end' ||
          reason === 'config' ||
          reason === 'credential');
      if (needsFollowUp) {
        this.pendingReruns.set(sourceId, { force: true, reason, model });
        if (reason === 'manual' || reason === 'config' || reason === 'credential') {
          return existing.then(() => this.inFlight.get(sourceId) ?? this.snapshots.get(sourceId));
        }
      }
      return existing;
    }

    const cfg = this.store.getSnapshot();
    const providerCfg = cfg.providers?.[sourceId] || {};

    this.refreshingIds.add(sourceId);
    this.broadcast({
      type: 'refreshing',
      sourceIds: [sourceId],
      refreshingIds: [...this.refreshingIds],
      reason,
      ...(model ? { model } : {}),
    });

    const job = Promise.resolve()
      .then(() =>
        queryProvider(this.ctx, sourceId, providerCfg, {
          force,
          fetchImpl: this.fetchImpl,
        }),
      )
      .then((snap) => {
        if (this.disposed || !this.isSourceEnabled(sourceId)) return null;
        const previous = this.snapshots.get(sourceId);
        if (snap.status === 'error' && Array.isArray(previous?.items) && previous.items.length > 0) {
          snap = {
            ...snap,
            items: previous.items,
            fetchedAt: previous.fetchedAt || snap.fetchedAt,
            stale: true,
          };
        }
        this.snapshots.set(sourceId, snap);
        return snap;
      })
      .catch((err) => {
        if (this.disposed || !this.isSourceEnabled(sourceId)) return null;
        const previous = this.snapshots.get(sourceId);
        const fallback = {
          sourceId,
          label: previous?.label || sourceId,
          status: 'error',
          message: err instanceof Error ? err.message : '刷新失败',
          fetchedAt: previous?.fetchedAt || Date.now(),
          items: previous?.items || [],
          ...(Array.isArray(previous?.items) && previous.items.length > 0 ? { stale: true } : {}),
        };
        this.snapshots.set(sourceId, fallback);
        return fallback;
      })
      .finally(() => {
        this.inFlight.delete(sourceId);
        this.inFlightMeta.delete(sourceId);
        const queued = !this.disposed ? this.pendingReruns.get(sourceId) : null;
        if (queued) {
          this.pendingReruns.delete(sourceId);
        } else {
          this.refreshingIds.delete(sourceId);
        }
        if (this.isSourceEnabled(sourceId) && this.snapshots.has(sourceId)) {
          this.broadcast({
            type: 'updated',
            sourceId,
            reason,
            snapshot: this.snapshots.get(sourceId),
            refreshingIds: [...this.refreshingIds],
          });
        } else {
          this.broadcast({ type: 'refreshing', refreshingIds: [...this.refreshingIds] });
        }
        if (queued && !this.disposed) {
          if (queued.reason === 'turn-end') {
            this.lastAutoRefreshAt.set(sourceId, Date.now());
          }
          this.refreshOne(sourceId, queued).catch(() => {});
        }
      });

    this.inFlight.set(sourceId, job);
    this.inFlightMeta.set(sourceId, { force: Boolean(force), reason });
    return job;
  }

  /**
   * Refresh all enabled sources (or a caller-provided subset).
   */
  async refreshEnabled({ sourceIds, force = true, reason = 'manual', includeState = true } = {}) {
    const enabled = this.getEnabledSourceIds();
    const enabledSet = new Set(enabled);
    const targets = Array.isArray(sourceIds) && sourceIds.length > 0
      ? [...new Set(sourceIds.filter((id) => typeof id === 'string' && enabledSet.has(id)))]
      : enabled;

    await Promise.allSettled(
      targets.map((id) => this.refreshOne(id, { force, reason })),
    );
    return includeState ? this.buildStatePayload({ includeClientTriggers: Boolean(force) }) : null;
  }

  /**
   * Build the full non-sensitive state snapshot for UI rendering & settings.
   */
  async buildStatePayload({ includeClientTriggers = false } = {}) {
    const config = this.store.getSnapshot();
    const enabledIds = this.getEnabledSourceIds(config);

    const providerStatuses = await Promise.all(
      PROVIDER_CATALOG.map(async (meta) => {
        const cfgEntry = config.providers?.[meta.id] || { enabled: false };
        const extraRefs = [];
        if (meta.id === 'magpie') {
          const discovered = discoverMagpieConfig(this.ctx, cfgEntry);
          if (discovered?.apiKeyEnv) extraRefs.push(discovered.apiKeyEnv);
        }
        const credInfo = await describeProviderCredential(this.ctx, meta.id, { extraRefs });
        return {
          ...meta,
          enabled: Boolean(cfgEntry.enabled),
          baseUrl: cfgEntry.baseUrl || '',
          credential: credInfo,
        };
      }),
    );

    const sources = enabledIds.map((id) => {
      const existing = this.snapshots.get(id);
      if (existing) {
        if (!includeClientTriggers && existing.needsClientTrigger) {
          const { needsClientTrigger: _drop, ...clean } = existing;
          return clean;
        }
        return existing;
      }
      const meta = PROVIDER_CATALOG.find((p) => p.id === id);
      return {
        sourceId: id,
        label: meta?.label || id,
        status: 'loading',
        message: '',
        fetchedAt: 0,
        items: [],
      };
    });

    return {
      config,
      sources,
      providers: providerStatuses,
      refreshingIds: [...this.refreshingIds],
    };
  }
}
