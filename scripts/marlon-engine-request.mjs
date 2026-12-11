// Repository workers use the shop's active inference service. Keep GitHub OIDC
// authentication on every request; health alone is not execution acceptance.
export const MARLON_ENGINE = 'https://auroraserver.tail317407.ts.net';

export async function engineRequest(url, token, body, { fetchImpl = fetch, timeoutMs = 310000 } = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (cause) {
    const error = new Error('Marlon inference service could not be reached before the request deadline.', { cause });
    error.transient = true;
    throw error;
  }
  let parsed;
  try { parsed = await response.json(); }
  catch {
    const error = new Error(`Marlon returned an invalid response (${response.status}).`);
    error.transient = response.status >= 500;
    throw error;
  }
  const deferred = response.status === 202 || parsed?.deferred === true || parsed?.resourceDeferred === true;
  if (!response.ok || deferred || parsed?.ok === false) {
    const error = new Error(String(parsed?.error || parsed?.reason || `Marlon request failed (${response.status}).`).slice(0, 1000));
    error.transient = deferred || [408, 429, 500, 502, 503, 504].includes(response.status);
    error.retryAt = parsed?.retryAt || null;
    throw error;
  }
  return parsed;
}
