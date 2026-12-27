const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, nativeTheme } = require('electron');
const { HistoryStore } = require('../src/history-store');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudclip-store-'));
const output = path.resolve(__dirname, '../dist/store-screenshots');
fs.mkdirSync(output, { recursive: true });
app.setPath('userData', profile);
const store = new HistoryStore(profile);
store.updateSettings({ monitorClipboard: false, launchAtLogin: false });
for (const text of [
  'Meeting notes: confirm next steps on Friday',
  'https://cclip.cc',
  'Project launch checklist',
  'Bring the design review notes to the afternoon meeting.',
  'Everything you copy, close at hand.',
]) store.addText(text, 'Sample clip');

const timeout = setTimeout(() => app.exit(1), 45000);
app.once('browser-window-created', (_event, window) => {
  window.webContents.once('did-finish-load', async () => {
    try {
      window.setContentSize(1440, 900);
      nativeTheme.themeSource = 'light';
      await window.webContents.executeJavaScript(`new Promise((resolve) => {
        const check = () => document.querySelectorAll('#history-list .history-item').length === 5
          ? resolve() : requestAnimationFrame(check);
        check();
      })`);
      await capture(window, 'clipboard-history.png');
      nativeTheme.themeSource = 'dark';
      await capture(window, 'clipboard-history-dark.png');
      nativeTheme.themeSource = 'light';
      await window.webContents.executeJavaScript("document.querySelector('[data-view=settings]').click()");
      await capture(window, 'settings.png');
      clearTimeout(timeout);
      app.quit();
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});

async function capture(window, filename) {
  await window.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const screenshot = await window.webContents.capturePage();
  const { width, height } = screenshot.getSize();
  if (width < 1366 || height < 768) throw new Error(`Screenshot too small: ${width}x${height}`);
  fs.writeFileSync(path.join(output, filename), screenshot.toPNG());
  console.log(`Captured ${filename} (${width}x${height})`);
}

require('../src/main');
