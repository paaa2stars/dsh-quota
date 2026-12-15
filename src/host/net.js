/**
 * Bounded, timeout-safe JSON HTTP fetch helper.
 * Never echoes tokens or full URLs containing credentials in error messages.
 */

export async function fetchJson(url, { method = 'GET', headers = {}, body, timeoutMs = 10000, signal, fetchImpl = fetch } = {}) {
  const timeoutSignal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  const combined =
    signal && timeoutSignal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([signal, timeoutSignal])
      : signal || timeoutSignal;

  let res;
  try {
    res = await fetchImpl(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      ...(body !== undefined ? { body } : {}),
      redirect: 'manual',
      signal: combined,
    });
  } catch (err) {
    const e = new Error(err?.name === 'TimeoutError' ? '请求超时' : '网络请求失败');
    e.status = 0;
    throw e;
  }

  if (res.status >= 300 && res.status < 400) {
    try {
      await res.body?.cancel?.();
    } catch {
      // Ignore cancel errors.
    }
    const e = new Error(`拒绝重定向 (HTTP ${res.status})`);
    e.status = res.status;
    throw e;
  }

  let text = '';
  try {
    text = await res.text();
  } catch {
    text = '';
  }

  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  return { ok: res.ok, status: res.status, data, text };
}
