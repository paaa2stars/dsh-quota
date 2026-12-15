/**
 * Magpie Gateway quota adapter (`GET <baseURL>/magpie/quotas/cards`).
 *
 * Auto-discovers Magpie baseURL & apiKeyEnv from DSH's `llm-pi-ai` loader config
 * or `dsh-magpie-connector` settings — zero hardcoded ports or machine paths.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveDshHome } from '../store.js';
import { resolveRef } from '../credentials.js';
import { clampPercent, normalizeResetAt } from '../../shared/format.js';
import { fetchJson } from '../net.js';

function cleanBaseUrl(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim().replace(/\/+$/, '');
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return '';
  }
}

/**
 * Auto-discover Magpie gateway baseURL & credential ref name from DSH's runtime config.
 */
export function discoverMagpieConfig(ctx, providerConfig = {}) {
  const manualBase = cleanBaseUrl(providerConfig.baseUrl);
  if (manualBase) {
    return { baseUrl: manualBase, apiKeyEnv: 'MAGPIE_GATEWAY_KEY', source: 'config' };
  }

  // 1. Inspect Cordis loader entries for `llm-pi-ai` provider named `magpie`
  try {
    const loader = ctx?.get?.('loader') ?? ctx?.loader;
    if (loader && typeof loader.entries === 'function') {
      for (const entry of loader.entries()) {
        const cfg = entry?.options?.config ?? entry?.config;
        const magpie = cfg?.providers?.magpie;
        if (magpie && typeof magpie.baseURL === 'string') {
          const url = cleanBaseUrl(magpie.baseURL);
          if (url) {
            return {
              baseUrl: url,
              apiKeyEnv: typeof magpie.apiKeyEnv === 'string' && magpie.apiKeyEnv ? magpie.apiKeyEnv : 'MAGPIE_GATEWAY_KEY',
              source: 'dsh-llm-pi-ai',
            };
          }
        }
      }
    }
  } catch {
    // Ignore loader introspection errors.
  }

  // 2. Check dsh-magpie-connector plugin settings.json if present
  try {
    const settingsPath = join(resolveDshHome(ctx), 'plugins', 'dsh-magpie-connector', 'settings.json');
    if (existsSync(settingsPath)) {
      const data = JSON.parse(readFileSync(settingsPath, 'utf8'));
      const lines = Array.isArray(data?.lines) ? data.lines : [];
      for (const line of lines) {
        const url = cleanBaseUrl(line?.baseUrl);
        if (url && typeof line.id === 'string') {
          return {
            baseUrl: url,
            apiKeyEnv: `MAGPIE_LINE_${line.id.toUpperCase()}_API_KEY`,
            source: 'magpie-connector',
          };
        }
      }
    }
  } catch {
    // Ignore.
  }

  return null;
}

export function isMagpieConfigured(ctx, providerConfig = {}) {
  return discoverMagpieConfig(ctx, providerConfig) !== null;
}

function slugify(raw, fallback = 'item') {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || fallback;
}

/**
 * Normalize Magpie `/magpie/quotas/cards` payload into unified quota items
 * with deterministic stable item IDs and window IDs so per-account and
 * per-window filtering/ordering stay stable across refreshes.
 */
export function parseMagpieCards(payload) {
  const cards = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.cards)
      ? payload.cards
      : null;
  if (!cards) return [];

  const items = [];
  const seenIds = new Map();

  for (let idx = 0; idx < cards.length; idx += 1) {
    const card = cards[idx];
    if (!card || typeof card !== 'object') continue;
    const provider = String(card.provider || 'unknown').trim();
    const accountRaw = String(card.user || card.account || card.label || card.name || '').trim();
    const labelName = String(card.label || card.name || card.user || card.account || provider).trim();
    const plan = typeof card.plan === 'string' ? card.plan.trim() : '';

    const windows = [];
    const seenWinIds = new Set();
    const rawWindows = Array.isArray(card.windows) ? card.windows : [];
    const labelCounts = new Map();
    for (const rw of rawWindows) {
      if (!rw || typeof rw !== 'object' || (rw.aside === true && rw.text === true)) continue;
      const key = String(rw.label || rw.name || '').trim().toLowerCase();
      if (key) labelCounts.set(key, (labelCounts.get(key) || 0) + 1);
    }

    for (let wi = 0; wi < rawWindows.length; wi += 1) {
      const w = rawWindows[wi];
      if (!w || typeof w !== 'object') continue;
      // Skip Magpie informational aside banners (e.g. ZCode gift-plan sign-in notices).
      if (w.aside === true && w.text === true) continue;
      const baseLabel = String(w.label || w.name || `窗口 ${wi + 1}`).trim();
      const poolName = typeof w.pool === 'string' ? w.pool.trim() : '';
      const isDupLabel = (labelCounts.get(baseLabel.toLowerCase()) || 0) > 1;
      const wLabel = isDupLabel && poolName ? `${poolName} · ${baseLabel}` : baseLabel;
      const resetsAt = normalizeResetAt(
        w.resetsAt ?? w.resets_at ?? w.resetAt ?? w.reset_at ?? w.resetTime ?? w.nextResetTime,
      );

      // Try numeric percentage first.
      // In Magpie's `/magpie/quotas/cards` schema, `w.used` is a 0..100 percentage even
      // when `w.limit` is present, and Go's `omitempty` omits `w.amount` (and/or `w.used`)
      // when a window resets to 0 (e.g. ZCode `0 / 12000`).
      const parseRatioFromDisplay = () => {
        if (typeof w.display !== 'string') return null;
        const m = w.display.trim().match(/^([\d,.]+)\s*\/\s*([\d,.]+)$/);
        if (!m) return null;
        const numUsed = Number(m[1].replace(/,/g, ''));
        const numLimit = Number(m[2].replace(/,/g, ''));
        if (Number.isFinite(numUsed) && Number.isFinite(numLimit) && numLimit > 0) {
          return clampPercent((numUsed / numLimit) * 100);
        }
        return null;
      };

      let usedPct = null;
      if (typeof w.usedPercent === 'number' && Number.isFinite(w.usedPercent)) {
        usedPct = clampPercent(w.usedPercent);
      } else if (typeof w.percent === 'number' && Number.isFinite(w.percent)) {
        usedPct = clampPercent(w.percent);
      } else if (typeof w.limit === 'number' && w.limit > 0) {
        const usedAmt =
          typeof w.amount === 'number' && Number.isFinite(w.amount)
            ? w.amount
            : typeof w.balance === 'number' && Number.isFinite(w.balance)
              ? Math.max(0, w.limit - w.balance)
              : null;
        if (usedAmt !== null) {
          usedPct = clampPercent((usedAmt / w.limit) * 100);
        } else if (typeof w.used === 'number' && Number.isFinite(w.used)) {
          usedPct = clampPercent(w.used <= 100 ? w.used : (w.used / w.limit) * 100);
        } else {
          usedPct = parseRatioFromDisplay();
        }
      } else if (typeof w.used === 'number' && Number.isFinite(w.used)) {
        usedPct = clampPercent(w.used);
      } else {
        usedPct = parseRatioFromDisplay();
      }

      let text = '';
      if (w.unlimited === true) {
        text = '无限';
      } else if (typeof w.display === 'string' && w.display.trim()) {
        text = w.display.trim();
      } else if (typeof w.balance === 'number' && Number.isFinite(w.balance)) {
        text = w.limit ? `${w.balance} / ${w.limit}` : String(w.balance);
      } else if (typeof w.text === 'string' && w.text.trim()) {
        text = w.text.trim();
      }

      if (usedPct === null && !text) continue;
      let winId = slugify(w.name || w.label, `w${wi}`);
      if (seenWinIds.has(winId)) winId = `${winId}-${wi}`;
      seenWinIds.add(winId);

      windows.push({
        id: winId,
        label: wLabel,
        ...(usedPct !== null
          ? { usedPercent: usedPct, remainingPercent: clampPercent(100 - usedPct) }
          : {}),
        ...(text ? { text } : {}),
        resetsAt,
      });
    }

    // Balance fallback on card
    if (card.balance !== undefined && card.balance !== null && String(card.balance).trim() !== '') {
      windows.push({
        id: 'balance',
        label: '余额',
        text: String(card.balance).trim(),
        resetsAt: '',
      });
    }

    // Credits object fallback
    if (card.credits && typeof card.credits === 'object' && windows.length === 0) {
      const c = card.credits;
      const limit = Number(c.limit);
      const used = Number(c.used);
      const remaining = Number(c.remaining);
      const unit = c.unit ? ` ${c.unit}` : '';
      let usedPct = null;
      if (Number.isFinite(limit) && limit > 0) {
        if (Number.isFinite(used)) usedPct = clampPercent((used / limit) * 100);
        else if (Number.isFinite(remaining)) usedPct = clampPercent(((limit - remaining) / limit) * 100);
      }
      const text = Number.isFinite(remaining)
        ? Number.isFinite(limit)
          ? `${remaining}/${limit}${unit}`
          : `${remaining}${unit}`
        : '';
      if (usedPct !== null || text) {
        windows.push({
          id: 'credits',
          label: 'Credits',
          ...(usedPct !== null
            ? { usedPercent: usedPct, remainingPercent: clampPercent(100 - usedPct) }
            : {}),
          ...(text ? { text } : {}),
          resetsAt: '',
        });
      }
    }

    const prettyProvider = provider.charAt(0).toUpperCase() + provider.slice(1);
    const shortLabel = labelName || prettyProvider;

    const baseId = `magpie:${slugify(provider, 'unknown')}:${slugify(accountRaw || labelName, 'default')}`;
    const dupCount = seenIds.get(baseId) || 0;
    seenIds.set(baseId, dupCount + 1);
    const stableId = dupCount === 0 ? baseId : `${baseId}-${dupCount + 1}`;

    items.push({
      id: stableId,
      provider: provider.toLowerCase(),
      groupLabel: shortLabel,
      shortLabel,
      ...(plan ? { plan } : {}),
      status: card.error ? 'error' : windows.length > 0 ? 'ok' : 'partial',
      message: typeof card.error === 'string' ? card.error : '',
      windows,
    });
  }

  return items;
}

export async function queryMagpie(ctx, providerConfig = {}, { signal, fetchImpl = fetch } = {}) {
  const discovered = discoverMagpieConfig(ctx, providerConfig);
  if (!discovered) {
    return {
      sourceId: 'magpie',
      label: 'Magpie 网关',
      status: 'unconfigured',
      message: '未配置 Magpie 网关地址',
      fetchedAt: Date.now(),
      items: [],
    };
  }

  const cred =
    (await resolveRef(ctx, discovered.apiKeyEnv)) ||
    (await resolveRef(ctx, 'MAGPIE_GATEWAY_KEY'));
  if (!cred) {
    return {
      sourceId: 'magpie',
      label: 'Magpie 网关',
      status: 'unconfigured',
      message: `未配置凭据 (${discovered.apiKeyEnv})`,
      fetchedAt: Date.now(),
      items: [],
    };
  }

  try {
    const res = await fetchJson(`${discovered.baseUrl}/magpie/quotas/cards`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cred.value}` },
      timeoutMs: 10000,
      signal,
      fetchImpl,
    });
    if (!res.ok) {
      return {
        sourceId: 'magpie',
        label: 'Magpie 网关',
        status: 'error',
        message: res.status === 401 || res.status === 403 ? 'Magpie 凭据认证失败' : `HTTP ${res.status}`,
        fetchedAt: Date.now(),
        items: [],
      };
    }
    const items = parseMagpieCards(res.data);
    return {
      sourceId: 'magpie',
      label: 'Magpie 网关',
      status: items.length > 0 ? 'ok' : 'partial',
      message: items.length === 0 ? 'Magpie 暂无订阅额度卡片' : '',
      fetchedAt: Date.now(),
      items,
    };
  } catch (err) {
    return {
      sourceId: 'magpie',
      label: 'Magpie 网关',
      status: 'error',
      message: err instanceof Error ? err.message : '请求失败',
      fetchedAt: Date.now(),
      items: [],
    };
  }
}
