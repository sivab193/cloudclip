import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';
import FileTransfer from '../FileTransfer';
import { getSharedItems, removeSharedItem } from '../../service/shareInbox';
import { fileHistoryClient } from '../../service/fileHistoryService';

jest.setTimeout(15000);

jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({}) }));
jest.mock('../../service/localSyncService', () => ({
  getLocalServerConfig: jest.fn().mockResolvedValue({ enabled: true, url: 'http://192.168.1.20', token: 'token', fileCode: 'code' }),
  onLocalServerChanged: () => () => {},
}));
jest.mock('../../service/shareInbox', () => ({ getSharedItems: jest.fn(), removeSharedItem: jest.fn() }));
jest.mock('../../service/fileHistoryService', () => ({ fileHistoryClient: jest.fn() }));
jest.mock('../../service/fileTransferService', () => ({ MAX_FILE: 10485760 }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class { bytes = async () => new Uint8Array([1, 2]); }, Directory: {} }));

const item = { id: '11111111-1111-4111-8111-111111111111', uri: 'file:///private/inbox/file.bin', name: 'file.bin' };
const send = jest.fn();
const list = jest.fn();
let renderer: ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers(); jest.clearAllMocks();
  AppState.currentState = 'active';
  list.mockResolvedValue([]);
  jest.mocked(fileHistoryClient).mockReturnValue({ list, send } as any);
  jest.mocked(getSharedItems).mockResolvedValue([item]);
  jest.mocked(removeSharedItem).mockResolvedValue(undefined);
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); jest.useRealTimers(); });

test('successful shares upload with a stable ID before removing the local inbox copy', async () => {
  send.mockResolvedValue({ id: 'saved' });
  await act(async () => { renderer = create(<FileTransfer saveText={jest.fn()} />); });
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(send).toHaveBeenCalledWith(item.name, new Uint8Array([1, 2]), item.id);
  expect(removeSharedItem).toHaveBeenCalledWith(item.id);
  expect(send.mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(removeSharedItem).mock.invocationCallOrder[0]);
});

test('offline upload keeps the inbox item for retry and does not repeatedly upload it', async () => {
  send.mockRejectedValue(new Error('Host unavailable'));
  await act(async () => { renderer = create(<FileTransfer saveText={jest.fn()} />); });
  await act(async () => { jest.advanceTimersByTime(5000); });
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(send).toHaveBeenCalledTimes(1);
  expect(removeSharedItem).not.toHaveBeenCalled();
});
