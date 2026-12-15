/**
 * Antigravity (`dsh-agy-link`) quota adapter.
 *
 * Reads `$DSH_HOME/agy-accounts/pool.json` directly (always works regardless of
 * browser-access auth settings) and triggers `/plugins/agy-link/pool/refresh-quota`
 * on force / post-turn refreshes.
 */

import { existsSync, readFileSync, watch } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { resolveDshHome } from '../store.js';
import { clampPercent, normalizeResetAt } from '../../shared/format.js';
import { fetchJson } from '../net.js';

let agyTriggerSeq = 0;

const FAMILY_LABELS = {
  google: { label: 'Gemini', shortLabel: 'Gemini' },
  argon: { label: 'Gemini Argon', shortLabel: 'Gemini Argon' },
  anthropic: { label: 'Claude', shortLabel: 'Claude' },
  openai: { label: 'GPT', shortLabel: 'GPT' },
};

export function agyPoolFilePath(ctx) {
  return join(resolveDshHome(ctx), 'agy-accounts', 'pool.json');
}

export function isAgyLinkPresent(ctx) {
  return existsSync(agyPoolFilePath(ctx));
}

export function parseAgyPoolPayload(payload) {
  if (!payload || !Array.isArray(payload.accounts)) return { items: [], updatedAt: 0 };

  const enabledAccounts = payload.accounts.filter((a) => a && typeof a.id === 'string' && a.enabled !== false);
  const multiAccount = enabledAccounts.length > 1;
  const items = [];
  let maxUpdated = 0;

  for (let idx = 0; idx < enabledAccounts.length; idx += 1) {
    const acc = enabledAccounts[idx];
    const alias =
      typeof acc.alias === 'string' && acc.alias.trim() && !acc.defaultAlias
        ? acc.alias.trim()
        : multiAccount
          ? `账号 ${idx + 1}`
          : '';
    const plan = typeof acc.planTier === 'string' && acc.planTier ? acc.planTier.toUpperCase() : '';
    const quotas = acc.quotas && typeof acc.quotas === 'object' ? acc.quotas : {};

    for (const [family, info] of Object.entries(FAMILY_LABELS)) {
      const q = quotas[family];
      if (!q || typeof q !== 'object') continue;
      if (Number.isFinite(q.updatedAt) && q.updatedAt > maxUpdated) maxUpdated = q.updatedAt;

      const windows = [];
      if (typeof q.remainingFraction === 'number' && Number.isFinite(q.remainingFraction)) {
        const remaining = clampPercent(q.remainingFraction * 100);
        const used = clampPercent(100 - remaining);
        windows.push({
          id: '5h',
          label: '5小时额度',
          usedPercent: used,
          remainingPercent: remaining,
          resetsAt: normalizeResetAt(q.resetTime),
        });
      }
      if (typeof q.weeklyFraction === 'number' && Number.isFinite(q.weeklyFraction)) {
        const remaining = clampPercent(q.weeklyFraction * 100);
        const used = clampPercent(100 - remaining);
        windows.push({
          id: '7d',
          label: '周额度',
          usedPercent: used,
          remainingPercent: remaining,
          resetsAt: normalizeResetAt(q.weeklyResetTime),
        });
      }
      if (windows.length === 0) continue;

      const suffix = alias ? ` (${alias})` : '';
      items.push({
        id: `agy-link:${acc.id}:${family}`,
        provider: 'antigravity',
        family,
        groupLabel: `${info.label}${suffix}`,
        shortLabel: `${info.shortLabel}${suffix}`,
        ...(plan ? { plan } : {}),
        status: acc.authRequired ? 'error' : 'ok',
        message: acc.authRequired ? 'Antigravity 登录已过期，请重新登录' : '',
        windows,
      });
    }
  }

  return { items, updatedAt: maxUpdated };
}

function readPoolFile(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function buildAgySnapshotFromPayload(payload, { needsClientTrigger = null } = {}) {
  if (!payload) {
    return {
      sourceId: 'agy-link',
      label: 'Antigravity',
      status: 'unconfigured',
      message: '未检测到 Antigravity 已登录账号',
      fetchedAt: Date.now(),
      items: [],
    };
  }
  const finalParsed = parseAgyPoolPayload(payload);
  return {
    sourceId: 'agy-link',
    label: 'Antigravity',
    status: finalParsed.items.length > 0 ? 'ok' : 'partial',
    message: finalParsed.items.length === 0 ? '暂无额度数据' : '',
    fetchedAt: finalParsed.updatedAt || Date.now(),
    ...(needsClientTrigger ? { needsClientTrigger } : {}),
    items: finalParsed.items,
  };
}

/**
 * Watch `$DSH_HOME/agy-accounts/` for atomic `pool.json` replacements written by
 * `dsh-agy-link`, so quota updates push to the UI the moment they land on disk
 * regardless of how long `agy usage` or background sync took.
 */
export function watchAgyPool(ctx, onChange, { debounceMs = 200 } = {}) {
  const filePath = agyPoolFilePath(ctx);
  const dir = dirname(filePath);
  const targetName = basename(filePath);
  if (!existsSync(dir)) return null;

  let timer = null;
  let closed = false;
  let lastSig = '';
  const initial = readPoolFile(filePath);
  if (initial) {
    const parsed = parseAgyPoolPayload(initial);
    lastSig = `${parsed.updatedAt}:${JSON.stringify(parsed.items)}`;
  }

  const emitIfChanged = () => {
    timer = null;
    if (closed) return;
    const fresh = readPoolFile(filePath);
    if (!fresh) return;
    const parsed = parseAgyPoolPayload(fresh);
    const sig = `${parsed.updatedAt}:${JSON.stringify(parsed.items)}`;
    if (sig === lastSig) return;
    lastSig = sig;
    try {
      onChange(buildAgySnapshotFromPayload(fresh));
    } catch {
      // Isolate callback errors.
    }
  };

  let watcher = null;
  try {
    watcher = watch(dir, { persistent: false }, (_eventType, filename) => {
      if (closed) return;
      if (filename) {
        const name = typeof filename === 'string' ? filename : String(filename);
        if (name !== targetName) return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(emitIfChanged, debounceMs);
      timer.unref?.();
    });
    watcher.on?.('error', () => {});
  } catch {
    return null;
  }

  return () => {
    closed = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    try {
      watcher?.close?.();
    } catch {
      // Ignore close errors.
    }
  };
}

export async function queryAgyLink(
  ctx,
  { force = false, signal, fetchImpl = fetch, pollMaxAttempts = 10, pollIntervalMs = 1000 } = {},
) {
  const filePath = agyPoolFilePath(ctx);
  let payload = readPoolFile(filePath);
  const before = parseAgyPoolPayload(payload);
  let clientTrigger = null;

  if (force) {
    let origin = '';
    try {
      const webServer = ctx?.get?.('webServer');
      origin = typeof webServer?.getOrigin === 'function' ? webServer.getOrigin() : '';
    } catch {
      origin = '';
    }
    if (origin) {
      try {
        const res = await fetchJson(`${origin}/plugins/agy-link/pool/refresh-quota`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
          timeoutMs: 4000,
          signal,
          fetchImpl,
        });
        if (res.status === 401 || res.status === 403) {
          clientTrigger = {
            id: `agy-${Date.now()}-${++agyTriggerSeq}`,
            method: 'POST',
            path: '/plugins/agy-link/pool/refresh-quota',
            baselineUpdatedAt: before.updatedAt || 0,
          };
        } else if (res.ok) {
          // Wait for agy-link background refresh to flush pool.json
          for (let i = 0; i < pollMaxAttempts; i += 1) {
            await sleep(pollIntervalMs, undefined, { signal });
            const fresh = readPoolFile(filePath);
            const parsed = parseAgyPoolPayload(fresh);
            if (parsed.updatedAt > before.updatedAt) {
              payload = fresh;
              break;
            }
          }
        }
      } catch {
        // Non-fatal: still return latest cached pool.json below.
      }
    }
  }

  return buildAgySnapshotFromPayload(payload, { needsClientTrigger: clientTrigger });
}
