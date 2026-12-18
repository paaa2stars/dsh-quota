/**
 * Authenticated HTTP + SSE API routes for `dsh-quota` mounted under `/dsh-quota/api`.
 * Protected by DSH's `auth: 'required'` policy.
 */

import { PROVIDER_BY_ID } from '../shared/format.js';
import { saveProviderCredential } from './credentials.js';

export const API_PREFIX = '/dsh-quota/api';
const MAX_BODY_BYTES = 128 * 1024;

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Request body too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON payload');
    err.status = 400;
    throw err;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Create the HTTP request handler for `/dsh-quota/api/*`.
 */
export function createApiHandler(ctx, manager, store) {
  return async function handleApiRequest(req, res) {
    try {
      const method = (req.method || 'GET').toUpperCase();
      const parsed = new URL(req.url || '/', 'http://localhost');
      const subpath = parsed.pathname.startsWith(API_PREFIX)
        ? parsed.pathname.slice(API_PREFIX.length) || '/'
        : parsed.pathname;

      // GET /state — full snapshot (config + sources + non-sensitive provider metadata)
      if (method === 'GET' && (subpath === '/state' || subpath === '/')) {
        const state = await manager.buildStatePayload();
        return sendJson(res, 200, { ok: true, ...state });
      }

      // GET /events — Server-Sent Events stream for instant post-turn refresh updates
      if (method === 'GET' && subpath === '/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);

        const unsubscribe = manager.subscribe((evt) => {
          try {
            res.write(`event: quota\ndata: ${JSON.stringify(evt)}\n\n`);
          } catch {
            // Stream closed.
          }
        });

        const keepAlive = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            // Stream closed.
          }
        }, 25_000);
        keepAlive.unref?.();

        const cleanup = () => {
          clearInterval(keepAlive);
          unsubscribe();
        };
        req.on('close', cleanup);
        res.on('close', cleanup);
        return;
      }

      // POST /refresh — trigger refresh for all enabled sources or specific { sourceIds, force }
      if (method === 'POST' && subpath === '/refresh') {
        const body = await readJsonBody(req);
        const sourceIds = Array.isArray(body.sourceIds) ? body.sourceIds : undefined;
        const force = body.force !== false;
        const state = await manager.refreshEnabled({ sourceIds, force, reason: 'manual' });
        return sendJson(res, 200, { ok: true, ...state });
      }

      // POST /config — update general settings or toggle/configure providers
      if (method === 'POST' && subpath === '/config') {
        const body = await readJsonBody(req);
        const toRefresh = [];
        const disabledIds = [];
        const previousInterval = store.getSnapshot().refreshIntervalMinutes;

        const nextConfig = await store.update((draft) => {
          draft.initialized = true;
          if (typeof body.placement === 'string' && ['corner', 'sidebar', 'bottom', 'off'].includes(body.placement)) {
            draft.placement = body.placement;
          } else if (typeof body.showBar === 'boolean') {
            draft.placement = body.showBar ? (draft.placement === 'off' ? 'corner' : draft.placement) : 'off';
          }
          if (typeof body.cornerCollapsed === 'boolean') draft.cornerCollapsed = body.cornerCollapsed;
          if (typeof body.sidebarCollapsed === 'boolean') draft.sidebarCollapsed = body.sidebarCollapsed;
          if (body.displayMode === 'remaining' || body.displayMode === 'used') {
            draft.displayMode = body.displayMode;
          }
          if (typeof body.showRatio === 'boolean') {
            draft.showRatio = body.showRatio;
          }
          if (typeof body.autoRefreshOnTurnEnd === 'boolean') {
            draft.autoRefreshOnTurnEnd = body.autoRefreshOnTurnEnd;
          }
          if (body.refreshIntervalMinutes !== undefined) {
            const n = Number(body.refreshIntervalMinutes);
            if (Number.isFinite(n) && n >= 0) {
              draft.refreshIntervalMinutes = Math.min(1440, Math.round(n));
            }
          }
          if (Array.isArray(body.hiddenItemIds)) {
            draft.hiddenItemIds = body.hiddenItemIds.filter((x) => typeof x === 'string');
          }
          if (Array.isArray(body.hiddenWindowKeys)) {
            draft.hiddenWindowKeys = body.hiddenWindowKeys.filter((x) => typeof x === 'string');
          }
          if (Array.isArray(body.itemOrder)) {
            draft.itemOrder = body.itemOrder.filter((x) => typeof x === 'string');
          }
          if (body.itemAliases && typeof body.itemAliases === 'object' && !Array.isArray(body.itemAliases)) {
            const nextAliases = { ...(draft.itemAliases || {}) };
            for (const [id, alias] of Object.entries(body.itemAliases)) {
              if (typeof id !== 'string' || !id) continue;
              const trimmed = typeof alias === 'string' ? alias.trim().slice(0, 60) : '';
              if (trimmed) nextAliases[id] = trimmed;
              else delete nextAliases[id];
            }
            draft.itemAliases = nextAliases;
          }
          if (body.providers && typeof body.providers === 'object') {
            for (const [id, patch] of Object.entries(body.providers)) {
              if (!PROVIDER_BY_ID[id] || !patch || typeof patch !== 'object') continue;
              const prev = draft.providers[id] || { enabled: false };
              const nextEnabled =
                typeof patch.enabled === 'boolean' ? patch.enabled : Boolean(prev.enabled);
              const nextBaseUrl =
                typeof patch.baseUrl === 'string'
                  ? patch.baseUrl.trim().replace(/\/+$/, '')
                  : prev.baseUrl || '';
              const baseUrlChanged = typeof patch.baseUrl === 'string' && nextBaseUrl !== (prev.baseUrl || '');

              if (nextEnabled && (!prev.enabled || baseUrlChanged)) {
                toRefresh.push(id);
              } else if (!nextEnabled && prev.enabled) {
                disabledIds.push(id);
              }

              draft.providers[id] = {
                ...prev,
                enabled: nextEnabled,
                ...(typeof patch.baseUrl === 'string' ? { baseUrl: nextBaseUrl } : {}),
              };
            }
          }
        });

        for (const id of disabledIds) {
          manager.invalidateSource(id);
        }

        if (nextConfig.refreshIntervalMinutes !== previousInterval) {
          manager.resetPeriodicTimer();
        } else {
          manager.syncAgyPoolWatcher();
        }
        if (toRefresh.length > 0) {
          // Wait briefly so fast sources return populated items immediately,
          // while slow sources finish in the background and push via SSE.
          const refreshJob = manager
            .refreshEnabled({ sourceIds: toRefresh, force: true, reason: 'config', includeState: false })
            .catch(() => {});
          let budgetTimer = null;
          await Promise.race([
            refreshJob,
            new Promise((resolve) => {
              budgetTimer = setTimeout(resolve, 2000);
              budgetTimer.unref?.();
            }),
          ]);
          if (budgetTimer) clearTimeout(budgetTimer);
        }
        const state = await manager.buildStatePayload();
        manager.broadcast({ type: 'config', ...state });
        return sendJson(res, 200, { ok: true, ...state });
      }

      // POST /credential — store or clear a provider's API key/token in DSH's credentials store
      if (method === 'POST' && subpath === '/credential') {
        const body = await readJsonBody(req);
        const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
        if (!PROVIDER_BY_ID[providerId]) {
          return sendJson(res, 400, { ok: false, error: 'Unknown providerId' });
        }
        const value = typeof body.value === 'string' ? body.value : '';
        const saved = await saveProviderCredential(ctx, providerId, value);
        if (saved.configured) {
          // Auto-enable & refresh once user saves a key.
          await store.update((draft) => {
            draft.initialized = true;
            draft.providers[providerId] = { ...(draft.providers[providerId] || {}), enabled: true };
          });
          await manager.refreshOne(providerId, { force: true, reason: 'credential' });
        } else {
          manager.snapshots.delete(providerId);
          if (store.getSnapshot().providers?.[providerId]?.enabled) {
            await manager.refreshOne(providerId, { force: true, reason: 'credential' });
          }
        }
        const state = await manager.buildStatePayload();
        manager.broadcast({ type: 'config', ...state });
        return sendJson(res, 200, { ok: true, ...state });
      }

      return sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${method} ${subpath}` });
    } catch (err) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      return sendJson(res, status, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };
}

export function mountApiRoutes(ctx, manager, store) {
  ctx.inject(['webServer'], (webCtx) => {
    const handler = createApiHandler(ctx, manager, store);
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: API_PREFIX,
        auth: 'required',
        handler,
      }),
    );
  });
}
