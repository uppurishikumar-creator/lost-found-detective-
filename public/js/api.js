/** Minimal JSON fetch wrapper. Throws Error(message) with the server's error text on non-2xx. */

export async function api(path, options) {
  const init = options && {
    ...options,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(options.body)
  };
  const res = await fetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
