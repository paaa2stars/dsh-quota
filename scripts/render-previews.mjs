#!/usr/bin/env node
/**
 * Automated, privacy-free UI preview generator for `dsh-quota`.
 *
 * Renders the ACTUAL client components from `src/client/` inside headless Chrome
 * using 100% synthetic demo data (no real accounts, keys, or local paths),
 * so README previews stay in sync with future UI changes automatically.
 *
 * Usage:
 *   node scripts/render-previews.mjs
 *   CHROME_BIN=/path/to/chrome node scripts/render-previews.mjs
 *
 * Outputs (2x Retina PNGs):
 *   - assets/preview-panels-en.png
 *   - assets/preview-panels-zh.png
 *   - assets/preview-settings-en.png
 *   - assets/preview-settings-zh.png
 */

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ASSETS_DIR = join(ROOT, 'assets');

function findChrome() {
  if (process.env.CHROME_BIN && existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  throw new Error('Chrome/Chromium not found. Set CHROME_BIN to your browser binary path.');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function renderHarnessHtml() {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    :root {
      --dsw-alias-bg-base: #f6f7f9;
      --dsw-alias-bg-layer-1: #ffffff;
      --dsw-alias-bg-module-platform: #ffffff;
      --dsw-alias-settings-card-fill: #ffffff;
      --dsw-alias-settings-card-stroke: rgba(15, 23, 42, 0.10);
      --dsw-alias-border-l1: rgba(15, 23, 42, 0.10);
      --dsw-alias-border-l2: rgba(15, 23, 42, 0.11);
      --dsw-alias-border-l3: rgba(15, 23, 42, 0.10);
      --dsw-alias-label-primary: #111827;
      --dsw-alias-label-secondary: #6b7280;
      --dsw-alias-label-tertiary: #9ca3af;
      --dsw-alias-interactive-bg-hover: rgba(15, 23, 42, 0.055);
      --dsw-alias-interactive-bg-hover-solid: rgba(15, 23, 42, 0.10);
      --dsw-alias-button-primary-fill: #2563eb;
      --dsw-alias-button-primary-hover: #1d4ed8;
      --dsw-alias-label-primary-foreground: #ffffff;
      --dsw-alias-state-error-primary: #dc2626;
      --dsw-focus-ring-color: #3b82f6;
      --dsw-radius-sm: 6px;
      --dsw-radius-md: 8px;
      --dsw-radius-lg: 10px;
      --dsw-radius-xl: 14px;
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #eef1f6;
      color: var(--dsw-alias-label-primary);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", "Segoe UI", sans-serif;
      font-size: 14px;
      -webkit-font-smoothing: antialiased;
    }

    .stage {
      padding: 20px;
      min-height: 100vh;
      display: flex;
      align-items: flex-start;
      justify-content: center;
    }

    .traffic-lights {
      display: flex;
      gap: 7px;
      padding: 2px 6px 14px;
    }
    .dot { width: 11px; height: 11px; border-radius: 999px; }
    .dot.red { background: #ff5f57; }
    .dot.yellow { background: #febc2e; }
    .dot.green { background: #28c840; }

    /* ── Panels Showcase (Sidebar + Floating + Bottom Bar in one DSH window) ── */
    .app-shell {
      width: 1120px;
      height: 600px;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid rgba(15, 23, 42, 0.10);
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.12);
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .app-body {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 288px 1fr;
    }

    .app-sidebar {
      background: #f1f3f7;
      border-right: 0.5px solid rgba(15, 23, 42, 0.08);
      padding: 14px 10px 8px;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    .sidebar-section {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: #6b7280;
      padding: 4px 10px 6px;
    }

    .ws-item {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 32px;
      padding: 0 10px;
      border-radius: 8px;
      font-size: 13px;
      color: #374151;
      margin-bottom: 2px;
    }
    .ws-item.active {
      background: rgba(15, 23, 42, 0.07);
      color: #111827;
      font-weight: 500;
    }

    .sidebar-spacer { flex: 1; }

    .sidebar-slot-wrap {
      margin-top: 8px;
    }

    .sidebar-slot-wrap .dsh-q-sb-card {
      background: #ffffff;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
    }

    .app-main {
      position: relative;
      background: #fafbfc;
      padding: 24px 28px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }

    .chat-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 14px;
      border-bottom: 0.5px solid rgba(15, 23, 42, 0.08);
    }
    .chat-title {
      font-size: 14px;
      font-weight: 600;
      color: #111827;
    }
    .chat-model-pill {
      font-size: 11.5px;
      color: #4b5563;
      background: rgba(15, 23, 42, 0.05);
      padding: 4px 10px;
      border-radius: 999px;
    }

    .chat-thread {
      flex: 1;
      padding: 18px 0;
      display: flex;
      flex-direction: column;
      gap: 14px;
      max-width: 420px;
    }
    .bubble-user {
      align-self: flex-start;
      background: #eff6ff;
      border: 1px solid rgba(37, 99, 235, 0.14);
      color: #1e3a8a;
      padding: 9px 13px;
      border-radius: 12px;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .bubble-ai {
      background: #ffffff;
      border: 1px solid rgba(15, 23, 42, 0.08);
      color: #374151;
      padding: 11px 14px;
      border-radius: 12px;
      font-size: 12.5px;
      line-height: 1.55;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
    }
    .bubble-ai code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      background: rgba(15, 23, 42, 0.05);
      padding: 1px 5px;
      border-radius: 4px;
    }

    .placement-badge {
      display: inline-flex;
      align-self: flex-start;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      font-weight: 600;
      color: #2563eb;
      background: rgba(37, 99, 235, 0.09);
      padding: 3px 8px;
      border-radius: 999px;
      margin-bottom: 6px;
    }

    /* Anchor CornerQuotaWidget inside the main workspace instead of viewport fixed */
    .corner-slot-wrap {
      position: absolute;
      right: 18px;
      bottom: 18px;
      z-index: 10;
    }
    .corner-slot-wrap .dsh-q-corner-wrap {
      position: static;
    }
    .corner-slot-wrap .dsh-q-corner-card {
      width: 356px;
      max-height: 470px;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.14), 0 0 0 0.5px rgba(15, 23, 42, 0.06);
    }

    .app-bottom-bar {
      background: #f8f9fb;
    }

    /* ── Settings Window Showcase ── */
    .settings-shell {
      width: 1120px;
      background: var(--dsw-alias-bg-base);
      border-radius: 16px;
      border: 1px solid rgba(15, 23, 42, 0.10);
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.12);
      overflow: hidden;
      display: grid;
      grid-template-columns: 204px 1fr;
    }

    .settings-nav {
      background: #f1f3f7;
      border-right: 0.5px solid rgba(15, 23, 42, 0.08);
      padding: 16px 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 9px;
      height: 34px;
      padding: 0 10px;
      border-radius: 9px;
      font-size: 13px;
      color: #4b5563;
      border: none;
      background: transparent;
      text-align: left;
      width: 100%;
    }
    .nav-item.active {
      background: #ffffff;
      color: #111827;
      font-weight: 500;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
    }

    .settings-main {
      padding: 22px 30px 26px;
      min-width: 0;
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module">
    import { ensureStyles } from '/src/client/styles.js';
    import { attachLocaleService, t } from '/src/client/i18n.js';
    import { QuotaNavIcon } from '/src/client/rings.js';
    import {
      createBottomBarComponent,
      createCornerWidgetComponent,
      createSidebarWidgetComponent,
    } from '/src/client/quota-views.js';
    import { createSettingsPanelComponent } from '/src/client/settings-panel.js';
    import { PROVIDER_CATALOG } from '/src/shared/format.js';

    // Minimal zero-dependency React-compatible DOM renderer supporting hooks & SVG attributes.
    function createMiniReact() {
      const Fragment = Symbol('Fragment');
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const SVG_TAGS = new Set(['svg', 'circle', 'path', 'rect', 'line', 'polyline', 'polygon', 'g', 'text', 'title']);
      const SVG_CAMEL_ATTRS = new Set(['viewBox', 'preserveAspectRatio', 'textLength']);

      const instances = new Map();
      const pendingLayout = [];
      const pendingPassive = [];
      let active = null;
      let rootContainer = null;
      let rootVNode = null;
      let scheduled = false;

      const depsChanged = (a, b) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
      const nextSlot = () => {
        active.slots[active.cursor] ??= {};
        return active.slots[active.cursor++];
      };

      const scheduleRender = () => {
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(() => {
          scheduled = false;
          renderRoot();
        });
      };

      const React = {
        Fragment,
        createElement(type, props, ...children) {
          return { type, props: { ...(props || {}), children } };
        },
        useState(init) {
          const s = nextSlot();
          if (!('value' in s)) s.value = typeof init === 'function' ? init() : init;
          return [
            s.value,
            (next) => {
              const val = typeof next === 'function' ? next(s.value) : next;
              if (!Object.is(val, s.value)) {
                s.value = val;
                scheduleRender();
              }
            },
          ];
        },
        useRef(init) {
          const s = nextSlot();
          if (!('current' in s)) s.current = init;
          return s;
        },
        useCallback(fn) { return fn; },
        useMemo(fn, deps) {
          const s = nextSlot();
          if (depsChanged(s.deps, deps)) {
            s.deps = deps;
            s.value = fn();
          }
          return s.value;
        },
        useLayoutEffect(fn, deps) {
          const s = nextSlot();
          if (depsChanged(s.deps, deps)) {
            s.deps = deps;
            pendingLayout.push({ slot: s, fn });
          }
        },
        useEffect(fn, deps) {
          const s = nextSlot();
          if (depsChanged(s.deps, deps)) {
            s.deps = deps;
            pendingPassive.push({ slot: s, fn });
          }
        },
        useSyncExternalStore(subscribe, getSnapshot) {
          const s = nextSlot();
          if (!s.subscribed) {
            s.subscribed = true;
            subscribe(() => scheduleRender());
          }
          return getSnapshot();
        },
      };

      function toSvgAttr(key) {
        if (SVG_CAMEL_ATTRS.has(key)) return key;
        return key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      }

      function buildDom(node, path, inSvg = false) {
        if (node === null || node === undefined || typeof node === 'boolean') return [];
        if (Array.isArray(node)) {
          const out = [];
          node.forEach((child, i) => out.push(...buildDom(child, path + '.' + i, inSvg)));
          return out;
        }
        if (typeof node !== 'object') {
          return [document.createTextNode(String(node))];
        }
        const { type, props } = node;
        if (type === Fragment) {
          return buildDom(props.children, path + 'f', inSvg);
        }
        if (typeof type === 'function') {
          let inst = instances.get(path);
          if (!inst) {
            inst = { slots: [] };
            instances.set(path, inst);
          }
          const prev = active;
          active = inst;
          inst.cursor = 0;
          const rendered = type(props);
          active = prev;
          return buildDom(rendered, path + '>', inSvg);
        }

        const isSvg = inSvg || SVG_TAGS.has(type);
        const el = isSvg ? document.createElementNS(SVG_NS, type) : document.createElement(type);
        let deferredValue;

        for (const [k, v] of Object.entries(props || {})) {
          if (k === 'children' || k === 'key' || v === undefined || v === null) continue;
          if (k === 'ref') {
            if (typeof v === 'function') v(el);
            else if (v && typeof v === 'object') v.current = el;
          } else if (k === 'className') {
            if (isSvg) el.setAttribute('class', v);
            else el.className = v;
          } else if (k === 'style' && typeof v === 'object') {
            for (const [sk, sv] of Object.entries(v)) {
              if (sv === undefined || sv === null) continue;
              if (sk.startsWith('--')) el.style.setProperty(sk, String(sv));
              else el.style[sk] = sv;
            }
          } else if (/^on[A-Z]/.test(k) && typeof v === 'function') {
            el.addEventListener(k.slice(2).toLowerCase(), v);
          } else if (k === 'value' && type === 'select') {
            deferredValue = v;
          } else if (k === 'checked' && type === 'input') {
            el.checked = Boolean(v);
            if (v) el.setAttribute('checked', '');
          } else if (k === 'disabled') {
            if (v) el.disabled = true;
          } else if (k.startsWith('aria-') || k.startsWith('data-')) {
            el.setAttribute(k, String(v));
          } else if (typeof v === 'boolean') {
            if (v) el.setAttribute(isSvg ? toSvgAttr(k) : k, '');
          } else {
            el.setAttribute(isSvg ? toSvgAttr(k) : k, String(v));
          }
        }

        for (const child of buildDom(props.children, path + '/', isSvg)) {
          el.appendChild(child);
        }
        if (deferredValue !== undefined) {
          el.value = deferredValue;
        }
        return [el];
      }

      function renderRoot() {
        pendingLayout.length = 0;
        pendingPassive.length = 0;
        const nodes = buildDom(rootVNode, 'r', false);
        rootContainer.replaceChildren(...nodes);
        for (const item of [...pendingLayout].reverse()) {
          item.slot.cleanup?.();
          item.slot.cleanup = item.fn();
        }
        for (const item of [...pendingPassive].reverse()) {
          item.slot.cleanup?.();
          item.slot.cleanup = item.fn();
        }
      }

      return {
        React,
        ReactDOM: { createPortal: (vnode) => vnode },
        mount(container, vnode) {
          rootContainer = container;
          rootVNode = vnode;
          renderRoot();
        },
      };
    }

    const params = new URLSearchParams(location.search);
    const view = params.get('view') || 'panels';
    const lang = params.get('lang') || 'en';
    const isZh = lang.startsWith('zh');

    ensureStyles();
    attachLocaleService({
      getSnapshot: () => ({ active: lang }),
      subscribe: () => () => {},
      register: () => () => {},
    });

    const now = Date.now();
    const inMs = (minutes) => new Date(now + minutes * 60_000).toISOString();

    // 100% synthetic demo quota snapshots & provider metadata (zero private data).
    const demoSources = [
      {
        sourceId: 'anthropic',
        label: 'Claude Pro / Max',
        status: 'ok',
        fetchedAt: now - 12_000,
        items: [
          {
            id: 'anthropic:default',
            provider: 'anthropic',
            groupLabel: 'Claude Pro / Max',
            shortLabel: 'Claude',
            status: 'ok',
            windows: [
              { id: '5h', label: '5小时额度', usedPercent: 18, remainingPercent: 82, resetsAt: inMs(135) },
              { id: '7d', label: '周额度', usedPercent: 42, remainingPercent: 58, resetsAt: inMs(4 * 24 * 60 + 180) },
            ],
          },
        ],
      },
      {
        sourceId: 'codex',
        label: 'Codex / ChatGPT',
        status: 'ok',
        fetchedAt: now - 12_000,
        items: [
          {
            id: 'codex:default',
            provider: 'codex',
            groupLabel: 'Codex / ChatGPT',
            shortLabel: 'Codex',
            status: 'ok',
            windows: [
              { id: '5h', label: '5小时额度', usedPercent: 76, remainingPercent: 24, resetsAt: inMs(48) },
              { id: '7d', label: '周额度', usedPercent: 35, remainingPercent: 65, resetsAt: inMs(2 * 24 * 60 + 360) },
            ],
          },
        ],
      },
      {
        sourceId: 'github-copilot',
        label: 'GitHub Copilot',
        status: 'ok',
        fetchedAt: now - 12_000,
        items: [
          {
            id: 'github-copilot:default',
            provider: 'github-copilot',
            groupLabel: 'GitHub Copilot',
            shortLabel: 'Copilot',
            status: 'ok',
            windows: [
              { id: 'premium', label: '高级请求', usedPercent: 89, remainingPercent: 11, text: '267 / 300', resetsAt: inMs(8 * 24 * 60) },
            ],
          },
        ],
      },
      {
        sourceId: 'deepseek',
        label: 'DeepSeek API',
        status: 'ok',
        fetchedAt: now - 12_000,
        items: [
          {
            id: 'deepseek:default',
            provider: 'deepseek',
            groupLabel: 'DeepSeek API',
            shortLabel: 'DeepSeek API',
            status: 'ok',
            windows: [
              { id: 'total', label: '总额', text: '$28.40', resetsAt: '' },
              { id: 'balance', label: '余额', text: '$24.00', resetsAt: '' },
              { id: 'bonus', label: '赠金', text: '$4.40', resetsAt: '' },
            ],
          },
        ],
      },
      {
        sourceId: 'openrouter',
        label: 'OpenRouter',
        status: 'ok',
        fetchedAt: now - 12_000,
        items: [
          {
            id: 'openrouter:default',
            provider: 'openrouter',
            groupLabel: 'OpenRouter',
            shortLabel: 'OpenRouter',
            status: 'ok',
            windows: [
              { id: 'credits', label: '积分', usedPercent: 22, remainingPercent: 78, text: '$39.00 / $50.00', resetsAt: '' },
            ],
          },
        ],
      },
    ];

    const enabledIds = new Set(['anthropic', 'codex', 'github-copilot', 'deepseek', 'openrouter']);
    const demoCreds = {
      anthropic: { configured: true, source: 'dsh-pi-ai', ref: 'llm-pi-ai:anthropic', isPluginManaged: false },
      codex: { configured: true, source: 'dsh-pi-ai', ref: 'llm-pi-ai:openai-codex', isPluginManaged: false },
      'github-copilot': { configured: true, source: 'dsh-pi-ai', ref: 'llm-pi-ai:github-copilot', isPluginManaged: false },
      deepseek: { configured: true, source: 'store', ref: 'DEEPSEEK_API_KEY', isPluginManaged: false },
      openrouter: { configured: true, source: 'store', ref: 'DSH_QUOTA_OPENROUTER_KEY', isPluginManaged: true },
    };

    const demoProviders = PROVIDER_CATALOG.map((meta) => ({
      ...meta,
      enabled: enabledIds.has(meta.id),
      baseUrl: '',
      credential: demoCreds[meta.id] || { configured: false, source: 'none', ref: '', isPluginManaged: false },
    }));

    function makeStore({ placement, showRatio = true, sources = demoSources, hiddenWindowKeys = [] }) {
      const snap = {
        status: 'ready',
        saving: false,
        error: null,
        config: {
          version: 2,
          initialized: true,
          placement,
          cornerCollapsed: false,
          sidebarCollapsed: false,
          displayMode: 'remaining',
          showRatio,
          autoRefreshOnTurnEnd: true,
          refreshIntervalMinutes: 15,
          hiddenItemIds: [],
          hiddenWindowKeys,
          itemOrder: sources.flatMap((s) => s.items.map((i) => i.id)),
          itemAliases: {},
          providers: Object.fromEntries(demoProviders.map((p) => [p.id, { enabled: p.enabled }])),
        },
        sources,
        providers: demoProviders,
        refreshingIds: [],
      };
      return {
        subscribe: () => () => {},
        getSnapshot: () => snap,
        load: async () => snap,
        refresh: async () => {},
        updateConfig: async () => {},
        saveCredential: async () => {},
        openSettings: () => {},
      };
    }

    const { React, ReactDOM, mount } = createMiniReact();
    const h = React.createElement;

    if (view === 'settings') {
      const iconSliders = h(
        'svg',
        { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' },
        h('line', { x1: 2.5, y1: 4.5, x2: 13.5, y2: 4.5 }),
        h('line', { x1: 2.5, y1: 11.5, x2: 13.5, y2: 11.5 }),
        h('circle', { cx: 6, cy: 4.5, r: 1.6, fill: '#f1f3f7' }),
        h('circle', { cx: 10.5, cy: 11.5, r: 1.6, fill: '#f1f3f7' }),
      );
      const iconCube = h(
        'svg',
        { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' },
        h('path', { d: 'M8 2.2L13 5v6l-5 2.8L3 11V5l5-2.8z' }),
        h('path', { d: 'M8 8v5.8M8 8l5-3M8 8L3 5' }),
      );
      const iconPlug = h(
        'svg',
        { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' },
        h('path', { d: 'M6 2.5v3M10 2.5v3M4.5 5.5h7v2.2a3.5 3.5 0 01-7 0V5.5zM8 11.2v2.3' }),
      );

      const settingsEnabledIds = new Set(['anthropic', 'deepseek', 'openrouter']);
      const settingsProviders = PROVIDER_CATALOG.map((meta) => ({
        ...meta,
        enabled: settingsEnabledIds.has(meta.id),
        baseUrl: '',
        credential: demoCreds[meta.id] || { configured: false, source: 'none', ref: '', isPluginManaged: false },
      }));
      const settingsBaseStore = makeStore({
        placement: 'corner',
        showRatio: true,
        sources: [demoSources[0], demoSources[2], demoSources[3]],
        hiddenWindowKeys: ['deepseek:default::bonus'],
      });
      const settingsSnap = {
        ...settingsBaseStore.getSnapshot(),
        providers: settingsProviders,
        config: {
          ...settingsBaseStore.getSnapshot().config,
          providers: Object.fromEntries(settingsProviders.map((p) => [p.id, { enabled: p.enabled }])),
        },
      };
      const settingsStore = {
        ...settingsBaseStore,
        getSnapshot: () => settingsSnap,
        load: async () => settingsSnap,
      };
      const SettingsPanel = createSettingsPanelComponent(React, settingsStore);
      const navItems = [
        { label: isZh ? '通用' : 'General', icon: iconSliders },
        { label: isZh ? '模型' : 'Models', icon: iconCube },
        { label: t('pluginTitle'), icon: QuotaNavIcon(React, 15), active: true },
        { label: isZh ? '插件' : 'Plugins', icon: iconPlug },
      ];

      mount(
        document.getElementById('root'),
        h(
          'div',
          { className: 'stage' },
          h(
            'div',
            { className: 'settings-shell' },
            h(
              'nav',
              { className: 'settings-nav' },
              h(
                'div',
                { className: 'traffic-lights' },
                h('span', { className: 'dot red' }),
                h('span', { className: 'dot yellow' }),
                h('span', { className: 'dot green' }),
              ),
              navItems.map((item) =>
                h(
                  'button',
                  { key: item.label, type: 'button', className: 'nav-item' + (item.active ? ' active' : '') },
                  item.icon,
                  h('span', null, item.label),
                ),
              ),
            ),
            h('main', { className: 'settings-main' }, h(SettingsPanel)),
          ),
        ),
      );
    } else {
      const SidebarWidget = createSidebarWidgetComponent(
        React,
        ReactDOM,
        makeStore({
          placement: 'sidebar',
          showRatio: false,
          sources: [demoSources[0], demoSources[3]],
          hiddenWindowKeys: ['deepseek:default::balance', 'deepseek:default::bonus'],
        }),
      );
      const CornerWidget = createCornerWidgetComponent(
        React,
        makeStore({
          placement: 'corner',
          showRatio: true,
          sources: [demoSources[0], demoSources[1], demoSources[2], demoSources[3]],
          hiddenWindowKeys: ['deepseek:default::bonus'],
        }),
      );
      const BottomBar = createBottomBarComponent(
        React,
        ReactDOM,
        makeStore({
          placement: 'bottom',
          showRatio: true,
          sources: [demoSources[0], demoSources[1], demoSources[2], demoSources[4]],
        }),
      );

      mount(
        document.getElementById('root'),
        h(
          'div',
          { className: 'stage' },
          h(
            'div',
            { className: 'app-shell' },
            h(
              'div',
              { className: 'app-body' },
              h(
                'aside',
                { className: 'app-sidebar' },
                h(
                  'div',
                  { className: 'traffic-lights' },
                  h('span', { className: 'dot red' }),
                  h('span', { className: 'dot yellow' }),
                  h('span', { className: 'dot green' }),
                ),
                h('div', { className: 'sidebar-section' }, isZh ? '工作区' : 'Workspaces'),
                h('div', { className: 'ws-item active' }, 'acme-web'),
                h('div', { className: 'ws-item' }, 'docs-site'),
                h('div', { className: 'ws-item' }, 'mobile-app'),
                h('div', { className: 'sidebar-spacer' }),
                h('div', { className: 'placement-badge' }, isZh ? '左侧栏模式' : 'Sidebar mode'),
                h('div', { className: 'sidebar-slot-wrap' }, h(SidebarWidget, { wide: true })),
              ),
              h(
                'main',
                { className: 'app-main' },
                h(
                  'div',
                  null,
                  h(
                    'div',
                    { className: 'chat-header' },
                    h('span', { className: 'chat-title' }, isZh ? '重构支付回调重试逻辑' : 'Refactor webhook retry logic'),
                    h('span', { className: 'chat-model-pill' }, 'Claude Sonnet 4'),
                  ),
                  h(
                    'div',
                    { className: 'chat-thread' },
                    h(
                      'div',
                      { className: 'bubble-user' },
                      isZh
                        ? '帮我把指数退避的上限限制在 30 秒，并补一组单元测试。'
                        : 'Cap exponential backoff at 30 seconds and add unit tests for the retry loop.',
                    ),
                    h(
                      'div',
                      { className: 'bubble-ai' },
                      isZh
                        ? '已更新重试策略并补充 4 个边界用例，全部测试已通过。本轮结束后对应模型的额度已自动刷新。'
                        : 'Updated the retry cap and added 4 edge-case tests—all passing. Quotas for the active model refreshed automatically after the turn.',
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: 'corner-slot-wrap' },
                  h('div', { className: 'placement-badge' }, isZh ? '右下角浮窗模式' : 'Floating panel mode'),
                  h(CornerWidget),
                ),
              ),
            ),
            h('div', { className: 'app-bottom-bar' }, h(BottomBar)),
          ),
        ),
      );
    }
  </script>
</body>
</html>`;
}

async function main() {
  const chromeBin = findChrome();
  mkdirSync(ASSETS_DIR, { recursive: true });

  const server = createServer((req, res) => {
    const parsed = new URL(req.url || '/', 'http://127.0.0.1');
    if (parsed.pathname === '/preview.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(renderHarnessHtml());
      return;
    }
    const rel = parsed.pathname.replace(/^\/+/, '');
    const full = resolve(ROOT, rel);
    if (!full.startsWith(resolve(ROOT, 'src')) || !existsSync(full)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  });

  await new Promise((resolveReady) => server.listen(0, '127.0.0.1', resolveReady));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/preview.html`;

  const targets = [
    { view: 'panels', lang: 'en', width: 1160, height: 640, file: 'preview-panels-en.png' },
    { view: 'panels', lang: 'zh-CN', width: 1160, height: 640, file: 'preview-panels-zh.png' },
    { view: 'settings', lang: 'en', width: 1160, height: 1295, file: 'preview-settings-en.png' },
    { view: 'settings', lang: 'zh-CN', width: 1160, height: 1295, file: 'preview-settings-zh.png' },
  ];

  const userDataDir = mkdtempSync(join(tmpdir(), 'dsh-quota-chrome-'));
  try {
    for (const target of targets) {
      const outPath = join(ASSETS_DIR, target.file);
      const url = `${baseUrl}?view=${target.view}&lang=${target.lang}`;
      await execFileAsync(
        chromeBin,
        [
          '--headless',
          `--user-data-dir=${userDataDir}`,
          '--no-first-run',
          '--no-default-browser-check',
          '--use-mock-keychain',
          '--password-store=basic',
          '--disable-gpu',
          '--disable-extensions',
          '--no-sandbox',
          '--hide-scrollbars',
          '--force-device-scale-factor=2',
          `--window-size=${target.width},${target.height}`,
          '--virtual-time-budget=1500',
          `--screenshot=${outPath}`,
          url,
        ],
        { timeout: 25000 },
      );
      console.log(`[previews] generated assets/${target.file}`);
    }
  } finally {
    server.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
