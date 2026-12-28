const QRCode = require('qrcode');

async function pairingStatus(status) {
  if (!status.running) return { ...status, pairingQr: null };
  const params = new URLSearchParams({ v: '1', url: status.url, token: status.token });
  if (status.fileHistoryCode) params.set('fileCode', status.fileHistoryCode);
  return { ...status, pairingQr: await QRCode.toDataURL(`cloudclip://pair?${params}`, { width: 320, margin: 4, errorCorrectionLevel: 'M' }) };
}

module.exports = { pairingStatus };
