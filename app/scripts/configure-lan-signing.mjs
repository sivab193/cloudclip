import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../android/app/build.gradle', import.meta.url);
const source = readFileSync(path, 'utf8');
const debugConfig = '    signingConfigs {\n        debug {';
const releaseConfig = 'signingConfig signingConfigs.debug';
const runNumber = Number.parseInt(process.env.ANDROID_BUILD_NUMBER || '', 10);

if (!source.includes(debugConfig) || source.split(releaseConfig).length !== 3 ||
    !Number.isSafeInteger(runNumber) || runNumber < 1 || runNumber > 1000000000 ||
    !/versionCode 1\b/.test(source)) {
  throw new Error('Expo changed the Android Gradle template; review release signing before building.');
}

const signed = source
  .replace(debugConfig, `    signingConfigs {
        lanRelease {
            storeFile file(System.getenv('ANDROID_KEYSTORE_FILE'))
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }
        debug {`)
  .replace(/(release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.lanRelease')
  .replace(/versionCode 1\b/, `versionCode ${100000 + runNumber}`);

if (signed === source || !signed.includes('signingConfig signingConfigs.lanRelease')) {
  throw new Error('Could not configure LAN release signing.');
}
writeFileSync(path, signed);
