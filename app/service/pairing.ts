// Pairing links are untrusted input: validate before contacting any host.
export function parsePairing(params: { v?: unknown; url?: unknown; token?: unknown; fileCode?: unknown }) {
  if (params.v !== '1' || typeof params.url !== 'string' || typeof params.token !== 'string') throw new Error('Invalid CloudClip pairing QR.');
  const url = new URL(params.url);
  const host = url.hostname;
  const parts = host.split('.').map(Number);
  const ipv4 = parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
  const privateHost = ipv4 && (parts[0] === 10 || parts[0] === 192 && parts[1] === 168 || parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31);
  if (!privateHost || url.protocol !== 'http:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash || !/^[A-Za-z0-9_-]{24}$/.test(params.token)) throw new Error('Pairing requires a valid private network address and token.');
  if (params.fileCode !== undefined && (typeof params.fileCode !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(params.fileCode))) throw new Error('Invalid file history code.');
  return { enabled: true, url: url.origin, token: params.token, ...(params.fileCode ? { fileCode: params.fileCode as string } : {}) };
}
