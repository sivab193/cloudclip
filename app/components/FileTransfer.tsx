import React, { useEffect, useState, useRef } from 'react';
import { View, Text, Button, StyleSheet, AppState } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import { useTheme } from '@/hooks/useTheme';
import { fileHistoryClient, HistoryFile } from '@/service/fileHistoryService';
import { getLocalServerConfig, onLocalServerChanged, LocalServerConfig } from '@/service/localSyncService';
import { getSharedItems, removeSharedItem, SharedItem } from '@/service/shareInbox';
import { MAX_FILE } from '@/service/fileTransferService';

export default function FileTransfer({ saveText }: { saveText: (text: string) => Promise<boolean> }) {
  const t = useTheme();
  const [config, setConfig] = useState<LocalServerConfig | null>(null);
  const [files, setFiles] = useState<HistoryFile[]>([]);
  const [pending, setPending] = useState<SharedItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const refreshing = useRef(false);
  const generation = useRef(0);
  const configRef = useRef(config); configRef.current = config;
  const saveRef = useRef(saveText); saveRef.current = saveText;
  const attempted = useRef(new Map<string, number>());
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const refresh = async () => {
    if (AppState.currentState !== 'active' || refreshing.current) return;
    refreshing.current = true;
    try {
      const current = configRef.current;
      const version = generation.current;
      const shared = await getSharedItems();
      setPending(shared);
      if (current?.enabled && current.fileCode) {
        try {
          const result = await fileHistoryClient(current).list();
          if (version === generation.current) setFiles(result);
        } catch (e) { if (version === generation.current) setMessage(e instanceof Error ? e.message : 'File history unavailable'); }
      }
      if (lock.current || version !== generation.current || AppState.currentState !== 'active') return;
      // Sharing into CloudClip is an explicit request to add these items.
      for (const item of shared) {
        const previous = attempted.current.get(item.id);
        if (previous !== undefined && Date.now() - previous < 30000) continue;
        if (!current?.enabled || (!item.text && !current.fileCode)) continue;
        attempted.current.set(item.id, Date.now());
        await upload(item);
        if (version !== generation.current) break;
      }
    } finally { refreshing.current = false; }
  };
  refreshRef.current = refresh;
  useEffect(() => {
    let active = true;
    const change = (value: LocalServerConfig) => { generation.current++; configRef.current = value; setConfig(value); setFiles([]); attempted.current.clear(); };
    void getLocalServerConfig().then(value => { if (active) change(value); });
    const unsubscribe = onLocalServerChanged(change);
    const subscription = AppState.addEventListener('change', value => { if (value === 'active') void refreshRef.current().catch(() => {}); });
    const timer = setInterval(() => { void refreshRef.current().catch(() => {}); }, 5000);
    void refreshRef.current().catch(() => {});
    return () => { active = false; generation.current++; unsubscribe(); subscription.remove(); clearInterval(timer); };
  }, []);
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return;
    generation.current++;
    lock.current = true; setBusy(true); setMessage('');
    try { await action(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Transfer failed. Your shared item is kept for retry.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const upload = async (item: SharedItem) => run(async () => {
    const version = generation.current;
    if (item.text) {
      if (!await saveRef.current(item.text)) throw new Error('Could not save text. Retry when connected.');
    } else {
      const current = configRef.current;
      if (!current) throw new Error('Connect a device in Settings first.');
      const client = fileHistoryClient(current);
      if (!item.uri || !item.name) throw new Error('Shared file is unavailable.');
      await client.send(item.name, await new File(item.uri).bytes(), item.id);
    }
    await removeSharedItem(item.id);
    setPending(await getSharedItems());
    setMessage('Added to shared history.');
    const current = configRef.current;
    if (current?.fileCode && version === generation.current) {
      const result = await fileHistoryClient(current).list();
      if (version === generation.current) setFiles(result);
    }
  });
  const choose = () => run(async () => {
    if (!config) throw new Error('Connect a device in Settings first.');
    const client = fileHistoryClient(config);
    const version = generation.current;
    const selection = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (selection.canceled) return;
    const asset = selection.assets[0];
    const file = new File(asset.uri);
    try {
      if ((asset.size ?? file.size ?? 0) > MAX_FILE) throw new Error('File exceeds 10 MB');
      await client.send(asset.name, await file.bytes());
      const result = await client.list();
      if (version === generation.current) setFiles(result);
      setMessage('Added to shared history.');
    } finally { if (file.exists) file.delete(); }
  });
  const receive = (item: HistoryFile) => run(async () => {
    if (!config) return;
    const file = await fileHistoryClient(config).receive(item.id);
    const directory = await Directory.pickDirectoryAsync();
    if (directory.list().some(entry => entry.name === file.name)) throw new Error('A file with that name exists. Choose another folder.');
    const destination = directory.createFile(file.name, 'application/octet-stream');
    try { destination.write(file.bytes); } catch (e) { destination.delete(); throw e; }
    setMessage(`Saved ${file.name}. It remains available on your other devices.`);
  });
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
    <Text style={[styles.title, { color: t.text }]}>Files & shared items</Text>
    <Text style={{ color: t.textMuted }}>Share from your gallery or file manager to CloudClip, or add a file here. Files up to 10 MB stay in desktop history until deleted or retention expires. Keep the host running to access them.</Text>
    <Button title="Add file" onPress={choose} disabled={busy || !config?.enabled} />
    {pending.map(item => <View key={item.id} style={styles.row}>
      <Text style={{ color: t.text }}>{item.name || item.text?.slice(0, 100)} — waiting to sync</Text>
      <Button title="Retry" disabled={busy} onPress={() => { void upload(item); }} />
      <Button title="Discard" disabled={busy} onPress={() => { void run(async () => { await removeSharedItem(item.id); setPending(await getSharedItems()); }); }} />
    </View>)}
    {files.map(item => <View key={item.id} style={styles.row}>
      <Text style={{ color: t.text }}>{item.name} · {Math.ceil(item.size / 1024)} KB</Text>
      <Button title="Save a copy" disabled={busy} onPress={() => { void receive(item); }} />
      <Button title="Delete from history" disabled={busy} onPress={() => { void run(async () => { if (!config) return; const client = fileHistoryClient(config); await client.remove(item.id); setFiles(await client.list()); }); }} />
    </View>)}
    {!files.length && <Text style={{ color: t.textMuted }}>No shared files yet.</Text>}
    <Text accessibilityLiveRegion="polite" style={{ color: t.text }}>{busy ? 'Working…' : message}</Text>
  </View>;
}
const styles = StyleSheet.create({ card: { padding: 18, borderRadius: 12, borderWidth: 1, gap: 12, marginVertical: 16 }, title: { fontSize: 18, fontWeight: '700' }, row: { gap: 6, paddingVertical: 10 } });
