import React, { useState, useCallback } from 'react';
import { ScrollView, View, Text, TextInput, Button, Switch } from 'react-native';
import { useFocusEffect } from 'expo-router';
import KeyboardSetup from '@/components/KeyboardSetup';
import { getLocalServerConfig, setLocalServerConfig, testLocalServer } from '@/service/localSyncService';
import { getAutoReadSetting, setAutoReadSetting } from '@/service/syncEngine';
import { useTheme } from '@/hooks/useTheme';

export default function Settings() {
  const t = useTheme();
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [fileCode, setFileCode] = useState('');
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useFocusEffect(useCallback(() => {
    let active = true;
    void getLocalServerConfig().then(c => { if (active) { setUrl(c.url); setToken(c.token); setFileCode(c.fileCode || ''); } });
    void getAutoReadSetting().then(value => { if (active) setAuto(value); });
    return () => { active = false; };
  }, []));
  const connect = async () => {
    setBusy(true); setMessage('');
    try {
      const config = { enabled: true, url: url.trim().replace(/\/+$/, ''), token: token.trim(), fileCode: fileCode.trim() };
      if (!/^https?:\/\/[^\s]+$/i.test(config.url) || !config.token) throw new Error('Enter a server URL and pairing token.');
      if (config.fileCode && !/^[A-Za-z0-9+/]{43}=$/.test(config.fileCode)) throw new Error('Enter the complete file history code or scan the desktop QR.');
      await testLocalServer(config);
      await setLocalServerConfig(config);
      setMessage('Connected. Sync is ready.');
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Connection failed'); }
    finally { setBusy(false); }
  };
  const input = { color: t.text, borderColor: t.border, borderWidth: 1, borderRadius: 8, padding: 12 };
  return <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 52, gap: 20, backgroundColor: t.background, flexGrow: 1 }}>
    <Text style={{ color: t.text, fontSize: 28, fontWeight: '700' }}>Settings</Text>
    <View style={{ gap: 12 }}>
      <Text style={{ color: t.text, fontSize: 20, fontWeight: '600' }}>Desktop connection</Text>
      <Text style={{ color: t.textMuted }}>Scan the QR in desktop Settings with your camera, or enter its details here. Keep both devices on the same trusted Wi-Fi.</Text>
      <TextInput accessibilityLabel="Server URL" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} placeholder="Server URL" placeholderTextColor={t.placeholder} style={input} />
      <TextInput accessibilityLabel="Pairing token" value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Pairing token" placeholderTextColor={t.placeholder} style={input} />
      <TextInput accessibilityLabel="File history code" value={fileCode} onChangeText={setFileCode} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="File history code (or scan the QR)" placeholderTextColor={t.placeholder} style={input} />
      <Button title={busy ? 'Connecting…' : 'Save & test connection'} disabled={busy} onPress={connect} />
      <Button title="Disconnect" disabled={busy} onPress={async () => { await setLocalServerConfig({ enabled: false, url: '', token: '' }); setUrl(''); setToken(''); setFileCode(''); setMessage('Disconnected.'); }} />
    </View>
    <View style={{ gap: 12 }}>
      <Text style={{ color: t.text, fontSize: 20, fontWeight: '600' }}>Automatic clipboard sync</Text>
      <Text style={{ color: t.textMuted }}>While CloudClip is open, save new clipboard text to your paired device and copy new remote clips into this clipboard. On returning from another app, the latest local copy is saved first. Android prevents ordinary apps from reading other apps’ clipboard in the background. Use Share → CloudClip to save text and files directly.</Text>
      <Switch accessibilityLabel="Automatic clipboard sync while open" value={auto} onValueChange={async value => { try { await setAutoReadSetting(value); setAuto(value); } catch { setMessage('Could not save preference.'); } }} />
    </View>
    <KeyboardSetup />
    <Text accessibilityLiveRegion="polite" style={{ color: t.text }}>{message}</Text>
  </ScrollView>;
}
