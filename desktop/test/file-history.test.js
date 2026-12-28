const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { HistoryStore } = require('../src/history-store');
const { LocalClipboardServer } = require('../src/local-server');
const { seal, open, MAX_FILE } = require('../src/file-transfer');

test('shared files persist, can be downloaded repeatedly by multiple devices, and can be deleted', async context => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudclip-files-'));
  const key = crypto.randomBytes(32);
  let store = new HistoryStore(root);
  const server = new LocalClipboardServer({
    list: () => store.list(), addFile: (...args) => store.addFile(...args),
    remove: id => store.remove(id), onChange: () => {}, fileHistoryKey: key,
  });
  context.after(async () => { await server.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  const probe = require('node:net').createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  await server.start(port, 'text-token');
  let url = `http://127.0.0.1:${server.port}/file-history`;
  const headers = { Authorization: `Bearer ${crypto.createHash('sha256').update(key).digest('hex')}`, 'Content-Type': 'application/json', Connection: 'close' };
  const bytes = Buffer.from([0, 42, 255]);
  const upload = seal(key, 'photo.jpg', bytes, 'mobile');
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(url, { headers: { Authorization: 'Bearer text-token' } })).status, 401);
  const uploadHeaders = { ...headers, 'X-Upload-Id': crypto.randomUUID() };
  const response = await fetch(url, { headers: uploadHeaders, method: 'POST', body: JSON.stringify(upload) });
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const retry = await fetch(url, { headers: uploadHeaders, method: 'POST', body: JSON.stringify(upload) });
  assert.equal((await retry.json()).id, id);
  const list = async () => JSON.parse(open(key, await (await fetch(url, { headers })).json(), 'desktop').bytes);
  assert.equal((await list())[0].name, 'photo.jpg');
  for (let index = 0; index < 2; index++) {
    const envelope = await (await fetch(`${url}/${id}`, { headers })).json();
    assert.deepEqual(open(key, envelope, 'desktop').bytes, bytes);
  }
  await server.stop();
  store = new HistoryStore(root);
  await server.start(port, 'text-token');
  assert.equal((await list())[0].id, id);
  assert.equal((await fetch(`${url}/${id}`, { method: 'DELETE', headers })).status, 200);
  assert.deepEqual(await list(), []);
  assert.equal((await fetch(`${url}/${id}`, { headers })).status, 404);
  assert.equal(fs.readdirSync(store.captureDirectory).length, 0);
  assert.throws(() => store.addFile('../unsafe', bytes), /Invalid file/);
  assert.throws(() => store.addFile('large.bin', Buffer.alloc(MAX_FILE + 1)), /10 MB/);
});

test('file retention removes bytes and metadata together', context => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudclip-retention-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const store = new HistoryStore(root);
  const item = store.addFile('note.txt', Buffer.from('hello'));
  store.prune(Date.now() + 31 * 86400000);
  assert.equal(store.list().items.length, 0);
  assert.equal(fs.existsSync(item.path), false);
});
