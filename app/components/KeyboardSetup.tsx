import React, { useEffect, useState } from 'react';
import { AppState, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { keyboard } from '@/service/keyboardNative';
import { useTheme, useThemedStyles } from '@/hooks/useTheme';
import { ThemeTokens } from '@/constants/Colors';

export default function KeyboardSetup() {
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [enabled, setEnabled] = useState(false);
  const nativeKeyboard = keyboard;

  useEffect(() => {
    if (!nativeKeyboard) return;
    const update = () => setEnabled(nativeKeyboard.isEnabled());
    update();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') update();
    });
    return () => subscription.remove();
  }, []);

  if (!nativeKeyboard) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>CloudClip Keyboard</Text>
      <Text style={styles.description}>Enable and select CloudClip Keyboard. Recent shared clips appear in the suggestion row as you type. Tap a suggestion to paste it or complete a matching prefix, or tap Clips for the full history. Hold Clips for a scrolling strip. Tap × to hide suggestions, and Clipboard to show them again. Suggestions stay hidden in private fields. Typed text is never stored or synced by the keyboard.</Text>
      <View style={styles.actions}>
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => nativeKeyboard.openSettings()}>
          <Text style={{ color: theme.onPrimary, fontWeight: '700' }}>{enabled ? 'Keyboard settings' : 'Enable keyboard'}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={!enabled} style={[styles.secondary, !enabled && { opacity: 0.45 }]} onPress={() => nativeKeyboard.showPicker()}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Select keyboard</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (t: ThemeTokens) => StyleSheet.create({
  card: { width: '92%', maxWidth: 1180, alignSelf: 'center', marginVertical: 16, padding: 18, borderWidth: 1, borderColor: t.border, borderRadius: 12, backgroundColor: t.surface },
  title: { fontSize: 19, fontWeight: '700', color: t.text },
  description: { color: t.textMuted, fontSize: 14, lineHeight: 21, marginVertical: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { padding: 12, backgroundColor: t.primaryStrong, borderRadius: 8 },
  secondary: { padding: 12, backgroundColor: t.primarySoft, borderRadius: 8 },
});
