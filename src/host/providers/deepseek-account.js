/**
 * DeepSeek Account (`@deepseek-ai/dsh-deepseek-account`) native balance adapter.
 *
 * Uses DSH's official host Cordis service `ctx.deepseekAccount` (`getState` & `getBalance`)
 * without ever reading or handling any raw login token.
 * Exposes three individually toggleable windows per currency: 总额 / 余额 / 赠金.
 */

import { buildDeepSeekBalanceWindows, parseScaledDecimal } from '../../shared/format.js';

const ACCOUNT_CLIENT_VERSION = '0.5.0';

export function getDeepSeekAccountService(ctx) {
  try {
    return ctx?.get?.('deepseekAccount') ?? ctx?.deepseekAccount ?? null;
  } catch {
    return null;
  }
}

export async function isDeepSeekAccountSignedIn(ctx) {
  const account = getDeepSeekAccountService(ctx);
  if (!account || typeof account.getState !== 'function') return false;
  try {
    const state = await account.getState();
    return state?.status === 'credential-stored';
  } catch {
    return false;
  }
}

function buildAccountClientMetadata() {
  return {
    version: ACCOUNT_CLIENT_VERSION,
    locale: 'zh-CN',
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  };
}

/**
 * Parse `ctx.deepseekAccount.getBalance()` ready payload (`value` = normal_wallets, `bonusWallets` = bonus_wallets)
 * into individually toggleable windows (`总额` / `余额` / `赠金`) per currency.
 */
export function parseDeepSeekAccountBalance(balanceResult) {
  if (!balanceResult || balanceResult.status !== 'ready') return [];
  const normalWallets = Array.isArray(balanceResult.value) ? balanceResult.value : [];
  const bonusWallets = Array.isArray(balanceResult.bonusWallets) ? balanceResult.bonusWallets : [];

  const byCurrency = new Map();
  const ensureCurrency = (rawCurrency) => {
    const currency = rawCurrency === 'USD' ? 'USD' : 'CNY';
    if (!byCurrency.has(currency)) {
      byCurrency.set(currency, { currency, balanceScaled: 0n, bonusScaled: 0n });
    }
    return byCurrency.get(currency);
  };

  for (const w of normalWallets) {
    if (!w || typeof w !== 'object') continue;
    const amt = parseScaledDecimal(w.balance);
    if (amt === null) continue;
    ensureCurrency(w.currency).balanceScaled += amt;
  }

  for (const w of bonusWallets) {
    if (!w || typeof w !== 'object') continue;
    const amt = parseScaledDecimal(w.balance);
    if (amt === null) continue;
    ensureCurrency(w.currency).bonusScaled += amt;
  }

  if (byCurrency.size === 0) {
    byCurrency.set('CNY', { currency: 'CNY', balanceScaled: 0n, bonusScaled: 0n });
  }

  const ordered = [...byCurrency.values()].sort((a, b) => {
    if (a.currency === b.currency) return 0;
    if (a.currency === 'CNY') return -1;
    if (b.currency === 'CNY') return 1;
    return a.currency.localeCompare(b.currency);
  });

  return buildDeepSeekBalanceWindows(
    ordered.map((row) => ({
      currency: row.currency,
      totalScaled: row.balanceScaled + row.bonusScaled,
      balanceScaled: row.balanceScaled,
      bonusScaled: row.bonusScaled,
    })),
  );
}

export async function queryDeepSeekAccount(ctx) {
  const account = getDeepSeekAccountService(ctx);
  if (!account || typeof account.getState !== 'function' || typeof account.getBalance !== 'function') {
    return {
      sourceId: 'deepseek-account',
      label: 'DeepSeek 账号',
      status: 'unconfigured',
      message: 'DSH DeepSeek 账号服务不可用',
      fetchedAt: Date.now(),
      items: [],
    };
  }

  try {
    const state = await account.getState();
    if (state?.status !== 'credential-stored') {
      return {
        sourceId: 'deepseek-account',
        label: 'DeepSeek 账号',
        status: 'unconfigured',
        message: '请先在 DSH 中登录 DeepSeek 账号',
        fetchedAt: Date.now(),
        items: [],
      };
    }

    const res = await account.getBalance(buildAccountClientMetadata());
    if (res === null) {
      return {
        sourceId: 'deepseek-account',
        label: 'DeepSeek 账号',
        status: 'unconfigured',
        message: 'DeepSeek 账号未登录或登录已过期',
        fetchedAt: Date.now(),
        items: [],
      };
    }
    if (res?.status !== 'ready') {
      return {
        sourceId: 'deepseek-account',
        label: 'DeepSeek 账号',
        status: 'error',
        message: '获取 DeepSeek 账号余额失败',
        fetchedAt: Date.now(),
        items: [],
      };
    }

    const windows = parseDeepSeekAccountBalance(res);
    return {
      sourceId: 'deepseek-account',
      label: 'DeepSeek 账号',
      status: 'ok',
      message: '',
      fetchedAt: Date.now(),
      items: [
        {
          id: 'deepseek-account:default',
          provider: 'deepseek-account',
          groupLabel: 'DeepSeek 账号',
          shortLabel: 'DeepSeek 账号',
          status: 'ok',
          message: '',
          windows,
        },
      ],
    };
  } catch (err) {
    return {
      sourceId: 'deepseek-account',
      label: 'DeepSeek 账号',
      status: 'error',
      message: err instanceof Error ? err.message : '获取 DeepSeek 账号余额失败',
      fetchedAt: Date.now(),
      items: [],
    };
  }
}
