/**
 * Safe credential resolver for dsh-quota.
 *
 * Resolution order per provider:
 *   1. Plugin-specific DSH credential ref (`DSH_QUOTA_*`) via `ctx.credentials`
 *   2. Legacy plugin credential ref (`DSH_MODEL_QUOTA_*`) for seamless upgrades
 *   3. The provider's `apiKeyEnv` as configured in DSH's `llm-pi-ai` settings
 *   4. Standard DSH credential refs (e.g. `ZAI_CODING_CN_API_KEY`, `MAGPIE_GATEWAY_KEY`) via `ctx.credentials`
 *   5. `process.env` fallbacks for every ref above
 *   6. DSH sign-in records written by the `llm-pi-ai` adapter (`llm-pi-ai:<provider>`: an API key or an OAuth grant)
 *   7. Well-known local CLI auth files (e.g. `~/.claude/.credentials.json`, `~/.claude/settings.json`, `~/.codex/auth.json`)
 *
 * Raw secrets are NEVER returned to the browser or written into `quota.json`.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { PROVIDER_BY_ID } from '../shared/format.js';

function cleanSecret(val) {
  if (typeof val !== 'string') return '';
  const s = val.trim();
  if (!s || /[\r\n\u0000]/.test(s)) return '';
  return s;
}

function readJsonSmall(filePath, maxBytes = 262144) {
  try {
    if (!existsSync(filePath)) return null;
    const st = statSync(filePath);
    if (!st.isFile() || st.size > maxBytes) return null;
    return JSON.parse(readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

/**
 * Resolve a single credential ref via DSH's `ctx.credentials` or `process.env`.
 */
export async function resolveRef(ctx, refName) {
  if (!refName) return null;
  const creds = ctx?.get?.('credentials');
  if (creds && typeof creds.resolve === 'function') {
    try {
      const hit = await creds.resolve(refName);
      const val = cleanSecret(hit?.value);
      if (val) return { value: val, ref: refName, source: hit.source || 'dsh-credentials' };
    } catch {
      // Fall through to env.
    }
  }
  const envVal = cleanSecret(process.env[refName]);
  if (envVal) return { value: envVal, ref: refName, source: 'env' };
  return null;
}

/**
 * Inspect DSH's Cordis loader config for a `llm-pi-ai` provider's configured `apiKeyEnv`.
 */
export function discoverPiAiApiKeyRefs(ctx, piAiProviderIds = []) {
  if (!Array.isArray(piAiProviderIds) || piAiProviderIds.length === 0) return [];
  const refs = [];
  try {
    const loader = ctx?.get?.('loader') ?? ctx?.loader;
    if (!loader || typeof loader.entries !== 'function') return [];
    for (const entry of loader.entries()) {
      const cfg = entry?.options?.config ?? entry?.config;
      if (!cfg || typeof cfg !== 'object') continue;
      for (const pid of piAiProviderIds) {
        const directEnv = cfg?.providers?.[pid]?.apiKeyEnv;
        if (typeof directEnv === 'string' && directEnv.trim() && !refs.includes(directEnv.trim())) {
          refs.push(directEnv.trim());
        }
        if (cfg.provider === pid && typeof cfg.apiKeyEnv === 'string' && cfg.apiKeyEnv.trim()) {
          const envName = cfg.apiKeyEnv.trim();
          if (!refs.includes(envName)) refs.push(envName);
        }
      }
    }
  } catch {
    // Ignore loader introspection errors.
  }
  return refs;
}

/**
 * Check whether a given `llm-pi-ai` provider ID is explicitly configured in DSH's Cordis loader.
 */
export function hasPiAiProviderConfigured(ctx, piAiProviderId) {
  if (!piAiProviderId) return false;
  try {
    const loader = ctx?.get?.('loader') ?? ctx?.loader;
    if (!loader || typeof loader.entries !== 'function') return false;
    for (const entry of loader.entries()) {
      const cfg = entry?.options?.config ?? entry?.config;
      if (!cfg || typeof cfg !== 'object') continue;
      if (cfg?.providers && Object.prototype.hasOwnProperty.call(cfg.providers, piAiProviderId)) {
        return true;
      }
      if (cfg.provider === piAiProviderId) return true;
    }
  } catch {
    // Ignore.
  }
  return false;
}

/**
 * Turn one credential record as DSH's `llm-pi-ai` adapter stores it into the token the
 * provider's quota endpoint accepts. An `api-key` record carries the key; a `grant` record
 * carries pi-ai's own OAuth credential, whose `access` is the bearer token and whose
 * `refresh` / `expires` let an adapter renew a short-lived token itself.
 */
function tokenFromPiAiRecord(rec, piAiProviderId) {
  const ref = `llm-pi-ai:${piAiProviderId}`;
  if (rec?.kind === 'api-key') {
    const key = cleanSecret(rec.key);
    return key ? { value: key, ref, source: 'dsh-pi-ai' } : null;
  }
  if (rec?.kind !== 'grant') return null;
  const grant = rec.payload;
  const access = cleanSecret(grant?.access);
  if (!access) return null;
  const accountId = cleanSecret(grant.accountId);
  const refreshToken = cleanSecret(grant.refresh);
  return {
    value: access,
    ref,
    source: 'dsh-pi-ai',
    ...(accountId ? { accountId } : {}),
    ...(Number.isFinite(grant.expires) ? { expires: grant.expires } : {}),
    ...(refreshToken ? { refreshToken } : {}),
  };
}

/**
 * Find the DSH sign-in of one of the provider's pi-ai routes ("Sign in with …" in DSH).
 * Returns `{ value, source, ref, … }` or `null`.
 */
async function resolvePiAiSignIn(ctx, meta) {
  if (!Array.isArray(meta.piAiProviderIds)) return null;
  const creds = ctx?.get?.('credentials');
  if (!creds || typeof creds.readRecord !== 'function') return null;
  for (const piAiProviderId of meta.piAiProviderIds) {
    let rec = null;
    try {
      rec = await creds.readRecord(`llm-pi-ai:${piAiProviderId}`);
    } catch {
      // Ignore if the record key format differs.
    }
    // A subscription-only source has nothing to show for an API key.
    if (meta.oauthOnly && rec?.kind !== 'grant') continue;
    const hit = tokenFromPiAiRecord(rec, piAiProviderId);
    if (hit) return hit;
  }
  return null;
}

/**
 * Resolve the credential for a given quota provider ID.
 * Returns `{ value, source, ref?, accountId?, expires?, refreshToken?, origin? }` or `null`.
 */
export async function resolveProviderCredential(ctx, providerId, { extraRefs = [] } = {}) {
  const meta = PROVIDER_BY_ID[providerId];
  if (!meta) return null;

  const refs = [];
  const pushRef = (ref) => {
    if (typeof ref === 'string' && ref && !refs.includes(ref)) refs.push(ref);
  };
  pushRef(meta.pluginCredentialRef);
  pushRef(meta.legacyPluginCredentialRef);
  if (Array.isArray(extraRefs)) {
    for (const ref of extraRefs) pushRef(ref);
  }
  // A subscription-only source has no quota to show for an API key, so an `apiKeyEnv`
  // configured for that route is not a credential of this source.
  if (!meta.oauthOnly) {
    for (const ref of discoverPiAiApiKeyRefs(ctx, meta.piAiProviderIds)) {
      pushRef(ref);
    }
  }
  if (Array.isArray(meta.credentialRefs)) {
    for (const ref of meta.credentialRefs) pushRef(ref);
  }

  for (const ref of refs) {
    const hit = await resolveRef(ctx, ref);
    if (hit) {
      return hit;
    }
  }

  const signIn = await resolvePiAiSignIn(ctx, meta);
  if (signIn) return signIn;

  // Provider-specific ambient local auth files (read-only), split strictly by region origin
  if (providerId === 'zai-cn' || providerId === 'zai') {
    const expectedUrl =
      providerId === 'zai-cn'
        ? 'https://open.bigmodel.cn/api/anthropic'
        : 'https://api.z.ai/api/anthropic';
    const envUrl = String(process.env.ANTHROPIC_BASE_URL || '').trim().replace(/\/$/, '');
    if (envUrl === expectedUrl) {
      const tok = cleanSecret(process.env.ANTHROPIC_AUTH_TOKEN);
      if (tok) return { value: tok, ref: 'ANTHROPIC_AUTH_TOKEN', source: 'env', origin: new URL(envUrl).origin };
    }
    const claudeSettings = readJsonSmall(join(homedir(), '.claude', 'settings.json'));
    const cfgUrl = String(claudeSettings?.env?.ANTHROPIC_BASE_URL || '').trim().replace(/\/$/, '');
    if (cfgUrl === expectedUrl) {
      const tok = cleanSecret(claudeSettings?.env?.ANTHROPIC_AUTH_TOKEN);
      if (tok) {
        return { value: tok, ref: 'ANTHROPIC_AUTH_TOKEN', source: 'claude-settings', origin: new URL(cfgUrl).origin };
      }
    }
  }

  if (providerId === 'anthropic') {
    const claudeCreds = readJsonSmall(join(homedir(), '.claude', '.credentials.json'));
    const tok = cleanSecret(
      claudeCreds?.claudeAiOauth?.accessToken ?? claudeCreds?.oauth?.accessToken ?? claudeCreds?.accessToken,
    );
    if (tok) return { value: tok, ref: '~/.claude/.credentials.json', source: 'claude-cli' };
  }

  if (providerId === 'codex') {
    // Local ~/.codex/auth.json
    const codexAuth = readJsonSmall(join(homedir(), '.codex', 'auth.json'));
    const tok = cleanSecret(codexAuth?.tokens?.access_token ?? codexAuth?.access_token);
    if (tok) {
      return {
        value: tok,
        ref: '~/.codex/auth.json',
        source: 'codex-cli',
        accountId: cleanSecret(codexAuth?.tokens?.account_id ?? codexAuth?.account_id),
      };
    }
  }

  return null;
}

/**
 * Save or clear a provider's plugin-managed credential in DSH's writable credential store.
 */
export async function saveProviderCredential(ctx, providerId, value) {
  const meta = PROVIDER_BY_ID[providerId];
  const ref = meta?.pluginCredentialRef || meta?.credentialRefs?.[0];
  if (!ref) throw new Error(`Provider ${providerId} does not accept a manual credential`);

  const creds = ctx?.get?.('credentials');
  if (!creds) throw new Error('DSH credentials service is unavailable');

  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    if (typeof creds.unset === 'function') {
      await creds.unset(ref);
      if (meta?.legacyPluginCredentialRef) {
        try {
          await creds.unset(meta.legacyPluginCredentialRef);
        } catch {
          // Ignore if legacy ref does not exist.
        }
      }
      return { configured: false, ref };
    }
    throw new Error('DSH credentials service does not support unset');
  }
  if (/[\r\n\u0000]/.test(trimmed)) {
    throw new Error('Invalid characters in credential');
  }
  await creds.set(ref, trimmed);
  return { configured: true, ref };
}

/**
 * Return non-sensitive credential metadata (variable name / source) for UI display.
 * Never exposes or masks secret values.
 */
export async function describeProviderCredential(ctx, providerId, options = {}) {
  const meta = PROVIDER_BY_ID[providerId];
  if (!meta) return { configured: false, source: 'none', ref: '', isPluginManaged: false };
  if (providerId === 'agy-link') {
    return { configured: true, source: 'local-pool', ref: '', isPluginManaged: false };
  }
  if (providerId === 'deepseek-account') {
    try {
      const account = ctx?.get?.('deepseekAccount') ?? ctx?.deepseekAccount;
      if (account && typeof account.getState === 'function') {
        const state = await account.getState();
        if (state?.status === 'credential-stored') {
          return { configured: true, source: 'dsh-account', ref: '', isPluginManaged: false };
        }
      }
    } catch {
      // Fall through to signed-out status.
    }
    return { configured: false, source: 'dsh-account-signed-out', ref: '', isPluginManaged: false };
  }

  const resolved = await resolveProviderCredential(ctx, providerId, options);
  if (!resolved) return { configured: false, source: 'none', ref: '', isPluginManaged: false };
  const isPluginManaged = Boolean(
    resolved.ref &&
      (resolved.ref === meta.pluginCredentialRef || resolved.ref === meta.legacyPluginCredentialRef),
  );
  return {
    configured: true,
    source: resolved.source || 'configured',
    ref: resolved.ref || '',
    isPluginManaged,
  };
}
