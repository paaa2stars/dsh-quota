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
import { isDeepSeekAccountSignedIn } from './providers/deepseek-account.js';
import { discoverMagpieConfig } from './providers/magpie.js';
import { detectAvailableProviders, queryProvider } from './providers/index.js';
import { CONFIG_VERSION } from './store.js';

const TURN_SETTLE_DELAY_MS = 1500;
const AUTO_REFRESH_COOLDOWN_MS = 10_000;

export class QuotaManager {
  /**
   * @param {any} ctx
   * @param {import('./store.js').QuotaConfigStore} store
   * @param {{ fetchImpl?: typeof fetch, turnSettleMs?: number, cooldownMs?: number }} [options]
   */
  constructor(ctx, store, options = {}) {
    this.ctx = ctx;
    this.store = store;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.turnSettleMs = options.turnSettleMs ?? TURN_SETTLE_DELAY_MS;
    this.cooldownMs = options.cooldownMs ?? AUTO_REFRESH_COOLDOWN_MS;

    /** @type {Map<string, any>} */
    this.snapshots = new Map();
    /** @type {Map<string, Promise<any>>} */
    this.inFlight = new Map();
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
    this.disposed = false;
  }

  /**
   * Mount Cordis hooks, auto-detect providers on first run, and kick off initial load.
   */
  mount() {
    const { ctx } = this;

    // Track running -> idle transitions to refresh only the model's quota after each turn.
    const offStatus = ctx.on?.('agent/status', ({ agent, status }) => {
      if (!agent?.id) return;
      if (status === 'running') {
        this.runningAgents.add(agent.id);
        return;
      }
      if (status === 'idle' && this.runningAgents.delete(agent.id)) {
        this.handleTurnCompleted(agent);
      }
    });

    const offDisposed = ctx.on?.('agent/disposed', ({ agent }) => {
      if (agent?.id) this.runningAgents.delete(agent.id);
    });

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
    await this.refreshEnabled({ force: false, reason: 'startup' });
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
    for (const t of this.pendingTimers.values()) clearTimeout(t);
    this.pendingTimers.clear();
    this.subscribers.clear();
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
    if (this.disposed) return;
    const minutes = this.store.getSnapshot().refreshIntervalMinutes;
    if (!minutes || minutes <= 0) return;
    this.periodicTimer = setInterval(() => {
      const targets = this.getActivePeriodicSourceIds();
      if (targets.length === 0) return;
      this.refreshEnabled({ sourceIds: targets, force: false, reason: 'periodic' }).catch(() => {});
    }, minutes * 60_000);
    this.periodicTimer.unref?.();
  }

  /**
   * Called whenever an agent transitions from `running` to `idle`.
   * Identifies the model used in the completed turn and refreshes only its matching quota source(s).
   */
  handleTurnCompleted(agent) {
    const cfg = this.store.getSnapshot();
    if (!cfg.autoRefreshOnTurnEnd) return;

    const usedModel = this.extractUsedModel(agent);
    if (!usedModel) return;

    const enabledIds = this.getEnabledSourceIds(cfg);
    const matchedIds = matchSourcesForModel(usedModel, enabledIds);
    if (matchedIds.length === 0) return;

    this.ctx.logger?.debug?.(
      `dsh-quota: turn finished (${usedModel.provider}/${usedModel.model}) -> scheduling refresh for [${matchedIds.join(', ')}]`,
    );

    const now = Date.now();
    for (const sourceId of matchedIds) {
      const last = this.lastAutoRefreshAt.get(sourceId) || 0;
      if (now - last < this.cooldownMs) continue;

      if (this.pendingTimers.has(sourceId)) {
        clearTimeout(this.pendingTimers.get(sourceId));
      }
      const timer = setTimeout(() => {
        this.pendingTimers.delete(sourceId);
        if (this.disposed) return;
        this.lastAutoRefreshAt.set(sourceId, Date.now());
        this.refreshOne(sourceId, { force: true, reason: 'turn-end', model: usedModel }).catch(() => {});
      }, this.turnSettleMs);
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
      // Ignore.
    }
    return null;
  }

  /**
   * Refresh a single quota source (deduplicated per sourceId).
   */
  async refreshOne(sourceId, { force = true, reason = 'manual', model = null } = {}) {
    if (this.inFlight.has(sourceId)) {
      return this.inFlight.get(sourceId);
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
        this.snapshots.set(sourceId, snap);
        return snap;
      })
      .catch((err) => {
        const fallback = {
          sourceId,
          label: sourceId,
          status: 'error',
          message: err instanceof Error ? err.message : '刷新失败',
          fetchedAt: Date.now(),
          items: this.snapshots.get(sourceId)?.items || [],
        };
        this.snapshots.set(sourceId, fallback);
        return fallback;
      })
      .finally(() => {
        this.inFlight.delete(sourceId);
        this.refreshingIds.delete(sourceId);
        this.broadcast({
          type: 'updated',
          sourceId,
          reason,
          snapshot: this.snapshots.get(sourceId),
          refreshingIds: [...this.refreshingIds],
        });
      });

    this.inFlight.set(sourceId, job);
    return job;
  }

  /**
   * Refresh all enabled sources (or a caller-provided subset).
   */
  async refreshEnabled({ sourceIds, force = true, reason = 'manual' } = {}) {
    const enabled = this.getEnabledSourceIds();
    const targets = Array.isArray(sourceIds) && sourceIds.length > 0
      ? sourceIds.filter((id) => typeof id === 'string')
      : enabled;

    await Promise.allSettled(
      targets.map((id) => this.refreshOne(id, { force, reason })),
    );
    return this.buildStatePayload();
  }

  /**
   * Build the full non-sensitive state snapshot for UI rendering & settings.
   */
  async buildStatePayload() {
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
      if (existing) return existing;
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
