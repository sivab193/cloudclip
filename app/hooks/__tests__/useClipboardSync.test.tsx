import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';
import useClipboardSync from '../useClipboardSync';
import { auth } from '../../firebaseConfig';
import { apiService } from '../../service/apiService';
import { getMasterKey } from '../../service/keyService';
import { socketService } from '../../service/socketService';
import { CustomClipboard } from '../../service/models';
import * as Clipboard from 'expo-clipboard';
import { getLocalServerConfig, getLocalClips, addLocalClip } from '../../service/localSyncService';
import { getAutoReadSetting, getSyncState, setSyncState } from '../../service/syncEngine';

const mockAuth = { user: { uid: 'a' }, encryptionReady: true, refreshEncryptionReady: jest.fn() };
jest.mock('../../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../../firebaseConfig', () => ({ auth: { currentUser: null } }));
jest.mock('../useDeviceDetails', () => ({ __esModule: true, default: () => ({ deviceId: 'device', deviceName: 'Phone' }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '11111111-1111-4111-8111-111111111111' }));
jest.mock('../../service/apiService', () => ({
  ApiError: class extends Error {},
  apiService: { getClipboards: jest.fn(), createClipboard: jest.fn(), deleteClipboard: jest.fn(), clearAllClipboards: jest.fn() },
}));
jest.mock('../../service/keyService', () => ({ getMasterKey: jest.fn(), getMasterKeyId: () => 'key', lockLocal: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../service/cryptoService', () => ({ isEnvelope: () => false, encryptEntry: () => 'ciphertext', hashText: (text: string) => text }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn(), setStringAsync: jest.fn(), addClipboardListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock('../../service/syncEngine', () => ({ ...jest.requireActual('../../service/syncEngine'), getAutoReadSetting: jest.fn().mockResolvedValue(false), getSyncState: jest.fn(), setSyncState: jest.fn() }));
jest.mock('../../service/localSyncService', () => ({
  getLocalServerConfig: jest.fn().mockResolvedValue({ enabled: false, url: '', token: '' }),
  getLocalClips: jest.fn(), addLocalClip: jest.fn(), deleteLocalClip: jest.fn(), clearLocalClips: jest.fn(),
  onLocalServerChanged: jest.fn(() => () => {}),
}));
jest.mock('../../service/socketService', () => ({ socketService: {
  connect: jest.fn(), disconnect: jest.fn(), onClipboardNew: jest.fn(), onClipboardDeleted: jest.fn(),
  onClipboardCleared: jest.fn(), onEncryptionReset: jest.fn(), onReconnect: jest.fn(),
} }));

const clip = (id: string): CustomClipboard => ({ _id: id, content: id, userId: 'a', deviceId: 'device', deviceName: 'Phone' });
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
};
let renderer: ReactTestRenderer;
let result: ReturnType<typeof useClipboardSync>;
const showAlert = jest.fn();
function Harness() { result = useClipboardSync(showAlert); return null; }
beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.user = { uid: 'a' };
  mockAuth.encryptionReady = true;
  (auth as any).currentUser = mockAuth.user;
  AppState.currentState = 'active';
  jest.mocked(getMasterKey).mockResolvedValue(new Uint8Array(32));
  jest.mocked(apiService.getClipboards).mockResolvedValue([]);
  jest.mocked(getLocalServerConfig).mockResolvedValue({ enabled: false, url: '', token: '' });
  jest.mocked(getAutoReadSetting).mockResolvedValue(false);
  jest.mocked(getSyncState).mockResolvedValue({ lastSyncedHash: null, lastSeenServerId: null });
});

it('refreshes LAN history while open and copies a new desktop clip when automatic sync is enabled', async () => {
  jest.useFakeTimers();
  jest.mocked(getLocalServerConfig).mockResolvedValue({ enabled: true, url: 'http://192.168.1.20:8765', token: 'token' });
  jest.mocked(getLocalClips).mockResolvedValueOnce([]).mockResolvedValue([clip('desktop-copy')]);
  jest.mocked(getAutoReadSetting).mockResolvedValue(true);
  jest.mocked(Clipboard.getStringAsync).mockResolvedValue('');
  await act(async () => { renderer = create(<Harness />); });
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(result.entries[0].content).toBe('desktop-copy');
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('desktop-copy');
  expect(setSyncState).toHaveBeenCalledWith({ lastSyncedHash: 'desktop-copy', lastSeenServerId: 'desktop-copy' }, 'local:http://192.168.1.20:8765');
  await act(async () => renderer.unmount());
  jest.useRealTimers();
});

it('pushes the latest external copy on foreground sync and does not poll while backgrounded', async () => {
  jest.useFakeTimers();
  jest.mocked(getLocalServerConfig).mockResolvedValue({ enabled: true, url: 'http://192.168.1.20:8765', token: 'token' });
  jest.mocked(getLocalClips).mockResolvedValue([]);
  jest.mocked(getAutoReadSetting).mockResolvedValue(true);
  jest.mocked(Clipboard.getStringAsync).mockResolvedValue('external copy');
  jest.mocked(addLocalClip).mockResolvedValue(clip('external copy'));
  await act(async () => { renderer = create(<Harness />); });
  expect(addLocalClip).toHaveBeenCalledWith(expect.anything(), 'external copy', 'Phone');
  AppState.currentState = 'background';
  const requests = jest.mocked(getLocalClips).mock.calls.length;
  await act(async () => { jest.advanceTimersByTime(6000); });
  expect(getLocalClips).toHaveBeenCalledTimes(requests);
  await act(async () => renderer.unmount());
  jest.useRealTimers();
});

it('does not overwrite a local copy made while LAN reconciliation is pending', async () => {
  jest.mocked(getLocalServerConfig).mockResolvedValue({ enabled: true, url: 'http://192.168.1.20:8765', token: 'token' });
  jest.mocked(getLocalClips).mockResolvedValue([clip('desktop-copy')]);
  jest.mocked(getAutoReadSetting).mockResolvedValue(true);
  jest.mocked(getSyncState).mockResolvedValue({ lastSyncedHash: 'before', lastSeenServerId: 'before' });
  jest.mocked(Clipboard.getStringAsync).mockResolvedValueOnce('before').mockResolvedValue('new local copy');
  await act(async () => { renderer = create(<Harness />); });
  expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  expect(setSyncState).not.toHaveBeenCalled();
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); });

it('does not let an old-account fetch block or replace the new account', async () => {
  const oldFetch = deferred<CustomClipboard[]>();
  jest.mocked(apiService.getClipboards).mockReturnValueOnce(oldFetch.promise).mockResolvedValueOnce([clip('new')]);
  await act(async () => { renderer = create(<Harness />); });
  mockAuth.user = { uid: 'b' };
  (auth as any).currentUser = mockAuth.user;
  await act(async () => renderer.update(<Harness />));
  expect(result.entries.map(c => c._id)).toEqual(['new']);
  await act(async () => oldFetch.resolve([clip('old')]));
  expect(result.entries.map(c => c._id)).toEqual(['new']);
});

it('discards a save waiting for a key when encryption is locked and unlocked again', async () => {
  await act(async () => { renderer = create(<Harness />); });
  const oldKey = deferred<Uint8Array>();
  jest.mocked(getMasterKey).mockReturnValueOnce(oldKey.promise);
  const pending = result.save('private text');
  const rejected = expect(pending).rejects.toThrow('Sign in again');
  mockAuth.encryptionReady = false;
  await act(async () => renderer.update(<Harness />));
  mockAuth.encryptionReady = true;
  await act(async () => renderer.update(<Harness />));
  await act(async () => oldKey.resolve(new Uint8Array(32)));
  await rejected;
  expect(apiService.createClipboard).not.toHaveBeenCalled();
});

it('retries an uncertain write with the identical request ID and ciphertext', async () => {
  await act(async () => { renderer = create(<Harness />); });
  jest.mocked(apiService.createClipboard).mockRejectedValueOnce(new TypeError('Network failed')).mockResolvedValueOnce(clip('saved'));
  await act(async () => { expect(await result.save('  preserve whitespace  ')).toBe(true); });
  expect(jest.mocked(apiService.createClipboard).mock.calls[0]).toEqual(jest.mocked(apiService.createClipboard).mock.calls[1]);
  expect(result.entries[0].content).toBe('  preserve whitespace  ');
});

it('coalesces a reconnect during an in-flight fetch into another refresh', async () => {
  const firstFetch = deferred<CustomClipboard[]>();
  jest.mocked(apiService.getClipboards).mockReturnValueOnce(firstFetch.promise).mockResolvedValueOnce([clip('latest')]);
  await act(async () => { renderer = create(<Harness />); });
  const reconnect = jest.mocked(socketService.onReconnect).mock.calls[0][0];
  await act(async () => reconnect());
  await act(async () => firstFetch.resolve([]));
  expect(apiService.getClipboards).toHaveBeenCalledTimes(2);
  expect(result.entries[0]._id).toBe('latest');
});
