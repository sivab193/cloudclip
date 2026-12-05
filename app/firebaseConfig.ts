import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, Auth } from 'firebase/auth';
import { Platform } from 'react-native';
// @ts-ignore — exported by the react-native bundle of firebase/auth, which
// Metro resolves at build time; the web type declarations don't include it.
import { getReactNativePersistence } from 'firebase/auth';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';
import { localOnly } from './config/buildMode';

// Expo evaluates route modules while rendering static web pages. That render
// cannot sign in, and must not depend on deployment-only Firebase variables.
// The browser still receives its configured key and will fail visibly if the
// deployment omitted it rather than silently using a dummy Firebase project.
const staticWebRender = Platform.OS === 'web' && typeof window === 'undefined';
const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || (staticWebRender || localOnly ? 'local-render-only' : undefined),
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);

let auth: Auth;
if (Platform.OS === 'web') {
    auth = getAuth(app);
} else {
    auth = initializeAuth(app, {
        persistence: getReactNativePersistence(ReactNativeAsyncStorage)
    });
}

export { app, auth };
