/**
 * Direct subscription & balance adapters for official model providers:
 *   zai, kimi, anthropic, codex, minimax, deepseek, openrouter, siliconflow,
 *   commandcode, clinepass, ollama-cloud, openkodo, github-copilot, opencode-go,
 *   mistral, xiaomi (+ token plan regions), huggingface, radius, vercel-ai-gateway.
 *
 * Pure parsers are exported for unit testing.
 */

import {
  buildDeepSeekBalanceWindows,
  clampPercent,
  formatScaledCurrency,
  normalizePercent,
  normalizeResetAt,
  parseScaledDecimal,
  PROVIDER_BY_ID,
} from '../../shared/format.js';
import { resolveProviderCredential } from '../credentials.js';
import { fetchJson } from '../net.js';

function makePctWindow(id, label, usedPercent, resetsAt = '', text = '') {
  const used = clampPercent(usedPercent);
  if (used === null) return null;
  return {
    id,
    label,
    usedPercent: used,
    remainingPercent: clampPercent(100 - used),
    resetsAt: normalizeResetAt(resetsAt),
    ...(text ? { text } : {}),
  };
}

function makeTextWindow(id, label, text, resetsAt = '') {
  const s = String(text ?? '').trim();
  if (!s) return null;
  return { id, label, text: s, resetsAt: normalizeResetAt(resetsAt) };
}

function num(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return NaN;
  return Number(v);
}

/** `12.5` or `"12.5"` → `$12.50`; `''` for anything that is not a finite amount. */
function usdText(value) {
  const n = num(value);
  return Number.isFinite(n) ? `$${n.toFixed(2)}` : '';
}

/** `1500000` → `1.5M`, `12345` → `12.3K`, `850` → `850`: credit counts short enough for a ring chip. */
function formatCompactCount(n) {
  const abs = Math.abs(n);
  const unit = abs >= 1e9 ? 1e9 : abs >= 1e6 ? 1e6 : abs >= 1e3 ? 1e3 : 1;
  return String(Math.round((n / unit) * 10) / 10) + (unit === 1 ? '' : unit === 1e9 ? 'B' : unit === 1e6 ? 'M' : 'K');
}

/** `"2027-09-21 23:59:59"` (a provider's UTC stamp without a zone marker) → ISO. */
function utcStampToIso(value) {
  const m = String(value ?? '').trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}Z` : '';
}

// ── Parsers ────────────────────────────────────────────────────────────────

export function parseZaiResponse(data) {
  if (!data || typeof data !== 'object') return [];
  const windows = [];

  // Shape 0: open.bigmodel.cn / api.z.ai `/api/monitor/usage/quota/limit`
  const limits = Array.isArray(data?.data?.limits) ? data.data.limits : null;
  if (limits) {
    const rest = [];
    let five = null;
    let weekly = null;
    for (const item of limits) {
      if (!item || (item.type !== 'TOKENS_LIMIT' && item.type !== 'CREDIT_LIMIT')) continue;
      const explicit = num(item.percentage);
      const total = num(item.usage);
      const used = num(item.currentValue);
      const remaining = num(item.remaining);
      const derived = total > 0 ? ((Number.isFinite(used) ? used : total - remaining) / total) * 100 : NaN;
      const pct = Number.isFinite(explicit) ? explicit : derived;
      if (!Number.isFinite(pct)) continue;
      const resetsAt = normalizeResetAt(item.nextResetTime);
      const unit = num(item.unit);
      if (unit === 3 && !five) five = makePctWindow('5h', '5小时额度', pct, resetsAt);
      else if (unit === 6 && !weekly) weekly = makePctWindow('7d', '周额度', pct, resetsAt);
      else rest.push({ pct, resetsAt, ms: Number(item.nextResetTime) || 0 });
    }
    rest.sort((a, b) => a.ms - b.ms);
    for (const r of rest) {
      if (!five) five = makePctWindow('5h', '5小时额度', r.pct, r.resetsAt);
      else if (!weekly) weekly = makePctWindow('7d', '周额度', r.pct, r.resetsAt);
    }
    if (five) windows.push(five);
    if (weekly) windows.push(weekly);
    if (windows.length > 0) return windows;
  }

  // Shape 1: plans array
  if (Array.isArray(data.plans)) {
    for (const plan of data.plans) {
      if (!plan || typeof plan !== 'object') continue;
      const total = num(plan.total_units);
      const used = num(plan.used_units);
      const pct =
        Number.isFinite(total) && total > 0 && Number.isFinite(used)
          ? (used / total) * 100
          : normalizePercent(plan.utilization ?? plan.percent ?? plan.used_percentage);
      if (pct === null || !Number.isFinite(pct)) continue;
      const spanMs = Number(plan.period_end) * 1000 - Date.now();
      const isWeekly = Number.isFinite(spanMs) && spanMs > 24 * 3600_000;
      const win = makePctWindow(isWeekly ? '7d' : '5h', isWeekly ? '周额度' : '5小时额度', pct, plan.period_end);
      if (win) windows.push(win);
    }
  }
  return windows;
}

export function parseKimiUsageResponse(data) {
  if (!data || typeof data !== 'object') return [];
  const payload = data.data && typeof data.data === 'object' ? data.data : data;
  const quota = payload.quota && typeof payload.quota === 'object' ? payload.quota : payload;
  const windows = [];

  const fromCounter = (row, id, label) => {
    if (!row || typeof row !== 'object') return null;
    const total = num(row.limit);
    const used = num(row.used);
    const remaining = num(row.remaining);
    const resetsAt = row.resetTime ?? row.reset_time ?? row.resetAt ?? row.reset_at ?? row.resetsAt;
    if (Number.isFinite(total) && total > 0) {
      const pct = Number.isFinite(used)
        ? (used / total) * 100
        : Number.isFinite(remaining)
          ? ((total - remaining) / total) * 100
          : NaN;
      if (Number.isFinite(pct)) return makePctWindow(id, label, pct, resetsAt);
    }
    const ratio = num(row.usedRatio ?? row.used_ratio);
    if (Number.isFinite(ratio) && ratio >= 0 && ratio <= 1) {
      const normReset = normalizeResetAt(resetsAt);
      if (normReset || ratio > 0) return makePctWindow(id, label, ratio * 100, normReset);
    }
    return null;
  };

  const usages = quota.usages && typeof quota.usages === 'object' && !Array.isArray(quota.usages) ? quota.usages : {};
  const specs = [
    ['5h', '5小时额度', ['limit_5h', 'limit5h']],
    ['7d', '周额度', ['limit_7d', 'limit7d']],
    ['monthly', '月额度', ['limit_month_total', 'limitMonthTotal']],
  ];
  for (const [id, label, keys] of specs) {
    const raw = keys.map((k) => usages[k]).find((v) => v && typeof v === 'object');
    const win = fromCounter(raw, id, label);
    if (win) windows.push(win);
  }

  if (windows.length === 0 && Array.isArray(quota.limits)) {
    quota.limits.forEach((row, i) => {
      const duration = num(row?.window?.duration);
      const unitRaw = String(row?.window?.timeUnit ?? '').toLowerCase().replace(/^time_unit_/, '');
      const label =
        unitRaw.startsWith('minute') && duration === 300
          ? '5小时额度'
          : Number.isFinite(duration) && duration > 0
            ? `${duration}${unitRaw.slice(0, 1)}`
            : `窗口 ${i + 1}`;
      const win = fromCounter(row?.detail, `limit-${i}`, label);
      if (win) windows.push(win);
    });
  }

  if (windows.length === 0 && quota.usage) {
    const win = fromCounter(quota.usage, '7d', '周额度');
    if (win) windows.push(win);
  }

  return windows;
}

export function parseMoonshotBalanceResponse(data, currency = 'CNY') {
  const val = num(data?.data?.available_balance ?? data?.available_balance ?? data?.balance ?? data?.cash_balance);
  if (!Number.isFinite(val)) return [];
  const sym = currency === 'USD' ? '$' : '¥';
  const win = makeTextWindow('balance', '余额', `${sym}${val.toFixed(2)}`);
  return win ? [win] : [];
}

export function parseKimiBalanceResponse(data) {
  return parseMoonshotBalanceResponse(data, 'CNY');
}

export function parseAnthropicUsageResponse(data) {
  if (!data || typeof data !== 'object') return [];
  const labelMap = {
    five_hour: ['5h', '5小时额度'],
    seven_day: ['7d', '周额度'],
    seven_day_sonnet: ['7d-sonnet', 'Sonnet 7天'],
    seven_day_opus: ['7d-opus', 'Opus 7天'],
  };
  const windows = [];
  for (const [key, raw] of Object.entries(data)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const pct = normalizePercent(raw.utilization ?? raw.used_percentage);
    if (pct === null) continue;
    const [id, label] = labelMap[key] || [key, key];
    const win = makePctWindow(id, label, pct, raw.resets_at ?? raw.reset_at);
    if (win) windows.push(win);
  }
  return windows;
}

export function parseCodexUsageResponse(data, now = Date.now()) {
  const limits = data?.rate_limit;
  if (!limits || typeof limits !== 'object') return [];
  const windows = [];
  for (const row of [limits.primary_window, limits.secondary_window]) {
    if (!row || typeof row !== 'object') continue;
    const isFive = row.limit_window_seconds === 18000;
    const isWeekly = row.limit_window_seconds === 604800;
    if (!isFive && !isWeekly) continue;
    const pct = num(row.used_percent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) continue;
    const resetMs =
      Number.isFinite(row.reset_at) && row.reset_at > 0
        ? row.reset_at * 1000
        : Number.isFinite(row.reset_after_seconds)
          ? now + row.reset_after_seconds * 1000
          : NaN;
    const win = makePctWindow(
      isFive ? '5h' : '7d',
      isFive ? '5小时额度' : '周额度',
      pct,
      Number.isFinite(resetMs) ? new Date(resetMs).toISOString() : '',
    );
    if (win) windows.push(win);
  }
  return windows;
}

export function parseMiniMaxResponse(data) {
  if (!data || typeof data !== 'object') return [];
  const rows = Array.isArray(data?.model_remains)
    ? data.model_remains
    : Array.isArray(data?.data?.model_remains)
      ? data.data.model_remains
      : [];
  const row = rows[0] || data.data || data;
  if (!row || typeof row !== 'object') return [];

  const windows = [];
  const total = num(row.current_interval_total_count ?? row.total_count ?? row.total);
  const used = num(row.current_interval_usage_count ?? row.used_count ?? row.used);
  const remain = num(row.current_interval_remain_count ?? row.remain_count ?? row.remaining);
  if (Number.isFinite(total) && total > 0) {
    const pct = Number.isFinite(used)
      ? (used / total) * 100
      : Number.isFinite(remain)
        ? ((total - remain) / total) * 100
        : NaN;
    if (Number.isFinite(pct)) {
      const win = makePctWindow('5h', '5小时额度', pct, row.end_time ?? row.next_reset_time);
      if (win) windows.push(win);
    }
  }
  const wTotal = num(row.current_weekly_total_count);
  const wUsed = num(row.current_weekly_usage_count);
  const wRemain = num(row.current_weekly_remain_count);
  if (Number.isFinite(wTotal) && wTotal > 0) {
    const pct = Number.isFinite(wUsed)
      ? (wUsed / wTotal) * 100
      : Number.isFinite(wRemain)
        ? ((wTotal - wRemain) / wTotal) * 100
        : NaN;
    if (Number.isFinite(pct)) {
      const win = makePctWindow('7d', '周额度', pct, row.weekly_end_time);
      if (win) windows.push(win);
    }
  }
  return windows;
}

export function parseDeepSeekBalanceResponse(data) {
  const infos = Array.isArray(data?.balance_infos) ? data.balance_infos : [];
  const entries = [];
  for (const info of infos) {
    if (!info || typeof info !== 'object') continue;
    let totalScaled = parseScaledDecimal(info.total_balance);
    const balanceScaled = parseScaledDecimal(info.topped_up_balance);
    const bonusScaled = parseScaledDecimal(info.granted_balance);
    if (totalScaled === null && balanceScaled !== null && bonusScaled !== null) {
      totalScaled = balanceScaled + bonusScaled;
    }
    if (totalScaled === null && balanceScaled === null && bonusScaled === null) continue;
    entries.push({
      currency: info.currency === 'USD' ? 'USD' : 'CNY',
      totalScaled,
      balanceScaled,
      bonusScaled,
    });
  }
  return buildDeepSeekBalanceWindows(entries);
}

export function parseOpenRouterResponse(data) {
  const d = data?.data && typeof data.data === 'object' ? data.data : data;
  const total = num(d?.total_credits ?? d?.credits);
  const used = num(d?.total_usage ?? d?.usage);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(used)) return [];
  const remaining = Math.max(0, total - used);
  const win = makePctWindow('credits', '积分', (used / total) * 100, '', `$${remaining.toFixed(2)} / $${total.toFixed(2)}`);
  return win ? [win] : [];
}

export function parseSiliconFlowResponse(data) {
  const bal = num(data?.data?.totalBalance ?? data?.data?.balance ?? data?.totalBalance ?? data?.balance);
  if (!Number.isFinite(bal)) return [];
  const win = makeTextWindow('balance', '余额', `¥${bal.toFixed(2)}`);
  return win ? [win] : [];
}

export function parseCommandCodeResponse(data) {
  if (!data || typeof data !== 'object') return [];
  const d = data.data && typeof data.data === 'object' ? data.data : data;
  const windows = [];
  const five = d.fiveHour ?? d.five_hour;
  if (five && typeof five === 'object') {
    const pct = normalizePercent(five.percent ?? five.usedPercent ?? five.utilization);
    if (pct !== null) windows.push(makePctWindow('5h', '5小时额度', pct, five.resetsAt ?? five.resets_at));
  }
  const week = d.weekly ?? d.seven_day;
  if (week && typeof week === 'object') {
    const pct = normalizePercent(week.percent ?? week.usedPercent ?? week.utilization);
    if (pct !== null) windows.push(makePctWindow('7d', '周额度', pct, week.resetsAt ?? week.resets_at));
  }
  const rem = num(d.remainingCredits ?? d.remaining ?? d.balance);
  if (Number.isFinite(rem)) {
    windows.push(makeTextWindow('credits', '积分', `${rem}`));
  }
  return windows.filter(Boolean);
}

export function parseClinePassResponse(data) {
  const d = data?.data && typeof data.data === 'object' ? data.data : data;
  if (!d || typeof d !== 'object') return [];
  const windows = [];
  for (const [key, id, label] of [
    ['fiveHour', '5h', '5小时额度'],
    ['five_hour', '5h', '5小时额度'],
    ['weekly', '7d', '周额度'],
    ['monthly', 'monthly', '月额度'],
  ]) {
    const row = d[key];
    if (!row || typeof row !== 'object' || windows.some((w) => w.id === id)) continue;
    const pct = normalizePercent(row.percentUsed ?? row.usedPercent ?? row.percent);
    if (pct !== null) windows.push(makePctWindow(id, label, pct, row.resetsAt ?? row.resets_at));
  }
  return windows.filter(Boolean);
}

/** OpenCode Go `GET /inference/go/v1/usage`: one meter per limit, `percent` is how much is used. */
export function parseOpenCodeGoUsageResponse(data) {
  const usage = data?.usage && typeof data.usage === 'object' ? data.usage : {};
  const windows = [];
  for (const [key, id, label] of [
    ['rolling', '5h', '5小时额度'],
    ['weekly', '7d', '周额度'],
    ['monthly', 'monthly', '月额度'],
  ]) {
    const row = usage[key];
    if (!row || typeof row !== 'object') continue;
    const pct = num(row.percent);
    if (Number.isFinite(pct)) windows.push(makePctWindow(id, label, pct, row.resetsAt));
  }
  return windows.filter(Boolean);
}

const COPILOT_QUOTAS = {
  premium_interactions: ['premium', '高级请求'],
  chat: ['chat', '对话'],
  completions: ['completions', '代码补全'],
};

/**
 * GitHub Copilot `GET /copilot_internal/user`: monthly meters keyed by quota id, each with the
 * server-computed `percent_remaining`. Unlimited meters and meters the plan lacks are left out.
 */
export function parseGitHubCopilotUsageResponse(data) {
  const snapshots = data?.quota_snapshots ?? data?.quotaSnapshots;
  if (!snapshots || typeof snapshots !== 'object') return [];
  const resetsAt = data?.quota_reset_date_utc ?? data?.quotaResetDateUtc ?? '';
  const windows = [];
  for (const [key, [id, label]] of Object.entries(COPILOT_QUOTAS)) {
    const row = snapshots[key];
    if (!row || typeof row !== 'object' || row.has_quota === false || row.unlimited === true) continue;
    const remaining = num(row.percent_remaining ?? row.remainingPercentage);
    if (!Number.isFinite(remaining)) continue;
    const entitlement = num(row.entitlement ?? row.entitlementRequests);
    const left = num(row.remaining ?? row.remainingRequests);
    const ratio =
      entitlement > 0 && Number.isFinite(left)
        ? `${Math.max(0, Math.round(entitlement - left))} / ${formatCompactCount(entitlement)}`
        : '';
    windows.push(makePctWindow(id, label, 100 - remaining, resetsAt, ratio));
  }
  return windows.filter(Boolean);
}

/** Mistral `GET /v1/billing/budget`: `api_budget` is the billing period, `vibe_budget` may add `week` / `5h` windows. */
const MISTRAL_WINDOW_SPECS = [
  ['5h', '5h', '5小时额度'],
  ['week', '7d', '周额度'],
  ['month', 'monthly', '月额度'],
];

function mistralBudgetWindows(detail, product) {
  // A null currency means no budget could be derived for this product.
  if (!detail || typeof detail !== 'object' || detail.currency == null) return [];
  // Windows arrive as the billing period first; shortest window first reads better in a ring list.
  const byName = new Map(
    (Array.isArray(detail.windows) ? detail.windows : []).map((window) => [
      String(window?.name ?? '').toLowerCase(),
      window,
    ]),
  );
  const windows = [];
  for (const [name, id, label] of MISTRAL_WINDOW_SPECS) {
    const window = byName.size > 0 ? byName.get(name) : name === 'month' ? detail : null;
    if (!window) continue;
    const pct = num(window?.usage_percentage ?? window?.usagePercentage);
    if (!Number.isFinite(pct)) continue;
    const amount = num(window?.amount ?? window?.initial_budget);
    const used = num(window?.used);
    const win = makePctWindow(
      `${product}-${id}`,
      `${product === 'vibe' ? 'Vibe' : 'API'} ${label}`,
      pct,
      window?.resets_at ?? window?.reset_at,
      amount > 0 && Number.isFinite(used) ? `${used.toFixed(2)} / ${amount.toFixed(2)}` : '',
    );
    if (win) windows.push(win);
  }
  return windows;
}

export function parseMistralBudgetResponse(data) {
  return [
    ...mistralBudgetWindows(data?.vibe_budget, 'vibe'),
    ...mistralBudgetWindows(data?.api_budget, 'api'),
  ];
}

/** Xiaomi MiMo `GET /v1/platform/token_plan`: one credit meter for the plan's billing period. */
export function parseXiaomiTokenPlanResponse(data) {
  const total = num(data?.quota?.total_credits);
  const used = num(data?.quota?.used_credits);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(used)) return [];
  const win = makePctWindow(
    'credits',
    '积分',
    (used / total) * 100,
    utcStampToIso(data?.period?.end_at),
    `${formatCompactCount(used)} / ${formatCompactCount(total)}`,
  );
  return win ? [win] : [];
}

/** Xiaomi MiMo `GET /v1/platform/balance`: per-currency cash, gift and credit lines. */
export function parseXiaomiBalanceResponse(data) {
  const infos = Array.isArray(data?.balance_infos) ? data.balance_infos : [];
  const multiCurrency = infos.length > 1;
  const windows = [];
  for (const info of infos) {
    if (!info || typeof info !== 'object') continue;
    const currency = info.currency === 'USD' ? 'USD' : 'CNY';
    const suffix = multiCurrency ? `-${currency.toLowerCase()}` : '';
    const prefix = multiCurrency ? `${currency} ` : '';
    const lines = [
      ['total', '总额', info.total_available],
      ['balance', '余额', info.cash_balance],
      ['bonus', '赠金', info.gift_balance],
    ];
    for (const [id, label, raw] of lines) {
      const scaled = parseScaledDecimal(raw);
      if (scaled === null) continue;
      windows.push({ id: `${id}${suffix}`, label: `${prefix}${label}`, text: formatScaledCurrency(scaled, currency), resetsAt: '' });
    }
  }
  return windows;
}

/** Hugging Face `GET /api/settings/billing/credits`: the remaining compute credit wallet, in USD. */
export function parseHuggingFaceCreditsResponse(data) {
  const balance = usdText(data?.balanceUsd);
  const win = balance ? makeTextWindow('balance', '余额', balance) : null;
  return win ? [win] : [];
}

/** Radius `GET /v1/organizations/{org}/billing`: the available balance is the authoritative one. */
export function parseRadiusBillingResponse(data) {
  const balance = usdText(data?.balance?.available);
  const win = balance ? makeTextWindow('balance', '余额', balance) : null;
  return win ? [win] : [];
}

/** Vercel AI Gateway `GET /v1/credits`: credit balance, plus Token Pass credit and its fixed 5-hour window. */
export function parseVercelGatewayCreditsResponse(data) {
  const pass = data?.token_pass && typeof data.token_pass === 'object' ? data.token_pass : null;
  const limit = num(pass?.window?.limit);
  const used = num(pass?.window?.used);
  const five = pass && limit > 0 && Number.isFinite(used)
    ? makePctWindow('5h', '5小时额度', (used / limit) * 100, pass.window.resets_at, `${used.toFixed(2)} / ${limit.toFixed(2)}`)
    : null;
  const passRemaining = pass ? makeTextWindow('pass', 'Token Pass', usdText(pass.remaining), pass.resets_at) : null;
  const balance = makeTextWindow('balance', '余额', usdText(data?.balance));
  return [five, passRemaining, balance].filter(Boolean);
}

/**
 * The Radius organization a credential belongs to. Radius keys and access tokens are JWTs
 * (`piga.<header>.<payload>.<signature>` or the three-segment form) whose payload carries
 * `account_id`; the API has no `/me` to ask.
 */
export function radiusOrganizationId(credential) {
  const parts = String(credential ?? '').split('.');
  const payload = parts.length === 4 ? parts[2] : parts.length === 3 ? parts[1] : '';
  if (!payload) return '';
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const id = typeof claims?.account_id === 'string' ? claims.account_id : '';
    return /^org_[A-Za-z0-9_-]+$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

// ── Network Dispatch ───────────────────────────────────────────────────────

/** Xiaomi MiMo Token Plan serves the same `token_plan` path from one host per region. */
const XIAOMI_PLAN_HOSTS = {
  'xiaomi-plan-cn': 'https://token-plan-cn.xiaomimimo.com',
  'xiaomi-plan-sgp': 'https://token-plan-sgp.xiaomimimo.com',
  'xiaomi-plan-ams': 'https://token-plan-ams.xiaomimimo.com',
};

async function tryUrls(urls, headers, parseFn, { signal, fetchImpl, authMessage = '' }) {
  let lastStatus = 0;
  let lastMsg = '';
  for (const url of urls) {
    try {
      const res = await fetchJson(url, { method: 'GET', headers, timeoutMs: 10000, signal, fetchImpl });
      lastStatus = res.status;
      if (res.ok) {
        if (res.data) {
          const windows = parseFn(res.data);
          if (windows.length > 0) return { ok: true, windows };
        }
        lastMsg = '接口返回成功，但未识别到额度数据';
      } else if (res.status === 401 || res.status === 403) {
        lastMsg = authMessage || `凭据认证失败 (HTTP ${res.status})`;
      } else {
        lastMsg = `HTTP ${res.status}`;
      }
    } catch (err) {
      lastMsg = err instanceof Error ? err.message : '请求失败';
    }
  }
  return { ok: false, status: lastStatus, message: lastMsg || '未能解析额度响应' };
}

export async function queryDirectProvider(ctx, providerId, { signal, fetchImpl = fetch } = {}) {
  const meta = PROVIDER_BY_ID[providerId];
  const label = meta?.label || providerId;
  const shortLabel = meta?.shortLabel || label;

  const cred = await resolveProviderCredential(ctx, providerId);
  if (!cred) {
    return {
      sourceId: providerId,
      label,
      status: 'unconfigured',
      message: '未配置凭据',
      fetchedAt: Date.now(),
      items: [],
    };
  }

  const bearer = { Authorization: `Bearer ${cred.value}` };
  let result;

  switch (providerId) {
    case 'zai-cn': {
      result = await tryUrls(
        [
          'https://open.bigmodel.cn/api/monitor/usage/quota/limit',
          'https://open.bigmodel.cn/api/coding/paas/v4/dashboard/billing/coding_plan/usage',
        ],
        bearer,
        parseZaiResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'zai': {
      result = await tryUrls(
        [
          'https://api.z.ai/api/monitor/usage/quota/limit',
          'https://api.z.ai/api/coding/paas/v4/dashboard/billing/coding_plan/usage',
        ],
        bearer,
        parseZaiResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'kimi': {
      const codingHeaders = { ...bearer, 'User-Agent': 'KimiCLI/1.6' };
      result = await tryUrls(
        ['https://api.kimi.com/coding/v1/usages', 'https://api.kimi.com/coding/v1/usage'],
        codingHeaders,
        parseKimiUsageResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'moonshot-cn': {
      result = await tryUrls(
        ['https://api.moonshot.cn/v1/users/me/balance'],
        bearer,
        (d) => parseMoonshotBalanceResponse(d, 'CNY'),
        { signal, fetchImpl },
      );
      break;
    }

    case 'moonshot': {
      result = await tryUrls(
        ['https://api.moonshot.ai/v1/users/me/balance'],
        bearer,
        (d) => parseMoonshotBalanceResponse(d, 'USD'),
        { signal, fetchImpl },
      );
      break;
    }

    case 'anthropic': {
      result = await tryUrls(
        ['https://api.anthropic.com/api/oauth/usage'],
        { ...bearer, 'anthropic-beta': 'oauth-2025-04-20' },
        parseAnthropicUsageResponse,
        { signal, fetchImpl, authMessage: 'Claude 登录已过期，请重新登录' },
      );
      break;
    }

    case 'codex': {
      const headers = {
        ...bearer,
        ...(cred.accountId ? { 'ChatGPT-Account-Id': cred.accountId } : {}),
      };
      result = await tryUrls(
        ['https://chatgpt.com/backend-api/wham/usage'],
        headers,
        parseCodexUsageResponse,
        { signal, fetchImpl, authMessage: 'Codex 登录已过期，请重新登录' },
      );
      break;
    }

    case 'minimax-cn': {
      result = await tryUrls(
        [
          'https://www.minimaxi.com/v1/api/openplatform/coding_plan/remains',
          'https://www.minimax.cn/v1/api/openplatform/coding_plan/remains',
        ],
        bearer,
        parseMiniMaxResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'minimax': {
      result = await tryUrls(
        ['https://www.minimax.io/v1/token_plan/remains'],
        bearer,
        parseMiniMaxResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'deepseek': {
      result = await tryUrls(
        ['https://api.deepseek.com/user/balance'],
        bearer,
        parseDeepSeekBalanceResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'openrouter': {
      result = await tryUrls(
        ['https://openrouter.ai/api/v1/credits'],
        bearer,
        parseOpenRouterResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'siliconflow': {
      result = await tryUrls(
        ['https://api.siliconflow.cn/v1/user/info'],
        bearer,
        parseSiliconFlowResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'commandcode': {
      result = await tryUrls(
        ['https://api.commandcode.ai/alpha/billing/credits'],
        bearer,
        parseCommandCodeResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'clinepass': {
      result = await tryUrls(
        ['https://api.cline.bot/api/v1/users/me/plan/usage-limits'],
        bearer,
        parseClinePassResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'ollama-cloud': {
      result = await tryUrls(
        ['https://ollama.com/api/balance'],
        bearer,
        (d) => {
          const val = num(d?.balance ?? d?.data?.balance ?? d?.remaining);
          return Number.isFinite(val) ? [makeTextWindow('balance', '余额', `$${val.toFixed(2)}`)] : [];
        },
        { signal, fetchImpl },
      );
      break;
    }

    case 'openkodo': {
      result = await tryUrls(
        ['https://api.openkodo.dev/api/plugin/usage'],
        bearer,
        (d) => parseClinePassResponse(d),
        { signal, fetchImpl },
      );
      break;
    }

    case 'github-copilot': {
      // A DSH sign-in keeps the long-lived GitHub token as the grant's refresh token; the access
      // token beside it is Copilot's short-lived inference token, which this endpoint refuses.
      result = await tryUrls(
        ['https://api.github.com/copilot_internal/user'],
        {
          Authorization: `token ${cred.refreshToken || cred.value}`,
          'User-Agent': 'GitHubCopilotChat/0.26.7',
          'Editor-Version': 'vscode/1.96.2',
          'Editor-Plugin-Version': 'copilot-chat/0.26.7',
          'X-Github-Api-Version': '2025-04-01',
        },
        parseGitHubCopilotUsageResponse,
        {
          signal,
          fetchImpl,
          authMessage: 'GitHub 令牌无效：需要 GitHub OAuth 令牌（如 `gh auth token`），不支持个人访问令牌',
        },
      );
      break;
    }

    case 'opencode-go': {
      result = await tryUrls(
        ['https://opencode.ai/inference/go/v1/usage'],
        bearer,
        parseOpenCodeGoUsageResponse,
        { signal, fetchImpl, authMessage: '密钥无效，或该密钥没有 OpenCode Go 订阅' },
      );
      break;
    }

    case 'mistral': {
      result = await tryUrls(
        ['https://api.mistral.ai/v1/billing/budget'],
        { 'x-api-key': cred.value },
        parseMistralBudgetResponse,
        { signal, fetchImpl, authMessage: 'API Key 无效，或没有查看预算的权限' },
      );
      break;
    }

    case 'xiaomi': {
      result = await tryUrls(
        ['https://api.xiaomimimo.com/v1/platform/balance'],
        bearer,
        parseXiaomiBalanceResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'xiaomi-plan-cn':
    case 'xiaomi-plan-sgp':
    case 'xiaomi-plan-ams': {
      result = await tryUrls(
        [`${XIAOMI_PLAN_HOSTS[providerId]}/v1/platform/token_plan`],
        bearer,
        parseXiaomiTokenPlanResponse,
        { signal, fetchImpl },
      );
      break;
    }

    case 'huggingface': {
      result = await tryUrls(
        ['https://huggingface.co/api/settings/billing/credits'],
        bearer,
        parseHuggingFaceCreditsResponse,
        { signal, fetchImpl, authMessage: 'Token 无效，或没有账单读取权限' },
      );
      break;
    }

    case 'radius': {
      const orgId = radiusOrganizationId(cred.value);
      result = orgId
        ? await tryUrls(
            [`https://radius.pi.dev/v1/organizations/${orgId}/billing`],
            bearer,
            parseRadiusBillingResponse,
            { signal, fetchImpl },
          )
        : { ok: false, message: '无法从密钥中识别 Radius 组织' };
      break;
    }

    case 'vercel-ai-gateway': {
      result = await tryUrls(
        ['https://ai-gateway.vercel.sh/v1/credits'],
        bearer,
        parseVercelGatewayCreditsResponse,
        { signal, fetchImpl },
      );
      break;
    }

    default:
      result = { ok: false, message: `不支持的数据源: ${providerId}` };
  }

  if (!result.ok) {
    return {
      sourceId: providerId,
      label,
      status: 'error',
      message: result.message || '查询失败',
      fetchedAt: Date.now(),
      items: [],
    };
  }

  return {
    sourceId: providerId,
    label,
    status: 'ok',
    message: '',
    fetchedAt: Date.now(),
    items: [
      {
        id: `${providerId}:default`,
        provider: providerId,
        groupLabel: label,
        shortLabel,
        status: 'ok',
        message: '',
        windows: result.windows,
      },
    ],
  };
}
