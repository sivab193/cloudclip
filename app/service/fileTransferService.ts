import { base64, wrapBytes, unwrapBytes, utf8ToBytes, bytesToUtf8 } from './cryptoService';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

export const MAX_FILE = 10 * 1024 * 1024;
const validName = (name: unknown): name is string => typeof name === 'string' && name.length > 0 && name.length <= 255 && !/[\\/\x00-\x1f<>:"|?*]/.test(name) && !/^\.+$/.test(name);

export function fileClient(url: string, code: string) {
  const normalizedCode = code.trim();
  const codeMessage = 'Enter the complete file transfer code shown in desktop CloudClip Settings';
  if (!/^[A-Za-z0-9+/]{43}=$/.test(normalizedCode)) throw new Error(codeMessage);
  let key: Uint8Array;
  try { key = base64.decode(normalizedCode); }
  catch { throw new Error(codeMessage); }
  if (key.length !== 32) throw new Error(codeMessage);
  const auth = bytesToHex(sha256(key));
  const request = async (method: string, path = '/files', body?: string, id?: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch(`${url.replace(/\/+$/, '')}${path}`, {
        method, body, signal: controller.signal,
        headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json', ...(id ? { 'X-File-Id': id } : {}) },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'File transfer failed');
      return result;
    } finally { clearTimeout(timer); }
  };
  return {
    async send(name: string, bytes: Uint8Array) {
      if (!validName(name) || bytes.length > MAX_FILE) throw new Error('Invalid filename or file exceeds 10 MB');
      const envelope = wrapBytes(key, utf8ToBytes(JSON.stringify({ name, data: base64.encode(bytes), direction: 'mobile' })));
      await request('POST', '/files', JSON.stringify(envelope));
    },
    async receive() {
      const result = await request('GET');
      const payload = JSON.parse(bytesToUtf8(unwrapBytes(key, result.wrapped, result.nonce)));
      if (!validName(payload.name) || payload.direction !== 'desktop' || typeof payload.data !== 'string') throw new Error('Invalid encrypted file');
      const bytes = base64.decode(payload.data);
      if (bytes.length > MAX_FILE) throw new Error('File exceeds 10 MB');
      return { name: payload.name, bytes, id: String(result.id) };
    },
    async acknowledge(id: string) { await request('DELETE', '/files', undefined, id); },
  };
}
