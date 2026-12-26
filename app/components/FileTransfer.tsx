import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import { useTheme } from '@/hooks/useTheme';
import { fileClient, MAX_FILE } from '@/service/fileTransferService';

export default function FileTransfer({ url }: { url: string }) {
  const t = useTheme();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'File transfer failed'); }
    finally { setBusy(false); }
  };
  const send = () => run(async () => {
    const client = fileClient(url, code);
    const selection = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (selection.canceled) return;
    const asset = selection.assets[0];
    const file = new File(asset.uri);
    try {
      if ((asset.size ?? file.size ?? 0) > MAX_FILE) throw new Error('File exceeds 10 MB');
      await client.send(asset.name, await file.bytes());
      setMessage('File sent. Save it in desktop CloudClip Settings.');
    } finally { if (file.exists) file.delete(); }
  });
  const receive = () => run(async () => {
    const client = fileClient(url, code);
    const file = await client.receive();
    let directory: Directory;
    try { directory = await Directory.pickDirectoryAsync(); }
    catch (error) {
      if (error instanceof Error && /cancelled by the user/i.test(error.message)) {
        setMessage('Save cancelled. The file is still waiting on the desktop.');
        return;
      }
      throw error;
    }
    if (directory.list().some(item => item.name === file.name)) throw new Error('A file with that name already exists. Choose another folder.');
    const destination = directory.createFile(file.name, 'application/octet-stream');
    try { destination.write(file.bytes); }
    catch (error) { destination.delete(); throw error; }
    setMessage(`Saved ${file.name}`);
    try { await client.acknowledge(file.id); }
    catch { setMessage(`Saved ${file.name}. Desktop could not confirm receipt; discard the pending file there.`); }
  });
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
    <Text style={[styles.title, { color: t.text }]}>Encrypted file transfer</Text>
    <Text style={{ color: t.textMuted }}>Send or receive one file at a time, up to 10 MB. Enter the full file transfer code from desktop Settings. To receive a file, choose Documents or another writable folder.</Text>
    <TextInput value={code} onChangeText={value => { setCode(value); setMessage(''); }} editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="File transfer code" accessibilityLabel="File transfer code" placeholderTextColor={t.placeholder} style={[styles.input, { color: t.text, borderColor: t.border }]} />
    <Button title="Choose and send file" onPress={send} disabled={busy || !code.trim()} />
    <Button title="Receive desktop file" onPress={receive} disabled={busy || !code.trim()} />
    <Text accessibilityLiveRegion="polite" style={{ color: t.text }}>{busy ? 'Working…' : message}</Text>
  </View>;
}
const styles = StyleSheet.create({ card: { padding: 18, borderRadius: 12, borderWidth: 1, gap: 12, marginBottom: 16 }, title: { fontSize: 18, fontWeight: '700' }, input: { padding: 12, borderWidth: 1, borderRadius: 8 } });
