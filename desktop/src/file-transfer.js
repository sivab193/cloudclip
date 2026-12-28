const crypto = require('node:crypto');
const MAX_FILE = 10 * 1024 * 1024;
const MAX_BODY = 19 * 1024 * 1024;
const safeName = (name) => typeof name === 'string' && name.length <= 255 && name.length > 0 && !/[\\/\x00-\x1f<>:"|?*]/.test(name) && !/^\.+$/.test(name);

function seal(key, name, bytes, direction) {
  if (!safeName(name) || bytes.length > MAX_FILE) throw new Error('Invalid filename or file exceeds 10 MB');
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const data = Buffer.concat([cipher.update(JSON.stringify({ name, data: bytes.toString('base64'), direction })), cipher.final(), cipher.getAuthTag()]);
  return { nonce: nonce.toString('base64'), wrapped: data.toString('base64') };
}
function open(key, envelope, direction) {
  const nonce = Buffer.from(envelope.nonce, 'base64');
  const data = Buffer.from(envelope.wrapped, 'base64');
  if (nonce.length !== 12 || data.length < 16 || data.length > MAX_BODY) throw new Error('Invalid encrypted file');
  const cipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
  cipher.setAuthTag(data.subarray(-16));
  const payload = JSON.parse(Buffer.concat([cipher.update(data.subarray(0, -16)), cipher.final()]).toString());
  if (!safeName(payload.name) || typeof payload.data !== 'string' || payload.direction !== direction) throw new Error('Invalid file');
  const bytes = Buffer.from(payload.data, 'base64');
  if (bytes.length > MAX_FILE) throw new Error('File exceeds 10 MB');
  return { name: payload.name, bytes };
}
module.exports = { MAX_FILE, MAX_BODY, seal, open, safeName };
