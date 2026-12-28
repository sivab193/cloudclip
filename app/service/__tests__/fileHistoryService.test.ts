import { fileHistoryClient } from '../fileHistoryService';
import { base64 } from '../cryptoService';

const { Buffer } = require('node:buffer');
const { seal, open } = require('../../../desktop/src/file-transfer');
const key = Buffer.alloc(32, 5);
const config = { enabled: true, url: 'http://192.168.1.20:8765', token: 'text-token', fileCode: base64.encode(key) };
const originalFetch = globalThis.fetch;
const mockFetch = jest.fn();
beforeEach(() => { globalThis.fetch = mockFetch; mockFetch.mockReset(); });
afterEach(() => { globalThis.fetch = originalFetch; });
const response = (body: unknown) => ({ ok: true, json: async () => body });

test('file history metadata and content interoperate with the desktop encryption format', async () => {
  const client = fileHistoryClient(config);
  const entry = { id: '11111111-1111-4111-8111-111111111111', name: 'private.jpg', size: 3, createdAt: 'now', source: 'mobile' };
  mockFetch.mockResolvedValueOnce(response(seal(key, 'history.json', Buffer.from(JSON.stringify([entry])), 'desktop')));
  expect(await client.list()).toEqual([entry]);
  mockFetch.mockResolvedValueOnce(response({ id: entry.id }));
  const bytes = new Uint8Array([1, 2, 255]);
  await client.send(entry.name, bytes);
  const options = mockFetch.mock.calls[1][1];
  expect(options.body).not.toContain(entry.name);
  expect(open(key, JSON.parse(options.body), 'mobile').bytes).toEqual(Buffer.from(bytes));
  mockFetch.mockResolvedValue(response(seal(key, entry.name, Buffer.from(bytes), 'desktop')));
  expect(await client.receive(entry.id)).toEqual({ name: entry.name, bytes });
  expect(await client.receive(entry.id)).toEqual({ name: entry.name, bytes });
  expect(mockFetch.mock.calls.every(([, options]) => options.method !== 'DELETE')).toBe(true);
});

test('requires explicit file-history pairing and rejects invalid upload names', async () => {
  expect(() => fileHistoryClient({ ...config, fileCode: '' })).toThrow('Scan');
  await expect(fileHistoryClient(config).send('../escape', new Uint8Array())).rejects.toThrow('Invalid');
  expect(mockFetch).not.toHaveBeenCalled();
});
