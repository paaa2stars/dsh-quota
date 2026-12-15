/**
 * Cordis host plugin entrypoint for `dsh-model-quota`.
 */

import { QuotaConfigStore, resolveStoragePath } from './store.js';
import { QuotaManager } from './manager.js';
import { mountApiRoutes } from './routes.js';

export const name = 'dsh-model-quota';
export const inject = [];

export function apply(ctx) {
  const storagePath = resolveStoragePath(ctx);
  const store = new QuotaConfigStore(storagePath);
  const manager = new QuotaManager(ctx, store);

  manager.mount();
  mountApiRoutes(ctx, manager, store);

  ctx.logger?.info?.(`dsh-model-quota: ready (storage: ${storagePath})`);
}

export default { name, inject, apply };
