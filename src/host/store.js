/**
 * Atomic JSON config persistence for dsh-quota.
 * Automatically migrates/falls back to legacy `model-quota.json` when `quota.json` does not exist yet.
 * Never stores raw API keys or tokens — credentials live in DSH's `ctx.credentials` store.
 */

import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { PROVIDER_BY_ID } from '../shared/format.js';

export const CONFIG_VERSION = 2;

export function resolveDshHome(ctx) {
  try {
    const homeFn = ctx?.get?.('dshHomePath');
    if (typeof homeFn === 'function') {
      return homeFn();
    }
  } catch {
    // Fall back below.
  }
  return process.env.DSH_HOME || join(homedir(), '.dsh');
}

export function resolveStoragePath(ctx) {
  try {
    const homeFn = ctx?.get?.('dshHomePath');
    if (typeof homeFn === 'function') {
      return homeFn('storages', 'quota.json');
    }
  } catch {
    // Fall back below.
  }
  return join(resolveDshHome(ctx), 'storages', 'quota.json');
}

export function resolveLegacyStoragePath(ctx) {
  try {
    const homeFn = ctx?.get?.('dshHomePath');
    if (typeof homeFn === 'function') {
      return homeFn('storages', 'model-quota.json');
    }
  } catch {
    // Fall back below.
  }
  return join(resolveDshHome(ctx), 'storages', 'model-quota.json');
}

const VALID_PLACEMENTS = new Set(['corner', 'sidebar', 'bottom', 'off']);

export function createDefaultConfig() {
  return {
    version: CONFIG_VERSION,
    initialized: false,
    placement: 'corner', // 'corner' | 'sidebar' | 'bottom' | 'off'
    cornerCollapsed: false,
    sidebarCollapsed: false,
    displayMode: 'remaining', // 'remaining' | 'used'
    showRatio: false, // always show "used / limit" (or balance) text next to the countdown
    autoRefreshOnTurnEnd: true,
    refreshIntervalMinutes: 15, // 0 = manual + turn-end only
    hiddenItemIds: [],
    hiddenWindowKeys: [],
    itemOrder: [],
    itemAliases: {},
    providers: {}, // { [id]: { enabled: boolean, baseUrl?: string, region?: string } }
  };
}

export function normalizeConfig(raw) {
  const base = createDefaultConfig();
  if (!raw || typeof raw !== 'object') return base;

  const rawVer = Number(raw.version);
  base.version = Number.isFinite(rawVer) && rawVer >= 1 ? Math.min(CONFIG_VERSION, Math.round(rawVer)) : 1;
  base.initialized = Boolean(raw.initialized);
  if (typeof raw.placement === 'string' && VALID_PLACEMENTS.has(raw.placement)) {
    base.placement = raw.placement;
  } else if (raw.showBar === false) {
    base.placement = 'off';
  }
  base.cornerCollapsed = Boolean(raw.cornerCollapsed);
  base.sidebarCollapsed = Boolean(raw.sidebarCollapsed);
  base.displayMode = raw.displayMode === 'used' ? 'used' : 'remaining';
  base.showRatio = raw.showRatio === true;
  base.autoRefreshOnTurnEnd = raw.autoRefreshOnTurnEnd !== false;
  const interval = Number(raw.refreshIntervalMinutes);
  base.refreshIntervalMinutes =
    Number.isFinite(interval) && interval >= 0 ? Math.min(1440, Math.round(interval)) : 15;

  if (Array.isArray(raw.hiddenItemIds)) {
    base.hiddenItemIds = [...new Set(raw.hiddenItemIds.filter((x) => typeof x === 'string' && x.length > 0))].slice(
      0,
      300,
    );
  }
  if (Array.isArray(raw.hiddenWindowKeys)) {
    base.hiddenWindowKeys = [
      ...new Set(raw.hiddenWindowKeys.filter((x) => typeof x === 'string' && x.length > 0)),
    ].slice(0, 600);
  }
  if (Array.isArray(raw.itemOrder)) {
    base.itemOrder = [...new Set(raw.itemOrder.filter((x) => typeof x === 'string' && x.length > 0))].slice(0, 300);
  }
  if (raw.itemAliases && typeof raw.itemAliases === 'object' && !Array.isArray(raw.itemAliases)) {
    for (const [id, alias] of Object.entries(raw.itemAliases)) {
      if (typeof id !== 'string' || !id) continue;
      if (typeof alias !== 'string') continue;
      const trimmed = alias.trim().slice(0, 60);
      if (trimmed) base.itemAliases[id] = trimmed;
    }
  }

  if (raw.providers && typeof raw.providers === 'object') {
    for (const [id, entry] of Object.entries(raw.providers)) {
      if (!PROVIDER_BY_ID[id] || !entry || typeof entry !== 'object') continue;
      const clean = { enabled: Boolean(entry.enabled) };
      if (typeof entry.baseUrl === 'string' && entry.baseUrl.trim()) {
        clean.baseUrl = entry.baseUrl.trim().replace(/\/+$/, '');
      }
      if (typeof entry.region === 'string' && entry.region.trim()) {
        clean.region = entry.region.trim();
      }
      base.providers[id] = clean;
    }
  }

  return base;
}

export class QuotaConfigStore {
  /**
   * @param {string} filePath
   * @param {{ legacyFilePath?: string | null }} [options]
   */
  constructor(filePath, options = {}) {
    this.filePath = filePath;
    if (options.legacyFilePath !== undefined) {
      this.legacyFilePath = options.legacyFilePath;
    } else {
      this.legacyFilePath =
        basename(filePath) === 'quota.json' ? join(dirname(filePath), 'model-quota.json') : null;
    }
    this.loadedFromLegacy = false;
    this.corruptBackupPath = null;
    this.state = createDefaultConfig();
    this.writeChain = Promise.resolve();
    this.loadSync();
  }

  loadSync() {
    this.loadedFromLegacy = false;
    this.corruptBackupPath = null;
    let sourcePath = null;
    if (existsSync(this.filePath)) {
      sourcePath = this.filePath;
    } else if (this.legacyFilePath && existsSync(this.legacyFilePath)) {
      sourcePath = this.legacyFilePath;
      this.loadedFromLegacy = true;
    }
    if (!sourcePath) {
      this.state = createDefaultConfig();
      return this.state;
    }
    try {
      const raw = readFileSync(sourcePath, 'utf8');
      this.state = normalizeConfig(JSON.parse(raw));
    } catch (err) {
      const backupPath = `${sourcePath}.corrupt-${Date.now()}-${randomBytes(4).toString('hex')}`;
      try {
        copyFileSync(sourcePath, backupPath);
      } catch (backupErr) {
        throw new Error(`配置读取失败，且无法备份原文件: ${sourcePath}`, { cause: backupErr || err });
      }
      this.corruptBackupPath = backupPath;
      this.loadedFromLegacy = false;
      this.state = createDefaultConfig();
    }
    return this.state;
  }

  async migrateLegacyIfNeeded() {
    if (!this.loadedFromLegacy || existsSync(this.filePath)) return false;
    await this.update(() => {});
    this.loadedFromLegacy = false;
    return true;
  }

  getSnapshot() {
    return structuredClone(this.state);
  }

  async update(updater) {
    const op = this.writeChain.then(async () => {
      const draft = this.getSnapshot();
      const res = updater(draft);
      const next = normalizeConfig(res === undefined ? draft : res);
      await this.persistAtomic(next);
      this.state = next;
      this.loadedFromLegacy = false;
      return this.getSnapshot();
    });
    this.writeChain = op.catch(() => {});
    return op;
  }

  async persistAtomic(data) {
    const dir = dirname(this.filePath);
    await mkdir(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`;
    try {
      await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
      await rename(tmp, this.filePath);
    } catch (err) {
      try {
        await unlink(tmp);
      } catch {
        // Ignore cleanup failure.
      }
      throw err;
    }
  }
}
