import React, { useState } from 'react';
import { View, Text, Button, StyleSheet, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { parsePairing } from '@/service/pairing';
import { setLocalServerConfig, testLocalServer } from '@/service/localSyncService';
import { useTheme } from '@/hooks/useTheme';

export default function PairDevice() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  let config: ReturnType<typeof parsePairing> | undefined;
  let error = '';
  try { config = parsePairing(params); } catch (e) { error = e instanceof Error ? e.message : 'Invalid pairing QR.'; }
  const connect = async () => {
    if (!config || busy) return;
    setBusy(true); setMessage('');
    try {
      await testLocalServer(config);
      await setLocalServerConfig(config);
      // Dismiss the previous home screen so it loads the new configuration.
      router.dismissAll();
      router.replace('/');
    } catch { setMessage('Could not connect. Check that the server is running and both devices are on the same Wi-Fi.'); }
    finally { setBusy(false); }
  };
  return <View style={[styles.container, { backgroundColor: t.background }]}>
    <Text style={[styles.title, { color: t.text }]}>Pair with CloudClip</Text>
    <Text style={{ color: t.text }}>{error || `Connect to ${config?.url}? This replaces your saved desktop connection. Only pair with a computer you trust. Text history uses HTTP on your local network.`}</Text>
    {Platform.OS === 'web' ? <Text style={{ color: t.text }}>Open this QR in the installed CloudClip mobile app to pair.</Text> : <Button title={busy ? 'Connecting…' : 'Pair device'} disabled={!config || busy} onPress={connect} />}
    <Text accessibilityLiveRegion="polite" style={{ color: t.text }}>{message}</Text>
    <Button title="Cancel" onPress={() => router.replace('/')} />
  </View>;
}
const styles = StyleSheet.create({ container: { flex: 1, justifyContent: 'center', padding: 24, gap: 20 }, title: { fontSize: 24, fontWeight: '600' } });
