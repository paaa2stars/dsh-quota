/**
 * Antigravity (`dsh-agy-link`) quota adapter.
 *
 * Reads `$DSH_HOME/agy-accounts/pool.json` directly (always works regardless of
 * browser-access auth settings) and triggers `/plugins/agy-link/pool/refresh-quota`
 * on force / post-turn refreshes.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { resolveDshHome } from '../store.js';
import { clampPercent, normalizeResetAt } from '../../shared/format.js';
import { fetchJson } from '../net.js';

const FAMILY_LABELS = {
  google: { label: 'Gemini', shortLabel: 'Gemini' },
  argon: { label: 'Gemini Argon', shortLabel: 'Argon' },
  anthropic: { label: 'Claude (AGY)', shortLabel: 'AGY Claude' },
  openai: { label: 'GPT (AGY)', shortLabel: 'AGY GPT' },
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
          label: '5小时',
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
          label: '7天',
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
        groupLabel: `Antigravity · ${info.label}${suffix}`,
        shortLabel: `${info.shortLabel}${suffix}`,
        ...(plan ? { plan } : {}),
        status: acc.authRequired ? 'error' : 'ok',
        message: acc.authRequired ? '请在 dsh-agy-link 重新登录' : '',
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

export async function queryAgyLink(ctx, { force = false, signal, fetchImpl = fetch } = {}) {
  const filePath = agyPoolFilePath(ctx);
  let payload = readPoolFile(filePath);
  const before = parseAgyPoolPayload(payload);
  let needsClientTrigger = false;

  if (force) {
    const webServer = ctx?.get?.('webServer');
    const origin = typeof webServer?.getOrigin === 'function' ? webServer.getOrigin() : '';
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
          needsClientTrigger = true;
        } else if (res.ok) {
          // Wait briefly for agy-link background refresh to flush pool.json
          for (let i = 0; i < 6; i += 1) {
            await sleep(1200, undefined, { signal });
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

  const finalParsed = parseAgyPoolPayload(payload);
  if (!payload) {
    return {
      sourceId: 'agy-link',
      label: 'Antigravity',
      status: 'unconfigured',
      message: '未检测到 dsh-agy-link 账号池',
      fetchedAt: Date.now(),
      items: [],
    };
  }

  return {
    sourceId: 'agy-link',
    label: 'Antigravity',
    status: finalParsed.items.length > 0 ? 'ok' : 'partial',
    message: finalParsed.items.length === 0 ? '暂无额度数据' : '',
    fetchedAt: finalParsed.updatedAt || Date.now(),
    ...(needsClientTrigger ? { needsClientTrigger: { method: 'POST', path: '/plugins/agy-link/pool/refresh-quota' } } : {}),
    items: finalParsed.items,
  };
}
