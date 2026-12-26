import { AppRegistry, Platform } from 'react-native';
import { auth } from '../firebaseConfig';
import { apiService, ApiError } from './apiService';
import { getMasterKey, getMasterKeyId } from './keyService';
import { decryptEntry, isEnvelope } from './cryptoService';
import { getLocalClips, getLocalServerConfig } from './localSyncService';
import { keyboard } from './keyboardNative';
import { localOnly } from '../config/buildMode';

export async function refreshKeyboardHistory({ requestId }: { requestId: string }) {
  const nativeKeyboard = keyboard;
  if (!nativeKeyboard) return;
  const publish = (status: string, entries: { content: string; deviceName: string }[] = []) =>
    nativeKeyboard.publish(requestId, status, JSON.stringify(entries));
  try {
    const local = await getLocalServerConfig();
    if (local.enabled && local.url && local.token) {
      const entries = await getLocalClips(local);
      const current = await getLocalServerConfig();
      if (JSON.stringify(current) !== JSON.stringify(local)) return publish('locked');
      return publish('ready', entries.slice(0, 100).map(({ content, deviceName }) => ({ content, deviceName: deviceName || 'Paired desktop' })));
    }
    if (localOnly) return publish('locked');
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return publish('locked');
    const key = await getMasterKey(true);
    if (!key || auth.currentUser !== user) return publish('locked');
    const clips = await apiService.getClipboards(100);
    if (auth.currentUser !== user) return publish('locked');
    getMasterKeyId(key);
    const entries = clips.flatMap(({ content, deviceName }) => {
      if (!isEnvelope(content)) return [{ content, deviceName }];
      try { return [{ content: decryptEntry(key, content), deviceName }]; }
      catch { return []; }
    });
    publish('ready', entries);
  } catch (error) {
    publish(error instanceof ApiError && (error.status === 401 || error.status === 403) ? 'locked' : 'error');
  }
}

if (Platform.OS === 'android') {
  AppRegistry.registerHeadlessTask('CloudClipKeyboardHistory', () => refreshKeyboardHistory);
}
