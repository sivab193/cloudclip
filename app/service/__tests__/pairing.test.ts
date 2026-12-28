import { parsePairing } from '../pairing';

const valid = { v: '1', url: 'http://192.168.1.20:8765', token: 'abcdefghijklmnopqrstuvwx' };
test('accepts desktop pairing credentials', () => {
  expect(parsePairing(valid)).toEqual({ enabled: true, url: valid.url, token: valid.token });
});
test.each([
  { url: 'http://example.com' }, { url: 'http://127.0.0.1' },
  { url: 'http://192.168.1.20/clips' }, { url: 'http://user@192.168.1.20' },
  { token: 'bad' }, { token: [valid.token] }, { v: '2' },
])('rejects malformed or non-LAN pairing input %p', patch => {
  expect(() => parsePairing({ ...valid, ...patch })).toThrow();
});
