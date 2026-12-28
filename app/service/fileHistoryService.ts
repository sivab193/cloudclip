import { base64, wrapBytes, unwrapBytes, utf8ToBytes, bytesToUtf8 } from './cryptoService';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { MAX_FILE } from './fileTransferService';
import { LocalServerConfig } from './localSyncService';

export interface HistoryFile { id: string; name: string; size: number; createdAt: string; source: string }
const validName = (name: unknown): name is string => typeof name === 'string' && name.length > 0 && name.length <= 255 && !/[\\/\x00-\x1f<>:"|?*]/.test(name) && !/^\.+$/.test(name);

export function fileHistoryClient(config: LocalServerConfig) {
  if (!config.enabled || !config.fileCode || !/^[A-Za-z0-9+/]{43}=$/.test(config.fileCode)) throw new Error('Scan the desktop pairing QR again to enable file history, or enter its file history code in Settings.');
  const key = base64.decode(config.fileCode);
  const request = async (method: string, path = '', body?: string, uploadId?: string) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), method === 'GET' && !path ? 7000 : 60000);
    try {
      const response = await fetch(`${config.url}/file-history${path}`, { method, body, signal: controller.signal,
        headers: { Authorization: `Bearer ${bytesToHex(sha256(key))}`, 'Content-Type': 'application/json', ...(uploadId ? { 'X-Upload-Id': uploadId } : {}) } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'File history is unavailable');
      return result;
    } finally { clearTimeout(timeout); }
  };
  const decode = (envelope: { wrapped: string; nonce: string }) => {
    const payload = JSON.parse(bytesToUtf8(unwrapBytes(key, envelope.wrapped, envelope.nonce)));
    if (payload.direction !== 'desktop' || !validName(payload.name) || typeof payload.data !== 'string') throw new Error('Invalid file');
    const bytes = base64.decode(payload.data);
    if (bytes.length > MAX_FILE) throw new Error('File exceeds 10 MB');
    return { name: payload.name as string, bytes };
  };
  return {
    async list(): Promise<HistoryFile[]> {
      const result = JSON.parse(bytesToUtf8(decode(await request('GET')).bytes));
      if (!Array.isArray(result) || result.length > 100 || result.some(item => !validName(item.name) || !/^[a-f0-9-]{36}$/.test(item.id) || !Number.isFinite(item.size))) throw new Error('Invalid file history');
      return result;
    },
    async send(name: string, bytes: Uint8Array, uploadId?: string) {
      if (!validName(name) || bytes.length > MAX_FILE) throw new Error('Invalid name or file exceeds 10 MB');
      const envelope = wrapBytes(key, utf8ToBytes(JSON.stringify({ name, data: base64.encode(bytes), direction: 'mobile' })));
      return request('POST', '', JSON.stringify(envelope), uploadId);
    },
    async receive(id: string) { return decode(await request('GET', `/${encodeURIComponent(id)}`)); },
    async remove(id: string) { await request('DELETE', `/${encodeURIComponent(id)}`); },
  };
}
