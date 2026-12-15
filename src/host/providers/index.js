/**
 * Unified quota provider registry & first-run auto-discovery.
 */

import { PROVIDER_CATALOG } from '../../shared/format.js';
import { hasPiAiProviderConfigured, resolveProviderCredential } from '../credentials.js';
import { isAgyLinkPresent, queryAgyLink } from './agy-link.js';
import { isDeepSeekAccountSignedIn, queryDeepSeekAccount } from './deepseek-account.js';
import { isMagpieConfigured, queryMagpie } from './magpie.js';
import { queryDirectProvider } from './coding-plans.js';

/**
 * Probe which quota providers already have local pools, gateway configs, DSH account login,
 * or credentials configured on this machine so first-run works out of the box with zero setup.
 */
export async function detectAvailableProviders(ctx) {
  const detected = [];
  if (isAgyLinkPresent(ctx)) detected.push('agy-link');
  if (isMagpieConfigured(ctx)) detected.push('magpie');
  if (await isDeepSeekAccountSignedIn(ctx)) detected.push('deepseek-account');

  const hasMoonshotCnCfg = hasPiAiProviderConfigured(ctx, 'moonshotai-cn');
  const hasMoonshotGlobalCfg = hasPiAiProviderConfigured(ctx, 'moonshotai');

  for (const meta of PROVIDER_CATALOG) {
    if (meta.id === 'agy-link' || meta.id === 'magpie' || meta.id === 'deepseek-account') continue;
    const cred = await resolveProviderCredential(ctx, meta.id);
    if (!cred) continue;

    // Avoid auto-enabling BOTH Moonshot CN and Global from a single ambiguous MOONSHOT_API_KEY.
    if (meta.id === 'moonshot-cn' && cred.ref === 'MOONSHOT_API_KEY') {
      if (hasMoonshotGlobalCfg && !hasMoonshotCnCfg) continue;
    }
    if (meta.id === 'moonshot' && cred.ref === 'MOONSHOT_API_KEY') {
      if (!hasMoonshotGlobalCfg) continue;
    }

    detected.push(meta.id);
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
  if (providerId === 'deepseek-account') {
    return queryDeepSeekAccount(ctx);
  }
  if (providerId === 'magpie') {
    return queryMagpie(ctx, providerConfig, options);
  }
  return queryDirectProvider(ctx, providerId, options);
}
