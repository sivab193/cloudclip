const list = document.querySelector('#history-list');
const empty = document.querySelector('#empty');
const search = document.querySelector('#search');
const status = document.querySelector('#status');
const isWindows = window.cloudclip.platform === 'win32';
const isLinux = window.cloudclip.platform === 'linux';
const isMac = !isWindows && !isLinux;
if (!isMac) {
  const replacements = [['⌘⇧V', isLinux ? 'Ctrl+Shift+V' : 'Win+V'], ['⌘⇧3', 'Ctrl+Shift+3'], ['⌘⇧4', 'Ctrl+Shift+4'], ['⌘⇧5', 'Ctrl+Shift+5'], ['⌘1–5', 'Ctrl+Alt+1–5'], ['⌘K', 'Ctrl+K'], ['macOS firewall', isLinux ? 'Linux firewall' : 'Windows Firewall'], ['Mac', isLinux ? 'Linux desktop' : 'PC'], ['Finder', isLinux ? 'file manager' : 'File Explorer'], ['menu bar', 'system tray']];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest('script,style')) for (const [from, to] of replacements) node.textContent = node.textContent.replaceAll(from, to);
  }
}
if (isLinux) {
  document.querySelector('#launch').disabled = true;
  document.querySelector('label[for=launch] small').textContent = 'Use your desktop environment’s startup applications settings.';
}
let state = { items: [], settings: {} };
let localServerStatus = { running: false };

const announce = (message) => { status.textContent = ''; requestAnimationFrame(() => { status.textContent = message; }); };
const timeLabel = (iso) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const fileUrl = (filePath) => `file://${isWindows ? '/' : ''}${encodeURI(filePath.replaceAll('\\', '/')).replaceAll('#', '%23').replaceAll('?', '%3F')}`;

function render() {
  const query = search.value.trim().toLocaleLowerCase();
    const items = state.items.filter((item) => !query || (item.type === 'text' ? item.text : item.name || '').toLocaleLowerCase().includes(query));
  list.replaceChildren();
  for (const item of items) {
    const template = document.querySelector(item.type === 'file' ? '#file-item' : item.type === 'text' ? '#text-item' : '#image-item');
    const element = template.content.firstElementChild.cloneNode(true);
    element.dataset.id = item.id;
    const recentIndex = state.items.findIndex((candidate) => candidate.id === item.id);
    const shortcut = element.querySelector('.shortcut-number');
    if (recentIndex >= 0 && recentIndex < 5) shortcut.textContent = `${isMac ? '⌘' : 'Ctrl+Alt+'}${recentIndex + 1}`;
    if (item.type === 'text') element.querySelector('.item-content strong').textContent = item.text.replace(/\s+/g, ' ');
    else if (item.type === 'file') element.querySelector('.item-content strong').textContent = item.name;
    else element.querySelector('img').src = fileUrl(item.path);
    const copyButton = element.querySelector('[data-action=copy]');
    const itemLabel = item.type === 'file' ? item.name : item.type === 'text' ? item.text.replace(/\s+/g, ' ').slice(0, 80) : 'screen capture';
    copyButton.setAttribute('aria-label', `Copy ${itemLabel}${recentIndex < 5 ? `, shortcut ${isMac ? 'Command' : 'Control Alt'} ${recentIndex + 1}` : ''}`);
    element.querySelector('.item-content small').textContent = `${item.pinned ? 'Pinned · ' : ''}${item.source} · ${timeLabel(item.createdAt)}${item.syncedAt ? ' · sent' : ''}`;
    const pin = element.querySelector('[data-action=pin]');
    if (pin) { pin.textContent = item.pinned ? 'Unpin' : 'Pin'; pin.setAttribute('aria-label', `${item.pinned ? 'Unpin' : 'Pin'} ${item.type === 'text' ? 'clip' : 'capture'}`); }
    list.append(element);
  }
  empty.hidden = state.items.length !== 0 || Boolean(query);
  document.querySelector('#clear-all').disabled = state.items.length === 0;
  document.querySelector('#monitor').checked = Boolean(state.settings.monitorClipboard);
  document.querySelector('#launch').checked = Boolean(state.settings.launchAtLogin);
  document.querySelector('#retention').value = String(state.settings.retentionDays || 30);
  document.querySelector('#max-items').value = String(state.settings.maxItems || 500);
  document.querySelector('#local-port').value = String(state.settings.localServerPort || 8765);
  document.querySelector('#storage-path').textContent = state.storageDirectory || 'Unavailable';
}

function renderLocalServer() {
  document.querySelector('#local-server-state').textContent = localServerStatus.running ? 'Local server running' : 'Server stopped';
  document.querySelector('#local-server-details').textContent = localServerStatus.running ? 'Keep CloudClip open while your phone is connected.' : 'Nothing is listening on your network.';
  document.querySelector('#local-server-toggle').textContent = localServerStatus.running ? 'Stop local server' : 'Start local server';
  document.querySelector('#local-pairing').hidden = !localServerStatus.running;
  document.querySelector('#local-server-url').textContent = localServerStatus.url || '';
  document.querySelector('#local-server-token').textContent = localServerStatus.token || '';
  const qr = document.querySelector('#local-pairing-qr');
  qr.hidden = !localServerStatus.pairingQr;
  if (localServerStatus.pairingQr) qr.src = localServerStatus.pairingQr;
  else qr.removeAttribute('src');
  document.querySelector('#file-transfer').hidden = !localServerStatus.running;
  document.querySelector('#file-code').textContent = localServerStatus.fileCode || '';
  document.querySelector('#file-history-code').textContent = localServerStatus.fileHistoryCode || '';
  void refreshFiles();
}

document.querySelector('#local-server-toggle').addEventListener('click', async () => {
  try {
    localServerStatus = localServerStatus.running
      ? await window.cloudclip.stopLocalServer()
      : await window.cloudclip.startLocalServer(document.querySelector('#local-port').value);
    renderLocalServer();
    announce(localServerStatus.running ? `Local server started at ${localServerStatus.url}.` : 'Local server stopped.');
  } catch (error) { announce(`Could not start local server: ${error.message || 'check the port and firewall'}.`); }
});
document.querySelector('#copy-pairing').addEventListener('click', async () => {
  await window.cloudclip.copyText(`CloudClip server: ${localServerStatus.url}\nPairing token: ${localServerStatus.token}`);
  announce('Local connection details copied.');
});

async function refreshFiles() {
  if (!localServerStatus.running) return;
  const files = await window.cloudclip.fileStatus();
  document.querySelector('#file-outgoing').textContent = files.outgoing || 'No outgoing file';
  document.querySelector('#file-incoming').textContent = files.incoming || 'No incoming file';
  document.querySelector('#file-send').disabled = Boolean(files.outgoing);
  document.querySelector('#file-cancel').disabled = !files.outgoing;
  document.querySelector('#file-save').disabled = !files.incoming;
  document.querySelector('#file-discard').disabled = !files.incoming;
}
for (const [id, action] of Object.entries({
  'file-send': () => window.cloudclip.sendFile(),
  'file-save': () => window.cloudclip.saveFile(),
  'file-cancel': () => window.cloudclip.discardFile('outgoing'),
  'file-discard': () => window.cloudclip.discardFile('incoming'),
})) {
  document.querySelector(`#${id}`).addEventListener('click', async () => {
    const message = document.querySelector('#file-message');
    try { await action(); message.textContent = ''; }
    catch (error) { message.textContent = error.message; }
    await refreshFiles();
  });
}
setInterval(() => void refreshFiles(), 2000);

async function refresh() { state = await window.cloudclip.getState(); render(); }
window.cloudclip.onChanged((next) => { state = next; render(); });
window.cloudclip.onWindowShown(({ quickPick }) => {
  showView('history');
  if (quickPick) {
    search.focus();
    search.select();
  }
});
search.addEventListener('input', render);
document.querySelector('#capture-region').addEventListener('click', () => window.cloudclip.captureRegion());
document.querySelector('#empty-capture').addEventListener('click', () => window.cloudclip.captureRegion());
document.querySelector('#capture-window').addEventListener('click', async () => {
  if (!await window.cloudclip.captureWindow()) announce(!isMac ? 'Window capture failed. Try again after opening the target window.' : 'Window capture failed. Check Screen Recording permission in System Settings.');
});
document.querySelector('#capture-screen').addEventListener('click', async () => {
  const count = await window.cloudclip.captureScreen();
  announce(count ? `${count} ${count === 1 ? 'screen' : 'screens'} captured locally. The last screen is ready to paste.` : !isMac ? 'Screen capture failed.' : 'Capture failed. Check Screen Recording permission in System Settings.');
});
document.querySelector('#open-storage').addEventListener('click', async () => announce(await window.cloudclip.openStorage() ? `Opened the local data folder in ${isLinux ? 'file manager' : isWindows ? 'File Explorer' : 'Finder'}.` : 'Could not open the local data folder.'));
document.querySelector('#clear-all').addEventListener('click', async () => { if (confirm('Delete all local clipboard history? Pinned items will also be removed.')) { await window.cloudclip.clear(); announce('Local history cleared.'); } });
list.addEventListener('click', async (event) => {
  const button = event.target.closest('button'); const item = event.target.closest('.history-item');
  if (!button || !item) return;
  const id = item.dataset.id; const action = button.dataset.action;
  if (action === 'copy') {
    const copied = await window.cloudclip.copy(id);
    const isFile = state.items.find(item => item.id === id)?.type === 'file';
    announce(copied ? isFile ? 'File saved.' : `Copied to the clipboard. Paste with ${isMac ? 'Command V' : 'Ctrl+V'}.` : isFile ? 'Save cancelled or file unavailable.' : 'Could not copy this item. Its local file may be unavailable.');
  }
  if (action === 'pin') await window.cloudclip.togglePin(id);
  if (action === 'delete') await window.cloudclip.remove(id);
  if (action === 'reveal') await window.cloudclip.revealFile(id);
  if (action === 'sync') { const result = await window.cloudclip.sendToCloudClip(id); announce(result.message); }
});

function showView(target) {
  for (const candidate of document.querySelectorAll('.nav-item')) candidate.classList.toggle('active', candidate.dataset.view === target);
  document.querySelector('#history-view').hidden = target !== 'history';
  document.querySelector('#settings-view').hidden = target !== 'settings';
}

for (const button of document.querySelectorAll('.nav-item')) button.addEventListener('click', () => {
  showView(button.dataset.view);
  document.querySelector(`#${button.dataset.view}-view h1`).focus();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    void window.cloudclip.hideWindow();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 'k') {
    event.preventDefault();
    showView('history');
    search.focus();
    search.select();
  }
});

document.querySelector('#settings-form').addEventListener('change', async () => {
  await window.cloudclip.updateSettings({
    monitorClipboard: document.querySelector('#monitor').checked,
    launchAtLogin: document.querySelector('#launch').checked,
    retentionDays: document.querySelector('#retention').value,
    maxItems: document.querySelector('#max-items').value,
  });
  announce('Settings saved.');
});

Promise.all([refresh(), window.cloudclip.getLocalServerStatus()]).then(([, status]) => { localServerStatus = status; renderLocalServer(); });
if (isWindows) window.cloudclip.getShortcutStatus().then(({ quickHistoryRegistered }) => {
  if (!quickHistoryRegistered) announce('Win+V is unavailable. Disable Windows clipboard history and restart CloudClip. Ctrl+Shift+V opens history meanwhile.');
});

const captureToolbar = document.querySelector('[role="toolbar"]');
if (!('focusGroup' in HTMLElement.prototype)) {
  const items = [...captureToolbar.querySelectorAll('button')];
  items.forEach((button, index) => { button.tabIndex = index === 0 ? 0 : -1; });
  captureToolbar.addEventListener('focusin', ({ target }) => {
    if (items.includes(target)) items.forEach((button) => { button.tabIndex = button === target ? 0 : -1; });
  });
  captureToolbar.addEventListener('keydown', (event) => {
    const steps = { ArrowRight: 1, ArrowLeft: -1 };
    let nextIndex;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key in steps) nextIndex = (items.indexOf(document.activeElement) + steps[event.key] + items.length) % items.length;
    if (nextIndex === undefined) return;
    event.preventDefault();
    items[nextIndex].focus();
  });
}
