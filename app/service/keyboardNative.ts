import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface KeyboardNativeModule {
  openSettings(): void;
  showPicker(): void;
  isEnabled(): boolean;
  publish(requestId: string, status: string, entriesJson: string): void;
  invalidate(): void;
  sharedItems(): Promise<string>;
  removeSharedItem(id: string): Promise<void>;
}

export const keyboard = Platform.OS === 'android'
  ? requireOptionalNativeModule<KeyboardNativeModule>('CloudClipKeyboard')
  : null;

export const invalidateKeyboardHistory = () => keyboard?.invalidate();
