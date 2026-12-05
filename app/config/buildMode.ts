import { Platform } from 'react-native';

export const localOnly = Platform.OS === 'android' && process.env.EXPO_PUBLIC_LOCAL_ONLY === 'true';
