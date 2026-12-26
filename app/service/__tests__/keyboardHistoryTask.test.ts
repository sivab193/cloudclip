jest.mock('../../firebaseConfig', () => ({ auth: {
  currentUser: { uid: 'owner' },
  authStateReady: jest.fn().mockResolvedValue(undefined),
} }));
jest.mock('../keyboardNative', () => ({ keyboard: { publish: jest.fn() } }));
jest.mock('../apiService', () => ({ apiService: { getClipboards: jest.fn() }, ApiError: Error }));
jest.mock('../keyService', () => ({ getMasterKey: jest.fn(), getMasterKeyId: jest.fn() }));
jest.mock('../localSyncService', () => ({ getLocalServerConfig: jest.fn(), getLocalClips: jest.fn() }));

import { auth } from '../../firebaseConfig';
import { apiService } from '../apiService';
import { encryptEntry, generateMasterKey } from '../cryptoService';
import { getMasterKey, getMasterKeyId } from '../keyService';
import { getLocalClips, getLocalServerConfig } from '../localSyncService';
import { keyboard } from '../keyboardNative';
import { refreshKeyboardHistory } from '../keyboardHistoryTask';
import { CustomClipboard } from '../models';

const clip = (content: string): CustomClipboard => ({
  content, userId: 'owner', deviceId: 'desktop', deviceName: 'Desktop',
});
const request = { requestId: 'input-session' };
const publish = keyboard!.publish;

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(auth, { currentUser: { uid: 'owner' } });
  jest.mocked(getLocalServerConfig).mockResolvedValue({ enabled: false, url: '', token: '' });
  jest.mocked(getMasterKeyId).mockReturnValue('key-id');
});

it('decrypts shared history and skips unreadable ciphertext', async () => {
  const key = generateMasterKey();
  jest.mocked(getMasterKey).mockResolvedValue(key);
  jest.mocked(apiService.getClipboards).mockResolvedValue([
    clip(encryptEntry(key, 'shared text')),
    clip(encryptEntry(generateMasterKey(), 'unreadable')),
  ]);
  await refreshKeyboardHistory(request);
  expect(getMasterKey).toHaveBeenCalledWith(true);
  expect(publish).toHaveBeenCalledWith(request.requestId, 'ready', JSON.stringify([{ content: 'shared text', deviceName: 'Desktop' }]));
});

it('discards cloud results after the active account changes', async () => {
  jest.mocked(getMasterKey).mockResolvedValue(generateMasterKey());
  jest.mocked(apiService.getClipboards).mockImplementation(async () => {
    Object.assign(auth, { currentUser: { uid: 'new-owner' } });
    return [clip('previous account text')];
  });
  await refreshKeyboardHistory(request);
  expect(publish).toHaveBeenCalledWith(request.requestId, 'locked', '[]');
});

it('does not fetch history while cloud encryption is locked', async () => {
  jest.mocked(getMasterKey).mockResolvedValue(null);
  await refreshKeyboardHistory(request);
  expect(apiService.getClipboards).not.toHaveBeenCalled();
  expect(publish).toHaveBeenCalledWith(request.requestId, 'locked', '[]');
});

it('uses paired desktop history without requiring a cloud account', async () => {
  Object.assign(auth, { currentUser: null });
  const config = { enabled: true, url: 'http://desktop:8765', token: 'pair' };
  jest.mocked(getLocalServerConfig).mockResolvedValue(config);
  jest.mocked(getLocalClips).mockResolvedValue([clip('local text')]);
  await refreshKeyboardHistory(request);
  expect(getLocalClips).toHaveBeenCalledWith(config);
  expect(apiService.getClipboards).not.toHaveBeenCalled();
  expect(publish).toHaveBeenCalledWith(request.requestId, 'ready', JSON.stringify([{ content: 'local text', deviceName: 'Desktop' }]));
});

it('labels direct desktop clips when the local server does not include a device name', async () => {
  const config = { enabled: true, url: 'http://desktop:8765', token: 'pair' };
  jest.mocked(getLocalServerConfig).mockResolvedValue(config);
  jest.mocked(getLocalClips).mockResolvedValue([{ ...clip('local clip'), deviceName: '' }]);
  await refreshKeyboardHistory(request);
  expect(publish).toHaveBeenCalledWith(request.requestId, 'ready', JSON.stringify([{ content: 'local clip', deviceName: 'Paired desktop' }]));
});
