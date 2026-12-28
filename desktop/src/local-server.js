const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const { MAX_BODY, seal, open } = require('./file-transfer');

const json = (response, status, body) => {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
};

const localAddress = () => {
  const candidates = [];
  for (const interfaces of Object.values(os.networkInterfaces())) {
    candidates.push(...(interfaces || []).filter((entry) => entry.family === 'IPv4' && !entry.internal).map((entry) => entry.address));
  }
  return candidates.find((address) => /^192\.168\./.test(address) || /^10\./.test(address) || /^172\.(1[6-9]|2\d|3[01])\./.test(address))
    || candidates[0] || '127.0.0.1';
};

class LocalClipboardServer {
  constructor({ list, addText, remove, onChange, addFile, fileHistoryKey }) {
    this.list = list;
    this.addText = addText;
    this.remove = remove;
    this.onChange = onChange;
    this.addFile = addFile;
    this.fileHistoryKey = fileHistoryKey;
    this.server = null;
    this.port = null;
    this.token = null;
    this.fileKey = null;
    this.incoming = null;
    this.outgoing = null;
  }

  status() {
    return {
      running: Boolean(this.server),
      url: this.server ? `http://${localAddress()}:${this.port}` : null,
      port: this.port,
      fileCode: this.server ? this.fileKey.toString('base64') : null,
      token: this.server ? this.token : null,
      fileHistoryCode: this.server && this.fileHistoryKey ? this.fileHistoryKey.toString('base64') : null,
    };
  }

  async start(port, token) {
    await this.stop();
    this.port = Math.min(65535, Math.max(1024, Number(port) || 8765));
    this.token = token;
    this.fileKey = crypto.randomBytes(32);
    const server = http.createServer((request, response) => void this.handle(request, response));
    this.server = server;
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(this.port, '0.0.0.0', resolve);
      });
    } catch (error) {
      if (this.server === server) {
        this.server = null;
        this.fileKey = null;
      }
      throw error;
    }
    return this.status();
  }

  async stop() {
    if (!this.server) return this.status();
    const current = this.server;
    this.server = null;
    await new Promise((resolve) => current.close(resolve));
    this.incoming = this.outgoing = this.fileKey = null;
    return this.status();
  }

  authorized(request) {
    return request.headers.authorization === `Bearer ${this.token}`;
  }

  fileStatus() {
    return { incoming: this.incoming?.name ?? null, outgoing: this.outgoing?.name ?? null };
  }

  queueFile(name, bytes) {
    if (!this.server || this.outgoing) throw new Error('Start the server and clear the pending outgoing file first');
    this.outgoing = { name, envelope: seal(this.fileKey, name, bytes, 'desktop'), id: crypto.randomUUID() };
  }

  async handleFiles(request, response) {
    const key = this.fileKey;
    const auth = key && crypto.createHash('sha256').update(key).digest('hex');
    if (!auth || request.headers.authorization !== `Bearer ${auth}`) return json(response, 401, { error: 'Invalid file transfer code' });
    if (request.method === 'GET') return this.outgoing ? json(response, 200, { id: this.outgoing.id, ...this.outgoing.envelope }) : json(response, 404, { error: 'No file waiting' });
    if (request.method === 'DELETE') {
      if (!this.outgoing || this.outgoing.id !== request.headers['x-file-id']) return json(response, 409, { error: 'File changed' });
      this.outgoing = null;
      return json(response, 200, { ok: true });
    }
    if (request.method !== 'POST') return json(response, 405, { error: 'Method not allowed' });
    if (this.incoming) return json(response, 409, { error: 'Desktop must save or discard the previous file first' });
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY) return json(response, 413, { error: 'File too large' });
        chunks.push(chunk);
      }
      const file = open(key, JSON.parse(Buffer.concat(chunks).toString()), 'mobile');
      if (key !== this.fileKey || !this.server || this.incoming) return json(response, 409, { error: 'File transfer changed' });
      this.incoming = file;
      return json(response, 201, { ok: true });
    } catch {
      return json(response, 400, { error: 'Invalid encrypted file' });
    }
  }

  async handle(request, response) {
    if (request.method === 'GET' && request.url === '/health') return json(response, 200, { ok: true, name: 'CloudClip' });
    if (request.url === '/files') return this.handleFiles(request, response);
    if (request.url === '/file-history' || request.url?.startsWith('/file-history/')) return this.handleFileHistory(request, response);
    if (!this.authorized(request)) return json(response, 401, { error: 'Pairing token required' });
    if (request.method === 'GET' && request.url === '/clips') {
      const items = this.list().items.filter((item) => item.type === 'text').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 100).map((item) => ({ ...item, content: item.text }));
      return json(response, 200, items);
    }
    if (request.method === 'POST' && request.url === '/clips') {
      let raw = '';
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 1_000_000) return json(response, 413, { error: 'Clip is too large' });
      }
      try {
        const body = JSON.parse(raw || '{}');
        if (typeof body.text !== 'string' || !body.text.trim()) return json(response, 400, { error: 'Text is required' });
        const item = this.addText(body.text, body.deviceName ? `LAN · ${String(body.deviceName).slice(0, 80)}` : 'LAN');
        this.onChange();
        return json(response, 201, { ...item, content: item.text });
      } catch { return json(response, 400, { error: 'Invalid JSON' }); }
    }
    if (request.method === 'DELETE' && request.url === '/clips') {
      this.list().items.filter((item) => item.type === 'text').forEach((item) => this.remove(item.id));
      this.onChange();
      return json(response, 200, { ok: true });
    }
    const match = request.method === 'DELETE' && request.url?.match(/^\/clips\/([^/]+)$/);
    if (match) {
      const removed = this.remove(decodeURIComponent(match[1]));
      this.onChange();
      return json(response, removed ? 200 : 404, { ok: Boolean(removed) });
    }
    return json(response, 404, { error: 'Not found' });
  }

  async handleFileHistory(request, response) {
    const key = this.fileHistoryKey;
    if (!key || request.headers.authorization !== `Bearer ${crypto.createHash('sha256').update(key).digest('hex')}`) return json(response, 401, { error: 'Invalid file history code. Scan the desktop QR again.' });
    const items = () => this.list().items.filter(item => item.type === 'file');
    if (request.url === '/file-history' && request.method === 'GET') {
      const metadata = items().map(({ id, name, size, createdAt, source }) => ({ id, name, size, createdAt, source }));
      return json(response, 200, seal(key, 'history.json', Buffer.from(JSON.stringify(metadata)), 'desktop'));
    }
    if (request.url === '/file-history' && request.method === 'POST') {
      try {
        const chunks = []; let size = 0;
        for await (const chunk of request) {
          size += chunk.length;
          if (size > MAX_BODY) return json(response, 413, { error: 'File too large' });
          chunks.push(chunk);
        }
        const file = open(key, JSON.parse(Buffer.concat(chunks).toString()), 'mobile');
        if (!this.server) return json(response, 409, { error: 'Server stopped' });
        const uploadId = request.headers['x-upload-id'];
        if (uploadId && (typeof uploadId !== 'string' || !/^[a-f0-9-]{36}$/.test(uploadId))) return json(response, 400, { error: 'Invalid upload ID' });
        const item = this.addFile(file.name, file.bytes, 'Shared from mobile', uploadId || null);
        this.onChange();
        return json(response, 201, { id: item.id });
      } catch (error) { return json(response, 400, { error: error.message || 'Invalid encrypted file' }); }
    }
    const match = request.url?.match(/^\/file-history\/([a-f0-9-]{36})$/);
    const item = match && items().find(item => item.id === match[1]);
    if (!item) return json(response, 404, { error: 'File no longer available' });
    if (request.method === 'DELETE') {
      this.remove(item.id); this.onChange();
      return json(response, 200, { ok: true });
    }
    if (request.method === 'GET') {
      try { return json(response, 200, seal(key, item.name, require('node:fs').readFileSync(item.path), 'desktop')); }
      catch { return json(response, 404, { error: 'File no longer available' }); }
    }
    return json(response, 405, { error: 'Method not allowed' });
  }
}

module.exports = { LocalClipboardServer, localAddress };
