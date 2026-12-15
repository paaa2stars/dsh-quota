/**
 * Unified quota provider registry & first-run auto-discovery.
 */

import { PROVIDER_CATALOG } from '../../shared/format.js';
import { resolveProviderCredential } from '../credentials.js';
import { isAgyLinkPresent, queryAgyLink } from './agy-link.js';
import { isMagpieConfigured, queryMagpie } from './magpie.js';
import { queryDirectProvider } from './coding-plans.js';

/**
 * Probe which quota providers already have local pools, gateway configs, or credentials
 * configured on this machine so first-run works out of the box with zero setup.
 */
export async function detectAvailableProviders(ctx) {
  const detected = [];
  if (isAgyLinkPresent(ctx)) detected.push('agy-link');
  if (isMagpieConfigured(ctx)) detected.push('magpie');

  for (const meta of PROVIDER_CATALOG) {
    if (meta.id === 'agy-link' || meta.id === 'magpie') continue;
    const cred = await resolveProviderCredential(ctx, meta.id);
    if (cred) detected.push(meta.id);
  }
  return detected;
}

/**
 * Query a single quota provider by ID.
 */
export async function queryProvider(ctx, providerId, providerConfig = {}, options = {}) {
  if (providerId === 'agy-link') {
    return queryAgyLink(ctx, options);
  }
  if (providerId === 'magpie') {
    return queryMagpie(ctx, providerConfig, options);
  }
  return queryDirectProvider(ctx, providerId, options);
}
