const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pairingStatus } = require('../src/pairing');

test('running server supplies an offline PNG QR; stopped server clears it', async () => {
  const running = await pairingStatus({ running: true, url: 'http://192.168.1.20:8765', token: 'abcdefghijklmnopqrstuvwx' });
  assert.match(running.pairingQr, /^data:image\/png;base64,/);
  assert.equal((await pairingStatus({ running: false })).pairingQr, null);
});
