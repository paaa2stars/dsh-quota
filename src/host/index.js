/**
 * Cordis host plugin entrypoint for `dsh-quota`.
 */

import { QuotaConfigStore, resolveLegacyStoragePath, resolveStoragePath } from './store.js';
import { QuotaManager } from './manager.js';
import { mountApiRoutes } from './routes.js';

export const name = 'dsh-quota';
export const inject = [];

export function apply(ctx) {
  const storagePath = resolveStoragePath(ctx);
  const legacyFilePath = resolveLegacyStoragePath(ctx);
  const store = new QuotaConfigStore(storagePath, { legacyFilePath });
  if (store.corruptBackupPath) {
    ctx.logger?.warn?.(`dsh-quota: 原配置已损坏，已备份到 ${store.corruptBackupPath}，将使用默认配置`);
  }
  const manager = new QuotaManager(ctx, store);

  manager.mount();
  mountApiRoutes(ctx, manager, store);

  ctx.logger?.info?.(`dsh-quota: ready (storage: ${storagePath})`);
}

export default { name, inject, apply };
