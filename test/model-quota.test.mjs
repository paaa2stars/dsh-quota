import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import vm from 'node:vm';

import { matchSourcesForModel } from '../src/shared/model-map.js';
import { formatResetCountdown, severityOfUsedPercent } from '../src/shared/format.js';
import { parseAgyPoolPayload } from '../src/host/providers/agy-link.js';
import { parseMagpieCards } from '../src/host/providers/magpie.js';
import {
  parseAnthropicUsageResponse,
  parseCodexUsageResponse,
  parseDeepSeekBalanceResponse,
  parseKimiUsageResponse,
  parseMiniMaxResponse,
  parseOpenRouterResponse,
  parseZaiResponse,
} from '../src/host/providers/coding-plans.js';
import { QuotaConfigStore } from '../src/host/store.js';
import { QuotaManager } from '../src/host/manager.js';
import { API_PREFIX, createApiHandler } from '../src/host/routes.js';
import { displayPct, healthLevelOfWindow, openModelQuotaSettings, shortWindowTag } from '../src/client/api.js';

function createMockHostCtx({ dshHome, credentials = {}, loaderEntries = [] } = {}) {
  const listeners = new Map();
  const disposers = [];
  const credMap = new Map(Object.entries(credentials));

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
      },
    ],
    [
      'loader',
      {
        entries: () => loaderEntries,
      },
    ],
  ]);

  return {
    logger: { debug() {}, info() {}, warn() {} },
    get(k) {
      return services.get(k);
    },
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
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

test('model-to-source mapper matches exact provider and proxied vendor prefixes', () => {
  const enabled = ['agy-link', 'magpie', 'zai', 'kimi', 'anthropic', 'deepseek'];

  assert.deepEqual(
    matchSourcesForModel({ provider: 'antigravity', model: 'gemini-4-neon' }, enabled),
    ['agy-link'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'magpie', model: 'zcode/GLM-5.4' }, enabled).sort(),
    ['magpie', 'zai'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'magpie', model: 'kimi/k3.1-pro' }, enabled).sort(),
    ['kimi', 'magpie'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'zai-coding-cn', model: 'glm-5.4' }, enabled),
    ['zai'],
  );
  assert.deepEqual(
    matchSourcesForModel({ provider: 'deepseek-api-key', model: 'deepseek-chat' }, enabled),
    ['deepseek'],
  );
  // Disabled sources are never returned
  assert.deepEqual(matchSourcesForModel({ provider: 'antigravity', model: 'gemini-4-neon' }, ['zai']), []);
});

test('countdown & severity formatting', () => {
  const base = Date.parse('2026-12-15T10:00:00Z');
  assert.equal(formatResetCountdown('2026-12-15T10:25:00Z', base), '25m 后重置');
  assert.equal(formatResetCountdown('2026-12-15T12:15:00Z', base), '2h 15m 后重置');
  assert.equal(formatResetCountdown('2026-12-17T13:00:00Z', base), '2d 3h 后重置');
  assert.equal(severityOfUsedPercent(50), 'ok');
  assert.equal(severityOfUsedPercent(75), 'warn');
  assert.equal(severityOfUsedPercent(90), 'danger');
});

test('provider response parsers normalize agy-link, magpie, and coding plans accurately', () => {
  // 1. agy-link pool.json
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
  assert.equal(magpie[0].windows.length, 3); // aside notice filtered out; 0/12000 windows still get 100% ring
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

  // 5. Anthropic, Codex, MiniMax, DeepSeek, OpenRouter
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
  assert.equal(ds[0].text, '¥12.34');

  const or = parseOpenRouterResponse({ data: { total_credits: 20, total_usage: 5 } });
  assert.equal(or[0].remainingPercent, 75);
});

test('QuotaManager automatically refreshes ONLY the used model quota after turn completion', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mq-mgr-'));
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
    const store = new QuotaConfigStore(join(dir, 'storages', 'model-quota.json'));
    const manager = new QuotaManager(ctx, store, {
      fetchImpl: mockFetch,
      turnSettleMs: 30,
      cooldownMs: 50,
    });

    const events = [];
    manager.subscribe((e) => events.push(e));
    manager.mount();
    await manager.bootstrap();

    // Both agy-link and zai should be auto-detected on first boot
    const enabled = manager.getEnabledSourceIds();
    assert.ok(enabled.includes('agy-link'));
    assert.ok(enabled.includes('zai'));

    fetchedUrls.length = 0;
    events.length = 0;

    // Simulate a session using Z.ai GLM-5.4 finishing its turn (running -> idle)
    const fakeAgent = {
      id: 'sess-glm',
      session: { requestHeader: () => ({ config: { provider: 'zai-coding-cn', model: 'glm-5.4' } }) },
      model: { current: () => ({ provider: 'zai-coding-cn', model: 'glm-5.4' }) },
    };
    ctx.emit('agent/status', { agent: fakeAgent, status: 'running' });
    ctx.emit('agent/status', { agent: fakeAgent, status: 'idle' });

    await new Promise((r) => setTimeout(r, 120));

    // Only zai should have been refreshed!
    assert.ok(fetchedUrls.some((u) => u.includes('bigmodel.cn')));
    assert.ok(events.some((e) => e.type === 'updated' && e.sourceId === 'zai' && e.reason === 'turn-end'));
    assert.ok(!events.some((e) => e.sourceId === 'agy-link' && e.reason === 'turn-end'));

    ctx.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('HTTP API supports state, config, credential save (no secret leak), and refresh', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mq-api-'));
  try {
    const ctx = createMockHostCtx({ dshHome: dir });
    const store = new QuotaConfigStore(join(dir, 'storages', 'model-quota.json'));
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
    // Secret must NEVER appear in API JSON response
    assert.equal(JSON.stringify(rCred.json).includes('sk-secret-value-123456'), false);
    const dsProv = rCred.json.providers.find((p) => p.id === 'deepseek');
    assert.equal(dsProv.enabled, true);
    assert.equal(dsProv.credential.configured, true);

    // Update display mode, placement, aliases, and fine-grained item/window filters
    const rCfg = await invokeApi(handler, 'POST', '/config', {
      placement: 'sidebar',
      displayMode: 'used',
      refreshIntervalMinutes: 30,
      hiddenItemIds: ['magpie:deepseek:default'],
      hiddenWindowKeys: ['agy-link:acc_1:google::7d'],
      itemOrder: ['agy-link:acc_1:google', 'deepseek:default'],
      itemAliases: { 'agy-link:acc_1:google': '我的 Gemini' },
    });
    assert.equal(rCfg.status, 200);
    assert.equal(rCfg.json.config.placement, 'sidebar');
    assert.equal(rCfg.json.config.displayMode, 'used');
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

test('shortWindowTag preserves full model names and openModelQuotaSettings uses entry.store', () => {
  assert.equal(shortWindowTag({ id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }), 'Claude Opus 5.5');
  assert.equal(shortWindowTag({ id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' }), 'Gemini 4 Carbon');
  assert.equal(shortWindowTag({ id: '5h', label: '5 hours' }), '5h');
  assert.equal(shortWindowTag({ id: '7d', label: '7 days' }), '周');
  assert.equal(shortWindowTag({ id: 'monthly', label: '月额度' }), '月');

  // Verify DSH SlotCore real shape: store is directly on entry.store (not entry.options.store)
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
  assert.equal(openModelQuotaSettings(null, fakeSlots), true);
  assert.equal(openedSection, 'model-quota');
});

test('client displayPct & healthLevelOfWindow derive ring percentage from ratio text fallback (e.g. 0 / 12000)', () => {
  // Even when a host snapshot omits usedPercent (e.g. ZCode 5h reset to 0 / 12000), client still renders 100% ring.
  const zcodeResetWin = { id: '5-hours', label: '5 hours', text: '0 / 12000', resetsAt: '' };
  assert.equal(displayPct(zcodeResetWin, 'remaining'), 100);
  assert.equal(displayPct(zcodeResetWin, 'used'), 0);
  assert.equal(healthLevelOfWindow(zcodeResetWin), 'high');

  const partialWin = { id: '5-hours', label: '5 hours', text: '9,600 / 12,000', resetsAt: '' };
  assert.equal(displayPct(partialWin, 'remaining'), 20);
  assert.equal(displayPct(partialWin, 'used'), 80);
  assert.equal(healthLevelOfWindow(partialWin), 'warn');

  // Non-ratio currency balance stays text-only
  const balanceWin = { id: 'balance', label: '余额', text: '¥18.50', resetsAt: '' };
  assert.equal(displayPct(balanceWin, 'remaining'), null);
  assert.equal(healthLevelOfWindow(balanceWin), 'neutral');
});

test('built lib/index.js is a self-contained ESM bundle exporting the Cordis host plugin', async () => {
  const hostMod = await import('../lib/index.js');
  assert.equal(hostMod.name, 'dsh-model-quota');
  assert.ok(Array.isArray(hostMod.inject));
  assert.equal(typeof hostMod.apply, 'function');
  assert.equal(hostMod.default?.name, 'dsh-model-quota');
  assert.equal(typeof hostMod.default?.apply, 'function');
});

test('built lib/client.js loads via window.__ModuleLoader__ and mounts shell.bottom & settings.models.footer', () => {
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
  assert.equal(registered.id, 'dsh-model-quota');

  const plugin = registered.factory((id) => {
    if (id === 'react') return { createElement: () => null, Fragment: Symbol('Fragment') };
    if (id === 'react-dom') return { createPortal: (x) => x };
    throw new Error(`Unexpected require: ${id}`);
  });

  const slots = [];
  plugin.apply({
    effect(fn) {
      if (typeof fn === 'function') fn();
    },
    inject(deps, cb) {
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

  assert.ok(slots.some((s) => s.name === 'shell.overlay' && s.id === 'dsh-model-quota.corner'));
  assert.ok(slots.some((s) => s.name === 'sidebar.footer.action' && s.id === 'dsh-model-quota.sidebar'));
  assert.ok(slots.some((s) => s.name === 'shell.bottom' && s.id === 'dsh-model-quota.bar'));
  assert.ok(slots.some((s) => s.name === 'settings.section' && s.id === 'model-quota'));
  assert.ok(slots.some((s) => s.name === 'settings.section.icon' && s.id === 'model-quota'));
});
