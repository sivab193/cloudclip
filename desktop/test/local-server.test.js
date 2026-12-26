const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { LocalClipboardServer } = require('../src/local-server');

const freePort = () => new Promise((resolve) => {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

test('local server requires a token and shares text clips', async (context) => {
  const items = [];
  const server = new LocalClipboardServer({
    list: () => ({ items }),
    addText: (text, source) => { const item = { id: String(items.length + 1), type: 'text', text, content: text, source }; items.unshift(item); return item; },
    remove: (id) => { const index = items.findIndex((item) => item.id === id); if (index < 0) return false; items.splice(index, 1); return true; },
    onChange: () => {},
  });
  context.after(() => server.stop());
  const port = await freePort();
  await server.start(port, 'pair-me');
  const url = `http://127.0.0.1:${port}`;
  assert.equal((await fetch(`${url}/clips`)).status, 401);
  const created = await fetch(`${url}/clips`, { method: 'POST', headers: { Authorization: 'Bearer pair-me', 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'hello', deviceName: 'Android' }) });
  assert.equal(created.status, 201);
  const clips = await (await fetch(`${url}/clips`, { headers: { Authorization: 'Bearer pair-me' } })).json();
  assert.equal(clips[0].text, 'hello');
  assert.equal((await fetch(`${url}/clips/1`, { method: 'DELETE', headers: { Authorization: 'Bearer pair-me' } })).status, 200);
});

test('encrypted binary files transfer in both directions and require the separate code', async (context) => {
  const crypto = require('node:crypto');
  const { seal, open } = require('../src/file-transfer');
  const server = new LocalClipboardServer({});
  context.after(() => server.stop());
  const port = await freePort();
  const status = await server.start(port, 'text-token');
  const url = `http://127.0.0.1:${port}/files`;
  const key = Buffer.from(status.fileCode, 'base64');
  const headers = { Authorization: `Bearer ${crypto.createHash('sha256').update(key).digest('hex')}`, 'Content-Type': 'application/json' };
  const bytes = Buffer.from([0, 1, 255, 17]);
  const envelope = seal(key, 'test.bin', bytes, 'mobile');
  assert.equal((await fetch(url, { headers: { Authorization: 'Bearer text-token' } })).status, 401);
  const upload = (body) => fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal((await upload(seal(crypto.randomBytes(32), 'test.bin', bytes, 'mobile'))).status, 400);
  assert.equal((await upload(envelope)).status, 201);
  assert.deepEqual(server.incoming.bytes, bytes);
  assert.equal((await upload(envelope)).status, 409);
  server.queueFile('return.bin', bytes);
  const download = await (await fetch(url, { headers })).json();
  assert.deepEqual(open(key, download, 'desktop'), { name: 'return.bin', bytes });
  assert.equal((await fetch(url, { method: 'DELETE', headers: { ...headers, 'X-File-Id': download.id } })).status, 200);
  assert.equal((await fetch(url, { headers })).status, 404);
  await server.stop();
  assert.deepEqual(server.fileStatus(), { incoming: null, outgoing: null });
});

test('file transfer supports the size limit, rejects invalid input, and resets on restart', async (context) => {
  const crypto = require('node:crypto');
  const { MAX_FILE, seal, open } = require('../src/file-transfer');
  const server = new LocalClipboardServer({});
  context.after(() => server.stop());
  const port = await freePort();
  const status = await server.start(port, 'text-token');
  const url = `http://127.0.0.1:${port}/files`;
  const key = Buffer.from(status.fileCode, 'base64');
  const headers = { Authorization: `Bearer ${crypto.createHash('sha256').update(key).digest('hex')}`, 'Content-Type': 'application/json', Connection: 'close' };
  const bytes = Buffer.alloc(MAX_FILE, 0xa5);
  assert.throws(() => server.queueFile('large.bin', Buffer.alloc(MAX_FILE + 1)), /10 MB/);
  assert.throws(() => server.queueFile('../invalid', Buffer.alloc(0)), /filename/);
  server.queueFile('max.bin', bytes);
  const download = await (await fetch(url, { headers })).json();
  assert.deepEqual(open(key, download, 'desktop').bytes, bytes);
  assert.equal((await fetch(url, { method: 'DELETE', headers: { ...headers, 'X-File-Id': 'stale' } })).status, 409);
  assert.equal((await fetch(url, { method: 'POST', headers, body: JSON.stringify(seal(key, 'max.bin', bytes, 'mobile')) })).status, 201);
  assert.deepEqual(server.incoming.bytes, bytes);
  const restarted = await server.start(port, 'text-token');
  assert.notEqual(restarted.fileCode, status.fileCode);
  assert.deepEqual(server.fileStatus(), { incoming: null, outgoing: null });
  assert.equal((await fetch(url, { headers })).status, 401);
});
