import { fileClient, MAX_FILE } from '../fileTransferService';
import { base64 } from '../cryptoService';

const { Buffer } = require('node:buffer');
const { seal, open } = require('../../../desktop/src/file-transfer');
const key = Buffer.alloc(32, 7);
const code = base64.encode(key);
const bytes = Uint8Array.from([0, 1, 127, 128, 255]);
const mockFetch = jest.fn();
const originalFetch = globalThis.fetch;

beforeEach(() => { globalThis.fetch = mockFetch; mockFetch.mockReset(); });
afterEach(() => { globalThis.fetch = originalFetch; });

function response(body: unknown, ok = true) {
  return { ok, json: async () => body };
}

test('mobile upload decrypts on desktop and does not transmit filename or key', async () => {
  mockFetch.mockResolvedValue(response({ ok: true }));
  await fileClient('http://desktop:8765/', code).send('private.bin', bytes);
  const [url, options] = mockFetch.mock.calls[0];
  expect(url).toBe('http://desktop:8765/files');
  expect(options.body).not.toContain('private.bin');
  expect(JSON.stringify(options)).not.toContain(code);
  expect(open(key, JSON.parse(options.body), 'mobile')).toEqual({ name: 'private.bin', bytes: Buffer.from(bytes) });
});

test('desktop encrypted file decrypts on mobile and receipt includes its ID', async () => {
  mockFetch.mockResolvedValueOnce(response({ ...seal(key, 'return.bin', Buffer.from(bytes), 'desktop'), id: 'file-1' }));
  mockFetch.mockResolvedValueOnce(response({ ok: true }));
  const client = fileClient('http://desktop:8765', code);
  expect(await client.receive()).toEqual({ name: 'return.bin', bytes, id: 'file-1' });
  await client.acknowledge('file-1');
  expect(mockFetch.mock.calls[1][1]).toMatchObject({ method: 'DELETE', headers: { 'X-File-Id': 'file-1' } });
});

test('rejects oversized files, unsafe names, bad codes, and tampered ciphertext', async () => {
  const client = fileClient('http://desktop:8765', code);
  await expect(client.send('large.bin', new Uint8Array(MAX_FILE + 1))).rejects.toThrow('10 MB');
  await expect(client.send('../unsafe', bytes)).rejects.toThrow('Invalid filename');
  expect(() => fileClient('http://desktop:8765', 'AAAA')).toThrow('file transfer code');
  expect(() => fileClient('http://desktop:8765', code.slice(0, -1))).toThrow('complete file transfer code');
  expect(() => fileClient('http://desktop:8765', `${code.slice(0, -2)}B=`)).toThrow('complete file transfer code');
  expect(mockFetch).not.toHaveBeenCalled();
  const envelope = seal(key, 'file.bin', Buffer.from(bytes), 'desktop');
  const damaged = Buffer.from(envelope.wrapped, 'base64');
  damaged[0] ^= 1;
  mockFetch.mockResolvedValue(response({ ...envelope, wrapped: damaged.toString('base64'), id: 'file-2' }));
  await expect(client.receive()).rejects.toThrow();
});
