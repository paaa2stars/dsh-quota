import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { matchSourcesForModel } from '../src/shared/model-map.js';
import {
  formatResetCountdown,
  formatScaledCurrency,
  parseScaledDecimal,
  PROVIDER_CATALOG,
  severityOfUsedPercent,
} from '../src/shared/format.js';
import { parseAgyPoolPayload, queryAgyLink } from '../src/host/providers/agy-link.js';
import { parseDeepSeekAccountBalance, queryDeepSeekAccount } from '../src/host/providers/deepseek-account.js';
import { parseMagpieCards } from '../src/host/providers/magpie.js';
import { detectAvailableProviders, queryProvider } from '../src/host/providers/index.js';
import {
  parseGitHubCopilotUsageResponse,
  parseAnthropicUsageResponse,
  parseCodexUsageResponse,
  parseDeepSeekBalanceResponse,
  parseKimiUsageResponse,
  parseMiniMaxResponse,
  parseMoonshotBalanceResponse,
  parseOpenRouterResponse,
  parseHuggingFaceCreditsResponse,
  parseMistralBudgetResponse,
  parseOpenCodeGoUsageResponse,
  parseRadiusBillingResponse,
  parseZaiResponse,
  parseVercelGatewayCreditsResponse,
  parseXiaomiBalanceResponse,
  parseXiaomiTokenPlanResponse,
  radiusOrganizationId,
} from '../src/host/providers/coding-plans.js';
import { describeProviderCredential, resolveProviderCredential, saveProviderCredential } from '../src/host/credentials.js';
import { QuotaConfigStore } from '../src/host/store.js';
import { QuotaManager } from '../src/host/manager.js';
import { API_PREFIX, createApiHandler } from '../src/host/routes.js';
import {
  attachLocaleService,
  localizeHostMessage,
  localizeProviderMeta,
  setLocaleOverride,
} from '../src/client/i18n.js';
import {
  createQuotaClientStore,
  describeCredentialBadge,
  displayNameOfItem,
  displayPct,
  displayWindowLabel,
  formatRelativeTime,
  formatResetLabel,
  healthLevelOfWindow,
  mergeItemOrderPreservingMissing,
  mostUrgentWindowOf,
  openQuotaSettings,
  selectVisibleEntries,
  shortWindowTag,
  shouldShowSourceBadge,
  sourceBadgeOf,
} from '../src/client/api.js';
import { renderQuotaItemCard, renderWindowChips, windowSubText } from '../src/client/rings.js';
import {
  createBottomBarComponent,
  createCornerWidgetComponent,
  createSidebarWidgetComponent,
} from '../src/client/quota-views.js';
import {
  createSettingsPanelComponent,
  INTERVAL_OPTIONS,
  normalizeIntervalOption,
} from '../src/client/settings-panel.js';

/** Minimal React stand-in: renders synchronously; `useState` slots are seeded left-to-right by `stateOverrides`. */
function makeMockReact(stateOverrides = []) {
  let stateIdx = 0;
  return {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
    useSyncExternalStore: (_, getSnap) => getSnap(),
    useState: (init) => {
      const idx = stateIdx++;
      const val = idx in stateOverrides ? stateOverrides[idx] : typeof init === 'function' ? init() : init;
      return [val, () => {}];
    },
    useEffect: () => {},
    useLayoutEffect: () => {},
    useCallback: (fn) => fn,
    useRef: (v) => ({ current: v }),
  };
}

function createMockHostCtx({
  dshHome,
  credentials = {},
  /** Credential records a DSH sign-in wrote, by record key (`llm-pi-ai:<provider>`). */
  records = {},
  loaderEntries = [],
  deepseekAccount = null,
  webServer = null,
} = {}) {
  const listeners = new Map();
  const listenerOpts = new Map();
  const disposers = [];
  const credMap = new Map(Object.entries(credentials));
  const recordMap = new Map(Object.entries(records));

  const services = new Map([
    ['dshHomePath', (...parts) => join(dshHome, ...parts)],
    [
      'credentials',
      {
        resolve: async (ref) => (credMap.has(ref) ? { value: credMap.get(ref), source: 'store' } : undefined),
        set: async (ref, val) => {
          credMap.set(ref, val);
        },
        unset: async (ref) => {
          credMap.delete(ref);
        },
        readRecord: async (key) => recordMap.get(key),
      },
    ],
    [
      'loader',
      {
        entries: () => loaderEntries,
      },
    ],
  ]);
  if (deepseekAccount) {
    services.set('deepseekAccount', deepseekAccount);
  }
  if (webServer) {
    services.set('webServer', webServer);
  }

  return {
    logger: { debug() {}, info() {}, warn() {} },
    get(k) {
      return services.get(k);
    },
    on(evt, fn, opts) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
      if (opts) listenerOpts.set(evt, opts);
      return () => {
        const arr = listeners.get(evt) || [];
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      };
    },
    effect(fn) {
      const d = fn();
      if (typeof d === 'function') disposers.push(d);
    },
    emit(evt, payload) {
      for (const fn of listeners.get(evt) || []) fn(payload);
    },
    dispose() {
      for (const d of disposers) d();
    },
    _credMap: credMap,
    _listenerOpts: listenerOpts,
  };
}

async function invokeApi(handler, method, subpath, body) {
  const payload = body === undefined ? '' : JSON.stringify(body);
  const req = Readable.from(payload ? [Buffer.from(payload)] : []);
  req.method = method;
  req.url = `${API_PREFIX}${subpath}`;
  let status = 200;
  const chunks = [];
  const res = {
    writeHead(s) {
      status = s;
    },
    end(c) {
      if (c) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    },
  };
  await handler(req, res);
  const raw = Buffer.concat(chunks).toString('utf8');
  return { status, json: raw ? JSON.parse(raw) : null };
}

test('model-to-source mapper matches exact region-split providers and proxied vendor prefixes', () => {
  const enabled = [
    'agy-link',
    'magpie',
    'deepseek-account',
    'deepseek',
    'zai-cn',
    'zai',
    'kimi',
    'moonshot-cn',
    'moonshot',
    'minimax-cn',
    'minimax',
    'anthropic',
  ];

  assert.deepEqual(
    matchSourcesForModel({ provider: 'antigravity', model: 'gemini-4-neon' }, enabled),
    ['agy-link'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'magpie', model: 'zcode/GLM-5.4' }, enabled).sort(),
    ['magpie', 'zai', 'zai-cn'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'magpie', model: 'kimi/k3.1-pro' }, enabled).sort(),
    ['kimi', 'magpie'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'openrouter', model: 'deepseek/deepseek-v3' }, [...enabled, 'openrouter']),
    ['openrouter'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'siliconflow', model: 'anthropic/claude-sonnet-4' }, [
      ...enabled,
      'siliconflow',
    ]),
    ['siliconflow'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'antigravity', model: 'openai/gpt-5-codex' }, [...enabled, 'codex']),
    ['agy-link'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'openrouter', model: 'x' }, [...enabled, 'openrouter', 'deepseek']),
    ['openrouter'],
    'independent platform itself must still match',
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'siliconflow', model: 'x' }, [...enabled, 'siliconflow', 'anthropic']),
    ['siliconflow'],
  );
  // Unknown/custom providers keep the model-name heuristic so undiscovered setups still auto-refresh
  assert.deepEqual(
    matchSourcesForModel({ provider: 'my-custom-gateway', model: 'deepseek/deepseek-v3' }, ['deepseek']),
    ['deepseek'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'my-custom-gateway', model: 'anthropic/claude-sonnet-4' }, ['anthropic']),
    ['anthropic'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'magpie', model: 'anthropic/claude-sonnet-4' }, enabled).sort(),
    ['anthropic', 'magpie'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'zai-coding-cn', model: 'glm-5.4' }, enabled),
    ['zai-cn'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'zai', model: 'glm-5.4' }, enabled),
    ['zai'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'moonshotai-cn', model: 'kimi-k2' }, enabled),
    ['moonshot-cn'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'moonshotai', model: 'kimi-k2' }, enabled),
    ['moonshot'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'kimi-coding', model: 'k2p5' }, enabled),
    ['kimi'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'minimax-cn', model: 'MiniMax-M2.5' }, enabled),
    ['minimax-cn'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'minimax', model: 'MiniMax-M2.5' }, enabled),
    ['minimax'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'deepseek-account', model: 'deepseek-chat' }, enabled),
    ['deepseek-account'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'deepseek-api-key', model: 'deepseek-chat' }, enabled),
    ['deepseek'],
  );
  // Platforms that bill their own account: the route picks the source, never the model name
  const platforms = [...enabled, 'opencode-go', 'github-copilot', 'mistral', 'xiaomi', 'xiaomi-plan-cn', 'xiaomi-plan-sgp', 'huggingface', 'radius', 'vercel-ai-gateway'];
  assert.deepEqual(matchSourcesForModel({ provider: 'opencode-go', model: 'claude-sonnet-4' }, platforms), ['opencode-go']);
  assert.deepEqual(matchSourcesForModel({ provider: 'opencode-go', model: 'grok-code' }, enabled), []);
  assert.deepEqual(
    matchSourcesForModel({ provider: 'github-copilot', model: 'claude-sonnet-4' }, platforms),
    ['github-copilot'],
  );
  assert.deepEqual(matchSourcesForModel({ provider: 'mistral', model: 'mistral-large' }, platforms), ['mistral']);
  assert.deepEqual(
    matchSourcesForModel({ provider: 'xiaomi-token-plan-cn', model: 'MiMo-V2.6' }, platforms),
    ['xiaomi-plan-cn'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'xiaomi-token-plan-sgp', model: 'MiMo-V2.6' }, platforms),
    ['xiaomi-plan-sgp'],
  );
  assert.deepEqual(matchSourcesForModel({ provider: 'xiaomi', model: 'MiMo-V2.6' }, platforms), ['xiaomi']);
  assert.deepEqual(
    matchSourcesForModel({ provider: 'huggingface', model: 'claude-sonnet-4' }, platforms),
    ['huggingface'],
  );
  assert.deepEqual(matchSourcesForModel({ provider: 'radius', model: 'claude-sonnet-4' }, platforms), ['radius']);
  assert.deepEqual(
    matchSourcesForModel({ provider: 'vercel-ai-gateway', model: 'claude-sonnet-4' }, platforms),
    ['vercel-ai-gateway'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'my-gateway', model: 'mistral/mistral-large' }, ['mistral']),
    [],
    'a custom gateway serving a Mistral model does not refresh the Mistral source',
  );
  // Disabled sources are never returned
  assert.deepEqual(matchSourcesForModel({ provider: 'antigravity', model: 'gemini-4-neon' }, ['zai-cn']), []);
});

test('countdown & severity formatting are unified between host and client', () => {
  const base = Date.parse('2026-12-15T10:00:00Z');
  assert.equal(formatResetCountdown('2026-12-15T10:25:00Z', base), '25m 后重置');
  assert.equal(formatResetCountdown('2026-12-15T12:15:00Z', base), '2h15m 后重置');
  assert.equal(formatResetCountdown('2026-12-17T13:00:00Z', base), '2d3h 后重置');
  assert.equal(formatResetLabel('2026-12-15T12:15:00Z', base), '2h15m 后重置');
  assert.equal(formatResetLabel('2026-12-15T09:59:00Z', base), '即将重置');
  assert.equal(severityOfUsedPercent(50), 'ok');
  assert.equal(severityOfUsedPercent(75), 'warn');
  assert.equal(severityOfUsedPercent(90), 'danger');
});

test('provider response parsers normalize agy-link, magpie, and coding plans accurately', () => {
  // 1. agy-link pool.json (Claude / GPT no longer have redundant "(AGY)" suffix)
  const agy = parseAgyPoolPayload({
    accounts: [
      {
        id: 'acc_primary',
        alias: 'Primary',
        defaultAlias: true,
        enabled: true,
        planTier: 'pro',
        quotas: {
          google: {
            remainingFraction: 0.82,
            resetTime: '2026-12-15T12:33:03Z',
            weeklyFraction: 0.75,
            weeklyResetTime: '2026-12-21T13:04:08Z',
            updatedAt: 1797325552644,
          },
          anthropic: {
            remainingFraction: 1,
            weeklyFraction: 0.8,
            updatedAt: 1797325552644,
          },
        },
      },
    ],
  });
  assert.equal(agy.items.length, 2);
  assert.equal(agy.items[0].shortLabel, 'Gemini');
  assert.equal(agy.items[1].groupLabel, 'Claude');
  assert.equal(agy.items[1].shortLabel, 'Claude');
  assert.equal(agy.items[0].windows[0].remainingPercent, 82);
  assert.equal(agy.items[0].windows[1].remainingPercent, 75);

  // 2. Magpie cards (including zcode with both resetsAt + display, and filtering aside text notice)
  const magpie = parseMagpieCards({
    data: [
      {
        provider: 'zcode',
        name: 'ZCode',
        plan: 'GLM Coding Pro',
        windows: [
          {
            name: '5 hours',
            used: 3.38,
            resetsAt: '2026-12-15T15:00:00Z',
            display: '406 / 12000',
            amount: 406,
            limit: 12000,
          },
          {
            name: '5 hours reset',
            used: 0,
            display: '0 / 12000',
            limit: 12000,
          },
          {
            name: '5 hours display-only',
            display: '0 / 12000',
            limit: 12000,
          },
          {
            name: 'Gift plan notice',
            display: 'Sign in again',
            text: true,
            aside: true,
          },
        ],
      },
      {
        provider: 'deepseek',
        balance: '¥18.50',
        windows: [],
      },
    ],
  });
  assert.equal(magpie.length, 2);
  assert.equal(magpie[0].windows.length, 3);
  assert.equal(magpie[0].windows[0].resetsAt, '2026-12-15T15:00:00.000Z');
  assert.equal(magpie[0].windows[1].usedPercent, 0);
  assert.equal(magpie[0].windows[1].remainingPercent, 100);
  assert.equal(magpie[0].windows[2].usedPercent, 0);
  assert.equal(magpie[0].windows[2].remainingPercent, 100);
  assert.equal(magpie[1].windows[0].text, '¥18.50');

  // 3. Z.ai monitor limits
  const zai = parseZaiResponse({
    data: {
      limits: [
        { type: 'TOKENS_LIMIT', unit: 3, percentage: 36, nextResetTime: 1797340000000 },
        { type: 'TOKENS_LIMIT', unit: 6, percentage: 18, nextResetTime: 1797800000000 },
      ],
    },
  });
  assert.equal(zai.length, 2);
  assert.equal(zai[0].usedPercent, 36);
  assert.equal(zai[0].remainingPercent, 64);

  // 4. Kimi Code usages
  const kimi = parseKimiUsageResponse({
    quota: {
      usages: {
        limit_5h: { limit: 100, used: 20, resetTime: '2026-12-15T16:00:00Z' },
        limit_7d: { limit: 1000, remaining: 750, resetTime: '2026-12-20T00:00:00Z' },
      },
    },
  });
  assert.equal(kimi.length, 2);
  assert.equal(kimi[0].remainingPercent, 80);
  assert.equal(kimi[1].remainingPercent, 75);

  // 5. Anthropic, Codex, MiniMax, DeepSeek, OpenRouter (Credits localized to 积分)
  const anth = parseAnthropicUsageResponse({ five_hour: { utilization: 0.42, resets_at: '2026-12-15T18:00:00Z' } });
  assert.equal(anth[0].remainingPercent, 58);

  const codex = parseCodexUsageResponse({
    rate_limit: {
      primary_window: { limit_window_seconds: 18000, used_percent: 30, reset_after_seconds: 3600 },
      secondary_window: { limit_window_seconds: 604800, used_percent: 12, reset_after_seconds: 86400 },
    },
  });
  assert.equal(codex.length, 2);
  assert.equal(codex[0].remainingPercent, 70);

  const mm = parseMiniMaxResponse({
    model_remains: [{ current_interval_total_count: 100, current_interval_usage_count: 25 }],
  });
  assert.equal(mm[0].remainingPercent, 75);

  const ds = parseDeepSeekBalanceResponse({ balance_infos: [{ currency: 'CNY', total_balance: '12.34' }] });
  assert.equal(ds.length, 1);
  assert.equal(ds[0].id, 'total');
  assert.equal(ds[0].label, '总额');
  assert.equal(ds[0].text, '¥12.34');

  const dsFull = parseDeepSeekBalanceResponse({
    balance_infos: [{ currency: 'CNY', total_balance: '110.00', topped_up_balance: '100.00', granted_balance: '10.00' }],
  });
  assert.deepEqual(
    dsFull.map((w) => [w.id, w.label, w.text]),
    [
      ['total', '总额', '¥110.00'],
      ['balance', '余额', '¥100.00'],
      ['bonus', '赠金', '¥10.00'],
    ],
  );

  assert.equal(parseMoonshotBalanceResponse({ data: { available_balance: 25.5 } }, 'CNY')[0].text, '¥25.50');
  assert.equal(parseMoonshotBalanceResponse({ data: { available_balance: 8.2 } }, 'USD')[0].text, '$8.20');

  const or = parseOpenRouterResponse({ data: { total_credits: 20, total_usage: 5 } });
  assert.equal(or[0].remainingPercent, 75);
  assert.equal(or[0].label, '积分');

  // 6. OpenCode Go: `percent` is how much of each limit is used
  const oc = parseOpenCodeGoUsageResponse({
    usage: {
      rolling: { status: 'ok', percent: 30, resetsAt: '2026-11-21T15:00:00.000Z' },
      weekly: { status: 'rate-limited', percent: 100, resetsAt: '2026-11-23T00:00:00.000Z' },
      monthly: { status: 'ok', percent: 50, resetsAt: '2026-12-01T00:00:00.000Z' },
    },
  });
  assert.deepEqual(
    oc.map((w) => [w.id, w.label, w.usedPercent]),
    [
      ['5h', '5小时额度', 30],
      ['7d', '周额度', 100],
      ['monthly', '月额度', 50],
    ],
  );

  // 7. GitHub Copilot: server-computed percent remaining; unlimited meters are left out
  const copilot = parseGitHubCopilotUsageResponse({
    copilot_plan: 'individual_max',
    quota_reset_date_utc: '2026-11-01T00:00:00.000Z',
    quota_snapshots: {
      chat: { percent_remaining: 100, unlimited: true, has_quota: true, entitlement: 0, remaining: 0 },
      completions: { percent_remaining: 100, unlimited: true, has_quota: true },
      premium_interactions: {
        percent_remaining: 99.9,
        unlimited: false,
        has_quota: true,
        quota_remaining: 19999.9,
        remaining: 19999,
        entitlement: 20000,
      },
    },
  });
  assert.equal(copilot.length, 1);
  assert.equal(copilot[0].id, 'premium');
  assert.equal(copilot[0].label, '高级请求');
  assert.equal(copilot[0].usedPercent, 0.1);
  assert.equal(copilot[0].resetsAt, '2026-11-01T00:00:00.000Z');
  assert.equal(copilot[0].text, '1 / 20K');
  assert.deepEqual(
    parseGitHubCopilotUsageResponse({
      quotaSnapshots: { premium_interactions: { has_quota: false, entitlement: '50' } },
    }),
    [],
    'a meter the plan lacks has nothing to show',
  );

  // 8. Mistral budgets: Vibe windows shortest first, then the API billing period; a budget that
  //    could not be derived (null currency) is skipped
  const mistral = parseMistralBudgetResponse({
    api_budget: { usage_percentage: 42, initial_budget: 100, currency: 'EUR', reset_at: '2027-01-01T00:00:00Z' },
    vibe_budget: {
      usage_percentage: 42,
      initial_budget: 100,
      currency: 'EUR',
      reset_at: '2027-01-01T00:00:00Z',
      windows: [
        { name: 'month', amount: 100, used: 42, usage_percentage: 42, resets_at: '2027-01-01T00:00:00Z' },
        { name: 'week', amount: 25, used: 5, usage_percentage: 20, resets_at: '2026-12-14T09:00:00Z' },
        { name: '5h', amount: 5, used: 0, usage_percentage: 0, resets_at: null },
      ],
    },
  });
  assert.deepEqual(
    mistral.map((w) => [w.id, w.label, w.usedPercent, w.text ?? '']),
    [
      ['vibe-5h', 'Vibe 5小时额度', 0, '0.00 / 5.00'],
      ['vibe-7d', 'Vibe 周额度', 20, '5.00 / 25.00'],
      ['vibe-monthly', 'Vibe 月额度', 42, '42.00 / 100.00'],
      ['api-monthly', 'API 月额度', 42, ''],
    ],
  );
  assert.deepEqual(
    parseMistralBudgetResponse({
      api_budget: { usage_percentage: 0, initial_budget: 0, currency: null, reset_at: '2027-01-01T00:00:00Z' },
      vibe_budget: { usage_percentage: 0, initial_budget: 0, currency: null, reset_at: '2027-01-01T00:00:00Z' },
    }),
    [],
  );

  // 9. Xiaomi MiMo: plan credits (UTC stamp without zone marker) and pay-as-you-go balance lines
  const xiaomiPlan = parseXiaomiTokenPlanResponse({
    object: 'token_plan',
    period: { start_at: '2026-09-21 23:59:59', end_at: '2027-09-21 23:59:59' },
    quota: { total_credits: 10000000, used_credits: 1500000, remaining_credits: 8500000 },
  });
  assert.equal(xiaomiPlan.length, 1);
  assert.equal(xiaomiPlan[0].id, 'credits');
  assert.equal(xiaomiPlan[0].usedPercent, 15);
  assert.equal(xiaomiPlan[0].text, '1.5M / 10M');
  assert.equal(xiaomiPlan[0].resetsAt, '2027-09-21T23:59:59.000Z');
  assert.deepEqual(
    parseXiaomiBalanceResponse({
      balance_infos: [
        {
          currency: 'CNY',
          cash_balance: '100.50',
          gift_balance: '20.00',
          credit_limit: '500.00',
          credit_available: '380.00',
          total_available: '500.50',
        },
      ],
    }).map((w) => [w.id, w.label, w.text]),
    [
      ['total', '总额', '¥500.50'],
      ['balance', '余额', '¥100.50'],
      ['bonus', '赠金', '¥20.00'],
    ],
  );

  // 10. Prepaid balances: Hugging Face, Radius, Vercel AI Gateway (with and without a Token Pass)
  assert.equal(parseHuggingFaceCreditsResponse({ balanceUsd: 12.5, billingMode: 'prepaid' })[0].text, '$12.50');
  assert.deepEqual(parseHuggingFaceCreditsResponse({ detail: 'Not found' }), []);
  assert.equal(parseRadiusBillingResponse({ balance: { available: 10.5, reserved: 0.5 } })[0].text, '$10.50');
  assert.deepEqual(
    parseVercelGatewayCreditsResponse({
      balance: '95.50',
      token_pass: {
        remaining: '12.34',
        resets_at: '2026-12-01T00:00:00.000Z',
        window: { limit: '4.00', used: '1.25', resets_at: '2026-11-15T17:00:00.000Z' },
      },
      total_used: '4.50',
    }).map((w) => [w.id, w.label, w.usedPercent ?? w.text, w.resetsAt]),
    [
      ['5h', '5小时额度', 31.3, '2026-11-15T17:00:00.000Z'],
      ['pass', 'Token Pass', '$12.34', '2026-12-01T00:00:00.000Z'],
      ['balance', '余额', '$95.50', ''],
    ],
  );
  assert.deepEqual(
    parseVercelGatewayCreditsResponse({ balance: '95.50', token_pass: null, total_used: '4.50' }).map((w) => w.id),
    ['balance'],
  );

  // 11. Radius keys and access tokens are JWTs carrying the organization id
  const b64url = (payload) => Buffer.from(JSON.stringify(payload)).toString('base64url');
  assert.equal(
    radiusOrganizationId(`piga.${b64url({ alg: 'none' })}.${b64url({ account_id: 'org_abc-123_XY' })}.sig`),
    'org_abc-123_XY',
  );
  assert.equal(radiusOrganizationId(`${b64url({ alg: 'none' })}.${b64url({ account_id: 'org_from_jwt' })}.sig`), 'org_from_jwt');
  assert.equal(radiusOrganizationId('sk-opaque'), '');
  assert.equal(radiusOrganizationId(`${b64url({})}.${b64url({ sub: 'x' })}.sig`), '');
});

test('provider errors say what went wrong instead of a bare "HTTP 200"', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-errmsg-'));
  const prevEnvKey = process.env.DEEPSEEK_API_KEY;
  const prevEnvAnthropic = process.env.ANTHROPIC_OAUTH_TOKEN;
  const prevEnvClaude = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.ANTHROPIC_OAUTH_TOKEN;
  delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
  try {
    const ctx = createMockHostCtx({
      dshHome: dir,
      credentials: { DSH_QUOTA_DEEPSEEK_KEY: 'sk-test', DSH_QUOTA_ANTHROPIC_TOKEN: 'tok-test' },
    });

    // 1. HTTP 200 with a body that yields no quota windows: must not surface as "HTTP 200"
    const empty200 = await queryProvider(
      ctx,
      'deepseek',
      {},
      { fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ foo: 'bar' }) }) },
    );
    assert.equal(empty200.status, 'error');
    assert.equal(empty200.message, '接口返回成功，但未识别到额度数据');
    assert.equal(JSON.stringify(empty200).includes('HTTP 200'), false);

    // 2. Auth failure on a subscription source explains the likely cause instead of a bare status code
    const unauthorized = await queryProvider(
      ctx,
      'anthropic',
      {},
      { fetchImpl: async () => ({ ok: false, status: 401, text: async () => 'unauthorized' }) },
    );
    assert.equal(unauthorized.status, 'error');
    assert.equal(unauthorized.message, 'Claude 登录已过期，请重新登录');

    // 3. Ordinary HTTP failures keep the status code
    const unavailable = await queryProvider(
      ctx,
      'deepseek',
      {},
      { fetchImpl: async () => ({ ok: false, status: 503, text: async () => 'unavailable' }) },
    );
    assert.equal(unavailable.message, 'HTTP 503');
  } finally {
    if (prevEnvKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevEnvKey;
    if (prevEnvAnthropic === undefined) delete process.env.ANTHROPIC_OAUTH_TOKEN;
    else process.env.ANTHROPIC_OAUTH_TOKEN = prevEnvAnthropic;
    if (prevEnvClaude === undefined) delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
    else process.env.CLAUDE_CODE_OAUTH_TOKEN = prevEnvClaude;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuotaConfigStore automatically reads and migrates legacy model-quota.json', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-legacy-'));
  try {
    const storages = join(dir, 'storages');
    mkdirSync(storages, { recursive: true });
    const legacyPath = join(storages, 'model-quota.json');
    const newPath = join(storages, 'quota.json');
    writeFileSync(
      legacyPath,
      JSON.stringify({
        version: 1,
        initialized: true,
        placement: 'bottom',
        displayMode: 'used',
        itemAliases: { 'zai:default': '我的智谱' },
        providers: { zai: { enabled: true } },
      }),
    );

    const store = new QuotaConfigStore(newPath);
    assert.equal(store.loadedFromLegacy, true);
    assert.equal(store.getSnapshot().placement, 'bottom');
    assert.equal(store.getSnapshot().displayMode, 'used');
    assert.deepEqual(store.getSnapshot().itemAliases, { 'zai:default': '我的智谱' });
    assert.equal(existsSync(newPath), false);

    const migrated = await store.migrateLegacyIfNeeded();
    assert.equal(migrated, true);
    assert.equal(existsSync(newPath), true);
    assert.equal(existsSync(legacyPath), true); // Legacy file preserved as backup
    assert.equal(JSON.parse(readFileSync(newPath, 'utf8')).placement, 'bottom');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuotaConfigStore backs up a corrupt quota.json before falling back to defaults', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-corrupt-'));
  try {
    const storages = join(dir, 'storages');
    mkdirSync(storages, { recursive: true });
    const path = join(storages, 'quota.json');
    const broken = '{"version": 2, "initialized": true, "placement": "bottom", ';
    writeFileSync(path, broken);

    const store = new QuotaConfigStore(path);
    const files = readdirSync(storages);
    const backups = files.filter((f) => f.startsWith('quota.json.corrupt-'));
    assert.equal(backups.length, 1, 'original broken file must be preserved once');
    assert.equal(readFileSync(join(storages, backups[0]), 'utf8'), broken);
    assert.equal(store.corruptBackupPath, join(storages, backups[0]));
    assert.equal(store.getSnapshot().initialized, false);
    assert.equal(store.getSnapshot().placement, 'corner');

    // Defaults can still be persisted normally afterwards
    await store.update((draft) => {
      draft.initialized = true;
      draft.placement = 'sidebar';
    });
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).placement, 'sidebar');
    assert.equal(readdirSync(storages).filter((f) => f.startsWith('quota.json.corrupt-')).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('credentials resolve legacy DSH_MODEL_QUOTA_* refs and accurately flag isPluginManaged', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-cred-'));
  try {
    // 1. Legacy plugin-managed ref
    const ctx = createMockHostCtx({
      dshHome: dir,
      credentials: {
        DSH_MODEL_QUOTA_DEEPSEEK_KEY: 'sk-legacy-123456',
        ZAI_CODING_CN_API_KEY: 'sk-dsh-shared-9999',
      },
    });

    const legacyResolved = await resolveProviderCredential(ctx, 'deepseek');
    assert.equal(legacyResolved.value, 'sk-legacy-123456');
    assert.equal(legacyResolved.ref, 'DSH_MODEL_QUOTA_DEEPSEEK_KEY');

    const dsDesc = await describeProviderCredential(ctx, 'deepseek');
    assert.equal(dsDesc.configured, true);
    assert.equal(dsDesc.isPluginManaged, true);
    assert.equal(dsDesc.ref, 'DSH_MODEL_QUOTA_DEEPSEEK_KEY');
    assert.equal('mask' in dsDesc, false);
    assert.equal(describeCredentialBadge(dsDesc), '独立凭据 · DSH_MODEL_QUOTA_DEEPSEEK_KEY');

    // Shared DSH credential must NOT be marked isPluginManaged and must show ref name, never secret mask
    const zaiCnDesc = await describeProviderCredential(ctx, 'zai-cn');
    assert.equal(zaiCnDesc.configured, true);
    assert.equal(zaiCnDesc.isPluginManaged, false);
    assert.equal(zaiCnDesc.ref, 'ZAI_CODING_CN_API_KEY');
    assert.equal('mask' in zaiCnDesc, false);
    assert.equal(describeCredentialBadge(zaiCnDesc), 'DSH 凭据 · ZAI_CODING_CN_API_KEY');

    // Global Z.ai must stay unconfigured when only CN key is present
    const zaiGlobalDesc = await describeProviderCredential(ctx, 'zai');
    assert.equal(zaiGlobalDesc.configured, false);
    assert.equal(describeCredentialBadge(zaiGlobalDesc), '未配置');

    // DeepSeek account status badge distinguishes signed-in vs signed-out
    const dsAccSignedOut = await describeProviderCredential(ctx, 'deepseek-account');
    assert.equal(dsAccSignedOut.configured, false);
    assert.equal(describeCredentialBadge(dsAccSignedOut), '未登录');
    assert.equal(
      describeCredentialBadge({ configured: true, source: 'dsh-account', ref: '', isPluginManaged: false }),
      'DSH 账号登录',
    );

    assert.equal(
      describeCredentialBadge({ configured: true, source: 'env', ref: 'DEEPSEEK_API_KEY', isPluginManaged: false }),
      '环境变量 · DEEPSEEK_API_KEY',
    );
    assert.equal(
      describeCredentialBadge({ configured: true, source: 'local-pool', ref: '', isPluginManaged: false }),
      '本地账号池',
    );
    assert.equal(
      describeCredentialBadge({ configured: true, source: 'claude-cli', ref: '~/.claude/.credentials.json', isPluginManaged: false }),
      '本地登录 · ~/.claude/.credentials.json',
    );

    // Clearing deepseek credential unsets both new and legacy refs
    await saveProviderCredential(ctx, 'deepseek', '');
    assert.equal(ctx._credMap.has('DSH_MODEL_QUOTA_DEEPSEEK_KEY'), false);
    assert.equal(ctx._credMap.has('DSH_QUOTA_DEEPSEEK_KEY'), false);

    // Saving a new credential stores it under DSH_QUOTA_*
    const saved = await saveProviderCredential(ctx, 'deepseek', 'sk-new-abcdef1234');
    assert.equal(saved.ref, 'DSH_QUOTA_DEEPSEEK_KEY');
    assert.equal(ctx._credMap.get('DSH_QUOTA_DEEPSEEK_KEY'), 'sk-new-abcdef1234');

    // Magpie custom apiKeyEnv discovered from loader is accurately reported in state payload without mask
    const magpieCtx = createMockHostCtx({
      dshHome: dir,
      credentials: { MAGPIE_CUSTOM_GATEWAY_KEY: 'sk-magpie-secret-9999' },
      loaderEntries: [
        {
          options: {
            config: {
              providers: {
                magpie: { baseURL: 'http://127.0.0.1:8787', apiKeyEnv: 'MAGPIE_CUSTOM_GATEWAY_KEY' },
              },
            },
          },
        },
      ],
    });
    const magpieStore = new QuotaConfigStore(join(dir, 'storages', 'magpie-quota.json'));
    const magpieMgr = new QuotaManager(magpieCtx, magpieStore);
    const payload = await magpieMgr.buildStatePayload();
    const magpieProv = payload.providers.find((p) => p.id === 'magpie');
    assert.equal(magpieProv.credential.configured, true);
    assert.equal(magpieProv.credential.ref, 'MAGPIE_CUSTOM_GATEWAY_KEY');
    assert.equal('mask' in magpieProv.credential, false);
    assert.equal(JSON.stringify(payload).includes('sk-magpie'), false);
    assert.equal(describeCredentialBadge(magpieProv.credential), 'DSH 凭据 · MAGPIE_CUSTOM_GATEWAY_KEY');
    magpieMgr.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuotaManager automatically refreshes ONLY the used model quota after turn completion', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-mgr-'));
  try {
    mkdirSync(join(dir, 'agy-accounts'), { recursive: true });
    writeFileSync(
      join(dir, 'agy-accounts', 'pool.json'),
      JSON.stringify({
        accounts: [
          {
            id: 'acc_1',
            enabled: true,
            quotas: { google: { remainingFraction: 0.9, updatedAt: Date.now() } },
          },
        ],
      }),
    );

    const fetchedUrls = [];
    const mockFetch = async (url) => {
      fetchedUrls.push(String(url));
      if (String(url).includes('bigmodel.cn')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ data: { limits: [{ type: 'TOKENS_LIMIT', unit: 3, percentage: 15 }] } }),
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };

    const ctx = createMockHostCtx({
      dshHome: dir,
      credentials: { ZAI_CODING_CN_API_KEY: 'test-zai-key' },
    });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    const manager = new QuotaManager(ctx, store, {
      fetchImpl: mockFetch,
      turnSettleMs: 30,
      cooldownMs: 50,
    });

    const events = [];
    manager.subscribe((e) => events.push(e));
    manager.mount();
    await manager.bootstrap();

    // Both agy-link and zai-cn should be auto-detected on first boot, and zai-cn should carry shortLabel '智谱 GLM'
    const enabled = manager.getEnabledSourceIds();
    assert.ok(enabled.includes('agy-link'));
    assert.ok(enabled.includes('zai-cn'));
    assert.equal(enabled.includes('zai'), false);
    assert.equal(manager.snapshots.get('zai-cn').items[0].shortLabel, '智谱 GLM');

    fetchedUrls.length = 0;
    events.length = 0;

    // Simulate a session using Z.ai CN GLM-5.4 finishing its turn (running -> idle)
    const fakeAgent = {
      id: 'sess-glm',
      session: { requestHeader: () => ({ config: { provider: 'zai-coding-cn', model: 'glm-5.4' } }) },
      model: { current: () => ({ provider: 'zai-coding-cn', model: 'glm-5.4' }) },
    };
    ctx.emit('agent/status', { agent: fakeAgent, status: 'running' });
    ctx.emit('agent/status', { agent: fakeAgent, status: 'idle' });

    await new Promise((r) => setTimeout(r, 120));

    // Only zai-cn should have been refreshed!
    assert.ok(fetchedUrls.some((u) => u.includes('bigmodel.cn')));
    assert.ok(events.some((e) => e.type === 'updated' && e.sourceId === 'zai-cn' && e.reason === 'turn-end'));
    assert.ok(!events.some((e) => e.sourceId === 'agy-link' && e.reason === 'turn-end'));

    ctx.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('HTTP API supports state, config, credential save (no secret leak), and refresh', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-api-'));
  try {
    const ctx = createMockHostCtx({ dshHome: dir });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ balance_infos: [{ currency: 'CNY', total_balance: '42.00' }] }),
    });
    const manager = new QuotaManager(ctx, store, { fetchImpl: mockFetch });
    const handler = createApiHandler(ctx, manager, store);

    // Save deepseek credential
    const rCred = await invokeApi(handler, 'POST', '/credential', {
      providerId: 'deepseek',
      value: 'sk-secret-value-123456',
    });
    assert.equal(rCred.status, 200);
    assert.equal(rCred.json.ok, true);
    // Secret (and any masked fragment) must NEVER appear in API JSON response
    assert.equal(JSON.stringify(rCred.json).includes('sk-secret-value-123456'), false);
    assert.equal(JSON.stringify(rCred.json).includes('sk-s…'), false);
    const dsProv = rCred.json.providers.find((p) => p.id === 'deepseek');
    assert.equal(dsProv.enabled, true);
    assert.equal(dsProv.credential.configured, true);
    assert.equal(dsProv.credential.isPluginManaged, true);
    assert.equal(dsProv.credential.ref, 'DSH_QUOTA_DEEPSEEK_KEY');
    assert.equal('mask' in dsProv.credential, false);

    // Update display mode, placement, aliases, and fine-grained item/window filters
    const rCfg = await invokeApi(handler, 'POST', '/config', {
      placement: 'sidebar',
      displayMode: 'used',
      showRatio: true,
      refreshIntervalMinutes: 30,
      hiddenItemIds: ['magpie:deepseek:default'],
      hiddenWindowKeys: ['agy-link:acc_1:google::7d'],
      itemOrder: ['agy-link:acc_1:google', 'deepseek:default'],
      itemAliases: { 'agy-link:acc_1:google': '我的 Gemini' },
    });
    assert.equal(rCfg.status, 200);
    assert.equal(rCfg.json.config.placement, 'sidebar');
    assert.equal(rCfg.json.config.displayMode, 'used');
    assert.equal(rCfg.json.config.showRatio, true);
    assert.equal(rCfg.json.config.refreshIntervalMinutes, 30);
    assert.deepEqual(rCfg.json.config.hiddenItemIds, ['magpie:deepseek:default']);
    assert.deepEqual(rCfg.json.config.hiddenWindowKeys, ['agy-link:acc_1:google::7d']);
    assert.deepEqual(rCfg.json.config.itemOrder, ['agy-link:acc_1:google', 'deepseek:default']);
    assert.deepEqual(rCfg.json.config.itemAliases, { 'agy-link:acc_1:google': '我的 Gemini' });

    // Empty alias clears it cleanly
    const rClear = await invokeApi(handler, 'POST', '/config', {
      itemAliases: { 'agy-link:acc_1:google': '' },
    });
    assert.deepEqual(rClear.json.config.itemAliases, {});

    // Explicit refresh
    const rRef = await invokeApi(handler, 'POST', '/refresh', { sourceIds: ['deepseek'] });
    assert.equal(rRef.status, 200);
    assert.equal(rRef.json.sources[0].items[0].windows[0].text, '¥42.00');

    // Disabling deepseek immediately removes it from sources
    const rDisable = await invokeApi(handler, 'POST', '/config', {
      providers: { deepseek: { enabled: false } },
    });
    assert.equal(rDisable.status, 200);
    assert.equal(rDisable.json.sources.some((s) => s.sourceId === 'deepseek'), false);

    // Re-enabling deepseek immediately re-fetches and returns its items
    const rEnable = await invokeApi(handler, 'POST', '/config', {
      providers: { deepseek: { enabled: true } },
    });
    assert.equal(rEnable.status, 200);
    assert.equal(rEnable.json.sources.some((s) => s.sourceId === 'deepseek' && s.items.length > 0), true);

    manager.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuotaManager keeps previous items as stale on refresh failure and drops them once unconfigured', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-stale-'));
  // Keep the env fallback deterministic: this machine may have a real key exported.
  const prevEnvKey = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  // Mocked fetches resolve within the same millisecond, so pin the clock to keep fetchedAt comparable.
  const realNow = Date.now;
  let fakeNow = 1_000_000;
  Date.now = () => fakeNow;
  try {
    const ctx = createMockHostCtx({ dshHome: dir, credentials: { DSH_QUOTA_DEEPSEEK_KEY: 'sk-test' } });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    await store.update((draft) => {
      draft.initialized = true;
      draft.providers = { deepseek: { enabled: true } };
    });

    let mode = 'ok';
    const fetchImpl = async () => {
      if (mode === 'network-error') throw new Error('socket hang up');
      if (mode === 'http-error') return { ok: false, status: 503, text: async () => 'unavailable' };
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ balance_infos: [{ currency: 'CNY', total_balance: '42.00' }] }),
      };
    };
    const manager = new QuotaManager(ctx, store, { fetchImpl });

    const okSnap = await manager.refreshOne('deepseek', { reason: 'manual' });
    assert.equal(okSnap.status, 'ok');
    assert.ok(okSnap.items.length > 0);
    assert.equal('stale' in okSnap, false);
    const firstFetchedAt = okSnap.fetchedAt;
    assert.ok(firstFetchedAt > 0);

    // Network error after a successful fetch: keep the previous items, mark stale, keep old fetchedAt
    fakeNow += 60_000;
    mode = 'network-error';
    const netErr = await manager.refreshOne('deepseek', { reason: 'manual' });
    assert.equal(netErr.status, 'error');
    assert.equal(netErr.stale, true);
    // net.js deliberately normalizes transport errors so raw socket details never reach the UI
    assert.equal(netErr.message, '网络请求失败');
    assert.equal(netErr.fetchedAt, firstFetchedAt);
    assert.deepEqual(netErr.items, okSnap.items);

    // HTTP error keeps working too
    fakeNow += 60_000;
    mode = 'http-error';
    const httpErr = await manager.refreshOne('deepseek', { reason: 'manual' });
    assert.equal(httpErr.status, 'error');
    assert.equal(httpErr.stale, true);
    assert.equal(httpErr.message, 'HTTP 503');
    assert.equal(httpErr.fetchedAt, firstFetchedAt);
    assert.deepEqual(httpErr.items, okSnap.items);

    // State payload exposes stale items so the client can label them
    const state = await manager.buildStatePayload();
    assert.equal(state.sources[0].stale, true);
    assert.equal(state.sources[0].status, 'error');

    // A later success clears the stale flag and refreshes fetchedAt
    fakeNow += 60_000;
    mode = 'ok';
    const recovered = await manager.refreshOne('deepseek', { reason: 'manual' });
    assert.equal(recovered.status, 'ok');
    assert.equal('stale' in recovered, false);
    assert.ok(recovered.fetchedAt > firstFetchedAt);

    // Removing the credential reports unconfigured, and must NOT keep the old items
    ctx._credMap.delete('DSH_QUOTA_DEEPSEEK_KEY');
    const unconfigured = await manager.refreshOne('deepseek', { reason: 'manual' });
    assert.equal(unconfigured.status, 'unconfigured');
    assert.deepEqual(unconfigured.items, []);
    assert.equal('stale' in unconfigured, false);

    manager.dispose();
  } finally {
    Date.now = realNow;
    if (prevEnvKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevEnvKey;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuotaManager ignores late results and pending timers for sources disabled mid-flight', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-disabled-'));
  try {
    const ctx = createMockHostCtx({ dshHome: dir, credentials: { DSH_QUOTA_DEEPSEEK_KEY: 'sk-test' } });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    await store.update((draft) => {
      draft.initialized = true;
      draft.providers = { deepseek: { enabled: true }, kimi: { enabled: true } };
    });

    let releaseDeepseek;
    const gate = new Promise((resolve) => {
      releaseDeepseek = resolve;
    });
    const fetchImpl = async (url) => {
      if (String(url).includes('api.deepseek.com')) {
        await gate;
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ balance_infos: [{ currency: 'CNY', total_balance: '99.00' }] }),
        };
      }
      throw new Error('no kimi credential');
    };
    const manager = new QuotaManager(ctx, store, { fetchImpl, turnSettleMs: 5, cooldownMs: 0 });
    const events = [];
    manager.subscribe((evt) => events.push(evt));

    // Schedule a deferred turn-end refresh for kimi, then disable kimi before the timer fires
    const fakeAgent = {
      id: 'sess-1',
      session: { requestHeader: () => ({ config: { provider: 'kimi-coding', model: 'k2' } }) },
      model: { current: () => ({ provider: 'kimi-coding', model: 'k2' }) },
    };
    manager.handleTurnCompleted(fakeAgent);
    assert.equal(manager.pendingTimers.has('kimi'), true);

    // Start a deepseek refresh that will hang until released
    const pending = manager.refreshOne('deepseek', { reason: 'manual' });
    assert.equal(manager.refreshingIds.has('deepseek'), true);

    const handler = createApiHandler(ctx, manager, store);
    const rDisable = await invokeApi(handler, 'POST', '/config', {
      providers: { deepseek: { enabled: false }, kimi: { enabled: false } },
    });
    assert.equal(rDisable.status, 200);
    assert.deepEqual(rDisable.json.sources, []);
    assert.equal(manager.pendingTimers.has('kimi'), false, 'disabled source timer must be cancelled');
    assert.equal(manager.refreshingIds.has('deepseek'), false, 'disabled source must leave refreshing state');

    // The late deepseek response must not resurrect the snapshot or broadcast an update for it
    releaseDeepseek();
    const late = await pending;
    assert.equal(late, null);
    assert.equal(manager.snapshots.has('deepseek'), false);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(events.some((e) => e.type === 'updated' && e.sourceId === 'deepseek'), false);
    assert.equal(manager.snapshots.has('kimi'), false, 'cancelled timer must not refresh kimi');

    manager.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('/refresh rejects unknown or disabled sourceIds and config does not reset the periodic timer unless the interval changes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-routes-'));
  try {
    const ctx = createMockHostCtx({ dshHome: dir, credentials: { DSH_QUOTA_DEEPSEEK_KEY: 'sk-test' } });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    await store.update((draft) => {
      draft.initialized = true;
      draft.providers = { deepseek: { enabled: true }, kimi: { enabled: false } };
    });
    const fetchedUrls = [];
    const fetchImpl = async (url) => {
      fetchedUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ balance_infos: [{ currency: 'CNY', total_balance: '42.00' }] }),
      };
    };
    const manager = new QuotaManager(ctx, store, { fetchImpl });
    const handler = createApiHandler(ctx, manager, store);

    // Disabled and unknown ids are filtered out: no fetch, no snapshot, only enabled ids in state
    const rBad = await invokeApi(handler, 'POST', '/refresh', { sourceIds: ['kimi', 'not-a-source', 7] });
    assert.equal(rBad.status, 200);
    assert.equal(fetchedUrls.length, 0);
    // The still-enabled deepseek source only carries its not-yet-fetched placeholder
    assert.deepEqual(
      rBad.json.sources.map((s) => s.sourceId),
      ['deepseek'],
    );
    assert.equal(rBad.json.sources[0].status, 'loading');
    assert.equal(manager.snapshots.has('kimi'), false);
    assert.equal(manager.snapshots.has('not-a-source'), false);

    // Duplicates are collapsed into a single fetch
    fetchedUrls.length = 0;
    const rDup = await invokeApi(handler, 'POST', '/refresh', { sourceIds: ['deepseek', 'deepseek'] });
    assert.equal(fetchedUrls.filter((u) => u.includes('api.deepseek.com')).length, 1);
    assert.equal(rDup.json.sources[0].items[0].windows[0].text, '¥42.00');

    // Only interval changes reset the periodic timer
    let resets = 0;
    const originalReset = manager.resetPeriodicTimer.bind(manager);
    manager.resetPeriodicTimer = () => {
      resets += 1;
      originalReset();
    };

    const rPlacement = await invokeApi(handler, 'POST', '/config', { placement: 'sidebar' });
    assert.equal(rPlacement.status, 200);
    assert.equal(resets, 0, 'unrelated config change must not reset the periodic timer');
    // Full state is embedded in the response, so the client need not re-fetch /state
    assert.equal(rPlacement.json.config.placement, 'sidebar');
    assert.ok(Array.isArray(rPlacement.json.sources));
    assert.ok(Array.isArray(rPlacement.json.providers));
    assert.ok(Array.isArray(rPlacement.json.refreshingIds));

    const rInterval = await invokeApi(handler, 'POST', '/config', { refreshIntervalMinutes: 30 });
    assert.equal(rInterval.status, 200);
    assert.equal(resets, 1, 'interval change must reset the periodic timer');

    const rSameInterval = await invokeApi(handler, 'POST', '/config', { refreshIntervalMinutes: 30 });
    assert.equal(resets, 1, 'saving the same interval must not reset the periodic timer');

    manager.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('client helpers: displayShortName, badge deduplication, urgent window selection, tags, and openQuotaSettings', () => {
  // 1. displayNameOfItem respects preferShort
  const zaiItem = { id: 'zai:default', groupLabel: '智谱 GLM / Z.ai', shortLabel: 'GLM' };
  assert.equal(displayNameOfItem(zaiItem, {}, false), '智谱 GLM / Z.ai');
  assert.equal(displayNameOfItem(zaiItem, {}, true), 'GLM');
  assert.equal(displayNameOfItem(zaiItem, { 'zai:default': '主力号' }, true), '主力号');

  // 2. Source badge shown only for aggregators or custom-aliased single sources
  assert.equal(shouldShowSourceBadge('minimax', 'MiniMax', 'MiniMax', false), false);
  assert.equal(shouldShowSourceBadge('deepseek', 'DeepSeek 余额', 'DeepSeek', false), false);
  assert.equal(shouldShowSourceBadge('minimax', '主力号', 'MiniMax', true), true);
  assert.equal(shouldShowSourceBadge('magpie', 'ZCode', 'Magpie', false), true);
  assert.equal(shouldShowSourceBadge('agy-link', 'Claude', 'Antigravity', false), true);

  // 3. selectVisibleEntries wires displayShortName & showBadge
  const { items } = selectVisibleEntries({
    config: { itemAliases: {} },
    sources: [
      { sourceId: 'zai', label: '智谱 GLM / Z.ai', items: [zaiItem] },
      { sourceId: 'agy-link', label: 'Antigravity', items: [{ id: 'agy:1:anthropic', groupLabel: 'Claude', shortLabel: 'Claude', windows: [] }] },
    ],
  });
  assert.equal(items[0].displayShortName, 'GLM');
  assert.equal(items[0].showBadge, false);
  assert.equal(items[1].showBadge, true);

  // 4. mostUrgentWindowOf picks the window with the lowest remaining percent
  const urgent = mostUrgentWindowOf([
    { id: '5h', label: '5小时', remainingPercent: 95, usedPercent: 5 },
    { id: '7d', label: '周', remainingPercent: 12, usedPercent: 88 },
  ]);
  assert.equal(urgent.win.id, '7d');
  assert.equal(urgent.remaining, 12);

  // 5. Window tags (compact bar) & full localized labels (quota cards)
  assert.equal(shortWindowTag({ id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }), 'Claude Opus 5.5');
  assert.equal(shortWindowTag({ id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' }), 'Gemini 4 Carbon');
  assert.equal(shortWindowTag({ id: '5h', label: '5 hours' }), '5小时');
  assert.equal(shortWindowTag({ id: '5h', label: '5小时额度' }), '5小时');
  assert.equal(shortWindowTag({ id: '7d', label: '7 days' }), '周额度');
  assert.equal(shortWindowTag({ id: '7d', label: '周' }), '周额度');
  assert.equal(shortWindowTag({ id: 'monthly', label: '月' }), '月额度');
  assert.equal(shortWindowTag({ id: 'monthly', label: '月额度' }), '月额度');
  assert.equal(displayWindowLabel({ id: '5h', label: '5 hours' }), '5小时额度');
  assert.equal(displayWindowLabel({ id: '5-hours', label: '5小时' }), '5小时额度');
  assert.equal(displayWindowLabel({ id: '7d', label: '7 days' }), '周额度');
  assert.equal(displayWindowLabel({ id: '7d', label: '周' }), '周额度');
  assert.equal(displayWindowLabel({ id: 'monthly', label: '月' }), '月额度');
  assert.equal(displayWindowLabel({ id: 'monthly', label: 'Monthly' }), '月额度');
  assert.equal(displayWindowLabel({ id: 'credits', label: 'Credits' }), '积分');

  // 5b. Quota card window chips render full localized labels ("5小时额度" / "周额度" / "月额度")
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
  };
  const chipTree = renderWindowChips(fakeReact, {
    windows: [
      { id: '5h', label: '5小时', remainingPercent: 80, usedPercent: 20, resetsAt: '' },
      { id: '7d', label: '7 days', remainingPercent: 60, usedPercent: 40, resetsAt: '' },
      { id: 'monthly', label: 'Monthly', remainingPercent: 50, usedPercent: 50, resetsAt: '' },
    ],
    displayMode: 'remaining',
    nowMs: Date.now(),
    compact: false,
  });
  const collectTagTexts = (node, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (node.props?.className === 'dsh-q-win-tag-strong') {
      out.push(node.children.join(''));
    }
    for (const child of node.children || []) collectTagTexts(child, out);
    return out;
  };
  assert.deepEqual(collectTagTexts(chipTree), ['5小时额度', '周额度', '月额度']);

  // 5c. Corner, sidebar (expanded card & narrow popover), and bottom bar all use full "剩余" / "已用" labels
  //     and order placement buttons as 侧栏 / 底栏 / 浮窗 (left-to-right spatial order)
  const findGroupButtonLabels = (node, ariaLabel) => {
    if (!node || typeof node !== 'object') return null;
    if (node.props?.['aria-label'] === ariaLabel) {
      return (node.children || [])
        .filter((c) => c && typeof c === 'object' && c.type === 'button')
        .map((btn) => (btn.children || []).join(''));
    }
    for (const child of node.children || []) {
      const found = findGroupButtonLabels(child, ariaLabel);
      if (found) return found;
    }
    return null;
  };
  const mockReactDOM = { createPortal: (node) => node };
  const prevDoc = globalThis.document;
  globalThis.document = { body: {} };
  try {
    const makeStore = (placement) => ({
      subscribe: () => () => {},
      getSnapshot: () => ({
        status: 'ready',
        config: {
          placement,
          displayMode: 'remaining',
          cornerCollapsed: false,
          sidebarCollapsed: false,
          hiddenSources: [],
          hiddenItems: [],
          hiddenWindows: {},
          aliases: {},
        },
        sources: [],
        refreshingIds: [],
      }),
      load: async () => {},
      refresh: async () => {},
      updateConfig: async () => {},
      openSettings: () => {},
    });

    const Corner = createCornerWidgetComponent(makeMockReact(), makeStore('corner'));
    const cornerTree = Corner();
    assert.deepEqual(findGroupButtonLabels(cornerTree, '显示方式'), ['剩余', '已用']);
    assert.deepEqual(findGroupButtonLabels(cornerTree, '显示位置'), ['侧栏', '底栏', '浮窗']);

    const SidebarWide = createSidebarWidgetComponent(makeMockReact(), mockReactDOM, makeStore('sidebar'));
    const sidebarWideTree = SidebarWide({ wide: true });
    assert.deepEqual(findGroupButtonLabels(sidebarWideTree, '显示方式'), ['剩余', '已用']);
    assert.deepEqual(findGroupButtonLabels(sidebarWideTree, '显示位置'), ['侧栏', '底栏', '浮窗']);

    // For narrow sidebar popover: useState #0 is nowMs (from useNowTick), #1 is popoverOpen
    const SidebarNarrow = createSidebarWidgetComponent(
      makeMockReact([Date.now(), true]),
      mockReactDOM,
      makeStore('sidebar'),
    );
    const sidebarNarrowTree = SidebarNarrow({ wide: false });
    assert.deepEqual(findGroupButtonLabels(sidebarNarrowTree, '显示方式'), ['剩余', '已用']);
    assert.deepEqual(findGroupButtonLabels(sidebarNarrowTree, '显示位置'), ['侧栏', '底栏', '浮窗']);

    // For bottom bar quick menu: useState #0 is nowMs, #1 is selected, #2 is menuOpen
    const BottomBar = createBottomBarComponent(
      makeMockReact([Date.now(), null, true]),
      mockReactDOM,
      makeStore('bottom'),
    );
    const bottomBarTree = BottomBar();
    assert.deepEqual(findGroupButtonLabels(bottomBarTree, '显示方式'), ['剩余', '已用']);
    assert.deepEqual(findGroupButtonLabels(bottomBarTree, '显示位置'), ['侧栏', '底栏', '浮窗']);
  } finally {
    globalThis.document = prevDoc;
  }

  // 6. Verify DSH SlotCore real shape: store is directly on entry.store (not entry.options.store)
  let openedSection = null;
  const fakeSlots = {
    entriesOfSlot(name) {
      if (name !== 'sidebar.settings') return [];
      return [
        {
          component: () => null,
          options: {},
          store: {
            create: () => ({
              actions: {
                openSection(id) {
                  openedSection = id;
                },
              },
            }),
          },
        },
      ];
    },
  };
  assert.equal(openQuotaSettings(null, fakeSlots), true);
  assert.equal(openedSection, 'quota');
});

test('client displayPct & 3-tier healthLevelOfWindow derive ring percentage from ratio text fallback', () => {
  // Even when a host snapshot omits usedPercent (e.g. ZCode 5h reset to 0 / 12000), client still renders 100% ring.
  const zcodeResetWin = { id: '5-hours', label: '5 hours', text: '0 / 12000', resetsAt: '' };
  assert.equal(displayPct(zcodeResetWin, 'remaining'), 100);
  assert.equal(displayPct(zcodeResetWin, 'used'), 0);
  assert.equal(healthLevelOfWindow(zcodeResetWin), 'ok');

  // 40% remaining is 'ok' under 3-color traffic-light scheme (no confusing blue tier)
  const midWin = { id: '5h', label: '5小时', usedPercent: 60, remainingPercent: 40 };
  assert.equal(healthLevelOfWindow(midWin), 'ok');

  const partialWin = { id: '5-hours', label: '5 hours', text: '9,600 / 12,000', resetsAt: '' };
  assert.equal(displayPct(partialWin, 'remaining'), 20);
  assert.equal(displayPct(partialWin, 'used'), 80);
  assert.equal(healthLevelOfWindow(partialWin), 'warn');

  const dangerWin = { id: '7d', label: '周', usedPercent: 90, remainingPercent: 10 };
  assert.equal(healthLevelOfWindow(dangerWin), 'danger');

  // Non-ratio currency balance stays text-only
  const balanceWin = { id: 'balance', label: '余额', text: '¥18.50', resetsAt: '' };
  assert.equal(displayPct(balanceWin, 'remaining'), null);
  assert.equal(healthLevelOfWindow(balanceWin), 'neutral');
});

test('showRatio switch: ratio/balance text is always shown (countdown appended) instead of being an either/or fallback', () => {
  const nowMs = Date.parse('2026-12-18T02:00:00Z');
  const in3h20m = new Date(nowMs + 3 * 3600_000 + 20 * 60_000).toISOString();

  // ZCode 5h after a reset: "0 / 12000" with no countdown
  const resetWin = { id: '5-hours', label: '5 hours', text: '0 / 12000', resetsAt: '' };
  // Same window mid-window: ratio + countdown
  const midWin = { id: '5-hours', label: '5 hours', text: '406 / 12000', resetsAt: in3h20m };
  // Window whose provider only reports a percentage (no ratio text at all)
  const pctOnlyWin = { id: '7d', label: '周额度', usedPercent: 10, resetsAt: in3h20m };
  // Text-only balance window (no countdown ever)
  const balanceWin = { id: 'balance', label: '余额', text: '¥18.50', resetsAt: '' };

  // OFF (default) — unchanged behaviour: countdown wins, ratio text only when there is no countdown
  assert.equal(windowSubText(resetWin, nowMs, false), '0 / 12000');
  assert.equal(windowSubText(midWin, nowMs, false), '3h20m 后重置');
  assert.equal(windowSubText(pctOnlyWin, nowMs, false), '3h20m 后重置');
  assert.equal(windowSubText(balanceWin, nowMs, false), '¥18.50');

  // ON — ratio/balance always shown, countdown appended side by side
  assert.equal(windowSubText(resetWin, nowMs, true), '0 / 12000');
  assert.equal(windowSubText(midWin, nowMs, true), '406 / 12000 · 3h20m 后重置');
  assert.equal(windowSubText(pctOnlyWin, nowMs, true), '3h20m 后重置'); // nothing to add, no stray separator
  assert.equal(windowSubText(balanceWin, nowMs, true), '¥18.50');
});

test('showRatio switch reaches every placement: card chips and the bottom bar both render ratio text', () => {
  const nowMs = Date.parse('2026-12-18T02:00:00Z');
  const in3h20m = new Date(nowMs + 3 * 3600_000 + 20 * 60_000).toISOString();
  const windows = [
    { id: '5-hours', label: '5 hours', usedPercent: 3.4, remainingPercent: 96.6, text: '406 / 12000', resetsAt: in3h20m },
    { id: 'balance', label: '余额', text: '¥18.50', resetsAt: '' },
  ];
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
  };
  const collect = (node, cls, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (node.props?.className === cls) out.push((node.children || []).join(''));
    for (const child of node.children || []) collect(child, cls, out);
    return out;
  };

  // Card chips (corner / sidebar / bottom-bar popover / settings preview all share renderWindowChips)
  const offTree = renderWindowChips(fakeReact, { windows, displayMode: 'remaining', nowMs, compact: false });
  assert.deepEqual(collect(offTree, 'dsh-q-win-line2'), ['3h20m 后重置']);
  assert.deepEqual(collect(offTree, 'dsh-q-win-val'), ['¥18.50']);
  const onTree = renderWindowChips(fakeReact, {
    windows,
    displayMode: 'remaining',
    showRatio: true,
    nowMs,
    compact: false,
  });
  assert.deepEqual(collect(onTree, 'dsh-q-win-line2'), ['406 / 12000 · 3h20m 后重置']);
  assert.deepEqual(collect(onTree, 'dsh-q-win-val'), ['¥18.50']); // text-only balance windows are unaffected

  // Bottom bar chip: previously never showed ratio text for percentage windows
  const item = { id: 'magpie:zcode:default', groupLabel: 'ZCode', shortLabel: 'ZCode', status: 'ok', windows };
  const renderBar = (showRatio) => {
    const store = {
      subscribe: () => () => {},
      getSnapshot: () => ({
        status: 'ready',
        config: { placement: 'bottom', displayMode: 'remaining', showRatio },
        sources: [
          {
            sourceId: 'magpie',
            label: 'Magpie 网关',
            status: 'ok',
            fetchedAt: nowMs,
            items: [item],
          },
        ],
        refreshingIds: [],
      }),
      load: async () => {},
      refresh: async () => {},
      updateConfig: async () => {},
      openSettings: () => {},
    };
    const Bar = createBottomBarComponent(makeMockReact([nowMs, null, false]), { createPortal: (n) => n }, store);
    return Bar();
  };
  assert.deepEqual(collect(renderBar(false), 'dsh-q-chip-win-reset'), ['3h20m 后重置']);
  assert.deepEqual(collect(renderBar(true), 'dsh-q-chip-win-reset'), ['406 / 12000 · 3h20m 后重置']);

  // Text-only (balance) windows in the bar must never show their value twice when the switch is on.
  const barOn = renderBar(true);
  const textChipValues = collect(barOn, 'dsh-q-chip-val');
  assert.deepEqual(textChipValues, ['¥18.50']);
  const barText = JSON.stringify(barOn);
  assert.equal(barText.split('¥18.50').length - 1, 1);

  // A text window WITH a countdown keeps its countdown regardless of the switch.
  const textWinWithReset = [
    { id: 'credits', label: '积分', text: '$9.50 / $10.00', resetsAt: in3h20m },
  ];
  const itemText = { id: 'openrouter:default', groupLabel: 'OpenRouter', shortLabel: 'OpenRouter', status: 'ok', windows: textWinWithReset };
  const renderTextBar = (showRatio) => {
    const store = {
      subscribe: () => () => {},
      getSnapshot: () => ({
        status: 'ready',
        config: { placement: 'bottom', displayMode: 'remaining', showRatio },
        sources: [{ sourceId: 'openrouter', label: 'OpenRouter', status: 'ok', fetchedAt: nowMs, items: [itemText] }],
        refreshingIds: [],
      }),
      load: async () => {},
      refresh: async () => {},
      updateConfig: async () => {},
      openSettings: () => {},
    };
    const Bar = createBottomBarComponent(makeMockReact([nowMs, null, false]), { createPortal: (n) => n }, store);
    return Bar();
  };
  assert.deepEqual(collect(renderTextBar(false), 'dsh-q-chip-win-reset'), ['3h20m 后重置']);
  assert.deepEqual(collect(renderTextBar(true), 'dsh-q-chip-win-reset'), ['3h20m 后重置']);
});

test('QuotaManager periodic refresh skips sources whose items or windows are all unchecked', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-periodic-'));
  try {
    const ctx = createMockHostCtx({ dshHome: dir });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    await store.update((draft) => {
      draft.initialized = true;
      draft.providers = {
        zai: { enabled: true },
        deepseek: { enabled: true },
        magpie: { enabled: true },
        kimi: { enabled: true },
      };
      draft.hiddenItemIds = ['zai:default', 'magpie:zcode:default'];
      draft.hiddenWindowKeys = ['deepseek:default::balance'];
    });
    const manager = new QuotaManager(ctx, store);
    manager.snapshots.set('zai', {
      sourceId: 'zai',
      status: 'ok',
      items: [{ id: 'zai:default', windows: [{ id: '5h' }] }],
    });
    manager.snapshots.set('deepseek', {
      sourceId: 'deepseek',
      status: 'ok',
      items: [{ id: 'deepseek:default', windows: [{ id: 'balance' }] }],
    });
    manager.snapshots.set('magpie', {
      sourceId: 'magpie',
      status: 'ok',
      items: [
        { id: 'magpie:zcode:default', windows: [{ id: '5h' }] },
        { id: 'magpie:kimi:default', windows: [{ id: '5h' }] },
      ],
    });
    manager.snapshots.set('kimi', {
      sourceId: 'kimi',
      status: 'unconfigured',
      items: [],
    });

    // zai (item hidden), deepseek (all windows hidden), kimi (unconfigured) skipped; magpie kept (1 visible item)
    assert.deepEqual(manager.getActivePeriodicSourceIds(), ['magpie']);

    // Once all magpie items are also hidden, periodic targets become empty
    await store.update((draft) => {
      draft.hiddenItemIds = ['zai:default', 'magpie:zcode:default', 'magpie:kimi:default'];
    });
    assert.deepEqual(manager.getActivePeriodicSourceIds(), []);
    manager.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('settings page unifies copy, interval options, collapsible quota items, per-item refresh, alias button placement, and credential ref badges', () => {
  assert.deepEqual(
    INTERVAL_OPTIONS.map((o) => [o.value, o.label]),
    [
      ['0', '关闭'],
      ['1', '每 1 分钟'],
      ['5', '每 5 分钟'],
      ['15', '每 15 分钟'],
      ['60', '每 1 小时'],
      ['360', '每 6 小时'],
      ['1440', '每 1 天'],
    ],
  );
  assert.equal(normalizeIntervalOption(0), '0');
  assert.equal(normalizeIntervalOption(1), '1');
  assert.equal(normalizeIntervalOption(5), '5');
  assert.equal(normalizeIntervalOption(15), '15');
  assert.equal(normalizeIntervalOption(30), '15');
  assert.equal(normalizeIntervalOption(60), '60');
  assert.equal(normalizeIntervalOption(360), '360');
  assert.equal(normalizeIntervalOption(1440), '1440');

  const walk = (node, visitor) => {
    if (!node || typeof node !== 'object') return;
    visitor(node);
    for (const child of node.children || []) walk(child, visitor);
  };
  const textOf = (node) => {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (!node || typeof node !== 'object') return '';
    return (node.children || []).map(textOf).join('');
  };

  const refreshCalls = [];
  const configUpdates = [];
  const snap = {
    status: 'ready',
    saving: false,
    error: null,
    config: {
      placement: 'corner',
      displayMode: 'remaining',
      autoRefreshOnTurnEnd: true,
      refreshIntervalMinutes: 15,
      hiddenItemIds: ['magpie:hidden:default'],
      hiddenWindowKeys: [],
      itemOrder: ['zai:default', 'magpie:hidden:default', 'magpie:zcode:default'],
      itemAliases: {},
      providers: { zai: { enabled: true }, magpie: { enabled: true } },
    },
    sources: [
      {
        sourceId: 'zai',
        label: '智谱 GLM / Z.ai',
        status: 'ok',
        items: [
          {
            id: 'zai:default',
            groupLabel: '智谱 GLM / Z.ai',
            shortLabel: 'GLM',
            windows: [{ id: '5h', label: '5小时额度', remainingPercent: 80, usedPercent: 20 }],
          },
        ],
      },
      {
        sourceId: 'magpie',
        label: 'Magpie 网关',
        status: 'ok',
        items: [
          {
            id: 'magpie:hidden:default',
            groupLabel: 'HiddenCard',
            shortLabel: 'HiddenCard',
            windows: [{ id: '5h', label: '5小时额度', remainingPercent: 90, usedPercent: 10 }],
          },
          {
            id: 'magpie:zcode:default',
            groupLabel: 'ZCode',
            shortLabel: 'ZCode',
            windows: [{ id: '5h', label: '5小时额度', remainingPercent: 70, usedPercent: 30 }],
          },
        ],
      },
    ],
    providers: [
      {
        id: 'zai',
        label: '智谱 GLM / Z.ai',
        description: '智谱 Coding Plan',
        enabled: true,
        pluginCredentialRef: 'DSH_QUOTA_ZAI_KEY',
        credential: { configured: true, source: 'store', ref: 'ZAI_CODING_CN_API_KEY', isPluginManaged: false },
      },
      {
        id: 'magpie',
        label: 'Magpie 网关',
        description: 'Magpie 网关',
        enabled: true,
        hasBaseUrl: true,
        credential: { configured: true, source: 'store', ref: 'MAGPIE_GATEWAY_KEY', isPluginManaged: false },
      },
    ],
    refreshingIds: [],
  };

  const mockStore = {
    subscribe: () => () => {},
    getSnapshot: () => snap,
    load: async () => {},
    refresh: async (ids, force) => {
      refreshCalls.push({ ids, force });
    },
    updateConfig: async (patch) => {
      configUpdates.push(patch);
    },
    saveCredential: async () => {},
  };

  // Default state: showAllItems = false (state #0)
  const SettingsCollapsed = createSettingsPanelComponent(makeMockReact([false]), mockStore);
  const tree = SettingsCollapsed();

  // 1. Placement options match panels ('侧栏', '底栏', '浮窗', '隐藏')
  let placementOptions = [];
  let intervalOptions = [];
  let groupTitles = [];
  let topRefreshText = '';
  const allPills = [];
  const itemRows = [];
  walk(tree, (n) => {
    if (n.type === 'select' && n.props['aria-label'] === '显示位置') {
      placementOptions = (n.children || []).map(textOf);
    }
    if (n.type === 'select' && n.props['aria-label'] === '定时刷新') {
      intervalOptions = (n.children || []).map(textOf);
    }
    if (n.type === 'h3' && n.props.className === 'dsh-q-group-title') {
      groupTitles.push(textOf(n));
    }
    if (n.type === 'button' && n.props.className === 'dsh-q-btn dsh-q-btn-sm') {
      topRefreshText = textOf(n);
    }
    if (n.props?.className === 'dsh-q-pill') {
      allPills.push(textOf(n));
    }
    if (n.props?.className === 'dsh-q-item-row') {
      itemRows.push(n);
    }
  });

  assert.deepEqual(placementOptions, ['侧栏', '底栏', '浮窗', '隐藏']);
  assert.deepEqual(intervalOptions, ['关闭', '每 1 分钟', '每 5 分钟', '每 15 分钟', '每 1 小时', '每 6 小时', '每 1 天']);
  assert.deepEqual(groupTitles, ['常规', '额度项', '数据源']);
  assert.equal(topRefreshText, '刷新额度');

  // 2. Credential badges display variable names instead of masked secrets
  assert.ok(allPills.includes('DSH 凭据 · ZAI_CODING_CN_API_KEY'));
  assert.ok(allPills.includes('DSH 凭据 · MAGPIE_GATEWAY_KEY'));

  // 3. Collapsed quota items show only the 2 checked items (zai + zcode), hiding magpie:hidden:default
  const quotaItemRows = itemRows.slice(0, 2);
  assert.equal(textOf(tree).includes('已勾选 2 / 3 个额度项'), true);
  assert.equal(textOf(tree).includes('HiddenCard'), false);

  // 4. First quota item row: edit alias button sits in left name block; right actions have refresh + move up/down
  const firstRowFlex = quotaItemRows[0].children[0]; // .dsh-q-row
  const leftBlock = firstRowFlex.children[0];
  const rightBlock = firstRowFlex.children[1];
  const leftButtons = [];
  const rightButtons = [];
  walk(leftBlock, (n) => {
    if (n.type === 'button') leftButtons.push(n);
  });
  walk(rightBlock, (n) => {
    if (n.type === 'button') rightButtons.push(n);
  });
  assert.equal(leftButtons.length, 1);
  assert.equal(leftButtons[0].props.title, '编辑别名');
  assert.deepEqual(
    rightButtons.map((b) => b.props.title),
    ['刷新数据源：Z.ai', '上移', '下移'],
  );

  // Trigger per-item refresh & move down across hidden item
  rightButtons[0].props.onClick();
  assert.deepEqual(refreshCalls, [{ ids: ['zai'], force: true }]);
  rightButtons[2].props.onClick();
  // zai:default moves below magpie:zcode:default while hidden magpie:hidden:default keeps its slot
  assert.deepEqual(configUpdates, [{ itemOrder: ['magpie:hidden:default', 'magpie:zcode:default', 'zai:default'] }]);

  // 5. Expanded quota items (showAllItems = true) reveal HiddenCard
  const SettingsExpanded = createSettingsPanelComponent(makeMockReact([true]), mockStore);
  const expandedTree = SettingsExpanded();
  assert.equal(textOf(expandedTree).includes('HiddenCard'), true);
  assert.equal(textOf(expandedTree).includes('仅显示已勾选'), true);
});

test('DeepSeek account adapter exposes toggleable total/balance/bonus windows with exact decimals', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-dsacc-'));
  try {
    // 1. Exact decimal arithmetic & scientific notation formatting
    assert.equal(formatScaledCurrency(parseScaledDecimal('0E-16'), 'CNY'), '¥0.00');
    assert.equal(formatScaledCurrency(parseScaledDecimal('0.004'), 'CNY'), '<¥0.01');
    assert.equal(formatScaledCurrency(parseScaledDecimal('0.1') + parseScaledDecimal('0.2'), 'CNY'), '¥0.30');

    // 2. Single-currency account returns 总额 / 余额 / 赠金 windows
    const single = parseDeepSeekAccountBalance({
      status: 'ready',
      value: [{ currency: 'CNY', balance: '100.10' }],
      bonusWallets: [{ currency: 'CNY', balance: '9.90' }],
    });
    assert.deepEqual(
      single.map((w) => [w.id, w.label, w.text]),
      [
        ['total', '总额', '¥110.00'],
        ['balance', '余额', '¥100.10'],
        ['bonus', '赠金', '¥9.90'],
      ],
    );

    // 3. Multi-currency account prefixes currency clearly
    const multi = parseDeepSeekAccountBalance({
      status: 'ready',
      value: [{ currency: 'CNY', balance: '50' }],
      bonusWallets: [
        { currency: 'CNY', balance: '5' },
        { currency: 'USD', balance: '2.5' },
      ],
    });
    assert.deepEqual(
      multi.map((w) => [w.id, w.label, w.text]),
      [
        ['total', 'CNY 总额', '¥55.00'],
        ['balance', 'CNY 余额', '¥50.00'],
        ['bonus', 'CNY 赠金', '¥5.00'],
        ['total-usd', 'USD 总额', '$2.50'],
        ['balance-usd', 'USD 余额', '$0.00'],
        ['bonus-usd', 'USD 赠金', '$2.50'],
      ],
    );

    // 4. Individual window toggling via hiddenWindowKeys works cleanly
    const mockAccount = {
      async getState() {
        return { status: 'credential-stored' };
      },
      async getBalance(meta) {
        assert.ok(meta.version);
        return {
          status: 'ready',
          value: [{ currency: 'CNY', balance: '88.00' }],
          bonusWallets: [{ currency: 'CNY', balance: '12.00' }],
        };
      },
    };
    const ctx = createMockHostCtx({ dshHome: dir, deepseekAccount: mockAccount });
    const desc = await describeProviderCredential(ctx, 'deepseek-account');
    assert.equal(desc.configured, true);
    assert.equal(desc.source, 'dsh-account');
    assert.equal(describeCredentialBadge(desc), 'DSH 账号登录');

    const snap = await queryDeepSeekAccount(ctx);
    assert.equal(snap.status, 'ok');
    assert.equal(snap.items[0].windows.length, 3);

    const visibleOnlyTotalAndBonus = selectVisibleEntries({
      config: { hiddenWindowKeys: ['deepseek-account:default::balance'] },
      sources: [snap],
    });
    assert.deepEqual(
      visibleOnlyTotalAndBonus.items[0].item.windows.map((w) => [w.id, w.text]),
      [
        ['total', '¥100.00'],
        ['bonus', '¥12.00'],
      ],
    );

    // 5. Bottom bar renders text window tags (总额 / 赠金) when multiple or non-balance windows are visible
    const mockReact = {
      Fragment: Symbol('Fragment'),
      createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
      useSyncExternalStore: (_, getSnap) => getSnap(),
      useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
      useEffect: () => {},
      useLayoutEffect: () => {},
      useCallback: (fn) => fn,
      useRef: (v) => ({ current: v }),
    };
    const prevDoc = globalThis.document;
    globalThis.document = { body: {} };
    try {
      const Bar = createBottomBarComponent(mockReact, { createPortal: (n) => n }, {
        subscribe: () => () => {},
        getSnapshot: () => ({
          status: 'ready',
          config: { placement: 'bottom', displayMode: 'remaining', hiddenWindowKeys: ['deepseek-account:default::balance'] },
          sources: [snap],
          refreshingIds: [],
        }),
        load: async () => {},
        refresh: async () => {},
        updateConfig: async () => {},
        openSettings: () => {},
      });
      const tree = Bar();
      const collectText = (node) => {
        if (typeof node === 'string' || typeof node === 'number') return String(node);
        if (!node || typeof node !== 'object') return '';
        return (node.children || []).map(collectText).join(' ');
      };
      const barText = collectText(tree);
      assert.ok(barText.includes('总额'));
      assert.ok(barText.includes('¥100.00'));
      assert.ok(barText.includes('赠金'));
      assert.ok(barText.includes('¥12.00'));
      assert.equal(barText.includes('¥88.00'), false);
    } finally {
      globalThis.document = prevDoc;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('region-split providers (zai-cn/zai, kimi/moonshot-cn/moonshot, minimax-cn/minimax) coexist cleanly and migrate v1 config', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-split-'));
  try {
    // 1. Simultaneous CN + Global keys are independently detected and hit strictly their own endpoints
    const ctxBoth = createMockHostCtx({
      dshHome: dir,
      credentials: {
        ZAI_CODING_CN_API_KEY: 'cn-zai-key',
        ZAI_API_KEY: 'global-zai-key',
        MINIMAX_CN_API_KEY: 'cn-mm-key',
        MINIMAX_API_KEY: 'global-mm-key',
        KIMI_CODING_API_KEY: 'kimi-sub-key',
        MOONSHOT_API_KEY: 'moonshot-key',
      },
      loaderEntries: [
        { options: { config: { providers: { moonshotai: { apiKeyEnv: 'MOONSHOT_API_KEY' } } } } },
      ],
    });

    const detected = await detectAvailableProviders(ctxBoth);
    assert.ok(detected.includes('zai-cn'));
    assert.ok(detected.includes('zai'));
    assert.ok(detected.includes('minimax-cn'));
    assert.ok(detected.includes('minimax'));
    assert.ok(detected.includes('kimi'));
    // Ambiguous MOONSHOT_API_KEY respects loader config: only moonshot (global) detected, not moonshot-cn
    assert.ok(detected.includes('moonshot'));
    assert.equal(detected.includes('moonshot-cn'), false);

    const calledUrls = [];
    const mockFetch = async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes('bigmodel.cn') || String(url).includes('api.z.ai')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ data: { limits: [{ type: 'TOKENS_LIMIT', unit: 3, percentage: 10 }] } }),
        };
      }
      if (String(url).includes('minimaxi.com') || String(url).includes('minimax.io')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ model_remains: [{ current_interval_total_count: 100, current_interval_usage_count: 20 }] }),
        };
      }
      if (String(url).includes('moonshot.ai')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ data: { available_balance: 15.5 } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    };

    const rZaiGlobal = await queryProvider(ctxBoth, 'zai', {}, { fetchImpl: mockFetch });
    assert.equal(rZaiGlobal.status, 'ok');
    assert.ok(calledUrls.every((u) => u.includes('api.z.ai')));
    calledUrls.length = 0;

    const rZaiCn = await queryProvider(ctxBoth, 'zai-cn', {}, { fetchImpl: mockFetch });
    assert.equal(rZaiCn.status, 'ok');
    assert.ok(calledUrls.every((u) => u.includes('open.bigmodel.cn')));
    calledUrls.length = 0;

    const rMmCn = await queryProvider(ctxBoth, 'minimax-cn', {}, { fetchImpl: mockFetch });
    assert.equal(rMmCn.status, 'ok');
    assert.ok(calledUrls.every((u) => u.includes('minimaxi.com')));
    calledUrls.length = 0;

    const rMmGlobal = await queryProvider(ctxBoth, 'minimax', {}, { fetchImpl: mockFetch });
    assert.equal(rMmGlobal.status, 'ok');
    assert.ok(calledUrls.every((u) => u.includes('minimax.io')));
    calledUrls.length = 0;

    const rMoonGlobal = await queryProvider(ctxBoth, 'moonshot', {}, { fetchImpl: mockFetch });
    assert.equal(rMoonGlobal.status, 'ok');
    assert.equal(rMoonGlobal.items[0].windows[0].text, '$15.50');

    // 2. v1 -> v2 migration moves CN-key zai/minimax/moonshot users seamlessly and enables signed-in deepseek-account
    const migPath = join(dir, 'storages', 'v1-quota.json');
    mkdirSync(join(dir, 'storages'), { recursive: true });
    writeFileSync(
      migPath,
      JSON.stringify({
        version: 1,
        initialized: true,
        itemAliases: { 'zai:default': '我的智谱' },
        itemOrder: ['zai:default'],
        providers: { zai: { enabled: true }, kimi: { enabled: true } },
      }),
    );

    const migCtx = createMockHostCtx({
      dshHome: dir,
      credentials: { ZAI_CODING_CN_API_KEY: 'cn-only-key', MOONSHOT_API_KEY: 'ms-cn-key' },
      deepseekAccount: {
        async getState() {
          return { status: 'credential-stored' };
        },
        async getBalance() {
          return { status: 'ready', value: [{ currency: 'CNY', balance: '20' }], bonusWallets: [] };
        },
      },
    });
    const migStore = new QuotaConfigStore(migPath);
    const migMgr = new QuotaManager(migCtx, migStore, { fetchImpl: mockFetch });
    await migMgr.bootstrap();

    const migrated = migStore.getSnapshot();
    assert.equal(migrated.version, 2);
    assert.equal(migrated.providers['zai-cn']?.enabled, true);
    assert.equal(migrated.providers.zai?.enabled, false);
    assert.equal(migrated.itemAliases['zai-cn:default'], '我的智谱');
    assert.deepEqual(migrated.itemOrder, ['zai-cn:default']);
    assert.equal(migrated.providers['moonshot-cn']?.enabled, true);
    assert.equal(migrated.providers.kimi?.enabled, false);
    assert.equal(migrated.providers['deepseek-account']?.enabled, true);
    migMgr.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('built lib/index.js is a self-contained ESM bundle exporting the Cordis host plugin', async () => {
  const hostMod = await import('../lib/index.js');
  assert.equal(hostMod.name, 'dsh-quota');
  assert.ok(Array.isArray(hostMod.inject));
  assert.equal(typeof hostMod.apply, 'function');
  assert.equal(hostMod.default?.name, 'dsh-quota');
  assert.equal(typeof hostMod.default?.apply, 'function');
});

test('package metadata is ready for npm and DSH plugin manager display', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.name, '@paaa2stars/dsh-quota');
  assert.equal(pkg.repository.url, 'git+https://github.com/paaa2stars/dsh-quota.git');
  assert.equal(pkg.publishConfig.access, 'public');
  assert.equal(pkg.exports['./icon'], './icon.svg');
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json');
  assert.ok(pkg.files.includes('icon.svg'));
  assert.ok(pkg.files.includes('locale/'));
  assert.ok(pkg.files.includes('README.md'));
  assert.ok(pkg.files.includes('README.zh-CN.md'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-locale'));

  const readmeEn = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const readmeZh = readFileSync(new URL('../README.zh-CN.md', import.meta.url), 'utf8');
  assert.ok(readmeEn.includes('README.zh-CN.md'), 'English README should link to Chinese README');
  assert.ok(readmeEn.includes('Model quotas'), 'English README should describe Model quotas');
  assert.ok(readmeZh.includes('README.md'), 'Chinese README should link to English README');
  assert.ok(readmeZh.includes('模型额度'), 'Chinese README should describe 模型额度');

  const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8'));
  const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8'));
  assert.equal(en.meta.title, 'Model quotas');
  assert.equal(zh.meta.title, '模型额度');
  assert.ok(en.meta.description.length > 80);
  assert.ok(zh.meta.description.length > 80);

  const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');
  assert.ok(patch.includes("name: '@paaa2stars/dsh-quota'"));
  const icon = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8');
  assert.ok(icon.includes('width="36" height="36" viewBox="0 0 36 36"'));
});

test('uninstaller only removes legacy packages installed from local tarballs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-uninstall-'));
  try {
    const profileDir = join(dir, 'profiles', 'desktop');
    const localPluginsDir = join(profileDir, '.local-plugins');
    mkdirSync(localPluginsDir, { recursive: true });
    const profileManifest = join(profileDir, 'package.json');
    const logPath = join(dir, 'dsh-calls.log');
    const fakeDsh = join(dir, 'fake-dsh.sh');
    writeFileSync(fakeDsh, '#!/usr/bin/env bash\nprintf \'%s\\n\' "$*" >> "$DSH_TEST_LOG"\n');
    chmodSync(fakeDsh, 0o755);
    writeFileSync(profileManifest, JSON.stringify({ dependencies: { 'dsh-quota': '0.16.2' } }));

    const script = fileURLToPath(new URL('../scripts/uninstall.sh', import.meta.url));
    const runUninstall = () => spawnSync('bash', [script, '--profile', 'desktop'], {
      encoding: 'utf8',
      env: { ...process.env, DSH_HOME: dir, DSH_CMD: fakeDsh, DSH_TEST_LOG: logPath },
    });

    const registryResult = runUninstall();
    assert.equal(registryResult.status, 0, registryResult.stderr);
    assert.equal(
      readFileSync(logPath, 'utf8').trim(),
      'plugin --profile desktop remove @paaa2stars/dsh-quota',
      'an unrelated npm package named dsh-quota must not be removed',
    );

    writeFileSync(logPath, '');
    writeFileSync(profileManifest, JSON.stringify({
      dependencies: { 'dsh-quota': 'file:.local-plugins/dsh-quota-deadbeef.tgz' },
    }));
    writeFileSync(join(localPluginsDir, 'dsh-quota-deadbeef.tgz'), 'test fixture');
    const localResult = runUninstall();
    assert.equal(localResult.status, 0, localResult.stderr);
    assert.deepEqual(
      readFileSync(logPath, 'utf8').trim().split('\n'),
      [
        'plugin --profile desktop remove @paaa2stars/dsh-quota',
        'plugin --profile desktop remove dsh-quota',
      ],
      'the pre-rename local installation should still be migrated',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('built lib/client.js loads via window.__ModuleLoader__ and mounts all dsh-quota slots', () => {
  const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  let registered = null;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(entry) {
          registered = entry;
        },
      },
    },
    document: {
      baseURI: 'http://127.0.0.1:3080/',
      getElementById: () => null,
      createElement: () => ({ id: '', textContent: '', remove() {} }),
      head: { appendChild() {} },
    },
    fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }),
    URL,
  };
  vm.runInNewContext(code, sandbox);
  assert.ok(registered);
  assert.equal(registered.id, '@paaa2stars/dsh-quota');

  const plugin = registered.factory((id) => {
    if (id === 'react') return { createElement: () => null, Fragment: Symbol('Fragment') };
    if (id === 'react-dom') return { createPortal: (x) => x };
    throw new Error(`Unexpected require: ${id}`);
  });

  const slots = [];
  let activeLang = 'en-US';
  const localeSubscribers = new Set();
  const mockLocale = {
    getSnapshot: () => ({ active: activeLang }),
    subscribe: (fn) => {
      localeSubscribers.add(fn);
      return () => localeSubscribers.delete(fn);
    },
    register: () => () => {},
  };
  plugin.apply({
    effect(fn) {
      if (typeof fn === 'function') fn();
    },
    get(key) {
      return key === 'locale' ? mockLocale : undefined;
    },
    inject(deps, cb) {
      if (Array.isArray(deps) && deps.includes('locale')) {
        cb({ locale: mockLocale, effect() {} });
        return;
      }
      cb({
        slots: {
          inject(_, fn) {
            fn();
          },
          register(meta) {
            slots.push(meta);
            return () => {};
          },
        },
      });
    },
  });

  assert.ok(slots.some((s) => s.name === 'shell.overlay' && s.id === 'dsh-quota.corner'));
  assert.ok(slots.some((s) => s.name === 'sidebar.footer.action' && s.id === 'dsh-quota.sidebar'));
  assert.ok(slots.some((s) => s.name === 'shell.bottom' && s.id === 'dsh-quota.bar'));
  const settingsSlot = slots.find((s) => s.name === 'settings.section' && s.id === 'quota');
  assert.ok(settingsSlot);
  assert.ok(slots.some((s) => s.name === 'settings.section.icon' && s.id === 'quota'));
  assert.equal(settingsSlot.label(), 'Model quotas');
  activeLang = 'zh-CN';
  for (const fn of localeSubscribers) fn();
  assert.equal(settingsSlot.label(), '模型额度');
  activeLang = 'en';
  for (const fn of localeSubscribers) fn();
  assert.equal(settingsSlot.label(), 'Model quotas');
});

test('QuotaManager watches atomic agy-link pool.json replacements and broadcasts fresh quota immediately', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-watch-'));
  try {
    const agyDir = join(dir, 'agy-accounts');
    const poolPath = join(agyDir, 'pool.json');
    mkdirSync(agyDir, { recursive: true });
    const t0 = 1797360000000;
    const t1 = t0 + 5000;
    writeFileSync(
      poolPath,
      JSON.stringify({
        accounts: [
          {
            id: 'acc_1',
            enabled: true,
            quotas: { google: { remainingFraction: 0.9, updatedAt: t0 } },
          },
        ],
      }),
    );

    const ctx = createMockHostCtx({ dshHome: dir });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    const manager = new QuotaManager(ctx, store, { watchDebounceMs: 30 });
    const events = [];
    manager.subscribe((e) => events.push(e));
    manager.mount();
    await manager.bootstrap();

    assert.equal(ctx._listenerOpts.get('agent/status')?.global, true);
    assert.equal(manager.snapshots.get('agy-link').items[0].windows[0].remainingPercent, 90);
    events.length = 0;

    // Non-quota metadata update (same updatedAt & remainingFraction) must NOT trigger spurious SSE broadcast
    const tmpMeta = `${poolPath}.meta.tmp`;
    writeFileSync(
      tmpMeta,
      JSON.stringify({
        accounts: [
          {
            id: 'acc_1',
            enabled: true,
            lastUsedAt: t0 + 1000,
            quotas: { google: { remainingFraction: 0.9, updatedAt: t0 } },
          },
        ],
      }),
    );
    renameSync(tmpMeta, poolPath);
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(events.filter((e) => e.reason === 'pool-watch').length, 0);

    // Atomic replacement with updated quota must push SSE immediately
    const tmpFresh = `${poolPath}.fresh.tmp`;
    writeFileSync(
      tmpFresh,
      JSON.stringify({
        accounts: [
          {
            id: 'acc_1',
            enabled: true,
            quotas: { google: { remainingFraction: 0.72, updatedAt: t1 } },
          },
        ],
      }),
    );
    renameSync(tmpFresh, poolPath);

    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && !events.some((e) => e.reason === 'pool-watch')) {
      await new Promise((r) => setTimeout(r, 30));
    }

    const watchEvt = events.find((e) => e.type === 'updated' && e.sourceId === 'agy-link' && e.reason === 'pool-watch');
    assert.ok(watchEvt, 'expected pool-watch SSE update after atomic pool.json rename');
    assert.equal(watchEvt.snapshot.fetchedAt, t1);
    assert.equal(watchEvt.snapshot.items[0].windows[0].remainingPercent, 72);
    assert.equal(watchEvt.snapshot.needsClientTrigger, undefined);

    ctx.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuotaManager defers turn-end refreshes inside cooldown and reruns when a turn ends mid-flight', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-defer-'));
  try {
    let fetchCount = 0;
    let releaseSlowFetch = null;
    let holdNext = false;
    const mockFetch = async () => {
      fetchCount += 1;
      const callNum = fetchCount;
      if (holdNext) {
        holdNext = false;
        await new Promise((r) => {
          releaseSlowFetch = r;
        });
      }
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ data: { limits: [{ type: 'TOKENS_LIMIT', unit: 3, percentage: callNum * 10 }] } }),
      };
    };

    const ctx = createMockHostCtx({
      dshHome: dir,
      credentials: { ZAI_CODING_CN_API_KEY: 'test-zai-key' },
    });
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    const manager = new QuotaManager(ctx, store, {
      fetchImpl: mockFetch,
      turnSettleMs: 25,
      cooldownMs: 140,
    });
    manager.mount();
    await manager.bootstrap();
    assert.equal(fetchCount, 1);

    const fakeAgent = {
      id: 'sess-defer',
      session: { requestHeader: () => ({ config: { provider: 'zai-coding-cn', model: 'glm-5.4' } }) },
    };

    // Turn 1 triggers refresh #2 after turnSettleMs (~25ms)
    ctx.emit('agent/status', { agent: fakeAgent, status: 'running' });
    ctx.emit('agent/status', { agent: fakeAgent, status: 'idle' });
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(fetchCount, 2);

    // Turn 2 finishes INSIDE the 140ms cooldown window — must be deferred (not dropped!)
    ctx.emit('agent/status', { agent: fakeAgent, status: 'running' });
    ctx.emit('agent/status', { agent: fakeAgent, status: 'idle' });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(fetchCount, 2, 'should still respect cooldown before firing');

    await new Promise((r) => setTimeout(r, 140));
    assert.equal(fetchCount, 3, 'deferred turn-end refresh must fire once cooldown expires');

    // In-flight rerun: start a slow non-force refresh, then request a turn-end force refresh while in flight
    holdNext = true;
    const pPeriodic = manager.refreshOne('zai-cn', { force: false, reason: 'periodic' });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fetchCount, 4);
    assert.ok(releaseSlowFetch);

    // Turn-end arrives mid-flight -> queues trailing rerun
    manager.refreshOne('zai-cn', { force: true, reason: 'turn-end' }).catch(() => {});
    releaseSlowFetch();
    await pPeriodic;
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(fetchCount, 5, 'trailing force refresh must run immediately after in-flight non-force refresh');

    ctx.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('agy-link 401 client trigger carries unique id, is stripped from GET /state, deduplicated, and settles on fresh data', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-trigger-'));
  try {
    const agyDir = join(dir, 'agy-accounts');
    const poolPath = join(agyDir, 'pool.json');
    mkdirSync(agyDir, { recursive: true });
    const t0 = 1797360000000;
    const t1 = t0 + 6000;
    writeFileSync(
      poolPath,
      JSON.stringify({
        accounts: [
          {
            id: 'acc_1',
            enabled: true,
            quotas: { google: { remainingFraction: 0.8, updatedAt: t0 } },
          },
        ],
      }),
    );

    const ctx = createMockHostCtx({
      dshHome: dir,
      webServer: { getOrigin: () => 'http://127.0.0.1:3999' },
    });
    const fetch401 = async () => ({ ok: false, status: 401, text: async () => 'unauthorized' });

    // 1. Host queryAgyLink returns unique trigger IDs + baselineUpdatedAt on 401
    const snap1 = await queryAgyLink(ctx, { force: true, fetchImpl: fetch401 });
    const snap2 = await queryAgyLink(ctx, { force: true, fetchImpl: fetch401 });
    assert.ok(snap1.needsClientTrigger?.id);
    assert.ok(snap2.needsClientTrigger?.id);
    assert.notEqual(snap1.needsClientTrigger.id, snap2.needsClientTrigger.id);
    assert.equal(snap1.needsClientTrigger.baselineUpdatedAt, t0);

    // 2. GET /state strips needsClientTrigger while POST /refresh (force=true) keeps it
    const store = new QuotaConfigStore(join(dir, 'storages', 'quota.json'));
    await store.update((d) => {
      d.initialized = true;
      d.providers = { 'agy-link': { enabled: true } };
    });
    const manager = new QuotaManager(ctx, store, { fetchImpl: fetch401 });
    const handler = createApiHandler(ctx, manager, store);

    const rRefresh = await invokeApi(handler, 'POST', '/refresh', { sourceIds: ['agy-link'], force: true });
    assert.ok(rRefresh.json.sources[0].needsClientTrigger?.id);

    const rState = await invokeApi(handler, 'GET', '/state');
    assert.equal(rState.json.sources[0].needsClientTrigger, undefined);
    manager.dispose();

    // 3. Client store deduplicates by trigger.id, keeps refreshingIds pending, and clears on fallback/SSE fresh data
    const prevDoc = globalThis.document;
    const prevFetch = globalThis.fetch;
    const prevES = globalThis.EventSource;
    const triggerCalls = [];
    let pollCalls = 0;
    let sseQuotaHandler = null;

    globalThis.document = { baseURI: 'http://127.0.0.1:3999/' };
    globalThis.EventSource = class MockEventSource {
      addEventListener(name, fn) {
        if (name === 'quota') sseQuotaHandler = fn;
      }
      close() {}
    };
    globalThis.fetch = async (url, init) => {
      const sUrl = String(url);
      if (sUrl.includes('/plugins/agy-link/pool/refresh-quota')) {
        triggerCalls.push(sUrl);
        return { ok: true, status: 200, json: async () => ({ ok: true, pending: true }) };
      }
      if (sUrl.includes('dsh-quota/api/refresh')) {
        const body = JSON.parse(init.body || '{}');
        if (body.force === true) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              config: { providers: { 'agy-link': { enabled: true } } },
              sources: [snap1],
              providers: [],
              refreshingIds: [],
            }),
          };
        }
        pollCalls += 1;
        // 1st poll still sees stale t0; 2nd poll sees fresh t1 (simulating 4.7s agy usage)
        const updatedSnap =
          pollCalls >= 2
            ? {
                ...snap1,
                fetchedAt: t1,
                needsClientTrigger: undefined,
                items: [{ ...snap1.items[0], windows: [{ id: '5h', label: '5小时额度', remainingPercent: 65, usedPercent: 35 }] }],
              }
            : { ...snap1, needsClientTrigger: undefined };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            config: { providers: { 'agy-link': { enabled: true } } },
            sources: [updatedSnap],
            providers: [],
            refreshingIds: [],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };

    try {
      const clientStore = createQuotaClientStore(null, {
        clientPollScheduleMs: [25, 65, 120],
        clientPendingMaxMs: 500,
      });

      // Manual refresh delivers snap1 with trigger id; same id delivered via SSE must NOT double-trigger
      await clientStore.refresh(['agy-link'], true);
      sseQuotaHandler?.({
        data: JSON.stringify({
          type: 'updated',
          sourceId: 'agy-link',
          snapshot: snap1,
          refreshingIds: [],
        }),
      });

      assert.equal(triggerCalls.length, 1, 'same trigger.id across HTTP + SSE must trigger only once');
      assert.ok(clientStore.getSnapshot().refreshingIds.includes('agy-link'), 'stays refreshing until fresh pool.json arrives');

      // Wait for 2nd fallback poll to deliver t1
      await new Promise((r) => setTimeout(r, 110));
      assert.equal(clientStore.getSnapshot().sources[0].fetchedAt, t1);
      assert.equal(clientStore.getSnapshot().sources[0].items[0].windows[0].remainingPercent, 65);
      assert.equal(clientStore.getSnapshot().refreshingIds.includes('agy-link'), false);

      // A brand-new trigger id (e.g. next turn or manual refresh immediately after) is NOT blocked by 15s cooldown
      sseQuotaHandler?.({
        data: JSON.stringify({
          type: 'updated',
          sourceId: 'agy-link',
          snapshot: snap2,
          refreshingIds: [],
        }),
      });
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(triggerCalls.length, 2, 'new trigger.id must not be blocked by old 15s cooldown');

      clientStore.dispose();
    } finally {
      globalThis.document = prevDoc;
      globalThis.fetch = prevFetch;
      globalThis.EventSource = prevES;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('client store dedupes concurrent load(), resyncs once after SSE reconnect, and applies config broadcasts without refetching', async () => {
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevES = globalThis.EventSource;
  const stateCalls = [];
  const handlers = { ready: [], quota: [], errorSources: [] };
  let stateVersion = 1;
  const makeState = (version) => ({
    ok: true,
    config: {
      version: 2,
      initialized: true,
      placement: version === 1 ? 'corner' : 'sidebar',
      displayMode: 'remaining',
      autoRefreshOnTurnEnd: true,
      refreshIntervalMinutes: 15,
      hiddenItemIds: [],
      hiddenWindowKeys: [],
      itemOrder: [],
      itemAliases: {},
      providers: { deepseek: { enabled: true } },
    },
    sources: [
      {
        sourceId: 'deepseek',
        label: 'DeepSeek',
        status: 'ok',
        message: '',
        fetchedAt: version,
        items: [
          {
            id: 'deepseek:default',
            groupLabel: 'DeepSeek',
            shortLabel: 'DeepSeek',
            windows: [{ id: 'balance', label: '余额', text: `¥${version}.00` }],
          },
        ],
      },
    ],
    providers: [],
    refreshingIds: [],
  });

  globalThis.document = { baseURI: 'http://127.0.0.1:3999/' };
  globalThis.fetch = async (url) => {
    if (String(url).includes('dsh-quota/api/state')) {
      stateCalls.push(String(url));
      return { ok: true, status: 200, json: async () => makeState(stateVersion) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  globalThis.EventSource = class MockEventSource {
    constructor() {
      this.closed = false;
      this._onerror = null;
    }
    addEventListener(name, fn) {
      if (name === 'ready') handlers.ready.push(fn);
      if (name === 'quota') handlers.quota.push(fn);
    }
    set onerror(fn) {
       this._onerror = fn;
       handlers.errorSources.push(this);
    }
    get onerror() {
       return this._onerror;
    }
    close() {
      this.closed = true;
    }
  };

  try {
    const store = createQuotaClientStore(null, { sseReconnectDelayMs: 5 });

    // 1. The first `ready` of a fresh connection must not trigger an extra /state fetch
    assert.equal(handlers.ready.length, 1);
    handlers.ready[0]();
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(stateCalls.length, 0, 'initial ready must not refetch');

    // 2. Three widgets mounting at once share a single in-flight request
    const loads = await Promise.all([store.load(true), store.load(true), store.load(false)]);
    assert.ok(loads.every((s) => s === store.getSnapshot()));
    assert.equal(stateCalls.length, 1, 'concurrent load() calls must issue one request');

    // 3. A later load after the previous one settled does hit the network again
    await store.load(true);
    assert.equal(stateCalls.length, 2);

    // 4. Connection drops -> reconnect -> ready: resync exactly once
    const esCount = handlers.ready.length;
    assert.equal(handlers.errorSources.length, 1);
    handlers.errorSources[0].onerror();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(handlers.ready.length, esCount + 1, 'a new EventSource must be created after reconnect');
    stateVersion = 2;
    handlers.ready.at(-1)();
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(stateCalls.length, 3, 'reconnect must trigger exactly one resync');
    assert.equal(store.getSnapshot().sources[0].fetchedAt, 2);

    // 5. Config broadcast carries full state: applied directly, no extra /state
    handlers.quota.at(-1)({
      data: JSON.stringify({ type: 'config', ...makeState(3) }),
    });
    assert.equal(stateCalls.length, 3, 'config broadcast must not trigger a /state refetch');
    assert.equal(store.getSnapshot().config.placement, 'sidebar');
    assert.equal(store.getSnapshot().sources[0].fetchedAt, 3);

    store.dispose();
  } finally {
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    globalThis.EventSource = prevES;
  }
});

test('client keeps order entries for unloaded sources and surfaces stale items instead of hiding the error', () => {
  // 1. Reordering preserves IDs whose source is temporarily unavailable
  assert.deepEqual(
    mergeItemOrderPreservingMissing(['a', 'missing', 'b', 'gone'], ['b', 'a', 'new']),
    ['b', 'missing', 'a', 'gone', 'new'],
  );
  assert.deepEqual(mergeItemOrderPreservingMissing(undefined, ['a', 'b']), ['a', 'b']);
  assert.deepEqual(mergeItemOrderPreservingMissing(['x', 'y'], []), ['x', 'y']);

  // 2. A stale (failed-but-cached) source still renders its item entries, flagged for the UI
  const staleItem = { id: 'deepseek:default', groupLabel: 'DeepSeek', shortLabel: 'DeepSeek', windows: [] };
  const { items, statusEntries } = selectVisibleEntries({
    config: {
      hiddenItemIds: [],
      hiddenWindowKeys: [],
      itemOrder: [],
      itemAliases: {},
      providers: { deepseek: { enabled: true } },
    },
    sources: [
      {
        sourceId: 'deepseek',
        label: 'DeepSeek',
        status: 'error',
        message: 'socket hang up',
        stale: true,
        fetchedAt: 1,
        items: [staleItem],
      },
    ],
    refreshingIds: [],
  });
  assert.equal(items.length, 1, 'stale items must stay visible');
  assert.equal(items[0].isStale, true);
  assert.equal(items[0].sourceMessage, 'socket hang up');
  assert.equal(statusEntries.length, 0, 'stale source is rendered as an item, not a status-only chip');

  // 3. A failed source with nothing cached still degrades to a status entry
  const failed = selectVisibleEntries({
    config: { hiddenItemIds: [], hiddenWindowKeys: [], itemOrder: [], itemAliases: {} },
    sources: [
      {
        sourceId: 'deepseek',
        label: 'DeepSeek',
        status: 'error',
        message: 'HTTP 503',
        fetchedAt: 1,
        items: [],
      },
    ],
    refreshingIds: [],
  });
  assert.equal(failed.items.length, 0);
  assert.equal(failed.statusEntries.length, 1);
  assert.equal(failed.statusEntries[0].status, 'error');

  // 4. Quota card exposes the stale error instead of silently showing old numbers as fresh
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
  };
  const textOf = (node) => {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (!node || typeof node !== 'object') return '';
    return (node.children || []).map(textOf).join('');
  };
  const card = renderQuotaItemCard(fakeReact, {
    entry: {
      item: { ...staleItem, status: 'error' },
      sourceId: 'deepseek',
      sourceBadge: 'DeepSeek',
      sourceLabel: 'DeepSeek',
      showBadge: false,
      displayName: 'DeepSeek',
      isRefreshing: false,
      isStale: true,
      sourceMessage: 'socket hang up',
    },
    displayMode: 'remaining',
    nowMs: Date.now(),
  });
  const cardText = textOf(card);
  assert.ok(cardText.includes('刷新失败，显示上次数据'), cardText);
  assert.ok(cardText.includes('socket hang up'), cardText);
});

test('credentials reuse the sign-ins DSH stores for pi-ai providers; subscription-only sources ignore API keys', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-signin-'));
  const guarded = [
    'ANTHROPIC_OAUTH_TOKEN',
    'CLAUDE_CODE_OAUTH_TOKEN',
    'ANTHROPIC_API_KEY',
    'OPENAI_CODEX_API_KEY',
    'KIMI_API_KEY',
    'ZAI_CODING_CN_API_KEY',
    'COPILOT_GITHUB_TOKEN',
  ];
  const saved = Object.fromEntries(guarded.map((name) => [name, process.env[name]]));
  for (const name of guarded) delete process.env[name];
  try {
    const loaderEntries = [
      { options: { config: { providers: { anthropic: { apiKeyEnv: 'ANTHROPIC_API_KEY' } } } } },
    ];
    const ctx = createMockHostCtx({
      dshHome: dir,
      credentials: { ANTHROPIC_API_KEY: 'sk-ant-payg' },
      loaderEntries,
      records: {
        'llm-pi-ai:anthropic': {
          kind: 'grant',
          payload: { type: 'oauth', access: 'claude-access', refresh: 'claude-refresh', expires: 1 },
        },
        'llm-pi-ai:kimi-coding': {
          kind: 'grant',
          payload: { type: 'oauth', access: 'kimi-access', refresh: 'kimi-refresh', expires: 2 },
        },
        'llm-pi-ai:openai-codex': {
          kind: 'grant',
          payload: { type: 'oauth', access: 'codex-access', refresh: 'codex-refresh', expires: 3, accountId: 'acc-1' },
        },
        'llm-pi-ai:zai-coding-cn': { kind: 'api-key', key: 'zai-key' },
        'llm-pi-ai:github-copilot': {
          kind: 'grant',
          payload: { type: 'oauth', access: 'tid=short-lived', refresh: 'gho_github-token', expires: 4 },
        },
      },
    });

    // 1. An OAuth grant signs in the subscription sources
    const claude = await resolveProviderCredential(ctx, 'anthropic');
    assert.equal(claude.value, 'claude-access');
    assert.equal(claude.source, 'dsh-pi-ai');
    assert.equal(claude.ref, 'llm-pi-ai:anthropic');
    const codex = await resolveProviderCredential(ctx, 'codex');
    assert.equal(codex.value, 'codex-access');
    assert.equal(codex.accountId, 'acc-1');
    assert.equal((await resolveProviderCredential(ctx, 'kimi')).value, 'kimi-access');
    const copilot = await resolveProviderCredential(ctx, 'github-copilot');
    assert.equal(copilot.value, 'tid=short-lived');
    assert.equal(copilot.refreshToken, 'gho_github-token');

    // 2. An API key a pi-ai login stored serves the key-based sources
    const zai = await resolveProviderCredential(ctx, 'zai-cn');
    assert.equal(zai.value, 'zai-key');
    assert.equal(zai.ref, 'llm-pi-ai:zai-coding-cn');

    // 3. The UI learns where the credential came from, never what it is
    const claudeDesc = await describeProviderCredential(ctx, 'anthropic');
    assert.equal(claudeDesc.configured, true);
    assert.equal(claudeDesc.isPluginManaged, false);
    assert.equal('value' in claudeDesc, false);
    assert.equal(describeCredentialBadge(claudeDesc), 'DSH 登录');

    // 4. First-run discovery enables every source a sign-in unlocks
    const detected = await detectAvailableProviders(ctx);
    for (const id of ['anthropic', 'codex', 'kimi', 'zai-cn', 'github-copilot']) {
      assert.ok(detected.includes(id), `${id} should be detected`);
    }

    // 5. A Claude API key alone is pay-as-you-go: no subscription usage to show
    const keyOnly = createMockHostCtx({
      dshHome: dir,
      credentials: { ANTHROPIC_API_KEY: 'sk-ant-payg' },
      loaderEntries,
    });
    assert.equal(await resolveProviderCredential(keyOnly, 'anthropic'), null);
    assert.equal((await detectAvailableProviders(keyOnly)).includes('anthropic'), false);
  } finally {
    for (const name of guarded) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every DSH provider route maps to at most one quota source, and the addable ones with a quota API are covered', () => {
  const routeOwners = new Map();
  for (const meta of PROVIDER_CATALOG) {
    for (const route of meta.piAiProviderIds || []) {
      assert.equal(routeOwners.has(route), false, `route ${route} is claimed by two sources`);
      routeOwners.set(route, meta.id);
    }
    assert.ok(meta.label && meta.shortLabel && meta.description, `${meta.id} needs label, shortLabel and description`);
    if (meta.oauthOnly) assert.ok(Array.isArray(meta.piAiProviderIds), `${meta.id} names the routes it signs in`);
  }
  assert.deepEqual(
    [...routeOwners.keys()].sort(),
    [
      'anthropic',
      'deepseek',
      'github-copilot',
      'huggingface',
      'kimi-coding',
      'magpie',
      'minimax',
      'minimax-cn',
      'mistral',
      'moonshotai',
      'moonshotai-cn',
      'openai-codex',
      'opencode-go',
      'openrouter',
      'radius',
      'vercel-ai-gateway',
      'xiaomi',
      'xiaomi-token-plan-ams',
      'xiaomi-token-plan-cn',
      'xiaomi-token-plan-sgp',
      'zai',
      'zai-coding-cn',
    ],
  );
  // Client badge map and host catalog name the same sources with the same short names
  for (const meta of PROVIDER_CATALOG) {
    assert.equal(sourceBadgeOf(meta.id), meta.shortLabel, `badge of ${meta.id}`);
  }
});

test('new sources query their provider with the credential DSH already holds', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-q-platforms-'));
  const b64url = (payload) => Buffer.from(JSON.stringify(payload)).toString('base64url');
  const radiusKey = `piga.${b64url({ alg: 'none' })}.${b64url({ account_id: 'org_test' })}.sig`;
  try {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      const urlText = String(url);
      calls.push({ url: urlText, headers: init.headers || {} });
      if (urlText.includes('copilot_internal/user')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              quota_snapshots: { premium_interactions: { percent_remaining: 75, entitlement: 300, remaining: 225 } },
              quota_reset_date_utc: '2026-12-01T00:00:00.000Z',
            }),
        };
      }
      if (urlText.includes('ai-gateway.vercel.sh')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ balance: '95.50', token_pass: null, total_used: '4.50' }) };
      }
      if (urlText.includes('xiaomimimo.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ quota: { total_credits: 1000, used_credits: 250 }, period: { end_at: '2027-01-21 23:59:59' } }),
        };
      }
      if (urlText.includes('radius.pi.dev')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ balance: { available: 10.5 } }) };
      }
      if (urlText.includes('api.mistral.ai')) {
        return { ok: false, status: 401, text: async () => '{"message":"unauthorized"}' };
      }
      if (urlText.includes('opencode.ai')) {
        return {
          ok: false,
          status: 403,
          text: async () =>
            JSON.stringify({ type: 'error', error: { type: 'EntitlementError', message: 'OpenCode Go subscription required.' } }),
        };
      }
      return { ok: true, status: 200, text: async () => '{}' };
    };
    const ctx = createMockHostCtx({
      dshHome: dir,
      credentials: {
        AI_GATEWAY_API_KEY: 'vgk',
        XIAOMI_TOKEN_PLAN_SGP_API_KEY: 'tp-sgp',
        MISTRAL_API_KEY: 'mk',
        RADIUS_API_KEY: radiusKey,
        OPENCODE_API_KEY: 'ok',
      },
      records: {
        'llm-pi-ai:github-copilot': {
          kind: 'grant',
          payload: { type: 'oauth', access: 'tid=short-lived', refresh: 'gho_github-token', expires: 4 },
        },
      },
    });

    // GitHub Copilot: the quota endpoint wants the long-lived GitHub token, not Copilot's inference token
    const copilot = await queryProvider(ctx, 'github-copilot', {}, { fetchImpl });
    assert.equal(copilot.status, 'ok');
    assert.equal(copilot.items[0].windows[0].text, '75 / 300');
    assert.equal(copilot.items[0].windows[0].usedPercent, 25);
    assert.equal(calls.at(-1).url, 'https://api.github.com/copilot_internal/user');
    assert.equal(calls.at(-1).headers.Authorization, 'token gho_github-token');
    assert.equal(calls.at(-1).headers['User-Agent'], 'GitHubCopilotChat/0.26.7');

    // Vercel AI Gateway
    const vercel = await queryProvider(ctx, 'vercel-ai-gateway', {}, { fetchImpl });
    assert.equal(vercel.items[0].windows[0].text, '$95.50');
    assert.equal(calls.at(-1).url, 'https://ai-gateway.vercel.sh/v1/credits');
    assert.equal(calls.at(-1).headers.Authorization, 'Bearer vgk');

    // Xiaomi Token Plan: each region has its own host
    const xiaomiSgp = await queryProvider(ctx, 'xiaomi-plan-sgp', {}, { fetchImpl });
    assert.equal(xiaomiSgp.status, 'ok');
    assert.equal(calls.at(-1).url, 'https://token-plan-sgp.xiaomimimo.com/v1/platform/token_plan');
    assert.equal(xiaomiSgp.items[0].windows[0].usedPercent, 25);
    assert.equal(xiaomiSgp.items[0].windows[0].resetsAt, '2027-01-21T23:59:59.000Z');

    // Radius: the organization comes from the key itself
    const radius = await queryProvider(ctx, 'radius', {}, { fetchImpl });
    assert.equal(radius.items[0].windows[0].text, '$10.50');
    assert.equal(calls.at(-1).url, 'https://radius.pi.dev/v1/organizations/org_test/billing');
    const opaque = createMockHostCtx({ dshHome: dir, credentials: { RADIUS_API_KEY: 'opaque-key' } });
    const callsBefore = calls.length;
    const radiusUnknown = await queryProvider(opaque, 'radius', {}, { fetchImpl });
    assert.equal(radiusUnknown.status, 'error');
    assert.equal(radiusUnknown.message, '无法从密钥中识别 Radius 组织');
    assert.equal(calls.length, callsBefore, 'no request is sent without an organization');

    // Mistral authenticates with x-api-key and explains a rejected key
    const mistral = await queryProvider(ctx, 'mistral', {}, { fetchImpl });
    assert.equal(mistral.status, 'error');
    assert.equal(mistral.message, 'API Key 无效，或没有查看预算的权限');
    assert.equal(calls.at(-1).headers['x-api-key'], 'mk');
    assert.equal('Authorization' in calls.at(-1).headers, false);

    // OpenCode Go explains that the key has no Go subscription
    const opencode = await queryProvider(ctx, 'opencode-go', {}, { fetchImpl });
    assert.equal(opencode.status, 'error');
    assert.equal(opencode.message, '密钥无效，或该密钥没有 OpenCode Go 订阅');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('English UI renders every placement, settings page, provider, window, and host error with zero Chinese leakage', () => {
  const CJK = /[\u4e00-\u9fff]/;
  const collectStrings = (node, out = []) => {
    if (typeof node === 'string' || typeof node === 'number') {
      out.push(String(node));
      return out;
    }
    if (!node || typeof node !== 'object') return out;
    for (const attr of ['title', 'aria-label', 'placeholder']) {
      if (typeof node.props?.[attr] === 'string') out.push(node.props[attr]);
    }
    for (const child of node.children || []) collectStrings(child, out);
    return out;
  };
  const assertNoChinese = (node, context) => {
    const texts = collectStrings(node);
    const leaked = texts.filter((s) => CJK.test(s));
    assert.deepEqual(leaked, [], `${context} leaked Chinese strings: ${JSON.stringify(leaked)}`);
  };

  let activeLocale = 'en-US';
  const listeners = new Set();
  const detach = attachLocaleService({
    getSnapshot: () => ({ active: activeLocale }),
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    register: () => () => {},
  });
  const prevDoc = globalThis.document;
  globalThis.document = { body: {} };

  try {
    // 1. Every catalog provider has English label, shortLabel, and description without CJK
    for (const meta of PROVIDER_CATALOG) {
      const en = localizeProviderMeta(meta);
      assert.ok(en.label && !CJK.test(en.label), `provider ${meta.id} label: ${en.label}`);
      assert.ok(en.shortLabel && !CJK.test(en.shortLabel), `provider ${meta.id} shortLabel: ${en.shortLabel}`);
      assert.ok(en.description && !CJK.test(en.description), `provider ${meta.id} desc: ${en.description}`);
      assert.equal(sourceBadgeOf(meta.id), en.shortLabel);
    }

    // 2. Window labels, countdowns, relative time, credential badges, and host messages in English
    const nowMs = Date.parse('2026-12-23T10:00:00Z');
    const in2h = new Date(nowMs + 2 * 3600_000).toISOString();
    assert.equal(shortWindowTag({ id: '5h', label: '5小时额度' }), '5h');
    assert.equal(displayWindowLabel({ id: '5h', label: '5小时额度' }), '5-hour');
    assert.equal(displayWindowLabel({ id: '7d', label: '周额度' }), 'Weekly');
    assert.equal(displayWindowLabel({ id: 'monthly', label: '月额度' }), 'Monthly');
    assert.equal(displayWindowLabel({ id: 'total-usd', label: 'USD 总额' }), 'USD Total');
    assert.equal(displayWindowLabel({ id: 'balance', label: '余额' }), 'Balance');
    assert.equal(displayWindowLabel({ id: 'bonus', label: '赠金' }), 'Bonus');
    assert.equal(displayWindowLabel({ id: 'credits', label: '积分' }), 'Credits');
    assert.equal(displayWindowLabel({ id: 'premium', label: '高级请求' }), 'Premium requests');
    assert.equal(displayWindowLabel({ id: 'vibe-5h', label: 'Vibe 5小时额度' }), 'Vibe 5h');
    assert.equal(displayWindowLabel({ id: 'api-monthly', label: 'API 月额度' }), 'API Monthly');
    assert.equal(displayWindowLabel({ id: 'w1', label: '窗口 1' }), 'Window 1');
    assert.equal(formatResetLabel(in2h, nowMs), 'Resets in 2h');
    assert.equal(formatResetLabel(new Date(nowMs - 1000).toISOString(), nowMs), 'Resetting soon');
    assert.equal(formatRelativeTime(nowMs - 5000, nowMs), 'Just now');
    assert.equal(formatRelativeTime(nowMs - 5 * 60_000, nowMs), '5m ago');
    assert.equal(describeCredentialBadge({ configured: false, source: 'dsh-account-signed-out' }), 'Signed out');
    assert.equal(describeCredentialBadge({ configured: false }), 'Not configured');
    assert.equal(describeCredentialBadge({ configured: true, source: 'dsh-pi-ai' }), 'DSH sign-in');
    assert.equal(
      describeCredentialBadge({ configured: true, source: 'store', ref: 'ZAI_API_KEY', isPluginManaged: false }),
      'DSH · ZAI_API_KEY',
    );
    assert.equal(
      describeCredentialBadge({ configured: true, source: 'store', ref: 'DSH_QUOTA_ZAI_KEY', isPluginManaged: true }),
      'Custom · DSH_QUOTA_ZAI_KEY',
    );
    assert.equal(localizeHostMessage('请求超时'), 'Request timed out');
    assert.equal(localizeHostMessage('凭据认证失败 (HTTP 401)'), 'Credential authentication failed (HTTP 401)');
    assert.equal(localizeHostMessage('拒绝重定向 (HTTP 302)'), 'Redirect rejected (HTTP 302)');
    assert.equal(localizeHostMessage('未配置凭据 (MAGPIE_GATEWAY_KEY)'), 'Credential not configured (MAGPIE_GATEWAY_KEY)');
    assert.equal(localizeHostMessage('Antigravity 登录已过期，请重新登录'), 'Antigravity sign-in expired. Please sign in again.');

    // 3. Render every placement + settings page with rich Chinese host payload and assert zero CJK leakage
    const mockReactDOM = { createPortal: (node) => node };
    const makeStore = (placement, overrides = {}) => ({
      subscribe: () => () => {},
      getSnapshot: () => ({
        status: 'ready',
        saving: false,
        error: '网络请求失败',
        config: {
          placement,
          displayMode: 'remaining',
          showRatio: true,
          cornerCollapsed: false,
          sidebarCollapsed: false,
          autoRefreshOnTurnEnd: true,
          refreshIntervalMinutes: 15,
          hiddenItemIds: [],
          hiddenWindowKeys: [],
          itemOrder: [],
          itemAliases: {},
          providers: { 'agy-link': { enabled: true }, 'zai-cn': { enabled: true }, 'deepseek-account': { enabled: true } },
          ...overrides,
        },
        sources: [
          {
            sourceId: 'agy-link',
            label: 'Antigravity',
            status: 'ok',
            fetchedAt: nowMs - 10_000,
            items: [
              {
                id: 'agy-link:a1:google',
                provider: 'antigravity',
                groupLabel: 'Gemini (账号 1)',
                shortLabel: 'Gemini (账号 1)',
                status: 'error',
                message: 'Antigravity 登录已过期，请重新登录',
                windows: [{ id: '5h', label: '5小时额度', usedPercent: 25, remainingPercent: 75, resetsAt: in2h }],
              },
            ],
          },
          {
            sourceId: 'zai-cn',
            label: '智谱 GLM（国内）',
            status: 'error',
            stale: true,
            message: '请求超时',
            fetchedAt: nowMs - 120_000,
            items: [
              {
                id: 'zai-cn:default',
                provider: 'zai-cn',
                groupLabel: '智谱 GLM（国内）',
                shortLabel: '智谱 GLM',
                status: 'ok',
                windows: [
                  { id: '5h', label: '5小时额度', usedPercent: 10, remainingPercent: 90, text: '100 / 1000', resetsAt: in2h },
                  { id: 'balance', label: '余额', text: '无限', resetsAt: '' },
                ],
              },
            ],
          },
          {
            sourceId: 'deepseek-account',
            label: 'DeepSeek 账号',
            status: 'error',
            message: '请先在 DSH 中登录 DeepSeek 账号',
            fetchedAt: nowMs,
            items: [],
          },
        ],
        providers: PROVIDER_CATALOG.map((p) => ({
          ...p,
          enabled: p.id === 'agy-link' || p.id === 'zai-cn' || p.id === 'deepseek-account',
          baseUrl: '',
          credential: p.id === 'agy-link'
            ? { configured: true, source: 'local-pool', ref: '', isPluginManaged: false }
            : p.id === 'zai-cn'
              ? { configured: true, source: 'store', ref: 'DSH_QUOTA_ZAI_CN_KEY', isPluginManaged: true }
              : { configured: false, source: 'none', ref: '', isPluginManaged: false },
        })),
        refreshingIds: [],
      }),
      load: async () => {},
      refresh: async () => {},
      updateConfig: async () => {},
      saveCredential: async () => {},
      openSettings: () => {},
    });

    const CornerExpanded = createCornerWidgetComponent(makeMockReact(), makeStore('corner'));
    const cornerExpandedTree = CornerExpanded();
    assertNoChinese(cornerExpandedTree, 'Corner expanded');
    assert.ok(collectStrings(cornerExpandedTree).includes('Model quotas'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Remaining'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Used'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Sidebar'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Bottom'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Floating'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Gemini (Account 1)'));
    assert.ok(collectStrings(cornerExpandedTree).includes('Unlimited'));

    const CornerCollapsed = createCornerWidgetComponent(makeMockReact(), makeStore('corner', { cornerCollapsed: true }));
    assertNoChinese(CornerCollapsed(), 'Corner collapsed');

    const SidebarWide = createSidebarWidgetComponent(makeMockReact(), mockReactDOM, makeStore('sidebar'));
    assertNoChinese(SidebarWide({ wide: true }), 'Sidebar wide');

    const SidebarNarrow = createSidebarWidgetComponent(makeMockReact([nowMs, true]), mockReactDOM, makeStore('sidebar'));
    assertNoChinese(SidebarNarrow({ wide: false }), 'Sidebar narrow popover');

    const BottomBar = createBottomBarComponent(
      makeMockReact([nowMs, { key: 'zai-cn:default', anchorLeft: 20 }, true, { left: true, right: true }]),
      mockReactDOM,
      makeStore('bottom'),
    );
    assertNoChinese(BottomBar(), 'Bottom bar with detail popover & quick menu');

    // Settings page: showAllItems=true, showAllProviders=true, editingId='zai-cn', editingAliasId='zai-cn:default'
    const SettingsEn = createSettingsPanelComponent(
      makeMockReact([true, true, 'zai-cn', '', '', 'zai-cn:default', '', nowMs]),
      makeStore('corner'),
    );
    const settingsTree = SettingsEn();
    assertNoChinese(settingsTree, 'Settings page (all expanded + editing)');
    const settingsText = collectStrings(settingsTree);
    assert.ok(settingsText.includes('General'));
    assert.ok(settingsText.includes('Quota items'));
    assert.ok(settingsText.includes('Data sources'));
    assert.ok(settingsText.includes('Show usage values'));
    assert.ok(settingsText.includes('Refresh quotas'));
    assert.ok(settingsText.includes('Clear custom credential'));

    // 4. Switching DSH locale to zh-CN flips copy back to Chinese live
    activeLocale = 'zh-CN';
    for (const fn of listeners) fn();
    assert.equal(displayWindowLabel({ id: '5h', label: '5 hours' }), '5小时额度');
    assert.equal(formatResetLabel(in2h, nowMs), '2h 后重置');
    assert.ok(collectStrings(CornerExpanded()).includes('模型额度'));
  } finally {
    detach();
    setLocaleOverride(null);
    globalThis.document = prevDoc;
  }
});
